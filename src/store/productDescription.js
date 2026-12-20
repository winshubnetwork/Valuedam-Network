import DOMPurify from 'dompurify';

const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'strike',
  'ul',
  'ol',
  'li',
  'h2',
  'h3',
  'h4',
  'blockquote',
  'a',
  'div',
  'span',
  'figure',
  'figcaption',
  'img',
  'iframe',
  'hr',
  'pre',
  'code',
];

const ALLOWED_ATTR = [
  'href',
  'src',
  'alt',
  'title',
  'target',
  'rel',
  'width',
  'height',
  'style',
  'class',
  'loading',
  'decoding',
  'allow',
  'allowfullscreen',
  'frameborder',
  'referrerpolicy',
  'data-youtube-video',
  'data-vimeo-video',
];

const SAFE_STYLE_PROPERTIES = new Set([
  'color',
  'background-color',
  'text-align',
  'width',
  'height',
  'max-width',
  'aspect-ratio',
  'display',
  'margin',
  'margin-left',
  'margin-right',
  'border-radius',
]);

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function isHttpUrl(value) {
  try {
    const url = new URL(String(value || '').trim());

    return ['http:', 'https:'].includes(url.protocol);
  } catch {
    return false;
  }
}

function isSafeLink(value) {
  const input = String(value || '').trim();

  if (!input) return false;

  if (/^mailto:/i.test(input)) {
    return /^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(input);
  }

  return isHttpUrl(input);
}

function isSafeVideoEmbed(value) {
  if (!isHttpUrl(value)) return false;

  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();

    const youtubeHosts = [
      'www.youtube.com',
      'youtube.com',
      'www.youtube-nocookie.com',
      'youtube-nocookie.com',
    ];

    if (youtubeHosts.includes(host)) {
      return /^\/embed\/[a-zA-Z0-9_-]{11}\/?$/.test(
        url.pathname
      );
    }

    if (host === 'player.vimeo.com') {
      return /^\/video\/\d+\/?$/.test(url.pathname);
    }

    return false;
  } catch {
    return false;
  }
}

function isSafeCssValue(property, value) {
  const normalized = String(value || '').trim();

  if (!normalized) return false;

  if (
    /url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:/i.test(
      normalized
    )
  ) {
    return false;
  }

  if (property === 'color' || property === 'background-color') {
    return (
      /^#[0-9a-f]{3,8}$/i.test(normalized) ||
      /^rgba?\([\d\s.,%]+\)$/i.test(normalized) ||
      /^hsla?\([\d\s.,%deg]+\)$/i.test(normalized) ||
      /^[a-z]{1,24}$/i.test(normalized)
    );
  }

  if (property === 'text-align') {
    return ['left', 'right', 'center', 'justify'].includes(
      normalized.toLowerCase()
    );
  }

  if (
    property === 'width' ||
    property === 'max-width'
  ) {
    return /^(100%|auto|\d{1,4}(?:\.\d+)?(?:px|%))$/i.test(
      normalized
    );
  }

  if (property === 'height') {
    return /^(auto|\d{1,4}(?:\.\d+)?px)$/i.test(normalized);
  }

  if (property === 'aspect-ratio') {
    return /^\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?$/.test(
      normalized
    );
  }

  if (property === 'display') {
    return ['block', 'inline-block'].includes(
      normalized.toLowerCase()
    );
  }

  if (
    property === 'margin' ||
    property === 'margin-left' ||
    property === 'margin-right'
  ) {
    return /^(auto|0|0 auto|[\d.]+(?:px|%)(?:\s+[\d.]+(?:px|%))?)$/i.test(
      normalized
    );
  }

  if (property === 'border-radius') {
    return /^\d{1,3}(?:\.\d+)?px$/.test(normalized);
  }

  return false;
}

function sanitizeInlineStyle(styleValue) {
  const declarations = String(styleValue || '')
    .split(';')
    .map(item => item.trim())
    .filter(Boolean);

  const safeDeclarations = [];

  for (const declaration of declarations) {
    const separator = declaration.indexOf(':');

    if (separator === -1) continue;

    const property = declaration
      .slice(0, separator)
      .trim()
      .toLowerCase();

    const value = declaration
      .slice(separator + 1)
      .trim();

    if (!SAFE_STYLE_PROPERTIES.has(property)) continue;

    if (!isSafeCssValue(property, value)) continue;

    safeDeclarations.push(`${property}: ${value}`);
  }

  return safeDeclarations.join('; ');
}

