import { useState } from 'preact/hooks';

/** Favicon with a first-letter fallback when there's no icon or it fails to load. */
export function SiteIcon({ src, label }: { src: string | undefined; label: string }) {
  const [failed, setFailed] = useState<string | null>(null);

  if (src && failed !== src) {
    return (
      <img
        class="site-icon"
        src={src}
        alt=""
        width={20}
        height={20}
        loading="lazy"
        draggable={false}
        onError={() => setFailed(src)}
      />
    );
  }
  return (
    <span class="site-icon is-letter" aria-hidden="true">
      {(label.trim().charAt(0) || '?').toUpperCase()}
    </span>
  );
}
