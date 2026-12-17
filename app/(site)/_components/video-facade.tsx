"use client";

import Image from "next/image";
import { useState } from "react";
import { youTubeEmbedUrl } from "@/lib/site/youtube";

/**
 * Click-to-play video. Nothing is loaded from YouTube until the visitor
 * presses play; until then the page shows our own poster image.
 */
export function VideoFacade({
  videoId,
  posterUrl,
  title,
}: {
  videoId: string;
  posterUrl: string | null;
  title: string;
}) {
  const [playing, setPlaying] = useState(false);
  const embed = youTubeEmbedUrl(videoId);
  if (!embed) return null;

  return (
    <div>
      <div className="relative aspect-video w-full overflow-hidden rounded-md bg-mint">
        {playing ? (
          <iframe
            src={embed}
            title={`Video: ${title}`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute inset-0 h-full w-full border-0"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={`Play video: ${title}`}
            className="group absolute inset-0 flex h-full w-full items-center justify-center"
          >
            {posterUrl ? (
              <Image src={posterUrl} alt="" fill unoptimized sizes="(min-width: 1024px) 64rem, 100vw" className="object-cover" />
            ) : null}
            <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-brand-deep text-white shadow-lg group-hover:bg-ink">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
              </svg>
            </span>
          </button>
        )}
      </div>
      <p className="mt-2 text-sm text-muted">
        {playing ? "This video is playing from YouTube." : "Playing this video loads it from YouTube."}
      </p>
    </div>
  );
}
