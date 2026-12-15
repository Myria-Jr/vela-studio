import type { VelaClassifiedSegment } from './velaOnnxEngine.ts';

export interface VelaMemoryItem {
  id: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  source: 'ai' | 'manual';
  enabled: boolean;
}

export interface VelaPersonalizationSettings {
  aboutMe: string;
  customInstructions: string;
  responseStyle: 'concise' | 'casual' | 'pro-cutter';
  defaultCutProfile: 'tiktok-viral' | 'gaming-leaker' | 'fast-shorts' | 'clean-vlog';
}

export interface VelaSearchResult {
  title: string;
  snippet: string;
  url: string;
  domain: string;
  source: 'wikipedia' | 'duckduckgo';
}

/**
 * Builds the compact system prompt passed exclusively to the user's own model
 * (`myriaaa/vela-ai-chat-v1`), injecting active memories & personalization.
 */
export function buildVelaSystemPrompt(opts: {
  memories: VelaMemoryItem[];
  personalization: VelaPersonalizationSettings;
  memoryEnabled: boolean;
  webSearchEnabled: boolean;
  lang: 'de' | 'en';
}): string {
  const activeMem = opts.memoryEnabled
    ? opts.memories.filter((m) => m.enabled && m.content.trim().length > 0)
    : [];

  const styleHint =
    opts.personalization.responseStyle === 'concise'
      ? opts.lang === 'de'
        ? 'Antworte knapp, präzise und direkt.'
        : 'Respond concisely and directly.'
      : opts.personalization.responseStyle === 'casual'
      ? opts.lang === 'de'
        ? 'Antworte locker, freundlich und natürlich.'
        : 'Respond in a friendly, natural tone.'
      : opts.lang === 'de'
      ? 'Antworte wie ein erfahrener Profi-Video-Cutter & Regisseur.'
      : 'Respond like an experienced pro film editor & director.';

  const lines: string[] = [
    opts.lang === 'de'
      ? 'Du bist Vela (myriaaa/vela-ai-chat-v1), das lokale kreative Studio- & Regie-Modell von Vela Studio. Antworte klar, hilfreich und ehrlich auf Deutsch (oder in der Sprache des Nutzers).'
      : 'You are Vela (myriaaa/vela-ai-chat-v1), the local creative studio & directing model for Vela Studio. Reply clearly and honestly.',
    styleHint,
    `Standard-Schnittprofil: ${opts.personalization.defaultCutProfile}.`,
  ];

  if (opts.personalization.aboutMe.trim()) {
    lines.push(`Über den Nutzer: ${opts.personalization.aboutMe.trim()}`);
  }
  if (opts.personalization.customInstructions.trim()) {
    lines.push(`Benutzerdefinierte Anweisungen: ${opts.personalization.customInstructions.trim()}`);
  }
  if (activeMem.length > 0) {
    lines.push(
      'Aktives Gedächtnis über den Nutzer:\n' +
        activeMem.map((m, idx) => `${idx + 1}. ${m.content.trim()}`).join('\n')
    );
  }

  if (opts.memoryEnabled) {
    lines.push(
      'Gedächtnis-Werkzeug: Wenn der Nutzer eine wichtige Vorliebe, ein Ziel oder einen dauerhaften Fakt über sich teilt, füge am Ende einmalig `[SAVE_MEMORY: kurzer prägnanter Fakt]` ein.'
    );
  }
  if (opts.webSearchEnabled) {
    lines.push(
      'Web-Suche-Werkzeug: Wenn aktuelle Fakten aus dem Web benötigt werden, antworte NUR mit `[SEARCH: suchbegriff]`.'
    );
  }

  return lines.join('\n\n');
}

/**
 * Extracts all `[SAVE_MEMORY: ...]` tags emitted by `myriaaa/vela-ai-chat-v1`
 * and removes the raw tag cleanly from the user-facing response text.
 */
