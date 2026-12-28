import type { Metadata } from "next";
import { GameFrame } from "@/components/games/frame";
import { Senha } from "@/components/games/senha";

export const metadata: Metadata = { title: "Senha" };

export default function Page() {
  return <GameFrame title="Senha" how="Há 4 cores escondidas, que podem se repetir. Cada tentativa diz quantas estão no lugar e quantas existem em outro lugar."><Senha /></GameFrame>;
}
