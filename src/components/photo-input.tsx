"use client";

import { useState } from "react";
import { compressPhoto, PHOTO_ERROR } from "@/lib/compress";

/** Campo de foto para formulários. Envia a imagem em base64 no campo "photo". */
export function PhotoInput({ label, photoId, start = "" }: { label: string; photoId?: string | null; /** Foto já escolhida, em base64. */ start?: string }) {
  const [photo, setPhoto] = useState(start);
  const [error, setError] = useState<string>();
  const source = photo || (photoId ? `/api/fotos/${photoId}` : "");
  return (
    <div className="grid gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- foto privada, sem otimização no servidor */}
      {source && <img src={source} alt="Foto anexada" className="max-h-56 rounded-lg object-contain" />}
      <input type="hidden" name="photo" value={photo} />
      <label className="btn w-full cursor-pointer border border-line text-soft hover:text-ink has-focus-visible:outline-2 has-focus-visible:outline-accent">
        {source ? "Trocar foto" : label}
        <input
          type="file" accept="image/*" className="sr-only"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setError(undefined);
            try { setPhoto(await compressPhoto(file)); } catch { setError(PHOTO_ERROR); }
          }}
        />
      </label>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
