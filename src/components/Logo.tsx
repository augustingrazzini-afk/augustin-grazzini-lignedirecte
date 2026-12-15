/** Logo maison : un bouton lecture accolé à une tête de lecture. */
export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#22d3ee" />
      <path d="M11 8.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 11 8.5z" fill="#0f0f10" />
      <rect x="6" y="8" width="2.5" height="16" rx="1.25" fill="#0f0f10" />
    </svg>
  );
}
