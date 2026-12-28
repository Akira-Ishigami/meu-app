/** Igual à função note_search_text do banco: sem acentos e em minúsculas. */
export const normalizeSearch = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Trata %, _ e \ como texto comum no ILIKE. */
export const escapeLike = (text: string) => text.replace(/[\\%_]/g, "\\$&");

export const parseTags = (text: string) => [
  ...new Set(text.split(",").map((t) => t.trim().replace(/^#/, "")).filter(Boolean)),
];
