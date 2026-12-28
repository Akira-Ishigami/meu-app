import { BIBLE_CREDIT } from "@/lib/bible-text";

/** A licença da tradução pede fonte, autores e aviso do que mudou. */
export const BibleCredit = () => (
  <p className="mt-10 text-sm text-soft">
    {BIBLE_CREDIT.text}{" "}
    <a href={BIBLE_CREDIT.license} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-ink">Ver a licença</a>
  </p>
);
