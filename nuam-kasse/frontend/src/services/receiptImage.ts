// Decode and resize locally so camera originals and their EXIF metadata stay on the device.
export async function receiptImage(file: File, signal: AbortSignal): Promise<Blob> {
  const unreadable = "Bitte ein lesbares Foto wählen. · กรุณาเลือกรูปภาพที่ชัดเจน";
  if (!file.size || !/^image\/(jpeg|png|webp|heic|heif|avif)$/i.test(file.type)) {
    throw new Error(unreadable);
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error("Bild über 25 MB. · รูปภาพเกิน 25 MB");
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  const canvas = document.createElement("canvas");
  try {
    image.src = url;
    await image.decode().catch(() => { throw new Error(unreadable); });
    signal.throwIfAborted();
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height) throw new Error(unreadable);
    const context = canvas.getContext("2d");
    if (!context) throw new Error(unreadable);
    for (const edge of [2200, 1700, 1280]) {
      const scale = Math.min(1, edge / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
      signal.throwIfAborted();
      if (jpeg && jpeg.size <= 1024 * 1024) return jpeg;
    }
    throw new Error("Bild zu groß. · รูปภาพใหญ่เกินไป");
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = canvas.height = 0;
  }
}
