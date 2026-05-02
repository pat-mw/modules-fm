// single-kit-shadcn.jsx — shadcn-flavored single-track player views.
// Reuses atoms from stream-kit-shadcn.jsx (Artwork, Waveform, MiniPlayer, Icon, IconButton, useTransport, hexToRgb)
// and primitives from shadcn-primitives.jsx (Button, Tabs, etc).

const { useState: useStateS } = React;

function makeVideoPoster({ label = "MUSIC VIDEO", c1 = "#000", c2 = "#222", c3 = "#fff" } = {}) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
    <defs>
      <radialGradient id="vg" cx="50%" cy="55%" r="70%"><stop offset="0%" stop-color="${c3}" stop-opacity="0.45"/><stop offset="40%" stop-color="${c2}" stop-opacity="0.9"/><stop offset="100%" stop-color="${c1}" stop-opacity="1"/></radialGradient>
      <linearGradient id="vh" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${c1}" stop-opacity="0.7"/><stop offset="35%" stop-color="${c1}" stop-opacity="0"/><stop offset="65%" stop-color="${c1}" stop-opacity="0"/><stop offset="100%" stop-color="${c1}" stop-opacity="0.85"/></linearGradient>
      <pattern id="vs" patternUnits="userSpaceOnUse" width="4" height="4"><rect width="4" height="4" fill="transparent"/><rect width="4" height="1" fill="${c1}" fill-opacity="0.18"/></pattern>
      <filter id="vn"><feTurbulence type="fractalNoise" baseFrequency="2.4" numOctaves="2"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.18 0"/></filter>
    </defs>
    <rect width="1600" height="900" fill="url(#vg)"/><rect width="1600" height="900" filter="url(#vn)"/><rect width="1600" height="900" fill="url(#vs)"/><rect width="1600" height="900" fill="url(#vh)"/>
    <g font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="${c3}" fill-opacity="0.6"><text x="48" y="62" font-size="18" letter-spacing="4">● REC</text><text x="48" y="860" font-size="16" letter-spacing="3">${label}</text><text x="1456" y="62" font-size="16" letter-spacing="3" text-anchor="end">16:9</text><text x="1552" y="860" font-size="16" letter-spacing="3" text-anchor="end">TC 00:00:42:18</text></g>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const VideoFrame = ({ poster, accent, label, director, duration, playing, onTogglePlay, onExpand, fullBleed = false, showChrome = true, borderRadius = 18 }) => {
  const rgb = hexToRgb(accent);
  return (
    <div className="relative overflow-hidden group" style={{
      width: "100%", height: "100%",
      borderRadius: fullBleed ? 0 : borderRadius,
      background: poster ? undefined : "#000",
      backgroundImage: poster ? `url("${poster}")` : undefined,
      backgroundSize: "cover", backgroundPosition: "center",
      boxShadow: fullBleed ? undefined : "0 24px 60px -16px rgba(0,0,0,0.7), inset 0 0 0 1px hsl(var(--border))",
    }}>
      <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0.0) 30%, rgba(0,0,0,0.0) 60%, rgba(0,0,0,0.65) 100%)" }} />
      <div className="absolute inset-0 pointer-events-none mix-blend-screen opacity-50" style={{ background: `radial-gradient(circle at 28% 32%, rgba(${rgb},0.30), transparent 55%)` }} />
      {showChrome && (
        <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-5 pt-4 pointer-events-none">
          <div className="flex items-center gap-2 text-[10.5px] tracking-[0.18em] uppercase text-foreground/85 font-mono">
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: accent, boxShadow: `0 0 8px ${accent}` }} />
            Music video
            {director && <><span className="text-foreground/35">·</span><span className="text-foreground/55 normal-case tracking-normal font-sans">dir. {director}</span></>}
          </div>
          {onExpand && (
            <button onClick={onExpand} className="pointer-events-auto h-7 w-7 rounded-md bg-black/40 backdrop-blur-sm border border-border text-foreground/80 hover:text-foreground flex items-center justify-center" title="Expand">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/></svg>
            </button>
          )}
        </div>
      )}
      <button onClick={onTogglePlay} className="absolute inset-0 flex items-center justify-center">
        <div className="h-20 w-20 rounded-full bg-primary text-primary-foreground flex items-center justify-center transition-transform group-hover:scale-105"
             style={{ boxShadow: `0 20px 50px rgba(0,0,0,0.5), 0 0 0 8px rgba(${rgb},0.18)` }}>
          {playing ? <Icon.Pause width="28" height="28" /> : <Icon.Play width="26" height="26" />}
        </div>
      </button>
      {showChrome && (
        <div className="absolute bottom-0 left-0 right-0 px-5 pb-4 flex items-end justify-between pointer-events-none">
          <div className="text-[11px] tracking-[0.16em] uppercase text-foreground/55 font-mono">{label}</div>
          {duration && <div className="text-[11px] tabular-nums text-foreground/65 font-mono bg-black/40 px-2 py-0.5 rounded">{duration}</div>}
        </div>
      )}
    </div>
  );
};

