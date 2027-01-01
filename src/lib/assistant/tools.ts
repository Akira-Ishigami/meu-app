import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { loadAgenda } from "@/lib/agenda";
import { BOOKS, findBook } from "@/lib/bible";
import { loadBook } from "@/lib/bible-text";
import { diffDays, hhmm, nowLocal } from "@/lib/dates";
import { EMAIL_KINDS, gmailUrl, loadEmails } from "@/lib/emails";
import { CATEGORIES, CATEGORY_LABEL, insights, METHODS, monthStart } from "@/lib/finance";
import { loadFinance } from "@/lib/finance-data";
import { MAX_INSTALLMENTS } from "@/lib/installments";
import { writeInstallments } from "@/lib/installments-data";
import { formatMoney } from "@/lib/money";
import { loadReading, markRead } from "@/lib/reading";
import { ALARM_KINDS, describeDays, isOn, loadAlarms, momentOf, nextDate } from "@/lib/ring";
import { unwrap } from "@/lib/supabase/unwrap";
import { escapeLike, normalizeSearch } from "@/lib/text";
import { fitText, loadWishes, wishTotal } from "@/lib/wishes";

type Context = {
  supabase: SupabaseClient;
  today: string;
  /** Foto enviada na mensagem atual, já gravada. */
  photoId: string | null;
  /** Mostra na conversa o que foi gravado. */
  onAction: (label: string) => void;
};

const date = z.iso.date().describe("AAAA-MM-DD");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).describe("HH:MM, 24 horas");
const reais = z.number().positive().max(20_000_000).describe("Valor em reais, ex.: 25.9");
const attach = z.boolean().optional().describe("true para anexar a foto enviada nesta mensagem");
const cents = (value: number) => Math.round(value * 100);

const DELETABLE = { tarefa: "tasks", lembrete: "reminders", compromisso: "events", anotacao: "notes", despertador: "alarms", conta: "bills" } as const;

