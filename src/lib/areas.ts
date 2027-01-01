export const ICONS = {
  hoje: "M4 7h2M10 7h10M4 12h16M4 17h2M10 17h6",
  assistente: "M5 5h14v11h-8l-4 4v-4H5zM9 10h6",
  agenda: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  tarefas: "M4 5h16v14H4zM8 12l3 3 5-6",
  gastos: "M4 7h16v12H4zM4 7l11-3v3M15 13h2",
  anotacoes: "M6 3h12v18H6zM10 3v18M13 8h3M13 12h3",
  lembretes: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2",
  despertador: "M12 6a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 10v3.500l2.500 1.500M3 6.500 6.500 3M21 6.500 17.500 3",
  notificacoes: "M6 17V11a6 6 0 0 1 12 0v6l1.500 1.500h-15zM10 21h4",
  biblia: "M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14",
  desejos: "M12 20s-7-4.500-7-10a4 4 0 0 1 7-2.600A4 4 0 0 1 19 10c0 5.500-7 10-7 10z",
  agua: "M12 3.500S5.500 10.500 5.500 15a6.500 6.500 0 0 0 13 0c0-4.500-6.500-11.500-6.500-11.500z",
  jogos: "M7 8h10a4 4 0 0 1 4 4v1a4 4 0 0 1-7 2.500h-4A4 4 0 0 1 3 13v-1a4 4 0 0 1 4-4zM8 10.500v3M6.500 12h3M15.500 11h.01M17.500 13h.01",
  automatico: "M13 3 5 14h6l-1 7 8-11h-6z",
  musica: "M9 18V6l10-2v12M9 18a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM19 16a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z",
  emails: "M4 6h16v12H4zM4 7l8 6 8-6",
  listas: "M5 6h1M5 12h1M5 18h1M10 6h9M10 12h9M10 18h9",
  guardei: "M4 9l8-5 8 5v10H4zM9 13h6",
  noticias: "M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 9h7M7 12.500h7M7 16h4",
  cotacoes: "M4 19h16M5 15l4-5 4 3 6-8M15 5h4v4",
  configuracoes: "M4 7h9M17 7h3M13 5v4M4 17h3M11 17h9M7 15v4",
  computadores: "M4 5h16v11H4zM9 20h6M12 16v4",
  mais: "M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z",
};

export type Item = { href: string; label: string; icon: string; hint?: string };

/** Organização do app. A tela Mais usa esta ordem; o menu do computador tira os itens daqui (side-menu.tsx). */
export const AREAS: { title: string; items: Item[] }[] = [
  {
    title: "Dia a dia",
    items: [
      { href: "/", label: "Hoje", icon: ICONS.hoje, hint: "Resumo do dia" },
      { href: "/assistente", label: "Claude", icon: ICONS.assistente, hint: "Converse e mande fotos" },
      { href: "/agenda", label: "Agenda", icon: ICONS.agenda, hint: "Mês, semana e aniversários" },
      { href: "/tarefas", label: "Tarefas", icon: ICONS.tarefas, hint: "O que precisa ser feito" },
      { href: "/emails", label: "E-mails", icon: ICONS.emails, hint: "Faculdade, LinkedIn e jogos" },
      { href: "/noticias", label: "Notícias", icon: ICONS.noticias, hint: "Vilhena por assunto: acidentes, polícia, saúde" },
      { href: "/agua", label: "Água", icon: ICONS.agua, hint: "Copos do dia e horários" },
      { href: "/despertador", label: "Despertador", icon: ICONS.despertador, hint: "Hora de dormir, acordar e atividades" },
      { href: "/biblia", label: "Bíblia", icon: ICONS.biblia, hint: "Livro inteiro, busca e plano" },
      { href: "/musica", label: "Música", icon: ICONS.musica, hint: "Spotify, YouTube e rádios" },
      { href: "/jogos", label: "Jogos", icon: ICONS.jogos, hint: "Genius, Senha, Luzes e 2048" },
      { href: "/computadores", label: "Meus computadores", icon: ICONS.computadores, hint: "Ver, bloquear, suspender e desligar" },
    ],
  },
  {
    title: "Dinheiro",
    items: [
      { href: "/gastos", label: "Ganhos e gastos", icon: ICONS.gastos, hint: "Gráfico, limites e contas" },
      { href: "/gastos/desejos", label: "Desejos", icon: ICONS.desejos, hint: "O que você quer comprar" },
      { href: "/gastos/cotacoes", label: "Dólar e Bitcoin", icon: ICONS.cotacoes, hint: "Preço de hoje e como começar" },
      { href: "/gastos/avisos", label: "Gastos automáticos", icon: ICONS.automatico, hint: "Lança pela notificação do banco" },
    ],
  },
  {
    title: "Para não esquecer",
    items: [
      { href: "/anotacoes", label: "Anotações", icon: ICONS.anotacoes, hint: "Seu caderno" },
      { href: "/lembretes", label: "Lembretes", icon: ICONS.lembretes, hint: "Avisos e leitura bíblica" },
      { href: "/listas", label: "Listas", icon: ICONS.listas, hint: "Compras, viagem, sair de casa" },
      { href: "/guardei", label: "Onde guardei", icon: ICONS.guardei, hint: "Objetos e documentos" },
    ],
  },
  { title: "App", items: [
    { href: "/notificacoes", label: "Notificações", icon: ICONS.notificacoes, hint: "Som, frases, silêncio e o que avisar" },
    { href: "/configuracoes/claude", label: "Conectar o Claude", icon: ICONS.automatico, hint: "Sua assinatura ou a conversa no app" },
    { href: "/configuracoes", label: "Configurações", icon: ICONS.configuracoes, hint: "Seu nome, segurança e conta" },
  ] },
];
