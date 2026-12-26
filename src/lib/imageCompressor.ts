// Browser-side automatic photo compression + HEIC/HEIF conversion for phone uploads

const MAX_DIMENSION = 1920;
const TARGET_MAX_BYTES = 3.2 * 1024 * 1024; // Keep well below 4-5 MB server cap
const ACCEPTED_DOC_TYPES = ['application/pdf'];

export interface PreparedUploadFile {
  dataUrl: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'image' | 'document';
  wasCompressed: boolean;
}

function isHeicFile(file: File): boolean {
  const type = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  return (
    type === 'image/heic' ||
    type === 'image/heif' ||
    name.endsWith('.heic') ||
    name.endsWith('.heif')
  );
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo selecionado.'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível abrir esta imagem. Tente escolher outra foto.'));
    };
    img.src = objectUrl;
  });
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return dataUrl.length;
  const b64 = dataUrl.slice(commaIdx + 1);
  return Math.floor((b64.length * 3) / 4);
}

function sanitizeBaseName(name: string): string {
  const cleaned = name
    .replace(/\.[^.]+$/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  return cleaned || 'arquivo';
}

export async function prepareImageForUpload(file: File): Promise<PreparedUploadFile> {
  let workingBlob: Blob = file;
  let wasConverted = false;

  if (isHeicFile(file)) {
    try {
      const heic2anyModule = await import('heic2any');
      const converter = heic2anyModule.default || heic2anyModule;
      const converted = await converter({
        blob: file,
        toType: 'image/jpeg',
        quality: 0.88,
      });
      workingBlob = Array.isArray(converted) ? converted[0] : converted;
      wasConverted = true;
    } catch {
      // Safari can decode HEIC natively via <img>; fall through and try canvas decode
    }
  } else if (
    file.type &&
    !file.type.startsWith('image/') &&
    !/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name)
  ) {
    throw new Error('Escolha uma foto (JPG, PNG, WEBP ou foto de iPhone HEIC).');
  }

  // If already a small standard web image (<= 1.2 MB), keep as-is when valid
  if (
    !wasConverted &&
    ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) &&
    file.size <= 1.2 * 1024 * 1024
  ) {
    const dataUrl = await blobToDataUrl(file);
    return {
      dataUrl,
      filename: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      kind: 'image',
      wasCompressed: false,
    };
  }

  // Decode and compress onto canvas
  const img = await loadImageElement(workingBlob);
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  if (!width || !height) {
    throw new Error('A imagem selecionada parece vazia ou corrompida.');
  }

  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    const scale = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Seu navegador não conseguiu processar esta imagem.');
  }

  ctx.drawImage(img, 0, 0, width, height);

  // Prefer WEBP when browser supports it, otherwise JPEG
  const supportsWebp = canvas.toDataURL('image/webp', 0.8).startsWith('data:image/webp');
  const outputMime = supportsWebp ? 'image/webp' : 'image/jpeg';
  const outputExt = supportsWebp ? 'webp' : 'jpg';

  let quality = 0.84;
  let dataUrl = canvas.toDataURL(outputMime, quality);
  let sizeBytes = estimateBase64Bytes(dataUrl);

  while (sizeBytes > TARGET_MAX_BYTES && quality > 0.45) {
    quality = Number((quality - 0.1).toFixed(2));
    dataUrl = canvas.toDataURL(outputMime, quality);
    sizeBytes = estimateBase64Bytes(dataUrl);
  }

  // If still too large, scale down dimensions once more
  if (sizeBytes > TARGET_MAX_BYTES) {
    const shrinkCanvas = document.createElement('canvas');
    shrinkCanvas.width = Math.max(1, Math.round(width * 0.65));
    shrinkCanvas.height = Math.max(1, Math.round(height * 0.65));
    const shrinkCtx = shrinkCanvas.getContext('2d');
    if (shrinkCtx) {
      shrinkCtx.drawImage(canvas, 0, 0, shrinkCanvas.width, shrinkCanvas.height);
      dataUrl = shrinkCanvas.toDataURL(outputMime, 0.72);
      sizeBytes = estimateBase64Bytes(dataUrl);
    }
  }

  if (sizeBytes > 4.5 * 1024 * 1024) {
    throw new Error('A foto continuou muito grande mesmo após otimização. Tente uma imagem menor.');
  }

  return {
    dataUrl,
    filename: `${sanitizeBaseName(file.name)}.${outputExt}`,
    mimeType: outputMime,
    sizeBytes,
    kind: 'image',
    wasCompressed: true,
  };
}

export async function prepareMediaOrDocumentForUpload(file: File): Promise<PreparedUploadFile> {
  const isPdf =
    ACCEPTED_DOC_TYPES.includes(file.type) || file.name.toLowerCase().endsWith('.pdf');
  if (isPdf) {
    if (file.size > 8 * 1024 * 1024) {
      throw new Error('O documento PDF deve ter no máximo 8 MB.');
    }
    const dataUrl = await blobToDataUrl(file);
    return {
      dataUrl,
      filename: `${sanitizeBaseName(file.name)}.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: file.size,
      kind: 'document',
      wasCompressed: false,
    };
  }
  return prepareImageForUpload(file);
}
