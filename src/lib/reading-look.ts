/** Cor da página e letra da leitura. Ficam no aparelho e as cores estão em globals.css. */
export const PAGES = { amarela: "Amarela", creme: "Creme", sepia: "Sépia", branca: "Branca", noite: "Noite", escura: "Escura" } as const;
export const FONTS = { arial: "Arial", verdana: "Verdana", georgia: "Georgia", palatino: "Palatino", times: "Times", app: "Do app" } as const;
export type PageColor = keyof typeof PAGES;
export type ReadingFont = keyof typeof FONTS;

const PAGE_KEY = "leitura-pagina";
const FONT_KEY = "leitura-letra";

/** Roda antes de a tela aparecer, para a página não piscar em outra cor. */
export const LOOK_SCRIPT = `(()=>{const d=document.documentElement.dataset,g=(k,o)=>{try{const v=localStorage.getItem(k);if(o.includes(v))return v}catch{}return o[0]};
d.pagina=g("${PAGE_KEY}",${JSON.stringify(Object.keys(PAGES))});d.letra=g("${FONT_KEY}",${JSON.stringify(Object.keys(FONTS))})})()`;

const listeners = new Set<() => void>();
export const subscribeLook = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const pageColor = () => (document.documentElement.dataset.pagina ?? "amarela") as PageColor;
export const readingFont = () => (document.documentElement.dataset.letra ?? "arial") as ReadingFont;

export function setPageColor(value: PageColor) {
  document.documentElement.dataset.pagina = value;
  localStorage.setItem(PAGE_KEY, value);
  listeners.forEach((l) => l());
}
export function setReadingFont(value: ReadingFont) {
  document.documentElement.dataset.letra = value;
  localStorage.setItem(FONT_KEY, value);
  listeners.forEach((l) => l());
}
