export function BusyOverlay({ label }: { label: string }) {
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-6"
      role="alertdialog"
      aria-busy
      aria-live="assertive"
      aria-label={label}
    >
      <div className="flex w-full max-w-xs flex-col items-center gap-4 rounded-2xl bg-surface-lowest px-6 py-5 shadow-card">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-variant">
          <div className="h-full w-1/3 rounded-full bg-primary chial-loading-bar" />
        </div>
        <p className="text-center text-sm font-semibold text-on-surface">{label}</p>
      </div>
    </div>
  )
}
