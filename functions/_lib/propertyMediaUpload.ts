import { MAX_PROPERTY_MEDIA_LABEL } from "./mediaLimits";
import {
  contentTypeForMedia,
  isMediaObjectKey,
  newMediaKeyFromName,
  validatePropertyMediaDescriptor,
} from "./mediaStore";

/** Cada parte fica abaixo do teto de 100 MB da Cloudflare e acima do mínimo de 5 MB do R2 (exceto a última). */
export const MEDIA_PART_BYTES = 8 * 1024 * 1024;
const MAX_PARTS = 40;

type UploadedPart = { partNumber: number; etag: string };

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function bad(message: string, status = 400): Response {
  return json({ error: message }, status);
}

function uploadOf(bucket: R2Bucket, key: string, uploadId: string): R2MultipartUpload {
  return bucket.resumeMultipartUpload(key, uploadId);
}

async function safeAbort(bucket: R2Bucket, key: string, uploadId: string) {
  try {
    await uploadOf(bucket, key, uploadId).abort();
  } catch {
    /* upload já encerrado ou inexistente */
  }
}

/**
 * A foto ou o vídeo vai para o R2 em partes.
 * O navegador nunca manda o arquivo inteiro num único corpo (isso gerava 413 acima de 100 MB).
 */
export async function handleChunkedPropertyMedia(
  request: Request,
  bucket: R2Bucket,
  segments: string[],
): Promise<Response> {
  const key = segments[2] ? decodeURIComponent(segments[2]) : "";
  const step = segments[3] ?? "";
  const partRaw = segments[4] ?? "";

  if (request.method === "POST" && !key) {
    return startUpload(request, bucket);
  }
  if (!isMediaObjectKey(key)) return bad("Arquivo inválido.");

  if (request.method === "PUT" && step === "parts") {
    return putPart(request, bucket, key, partRaw);
  }
  if (request.method === "POST" && step === "complete") {
    return completeUpload(request, bucket, key);
  }
  if (request.method === "POST" && step === "abort") {
    return abortUpload(request, bucket, key);
  }
  return bad("Envio não reconhecido.", 404);
}

async function startUpload(request: Request, bucket: R2Bucket): Promise<Response> {
  let body: { fileName?: string; contentType?: string; size?: number } | null = null;
  try {
    body = (await request.json()) as {
      fileName?: string;
      contentType?: string;
      size?: number;
    };
  } catch {
    body = null;
  }
  const fileName = (body?.fileName || "arquivo").slice(0, 180);
  const contentType = body?.contentType || "";
  const size = Number(body?.size);
  const check = validatePropertyMediaDescriptor({
    size,
    type: contentType,
    name: fileName,
  });
  if (!check.ok) return bad(check.message);
  const parts = Math.ceil(size / MEDIA_PART_BYTES);
  if (parts > MAX_PARTS) {
    return bad(`Arquivo acima de ${MAX_PROPERTY_MEDIA_LABEL}. Escolha outro.`);
  }

  const key = newMediaKeyFromName(fileName, contentType);
  const upload = await bucket.createMultipartUpload(key, {
    httpMetadata: { contentType: contentTypeForMedia(fileName, contentType) },
    customMetadata: { originalName: fileName },
  });
  return json(
    { key, uploadId: upload.uploadId, partSize: MEDIA_PART_BYTES },
    201,
  );
}

async function putPart(
  request: Request,
  bucket: R2Bucket,
  key: string,
  partRaw: string,
): Promise<Response> {
  const uploadId = new URL(request.url).searchParams.get("uploadId")?.trim() || "";
  if (!uploadId) return bad("Envio incompleto. Tente de novo.");
  const partNumber = Number(partRaw);
  if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > MAX_PARTS) {
    return bad("Parte do arquivo inválida.");
  }
  const declared = Number(request.headers.get("content-length") || "0");
  if (!declared || declared > MEDIA_PART_BYTES) {
    return bad("Parte do arquivo grande demais. Tente de novo.");
  }
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength <= 0 || bytes.byteLength > MEDIA_PART_BYTES) {
    return bad("Parte do arquivo inválida. Tente de novo.");
  }
  const uploaded = await uploadOf(bucket, key, uploadId).uploadPart(partNumber, bytes);
  return json({ partNumber: uploaded.partNumber, etag: uploaded.etag });
}

async function completeUpload(
  request: Request,
  bucket: R2Bucket,
  key: string,
): Promise<Response> {
  let body: { uploadId?: string; parts?: UploadedPart[] } | null = null;
  try {
    body = (await request.json()) as { uploadId?: string; parts?: UploadedPart[] };
  } catch {
    body = null;
  }
  const uploadId = body?.uploadId?.trim() || "";
  const parts = Array.isArray(body?.parts) ? body.parts : [];
  if (!uploadId || parts.length === 0 || parts.length > MAX_PARTS) {
    return bad("Envio incompleto. Tente de novo.");
  }
  const ordered: UploadedPart[] = [];
  for (const part of parts) {
    const partNumber = Number(part?.partNumber);
    const etag = typeof part?.etag === "string" ? part.etag : "";
    if (!Number.isInteger(partNumber) || partNumber < 1 || !etag) {
      return bad("Envio incompleto. Tente de novo.");
    }
    ordered.push({ partNumber, etag });
  }
  ordered.sort((a, b) => a.partNumber - b.partNumber);
  try {
    await uploadOf(bucket, key, uploadId).complete(ordered);
  } catch {
    await safeAbort(bucket, key, uploadId);
    return bad("Não foi possível concluir o envio. Tente novamente.", 500);
  }
  return json({ url: `/api/media/${key}` });
}

async function abortUpload(
  request: Request,
  bucket: R2Bucket,
  key: string,
): Promise<Response> {
  let uploadId = new URL(request.url).searchParams.get("uploadId")?.trim() || "";
  if (!uploadId) {
    try {
      const body = (await request.json()) as { uploadId?: string };
      uploadId = body?.uploadId?.trim() || "";
    } catch {
      uploadId = "";
    }
  }
  if (uploadId) await safeAbort(bucket, key, uploadId);
  return json({ ok: true });
}
