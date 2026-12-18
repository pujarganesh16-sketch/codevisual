export type PythonAcademySection = "dashboard" | "curriculum" | "quiz" | "challenges" | "advanced";

export type WorkspaceNavigationTarget = {
  page: string;
  section?: PythonAcademySection;
};

/** Existing route IDs are retained as compatibility aliases, not separate tools. */
const LEGACY_PYTHON_ROUTES: Record<string, PythonAcademySection> = {
  advanced: "advanced",
  learning: "quiz",
  challenges: "challenges",
};

export function resolveWorkspaceNavigation(page: string): WorkspaceNavigationTarget {
  // Removed standalone entries keep safe compatibility destinations.
  if (page === "playground") return { page: "algorithms" };
  if (page === "tutor") return { page: "home" };
  if (page === "review" || page === "debugging") return { page: "studio" };
  const section = LEGACY_PYTHON_ROUTES[page];
  return section ? { page: "academy", section } : { page };
}

/** Collapse old workspace history into one Academy entry without losing other tools. */
export function normalizeRecentWorkspacePages(value: unknown, limit = 5): string[] {
  if (!Array.isArray(value) || !Number.isFinite(limit) || limit <= 0) return [];

  const directoryPages = new Set([
    "academy", "interview", "algorithms", "mathematics", "structures", "os",
    "projects", "portfolio", "database", "web",
    "history", "courses", "students", "progress", "settings", "release",
  ]);
  const normalized: string[] = [];
  const seen = new Set<string>();
  for (const candidate of value) {
    if (typeof candidate !== "string" || !candidate.trim()) continue;
    const page = resolveWorkspaceNavigation(candidate).page;
    // Recently Opened only contains current directory workspaces. Studio remains
    // directly launchable from its existing controls, while Tutor stays global.
    if (!directoryPages.has(page) || seen.has(page)) continue;
    seen.add(page);
    normalized.push(page);
    if (normalized.length >= Math.floor(limit)) break;
  }
  return normalized;
}

export const PYTHON_ACADEMY_PROGRESS_KEYS = {
  curriculum: "codevisual-stage78-academy",
  quizzes: "codevisual-stage14-progress",
  challenges: "codevisual-stage17-progress",
  recentWorkspaces: "codevisual-stage46-recent",
} as const;

export type PythonAcademyPracticeSummary = {
  quizzesCompleted: number;
  quizCorrectAnswers: number;
  quizXp: number;
  challengesSolved: number;
  challengeXp: number;
};

function safeRecord(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {};
  } catch {
    return {};
  }
}

function nonNegativeInteger(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
}

/** Reads the two existing practice stores; it never migrates, rewrites, or resets them. */
export function readPythonAcademyPracticeSummary(
  storage: { getItem(key: string): string | null }
): PythonAcademyPracticeSummary {
  let quiz: Record<string, unknown> = {};
  let challenges: Record<string, unknown> = {};
  try {
    quiz = safeRecord(storage.getItem(PYTHON_ACADEMY_PROGRESS_KEYS.quizzes));
  } catch {
    // Keep the summary available when storage access is blocked.
  }
  try {
    challenges = safeRecord(storage.getItem(PYTHON_ACADEMY_PROGRESS_KEYS.challenges));
  } catch {
    // Keep the summary available when storage access is blocked.
  }

  return {
    quizzesCompleted: nonNegativeInteger(quiz.completed),
    quizCorrectAnswers: nonNegativeInteger(quiz.correct),
    quizXp: nonNegativeInteger(quiz.xp),
    challengesSolved: Array.isArray(challenges.solved)
      ? new Set(challenges.solved.filter((item): item is string => typeof item === "string")).size
      : 0,
    challengeXp: nonNegativeInteger(challenges.xp),
  };
}
