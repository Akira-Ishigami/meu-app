import type { Metadata } from "next";
import Link from "next/link";
import { DeviceNotifications, ToneField } from "@/components/alarm-controls";
import { FormSheet } from "@/components/form-sheet";
import { Field, List, PageHeader, Section } from "@/components/ui";
import { act } from "@/lib/offline/act";
import { loadNotify, phraseList } from "@/lib/notify";
import { TONES } from "@/lib/sound";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notificações" };

const check = "flex min-h-11 items-center gap-3";

export default async function NotificationsPage() {
  const s = await loadNotify(await requireUser());
  const kinds = [s.reminders && "lembretes", s.tasks && "tarefas", s.reading && "leitura bíblica"].filter(Boolean).join(", ");
  const phrases = phraseList(s.phrases);
  const rows: [string, string][] = [
    ["Avisar sobre", kinds ? kinds[0].toUpperCase() + kinds.slice(1) : "Nada"],
    ["Som", TONES[s.tone].label],
    ["Insistir", `A cada ${s.every_minutes} minutos, até marcar`],
    ["Silêncio", s.quiet_from ? `Das ${s.quiet_from} às ${s.quiet_to}` : "Nenhum"],
    ["Texto", phrases.length ? `${phrases.length} ${phrases.length === 1 ? "frase sua" : "frases suas"}` : "Frases do app"],
    ["Na tela do celular", s.show_title ? "Mostra o que é" : "Esconde o que é"],
  ];
  return (
    <>
      <PageHeader title="Notificações">
        <FormSheet title="Personalizar" trigger="Mudar" action={act("saveNotify")}>
          <fieldset>
            <legend className="text-sm text-soft">Avisar sobre</legend>
            <label className={check}><input type="checkbox" name="reminders" defaultChecked={s.reminders} className="size-5 accent-accent" />Lembretes</label>
            <label className={check}><input type="checkbox" name="tasks" defaultChecked={s.tasks} className="size-5 accent-accent" />Tarefas com horário</label>
            <label className={check}><input type="checkbox" name="reading" defaultChecked={s.reading} className="size-5 accent-accent" />Leitura bíblica</label>
          </fieldset>
          <ToneField value={s.tone} />
          <Field label="Insistir a cada">
            <select name="every_minutes" defaultValue={s.every_minutes}>{[5, 10, 15, 30].map((n) => <option key={n} value={n}>{n} minutos</option>)}</select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Silêncio das"><input type="time" name="quiet_from" defaultValue={s.quiet_from ?? ""} /></Field>
            <Field label="Até"><input type="time" name="quiet_to" defaultValue={s.quiet_to ?? ""} /></Field>
          </div>
          <p className="-mt-2 text-sm text-soft">No silêncio o aviso aparece sem som. O despertador toca do mesmo jeito.</p>
          <Field label="Suas frases, uma por linha (vazio: frases do app)">
            <textarea name="phrases" rows={4} maxLength={4000} defaultValue={s.phrases} placeholder={"{nome}, está na hora\nBora fazer {tarefa}?"} />
          </Field>
          <p className="-mt-2 text-sm text-soft">Escreva {"{nome}"} para o seu nome e {"{tarefa}"} para o que está na hora. As frases não se repetem até todas aparecerem.</p>
          <label className={check}><input type="checkbox" name="show_title" defaultChecked={s.show_title} className="size-5 shrink-0 accent-accent" />Mostrar o que é na notificação do celular</label>
        </FormSheet>
      </PageHeader>
      <List>
        {rows.map(([label, value]) => (
          <li key={label} className="flex items-baseline justify-between gap-6 py-3"><span className="shrink-0 text-soft">{label}</span><span className="text-right">{value}</span></li>
        ))}
      </List>
      <Section title="Neste aparelho">
        <div className="mt-2 rounded-2xl bg-surface p-4">
          <DeviceNotifications tone={s.tone} />
          <p className="mt-4 text-sm text-soft">Com o app fechado, cada item chama na hora e mais duas vezes. Com o app aberto, ele insiste até você marcar. Celular sem internet não recebe.</p>
        </div>
      </Section>
      <Link href="/despertador" className="mt-4 inline-flex min-h-10 items-center text-sm text-soft hover:text-ink">Ver despertadores</Link>
    </>
  );
}
