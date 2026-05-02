// single-data.jsx — single (one-track) data for module:stream

const SINGLES = [
  {
    id: "some-nightmare",
    name: "Some Nightmare",
    artist: "Luka Windsor",
    album: "For Kicks",
    label: "FOR KICKS / LW",
    accent: "#22d3a3",
    pattern: "stripes",
    c1: "#0b3a2a", c2: "#0f5a3e", c3: "#22d3a3",
    bg: "linear-gradient(165deg, #0e1c17 0%, #0a0f0d 45%, #070908 100%)",
    glow: "radial-gradient(circle at 75% 25%, rgba(34,211,163,0.18), transparent 55%)",
    duration: "4:15",
    bpm: 96,
    key: "G minor",
    releaseDate: "Apr 12, 2026",
    versions: 5,
    comments: 14,
    credits: [
      { role: "Written by", name: "Luka Windsor" },
      { role: "Produced by", name: "Luka Windsor, Margot Field" },
      { role: "Mixed by", name: "Sam Reyer" },
      { role: "Mastered by", name: "Heba Kaslan" },
      { role: "Bass", name: "Dorian Tate" },
      { role: "Drums", name: "Pip Calloway" },
    ],
    description: "The lead single from For Kicks. Tracked live to tape in a single afternoon, then taken apart and put back together over six weeks.",
    hasVideo: true,
    videoLength: "3:58",
    videoDirector: "Mara Olsson",
  },
  {
    id: "ocean-drive",
    name: "Ocean Drive Boulevard",
    artist: "Estelle Krüger",
    album: "Not Only a Dream",
    label: "NOT ONLY A DREAM / EK",
    accent: "#5b9bff",
    pattern: "rings",
    c1: "#0e2246", c2: "#163066", c3: "#5b9bff",
    bg: "linear-gradient(165deg, #0f1626 0%, #0a0e18 45%, #06080f 100%)",
    glow: "radial-gradient(circle at 75% 25%, rgba(91,155,255,0.22), transparent 55%)",
    duration: "4:15",
    bpm: 112,
    key: "C major",
    releaseDate: "May 03, 2026",
    versions: 4,
    comments: 9,
    credits: [
      { role: "Written by", name: "Estelle Krüger" },
      { role: "Produced by", name: "J. Halvers" },
      { role: "Mixed by", name: "Sam Reyer" },
    ],
    description: "An audio-only single. The video is in cuts — back to you next week.",
    hasVideo: false,
    videoLength: null,
    videoDirector: null,
  },
];

ALBUMS.forEach(a => {
  // ensure SINGLES inherit cover generator
});

SINGLES.forEach(s => {
  if (!s.cover && typeof makeCover === "function") {
    s.cover = makeCover({ label: s.label, c1: s.c1, c2: s.c2, c3: s.c3, pattern: s.pattern });
  }
});

window.SINGLES = SINGLES;
