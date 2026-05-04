export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={`brand-mark ${className ?? ''}`}>
      modules<span className="dot">.</span>fm
    </span>
  );
}
