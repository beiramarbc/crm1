import { useEffect, useRef, useState } from "react";

type Props = {
  src: string;
};

/** Porcentagem já recebida, sempre de 1 a 100. */
function clampPercent(received: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0 || received <= 0) return 1;
  return Math.min(100, Math.max(1, Math.round((received / total) * 100)));
}

function headerBytes(headers: Headers): number {
  const raw = headers.get("x-media-size") || headers.get("content-length") || "";
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function videoType(url: string, contentType: string | null): string {
  const header = contentType?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (header.startsWith("video/")) return header;
  const path = url.split("?")[0]?.toLowerCase() ?? "";
  if (path.endsWith(".webm")) return "video/webm";
  if (path.endsWith(".mov")) return "video/quicktime";
  return "video/mp4";
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException
    ? error.name === "AbortError"
    : error instanceof Error && error.name === "AbortError";
}

/** Porcentagem já bufferizada, quando o navegador não deixa contar os bytes. */
function loadedPercent(video: HTMLVideoElement): number {
  const duration = video.duration;
  if (!Number.isFinite(duration) || duration <= 0 || video.buffered.length === 0) {
    return 1;
  }
  let end = 0;
  for (let i = 0; i < video.buffered.length; i += 1) {
    end = Math.max(end, video.buffered.end(i));
  }
  return Math.min(100, Math.max(1, Math.round((end / duration) * 100)));
}

/**
 * Vídeo da ficha: no centro, a porcentagem já carregada enquanto o arquivo
 * chega. O botão some quando o vídeo começa. Embaixo, avançar, voltar e 1x/2x.
 */
export function FichaHeroVideo({ src }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const startedRef = useRef(false);
  const bufferTrackRef = useRef(false);
  const [waiting, setWaiting] = useState(true);
  const [loaded, setLoaded] = useState(1);
  const [playbackUrl, setPlaybackUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [rate, setRate] = useState<1 | 2>(1);
  const [bufferTrack, setBufferTrack] = useState(false);
  const [source, setSource] = useState(src);
  if (source !== src) {
    setSource(src);
    setWaiting(true);
    setLoaded(1);
    setPlaybackUrl(null);
    setDuration(0);
    setCurrent(0);
    setBufferTrack(false);
  }

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = rate;
  }, [rate, playbackUrl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !playbackUrl) return;
    video.muted = true;
    void video.play().catch(() => undefined);
  }, [playbackUrl]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let objectUrl: string | null = null;
    startedRef.current = false;
    bufferTrackRef.current = false;

    let shown = 1;
    const publish = (received: number, total: number) => {
      const next = clampPercent(received, total);
      if (next === shown || !active) return;
      shown = next;
      setLoaded(next);
    };

    (async () => {
      try {
        const response = await fetch(src, { signal: controller.signal });
        if (!response.ok || !response.body) throw new Error("video");

        let total = headerBytes(response.headers);
        let received = 0;
        if (total <= 0) {
          void fetch(src, {
            method: "HEAD",
            cache: "no-store",
            signal: controller.signal,
          })
            .then((head) => {
              const size = head.ok ? headerBytes(head.headers) : 0;
              if (!active || size <= 0 || total > 0) return;
              total = size;
              publish(received, total);
            })
            .catch(() => undefined);
        }

        const reader = response.body.getReader();
        const chunks: BlobPart[] = [];
        while (active) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value) continue;
          const copy = new Uint8Array(value.byteLength);
          copy.set(value);
          chunks.push(copy);
          received += value.byteLength;
          if (total > 0) publish(received, total);
        }
        if (!active) return;

        const blob = new Blob(chunks, {
          type: videoType(src, response.headers.get("content-type")),
        });
        const url = URL.createObjectURL(blob);
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        shown = 100;
        setLoaded(100);
        setPlaybackUrl(url);
      } catch (error) {
        if (!active || isAbort(error)) return;
        bufferTrackRef.current = true;
        setBufferTrack(true);
        setPlaybackUrl(src);
      }
    })();

    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);

  useEffect(() => {
    if (!waiting || !bufferTrack) return;
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || startedRef.current || !bufferTrackRef.current) return;
      const next = loadedPercent(video);
      setLoaded((prev) => (prev === next ? prev : next));
    }, 120);
    return () => window.clearInterval(timer);
  }, [waiting, bufferTrack, src]);

  function showWaiting() {
    if (startedRef.current) return;
    setWaiting(true);
  }

  function hideWaiting() {
    startedRef.current = true;
    setWaiting(false);
  }

  function onTime() {
    const video = videoRef.current;
    if (!video) return;
    if (!video.paused && video.currentTime > 0) hideWaiting();
    if (!startedRef.current && bufferTrackRef.current) {
      setLoaded(loadedPercent(video));
    }
    setCurrent(video.currentTime || 0);
    if (Number.isFinite(video.duration) && video.duration > 0) {
      setDuration(video.duration);
    }
  }

  function onSeek(value: string) {
    const next = Number(value);
    if (!Number.isFinite(next)) return;
    const video = videoRef.current;
    if (video) video.currentTime = next;
    setCurrent(next);
  }

  function toggleRate() {
    setRate((currentRate) => (currentRate === 1 ? 2 : 1));
  }

  function startPlayback() {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    void video.play().catch(() => undefined);
  }

  const span = duration > 0 ? duration : 0;
  const progress = span > 0 ? Math.min(100, (current / span) * 100) : 0;

  return (
    <>
      <video
        ref={videoRef}
        className="ficha-hero__video"
        src={playbackUrl ?? undefined}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        onLoadStart={showWaiting}
        onProgress={onTime}
        onWaiting={showWaiting}
        onStalled={showWaiting}
        onPlaying={hideWaiting}
        onCanPlay={onTime}
        onLoadedMetadata={onTime}
        onTimeUpdate={onTime}
        onDurationChange={onTime}
      />
      {waiting ? (
        <button
          type="button"
          className="ficha-video-wait"
          onClick={startPlayback}
          aria-label={`Vídeo carregando, ${loaded} por cento`}
        >
          <span className="ficha-video-wait__ring" aria-hidden="true" />
          <span className="ficha-video-wait__pct">{loaded}%</span>
        </button>
      ) : null}
      <div className="ficha-video-dock">
        <label className="ficha-video-seek">
          <input
            type="range"
            min={0}
            max={span || 0}
            step={0.1}
            value={span > 0 ? Math.min(current, span) : 0}
            disabled={span <= 0}
            style={{ ["--ficha-seek" as string]: `${progress}%` }}
            aria-valuemin={0}
            aria-valuemax={Math.round(span)}
            aria-valuenow={Math.round(current)}
            aria-label="Avançar ou voltar o vídeo"
            onChange={(event) => onSeek(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="ficha-video-rate"
          onClick={toggleRate}
          aria-pressed={rate === 2}
          aria-label={
            rate === 1 ? "Velocidade 1x. Acelerar para 2x" : "Velocidade 2x. Voltar para 1x"
          }
        >
          {rate}x
        </button>
      </div>
    </>
  );
}