const SingleHeader = ({ single, theme, hasVideo, showVideo, videoPlaying, onToggleVideo, onExpandVideo, audioPlaying, onToggleAudio, description }) => {
  const heroSize = showVideo ? "video" : "cover";
  return (
    <div className="flex flex-col gap-7">
      {heroSize === "video" ? (
        <div style={{ width: "100%", aspectRatio: "16 / 9", maxHeight: 460 }}>
          <VideoFrame poster={single.videoPoster} accent={theme.accent}
            label={`${single.name.toUpperCase()} — ${single.artist.toUpperCase()}`}
            director={single.videoDirector} duration={single.videoLength}
            playing={videoPlaying} onTogglePlay={onToggleVideo} onExpand={onExpandVideo} />
        </div>
      ) : (
        <div className="flex items-end gap-7">
          <Artwork src={single.cover} label={single.label} accent={theme.accent} size={220} radius={16} />
          <div className="flex-1 pb-2 min-w-0">
            <div className="text-[10.5px] tracking-[0.16em] uppercase text-muted-foreground/85 mb-2 flex items-center gap-2">
              <span>Single</span><span className="text-foreground/25">·</span><span>{single.releaseDate}</span>
              {hasVideo && <><span className="text-foreground/25">·</span>
                <span className="flex items-center gap-1.5" style={{ color: theme.accent }}>
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: theme.accent }} /> Music video
                </span></>}
            </div>
            <h1 className="font-semibold leading-[1.02] tracking-[-0.025em] mb-2 text-foreground" style={{ fontSize: "60px" }}>{single.name}</h1>
            <div className="flex items-center gap-1 text-[14px] text-muted-foreground hover:text-foreground/85 cursor-pointer w-fit mb-4">
              {single.artist} <Icon.ChevRight width="12" height="12" />
            </div>
            <div className="flex items-center gap-4 text-[12px] text-muted-foreground/85 tabular-nums">
              <span>{single.duration}</span><span className="text-foreground/20">·</span>
              <span>{single.bpm} BPM</span><span className="text-foreground/20">·</span>
              <span>{single.key}</span><span className="text-foreground/20">·</span>
              <span className="flex items-center gap-1"><Icon.Stack width="11" height="11" />v{single.versions}</span>
              <span className="text-foreground/20">·</span>
              <span className="flex items-center gap-1"><Icon.Chat width="11" height="11" />{single.comments}</span>
            </div>
          </div>
        </div>
      )}

      {showVideo && (
        <div className="flex items-end justify-between gap-6">
          <div className="min-w-0">
            <div className="text-[10.5px] tracking-[0.16em] uppercase text-muted-foreground/85 mb-2 flex items-center gap-2">
              <span>Single</span><span className="text-foreground/25">·</span><span>{single.releaseDate}</span>
            </div>
            <h1 className="font-semibold leading-[1.04] tracking-[-0.022em] mb-1.5 truncate text-foreground" style={{ fontSize: "44px" }}>{single.name}</h1>
            <div className="flex items-center gap-1 text-[13.5px] text-muted-foreground w-fit">
              {single.artist} <Icon.ChevRight width="11" height="11" />
            </div>
          </div>
          <div className="flex items-center gap-4 text-[12px] text-muted-foreground/85 tabular-nums flex-shrink-0 pb-1">
            <span>{single.duration}</span><span className="text-foreground/20">·</span>
            <span>{single.bpm} BPM</span><span className="text-foreground/20">·</span><span>{single.key}</span>
          </div>
        </div>
      )}

      {description && description.trim() && (
        <p className="text-[14px] leading-[1.6] text-foreground/65 max-w-[640px] -mt-1" style={{ textWrap: "pretty" }}>
          {description}
        </p>
      )}

      <div className="flex items-center gap-2 -mt-1">
        <Button onClick={onToggleAudio} className="!h-10 !px-6 !text-[13.5px]">
          {audioPlaying ? <Icon.Pause width="14" height="14" /> : <Icon.Play width="13" height="13" />}
          {audioPlaying ? "Pause" : "Play song"}
        </Button>
        {hasVideo && (
          <Button variant="secondary" onClick={onToggleVideo} className="!h-10 !px-4">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="5" width="15" height="14" rx="2"/><path d="M22 7l-5 4 5 4V7z"/>
            </svg>
            {showVideo ? "Hide video" : "Watch video"}
          </Button>
        )}
        <Separator orientation="vertical" className="h-6 mx-1" />
        <Button variant="secondary" size="icon"><Icon.Plus width="15" height="15" /></Button>
        <Button variant="secondary" size="icon"><Icon.Download width="14" height="14" /></Button>
        <Button variant="secondary" size="icon"><Icon.Share width="14" height="14" /></Button>
        <Button variant="secondary" size="icon"><Icon.More width="15" height="15" /></Button>
      </div>
    </div>
  );
};

