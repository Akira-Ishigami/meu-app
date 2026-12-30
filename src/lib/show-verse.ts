/** Leva até um versículo da página aberta e o deixa destacado. */
export function showVerse(verse: number) {
  const target = document.getElementById(`v${verse}`);
  if (!target) return;
  document.querySelectorAll<HTMLElement>(".verse[data-linked]").forEach((v) => delete v.dataset.linked);
  target.dataset.linked = "true";
  target.scrollIntoView({ block: "center" });
}
