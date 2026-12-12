// src/app/safe-url.ts
const SAFE_PROTOCOLS = ['http:', 'https:', 'blob:'];

/** Returns value only if it resolves to http(s) or blob, otherwise '' (blocks javascript:/data: in image sinks). */
export function safeImageSrc(value: string) {
  try {
    const { protocol } = new URL(value, window.location.origin);
    return SAFE_PROTOCOLS.includes(protocol) ? value : '';
  } catch {
    return '';
  }
}
