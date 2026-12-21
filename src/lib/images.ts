export const IMAGE_BUCKET = 'product-images';

/** כל תמונה נשמרת פעמיים: בגודל מלא ובגרסה קטנה לרשימות (אותו שם עם ‎-t‎) */
export function thumbPath(path: string) {
  return path.replace(/\.jpg$/, '-t.jpg');
}

export function imageUrl(path: string | null | undefined, size: 'full' | 'thumb' = 'full') {
  if (!path) return null;
  const p = size === 'thumb' ? thumbPath(path) : path;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${IMAGE_BUCKET}/${p}`;
}

/** מקטין תמונה בדפדפן ל-JPEG – תמונה מהמצלמה של הטלפון שוקלת 3–8MB, אחרי זה בערך 200KB */
export async function resizeImage(file: Blob, maxSide: number, quality = 0.82): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/jpeg', quality),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
