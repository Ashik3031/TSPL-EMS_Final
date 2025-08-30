// src/components/AnnouncementTicker.tsx
import { useEffect, useMemo, useState } from "react";

type Severity = "info" | "danger";
type MediaType = "image" | "video" | "audio";

interface AnnouncementMedia {
  type: MediaType;
  url: string;
  alt?: string;
  poster?: string;     // video
  autoplay?: boolean;
  loop?: boolean;
  muted?: boolean;     // mostly for video
  controls?: boolean;  // default true for audio
}

export interface Announcement {
  id: string;
  message?: string;
  severity: Severity;
  expiresAt: string;
  active: boolean;
  media?: AnnouncementMedia[];
}

interface AnnouncementTickerProps {
  announcements: Announcement[];
}

export default function AnnouncementTicker({ announcements }: AnnouncementTickerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [timeRemaining, setTimeRemaining] = useState<string>("");

  // Keep only active + not expired
  const activeAnnouncements = useMemo(() => {
    const now = Date.now();
    return (announcements ?? [])
      .filter((a) => a?.active)
      .filter((a) => {
        const t = new Date(a.expiresAt).getTime();
        return !Number.isNaN(t) && t > now;
      });
  }, [announcements]);

  // Rotate every 10s
  useEffect(() => {
    if (activeAnnouncements.length === 0) {
      setCurrentIndex(0);
      setTimeRemaining("");
      return;
    }
    if (currentIndex >= activeAnnouncements.length) {
      setCurrentIndex(0);
    }
    const id = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % activeAnnouncements.length);
    }, 10000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAnnouncements.length]);

  // Per-second countdown
  useEffect(() => {
    if (activeAnnouncements.length === 0) return;

    const updateTime = () => {
      const current = activeAnnouncements[currentIndex];
      if (!current) {
        setTimeRemaining("");
        return;
      }
      const expires = new Date(current.expiresAt).getTime();
      const now = Date.now();
      if (Number.isNaN(expires) || expires <= now) {
        setTimeRemaining("Expired");
        return;
      }
      const diff = expires - now;
      const minutes = Math.floor(diff / 60000);
      const seconds = Math.floor((diff % 60000) / 1000);
      setTimeRemaining(`${minutes}m ${seconds}s`);
    };

    updateTime();
    const id = setInterval(updateTime, 1000);
    return () => clearInterval(id);
  }, [activeAnnouncements, currentIndex]);

  if (activeAnnouncements.length === 0) return null;

  const currentAnnouncement = activeAnnouncements[currentIndex];
  if (!currentAnnouncement) return null;

  const severityClass =
    currentAnnouncement.severity === "danger"
      ? "bg-red-500/20 border-red-500 text-red-300"
      : "bg-yellow-500/20 border-yellow-500 text-yellow-300";

  const media = currentAnnouncement.media?.[0]; // first attachment

  return (
    <div className={`${severityClass} border rounded-xl p-4 mb-6`}>
      <div className="flex items-start gap-3">
        <i className="fas fa-bullhorn text-xl leading-6 mt-0.5" aria-hidden="true" />
        <div className="flex-1 min-w-0">
          {currentAnnouncement.message && (
            <p className="font-semibold text-base leading-6">
              {currentAnnouncement.message}
            </p>
          )}
          {media && (
            <div className="mt-3">
              <MediaRenderer media={media} />
            </div>
          )}
        </div>
        <div className="ml-2 flex-shrink-0 text-xs opacity-75 text-right">
          <i className="fas fa-clock mr-1" aria-hidden="true" />
          <span>{timeRemaining}</span>
        </div>
      </div>
    </div>
  );
}

function MediaRenderer({ media }: { media: AnnouncementMedia }) {
  const frame = "w-full rounded-lg overflow-hidden border border-white/10";

  if (media.type === "image") {
    return (
      <div className={`${frame} bg-black/30 max-h-[48vh] flex items-center justify-center`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={media.url}
          alt={media.alt ?? "Announcement image"}
          className="w-full h-full object-contain"
          loading="eager"
          decoding="sync"
        />
      </div>
    );
  }

  if (media.type === "video") {
    const autoplay = media.autoplay ?? true;
    const loop = media.loop ?? true;
    const muted = media.muted ?? true;      // helps autoplay
    const controls = media.controls ?? false;
    return (
      <div className={`${frame} bg-black max-h-[48vh]`}>
        <video
          src={media.url}
          poster={media.poster}
          autoPlay={autoplay}
          loop={loop}
          muted={muted}
          playsInline
          controls={controls}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  // AUDIO (voice)
  const autoplay = media.autoplay ?? false; // may be blocked unless kiosk policy allows
  const loop = media.loop ?? false;
  const controls = media.controls ?? true;  // default true so operator can play
  return (
    <div className={`${frame} bg-black/20 p-3`}>
      <div className="flex items-center gap-3">
        <i className="fas fa-microphone text-lg opacity-80" aria-hidden="true" />
        <audio
          src={media.url}
          autoPlay={autoplay}
          loop={loop}
          controls={controls}
          className="w-full"
        />
      </div>
    </div>
  );
}
