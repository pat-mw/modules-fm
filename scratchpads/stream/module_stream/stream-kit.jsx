// stream-kit.jsx
// Reusable component library for module:stream.
// Atoms → Molecules → Organisms. All exported to window at the bottom.
// Tailwind classes; shadcn-inspired (forked) primitives.

const { useState, useEffect, useRef, useMemo, useCallback, createContext, useContext } = React;

// ============================================================
// Utilities
// ============================================================

const cn = (...args) => args.filter(Boolean).join(" ");

// Convert a hex color into "r,g,b" for rgba() usage
const hexToRgb = (hex) => {
  const h = hex.replace("#", "");
  const n = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const i = parseInt(n, 16);
  return `${(i >> 16) & 255},${(i >> 8) & 255},${i & 255}`;
};

// Build a theme object from an accent color
const makeTheme = (accent, opts = {}) => {
  const rgb = hexToRgb(accent);
  return {
    accent,
    rgb,
    bg: opts.bg || `linear-gradient(165deg, rgba(${rgb},0.10) 0%, #0a0d0c 45%, #06080a 100%)`,
    glow: opts.glow || `radial-gradient(circle at 75% 25%, rgba(${rgb},0.20), transparent 55%)`,
    surface: opts.surface || "rgba(255,255,255,0.04)",
    surfaceHover: opts.surfaceHover || "rgba(255,255,255,0.08)",
    border: opts.border || "rgba(255,255,255,0.06)",
  };
};

// ============================================================
// Procedural cover generator (no network)
// ============================================================

