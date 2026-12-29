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

export const MAX_PROJECT_IMAGE_WIDTH = 1200;
export const MAX_PROJECT_DATA_URL_LENGTH = 300000;

export function getGoogleDrivePreviewUrl(raw: string): string | null {
  const id = getGoogleDriveId(raw);
  return id ? `https://drive.google.com/file/d/${id}/preview` : null;
}

export function isGoogleDriveFolderUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return (
      parsed.hostname.includes('drive.google.com') &&
      parsed.pathname.includes('/drive/folders/')
    );
  } catch {
    return false;
  }
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const b64 = dataUrl.slice(commaIdx + 1);
  return Math.round((b64.length * 3) / 4);
}

/** Compress an uploaded image client-side via <canvas> to WebP (fallback JPEG). */
export async function compressImageToDataUrl(
  file: File,
  options?: { maxWidth?: number; targetBytes?: number; maxDataUrlLength?: number }
): Promise<string> {
  const maxWidth = options?.maxWidth ?? MAX_THUMB_WIDTH;
  const targetBytes = options?.targetBytes ?? 180 * 1024;
  const maxDataUrlLength = options?.maxDataUrlLength ?? MAX_THUMB_DATA_URL_LENGTH;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Impossible de lire ce fichier image.'));
      el.src = objectUrl;
    });

    const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
    let width = Math.max(1, Math.round(img.naturalWidth * scale));
    let height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas non disponible.');

    const renderAt = (w: number, h: number, quality: number) => {
      canvas.width = w;
      canvas.height = h;
      ctx.drawImage(img, 0, 0, w, h);
      let url = canvas.toDataURL('image/webp', quality);
      if (!url.startsWith('data:image/webp')) {
        url = canvas.toDataURL('image/jpeg', quality);
      }
      return url;
    };

    let dataUrl = renderAt(width, height, 0.8);

    if (estimateDataUrlBytes(dataUrl) > targetBytes || dataUrl.length > maxDataUrlLength) {
      dataUrl = renderAt(width, height, 0.65);
    }

    if (dataUrl.length > maxDataUrlLength) {
      const downscale = 0.75;
      width = Math.max(1, Math.round(width * downscale));
      height = Math.max(1, Math.round(height * downscale));
      dataUrl = renderAt(width, height, 0.6);
    }

    if (dataUrl.length > maxDataUrlLength) {
      width = Math.max(1, Math.round(width * 0.75));
      height = Math.max(1, Math.round(height * 0.75));
      dataUrl = renderAt(width, height, 0.55);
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
