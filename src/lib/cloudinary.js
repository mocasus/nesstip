/**
 * Unsigned Cloudinary upload helper for menfess photos, receipts, and QRIS images.
 * Auto-compresses via Cloudinary (`q_auto,f_auto`) and saves only the secure_url in DB.
 * Falls back cleanly to null when env vars aren't configured so Supabase Storage stays working.
 *
 * Env vars (Vercel):
 *   VITE_CLOUDINARY_CLOUD_NAME
 *   VITE_CLOUDINARY_UPLOAD_PRESET
 */
export function isCloudinaryConfigured() {
  const cloud = String(import.meta.env?.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
  const preset = String(import.meta.env?.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();
  return Boolean(cloud && preset);
}

export async function uploadToCloudinary(blobOrFile, folder = 'nesstip') {
  const cloud = String(import.meta.env?.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
  const preset = String(import.meta.env?.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();
  if (!cloud || !preset || !blobOrFile) return null;

  const form = new FormData();
  form.append('file', blobOrFile);
  form.append('upload_preset', preset);
  form.append('folder', String(folder || 'nesstip').replace(/[^a-zA-Z0-9/_-]/g, '_'));

  try {
    const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/image/upload`, {
      method: 'POST',
      body: form
    });
    if (!res.ok) return null;
    const data = await res.json();
    const rawUrl = String(data?.secure_url || '');
    if (!rawUrl) return null;
    // Inject automatic format & quality compression delivery parameters
    return rawUrl.replace('/upload/', '/upload/f_auto,q_auto/');
  } catch {
    return null;
  }
}
