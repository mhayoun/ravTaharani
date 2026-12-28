"use client";

import { useEffect, useRef, useState } from "react";
import { mediaUrl } from "@/lib/media";
import { youtubeVideoId } from "@/lib/youtube";

interface VideoPlayerProps {
  url: string;
  title: string;
  /** Vertical (9:16) video, e.g. a YouTube Short */
  portrait?: boolean;
  onClose: () => void;
}

interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  setVolume(volume: number): void;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  destroy(): void;
}

interface YTPlayerEvent {
  target: YTPlayer;
  data: number;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement,
    config: {
      videoId: string;
      host?: string;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: (e: YTPlayerEvent) => void;
        onStateChange?: (e: YTPlayerEvent) => void;
      };
    }
  ) => YTPlayer;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

// Adapts an HTML5 <video> (video files served from Google Drive) to the same
// interface as the YouTube player, so both share all the controls below.
function html5Player(video: HTMLVideoElement): YTPlayer {
  return {
    playVideo: () => void video.play().catch(() => {}),
    pauseVideo: () => video.pause(),
    seekTo: (seconds) => {
      video.currentTime = seconds;
    },
    getCurrentTime: () => video.currentTime,
    getDuration: () => video.duration,
    setVolume: (volume) => {
      video.volume = volume / 100;
    },
    mute: () => {
      video.muted = true;
    },
    unMute: () => {
      video.muted = false;
    },
    isMuted: () => video.muted,
    destroy: () => video.pause(),
  };
}

let apiLoadPromise: Promise<YTNamespace> | null = null;
function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiLoadPromise) return apiLoadPromise;
  apiLoadPromise = new Promise((resolve) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      resolve(window.YT!);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(script);
  });
  return apiLoadPromise;
}

function formatTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
      <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
    </svg>
  );
}

function VolumeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
      <path
        d="M4 9v6h4l5 4V5L8 9H4Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M16.5 8.5a5 5 0 0 1 0 7"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function VolumeMutedIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
      <path
        d="M4 9v6h4l5 4V5L8 9H4Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M15.5 9.5l4 4M19.5 9.5l-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function FullscreenIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
      <path
        d="M9 4H5a1 1 0 0 0-1 1v4M15 4h4a1 1 0 0 1 1 1v4M9 20H5a1 1 0 0 1-1-1v-4M15 20h4a1 1 0 0 0 1-1v-4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function FullscreenExitIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
      <path
        d="M4 9h4a1 1 0 0 0 1-1V4M20 9h-4a1 1 0 0 1-1-1V4M4 15h4a1 1 0 0 1 1 1v4M20 15h-4a1 1 0 0 0-1 1v4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// Plays the video via the YouTube IFrame Player API with controls=0, and a
