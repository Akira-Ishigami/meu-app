"use client";

import { useState } from "react";

export function CopyText({ text, label = "Endereço do conector" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <input readOnly value={text} aria-label={label} onFocus={(event) => event.target.select()} />
      <button type="button" className="btn border border-line" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true), () => setCopied(false))}>
        {copied ? "Copiado" : "Copiar"}
      </button>
    </div>
  );
}