const VersionRow = ({ idx, label, note, by, when, duration, active, accent, onClick }) => (
  <div onClick={onClick}
       className={cn("group grid items-center gap-3 px-3 h-12 rounded-lg cursor-pointer transition-colors",
                     active ? "bg-accent/8" : "hover:bg-accent/5")}
       style={{ gridTemplateColumns: "44px 1fr auto auto 28px" }}>
    <div className="flex items-center gap-1.5">
      <span className="text-[11px] font-mono tabular-nums" style={{ color: active ? accent : "hsl(var(--muted-foreground))" }}>v{idx}</span>
      {active && <span className="w-1.5 h-1.5 rounded-full" style={{ background: accent }} />}
    </div>
    <div className="min-w-0">
      <div className={cn("text-[13px] truncate", active ? "text-foreground" : "text-foreground/85")}>{label}</div>
      {note && <div className="text-[11.5px] text-muted-foreground/85 truncate">{note}</div>}
    </div>
    <div className="text-[11.5px] text-muted-foreground/85 flex items-center gap-2">
      <span>{by}</span><span className="text-foreground/20">·</span><span>{when}</span>
    </div>
    <div className="text-[12px] text-muted-foreground/85 tabular-nums text-right">{duration}</div>
    <button className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground transition-opacity h-7 w-7 flex items-center justify-center rounded-md hover:bg-accent/8">
      <Icon.More width="14" height="14" />
    </button>
  </div>
);

const CreditsList = ({ credits = [] }) => (
  <div className="grid grid-cols-2 gap-x-8 gap-y-2.5">
    {credits.map((c, i) => (
      <div key={i} className="flex items-baseline gap-3 border-b border-border pb-2">
        <div className="text-[10.5px] tracking-[0.12em] uppercase text-muted-foreground/85 w-[100px] flex-shrink-0">{c.role}</div>
        <div className="text-[13px] text-foreground/85 flex-1 min-w-0 truncate">{c.name}</div>
      </div>
    ))}
  </div>
);

