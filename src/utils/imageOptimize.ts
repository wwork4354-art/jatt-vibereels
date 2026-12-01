import { getIsRamSaverMode } from '../lib/ramSaverMode';

/**
 * Lightweight thumbnail & image compression utilities for 60fps feeds & instant grid loads.
 */

export function optimizeThumbnailUrl(
  url?: string,
  mode: 'grid' | 'hero' = 'grid',
  forceRamSaver?: boolean
): string {
  if (!url || typeof url !== 'string') return '';
  const ramSaver = forceRamSaver ?? getIsRamSaverMode();

  // Optimize YouTube thumbnails: cap to mqdefault.jpg (320x180, ~9KB) to save 70% RAM
  if (url.includes('i.ytimg.com/vi/') || url.includes('i.ytimg.com/vi_webp/')) {
    const cleanUrl = url
      .replace('i.ytimg.com/vi_webp/', 'i.ytimg.com/vi/')
      .replace(/\.(webp)(\?|$)/i, '.jpg$2');
    if (ramSaver || mode === 'grid') {
      return cleanUrl.replace(
        /\/(maxresdefault|sddefault|hqdefault)\.(jpg|webp)/i,
        '/mqdefault.jpg'
      );
    }
    return cleanUrl.replace(/\/maxresdefault\.(jpg|webp)/i, '/hqdefault.jpg');
  }

  // Optimize Unsplash image sizes & quality for fast mobile decoding on 3GB RAM
  if (url.includes('images.unsplash.com/photo-')) {
    const targetW = ramSaver ? (mode === 'grid' ? '320' : '480') : mode === 'grid' ? '480' : '720';
    try {
      const parsed = new URL(url);
      parsed.searchParams.set('auto', 'format');
      parsed.searchParams.set('fit', 'crop');
      parsed.searchParams.set('w', targetW);
      parsed.searchParams.set('q', ramSaver ? '58' : mode === 'grid' ? '70' : '78');
      return parsed.toString();
    } catch {
      return url;
    }
  }

  return url;
}

/**
 * Caps CDN video stream URLs to lightweight 480p/720p tiers when Smart RAM Saver Mode is active,
 * keeping 3GB RAM playback smooth and memory usage well under 80MB.
 */
export function optimizeVideoStreamUrl(url?: string, forceRamSaver?: boolean): string {
  if (!url || typeof url !== 'string') return '';
  if (url.startsWith('blob:') || url.startsWith('data:')) return url;

  const ramSaver = forceRamSaver ?? getIsRamSaverMode();
  if (!ramSaver) return url;

  // Cloudinary video CDN auto-downscale to 720p low-bitrate tier
  if (url.includes('res.cloudinary.com/') && url.includes('/video/upload/')) {
    if (!url.includes('/video/upload/q_auto:low')) {
      return url.replace('/video/upload/', '/video/upload/q_auto:low,vc_auto,w_720,c_limit/');
    }
    return url;
  }

  try {
    const parsed = new URL(url);
    const wParam = parsed.searchParams.get('w');
    if (wParam && Number(wParam) > 720) {
      parsed.searchParams.set('w', '720');
    }
    const qParam = parsed.searchParams.get('quality');
    if (qParam && /^(1080p|1440p|2160p|4k|uhd|hd)$/i.test(qParam)) {
      parsed.searchParams.set('quality', 'sd');
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

export function compressImageFile(
  file: File,
  maxDim = 1080,
  quality = 0.8
): Promise<File> {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/') || file.type === 'image/gif') {
      resolve(file);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        // Skip re-encoding if already small and under 220KB
        if (scale === 1 && file.size < 220_000) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }

        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob || blob.size >= file.size) {
              resolve(file);
              return;
            }
            const cleanBase = file.name.replace(/\.[^/.]+$/, '');
            resolve(new File([blob], `${cleanBase}.jpg`, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          quality
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}
