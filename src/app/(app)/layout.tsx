import { cookies } from "next/headers";
import { AppLock } from "@/components/app-lock";
import { MusicPlayer } from "@/components/music";
import { Nav } from "@/components/nav";
import { PushSync } from "@/components/push-sync";
import { Ringer } from "@/components/ringer";
import { ReminderAlarm } from "@/components/reminder-alarm";
import { loadAgenda } from "@/lib/agenda";
import { alarmItems, wanted } from "@/lib/alarm";
import { wordsFrom } from "@/lib/daily-word";
import { addDays, nowLocal } from "@/lib/dates";
import { loadNotify } from "@/lib/notify";
import { entryRings, loadAlarms } from "@/lib/ring";
import { LOCK_COOKIE } from "@/lib/lock";
import { loadName } from "@/lib/profile";
import { getReading } from "@/lib/queries";
import { withReading } from "@/lib/reading";
import { requireUser } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await requireUser();
  const today = nowLocal().date;
  const tomorrow = addDays(today, 1);
  const [{ count }, words, store, name, agenda, reading, alarms, settings] = await Promise.all([
    supabase.from("passkeys").select("id", { count: "exact", head: true }).is("archived_at", null),
    wordsFrom(today, 7),
    cookies(),
    loadName(supabase),
    loadAgenda(supabase, today, tomorrow),
    getReading(today),
    loadAlarms(supabase),
    loadNotify(supabase),
  ]);
  // O dia seguinte vai junto, para quem deixa o app aberto à noite.
  const entries = withReading(agenda, reading, today);
  const items = [today, tomorrow].flatMap((date) => alarmItems(entries, date));
  return (
    <AppLock lockOn={store.get(LOCK_COOKIE)?.value === "1"} hasPasskey={Boolean(count)} words={words} name={name}>
      <div className="md:pl-56">
        <main className="mx-auto max-w-2xl has-[.music-wide]:max-w-5xl px-5 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(9rem+var(--dock)+var(--alert)+env(safe-area-inset-bottom))] md:pt-10 md:pb-[calc(3rem+var(--dock)+var(--alert))]">
          {children}
        </main>
        <MusicPlayer />
        <Nav />
        <PushSync />
        <ReminderAlarm items={wanted(items, settings)} name={name} settings={settings} />
        <Ringer alarms={alarms} entries={entryRings(entries, settings.tone)} name={name} minutes={settings.every_minutes} showTitle={settings.show_title} />
      </div>
    </AppLock>
  );
}
