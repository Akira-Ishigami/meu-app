import type { Metadata } from "next";
import { NotebookPage } from "@/components/notebook";

export const metadata: Metadata = { title: "Folha nova" };

export default function NewNotePage() {
  return <NotebookPage page={0} total={0} />;
}
