export type CompressionPreset = 'webp_hq' | 'webp_standard' | 'avif' | 'jxl';

export interface CompressionResult {
  file: File;
  originalBytes: number;
  compressedBytes: number;
  savedPercent: number;
  requestedPreset: CompressionPreset;
  actualMime: string;
  actualLabel: string;
  fallbackUsed: boolean;
}

export const COMPRESSION_PRESETS: {
  id: CompressionPreset;
  label: string;
  shortDescId: string;
  shortDescEn: string;
  mime: string;
  ext: string;
  quality: number;
  maxDimension: number;
}[] = [
  {
    id: 'webp_hq',
    label: 'WebP HQ',
    shortDescId: 'Detail tinggi (92%)',
    shortDescEn: 'High detail (92%)',
    mime: 'image/webp',
    ext: 'webp',
    quality: 0.92,
    maxDimension: 2048,
  },
  {
    id: 'webp_standard',
    label: 'WebP Standar',
    shortDescId: 'Seimbang & hemat (78%)',
    shortDescEn: 'Balanced & compact (78%)',
    mime: 'image/webp',
    ext: 'webp',
    quality: 0.78,
    maxDimension: 1440,
  },
  {
    id: 'avif',
    label: 'AVIF',
    shortDescId: 'Kompresi ultra-hemat modern',
    shortDescEn: 'Ultra-compact modern codec',
    mime: 'image/avif',
    ext: 'avif',
    quality: 0.72,
    maxDimension: 1600,
  },
  {
    id: 'jxl',
    label: 'JPEG XL (JXL)',
    shortDescId: 'Rentang warna luas & tajam',
    shortDescEn: 'Wide-gamut crisp compression',
    mime: 'image/jxl',
    ext: 'jxl',
    quality: 0.82,
    maxDimension: 1800,
  },
];

function formatLabelFromMime(mime: string, preset: CompressionPreset): string {
  if (mime === 'image/avif') return 'AVIF';
  if (mime === 'image/jxl') return 'JPEG XL (JXL)';
  if (mime === 'image/webp') {
    return preset === 'webp_standard' ? 'WebP Standar' : 'WebP HQ';
  }
  if (mime === 'image/png') return 'PNG';
  return 'JPEG';
}

function encodeCanvasBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (blob && blob.type === mime && blob.size > 0) {
            resolve(blob);
          } else {
            resolve(null);
          }
        },
        mime,
        quality
      );
    } catch {
      resolve(null);
    }
  });
}

async function decodeImageSource(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Unable to decode image for browser compression'));
    };
    img.src = url;
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function compressImageForUpload(
  file: File,
  preset: CompressionPreset
): Promise<CompressionResult> {
  const originalBytes = file.size;
  const spec = COMPRESSION_PRESETS.find((p) => p.id === preset) ?? COMPRESSION_PRESETS[0];

  // If the user already selected a pre-encoded AVIF or JXL file matching their preset, pass through cleanly
  const lowerName = file.name.toLowerCase();
  if (
    (preset === 'jxl' && (file.type === 'image/jxl' || lowerName.endsWith('.jxl'))) ||
    (preset === 'avif' && (file.type === 'image/avif' || lowerName.endsWith('.avif')))
  ) {
    const normalizedMime = preset === 'jxl' ? 'image/jxl' : 'image/avif';
    const passthrough = new File([file], file.name, { type: normalizedMime });
    return {
      file: passthrough,
      originalBytes,
      compressedBytes: passthrough.size,
      savedPercent: 0,
      requestedPreset: preset,
      actualMime: normalizedMime,
      actualLabel: spec.label,
      fallbackUsed: false,
    };
  }

  let img: HTMLImageElement;
  try {
    img = await decodeImageSource(file);
  } catch {
    return {
      file,
      originalBytes,
      compressedBytes: file.size,
      savedPercent: 0,
      requestedPreset: preset,
      actualMime: file.type || 'image/jpeg',
      actualLabel: formatLabelFromMime(file.type || 'image/jpeg', preset),
      fallbackUsed: true,
    };
  }

  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > spec.maxDimension || height > spec.maxDimension) {
    const ratio = Math.min(spec.maxDimension / width, spec.maxDimension / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      file,
      originalBytes,
      compressedBytes: file.size,
      savedPercent: 0,
      requestedPreset: preset,
      actualMime: file.type || 'image/jpeg',
      actualLabel: formatLabelFromMime(file.type || 'image/jpeg', preset),
      fallbackUsed: true,
    };
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  // Attempt requested target codec first
  let blob = await encodeCanvasBlob(canvas, spec.mime, spec.quality);
  let fallbackUsed = false;
  let actualExt = spec.ext;

  // Graceful browser fallback when native AVIF/JXL canvas encoder is unavailable
  if (!blob) {
    fallbackUsed = true;
    const fallbackQuality = preset === 'jxl' || preset === 'webp_hq' ? 0.92 : 0.78;
    blob = await encodeCanvasBlob(canvas, 'image/webp', fallbackQuality);
    actualExt = 'webp';
  }

  if (!blob) {
    blob = await encodeCanvasBlob(canvas, 'image/jpeg', 0.85);
    actualExt = 'jpg';
  }

  if (!blob) {
    return {
      file,
      originalBytes,
      compressedBytes: file.size,
      savedPercent: 0,
      requestedPreset: preset,
      actualMime: file.type || 'image/jpeg',
      actualLabel: formatLabelFromMime(file.type || 'image/jpeg', preset),
      fallbackUsed: true,
    };
  }

  const baseName = file.name.replace(/\.[^/.]+$/, '') || 'vz-green-image';
  const compressedFile = new File([blob], `${baseName}.${actualExt}`, {
    type: blob.type,
    lastModified: Date.now(),
  });

  const savedPercent =
    originalBytes > 0
      ? Math.max(0, Math.round(((originalBytes - compressedFile.size) / originalBytes) * 100))
      : 0;

  return {
    file: compressedFile,
    originalBytes,
    compressedBytes: compressedFile.size,
    savedPercent,
    requestedPreset: preset,
    actualMime: blob.type,
    actualLabel: formatLabelFromMime(blob.type, preset),
    fallbackUsed,
  };
}
