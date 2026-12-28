/**
 * Palavras-chave da busca na Bíblia. Cada uma procura as palavras de `terms` e abre com os versículos de `start`.
 * Sem asterisco vale a palavra inteira ("fé" não traz "fez"); com ele, o começo ("ansios*" acha ansioso e ansiosos).
 */
export type Theme = { slug: string; name: string; terms: string[]; start: string[] };

export const THEME_GROUPS: { title: string; themes: Theme[] }[] = [
  { title: "Quando me sinto", themes: [
    { slug: "ansiedade", name: "Ansiedade", terms: ["ansiedade", "ansios*"], start: ["Filipenses 4:6", "1 Pedro 5:7", "Mateus 6:34"] },
    { slug: "medo", name: "Medo", terms: ["medo", "não temas", "não temais"], start: ["Isaías 41:10", "Salmos 27:1", "2 Timóteo 1:7"] },
    { slug: "tristeza", name: "Tristeza", terms: ["tristeza*", "triste*", "choro", "quebrantad*"], start: ["Salmos 34:18", "Salmos 30:5", "João 16:20"] },
    { slug: "cansaco", name: "Cansaço", terms: ["cansad*", "cansar*", "descans*", "fatig*"], start: ["Mateus 11:28", "Isaías 40:31", "Gálatas 6:9"] },
    { slug: "raiva", name: "Raiva", terms: ["furor", "irar*", "irrit*"], start: ["Tiago 1:19", "Efésios 4:26", "Provérbios 15:1"] },
    { slug: "angustia", name: "Angústia", terms: ["angústia*", "aflição", "aflições", "tribulaç*"], start: ["Salmos 46:1", "João 16:33", "Romanos 12:12"] },
  ] },
  { title: "O que eu busco", themes: [
    { slug: "fe", name: "Fé", terms: ["fé"], start: ["Hebreus 11:1", "Romanos 10:17", "Marcos 11:22"] },
    { slug: "esperanca", name: "Esperança", terms: ["esperança"], start: ["Romanos 15:13", "Jeremias 29:11", "Lamentações 3:21"] },
    { slug: "paz", name: "Paz", terms: ["paz", "pacific*"], start: ["João 14:27", "Isaías 26:3", "Mateus 5:9"] },
    { slug: "forca", name: "Força", terms: ["força", "forças", "fortalec*", "fortaleza"], start: ["Isaías 40:31", "Filipenses 4:13", "Efésios 6:10"] },
    { slug: "sabedoria", name: "Sabedoria", terms: ["sabedoria"], start: ["Tiago 1:5", "Provérbios 9:10", "Provérbios 2:6"] },
    { slug: "alegria", name: "Alegria", terms: ["alegr*", "jubil*"], start: ["Neemias 8:10", "Salmos 118:24", "1 Tessalonicenses 5:16"] },
    { slug: "protecao", name: "Proteção", terms: ["refúgio", "escudo", "proteg*", "proteção", "abrigo"], start: ["Salmos 91:1", "Salmos 46:1", "Provérbios 18:10"] },
    { slug: "cura", name: "Cura", terms: ["cura", "curar*", "curou", "curad*", "sarar*", "sarou"], start: ["Jeremias 17:14", "Salmos 103:3", "Tiago 5:16"] },
  ] },
  { title: "Vida com Deus", themes: [
    { slug: "oracao", name: "Oração", terms: ["oração", "orações", "orai", "orar*", "orava*", "orando", "súplica*"], start: ["Mateus 6:9", "1 Tessalonicenses 5:17", "Jeremias 33:3"] },
    { slug: "perdao", name: "Perdão", terms: ["perdão", "perdoa*", "perdoe*", "perdoou"], start: ["1 João 1:9", "Colossenses 3:13", "Mateus 6:14"] },
    { slug: "graca", name: "Graça", terms: ["graça", "misericórdia*"], start: ["Efésios 2:8", "2 Coríntios 12:9", "Lamentações 3:22"] },
    { slug: "gratidao", name: "Gratidão", terms: ["gratidão", "agradec*", "graças"], start: ["1 Tessalonicenses 5:18", "Salmos 103:2", "Salmos 107:1"] },
    { slug: "salvacao", name: "Salvação", terms: ["salvação", "salvos", "vida eterna"], start: ["João 3:16", "Romanos 10:9", "Efésios 2:8"] },
    { slug: "promessa", name: "Promessas", terms: ["promessa*", "prometeu", "prometid*"], start: ["2 Coríntios 1:20", "Hebreus 10:23", "Josué 1:9"] },
  ] },
  { title: "Dia a dia", themes: [
    { slug: "familia", name: "Família", terms: ["tua família", "teu pai", "tua mãe", "vossos filhos", "teus filhos", "vossos pais"], start: ["Josué 24:15", "Provérbios 22:6", "Efésios 6:1"] },
    { slug: "casamento", name: "Casamento", terms: ["marido*", "esposa*", "casamento", "uma só carne"], start: ["Gênesis 2:24", "Efésios 5:25", "Eclesiastes 4:9"] },
    { slug: "amizade", name: "Amizade", terms: ["amigo", "amigos", "companheiro*"], start: ["Provérbios 17:17", "João 15:13", "Provérbios 27:17"] },
    { slug: "amor", name: "Amor", terms: ["amor", "amai*", "amarás", "ameis"], start: ["1 Coríntios 13:4", "1 João 4:19", "João 13:34"] },
    { slug: "trabalho", name: "Trabalho", terms: ["trabalh*", "diligen*", "preguiç*"], start: ["Colossenses 3:23", "Provérbios 16:3", "Provérbios 6:6"] },
    { slug: "dinheiro", name: "Dinheiro", terms: ["dinheiro", "riqueza*", "dívida*", "empresta*", "dízimo*"], start: ["Hebreus 13:5", "Mateus 6:24", "Provérbios 21:5"] },
    { slug: "palavras", name: "Língua e palavras", terms: ["língua", "lábios"], start: ["Provérbios 18:21", "Tiago 3:5", "Salmos 141:3"] },
    { slug: "humildade", name: "Humildade", terms: ["humild*", "manso*", "mansidão"], start: ["Filipenses 2:3", "Miqueias 6:8", "Tiago 4:6"] },
  ] },
];

export const THEMES = THEME_GROUPS.flatMap((g) => g.themes);
