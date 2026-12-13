"use client";

import { useEffect, useRef } from "react";

// iOS Low Power Mode and data saver block autoplay; retry on the first interaction.
const RETRY_EVENTS = ["touchstart", "pointerdown", "scroll", "keydown"] as const;

export function HeroVideo({ className }: { className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);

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

    void tryPlay();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      removeListeners();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return (
    <video
      ref={ref}
      className={className}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      disablePictureInPicture
      disableRemotePlayback
      aria-hidden="true"
      poster="/hero-poster.jpg"
    >
      <source src="/hero-video.mp4" type="video/mp4" />
      <source src="/hero-video.webm" type="video/webm" />
    </video>
  );
}
