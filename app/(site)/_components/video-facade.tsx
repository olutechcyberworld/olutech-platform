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
      <div className="video-box">
        {playing ? (
          <iframe
            src={embed}
            title={`Video: ${title}`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button type="button" className="video-play" onClick={() => setPlaying(true)} aria-label={`Play video: ${title}`}>
            {posterUrl ? <Image src={posterUrl} alt="" fill unoptimized sizes="(min-width: 64em) 64rem, 100vw" /> : null}
            <span className="play-disc">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
              </svg>
            </span>
          </button>
        )}
      </div>
      <p className="video-note">{playing ? "This video is playing from YouTube." : "Playing this video loads it from YouTube."}</p>
    </div>
  );
}