export function extractMemoryCommands(rawText: string): {
  cleanedText: string;
  savedFacts: string[];
} {
  const savedFacts: string[] = [];
  const regex = /\[SAVE_MEMORY:\s*([^\]]+)\]/gi;

  const cleanedText = rawText
    .replace(regex, (_, fact: string) => {
      const clean = fact.trim();
      if (clean && !savedFacts.some((f) => f.toLowerCase() === clean.toLowerCase())) {
        savedFacts.push(clean);
      }
      return '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleanedText, savedFacts };
}

/**
 * Extracts `[SEARCH: ...]` tool call from `myriaaa/vela-ai-chat-v1`.
 */
export function extractSearchCommand(rawText: string): {
  query: string | null;
  cleanedText: string;
} {
  const m = rawText.match(/\[SEARCH:\s*([^\]]+)\]/i);
  if (!m) {
    return { query: null, cleanedText: rawText.trim() };
  }
  const query = m[1].trim() || null;
  const cleanedText = rawText.replace(m[0], '').replace(/\n{3,}/g, '\n\n').trim();
  return { query, cleanedText };
}

/**
 * Builds the follow-up prompt feeding real `/api/search` web snippets back into `myriaaa/vela-ai-chat-v1`.
 */
export function buildSearchFollowupPrompt(
  originalUserMessage: string,
  query: string,
  results: VelaSearchResult[]
): string {
  if (results.length === 0) {
    return `Web-Suche nach "${query}" lieferte leider keine Treffer. Beantworte die ursprüngliche Frage von "${originalUserMessage}" bitte ehrlich ohne Fakten zu erfinden.`;
  }

  const formatted = results
    .map(
      (r, idx) =>
        `[${idx + 1}] ${r.title} (${r.domain})\n${r.snippet}\nURL: ${r.url}`
    )
    .join('\n\n');

  return `Aktuelle Web-Suchergebnisse zu "${query}":\n\n${formatted}\n\nFormuliere nun auf Deutsch eine präzise Antwort auf: "${originalUserMessage}". Erwähne die passenden Quellen kurz mit Titel/Domain und gib KEIN weiteres [SEARCH: ...] aus.`;
}

/**
 * Computes a deterministic, transparent Viral-Score (0–100) from real measured edit rhythm,
 * pause reduction, dynamic visual labels (ZOOM/SPEED_2X/BROLL/OVERLAY), and pacing.
 */
export function computeViralScore(
  segments: VelaClassifiedSegment[],
  sourceDurationSec: number
): { score: number; breakdown: string } {
  if (segments.length === 0 || sourceDurationSec <= 0) {
    return { score: 0, breakdown: 'Keine Segmente analysiert' };
  }

  const kept = segments.filter((s) => s.label !== 'CUT');
  if (kept.length === 0) {
    return { score: 15, breakdown: 'Alle Segmente als CUT markiert' };
  }

  const keptDur = kept.reduce(
    (acc, s) => acc + s.durationSec / (s.label === 'SPEED_2X' ? 2 : 1),
    0
  );
  const removedRatio = Math.max(0, 1 - keptDur / Math.max(0.5, sourceDurationSec));
  const avgClipDur = keptDur / kept.length;
  const avgWps = kept.reduce((acc, s) => acc + s.wps, 0) / kept.length;
  const dynamicCount = kept.filter(
    (s) => s.label === 'ZOOM' || s.label === 'SPEED_2X' || s.label === 'BROLL' || s.label === 'OVERLAY'
  ).length;
  const varietyRatio = dynamicCount / kept.length;

  let score = 48;
  // Tighter pacing (< 2.6s avg clip) lifts score
  if (avgClipDur <= 2.2) score += 16;
  else if (avgClipDur <= 3.5) score += 10;
  else score += 4;

  // Speech energy (WPS)
  if (avgWps >= 2.6) score += 12;
  else if (avgWps >= 1.8) score += 7;
  else score += 2;

  // Visual variety (ZOOM/SPEED_2X/BROLL/OVERLAY)
  score += Math.round(Math.min(1, varietyRatio * 1.4) * 16);

  // Dead-air cleanup bonus
  score += Math.round(Math.min(0.4, removedRatio) * 20);

  const clamped = Math.max(10, Math.min(99, Math.round(score)));
  const breakdown = `${avgClipDur.toFixed(1)}s Schnitt-Tempo · ${avgWps.toFixed(1)} WPS · ${Math.round(
    varietyRatio * 100
  )}% visuelle Akzente`;
  return { score: clamped, breakdown };
}
