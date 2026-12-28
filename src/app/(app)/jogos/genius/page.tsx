import type { Metadata } from "next";
import { GameFrame } from "@/components/games/frame";
import { Genius } from "@/components/games/genius";

export const metadata: Metadata = { title: "Genius" };

export default function Page() {
  return <GameFrame title="Genius" how="As cores acendem em ordem. Repita tocando na mesma ordem. A cada rodada entra mais uma."><Genius /></GameFrame>;
}
