import type { Metadata } from "next";
import { GamesHub } from "@/components/games/hub";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Jogos" };

export default function GamesPage() {
  return (
    <>
      <PageHeader title="Jogos" />
      <p className="mb-5 text-soft">Uma pausa curta. Todos funcionam sem internet.</p>
      <GamesHub />
    </>
  );
}
