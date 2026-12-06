export const CLOUDINARY_CLOUD_NAME = 'yyynopud';
export const CLOUDINARY_UPLOAD_PRESET = 'jatt_vibereels';
export const CLOUDINARY_ENDPOINT_BASE = 'https://cloudinary.com';
export const CLOUDINARY_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/auto/upload`;

function resolveUploadFilename(
  fileOrBlob: File | Blob,
  folder: 'posts' | 'avatars' | 'audio',
  filenameHint?: string
): string {
  if (filenameHint && filenameHint.trim()) {
    return filenameHint.trim();
  }
  if (typeof File !== 'undefined' && fileOrBlob instanceof File && fileOrBlob.name) {
    return fileOrBlob.name;
  }
  const mimeExt = fileOrBlob.type?.split('/').pop()?.split(';')[0]?.split('+')[0]?.toLowerCase();
  const ext =
    mimeExt || (folder === 'avatars' ? 'jpg' : folder === 'audio' ? 'mp3' : 'mp4');
  return `${folder}-${Date.now()}.${ext}`;
}

/**
 * Uploads video, image, avatar, or audio media directly to Cloudinary (unsigned preset)
 * and returns the resulting HTTPS `secure_url` for storage in Supabase DB.
 */
export async function uploadMediaToCloudinary(
  fileOrBlob: File | Blob,
  folder: 'posts' | 'avatars' | 'audio' = 'posts',
  filenameHint?: string
): Promise<string | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return null;
  }

  try {
    const filename = resolveUploadFilename(fileOrBlob, folder, filenameHint);
    const formData = new FormData();
    formData.append('file', fileOrBlob, filename);
    formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

    const response = await fetch(CLOUDINARY_UPLOAD_URL, {
      method: 'POST',
      body: formData,
    });

    const payload = (await response.json().catch(() => null)) as {
      secure_url?: string;
      url?: string;
      error?: { message?: string };
    } | null;

    if (!response.ok) {
      console.warn(
        'Cloudinary upload error:',
        payload?.error?.message || `HTTP ${response.status}`
      );
      return null;
    }

    if (typeof payload?.secure_url === 'string' && payload.secure_url.startsWith('https://')) {
      return payload.secure_url;
    }

    if (typeof payload?.url === 'string' && payload.url.startsWith('http')) {
      return payload.url.replace(/^http:\/\//i, 'https://');
    }

    return null;
  } catch (err) {
    console.warn('Cloudinary upload failed:', err);
    return null;
  }
}
