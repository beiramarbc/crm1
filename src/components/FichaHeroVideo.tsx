import { useEffect, useRef, useState } from "react";

type Props = {
  src: string;
};

/**
 * Vídeo da ficha: play girando no centro enquanto carrega,
 * barra embaixo para avançar e voltar, e velocidade 1x ou 2x.
 */
export function FichaHeroVideo({ src }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const startedRef = useRef(false);
  const [waiting, setWaiting] = useState(true);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [rate, setRate] = useState<1 | 2>(1);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = rate;
  }, [rate, src]);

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
    void video.play().catch(() => undefined);
  }

  const span = duration > 0 ? duration : 0;
  const progress = span > 0 ? Math.min(100, (current / span) * 100) : 0;

  return (
    <>
      <video
        ref={videoRef}
        className="ficha-hero__video"
        src={src}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        onLoadStart={showWaiting}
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
          aria-label="Vídeo carregando"
        >
          <span className="ficha-video-wait__ring" aria-hidden="true" />
          <span className="ficha-video-wait__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="28" height="28">
              <path d="M9 7.2v9.6L17.2 12 9 7.2z" fill="currentColor" />
            </svg>
          </span>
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
