/** Hidden until tapped (spoiler-safe mode). Uses <details>, so it works without JavaScript. */
export function SpoilerText({ hidden, label, children }: { hidden: boolean; label: string; children: React.ReactNode }) {
  if (!hidden) return <>{children}</>;
  return (
    <details className="group">
      <summary className="cursor-pointer list-none text-sm font-semibold text-muted hover:text-ink">
        <span className="group-open:hidden">▸ {label}</span>
        <span className="hidden group-open:inline">▾ Hide</span>
      </summary>
      <div className="mt-1">{children}</div>
    </details>
  );
}