/** Ferramentas do assistente. Apagar só arquiva. O servidor MCP usa as mesmas. */
export function assistantTools({ supabase, today, photoId, onAction }: Context) {
  const insert = async (table: string, values: Record<string, unknown>, label: string) => {
    const { data, error } = await supabase.from(table).insert({ ...values, origin: "claude" }).select("id").single();
    if (error) {
      console.error("[assistente]", table, error.message);
      throw new Error("Não foi possível gravar. Confira os dados.");
    }
    onAction(label);
    return JSON.stringify({ ok: true, id: data.id });
  };
  const photo = (use?: boolean) => (use && photoId ? { photo_id: photoId } : {});

  return [
    betaZodTool({
      name: "apagar",
      description: "Apaga uma tarefa, lembrete (em todas as datas), compromisso, anotação, despertador ou conta fixa. Só quando a pessoa pedir. Para um lembrete que só não vale em um dia, use pular_lembrete. Pegue o id em ver_agenda, ver_tarefas, buscar_anotacoes, ver_despertadores ou ver_gastos.",
      inputSchema: z.object({ tipo: z.enum(Object.keys(DELETABLE) as [keyof typeof DELETABLE]), id: z.uuid(), nome: z.string() }),
      run: async ({ tipo, id, nome }) => {
        const row = unwrap(await supabase.from(DELETABLE[tipo]).update({ archived_at: new Date().toISOString() }).eq("id", id).select("id").maybeSingle());
        if (!row) throw new Error("Não encontrei para apagar.");
        onAction(`Apagado: ${nome}`);
        return "ok";
      },
    }),
    betaZodTool({
      name: "pular_lembrete",
      description: "Tira um lembrete de um único dia ('hoje não tem igreja'), sem apagar os outros dias. Pegue o id em ver_agenda.",
      inputSchema: z.object({ id: z.uuid(), titulo: z.string(), data: date.optional().describe("Padrão: hoje") }),
      run: async (r) => {
        const { error } = await supabase.from("reminder_completions").upsert(
          { reminder_id: r.id, occurrence_on: r.data ?? today, completed_at: null, answer: "nao" }, { onConflict: "reminder_id,occurrence_on" });
        if (error) throw new Error("Lembrete não encontrado.");
        onAction(`Hoje não: ${r.titulo}`);
        return "ok";
      },
    }),
    betaZodTool({
      name: "ver_agenda",
      description: "Lê feriados, datas comemorativas, compromissos, eventos, aniversários, tarefas com data, lembretes e contas a vencer em um período de até 31 dias. Use antes de responder sobre o dia ou a semana.",
      inputSchema: z.object({ de: date, ate: date }),
      run: async ({ de, ate }) => {
        const days = diffDays(de, ate);
        if (days < 0 || days > 31) throw new Error("O período precisa ter de 1 a 31 dias.");
        const entries = await loadAgenda(supabase, de, ate);
        return JSON.stringify(entries.map(({ kind, id, date, time, title, note, done }) => ({ tipo: kind, id, data: date, hora: time, titulo: title, detalhe: note, feito: done })));
      },
    }),
    betaZodTool({
      name: "ver_tarefas",
      description: "Lista as tarefas em aberto, inclusive atrasadas e sem prazo.",
      inputSchema: z.object({}),
      run: async () => JSON.stringify(unwrap(await supabase.from("tasks")
        .select("id, title, description, priority, status, due_date, due_time")
        .is("archived_at", null).neq("status", "concluida").order("due_date").limit(200))),
    }),
    betaZodTool({
      name: "criar_tarefa",
      description: "Cria uma tarefa: algo que a pessoa precisa fazer.",
      inputSchema: z.object({
        titulo: z.string().min(1).max(200), detalhes: z.string().optional(),
        prioridade: z.enum(["baixa", "media", "alta"]).optional(), data: date.optional(), hora: time.optional(),
      }),
      run: async (t) => {
        if (t.hora && !t.data) throw new Error("Para usar horário, informe também a data.");
        return insert("tasks", { title: t.titulo, description: t.detalhes ?? "", priority: t.prioridade ?? "media", due_date: t.data, due_time: t.hora }, `Tarefa criada: ${t.titulo}`);
      },
    }),
    betaZodTool({
      name: "concluir_tarefa",
      description: "Marca uma tarefa como concluída. Pegue o id em ver_tarefas ou ver_agenda.",
      inputSchema: z.object({ id: z.uuid() }),
      run: async ({ id }) => {
        const row = unwrap(await supabase.from("tasks").update({ status: "concluida" }).eq("id", id).select("title").maybeSingle());
        if (!row) throw new Error("Tarefa não encontrada.");
        onAction(`Tarefa concluída: ${row.title}`);
        return "ok";
      },
    }),
    betaZodTool({
      name: "criar_compromisso",
      description: "Coloca na agenda algo com data marcada: consulta, reunião (compromisso), festa, show, viagem (evento) ou aniversário (repete anual).",
      inputSchema: z.object({
        titulo: z.string().min(1).max(200), data: date, inicio: time.optional(), fim: time.optional(),
        local: z.string().optional(), detalhes: z.string().optional(), repete: z.enum(["nenhuma", "semanal", "anual"]).optional(),
        tipo: z.enum(["compromisso", "evento", "aniversario"]).optional(),
      }),
      run: async (e) => insert("events", {
        title: e.titulo, event_date: e.data, start_time: e.inicio, end_time: e.fim,
        location: e.local ?? "", details: e.detalhes ?? "", category: e.tipo ?? "compromisso",
        repeat: e.repete ?? (e.tipo === "aniversario" ? "anual" : "nenhuma"),
      }, `Na agenda: ${e.titulo}`),
    }),
    betaZodTool({
      name: "criar_lembrete",
      description: "Cria um lembrete com horário, único ou recorrente (remédio, água, tirar o lixo).",
      inputSchema: z.object({
        titulo: z.string().min(1).max(200), hora: time, frequencia: z.enum(["unica", "diaria", "semanal", "mensal"]),
        inicio: date.optional().describe("Padrão: hoje. Em lembrete único, é a data."),
        dias_semana: z.array(z.number().int().min(0).max(6)).optional().describe("Só para semanal. 0 = domingo"),
        dia_mes: z.number().int().min(1).max(31).optional().describe("Só para mensal"),
        detalhes: z.string().optional(),
      }),
      run: async (r) => {
        if (r.frequencia === "semanal" && !r.dias_semana?.length) throw new Error("Informe dias_semana.");
        if (r.frequencia === "mensal" && !r.dia_mes) throw new Error("Informe dia_mes.");
        return insert("reminders", {
          title: r.titulo, details: r.detalhes ?? "", time: r.hora, frequency: r.frequencia, start_date: r.inicio ?? today,
          weekdays: r.frequencia === "semanal" ? r.dias_semana : [], month_day: r.frequencia === "mensal" ? r.dia_mes : null,
        }, `Lembrete criado: ${r.titulo}`);
      },
    }),
    betaZodTool({
      name: "ver_despertadores",
      description: "Lista os despertadores do app, ligados e desligados.",
      inputSchema: z.object({}),
      run: async () => {
        const now = nowLocal();
        return JSON.stringify((await loadAlarms(supabase)).map((a) => ({
          id: a.id, titulo: a.title, hora: hhmm(a.time), tipo: ALARM_KINDS[a.kind], dias: describeDays(a, today), ligado: isOn(a, momentOf(now.date, now.time)), contas_para_desligar: a.math })));
      },
    }),
    betaZodTool({
      name: "criar_despertador",
      description: "Cria um despertador para acordar, dormir ou outro momento. Com o app fechado o celular só recebe uma notificação; o toque completo precisa do app aberto. Avise a pessoa.",
      inputSchema: z.object({
        titulo: z.string().min(1).max(200), hora: time, tipo: z.enum(["acordar", "dormir", "geral"]),
        dias_semana: z.array(z.number().int().min(0).max(6)).optional().describe("0 = domingo. Sem dias, toca uma vez só."),
        contas: z.boolean().optional().describe("Exige 4 contas para desligar. Padrão: só em acordar"),
      }),
      run: async (a) => insert("alarms", {
        title: a.titulo, time: a.hora, kind: a.tipo, weekdays: a.dias_semana ?? [], once_on: a.dias_semana?.length ? null : nextDate(a.hora, nowLocal()),
        math: a.contas ?? a.tipo === "acordar", tone: a.tipo === "dormir" ? "suave" : "classico",
      }, `Despertador: ${a.titulo}, ${a.hora}`),
    }),
    betaZodTool({
      name: "concluir_lembrete",
      description: "Marca um lembrete como feito em um dia: bebeu água, almoçou, tomou o remédio. Pegue o id em ver_agenda.",
      inputSchema: z.object({ id: z.uuid(), titulo: z.string(), data: date.optional().describe("Padrão: hoje") }),
      run: async (r) => {
        const { error } = await supabase.from("reminder_completions").upsert(
          { reminder_id: r.id, occurrence_on: r.data ?? today, completed_at: new Date().toISOString() }, { onConflict: "reminder_id,occurrence_on" });
        if (error) throw new Error("Lembrete não encontrado.");
        onAction(`Feito: ${r.titulo}`);
        return "ok";
      },
    }),
    betaZodTool({
      name: "ver_leitura_biblica",
      description: "Mostra os capítulos da leitura bíblica de hoje, o progresso e quantos dias estão em atraso. O texto está em ver_biblia.",
      inputSchema: z.object({}),
      run: async () => {
        const reading = await loadReading(supabase, today);
        if (!reading) return "Não há plano de leitura. A pessoa cria um em Lembretes, no app.";
        const { plan, days, current, late, readCount } = reading;
        return JSON.stringify({ plano: plan.name, dias_lidos: readCount, total_dias: days.length, em_atraso: late,
          leitura: current && { id: current.id, dia: current.day_number, capitulos: current.passages, lida: Boolean(current.read_at) } });
      },
    }),
    betaZodTool({
      name: "ver_biblia",
      description: "Lê um capítulo ou versículo da Bíblia que está no app (tradução Bíblia Livre). Use para citar o texto exato, sem citar de memória.",
      inputSchema: z.object({ livro: z.string().describe("Nome em português, ex.: João, 1 Coríntios"), capitulo: z.number().int().min(1).max(150), versiculo: z.number().int().min(1).optional() }),
      run: async ({ livro, capitulo, versiculo }) => {
        const book = findBook(livro);
        const verses = book && (await loadBook(book))[capitulo - 1]?.v;
        if (!verses || (versiculo && !verses[versiculo - 1])) throw new Error("Trecho não encontrado.");
        return JSON.stringify({ trecho: `${BOOKS[book - 1][0]} ${capitulo}`, traducao: "Bíblia Livre", versiculos: Object.fromEntries(verses.map((v, i) => [i + 1, v] as const).filter(([n]) => !versiculo || n === versiculo)) });
      },
    }),
    betaZodTool({
      name: "marcar_leitura",
      description: "Marca uma leitura bíblica como feita. Use quando a pessoa disser que leu. Pegue o id em ver_leitura_biblica.",
      inputSchema: z.object({ id: z.uuid(), capitulos: z.string() }),
      run: async ({ id, capitulos }) => {
        if (!(await markRead(supabase, id, true))) throw new Error("Leitura não encontrada.");
        onAction(`Leitura feita: ${capitulos}`);
        return "ok";
      },
    }),
    betaZodTool({
      name: "criar_anotacao",
      description: "Guarda um texto no caderno. Use para informações, ideias e conteúdo transcrito de fotos.",
      inputSchema: z.object({
        titulo: z.string().max(200).describe("Curto, de poucas palavras. A frase inteira vai em texto, não aqui."),
        texto: z.string().describe("Conteúdo completo, com quebras de linha reais: uma por item de lista ou por ideia."),
        etiquetas: z.array(z.string()).optional(), anexar_foto: attach,
      }),
      run: async (n) => insert("notes", { title: n.titulo, content: n.texto, tags: n.etiquetas ?? [], ...photo(n.anexar_foto) }, `Anotado: ${n.titulo || "sem título"}`),
    }),
    betaZodTool({
      name: "buscar_anotacoes",
      description: "Procura no caderno. Todas as palavras precisam aparecer; use poucas palavras-chave.",
      inputSchema: z.object({ busca: z.string() }),
      run: async ({ busca }) => {
        let query = supabase.from("notes").select("id, title, content, tags, updated_at").is("archived_at", null).order("updated_at", { ascending: false }).limit(10);
        for (const word of normalizeSearch(busca).split(/\s+/).filter(Boolean)) query = query.ilike("search_text", `%${escapeLike(word)}%`);
        return JSON.stringify(unwrap(await query));
      },
    }),
    betaZodTool({
      name: "registrar_gasto",
      description: "Lança um gasto já feito. Em foto de cupom, use o total pago e a data do cupom, em um único lançamento, salvo pedido diferente. Compra parcelada: valor total em valor e o número de vezes em parcelas; o app põe uma em cada mês.",
      inputSchema: z.object({
        descricao: z.string().min(1).max(200), valor: reais, categoria: z.enum(CATEGORIES), data: date.optional().describe("Padrão: hoje"),
        forma: z.enum(METHODS).optional(), parcelas: z.number().int().min(1).max(MAX_INSTALLMENTS).optional().describe("Padrão: 1, à vista"), anexar_foto: attach,
      }),
      run: async (g) => {
        const count = g.parcelas ?? 1;
        if (cents(g.valor) < count) return "O valor é pequeno demais para tantas parcelas.";
        const saved = await insert("expenses", {
        description: g.descricao, amount_cents: cents(g.valor), category: g.categoria, spent_on: g.data ?? today, method: g.forma ?? "pix", ...photo(g.anexar_foto),
      }, `Gasto lançado: ${g.descricao}, ${formatMoney(cents(g.valor))}${count > 1 ? ` em ${count} vezes` : ""}`);
        if (count > 1) {
          const error = await writeInstallments(supabase, { id: JSON.parse(saved).id, name: g.descricao, total: cents(g.valor), date: g.data ?? today, category: g.categoria, method: g.forma ?? "credito" }, count);
          if (error) throw new Error("O gasto foi lançado inteiro, mas não foi possível dividir em parcelas.");
        }
        return saved;
      },
    }),
    betaZodTool({
      name: "registrar_ganho",
      description: "Lança dinheiro que já entrou: salário, venda, serviço, reembolso.",
      inputSchema: z.object({ descricao: z.string().min(1).max(200), valor: reais, data: date.optional().describe("Padrão: hoje") }),
      run: async (g) => insert("incomes", { description: g.descricao, amount_cents: cents(g.valor), received_on: g.data ?? today },
        `Ganho lançado: ${g.descricao}, ${formatMoney(cents(g.valor))}`),
    }),
    betaZodTool({
      name: "ver_gastos",
      description: "Resumo financeiro de um mês com totais já calculados: ganhos, saldo, gastos por categoria, limites, contas fixas, renda, sobra e comparação com o mês anterior. Use sempre antes de dar dicas de dinheiro.",
      inputSchema: z.object({ mes: date.optional().describe("Qualquer dia do mês. Padrão: mês atual") }),
      run: async ({ mes }) => {
        const f = await loadFinance(supabase, mes ?? today, today);
        const s = f.summary;
        const money = (v: number | null) => (v === null ? "não informado" : formatMoney(v));
        return JSON.stringify({
          mes: f.month, total_gasto: money(s.total), mes_anterior_mesmo_periodo: money(s.previousToDate),
          recebido: money(s.earned), saldo_recebido_menos_gasto: money(s.balance), renda_mensal_prevista: money(s.income), contas_a_pagar: money(s.billsPending), sobra_estimada: money(s.available), dias_restantes: s.daysLeft,
          categorias: s.byCategory.map((c) => ({ categoria: CATEGORY_LABEL[c.category], gasto: money(c.total), limite: c.limit ? money(c.limit) : "sem limite", mes_anterior: money(c.previous) })),
          contas: f.bills.map((b) => ({ id: b.id, nome: b.name, valor: money(b.amount_cents), dia: b.due_day, paga: b.paid })),
          alertas: insights(s),
          ultimos_meses: f.history.map((h) => ({ mes: h.month, ganhos: money(h.earned), gastos: money(h.spent) })),
          ganhos: f.incomes.slice(0, 50).map((i) => ({ data: i.received_on, descricao: i.description, valor: money(i.amount_cents) })),
          lancamentos: f.expenses.slice(0, 100).map((e) => ({ data: e.spent_on, descricao: e.description, valor: money(e.amount_cents), categoria: CATEGORY_LABEL[e.category] })),
        });
      },
    }),
    betaZodTool({
      name: "ver_desejos",
      description: "Lista o que a pessoa quer comprar, com preço, e se cada item cabe no que deve sobrar no mês.",
      inputSchema: z.object({}),
      run: async () => {
        const [{ wanted }, { summary }] = await Promise.all([loadWishes(supabase), loadFinance(supabase, today, today)]);
        return JSON.stringify({
          total: formatMoney(wishTotal(wanted)), sobra_estimada_no_mes: summary.available === null ? "renda não informada" : formatMoney(summary.available),
          desejos: wanted.map((w) => ({ id: w.id, nome: w.name, preco: w.price_cents ? formatMoney(w.price_cents) : "sem preço", vontade: w.priority, cabe: fitText(w.price_cents, summary.available)?.text ?? "não dá para saber" })),
        });
      },
    }),
    betaZodTool({
      name: "adicionar_desejo",
      description: "Guarda algo que a pessoa quer comprar um dia. Ainda não é gasto. Nunca invente o preço: sem valor informado, deixe sem.",
      inputSchema: z.object({ nome: z.string().min(1).max(200), preco: reais.optional(), categoria: z.enum(CATEGORIES).optional(), vontade: z.enum(["baixa", "media", "alta"]).optional(), anexar_foto: attach }),
      run: async (w) => insert("wishes", { name: w.nome, price_cents: w.preco ? cents(w.preco) : null, category: w.categoria ?? "compras", priority: w.vontade ?? "media", ...photo(w.anexar_foto) }, `Desejo guardado: ${w.nome}`),
    }),
    betaZodTool({
      name: "comprar_desejo",
      description: "Marca um desejo como comprado e já lança o gasto. Não use registrar_gasto para a mesma compra. Pegue o id em ver_desejos.",
      inputSchema: z.object({ id: z.uuid(), nome: z.string(), valor_pago: reais, forma: z.enum(METHODS).optional(), data: date.optional().describe("Padrão: hoje") }),
      run: async (w) => {
        const { error } = await supabase.rpc("buy_wish", { p_wish: w.id, p_amount: cents(w.valor_pago), p_method: w.forma ?? "pix", p_on: w.data ?? today });
        if (error) throw new Error("Desejo não encontrado.");
        onAction(`Comprado: ${w.nome}, ${formatMoney(cents(w.valor_pago))}`);
        return "ok";
      },
    }),
    betaZodTool({
      name: "definir_limite",
      description: "Define o limite mensal de uma categoria. Só use quando a pessoa pedir ou concordar.",
      inputSchema: z.object({ categoria: z.enum(CATEGORIES), valor: reais }),
      run: async ({ categoria, valor }) => {
        unwrap(await supabase.from("category_limits").upsert({ category: categoria, limit_cents: cents(valor) }, { onConflict: "user_id,category" }));
        onAction(`Limite de ${CATEGORY_LABEL[categoria]}: ${formatMoney(cents(valor))}`);
        return "ok";
      },
    }),
    betaZodTool({
      name: "criar_conta_fixa",
      description: "Cadastra uma conta que vence todo mês (luz, internet, aluguel).",
      inputSchema: z.object({ nome: z.string().min(1).max(200), valor: reais, dia_vencimento: z.number().int().min(1).max(31), categoria: z.enum(CATEGORIES).optional() }),
      run: async (b) => insert("bills", { name: b.nome, amount_cents: cents(b.valor), due_day: b.dia_vencimento, category: b.categoria ?? "contas" }, `Conta fixa: ${b.nome}`),
    }),
    betaZodTool({
      name: "marcar_conta_paga",
      description: "Marca uma conta fixa do mês atual como paga e já lança o gasto. Não use registrar_gasto para a mesma conta.",
      inputSchema: z.object({ id: z.uuid(), nome: z.string() }),
      run: async ({ id, nome }) => {
        const { error } = await supabase.rpc("set_bill_paid", { p_bill: id, p_month: monthStart(today), p_paid: true, p_on: today });
        if (error) throw new Error("Conta não encontrada.");
        onAction(`Conta paga: ${nome}`);
        return "ok";
      },
    }),
    betaZodTool({
      name: "guardar_local",
      description: "Registra onde a pessoa guardou um objeto ou documento.",
      inputSchema: z.object({ item: z.string().min(1).max(200), local: z.string().min(1).max(500), anexar_foto: attach }),
      run: async (p) => insert("places", { item: p.item, location: p.local, ...photo(p.anexar_foto) }, `Guardado: ${p.item}, em ${p.local}`),
    }),
    betaZodTool({
      name: "onde_esta",
      description: "Lista tudo que a pessoa registrou com o lugar onde guardou, do mais recente ao mais antigo.",
      inputSchema: z.object({}),
      run: async () => JSON.stringify(unwrap(await supabase.from("places").select("item, location, updated_at").is("archived_at", null).order("updated_at", { ascending: false }).limit(300))),
    }),
    betaZodTool({
      name: "ver_listas",
      description: "Mostra as listas (compras, viagem, sair de casa) e seus itens.",
      inputSchema: z.object({}),
      run: async () => JSON.stringify(unwrap(await supabase.from("lists").select("id, name, list_items(text, done_at)")
        .is("archived_at", null).is("list_items.archived_at", null))),
    }),
    betaZodTool({
      name: "adicionar_na_lista",
      description: "Adiciona itens a uma lista pelo nome. Cria a lista se ela não existir.",
      inputSchema: z.object({ lista: z.string().min(1).max(100), itens: z.array(z.string().min(1).max(200)).min(1).max(100) }),
      run: async ({ lista, itens }) => {
        const lists = unwrap(await supabase.from("lists").select("id, name").is("archived_at", null)) ?? [];
        const found = lists.find((l) => normalizeSearch(l.name) === normalizeSearch(lista));
        const id = found?.id ?? unwrap(await supabase.from("lists").insert({ name: lista, origin: "claude" }).select("id").single())?.id;
        unwrap(await supabase.from("list_items").insert(itens.map((text) => ({ list_id: id, text }))));
        onAction(`Lista ${found?.name ?? lista}: ${itens.join(", ")}`);
        return "ok";
      },
    }),
    betaZodTool({
      name: "ver_emails",
      description: "Lista os resumos de e-mails guardados no app que a pessoa ainda não marcou como vistos. Não lê a caixa de entrada.",
      inputSchema: z.object({}),
      run: async () => JSON.stringify((await loadEmails(supabase)).map((e) => ({
        id_mensagem: e.message_id, tipo: e.category, remetente: e.sender, titulo: e.title, resumo: e.summary,
        recebido: e.received_on, prazo: e.due_date, importante: e.important, link: gmailUrl(e.message_id),
      }))),
    }),
    betaZodTool({
      name: "guardar_emails",
      description: `Grava no app resumos de e-mails que você leu no Gmail da pessoa. Use quando ela pedir para atualizar os e-mails.
Leia os últimos 7 dias, nesta ordem de prioridade: 1. Descomplica, a faculdade dela (faculdadedescomplica.com.br e workalove.com): prazos, boleto, provas, notas, estágio. 2. LinkedIn (linkedin.com): convites, mensagens, vagas e quem viu o perfil, juntando avisos parecidos em um só. 3. Jogos: jogos_oferta para promoções (Steam, Nuuvem) e jogos_compra para recibos (Steam, Riot Games e outras), com o valor no título. Compras podem ser dos últimos 60 dias. 4. outros: só o que exige ação, como conta a pagar ou aviso de segurança.
Ignore propaganda, "em alta", "talvez conheça" e suspeita de golpe. Nunca grave senhas nem códigos de acesso. Regravar a mesma mensagem corrige o resumo e não duplica.`,
      inputSchema: z.object({
        emails: z.array(z.object({
          id_mensagem: z.string().regex(/^[0-9a-f]{10,32}$/).describe("id da mensagem no Gmail"),
          tipo: z.enum(EMAIL_KINDS), remetente: z.string().max(100), titulo: z.string().min(1).max(200).describe("O que importa, em uma linha, não o assunto original"),
          resumo: z.string().max(1000).describe("Até 3 frases simples"), recebido: date, prazo: date.optional().describe("Último dia para agir, só se estiver no e-mail"),
          importante: z.boolean().optional().describe("true só se perder isso traz prejuízo"),
        })).min(1).max(40),
      }),
      run: async ({ emails }) => {
        // A mesma mensagem duas vezes no pedido faria o banco recusar tudo.
        const rows = [...new Map(emails.map((e) => [e.id_mensagem, {
          message_id: e.id_mensagem, category: e.tipo, sender: e.remetente, title: e.titulo, summary: e.resumo,
          received_on: e.recebido, due_date: e.prazo ?? null, important: e.importante ?? false,
        }])).values()];
        const { error } = await supabase.from("emails").upsert(rows, { onConflict: "user_id,message_id" });
        if (error) {
          console.error("[assistente] emails", error.message);
          throw new Error("Não foi possível gravar os e-mails. Confira os dados.");
        }
        onAction(`E-mails guardados: ${rows.length}`);
        return JSON.stringify({ ok: true, guardados: rows.length });
      },
    }),
  ];
}

