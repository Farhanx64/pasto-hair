"use client";

import { useRef, useSyncExternalStore } from "react";
import { useInView } from "motion/react";
import Image from "next/image";
import { HeroVideo } from "./HeroVideo";

const query = "(prefers-reduced-motion: reduce)";
function subscribe(callback: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

/** Keep HeroVideo's iOS retry behavior; control motion outside that component. */
export function HeroReel() {
  const container = useRef<HTMLDivElement>(null);
  const inView = useInView(container, { once: true, margin: "200px" });
  const reduceMotion = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => true,
  );
  const moving = inView && !reduceMotion;
  return (
    <div ref={container} className="shop-reel">
      <Image
        src="/hero-poster.jpg"
        alt="A fresh fade from the Pasto Hair chair"
        fill
        sizes="(min-width: 800px) 40vw, 100vw"
        className="object-cover"
      />
      {moving && (
        <HeroVideo className="absolute inset-0 h-full w-full object-cover" />
      )}
      <span className="reel-label">FROM THE CHAIR / PASTO.HAIR</span>
    </div>
  );
}
