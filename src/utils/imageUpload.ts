export const MAX_THUMB_WIDTH = 800;
export const MAX_THUMB_BYTES = 250 * 1024; // ~250 KB hard cap for Firestore Spark safety
export const MAX_THUMB_DATA_URL_LENGTH = 350000;

export function isSafeHttpsUrl(raw: string): boolean {
  if (!raw.trim()) return false;
  try {
    return new URL(raw.trim()).protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidDataImageUrl(raw: string): boolean {
  return /^data:image\/(webp|jpeg|png);base64,.+/.test(raw) && raw.length <= MAX_THUMB_DATA_URL_LENGTH;
}

export function isSafeThumbnailValue(raw: string): boolean {
  const v = raw.trim();
  if (!v) return true;
  return isSafeHttpsUrl(v) || isValidDataImageUrl(v);
}

export function getGoogleDriveId(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.hostname.includes('drive.google.com')) {
      const fileMatch = parsed.pathname.match(/\/file\/d\/([^/]+)/);
      if (fileMatch && fileMatch[1]) return fileMatch[1];
      const idParam = parsed.searchParams.get('id');
      if (idParam) return idParam;
    }
  } catch {
    return null;
  }
  return null;
}

export function toDirectImageUrl(raw: string): string {
  const id = getGoogleDriveId(raw);
  return id ? `https://drive.google.com/uc?export=view&id=${id}` : raw.trim();
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const b64 = dataUrl.slice(commaIdx + 1);
  return Math.round((b64.length * 3) / 4);
}

/** Compress an uploaded image client-side via <canvas> to max 800px WebP (fallback JPEG). */
export async function compressImageToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Impossible de lire ce fichier image.'));
      el.src = objectUrl;
    });

    const scale = img.naturalWidth > MAX_THUMB_WIDTH ? MAX_THUMB_WIDTH / img.naturalWidth : 1;
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas non disponible.');
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL('image/webp', 0.78);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    }

    if (estimateDataUrlBytes(dataUrl) > 180 * 1024) {
      const mime = dataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
      dataUrl = canvas.toDataURL(mime, 0.62);
    }

    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function resolveThumbnailSrc(raw?: string): string | null {
  if (!raw || !raw.trim()) return null;
  const v = raw.trim();
  if (!isSafeThumbnailValue(v)) return null;
  return v.startsWith('data:image/') ? v : toDirectImageUrl(v);
}
