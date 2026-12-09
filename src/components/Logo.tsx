/** The Hearth mark: a fireplace arch in brass with an ember flame inside. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" class="logo">
      <path
        d="M8.5 27V14.5a7.5 7.5 0 0 1 15 0V27"
        fill="none"
        stroke="var(--brass)"
        stroke-width="2.4"
        stroke-linecap="round"
      />
      <path
        class="logo-flame"
        d="M16 26c-2.6 0-4.2-1.9-4.2-4.2 0-2 1.2-3.3 2.3-4.6.2 1.2.9 2 1.7 2.2-.3-2.3.9-4.3 2.6-5.6-.1 2.2 1.7 3.6 1.7 6.6 0 3.3-1.6 5.6-4.1 5.6Z"
        fill="var(--ember)"
      />
    </svg>
  );
}
