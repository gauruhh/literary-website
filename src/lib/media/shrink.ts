/**
 * A chosen photo, drawn smaller in the browser before it is sent: phone photos are large, and the
 * place a photo was taken never leaves the phone this way. Only a convenience: the server checks
 * and draws anew whatever arrives.
 */
export async function shrinkPicture(file: File, side: number, name: string): Promise<File> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.9),
  );
  if (!blob) throw new Error("encode");
  // Browsers that cannot encode WebP return PNG: both are accepted.
  return new File([blob], blob.type === "image/webp" ? `${name}.webp` : `${name}.png`, {
    type: blob.type,
  });
}
