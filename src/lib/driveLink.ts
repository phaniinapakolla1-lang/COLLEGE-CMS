export interface ParsedDriveLink {
  valid: boolean;
  fileId: string | null;
  kind: 'file' | 'document' | 'spreadsheets' | 'presentation' | 'pdf' | 'office' | null;
  previewUrl: string | null;
  openUrl: string;
}

const ALLOWED_GOOGLE_HOSTS = new Set(['drive.google.com', 'docs.google.com']);
const DIRECT_PDF_RE = /\.pdf$/i;
const DIRECT_WORD_RE = /\.(doc|docx)$/i;

export function parseGoogleDriveLink(rawUrl: string): ParsedDriveLink {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { valid: false, fileId: null, kind: null, previewUrl: null, openUrl: '' };

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { valid: false, fileId: null, kind: null, previewUrl: null, openUrl: '' };
  }

  if (url.protocol !== 'https:') {
    return { valid: false, fileId: null, kind: null, previewUrl: null, openUrl: '' };
  }

  if (ALLOWED_GOOGLE_HOSTS.has(url.hostname)) {
    if (url.hostname === 'drive.google.com') {
      const fileMatch = url.pathname.match(/^\/file\/d\/([a-zA-Z0-9_-]+)/);
      const idParam = url.searchParams.get('id');
      // Only /open?id= and /uc?id= are file links; folderview?id= and other paths are folders.
      const idAllowed = url.pathname === '/open' || url.pathname === '/uc';
      const fileId = fileMatch?.[1] || (idAllowed && idParam && /^[a-zA-Z0-9_-]+$/.test(idParam) ? idParam : null);
      if (fileId && fileId.length >= 10) {
        return {
          valid: true,
          fileId,
          kind: 'file',
          previewUrl: `https://drive.google.com/file/d/${fileId}/preview`,
          openUrl: `https://drive.google.com/file/d/${fileId}/view`,
        };
      }
    }

    if (url.hostname === 'docs.google.com') {
      const docMatch = url.pathname.match(/^\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/);
      if (docMatch) {
        const kind = docMatch[1] as 'document' | 'spreadsheets' | 'presentation';
        const fileId = docMatch[2];
        return {
          valid: true,
          fileId,
          kind,
          previewUrl: `https://docs.google.com/${kind}/d/${fileId}/preview`,
          openUrl: `https://docs.google.com/${kind}/d/${fileId}/view`,
        };
      }
    }

    return { valid: false, fileId: null, kind: null, previewUrl: null, openUrl: '' };
  }

  // Also support direct HTTPS .pdf, .doc, and .docx document URLs
  const cleanPath = decodeURIComponent(url.pathname || '');
  if (DIRECT_PDF_RE.test(cleanPath)) {
    return {
      valid: true,
      fileId: null,
      kind: 'pdf',
      previewUrl: url.toString(),
      openUrl: url.toString(),
    };
  }
  if (DIRECT_WORD_RE.test(cleanPath)) {
    return {
      valid: true,
      fileId: null,
      kind: 'office',
      previewUrl: `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(url.toString())}`,
      openUrl: url.toString(),
    };
  }

  return { valid: false, fileId: null, kind: null, previewUrl: null, openUrl: '' };
}