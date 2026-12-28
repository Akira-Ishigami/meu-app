"use client";

import { useRouter } from "next/navigation";
import { startTransition } from "react";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  return (
    <div className="grid justify-items-start gap-4 py-6">
      <h1 className="font-display text-2xl font-semibold">Não foi possível carregar</h1>
      <p className="text-soft">Verifique a conexão. Seus dados não foram alterados.</p>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => startTransition(() => { router.refresh(); reset(); })}
      >
        Tentar de novo
      </button>
    </div>
  );
}
