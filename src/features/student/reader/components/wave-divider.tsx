/** A rule across the page, broken in the middle by a wave: above it the task, below it the dialogue. */
export function WaveDivider() {
  return (
    <div data-testid="wave-divider" aria-hidden="true" className="my-3 flex items-center gap-1.5">
      <span className="h-px flex-1 bg-(--ssz-border-strong)" />
      <svg
        width="64"
        height="12"
        viewBox="0 0 64 12"
        fill="none"
        className="shrink-0 text-(--ssz-color-primary-500)"
      >
        {/* Five even half-swells about the rule's own height: the same from either side. */}
        <path
          d="M2 6 q6 -9 12 0 t12 0 t12 0 t12 0 t12 0"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      <span className="h-px flex-1 bg-(--ssz-border-strong)" />
    </div>
  );
}
