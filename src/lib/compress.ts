const MAX_SIDE = 1568;

/** Reduz a foto no próprio aparelho e devolve em base64 (data URL). */
export async function compressPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d")!;
  // Fundo branco para imagens com transparência, já que o JPEG não tem.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.8);
}

export const PHOTO_ERROR = "Não foi possível abrir esta imagem. Tente uma foto JPG ou PNG.";
