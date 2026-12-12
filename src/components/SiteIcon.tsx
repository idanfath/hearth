import { useState } from 'preact/hooks';

/**
 * Favicon over a first-letter fallback. The letter shows while the icon loads
 * (private hosts can hang) and stays if it fails.
 */
export function SiteIcon({ src, label }: { src: string | undefined; label: string }) {
  const [loaded, setLoaded] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const showImage = src && failed !== src;

  return (
    <span class={loaded === src && showImage ? 'site-icon is-loaded' : 'site-icon'} aria-hidden="true">
      <span class="site-letter">{(label.trim().charAt(0) || '?').toUpperCase()}</span>
      {showImage && (
        <img
          src={src}
          alt=""
          width={24}
          height={24}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          draggable={false}
          onLoad={() => setLoaded(src)}
          onError={() => setFailed(src)}
        />
      )}
    </span>
  );
}