const DesktopSingle = ({ single, theme, transport, showVideo: showVideoProp, description, mode }) => {
  const [tab, setTab] = useStateS("Listen");
  const hasVideo = !!single.hasVideo;
  const [showVideo, setShowVideo] = useStateS(showVideoProp ?? (hasVideo && mode === "video-inline"));
  const [videoPlaying, setVideoPlaying] = useStateS(false);
  const fullscreen = mode === "video-fullscreen";

  return (
    <div className="ms-window w-full h-full" style={{ background: theme.bg }}>
      <div className="ms-glow" style={{ background: theme.glow }} />

      <div className="relative flex items-center justify-between px-4 h-12 border-b border-border z-20">
        <div className="flex items-center gap-1 text-muted-foreground">
          <IconButton><Icon.Sidebar width="16" height="16" /></IconButton>
          <IconButton><Icon.ChevLeft width="16" height="16" /></IconButton>
          <div className="ml-2 text-[11.5px] text-muted-foreground/85 flex items-center gap-1.5">
            <span className="hover:text-foreground/80 cursor-pointer">{single.artist}</span>
            <Icon.ChevRight width="10" height="10" className="opacity-60" />
            <span className="hover:text-foreground/80 cursor-pointer">{single.album}</span>
            <Icon.ChevRight width="10" height="10" className="opacity-60" />
            <span className="text-foreground/85">{single.name}</span>
          </div>
        </div>
        <div className="absolute left-1/2 -translate-x-1/2">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsTrigger value="Listen">Listen</TabsTrigger>
            <TabsTrigger value="Manage">Manage</TabsTrigger>
          </Tabs>
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="secondary" size="sm" className="!rounded-full !h-7 !px-3 !text-[12px]">
            Share <Icon.Link width="12" height="12" />
          </Button>
          <IconButton><Icon.Panel width="16" height="16" /></IconButton>
        </div>
      </div>

      {fullscreen && hasVideo && (
        <div className="absolute inset-0 top-12 z-10">
          <VideoFrame poster={single.videoPoster} accent={theme.accent}
            label={`${single.name.toUpperCase()} — ${single.artist.toUpperCase()}`}
            director={single.videoDirector} duration={single.videoLength}
            playing={videoPlaying} onTogglePlay={() => setVideoPlaying(v => !v)} fullBleed={true} />
          <button className="absolute top-4 right-4 h-9 px-3 rounded-md bg-black/55 backdrop-blur-sm border border-border text-foreground/85 hover:text-foreground flex items-center gap-2 text-[12.5px]">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 3H3v6"/><path d="M15 21h6v-6"/><path d="M3 3l7 7"/><path d="M21 21l-7-7"/>
            </svg> Exit
          </button>
          <div className="absolute left-6 bottom-6 right-6 flex items-end justify-between gap-6">
            <div>
              <div className="text-[10.5px] tracking-[0.16em] uppercase text-foreground/55 mb-2 flex items-center gap-2 font-mono">
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: theme.accent, boxShadow: `0 0 8px ${theme.accent}` }} /> Now playing
              </div>
              <div className="text-foreground text-[40px] font-semibold leading-tight tracking-[-0.02em]">{single.name}</div>
              <div className="text-foreground/70 text-[14px]">{single.artist} · {single.album}</div>
            </div>
            <div className="flex-1 max-w-[420px]">
              <Waveform progress={transport.progress} barCount={120} accent={theme.accent} height={36} seed={7} onSeek={transport.setProgress} />
              <div className="flex items-center justify-between mt-1.5">
                <span className="text-[11px] text-foreground/55 tabular-nums">1:42</span>
                <span className="text-[11px] text-foreground/55 tabular-nums">-2:33</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {!fullscreen && (
        <div className="relative flex-1 overflow-auto scroll-area">
          <div className="px-10 pt-8 pb-8 flex flex-col">
            <SingleHeader single={single} theme={theme} hasVideo={hasVideo} showVideo={showVideo && hasVideo}
              videoPlaying={videoPlaying}
              onToggleVideo={() => { if (showVideo) { setShowVideo(false); setVideoPlaying(false); } else { setShowVideo(true); setVideoPlaying(true); } }}
              audioPlaying={transport.playing} onToggleAudio={transport.togglePlay}
              description={description} />

            <div className="mt-9 rounded-2xl border border-border bg-card/40 p-5">
              <div className="flex items-center justify-between mb-3 text-[11px] text-muted-foreground/85 font-mono tracking-[0.12em] uppercase">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: theme.accent }} />
                  Master · v{single.versions} (current)
                </div>
                <div className="flex items-center gap-3 text-[10.5px]">
                  <span>WAV</span><span className="text-foreground/25">·</span>
                  <span>24-bit / 48kHz</span><span className="text-foreground/25">·</span>
                  <span>{single.duration}</span>
                </div>
              </div>
              <Waveform progress={transport.progress} barCount={220} accent={theme.accent} height={72} seed={9} onSeek={transport.setProgress} />
              <div className="flex items-center justify-between mt-2 text-[11.5px] text-muted-foreground/85 tabular-nums">
                <span>0:00</span><span className="text-foreground/65">1:42 / {single.duration}</span><span>{single.duration}</span>
              </div>
            </div>

            <div className="mt-10 grid grid-cols-[1.4fr_1fr] gap-10">
              <div>
                <SectionHeader title="Versions" subtitle={`${single.versions} revisions`} accent={theme.accent}
                  action={<button className="text-[12px] text-muted-foreground hover:text-foreground/85 flex items-center gap-1">Compare <Icon.ChevRight width="11" height="11" /></button>} />
                <div className="-mx-3 flex flex-col">
                  <VersionRow idx={5} label="Master · final" note="Final master from Heba" by="Heba" when="2h ago" duration={single.duration} active accent={theme.accent} />
                  <VersionRow idx={4} label="Mix v4" note="Vocals up 1.5dB; brighter cymbals" by="Sam" when="Yesterday" duration={single.duration} accent={theme.accent} />
                  <VersionRow idx={3} label="Mix v3" note="Drum bus comp tweak" by="Sam" when="Mar 30" duration="4:18" accent={theme.accent} />
                  <VersionRow idx={2} label="Rough mix" note="First pass" by="Luka" when="Mar 22" duration="4:22" accent={theme.accent} />
                  <VersionRow idx={1} label="Demo · acoustic" note="Voice memo, kitchen table" by="Luka" when="Feb 14" duration="3:48" accent={theme.accent} />
                </div>
              </div>
              <div>
                <SectionHeader title="Credits" subtitle="People on this song" accent={theme.accent} />
                <CreditsList credits={single.credits} />
                <div className="mt-6 rounded-xl border border-border bg-card/40 p-4">
                  <div className="text-[10.5px] tracking-[0.14em] uppercase text-muted-foreground/85 mb-2">From the album</div>
                  <div className="flex items-center gap-3">
                    <Artwork src={single.cover} label={single.label} accent={theme.accent} size={48} radius={8} shadow={false} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] text-foreground/90 truncate">{single.album}</div>
                      <div className="text-[11.5px] text-muted-foreground/85 truncate">{single.artist} · 9 tracks</div>
                    </div>
                    <button className="text-[12px] text-muted-foreground hover:text-foreground flex items-center gap-1">Open <Icon.ChevRight width="11" height="11" /></button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <MiniPlayer cover={single.cover} label={single.label} album={single.album} trackTitle={single.name}
        accent={theme.accent} playing={transport.playing} onTogglePlay={transport.togglePlay}
        progress={transport.progress} onSeek={transport.setProgress} seed={9} />
    </div>
  );
};

