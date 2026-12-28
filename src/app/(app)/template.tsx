/** Remonta a cada troca de tela, para a entrada suave rodar de novo. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
