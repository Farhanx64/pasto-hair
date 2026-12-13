"use client";

import { useEffect, useRef, useState } from "react";

// iOS Low Power Mode and data saver block autoplay; retry on the first interaction.
const RETRY_EVENTS = ["touchstart", "pointerdown", "scroll", "keydown"] as const;

export function HeroVideo({ className }: { className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;

    const removeListeners = () => {
      for (const e of RETRY_EVENTS) window.removeEventListener(e, retry);
    };
    const tryPlay = () =>
      video.play().then(removeListeners, () => {
        for (const e of RETRY_EVENTS)
          window.addEventListener(e, retry, { once: true, passive: true });
      });
    function retry() {
      removeListeners();
      void tryPlay();
    }
    const onVisible = () => {
      if (document.visibilityState === "visible" && video.paused) void tryPlay();
    };
    const onPlaying = () => setPlaying(true);

    video.addEventListener("playing", onPlaying);
    void tryPlay();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      removeListeners();
      video.removeEventListener("playing", onPlaying);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/hero-poster.jpg" alt="" aria-hidden="true" className={className} />
      <video
        ref={ref}
        className={`hero-video ${className ?? ""}`}
        style={{ opacity: playing ? 1 : 0, transition: "opacity 300ms" }}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        disablePictureInPicture
        disableRemotePlayback
        tabIndex={-1}
        aria-hidden="true"
      >
        <source src="/hero-video.mp4" type="video/mp4" />
        <source src="/hero-video.webm" type="video/webm" />
      </video>
    </>
  );
}