const MobileSingle = ({ single, theme, transport, mode }) => {
  const hasVideo = !!single.hasVideo;
  const [videoPlaying, setVideoPlaying] = useStateS(mode === "video-fullscreen");

  const StatusBar = () => (
    <div className="relative flex items-center justify-between px-8 pt-3 pb-1 text-[14px] font-semibold text-foreground">
      <span className="tabular-nums">9:41</span>
      <div className="flex items-center gap-1.5">
        <Icon.Cell width="15" height="12" />
        <Icon.WifiFull width="15" height="11" />
        <div className="relative">
          <div className="w-[22px] h-[11px] rounded-[3px] border border-foreground/90" />
          <div className="absolute top-[2px] left-[2px] w-[17px] h-[7px] rounded-[1.5px] bg-foreground" />
          <div className="absolute top-[3px] -right-[2px] w-[1.5px] h-[5px] rounded-sm bg-foreground/90" />
        </div>
      </div>
    </div>
  );

  if (mode === "video-fullscreen" && hasVideo) {
    return (
      <div className="ms-window ms-window--mobile w-full h-full" style={{ background: "#000" }}>
        <div className="absolute inset-0">
          <VideoFrame poster={single.videoPoster} accent={theme.accent} label={single.name.toUpperCase()}
            director={single.videoDirector} duration={single.videoLength}
            playing={videoPlaying} onTogglePlay={() => setVideoPlaying(v => !v)} fullBleed={true} showChrome={false} />
        </div>
        <div className="absolute top-0 left-0 right-0 h-32 pointer-events-none" style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.7) 0%, transparent 100%)" }} />
        <div className="relative z-10">
          <StatusBar />
          <div className="flex items-center justify-between px-5 pt-3">
            <button className="h-9 w-9 rounded-full bg-black/40 backdrop-blur-sm border border-border flex items-center justify-center text-foreground/85">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/></svg>
            </button>
            <div className="text-[11px] tracking-[0.18em] uppercase text-foreground/85 font-mono flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: theme.accent, boxShadow: `0 0 8px ${theme.accent}` }} /> Music video
            </div>
            <button className="h-9 w-9 rounded-full bg-black/40 backdrop-blur-sm border border-border flex items-center justify-center text-foreground/85">
              <Icon.More width="16" height="16" />
            </button>
          </div>
        </div>
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <button onClick={() => setVideoPlaying(v => !v)} className="h-20 w-20 rounded-full bg-primary text-primary-foreground flex items-center justify-center pointer-events-auto"
                  style={{ boxShadow: `0 20px 50px rgba(0,0,0,0.5), 0 0 0 8px rgba(${hexToRgb(theme.accent)},0.18)` }}>
            {videoPlaying ? <Icon.Pause width="26" height="26" /> : <Icon.Play width="24" height="24" />}
          </button>
        </div>
        <div className="absolute bottom-0 left-0 right-0 pt-20 pb-6 px-5" style={{ background: "linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.85) 60%, rgba(0,0,0,0.95) 100%)" }}>
          <div className="mb-4">
            <div className="text-[10.5px] tracking-[0.18em] uppercase text-foreground/55 mb-1.5 font-mono">{single.album}</div>
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[22px] font-semibold leading-tight truncate">{single.name}</div>
                <div className="text-[13.5px] text-foreground/65 truncate">{single.artist}</div>
              </div>
              <button className="h-9 w-9 rounded-full bg-foreground/10 border border-border flex items-center justify-center text-foreground/85 flex-shrink-0">
                <Icon.Heart width="15" height="15" />
              </button>
            </div>
          </div>
          <Waveform progress={transport.progress} barCount={70} accent={theme.accent} height={28} seed={11} onSeek={transport.setProgress} />
          <div className="flex items-center justify-between mt-1 mb-4">
            <span className="text-[11px] text-foreground/55 tabular-nums">1:42</span>
            <span className="text-[11px] text-foreground/55 tabular-nums">-2:33</span>
          </div>
          <div className="flex items-center justify-between px-1">
            <button className="text-foreground/85 hover:text-foreground"><Icon.Rev width="26" height="26" /></button>
            <button onClick={transport.togglePlay} className="h-14 w-14 rounded-full bg-primary text-primary-foreground flex items-center justify-center" style={{ boxShadow: "0 10px 30px rgba(0,0,0,0.45)" }}>
              {transport.playing ? <Icon.Pause width="20" height="20" /> : <Icon.Play width="18" height="18" />}
            </button>
            <button className="text-foreground/85 hover:text-foreground"><Icon.Ffd width="26" height="26" /></button>
          </div>
          <div className="flex justify-center mt-5"><div className="w-32 h-[5px] rounded-full bg-foreground/70" /></div>
        </div>
      </div>
    );
  }

  const showVideoCard = mode === "video-inline" && hasVideo;
  return (
    <div className="ms-window ms-window--mobile w-full h-full" style={{ background: theme.bg }}>
      <div className="ms-glow" style={{ background: theme.glow }} />
      <StatusBar />
      <div className="relative flex justify-center py-2">
        <div className="w-9 h-1 rounded-full bg-foreground/25" />
      </div>
      <div className="relative flex-1 px-5 pb-5 flex flex-col overflow-hidden">
        <div className="mb-5">
          {showVideoCard ? (
            <div style={{ width: "100%", aspectRatio: "16 / 9" }}>
              <VideoFrame poster={single.videoPoster} accent={theme.accent} label={single.name.toUpperCase()}
                duration={single.videoLength} playing={videoPlaying}
                onTogglePlay={() => setVideoPlaying(v => !v)} borderRadius={14} />
            </div>
          ) : (
            <Artwork src={single.cover} label={single.label} accent={theme.accent} radius={18} />
          )}
        </div>
        <div className="flex items-start justify-between mb-1 gap-3">
          <div className="min-w-0">
            <div className="text-[10px] tracking-[0.16em] uppercase text-muted-foreground/85 mb-1 font-mono">Single · {single.album}</div>
            <div className="text-[20px] font-semibold leading-tight truncate">{single.name}</div>
            <div className="text-[13.5px] text-muted-foreground truncate">{single.artist}</div>
          </div>
          {hasVideo && !showVideoCard && (
            <button className="h-9 px-3 rounded-full bg-accent/8 border border-border flex items-center gap-1.5 text-[11.5px] text-foreground/85 flex-shrink-0">
              <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="5" width="15" height="14" rx="2"/><path d="M22 7l-5 4 5 4V7z"/></svg>
              Video
            </button>
          )}
          {showVideoCard && (
            <button className="h-9 w-9 rounded-full bg-accent/8 border border-border flex items-center justify-center text-foreground/85 flex-shrink-0">
              <Icon.Heart width="15" height="15" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-2.5 text-[11px] text-muted-foreground/85 tabular-nums mt-2 mb-4">
          <span>{single.duration}</span><span className="text-foreground/20">·</span>
          <span>{single.bpm} BPM</span><span className="text-foreground/20">·</span>
          <span>{single.key}</span><span className="text-foreground/20">·</span>
          <span className="flex items-center gap-1"><Icon.Stack width="10" height="10" />v{single.versions}</span>
        </div>
        <Waveform progress={transport.progress} barCount={80} accent={theme.accent} seed={42} onSeek={transport.setProgress} />
        <div className="flex items-center justify-between mt-1 mb-4">
          <span className="text-[11.5px] text-muted-foreground/85 tabular-nums">1:42</span>
          <div className="flex items-center gap-1 text-[11px] text-muted-foreground/85">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M3 12h3l2-6 4 12 2-6h3M18 12h3"/></svg> Lossless
          </div>
          <span className="text-[11.5px] text-muted-foreground/85 tabular-nums">-2:33</span>
        </div>
        <div className="flex items-center justify-between mb-5 px-1">
          <button className="h-10 w-10 rounded-full text-muted-foreground flex items-center justify-center"><Icon.Stack width="20" height="20" /></button>
          <button className="text-foreground/90 hover:text-foreground"><Icon.Rev width="28" height="28" /></button>
          <button onClick={transport.togglePlay} className="h-14 w-14 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-[0_10px_30px_rgba(0,0,0,0.35)] hover:scale-105 transition-transform">
            {transport.playing ? <Icon.Pause width="22" height="22" /> : <Icon.Play width="20" height="20" />}
          </button>
          <button className="text-foreground/90 hover:text-foreground"><Icon.Ffd width="28" height="28" /></button>
          <button className="h-10 w-10 rounded-full text-muted-foreground flex items-center justify-center"><Icon.Repeat width="18" height="18" /></button>
        </div>
        <div className="flex items-center justify-between mt-auto">
          <button className="h-10 w-10 rounded-full bg-accent/8 border border-border flex items-center justify-center text-muted-foreground"><Icon.User width="18" height="18" /></button>
          <button className="h-10 px-4 rounded-full bg-accent/8 border border-border flex items-center gap-2 text-[13px] text-foreground/85">
            <Icon.Chat width="14" height="14" /> Comment
          </button>
          <button className="h-10 w-10 rounded-full flex items-center justify-center text-muted-foreground"><Icon.Share width="17" height="17" /></button>
        </div>
        <div className="flex justify-center mt-4"><div className="w-32 h-[5px] rounded-full bg-foreground/70" /></div>
      </div>
    </div>
  );
};

Object.assign(window, {
  makeVideoPoster, VideoFrame, SingleHeader, VersionRow, CreditsList,
  DesktopSingle, MobileSingle,
});
