import {
  MAX_PROPERTY_MEDIA_BYTES,
  MAX_PROPERTY_MEDIA_LABEL,
} from "./mediaLimits";

const MEDIA_KEY_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,180}$/;

export function isMediaObjectKey(key: string): boolean {
  return MEDIA_KEY_RE.test(key);
}

export function isPropertyMediaUrl(src: string): boolean {
  if (!src.startsWith("/api/media/")) return false;
  const key = src.slice("/api/media/".length);
  return isMediaObjectKey(key);
}

export function mediaKeyFromUrl(src: string): string | null {
  if (!isPropertyMediaUrl(src)) return null;
  return src.slice("/api/media/".length);
}

export function extensionForMime(mime: string, fileName: string): string {
  const fromName = fileName.includes(".")
    ? fileName.slice(fileName.lastIndexOf(".")).toLowerCase()
    : "";
  if (fromName && /^\.[a-z0-9]{1,8}$/i.test(fromName)) return fromName;
  if (mime === "image/jpeg") return ".jpg";
  if (mime === "image/png") return ".png";
  if (mime === "image/webp") return ".webp";
  if (mime === "image/gif") return ".gif";
  if (mime === "image/svg+xml") return ".svg";
  if (mime === "video/mp4") return ".mp4";
  if (mime === "video/webm") return ".webm";
  if (mime === "video/quicktime") return ".mov";
  return mime.startsWith("video/") ? ".mp4" : ".bin";
}

const MEDIA_NAME_RE =
  /\.(jpe?g|png|gif|webp|heic|heif|bmp|avif|mp4|mov|webm|m4v|avi|mkv)$/i;

export function validatePropertyMediaDescriptor(input: {
  size: number;
  type: string;
  name: string;
}): { ok: true } | { ok: false; message: string } {
  if (!Number.isFinite(input.size) || input.size <= 0) {
    return { ok: false, message: "Envie um arquivo de foto ou vídeo." };
  }
  if (input.size > MAX_PROPERTY_MEDIA_BYTES) {
    return {
      ok: false,
      message: `Arquivo acima de ${MAX_PROPERTY_MEDIA_LABEL}. Escolha outro.`,
    };
  }
  const mime = (input.type || "").toLowerCase();
  if (mime.startsWith("image/") || mime.startsWith("video/")) {
    return { ok: true };
  }
  // iOS às vezes manda type vazio; aceita pela extensão.
  if (MEDIA_NAME_RE.test(input.name || "")) return { ok: true };
  return {
    ok: false,
    message: "Use um arquivo de foto ou vídeo.",
  };
}

export function validatePropertyMediaFile(
  file: File,
): { ok: true } | { ok: false; message: string } {
  if (!file) {
    return { ok: false, message: "Envie um arquivo de foto ou vídeo." };
  }
  return validatePropertyMediaDescriptor({
    size: file.size,
    type: file.type || "",
    name: file.name || "",
  });
}

export function newMediaKeyFromName(fileName: string, mime: string): string {
  const ext = extensionForMime(mime, fileName);
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `p-${id}${ext}`;
}

export function newMediaKey(file: File): string {
  return newMediaKeyFromName(file.name || "", file.type || "");
}

export function contentTypeForMedia(fileName: string, mime: string): string {
  const normalized = (mime || "").toLowerCase();
  if (normalized.startsWith("image/") || normalized.startsWith("video/")) {
    return normalized;
  }
  const ext = extensionForMime("", fileName);
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  if (ext === ".mp4" || ext === ".m4v") return "video/mp4";
  if (ext === ".webm") return "video/webm";
  if (ext === ".mov") return "video/quicktime";
  return "application/octet-stream";
}

/** Mensagens técnicas (D1/SQLite/Workers) → texto para o corretor. */
export function friendlyServerError(error: unknown): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  const upper = raw.toUpperCase();
  if (
    upper.includes("SQLITE_TOOBIG") ||
    upper.includes("TOOBIG") ||
    upper.includes("ROW TOO BIG") ||
    (upper.includes("D1_ERROR") &&
      (upper.includes("TOO BIG") ||
        upper.includes("TOO LARGE") ||
        upper.includes("MAX SIZE")))
  ) {
    return "Não foi possível salvar o imóvel. O arquivo ficou grande demais para o cadastro; tente novamente.";
  }
  if (upper.includes("MEDIA") && upper.includes("NOT")) {
    return "Armazenamento de mídia indisponível no momento. Tente de novo em instantes.";
  }
  if (
    /^[A-Z0-9_.:-]{8,}$/.test(raw.trim()) ||
    /error code|errno|sql|d1_error|sqlite/i.test(raw)
  ) {
    return "Não foi possível concluir. Tente novamente.";
  }
  if (raw && !/SQL|D1_|SQLITE|stack|at\s+\//i.test(raw)) {
    return raw;
  }
  return "Não foi possível concluir. Tente novamente.";
}
