import { useEffect, useRef, useState } from "react";
import type { PropertyTabContent } from "../data/properties";

type Props = {
  src: string;
  /** false = aba escondida; o vídeo fica na memória e continua depois. */
  active?: boolean;
};

/** Porcentagem já bufferizada, sempre de 1 a 100. */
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

/** Vídeos das abas, sem repetir o mesmo arquivo. */
function propertyVideoSources(tabs: PropertyTabContent[]): string[] {
  const seen = new Set<string>();
  const sources: string[] = [];
  for (const tab of tabs) {
    if (tab.media.kind !== "video" || !tab.media.src || seen.has(tab.media.src)) {
      continue;
    }
    seen.add(tab.media.src);
    sources.push(tab.media.src);
  }
  return sources;
}

function keepVideoSrc(prev: string[], src: string | null): string[] {
  if (!src || prev.includes(src)) return prev;
  return [...prev, src];
}

/**
 * Guarda o vídeo do Empreendimento (e qualquer outro já aberto) enquanto
 * a pessoa passa pelas outras abas. Só descarrega ao sair do imóvel.
 */
export function FichaPropertyVideos({
  tabs,
  activeSrc,
}: {
  tabs: PropertyTabContent[];
  activeSrc: string | null;
}) {
  const empreendimentoSrc =
    tabs.find((tab) => tab.id === "empreendimento" && tab.media.kind === "video")
      ?.media.src ?? null;
  const tabKey = `${empreendimentoSrc ?? ""}|${propertyVideoSources(tabs).join("|")}`;
  const [kept, setKept] = useState<string[]>(() =>
    keepVideoSrc(keepVideoSrc([], empreendimentoSrc), activeSrc),
  );
  const [seenKey, setSeenKey] = useState(tabKey);
  if (seenKey !== tabKey) {
    setSeenKey(tabKey);
    setKept(keepVideoSrc(keepVideoSrc([], empreendimentoSrc), activeSrc));
  }

  useEffect(() => {
    setKept((prev) => keepVideoSrc(prev, activeSrc));
  }, [activeSrc]);

  return (
    <>
      {kept.map((src) => (
        <FichaHeroVideo key={src} src={src} active={src === activeSrc} />
      ))}
    </>
  );
}

/**
 * Vídeo da ficha: começa assim que um pedaço chega. A porcentagem no centro
 * aparece só enquanto ainda não começou. Embaixo, avançar, voltar e 1x/2x.
 */
export function FichaHeroVideo({ src, active = true }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const startedRef = useRef(false);
  const activeRef = useRef(active);
  const [waiting, setWaiting] = useState(true);
  const [loaded, setLoaded] = useState(1);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [rate, setRate] = useState<1 | 2>(1);
  const [source, setSource] = useState(src);
  if (source !== src) {
    setSource(src);
    setWaiting(true);
    setLoaded(1);
    setDuration(0);
    setCurrent(0);
  }

  useEffect(() => {
    startedRef.current = false;
  }, [src]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = rate;
  }, [rate, src]);

  useEffect(() => {
    activeRef.current = active;
    const video = videoRef.current;
    if (!video) return;
    if (!active) {
      video.pause();
      return;
    }
    video.muted = true;
    void video.play().catch(() => undefined);
  }, [active, src]);

  useEffect(() => {
    if (!waiting || !active) return;
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || startedRef.current) return;
      const next = loadedPercent(video);
      setLoaded((prev) => (prev === next ? prev : next));
    }, 120);
    return () => window.clearInterval(timer);
  }, [waiting, active, src]);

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
    if (!startedRef.current) {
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
        className={`ficha-hero__video${active ? "" : " is-parked"}`}
        src={src}
        autoPlay={active}
        muted
        loop
        playsInline
        preload="auto"
        onLoadStart={showWaiting}
        onProgress={onTime}
        onWaiting={showWaiting}
        onStalled={showWaiting}
        onPlaying={() => {
          if (!activeRef.current) {
            videoRef.current?.pause();
            return;
          }
          hideWaiting();
        }}
        onCanPlay={() => {
          onTime();
          const video = videoRef.current;
          if (!video || !activeRef.current) return;
          video.muted = true;
          void video.play().catch(() => undefined);
        }}
        onLoadedMetadata={onTime}
        onTimeUpdate={onTime}
        onDurationChange={onTime}
      />
      {active && waiting ? (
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
      {active ? (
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
      ) : null}
    </>
  );
}
