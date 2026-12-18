export const ALLOWED_BRANDING_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const ALLOWED_BRANDING_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'] as const;

export const MAX_BRANDING_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

export interface BrandingFileLike {
  name: string;
  type: string;
  size: number;
}

export interface BrandingValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validates uploaded college branding assets (logo, principal signature, official stamp).
 * Restricts uploads to PNG, JPG/JPEG, or WebP up to 2 MB (rejects SVG and other active formats).
 */
export function validateBrandingImageFile(file: BrandingFileLike | null | undefined): BrandingValidationResult {
  if (!file) return { valid: false, error: 'Please select an image file.' };
  const mime = (file.type || '').toLowerCase().trim();
  const name = (file.name || '').toLowerCase().trim();

  const hasAllowedMime = (ALLOWED_BRANDING_MIME_TYPES as readonly string[]).includes(mime);
  const hasAllowedExt = ALLOWED_BRANDING_EXTENSIONS.some((ext) => name.endsWith(ext));

  if (mime === 'image/svg+xml' || name.endsWith('.svg')) {
    return { valid: false, error: 'SVG files are not allowed for college branding. Please upload a PNG, JPG, or WebP image.' };
  }
  if (!hasAllowedMime && !hasAllowedExt) {
    return { valid: false, error: 'Unsupported image format. Please upload a PNG, JPG, or WebP image.' };
  }
  if (mime && !hasAllowedMime) {
    return { valid: false, error: 'Unsupported image MIME type. Please upload a PNG, JPG, or WebP image.' };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The selected image file is empty.' };
  }
  if (file.size > MAX_BRANDING_IMAGE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(2);
    return { valid: false, error: `Image is too large (${mb} MB). Maximum allowed size is 2 MB.` };
  }
  return { valid: true };
}

/**
 * Validates optional college website URL (allows empty string or http/https URLs only).
 */
export function validateCollegeWebsiteUrl(rawUrl: string): BrandingValidationResult {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return { valid: true };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, error: 'Website URL must start with https:// or http://.' };
    }
    return { valid: true };
  } catch {
    return { valid: false, error: 'Please enter a valid website URL (for example, https://college.edu.in).' };
  }
}

export interface CollegeFaviconAsset {
  src: string;
  type: 'image/png' | 'image/jpeg' | 'image/webp';
}

/**
 * Only accepts the same inert raster image formats allowed by college branding uploads.
 * Returning null keeps the packaged SVG favicon as the safe fallback.
 */
export function getCollegeFaviconAsset(rawLogo: unknown): CollegeFaviconAsset | null {
  if (typeof rawLogo !== 'string') return null;
  const value = rawLogo.trim();
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([a-z0-9+/]+={0,2})$/i.exec(value);
  if (!match) return null;
  return {
    src: value,
    type: match[1].toLowerCase() as CollegeFaviconAsset['type'],
  };
}
