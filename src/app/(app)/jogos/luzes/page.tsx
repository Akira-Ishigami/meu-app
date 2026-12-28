import type { Metadata } from "next";
import { GameFrame } from "@/components/games/frame";
import { Luzes } from "@/components/games/luzes";

export const metadata: Metadata = { title: "Luzes" };

export default function Page() {
  return <GameFrame title="Luzes" how="Tocar em uma luz muda ela e as vizinhas. Apague todas."><Luzes /></GameFrame>;
}
