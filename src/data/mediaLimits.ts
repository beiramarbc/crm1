/** Limite por arquivo de foto/vídeo no cadastro de imóvel. */
export const MAX_PROPERTY_MEDIA_BYTES = 250 * 1024 * 1024;
export const MAX_PROPERTY_MEDIA_LABEL = "250 MB";

export function estimateDataUrlBytes(src: string): number {
  if (!src.startsWith("data:")) return new TextEncoder().encode(src).length;
  const base64 = src.includes(",") ? src.slice(src.indexOf(",") + 1) : src;
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}
