import type { Metadata } from "next";
import { GameFrame } from "@/components/games/frame";
import { Jogo2048 } from "@/components/games/jogo-2048";

export const metadata: Metadata = { title: "2048" };

export default function Page() {
  return <GameFrame title="2048" how="Deslize para juntar números iguais. No computador, use as setas."><Jogo2048 /></GameFrame>;
}
