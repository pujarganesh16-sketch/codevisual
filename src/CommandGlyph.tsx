export type GlyphName =
  | "home" | "studio" | "academy" | "advanced" | "learning"
  | "challenges" | "interview" | "tutor" | "algorithms"
  | "structures" | "playground" | "projects" | "portfolio"
  | "database" | "web" | "debugging" | "review" | "history"
  | "courses" | "students" | "progress" | "settings" | "release";

const paths: Record<GlyphName, string[]> = {
  home: ["M3 10.5 12 3l9 7.5", "M5 9v11h14V9", "M9 20v-7h6v7"],
  studio: ["M4 5h16v14H4z", "m8 10-2 2 2 2", "m16 10 2 2-2 2", "m13 9-2 6"],
  academy: ["M3 8l9-5 9 5-9 5-9-5Z", "M6 10v6c3 3 9 3 12 0v-6", "M21 8v7"],
  advanced: ["M12 3 14.5 9.5 21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"],
  learning: ["M4 5h16v14H4z", "M8 9h8", "M8 13h8", "M8 16h5"],
  challenges: ["M8 21h8", "M12 17v4", "M7 4h10v5a5 5 0 0 1-10 0V4Z", "M7 6H4v2a4 4 0 0 0 4 4", "M17 6h3v2a4 4 0 0 1-4 4"],
  interview: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z", "M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3", "M12 17h.01"],
  tutor: ["M4 5h16v12H9l-5 4V5Z", "M9 10a3 3 0 1 1 5 2c-1 1-2 1-2 3", "M12 18h.01"],
  algorithms: ["M5 5h5v5H5z", "M14 14h5v5h-5z", "M10 7h4a3 3 0 0 1 3 3v4", "m14 11 3 3 3-3"],
  structures: ["M12 3 20 8v8l-8 5-8-5V8l8-5Z", "M12 3v18", "m4 8 8 5 8-5"],
  playground: ["M4 5h16v14H4z", "m9 9-3 3 3 3", "m15 9 3 3-3 3", "m13 8-2 8"],
  projects: ["M4 7h16v13H4z", "M9 7V4h6v3", "m8 13 2 2 5-5"],
  portfolio: ["M4 4h16v16H4z", "M8 15l3-3 2 2 4-5", "M8 8h.01"],
  database: ["M4 5c0-3 16-3 16 0v14c0 3-16 3-16 0V5Z", "M4 5c0 3 16 3 16 0", "M4 12c0 3 16 3 16 0"],
  web: ["M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0Z", "M3 12h18", "M12 3a14 14 0 0 1 0 18", "M12 3a14 14 0 0 0 0 18"],
  debugging: ["M12 3a5 5 0 0 0-5 5v8a5 5 0 0 0 10 0V8a5 5 0 0 0-5-5Z", "M4 9H2m20 0h-2M4 15H2m20 0h-2", "M9 12h6"],
  review: ["M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z", "m15 15 6 6", "M8 10h4"],
  history: ["M3 12a9 9 0 1 0 2.6-6.4", "M3 4v5h5", "M12 7v5l3 2"],
  courses: ["M3 5h18v14H3z", "M8 5v14", "M11 9h7", "M11 13h7"],
  students: ["M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", "M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z", "M20 20v-2a4 4 0 0 0-3-3.9", "M16 2.1a4 4 0 0 1 0 7.8"],
  progress: ["M4 19V5", "M4 19h17", "m7 15 4-4 3 2 6-7", "m16 6 4 0 0 4"],
  settings: ["M12 3v3", "M12 18v3", "M3 12h3", "M18 12h3", "M5.6 5.6l2.1 2.1", "M16.3 16.3l2.1 2.1", "M18.4 5.6l-2.1 2.1", "M7.7 16.3l-2.1 2.1", "M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8Z"],
  release: ["M5 19c4-1 8-5 10-10l2-6 4 4-2 6c-5 2-9 6-10 10l-4-4Z", "m13 11 3 3", "M5 19H2v3l3-3Z"]
};

export default function CommandGlyph({ name }: { name: GlyphName }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" focusable="false">
      {paths[name].map((d, i) => <path key={i} d={d} />)}
    </svg>
  );
}
