import { getIsRamSaverMode } from '../lib/ramSaverMode';

/**
 * Lightweight thumbnail, video stream & Cloudinary optimization utilities
 * for millisecond playback on 3GB RAM phones and slow mobile networks.
 */

const AUDIO_EXT_RE = /\.(mp3|m4a|wav|aac|ogg|opus)(\?|$)/i;
const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|mkv)(\?|$)/i;

/**
 * Safely injects Cloudinary delivery transformations right after `/image/upload/` or `/video/upload/`
 * without duplicating transforms if already present.
 */
function injectCloudinaryTransform(
  url: string,
  segment: '/image/upload/' | '/video/upload/',
  transform: string
): string {
  const idx = url.indexOf(segment);
  if (idx === -1) return url;

  const prefix = url.slice(0, idx + segment.length);
  const rest = url.slice(idx + segment.length);
  if (!rest) return url;

  const firstPart = rest.split('/')[0] || '';
  const alreadyHasAuto =
    firstPart.includes('q_auto') && firstPart.includes('f_auto');
  if (alreadyHasAuto) {
    return url;
  }

  // If the first path part already contains transformation flags (e.g. w_720,c_limit or e_...),
  // prepend missing auto flags cleanly into that transform segment instead of creating invalid URLs.
  const isVersionOrAsset = /^v\d+$/.test(firstPart) || firstPart.includes('.');
  if (!isVersionOrAsset && (firstPart.includes(',') || /^[a-z]{1,3}_/.test(firstPart))) {
    const restAfterFirst = rest.slice(firstPart.length);
    return `${prefix}${transform},${firstPart}${restAfterFirst}`;
  }

  return `${prefix}${transform}/${rest}`;
}

/**
 * Generates an instant first-frame JPEG/WebP thumbnail from any Cloudinary-hosted video URL
 * so reels show a crisp poster immediately with zero black-screen buffering.
 */
export function getCloudinaryVideoPosterUrl(
  videoUrl?: string,
  forceRamSaver?: boolean
): string {
  if (!videoUrl || typeof videoUrl !== 'string') return '';
  if (!videoUrl.includes('res.cloudinary.com/') || !videoUrl.includes('/video/upload/')) {
    return '';
  }
  if (AUDIO_EXT_RE.test(videoUrl)) return '';

  const ramSaver = forceRamSaver ?? getIsRamSaverMode();
  const widthCap = ramSaver ? 360 : 480;
  const transformed = injectCloudinaryTransform(
    videoUrl,
    '/video/upload/',
    `so_0,q_auto,f_auto,w_${widthCap},c_limit`
  );
  return VIDEO_EXT_RE.test(transformed)
    ? transformed.replace(VIDEO_EXT_RE, '.jpg$2')
    : `${transformed}.jpg`;
}

export function optimizeThumbnailUrl(
  url?: string,
  mode: 'grid' | 'hero' = 'grid',
  forceRamSaver?: boolean
): string {
  if (!url || typeof url !== 'string') return '';
  const ramSaver = forceRamSaver ?? getIsRamSaverMode();

  // Auto-optimize all Cloudinary image URLs with q_auto,f_auto (+ responsive width cap)
  if (url.includes('res.cloudinary.com/') && url.includes('/image/upload/')) {
    const widthCap = ramSaver ? (mode === 'grid' ? 320 : 480) : mode === 'grid' ? 480 : 1080;
    const qFlag = ramSaver ? 'q_auto:eco' : 'q_auto';
    return injectCloudinaryTransform(
      url,
      '/image/upload/',
      `${qFlag},f_auto,w_${widthCap},c_limit`
    );
  }

  // If a Cloudinary video URL is used as thumbnail/poster, generate instant frame-0 image
  if (url.includes('res.cloudinary.com/') && url.includes('/video/upload/')) {
    return getCloudinaryVideoPosterUrl(url, ramSaver) || url;
  }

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
 * Automatically injects q_auto,f_auto,vc_auto into all Cloudinary video URLs
 * and caps resolution to 720p on Smart RAM Saver Mode / 3GB RAM phones.
 */
export function optimizeVideoStreamUrl(url?: string, forceRamSaver?: boolean): string {
  if (!url || typeof url !== 'string') return '';
  if (url.startsWith('blob:') || url.startsWith('data:')) return url;

  const ramSaver = forceRamSaver ?? getIsRamSaverMode();

  // Cloudinary video/audio CDN optimization
  if (url.includes('res.cloudinary.com/') && url.includes('/video/upload/')) {
    if (AUDIO_EXT_RE.test(url)) {
      return injectCloudinaryTransform(url, '/video/upload/', 'q_auto,f_auto');
    }
    const transform = ramSaver
      ? 'q_auto:low,f_auto,vc_auto,w_720,c_limit'
      : 'q_auto,f_auto,vc_auto';
    return injectCloudinaryTransform(url, '/video/upload/', transform);
  }

  // Cloudinary image post optimization if passed directly
  if (url.includes('res.cloudinary.com/') && url.includes('/image/upload/')) {
    return optimizeThumbnailUrl(url, ramSaver ? 'grid' : 'hero', ramSaver);
  }

  if (!ramSaver) return url;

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