// transparent overlay blocking all direct interaction with the underlying
// YouTube surface (its own play/pause, related-video screens, logo link,
// etc.) - playback is only controllable through this component's own UI:
// play/seek in the header above the video (hidden in full screen),
// mute/volume/fullscreen in the footer below it. Non-YouTube URLs (video
// files served from Google Drive) play in a native <video>
// driven by the same controls.
export default function VideoPlayer({ url, title, portrait = false, onClose }: VideoPlayerProps) {
  const videoId = youtubeVideoId(url);
  const containerRef = useRef<HTMLDivElement>(null);
  const html5VideoRef = useRef<HTMLVideoElement>(null);
  const videoAreaRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const seekingRef = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(100);
  const [muted, setMuted] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  // True until playback actually starts, and again while it stalls to buffer.
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    function onFullscreenChange() {
      setFullscreen(document.fullscreenElement === videoAreaRef.current);
    }
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!videoId || !containerRef.current) return;
    let destroyed = false;

    loadYouTubeIframeApi().then((YT) => {
      if (destroyed || !containerRef.current) return;
      // Held so cleanup can still call destroy() if unmounted before
      // onReady fires; overwritten with the confirmed-functional reference
      // below once it does.
      playerRef.current = new YT.Player(containerRef.current, {
        videoId,
        host: "https://www.youtube-nocookie.com",
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          rel: 0,
          modestbranding: 1,
          iv_load_policy: 3,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          // The constructor's synchronous return value isn't reliably the
          // fully-wired player - event.target here is, so capture the
          // usable reference from onReady instead.
          onReady: (e) => {
            if (destroyed) return;
            playerRef.current = e.target;
            setDuration(e.target.getDuration());
            e.target.setVolume(100);
            e.target.playVideo();
          },
          onStateChange: (e) => {
            setPlaying(e.data === YT.PlayerState.PLAYING);
            // 3 = BUFFERING
            setLoading(e.data === 3);
            setDuration(e.target.getDuration());
          },
        },
      });
    });

    const poll = setInterval(() => {
      if (!playerRef.current || seekingRef.current) return;
      try {
        setCurrent(playerRef.current.getCurrentTime());
      } catch {
        // player not fully ready yet - next tick will retry
      }
    }, 500);

    return () => {
      destroyed = true;
      clearInterval(poll);
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, [videoId]);

  useEffect(() => {
    const video = html5VideoRef.current;
    if (videoId || !video) return;
    const player = html5Player(video);
    playerRef.current = player;

    const onDuration = () => setDuration(video.duration);
    const onPlayState = () => setPlaying(!video.paused && !video.ended);
    const onTime = () => {
      if (!seekingRef.current) setCurrent(video.currentTime);
    };
    const onWaiting = () => setLoading(true);
    const onReady = () => setLoading(false);
    setLoading(true);
    video.addEventListener("loadedmetadata", onDuration);
    video.addEventListener("durationchange", onDuration);
    video.addEventListener("play", onPlayState);
    video.addEventListener("pause", onPlayState);
    video.addEventListener("ended", onPlayState);
    video.addEventListener("timeupdate", onTime);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("playing", onReady);
    video.addEventListener("canplay", onReady);
    video.addEventListener("error", onReady);
    player.playVideo();

    return () => {
      video.removeEventListener("loadedmetadata", onDuration);
      video.removeEventListener("durationchange", onDuration);
      video.removeEventListener("play", onPlayState);
      video.removeEventListener("pause", onPlayState);
      video.removeEventListener("ended", onPlayState);
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("playing", onReady);
      video.removeEventListener("canplay", onReady);
      video.removeEventListener("error", onReady);
      player.destroy();
      playerRef.current = null;
    };
  }, [videoId, url]);

  function togglePlay() {
    const p = playerRef.current;
    if (!p) return;
    if (playing) p.pauseVideo();
    else p.playVideo();
  }

  function onSeekInput(e: React.ChangeEvent<HTMLInputElement>) {
    seekingRef.current = true;
    setCurrent(Number(e.target.value));
  }

  function commitSeek(e: React.SyntheticEvent<HTMLInputElement>) {
    playerRef.current?.seekTo(Number(e.currentTarget.value), true);
    seekingRef.current = false;
  }

  function onVolumeInput(e: React.ChangeEvent<HTMLInputElement>) {
    const v = Number(e.target.value);
    setVolume(v);
    playerRef.current?.setVolume(v);
  }

  function toggleMute() {
    const p = playerRef.current;
    if (!p) return;
    if (muted) {
      p.unMute();
      setMuted(false);
    } else {
      p.mute();
      setMuted(true);
    }
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      videoAreaRef.current?.requestFullscreen().catch(() => {
        // fullscreen not supported/allowed here - ignore
      });
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        ref={videoAreaRef}
        className={`w-full overflow-hidden rounded-2xl bg-surface shadow-[var(--shadow-md)] ${
          portrait ? "max-w-sm" : "max-w-3xl"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Hidden in full screen so only the video (and the footer controls) show. */}
        {!fullscreen && (
          <div className="flex flex-col gap-2 border-b border-border bg-surface-2 px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[13px] font-semibold text-ink">{title}</span>
              <button
                type="button"
                onClick={onClose}
                className="shrink-0 rounded-full p-2 text-ink-dim transition-colors hover:bg-surface hover:text-ink"
                aria-label="סגור"
              >
                <CloseIcon />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={togglePlay}
                className="shrink-0 rounded-full p-1.5 text-ink-dim transition-colors hover:bg-surface hover:text-ink"
                aria-label={playing ? "השהה" : "נגן"}
              >
                {playing ? <PauseIcon /> : <PlayIcon />}
              </button>
              <span className="w-9 shrink-0 text-[11px] tabular-nums text-ink-dim">
                {formatTime(current)}
              </span>
              <input
                type="range"
                min={0}
                max={duration || 0}
                step={1}
                value={current}
                onChange={onSeekInput}
                onMouseUp={commitSeek}
                onTouchEnd={commitSeek}
                className="h-1.5 flex-1 accent-accent"
                aria-label="מיקום בסרטון"
              />
              <span className="w-9 shrink-0 text-[11px] tabular-nums text-ink-dim">
                {formatTime(duration)}
              </span>
            </div>
          </div>
        )}

        <div
          className={`relative w-full bg-black ${
            portrait
              ? fullscreen
                ? "h-[calc(100dvh-3rem)]"
                : "h-[min(calc(100dvh-11rem),42rem)]"
              : "aspect-video"
          }`}
        >
          {videoId ? (
            <>
              <div ref={containerRef} className="absolute inset-0 h-full w-full" />
              {/* Blocks all direct interaction with the YouTube player underneath */}
              <div className="absolute inset-0" />
            </>
          ) : url ? (
            <video
              ref={html5VideoRef}
              src={mediaUrl(url)}
              playsInline
              preload="metadata"
              onClick={togglePlay}
              className="absolute inset-0 h-full w-full"
            />
          ) : (
            <p className="flex h-full items-center justify-center p-6 text-center text-ink-dim">
              לא ניתן לטעון את הסרטון
            </p>
          )}
          {url && loading && (
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              role="status"
              aria-label="טוען סרטון"
            >
              <div className="h-12 w-12 animate-spin rounded-full border-4 border-white/25 border-t-white" />
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 border-t border-border bg-surface-2 px-3 py-2">
          <button
            type="button"
            onClick={toggleMute}
            className="shrink-0 rounded-full p-1.5 text-ink-dim transition-colors hover:bg-surface hover:text-ink"
            aria-label={muted ? "בטל השתקה" : "השתק"}
          >
            {muted ? <VolumeMutedIcon /> : <VolumeIcon />}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={volume}
            onChange={onVolumeInput}
            className="h-1.5 flex-1 accent-accent"
            aria-label="עוצמת קול"
          />
          <button
            type="button"
            onClick={toggleFullscreen}
            className="shrink-0 rounded-full p-1.5 text-ink-dim transition-colors hover:bg-surface hover:text-ink"
            aria-label={fullscreen ? "צא ממסך מלא" : "מסך מלא"}
          >
            {fullscreen ? <FullscreenExitIcon /> : <FullscreenIcon />}
          </button>
        </div>
      </div>
    </div>
  );
}
