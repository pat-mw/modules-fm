// Music collaboration player — Desktop + Mobile components
// Uses Tailwind via CDN classes on the page; shadcn-style primitives inline.

const { useState, useEffect, useRef, useMemo } = React;

// ---------- Primitives (shadcn-inspired, forked) ----------

const cn = (...args) => args.filter(Boolean).join(" ");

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

// ---------- Icons ----------

const Icon = {
  Sidebar: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/></svg>,
  ChevLeft: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M15 18l-6-6 6-6"/></svg>,
  Panel: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M15 4v16"/></svg>,
  Link: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M10 13a5 5 0 007.07 0l3-3a5 5 0 00-7.07-7.07l-1.5 1.5"/><path d="M14 11a5 5 0 00-7.07 0l-3 3a5 5 0 007.07 7.07l1.5-1.5"/></svg>,
  Play: (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><path d="M8 5.25v13.5c0 .82.9 1.32 1.6.88l10.5-6.75c.67-.43.67-1.33 0-1.76L9.6 4.37C8.9 3.93 8 4.43 8 5.25z"/></svg>,
  Pause: (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><rect x="6" y="4.5" width="4" height="15" rx="1.2"/><rect x="14" y="4.5" width="4" height="15" rx="1.2"/></svg>,
  Shuffle: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M16 3h5v5"/><path d="M4 20L21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/></svg>,
  Plus: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" {...p}><path d="M12 5v14M5 12h14"/></svg>,
  Download: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M12 4v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/></svg>,
  More: (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><circle cx="5.5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18.5" cy="12" r="1.6"/></svg>,
  Comment: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z"/></svg>,
  Stack: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/><path d="M3 18l9 5 9-5"/></svg>,
  Chat: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M21 15a3 3 0 01-3 3H8l-5 4V6a3 3 0 013-3h12a3 3 0 013 3v9z"/></svg>,
  Rev: (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><path d="M12.5 6.2L5.4 11.3a.9.9 0 000 1.4l7.1 5.1c.6.4 1.5 0 1.5-.7V6.9c0-.7-.9-1.1-1.5-.7z"/><path d="M5.5 6.2L-1.6 11.3a.9.9 0 000 1.4l7.1 5.1c.6.4 1.5 0 1.5-.7V6.9c0-.7-.9-1.1-1.5-.7z" transform="translate(6 0)"/></svg>,
  Ffd: (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><path d="M11.5 6.2l7.1 5.1a.9.9 0 010 1.4l-7.1 5.1c-.6.4-1.5 0-1.5-.7V6.9c0-.7.9-1.1 1.5-.7z"/><path d="M4.5 6.2l7.1 5.1a.9.9 0 010 1.4l-7.1 5.1c-.6.4-1.5 0-1.5-.7V6.9c0-.7.9-1.1 1.5-.7z" transform="translate(-6 0)"/></svg>,
  Repeat: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 014-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 01-4 4H3"/></svg>,
  Clock: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>,
  Share: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v14"/></svg>,
  Chevron: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M9 6l6 6-6 6"/></svg>,
  User: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...p}><circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 016-6h4a6 6 0 016 6v1"/></svg>,
  WifiFull: (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><path d="M2 8.8C5 6 8.4 4.5 12 4.5s7 1.5 10 4.3l-2 2C17.4 8.7 14.8 7.5 12 7.5S6.6 8.7 4 10.8l-2-2zm4 4C7.7 11.2 9.7 10.3 12 10.3s4.3.9 6 2.5l-2 2c-1.1-1-2.5-1.6-4-1.6s-2.9.6-4 1.6l-2-2zm4 4c.5-.5 1.2-.8 2-.8s1.5.3 2 .8L12 20l-2-3.2z"/></svg>,
  Cell: (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><rect x="1" y="14" width="3.2" height="7" rx="0.6"/><rect x="6.2" y="10" width="3.2" height="11" rx="0.6"/><rect x="11.4" y="6" width="3.2" height="15" rx="0.6"/><rect x="16.6" y="2" width="3.2" height="19" rx="0.6"/></svg>,
};

// ---------- Waveform ----------

// deterministic pseudorandom waveform bars
function useBars(count, seed = 1) {
  return useMemo(() => {
    const out = [];
    let s = seed * 9301 + 49297;
    for (let i = 0; i < count; i++) {
      s = (s * 9301 + 49297) % 233280;
      const r = s / 233280;
      // shape: dipping envelope with variance
      const env = 0.35 + 0.55 * Math.sin((i / count) * Math.PI);
      const jitter = 0.35 + r * 0.65;
      out.push(Math.max(0.08, env * jitter));
    }
    return out;
  }, [count, seed]);
}

const Waveform = ({ progress = 0.5, barCount = 140, accent = "#22d3a3", compact = false, seed = 1, onSeek }) => {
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
      className={cn("relative flex items-center gap-[2px] w-full cursor-pointer select-none", compact ? "h-8" : "h-12")}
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
      {/* playhead */}
      <div
        className="absolute top-0 bottom-0 w-[2px] rounded-full pointer-events-none"
        style={{ left: `calc(${progress * 100}% - 1px)`, background: accent, boxShadow: `0 0 8px ${accent}` }}
      />
    </div>
  );
};

// ---------- Track row ----------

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
        {active && playing ? (
          <div className="flex items-end gap-[2px] h-3">
            <span className="w-[2px] rounded-sm animate-[eq_0.9s_ease-in-out_infinite]" style={{ background: accent, height: "70%" }} />
            <span className="w-[2px] rounded-sm animate-[eq_0.9s_ease-in-out_infinite_0.2s]" style={{ background: accent, height: "100%" }} />
            <span className="w-[2px] rounded-sm animate-[eq_0.9s_ease-in-out_infinite_0.4s]" style={{ background: accent, height: "50%" }} />
          </div>
        ) : (
          idx
        )}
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

// ---------- Desktop Player ----------

const DesktopPlayer = ({ theme, tracks, album, artist, coverUrl, activeTrackIdx, onSelectTrack, playing, onTogglePlay, progress, onSeek }) => {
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
      {/* Radial accent glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: theme.glow, mixBlendMode: "screen", opacity: 0.55 }}
      />

      {/* Top bar */}
      <div className="relative flex items-center justify-between px-4 h-12 border-b border-white/[0.04]">
        <div className="flex items-center gap-1 text-white/55">
          <button className="h-8 w-8 rounded-md hover:bg-white/[0.05] flex items-center justify-center"><Icon.Sidebar width="16" height="16" /></button>
          <button className="h-8 w-8 rounded-md hover:bg-white/[0.05] flex items-center justify-center"><Icon.ChevLeft width="16" height="16" /></button>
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
          <button className="h-8 w-8 rounded-md hover:bg-white/[0.05] text-white/55 flex items-center justify-center"><Icon.Panel width="16" height="16" /></button>
        </div>
      </div>

      {/* Main content */}
      <div className="relative flex-1 overflow-hidden">
        <div className="h-full px-10 pt-8 pb-4 flex flex-col">
          {/* Album header */}
          <div className="flex items-start gap-6 mb-6">
            <div
              className="w-[150px] h-[150px] rounded-xl overflow-hidden flex-shrink-0 shadow-[0_20px_40px_-10px_rgba(0,0,0,0.5)]"
              style={{ backgroundImage: `url("${coverUrl}")`, backgroundSize: "cover", backgroundPosition: "center", backgroundColor: "#222" }}
            />
            <div className="flex-1 pt-2 min-w-0">
              <div className="text-[10.5px] tracking-[0.12em] uppercase text-white/40 mb-2 flex items-center gap-2">
                <span>{tracks.length} tracks</span>
                <span className="text-white/25">·</span>
                <span>32:11</span>
              </div>
              <h1 className="text-[38px] font-semibold leading-[1.05] tracking-[-0.02em] mb-1 truncate">{album}</h1>
              <div className="flex items-center gap-1 text-[13px] text-white/55 hover:text-white/80 cursor-pointer w-fit">
                {artist} <Icon.Chevron width="11" height="11" />
              </div>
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

          {/* Track list */}
          <div className="flex-1 overflow-hidden -mx-3">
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
        </div>
      </div>

      {/* Mini player */}
      <div className="relative border-t border-white/[0.04] bg-black/30 backdrop-blur-sm">
        <div className="flex items-center gap-4 px-4 h-[66px]">
          <div className="flex items-center gap-3 min-w-[220px]">
            <div
              className="w-11 h-11 rounded-md overflow-hidden flex-shrink-0"
              style={{ backgroundImage: `url("${coverUrl}")`, backgroundSize: "cover", backgroundPosition: "center", backgroundColor: "#333" }}
            />
            <div className="min-w-0">
              <div className="text-[9.5px] tracking-[0.14em] uppercase text-white/40 truncate">{album}</div>
              <div className="text-[12.5px] text-white/90 truncate">{activeTrack.title}</div>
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
            <span className="text-[11px] text-white/45 tabular-nums">3:08</span>
            <div className="flex-1 min-w-0">
              <Waveform progress={progress} barCount={160} accent={theme.accent} compact seed={activeTrackIdx + 13} onSeek={onSeek} />
            </div>
            <span className="text-[11px] text-white/45 tabular-nums">-4:43</span>
          </div>
        </div>
      </div>
    </div>
  );
};

// ---------- Mobile Player ----------

const MobilePlayer = ({ theme, coverUrl, trackTitle, artist, playing, onTogglePlay, progress, onSeek }) => {
  return (
    <div
      className="relative w-full h-full rounded-[44px] overflow-hidden text-white flex flex-col"
      style={{
        background: theme.bg,
        boxShadow: "0 30px 80px -20px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(255,255,255,0.05)",
      }}
    >
      <div className="absolute inset-0 pointer-events-none" style={{ background: theme.glow, mixBlendMode: "screen", opacity: 0.55 }} />

      {/* Status bar */}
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

      {/* Handle */}
      <div className="relative flex justify-center py-3">
        <div className="w-9 h-1 rounded-full bg-white/25" />
      </div>

      {/* Content */}
      <div className="relative flex-1 px-5 pb-6 flex flex-col">
        {/* Cover */}
        <div
          className="w-full aspect-square rounded-[18px] overflow-hidden mb-6 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.6)]"
          style={{ backgroundImage: `url("${coverUrl}")`, backgroundSize: "cover", backgroundPosition: "center", backgroundColor: "#222" }}
        />

        {/* Title row */}
        <div className="flex items-center justify-between mb-5">
          <div className="min-w-0">
            <div className="text-[19px] font-semibold leading-tight truncate">{trackTitle}</div>
            <div className="text-[14px] text-white/55 truncate">{artist}</div>
          </div>
          <button className="h-9 w-9 rounded-full bg-white/[0.08] border border-white/[0.06] flex items-center justify-center text-white/80 flex-shrink-0 ml-3">
            <Icon.Stack width="16" height="16" />
          </button>
        </div>

        {/* Waveform */}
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

        {/* Transport */}
        <div className="flex items-center justify-between mb-8 px-1">
          <button className="h-11 w-11 rounded-full text-white/70 flex items-center justify-center">
            <Icon.Clock width="22" height="22" />
          </button>
          <button className="text-white/90 hover:text-white">
            <Icon.Rev width="30" height="30" />
          </button>
          <button onClick={onTogglePlay} className="h-16 w-16 rounded-full bg-white text-black flex items-center justify-center shadow-[0_10px_30px_rgba(0,0,0,0.35)] hover:scale-105 transition-transform">
            {playing ? <Icon.Pause width="24" height="24" /> : <Icon.Play width="22" height="22" />}
          </button>
          <button className="text-white/90 hover:text-white">
            <Icon.Ffd width="30" height="30" />
          </button>
          <button className="h-11 w-11 rounded-full text-white/70 flex items-center justify-center">
            <Icon.Repeat width="20" height="20" />
          </button>
        </div>

        {/* Bottom row */}
        <div className="flex items-center justify-between mt-auto">
          <button className="h-10 w-10 rounded-full bg-white/[0.06] border border-white/[0.05] flex items-center justify-center text-white/60">
            <Icon.User width="18" height="18" />
          </button>
          <button className="h-10 px-4 rounded-full bg-white/[0.08] border border-white/[0.05] flex items-center gap-2 text-[13px] text-white/85">
            <Icon.Chat width="14" height="14" />
            Comment
          </button>
          <button className="h-10 w-10 rounded-full flex items-center justify-center text-white/70">
            <Icon.Share width="17" height="17" />
          </button>
        </div>

        {/* Home indicator */}
        <div className="flex justify-center mt-5">
          <div className="w-32 h-[5px] rounded-full bg-white/70" />
        </div>
      </div>
    </div>
  );
};

Object.assign(window, { DesktopPlayer, MobilePlayer, Waveform, Icon, Button, Pill, cn });