function sanitizeElementAttributes(element) {
  const tag = element.tagName.toLowerCase();

  if (element.hasAttribute('style')) {
    const safeStyle = sanitizeInlineStyle(
      element.getAttribute('style')
    );

    if (safeStyle) {
      element.setAttribute('style', safeStyle);
    } else {
      element.removeAttribute('style');
    }
  }

  if (tag === 'a') {
    const href = element.getAttribute('href');

    if (!isSafeLink(href)) {
      element.removeAttribute('href');
      element.removeAttribute('target');
      element.removeAttribute('rel');
    } else if (/^https?:/i.test(href)) {
      element.setAttribute('target', '_blank');
      element.setAttribute('rel', 'noopener noreferrer');
    }
  }

  if (tag === 'img') {
    const src = element.getAttribute('src');

    if (!isHttpUrl(src)) {
      element.remove();
      return;
    }

    element.setAttribute('loading', 'lazy');
    element.setAttribute('decoding', 'async');

    const width = Number.parseInt(
      element.getAttribute('width'),
      10
    );

    if (Number.isFinite(width)) {
      element.setAttribute(
        'width',
        String(Math.min(2000, Math.max(50, width)))
      );
    } else {
      element.removeAttribute('width');
    }

    element.removeAttribute('height');
  }

  if (tag === 'iframe') {
    const src = element.getAttribute('src');

    if (!isSafeVideoEmbed(src)) {
      element.remove();
      return;
    }

    element.setAttribute('loading', 'lazy');
    element.setAttribute('frameborder', '0');
    element.setAttribute(
      'allow',
      'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen'
    );
    element.setAttribute('allowfullscreen', 'true');
    element.setAttribute(
      'referrerpolicy',
      'strict-origin-when-cross-origin'
    );

    element.setAttribute('width', '640');
    element.setAttribute('height', '360');
  }

  if (tag === 'div') {
    const isYoutube = element.hasAttribute('data-youtube-video');
    const isVimeo = element.hasAttribute('data-vimeo-video');

    if (isYoutube || isVimeo) {
      element.className = 'product-description-video';
    } else {
      element.removeAttribute('class');
    }
  }

  if (tag === 'figure') {
    element.className = 'product-description-image';
  }

  if (tag === 'figcaption') {
    element.removeAttribute('class');
  }
}

function plainTextToHtml(value) {
  const text = String(value ?? '').trim();

  if (!text) return '';

  return text
    .split(/\r?\n/)
    .map(line => {
      const escaped = escapeHtml(line);

      return escaped
        ? `<p>${escaped}</p>`
        : '<p></p>';
    })
    .join('');
}

/**
 * Sanitizes product description HTML.
 * This function is used both before saving and when displaying products.
 */
export function sanitizeProductDescription(value) {
  if (value === null || value === undefined) {
    return '';
  }

  const input = String(value).trim();

  if (!input) return '';

  if (typeof window === 'undefined' || !window.DOMParser) {
    return escapeHtml(input);
  }

  const cleanHtml = DOMPurify.sanitize(input, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,

    ALLOW_DATA_ATTR: false,

    ADD_ATTR: [
      'data-youtube-video',
      'data-vimeo-video',
    ],

    ALLOW_ARIA_ATTR: false,

    RETURN_TRUSTED_TYPE: false,
  });

  const parser = new DOMParser();

  const documentNode = parser.parseFromString(
    cleanHtml,
    'text/html'
  );

  const elements = Array.from(
    documentNode.body.querySelectorAll('*')
  );

  elements.forEach(element => {
    if (element.isConnected) {
      sanitizeElementAttributes(element);
    }
  });

  return documentNode.body.innerHTML;
}

/**
 * Converts either old plain text descriptions or existing HTML descriptions
 * into safe HTML suitable for the editor.
 */
export function descriptionToEditorHtml(value) {
  if (value === null || value === undefined) {
    return '';
  }

  const input = String(value);

  if (!input.trim()) {
    return '';
  }

  const looksLikeHtml = /<\/?[a-z][\s\S]*?>/i.test(input);

  if (looksLikeHtml) {
    return sanitizeProductDescription(input);
  }

  return sanitizeProductDescription(
    plainTextToHtml(input)
  );
}