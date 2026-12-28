/** Devolve os dados ou interrompe com erro (nas páginas, tratado em error.tsx). */
export function unwrap<T>({ data, error }: { data: T; error: { message: string } | null }) {
  if (error) throw new Error(error.message);
  return data;
}