function makeCover({ label = "", c1 = "#222", c2 = "#444", c3 = "#888", pattern = "stripes" } = {}) {
  const patterns = {
    stripes: `
      <defs>
        <pattern id="p" patternUnits="userSpaceOnUse" width="22" height="22" patternTransform="rotate(32)">
          <rect width="22" height="22" fill="${c1}"/>
          <rect width="11" height="22" fill="${c2}"/>
        </pattern>
        <radialGradient id="g" cx="30%" cy="25%" r="85%">
          <stop offset="0%" stop-color="${c3}" stop-opacity="0.9"/>
          <stop offset="60%" stop-color="${c3}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="600" height="600" fill="url(#p)"/>
      <rect width="600" height="600" fill="url(#g)"/>
    `,
    rings: `
      <defs>
        <radialGradient id="g" cx="50%" cy="55%" r="70%">
          <stop offset="0%" stop-color="${c3}"/>
          <stop offset="45%" stop-color="${c1}"/>
          <stop offset="100%" stop-color="${c2}"/>
        </radialGradient>
      </defs>
      <rect width="600" height="600" fill="url(#g)"/>
      <g fill="none" stroke="${c3}" stroke-opacity="0.35" stroke-width="1.2">
        ${Array.from({length:14},(_,i)=>`<circle cx="420" cy="200" r="${30+i*28}"/>`).join("")}
      </g>
    `,
    grid: `
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${c1}"/>
          <stop offset="100%" stop-color="${c2}"/>
        </linearGradient>
        <pattern id="p" patternUnits="userSpaceOnUse" width="40" height="40">
          <path d="M0 0H40M0 0V40" stroke="${c3}" stroke-opacity="0.25" stroke-width="1"/>
        </pattern>
      </defs>
      <rect width="600" height="600" fill="url(#g)"/>
      <rect width="600" height="600" fill="url(#p)"/>
      <circle cx="180" cy="380" r="140" fill="${c3}" fill-opacity="0.35"/>
    `,
    noise: `
      <defs>
        <radialGradient id="g" cx="50%" cy="40%" r="80%">
          <stop offset="0%" stop-color="${c3}"/>
          <stop offset="55%" stop-color="${c1}"/>
          <stop offset="100%" stop-color="${c2}"/>
        </radialGradient>
        <filter id="n"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.25 0"/></filter>
      </defs>
      <rect width="600" height="600" fill="url(#g)"/>
      <rect width="600" height="600" filter="url(#n)"/>
    `,
    blocks: `
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${c2}"/>
          <stop offset="100%" stop-color="${c1}"/>
        </linearGradient>
      </defs>
      <rect width="600" height="600" fill="url(#g)"/>
      <rect x="60" y="60" width="200" height="200" fill="${c3}" fill-opacity="0.85"/>
      <rect x="320" y="200" width="220" height="120" fill="${c3}" fill-opacity="0.45"/>
      <rect x="120" y="360" width="380" height="80" fill="${c3}" fill-opacity="0.25"/>
    `,
    arc: `
      <defs>
        <linearGradient id="g" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stop-color="${c1}"/>
          <stop offset="100%" stop-color="${c2}"/>
        </linearGradient>
      </defs>
      <rect width="600" height="600" fill="url(#g)"/>
      <circle cx="600" cy="600" r="520" fill="${c3}" fill-opacity="0.30"/>
      <circle cx="600" cy="600" r="380" fill="${c3}" fill-opacity="0.45"/>
      <circle cx="600" cy="600" r="220" fill="${c3}" fill-opacity="0.65"/>
    `,
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" preserveAspectRatio="xMidYMid slice">
    ${patterns[pattern] || patterns.stripes}
    <g font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="rgba(255,255,255,0.78)">
      <text x="32" y="50" font-size="15" letter-spacing="3">ALBUM COVER</text>
      <text x="32" y="560" font-size="15" letter-spacing="3">${label}</text>
    </g>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// ============================================================
// Icons
// ============================================================

const Icon = {
  Sidebar: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/></svg>,
  ChevLeft: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M15 18l-6-6 6-6"/></svg>,
  ChevRight: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M9 6l6 6-6 6"/></svg>,
  Panel: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M15 4v16"/></svg>,
  Link: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M10 13a5 5 0 007.07 0l3-3a5 5 0 00-7.07-7.07l-1.5 1.5"/><path d="M14 11a5 5 0 00-7.07 0l-3 3a5 5 0 007.07 7.07l1.5-1.5"/></svg>,
  Play: (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><path d="M8 5.25v13.5c0 .82.9 1.32 1.6.88l10.5-6.75c.67-.43.67-1.33 0-1.76L9.6 4.37C8.9 3.93 8 4.43 8 5.25z"/></svg>,
  Pause: (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><rect x="6" y="4.5" width="4" height="15" rx="1.2"/><rect x="14" y="4.5" width="4" height="15" rx="1.2"/></svg>,
  Shuffle: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M16 3h5v5"/><path d="M4 20L21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/></svg>,
  Plus: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" {...p}><path d="M12 5v14M5 12h14"/></svg>,
  Download: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M12 4v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/></svg>,
  More: (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><circle cx="5.5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18.5" cy="12" r="1.6"/></svg>,
  Stack: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/><path d="M3 18l9 5 9-5"/></svg>,
  Chat: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M21 15a3 3 0 01-3 3H8l-5 4V6a3 3 0 013-3h12a3 3 0 013 3v9z"/></svg>,
  Rev: (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><path d="M12.5 6.2L5.4 11.3a.9.9 0 000 1.4l7.1 5.1c.6.4 1.5 0 1.5-.7V6.9c0-.7-.9-1.1-1.5-.7z"/><path d="M5.5 6.2L-1.6 11.3a.9.9 0 000 1.4l7.1 5.1c.6.4 1.5 0 1.5-.7V6.9c0-.7-.9-1.1-1.5-.7z" transform="translate(6 0)"/></svg>,
  Ffd: (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><path d="M11.5 6.2l7.1 5.1a.9.9 0 010 1.4l-7.1 5.1c-.6.4-1.5 0-1.5-.7V6.9c0-.7.9-1.1 1.5-.7z"/><path d="M4.5 6.2l7.1 5.1a.9.9 0 010 1.4l-7.1 5.1c-.6.4-1.5 0-1.5-.7V6.9c0-.7.9-1.1 1.5-.7z" transform="translate(-6 0)"/></svg>,
  Repeat: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 014-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 01-4 4H3"/></svg>,
  Clock: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>,
  Share: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v14"/></svg>,
  User: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...p}><circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 016-6h4a6 6 0 016 6v1"/></svg>,
  WifiFull: (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><path d="M2 8.8C5 6 8.4 4.5 12 4.5s7 1.5 10 4.3l-2 2C17.4 8.7 14.8 7.5 12 7.5S6.6 8.7 4 10.8l-2-2zm4 4C7.7 11.2 9.7 10.3 12 10.3s4.3.9 6 2.5l-2 2c-1.1-1-2.5-1.6-4-1.6s-2.9.6-4 1.6l-2-2zm4 4c.5-.5 1.2-.8 2-.8s1.5.3 2 .8L12 20l-2-3.2z"/></svg>,
  Cell: (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><rect x="1" y="14" width="3.2" height="7" rx="0.6"/><rect x="6.2" y="10" width="3.2" height="11" rx="0.6"/><rect x="11.4" y="6" width="3.2" height="15" rx="0.6"/><rect x="16.6" y="2" width="3.2" height="19" rx="0.6"/></svg>,
  Search: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>,
  Home: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/></svg>,
  Disc: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...p}><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/></svg>,
  Folder: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"/></svg>,
  Heart: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.6l-1-1a5.5 5.5 0 10-7.8 7.8l1 1L12 21l7.8-7.8 1-1a5.5 5.5 0 000-7.8z"/></svg>,
  Settings: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...p}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>,
  Sparkle: (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2z"/></svg>,
  Filter: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M22 3H2l8 9.5V19l4 2v-8.5L22 3z"/></svg>,
  Grid: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>,
  List: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>,
};

// ============================================================
// Atoms — primitives
// ============================================================

const Button = ({ variant = "default", size = "md", className = "", children, ...rest }) => {
  const base = "inline-flex items-center justify-center gap-2 rounded-full font-medium transition-all duration-150 active:scale-[0.97] focus:outline-none select-none whitespace-nowrap";
  const variants = {
    default: "bg-white text-black hover:bg-white/90",
    ghost: "bg-white/[0.06] text-white/90 hover:bg-white/[0.10] border border-white/[0.08]",
    subtle: "bg-white/[0.04] text-white/80 hover:bg-white/[0.08]",
    outline: "bg-transparent border border-white/15 text-white/90 hover:bg-white/[0.06]",
    icon: "bg-white/[0.06] text-white/80 hover:bg-white/[0.10] border border-white/[0.06]",
  };
  const sizes = {
    sm: "h-8 px-3 text-[13px]",
    md: "h-9 px-4 text-[13px]",
    lg: "h-11 px-5 text-sm",
    icon: "h-9 w-9 p-0",
    iconSm: "h-8 w-8 p-0",
  };
  return (
    <button className={cn(base, variants[variant], sizes[size], className)} {...rest}>
      {children}
    </button>
  );
};

const Pill = ({ active, children, onClick }) => (
  <button
    onClick={onClick}
    className={cn(
      "h-7 px-3.5 rounded-full text-[12.5px] font-medium transition-all",
      active ? "bg-white/[0.10] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]" : "text-white/55 hover:text-white/80"
    )}
  >
    {children}
  </button>
);

const IconButton = ({ children, className = "", size = 32, ...rest }) => (
  <button
    className={cn("rounded-md hover:bg-white/[0.05] text-white/55 hover:text-white flex items-center justify-center transition-colors", className)}
    style={{ width: size, height: size }}
    {...rest}
  >
    {children}
  </button>
);

const Badge = ({ children, accent, className = "" }) => (
  <span
    className={cn("inline-flex items-center gap-1 h-[22px] px-2.5 rounded-full text-[11px] font-medium", className)}
    style={{
      background: accent ? `rgba(${hexToRgb(accent)},0.14)` : "rgba(255,255,255,0.07)",
      color: accent || "rgba(255,255,255,0.7)",
      boxShadow: accent ? `inset 0 0 0 1px rgba(${hexToRgb(accent)},0.22)` : undefined,
    }}
  >
    {children}
  </span>
);

const TextInput = ({ icon, className = "", ...rest }) => (
  <div className={cn("relative flex items-center", className)}>
    {icon && <span className="absolute left-3 text-white/40 pointer-events-none">{icon}</span>}
    <input
      className={cn(
        "w-full h-9 rounded-full bg-white/[0.04] border border-white/[0.06] text-[13px] text-white placeholder:text-white/35 focus:outline-none focus:bg-white/[0.06] focus:border-white/[0.12] transition-colors",
        icon ? "pl-9 pr-3" : "px-3.5"
      )}
      {...rest}
    />
  </div>
);

// ============================================================
// Atoms — Artwork
// ============================================================

// Artwork — renders an album cover at any size with rounded corners + shadow.
// Falls back to ArtworkPlaceholder if no src.
const Artwork = ({ src, label, accent, size, radius = 12, shadow = true, className = "", style = {} }) => {
  const dim = typeof size === "number" ? { width: size, height: size } : { width: "100%", aspectRatio: "1 / 1" };
  if (!src) {
    return <ArtworkPlaceholder label={label} accent={accent} radius={radius} shadow={shadow} className={className} style={{ ...dim, ...style }} />;
  }
  return (
    <div
      className={cn("overflow-hidden flex-shrink-0", className)}
      style={{
        ...dim,
        borderRadius: radius,
        backgroundImage: `url("${src}")`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundColor: "#1a1a1c",
        boxShadow: shadow ? "0 12px 30px -10px rgba(0,0,0,0.55)" : undefined,
        ...style,
      }}
    />
  );
};

const ArtworkPlaceholder = ({ label = "", accent = "#888", radius = 12, shadow = true, className = "", style = {} }) => {
  const rgb = hexToRgb(accent);
  return (
    <div
      className={cn("relative overflow-hidden flex-shrink-0 flex items-end justify-start p-3", className)}
      style={{
        borderRadius: radius,
        background: `linear-gradient(135deg, rgba(${rgb},0.35), rgba(${rgb},0.10) 60%, rgba(0,0,0,0.4))`,
        boxShadow: shadow ? "0 12px 30px -10px rgba(0,0,0,0.55)" : undefined,
        ...style,
      }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: `radial-gradient(circle at 30% 25%, rgba(${rgb},0.5), transparent 60%)` }}
      />
      <span className="relative text-[10px] tracking-[0.18em] uppercase text-white/70 font-mono">{label}</span>
    </div>
  );
};

// ============================================================
// Atoms — Waveform
// ============================================================

function useBars(count, seed = 1) {
  return useMemo(() => {
    const out = [];
    let s = seed * 9301 + 49297;
    for (let i = 0; i < count; i++) {
      s = (s * 9301 + 49297) % 233280;
      const r = s / 233280;
      const env = 0.35 + 0.55 * Math.sin((i / count) * Math.PI);
      const jitter = 0.35 + r * 0.65;
      out.push(Math.max(0.08, env * jitter));
    }
    return out;
  }, [count, seed]);
}

const Waveform = ({ progress = 0.5, barCount = 140, accent = "#22d3a3", height = 48, seed = 1, onSeek }) => {
  const bars = useBars(barCount, seed);
  const ref = useRef(null);
  const handle = (e) => {
    if (!onSeek || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    onSeek(Math.max(0, Math.min(1, x)));
  };
  return (
    <div
      ref={ref}
      onClick={handle}
      className="relative flex items-center gap-[2px] w-full cursor-pointer select-none"
      style={{ height }}
    >
      {bars.map((v, i) => {
        const played = i / barCount <= progress;
        return (
          <div
            key={i}
            className="flex-1 rounded-full"
            style={{
              height: `${v * 100}%`,
              background: played ? "rgba(255,255,255,0.72)" : "rgba(255,255,255,0.18)",
              minWidth: 1,
            }}
          />
        );
      })}
      <div
        className="absolute top-0 bottom-0 w-[2px] rounded-full pointer-events-none"
        style={{ left: `calc(${progress * 100}% - 1px)`, background: accent, boxShadow: `0 0 8px ${accent}` }}
      />
    </div>
  );
};

// Animated equalizer bars (3-bar bouncing indicator)
const Equalizer = ({ accent = "#fff", size = 12 }) => (
  <div className="flex items-end gap-[2px]" style={{ height: size }}>
    <span className="w-[2px] rounded-sm animate-[eq_0.9s_ease-in-out_infinite]" style={{ background: accent, height: "70%" }} />
    <span className="w-[2px] rounded-sm animate-[eq_0.9s_ease-in-out_infinite_0.2s]" style={{ background: accent, height: "100%" }} />
    <span className="w-[2px] rounded-sm animate-[eq_0.9s_ease-in-out_infinite_0.4s]" style={{ background: accent, height: "50%" }} />
  </div>
);

// ============================================================
// Molecules — Track row
// ============================================================

const TrackRow = ({ idx, title, comments, versions, duration, active, playing, accent, onClick, hasComment }) => {
  return (
    <div
      onClick={onClick}
      className={cn(
        "group grid items-center gap-3 px-3 h-11 rounded-lg cursor-pointer transition-colors",
        active ? "bg-white/[0.06]" : "hover:bg-white/[0.035]"
      )}
      style={{ gridTemplateColumns: "28px 1fr auto auto 44px 28px" }}
    >
      <div className="text-[12.5px] tabular-nums flex items-center justify-center" style={{ color: active ? accent : "rgba(255,255,255,0.4)" }}>
        {active && playing ? <Equalizer accent={accent} /> : idx}
      </div>
      <div className={cn("text-[13.5px] truncate", active ? "text-white" : "text-white/85")}>{title}</div>
      <div className="flex items-center gap-1">
        {hasComment && (
          <div className="h-[22px] px-2.5 rounded-full bg-white/[0.07] text-white/70 text-[11px] flex items-center gap-1">
            <Icon.Chat width="11" height="11" />
            Comment
          </div>
        )}
      </div>
      <div className="flex items-center gap-3 text-[11.5px] text-white/40 tabular-nums">
        <div className="flex items-center gap-1"><Icon.Chat width="11" height="11" />{comments}</div>
        <div className="flex items-center gap-1"><Icon.Stack width="11" height="11" />v{versions}</div>
      </div>
      <div className="text-[12px] text-white/45 tabular-nums text-right">{duration}</div>
      <button className="opacity-0 group-hover:opacity-100 text-white/50 hover:text-white transition-opacity h-7 w-7 flex items-center justify-center rounded-md hover:bg-white/[0.06]">
        <Icon.More width="14" height="14" />
      </button>
    </div>
  );
};

// ============================================================
// Molecules — AlbumHeader (cover + meta + transport)
// ============================================================

const AlbumHeader = ({ album, artist, cover, accent, trackCount, totalDuration, playing, onTogglePlay, label, size = "md", description }) => {
  const sizes = {
    sm: { cover: 110, title: "26px", gap: 4 },
    md: { cover: 150, title: "38px", gap: 6 },
    lg: { cover: 220, title: "56px", gap: 8 },
  }[size];
  return (
    <div className="flex items-start gap-6">
      <Artwork src={cover} label={label} accent={accent} size={sizes.cover} radius={14} />
      <div className="flex-1 pt-2 min-w-0">
        <div className="text-[10.5px] tracking-[0.12em] uppercase text-white/40 mb-2 flex items-center gap-2">
          <span>{trackCount} tracks</span>
          <span className="text-white/25">·</span>
          <span>{totalDuration}</span>
        </div>
        <h1 className="font-semibold leading-[1.05] tracking-[-0.02em] mb-1 truncate" style={{ fontSize: sizes.title }}>{album}</h1>
        <div className="flex items-center gap-1 text-[13px] text-white/55 hover:text-white/80 cursor-pointer w-fit">
          {artist} <Icon.ChevRight width="11" height="11" />
        </div>
        {description && description.trim() && (
          <p className="text-[13.5px] leading-[1.55] text-white/60 mt-3 max-w-[560px] whitespace-pre-wrap" style={{ textWrap: "pretty" }}>
            {description}
          </p>
        )}
        <div className="flex items-center gap-2 mt-5">
          <Button variant="default" size="md" onClick={onTogglePlay} className="!h-9 !px-5">
            {playing ? <Icon.Pause width="14" height="14" /> : <Icon.Play width="12" height="12" />}
            {playing ? "Pause" : "Play"}
          </Button>
          <Button variant="ghost" size="md" className="!h-9 !px-4">
            <Icon.Shuffle width="13" height="13" />
            Shuffle
          </Button>
          <div className="w-px h-6 bg-white/10 mx-1" />
          <Button variant="icon" size="icon"><Icon.Plus width="15" height="15" /></Button>
          <Button variant="icon" size="icon"><Icon.Download width="14" height="14" /></Button>
          <Button variant="icon" size="icon"><Icon.More width="15" height="15" /></Button>
        </div>
      </div>
    </div>
  );
};

// ============================================================
// Molecules — MiniPlayer (transport bar)
// ============================================================

const MiniPlayer = ({ cover, label, album, trackTitle, accent, playing, onTogglePlay, progress, onSeek, currentTime = "3:08", remaining = "-4:43", seed = 1 }) => (
  <div className="relative border-t border-white/[0.04] bg-black/30 backdrop-blur-sm">
    <div className="flex items-center gap-4 px-4 h-[66px]">
      <div className="flex items-center gap-3 min-w-[220px]">
        <Artwork src={cover} label={label} accent={accent} size={44} radius={8} shadow={false} />
        <div className="min-w-0">
          <div className="text-[9.5px] tracking-[0.14em] uppercase text-white/40 truncate">{album}</div>
          <div className="text-[12.5px] text-white/90 truncate">{trackTitle}</div>
        </div>
      </div>
      <div className="flex items-center gap-1.5 text-white/80">
        <button className="h-8 w-8 flex items-center justify-center hover:text-white"><Icon.Rev width="16" height="16" /></button>
        <button onClick={onTogglePlay} className="h-9 w-9 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 transition-transform">
          {playing ? <Icon.Pause width="14" height="14" /> : <Icon.Play width="12" height="12" />}
        </button>
        <button className="h-8 w-8 flex items-center justify-center hover:text-white"><Icon.Ffd width="16" height="16" /></button>
        <button className="h-8 w-8 flex items-center justify-center text-white/55 hover:text-white"><Icon.Repeat width="14" height="14" /></button>
      </div>
      <div className="flex-1 flex items-center gap-3 min-w-0">
        <span className="text-[11px] text-white/45 tabular-nums">{currentTime}</span>
        <div className="flex-1 min-w-0">
          <Waveform progress={progress} barCount={160} accent={accent} height={32} seed={seed} onSeek={onSeek} />
        </div>
        <span className="text-[11px] text-white/45 tabular-nums">{remaining}</span>
      </div>
    </div>
  </div>
);

// ============================================================
// Organisms — DesktopPlayer (album detail page)
// ============================================================

const DesktopPlayer = ({ theme, tracks, album, artist, cover, label, activeTrackIdx, onSelectTrack, playing, onTogglePlay, progress, onSeek, discography = [], onOpenAlbum, description }) => {
  const [tab, setTab] = useState("Listen");
  const activeTrack = tracks[activeTrackIdx];

  return (
    <div
      className="relative w-full h-full rounded-[18px] overflow-hidden text-white flex flex-col"
      style={{
        background: theme.bg,
        boxShadow: "0 30px 80px -20px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(255,255,255,0.04)",
      }}
    >
      <div className="absolute inset-0 pointer-events-none" style={{ background: theme.glow, mixBlendMode: "screen", opacity: 0.55 }} />

      {/* Top bar */}
      <div className="relative flex items-center justify-between px-4 h-12 border-b border-white/[0.04]">
        <div className="flex items-center gap-1 text-white/55">
          <IconButton><Icon.Sidebar width="16" height="16" /></IconButton>
          <IconButton><Icon.ChevLeft width="16" height="16" /></IconButton>
        </div>
        <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-0.5 bg-black/30 rounded-full p-0.5 border border-white/[0.04]">
          <Pill active={tab === "Listen"} onClick={() => setTab("Listen")}>Listen</Pill>
          <Pill active={tab === "Manage"} onClick={() => setTab("Manage")}>Manage</Pill>
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="sm" className="!rounded-full !h-7 !px-3 !text-[12px]">
            Share
            <Icon.Link width="12" height="12" />
          </Button>
          <IconButton><Icon.Panel width="16" height="16" /></IconButton>
        </div>
      </div>

      <div className="relative flex-1 overflow-auto scroll-area">
        <div className="px-10 pt-8 pb-8 flex flex-col">
          <div className="mb-6">
            <AlbumHeader
              album={album}
              artist={artist}
              cover={cover}
              accent={theme.accent}
              label={label}
              trackCount={tracks.length}
              totalDuration="32:11"
              playing={playing}
              onTogglePlay={onTogglePlay}
              description={description}
            />
          </div>
          <div className="-mx-3">
            <div className="flex flex-col">
              {tracks.map((t, i) => (
                <TrackRow
                  key={i}
                  idx={i + 1}
                  title={t.title}
                  comments={t.comments}
                  versions={t.versions}
                  duration={t.duration}
                  active={i === activeTrackIdx}
                  playing={playing && i === activeTrackIdx}
                  accent={theme.accent}
                  hasComment={t.hasComment}
                  onClick={() => onSelectTrack(i)}
                />
              ))}
            </div>
          </div>

          {discography.length > 0 && (
            <div className="mt-12 pt-8 border-t border-white/[0.05]">
              <SectionHeader
                title={`More by ${artist}`}
                subtitle="From your library"
                accent={theme.accent}
                action={
                  <button className="text-[12px] text-white/45 hover:text-white/85 flex items-center gap-1">
                    See all <Icon.ChevRight width="11" height="11" />
                  </button>
                }
              />
              <div className="grid grid-cols-5 gap-5">
                {discography.map((a) => (
                  <AlbumCard
                    key={a.id}
                    album={a}
                    variant="tile"
                    onOpen={() => onOpenAlbum && onOpenAlbum(a)}
                    onPlay={() => onOpenAlbum && onOpenAlbum(a)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <MiniPlayer
        cover={cover}
        label={label}
        album={album}
        trackTitle={activeTrack.title}
        accent={theme.accent}
        playing={playing}
        onTogglePlay={onTogglePlay}
        progress={progress}
        onSeek={onSeek}
        seed={activeTrackIdx + 13}
      />
    </div>
  );
};

// ============================================================
// Organisms — MobilePlayer (now-playing screen)
// ============================================================

const MobilePlayer = ({ theme, cover, label, trackTitle, artist, playing, onTogglePlay, progress, onSeek }) => {
  return (
    <div
      className="relative w-full h-full rounded-[44px] overflow-hidden text-white flex flex-col"
      style={{
        background: theme.bg,
        boxShadow: "0 30px 80px -20px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(255,255,255,0.05)",
      }}
    >
      <div className="absolute inset-0 pointer-events-none" style={{ background: theme.glow, mixBlendMode: "screen", opacity: 0.55 }} />

      <div className="relative flex items-center justify-between px-8 pt-3 pb-1 text-[14px] font-semibold">
        <span className="tabular-nums">9:41</span>
        <div className="flex items-center gap-1.5 text-white">
          <Icon.Cell width="15" height="12" />
          <Icon.WifiFull width="15" height="11" />
          <div className="relative">
            <div className="w-[22px] h-[11px] rounded-[3px] border border-white/90" />
            <div className="absolute top-[2px] left-[2px] w-[17px] h-[7px] rounded-[1.5px] bg-white" />
            <div className="absolute top-[3px] -right-[2px] w-[1.5px] h-[5px] rounded-sm bg-white/90" />
          </div>
        </div>
      </div>

      <div className="relative flex justify-center py-3">
        <div className="w-9 h-1 rounded-full bg-white/25" />
      </div>

      <div className="relative flex-1 px-5 pb-6 flex flex-col">
        <div className="mb-6">
          <Artwork src={cover} label={label} accent={theme.accent} radius={18} />
        </div>

        <div className="flex items-center justify-between mb-5">
          <div className="min-w-0">
            <div className="text-[19px] font-semibold leading-tight truncate">{trackTitle}</div>
            <div className="text-[14px] text-white/55 truncate">{artist}</div>
          </div>
          <button className="h-9 w-9 rounded-full bg-white/[0.08] border border-white/[0.06] flex items-center justify-center text-white/80 flex-shrink-0 ml-3">
            <Icon.Stack width="16" height="16" />
          </button>
        </div>

        <div className="mb-1">
          <Waveform progress={progress} barCount={90} accent={theme.accent} seed={42} onSeek={onSeek} />
        </div>

        <div className="flex items-center justify-between mt-1 mb-6">
          <span className="text-[11.5px] text-white/45 tabular-nums">3:08</span>
          <div className="flex items-center gap-1 text-[11px] text-white/45">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M3 12h3l2-6 4 12 2-6h3M18 12h3"/></svg>
            Lossless
          </div>
          <span className="text-[11.5px] text-white/45 tabular-nums">-4:43</span>
        </div>

        <div className="flex items-center justify-between mb-8 px-1">
          <button className="h-11 w-11 rounded-full text-white/70 flex items-center justify-center"><Icon.Clock width="22" height="22" /></button>
          <button className="text-white/90 hover:text-white"><Icon.Rev width="30" height="30" /></button>
          <button onClick={onTogglePlay} className="h-16 w-16 rounded-full bg-white text-black flex items-center justify-center shadow-[0_10px_30px_rgba(0,0,0,0.35)] hover:scale-105 transition-transform">
            {playing ? <Icon.Pause width="24" height="24" /> : <Icon.Play width="22" height="22" />}
          </button>
          <button className="text-white/90 hover:text-white"><Icon.Ffd width="30" height="30" /></button>
          <button className="h-11 w-11 rounded-full text-white/70 flex items-center justify-center"><Icon.Repeat width="20" height="20" /></button>
        </div>

        <div className="flex items-center justify-between mt-auto">
          <button className="h-10 w-10 rounded-full bg-white/[0.06] border border-white/[0.05] flex items-center justify-center text-white/60"><Icon.User width="18" height="18" /></button>
          <button className="h-10 px-4 rounded-full bg-white/[0.08] border border-white/[0.05] flex items-center gap-2 text-[13px] text-white/85">
            <Icon.Chat width="14" height="14" />
            Comment
          </button>
          <button className="h-10 w-10 rounded-full flex items-center justify-center text-white/70"><Icon.Share width="17" height="17" /></button>
        </div>

        <div className="flex justify-center mt-5">
          <div className="w-32 h-[5px] rounded-full bg-white/70" />
        </div>
      </div>
    </div>
  );
};

// ============================================================
// Organisms — AlbumCard (catalog cell)
// ============================================================

// Variants:
//  - "tile" (default): square cover on top, meta below
//  - "row": small square cover on left, meta on right (good for compact lists)
//  - "feature": large cover with overlaid meta (hero)
const AlbumCard = ({
  album, // {id, name, artist, cover, label, accent, tracks?, lastUpdated?, status?}
  variant = "tile",
  onPlay,
  onOpen,
  active,
  className = "",
}) => {
  const accent = album.accent || "#888";

  if (variant === "row") {
    return (
      <div
        onClick={onOpen}
        className={cn(
          "group flex items-center gap-3 p-2 pr-3 rounded-xl cursor-pointer transition-colors border border-transparent",
          active ? "bg-white/[0.06] border-white/[0.06]" : "hover:bg-white/[0.04]",
          className
        )}
      >
        <div className="relative">
          <Artwork src={album.cover} label={album.label} accent={accent} size={48} radius={8} shadow={false} />
          <button
            onClick={(e) => { e.stopPropagation(); onPlay && onPlay(album); }}
            className="absolute inset-0 m-auto h-7 w-7 rounded-full bg-black/55 backdrop-blur-sm text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <Icon.Play width="10" height="10" />
          </button>
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] text-white/90 truncate font-medium">{album.name}</div>
          <div className="text-[12px] text-white/45 truncate">{album.artist}</div>
        </div>
        {album.status && <Badge accent={accent}>{album.status}</Badge>}
        <span className="text-[11px] text-white/35 tabular-nums">{album.lastUpdated}</span>
      </div>
    );
  }

  if (variant === "feature") {
    return (
      <div
        onClick={onOpen}
        className={cn("group relative rounded-2xl overflow-hidden cursor-pointer", className)}
        style={{
          aspectRatio: "16 / 9",
          background: `linear-gradient(135deg, rgba(${hexToRgb(accent)},0.35), rgba(0,0,0,0.4))`,
          boxShadow: "0 30px 60px -20px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(255,255,255,0.06)",
        }}
      >
        {/* Background art */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: album.cover ? `url("${album.cover}")` : undefined,
            backgroundSize: "cover",
            backgroundPosition: "center",
            filter: "blur(28px) saturate(1.4)",
            transform: "scale(1.15)",
            opacity: 0.55,
          }}
        />
        <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0.65) 100%)" }} />
        {/* Foreground */}
        <div className="relative h-full flex items-end gap-6 p-7">
          <Artwork src={album.cover} label={album.label} accent={accent} size={180} radius={14} />
          <div className="flex-1 min-w-0 pb-1">
            <div className="text-[10.5px] tracking-[0.16em] uppercase text-white/55 mb-2 flex items-center gap-2">
              <Icon.Sparkle width="11" height="11" style={{ color: accent }} />
              Recently active
            </div>
            <div className="text-white text-[34px] font-semibold leading-tight tracking-[-0.02em] truncate">{album.name}</div>
            <div className="text-white/65 text-[14px] truncate">{album.artist} · {Array.isArray(album.tracks) ? album.tracks.length : (album.tracks ?? 9)} tracks · updated {album.lastUpdated || "today"}</div>
            <div className="flex items-center gap-2 mt-4">
              <Button
                variant="default"
                size="md"
                onClick={(e) => { e.stopPropagation(); onPlay && onPlay(album); }}
              >
                <Icon.Play width="12" height="12" />
                Play
              </Button>
              <Button variant="ghost" size="md" onClick={(e) => { e.stopPropagation(); onOpen && onOpen(album); }}>
                Open project
                <Icon.ChevRight width="11" height="11" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Default: tile
  return (
    <div
      onClick={onOpen}
      className={cn("group cursor-pointer", className)}
    >
      <div className="relative mb-3">
        <Artwork src={album.cover} label={album.label} accent={accent} radius={14} />
        {/* Hover play button */}
        <button
          onClick={(e) => { e.stopPropagation(); onPlay && onPlay(album); }}
          className="absolute right-2.5 bottom-2.5 h-11 w-11 rounded-full bg-white text-black flex items-center justify-center opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all shadow-[0_10px_25px_rgba(0,0,0,0.5)]"
          style={{ boxShadow: `0 10px 25px rgba(${hexToRgb(accent)},0.45)` }}
        >
          <Icon.Play width="14" height="14" />
        </button>
        {/* Status badge */}
        {album.status && (
          <div className="absolute left-2.5 top-2.5">
            <Badge accent={accent}>{album.status}</Badge>
          </div>
        )}
      </div>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] text-white/95 truncate font-medium">{album.name}</div>
          <div className="text-[12px] text-white/45 truncate">{album.artist}</div>
          <div className="text-[11px] text-white/35 mt-1 flex items-center gap-2">
            <span>{Array.isArray(album.tracks) ? album.tracks.length : (album.tracks ?? 9)} tracks</span>
            {album.lastUpdated && (<><span className="text-white/20">·</span><span>{album.lastUpdated}</span></>)}
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================
// Organisms — Sidebar (app shell)
// ============================================================

const Sidebar = ({ items = [], activeId, onSelect, footer, header, width = 240 }) => (
  <div
    className="h-full flex flex-col border-r border-white/[0.04] bg-black/20"
    style={{ width }}
  >
    {header && <div className="px-4 pt-4 pb-3">{header}</div>}
    <div className="flex-1 overflow-auto px-3 py-2">
      {items.map((item, i) => {
        if (item.type === "header") {
          return (
            <div key={i} className="px-2 pt-4 pb-1.5 text-[10.5px] tracking-[0.14em] uppercase text-white/35">
              {item.label}
            </div>
          );
        }
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id || i}
            onClick={() => onSelect && onSelect(item.id)}
            className={cn(
              "group w-full h-9 px-2.5 rounded-lg flex items-center gap-2.5 text-left text-[13px] transition-colors",
              isActive ? "bg-white/[0.07] text-white" : "text-white/65 hover:bg-white/[0.04] hover:text-white/90"
            )}
          >
            {item.icon && <span className={cn("flex items-center justify-center", isActive ? "text-white" : "text-white/55")}>{item.icon}</span>}
            <span className="flex-1 truncate">{item.label}</span>
            {item.count != null && <span className="text-[11px] text-white/35 tabular-nums">{item.count}</span>}
            {item.dot && <span className="w-[6px] h-[6px] rounded-full" style={{ background: item.dot }} />}
          </button>
        );
      })}
    </div>
    {footer && <div className="px-3 pb-3 pt-2 border-t border-white/[0.04]">{footer}</div>}
  </div>
);

// ============================================================
// Organisms — TopBar (catalog top chrome)
// ============================================================

const TopBar = ({ left, center, right, height = 56 }) => (
  <div
    className="relative flex items-center justify-between px-4 border-b border-white/[0.04] bg-black/15 backdrop-blur-sm"
    style={{ height }}
  >
    <div className="flex items-center gap-1.5 text-white/65">{left}</div>
    {center && <div className="absolute left-1/2 -translate-x-1/2">{center}</div>}
    <div className="flex items-center gap-1.5">{right}</div>
  </div>
);

// ============================================================
// Organisms — SectionHeader (catalog row title)
// ============================================================

const SectionHeader = ({ title, subtitle, action, accent }) => (
  <div className="flex items-end justify-between mb-4">
    <div>
      {accent && (
        <div className="flex items-center gap-1.5 mb-1.5 text-[10.5px] tracking-[0.16em] uppercase font-medium" style={{ color: accent }}>
          <span className="w-3 h-px" style={{ background: accent }} /> {subtitle}
        </div>
      )}
      <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-white">{title}</h2>
      {!accent && subtitle && <div className="text-[13px] text-white/50 mt-0.5">{subtitle}</div>}
    </div>
    {action}
  </div>
);

// ============================================================
// Hook — useTransport (play/pause/seek state for any album)
// ============================================================

function useTransport(initialIdx = 0, initialProgress = 0.42) {
  const [activeIdx, setActiveIdx] = useState(initialIdx);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(initialProgress);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setProgress((p) => (p + 0.003 >= 1 ? 0 : p + 0.003));
    }, 200);
    return () => clearInterval(id);
  }, [playing]);
  return {
    activeIdx, setActiveIdx,
    playing, setPlaying,
    togglePlay: () => setPlaying((v) => !v),
    progress, setProgress,
  };
}

// ============================================================
// Exports
// ============================================================

Object.assign(window, {
  // utilities
  cn, hexToRgb, makeTheme, makeCover,
  // icons
  Icon,
  // atoms
  Button, Pill, IconButton, Badge, TextInput,
  Artwork, ArtworkPlaceholder,
  Waveform, Equalizer,
  // molecules
  TrackRow, AlbumHeader, MiniPlayer,
  // organisms
  AlbumCard, Sidebar, TopBar, SectionHeader,
  DesktopPlayer, MobilePlayer,
  // hooks
  useTransport,
});
