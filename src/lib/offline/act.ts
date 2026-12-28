import type { ActionName, Registry } from "./registry";

/**
 * Ação descrita por nome e argumentos, em vez de uma função pronta.
 * Assim ela pode ser guardada no aparelho e enviada depois, até por uma versão mais nova do app.
 */
export type Act = { name: ActionName; args: unknown[] };

export const act = <N extends ActionName>(name: N, ...args: Partial<Parameters<Registry[N]>>): Act => ({ name, args });
