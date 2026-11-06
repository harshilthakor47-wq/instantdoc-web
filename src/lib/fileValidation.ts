export const MAX_FILE_SIZE = 60 * 1024 * 1024;
export const SIZE_LIMIT_LABEL = '60MB';

export const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'] as const;
export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
] as const;

interface MagicByteSpec {
  offset: number;
  bytes: number[];
}

const MAGIC_BYTES: Record<string, MagicByteSpec> = {
  pdf: { offset: 0, bytes: [0x25, 0x50, 0x44, 0x46] },
  jpg: { offset: 0, bytes: [0xff, 0xd8, 0xff] },
  png: { offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47] },
};

export type DetectedFileType = 'pdf' | 'jpg' | 'png' | null;

export const SIZE_ERROR = `File exceeds maximum size limit of ${SIZE_LIMIT_LABEL}.`;
export const FORMAT_ERROR =
  'Invalid file format. Please upload an authentic PDF, JPG, or PNG document.';

export interface FileValidationResult {
  ok: boolean;
  error: string | null;
  detectedType: DetectedFileType;
  sanitizedFileName: string;
}

function getExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '';
}

function hasAllowedExtension(name: string): boolean {
  const ext = getExtension(name);
  return (ALLOWED_EXTENSIONS as readonly string[]).includes(ext);
}

function hasAllowedMimeType(mime: string): boolean {
  return (ALLOWED_MIME_TYPES as readonly string[]).includes(mime);
}

function matchesMagicBytes(
  header: Uint8Array,
  spec: MagicByteSpec
): boolean {
  if (header.length < spec.offset + spec.bytes.length) return false;
  return spec.bytes.every(
    (b, i) => header[spec.offset + i] === b
  );
}

export function detectFileTypeFromHeader(header: Uint8Array): DetectedFileType {
  for (const [type, spec] of Object.entries(MAGIC_BYTES)) {
    if (matchesMagicBytes(header, spec)) return type as DetectedFileType;
  }
  return null;
}

async function readFileHeader(file: File, bytesToRead: number): Promise<Uint8Array> {
  const slice = file.slice(0, bytesToRead);
  const buffer = await slice.arrayBuffer();
  return new Uint8Array(buffer);
}

export function sanitizeFileName(name: string): string {
  const basename = name.split(/[\\/]/).pop() || name;
  return basename
    .replace(/\.\./g, '')
    .replace(/[<>:"'`{}|^\n\r\t]/g, '')
    .replace(/\$\{.*?\}/g, '')
    .replace(/<\/?[^>]*>/g, '')
    .slice(0, 255)
    .trim() || 'uploaded-document';
}

export async function validateFile(file: File): Promise<FileValidationResult> {
  const sanitized = sanitizeFileName(file.name);

  if (file.size > MAX_FILE_SIZE) {
    return { ok: false, error: SIZE_ERROR, detectedType: null, sanitizedFileName: sanitized };
  }

  const extOk = hasAllowedExtension(file.name);
  const mimeOk = hasAllowedMimeType(file.type);

  if (!extOk || !mimeOk) {
    return { ok: false, error: FORMAT_ERROR, detectedType: null, sanitizedFileName: sanitized };
  }

  const header = await readFileHeader(file, 8);
  const detectedType = detectFileTypeFromHeader(header);

  if (!detectedType) {
    return { ok: false, error: FORMAT_ERROR, detectedType: null, sanitizedFileName: sanitized };
  }

  const ext = getExtension(file.name);
  const extMatchesType =
    (detectedType === 'pdf' && ext === '.pdf') ||
    (detectedType === 'jpg' && (ext === '.jpg' || ext === '.jpeg')) ||
    (detectedType === 'png' && ext === '.png');

  if (!extMatchesType) {
    return { ok: false, error: FORMAT_ERROR, detectedType: null, sanitizedFileName: sanitized };
  }

  return { ok: true, error: null, detectedType, sanitizedFileName: sanitized };
}

export function getMimeTypeForDetectedType(detectedType: DetectedFileType): string {
  switch (detectedType) {
    case 'pdf':
      return 'application/pdf';
    case 'jpg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    default:
      return 'application/octet-stream';
  }
}
