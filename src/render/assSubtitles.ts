import { CAPTION_STYLE_PRESETS } from '../constants/presets.ts';
import type { CaptionStyle, CaptionWord, TimelineClip } from '../types/editor.ts';

/**
 * Convert CSS hex (#RRGGBB) or rgba(r,g,b,a) into SubStation Alpha &HAABBGGRR& color.
 * In ASS, alpha 00 is opaque and FF is transparent.
 */
export function cssColorToAss(color: string, defaultAlpha = 0): string {
  const c = (color || '#FFFFFF').trim();
  const hexMatch = c.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3) {
      hex = hex
        .split('')
        .map((ch) => ch + ch)
        .join('');
    }
    const r = hex.slice(0, 2).toUpperCase();
    const g = hex.slice(2, 4).toUpperCase();
    const b = hex.slice(4, 6).toUpperCase();
    const a = Math.max(0, Math.min(255, Math.round(defaultAlpha)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
    return `&H${a}${b}${g}${r}`;
  }

  const rgbaMatch = c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9.]+))?\s*\)/i);
  if (rgbaMatch) {
    const r = Math.min(255, Number(rgbaMatch[1])).toString(16).padStart(2, '0').toUpperCase();
    const g = Math.min(255, Number(rgbaMatch[2])).toString(16).padStart(2, '0').toUpperCase();
    const b = Math.min(255, Number(rgbaMatch[3])).toString(16).padStart(2, '0').toUpperCase();
    const cssA = rgbaMatch[4] !== undefined ? Math.max(0, Math.min(1, Number(rgbaMatch[4]))) : 1;
    const assA = Math.round((1 - cssA) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
    return `&H${assA}${b}${g}${r}`;
  }

  return '&H00FFFFFF';
}

/** Convert CSS #RRGGBB into ASS inline override color &HBBGGRR& (no alpha byte). */
function cssColorToAssInlineBgr(color: string): string {
  const full = cssColorToAss(color); // &HAABBGGRR
  return `&H${full.slice(4)}&`;
}

export function formatAssTimestamp(sec: number): string {
  const clamped = Math.max(0, sec);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = Math.floor(clamped % 60);
  const cs = Math.min(99, Math.round((clamped - Math.floor(clamped)) * 100));
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function escapeAssText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')')
    .replace(/\r?\n/g, '\\N');
}

function applyTransform(word: string, transform: CaptionStyle['textTransform']): string {
  if (transform === 'uppercase') return word.toUpperCase();
  if (transform === 'lowercase') return word.toLowerCase();
  return word;
}

function resolveWords(clip: TimelineClip): CaptionWord[] {
  if (clip.captionWords && clip.captionWords.length > 0) {
    return clip.captionWords;
  }
  const tokens = (clip.captionText || clip.name || '').split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const step = clip.duration / tokens.length;
  return tokens.map((word, idx) => ({
    word,
    startOffset: idx * step,
    endOffset: (idx + 1) * step,
  }));
}

/**
 * Build a complete .ass subtitle document with word-by-word active highlighting
 * and pop/fade animations matching Vela's live canvas renderer.
 */
export function buildAssSubtitles(
  captionClips: TimelineClip[],
  width: number,
  height: number
): string {
  const sorted = captionClips
    .filter((c) => !c.muted || c.type === 'captions')
    .slice()
    .sort((a, b) => a.startTime - b.startTime);

  const scaleRef = Math.min(width, height) / 720;
  const portrait = height > width;

  const stylesMap = new Map<string, string>();
  const events: string[] = [];

  sorted.forEach((clip, clipIdx) => {
    const style: CaptionStyle = clip.captionStyle || CAPTION_STYLE_PRESETS['tiktok-storyteller'];
    const words = resolveWords(clip);
    if (words.length === 0) return;

    const styleName = `S${clipIdx}`;
    const fontSize = Math.max(
      22,
      Math.round(style.fontSize * scaleRef * (portrait ? 0.96 : 0.88))
    );
    const bold = style.fontWeight >= 700 ? -1 : 0;
    const primary = cssColorToAss(style.textColor, 0);
    const outlineCol = style.pillBackground
      ? cssColorToAss(style.pillColor)
      : cssColorToAss(style.strokeColor || '#09090B', 0);
    const backCol = style.pillBackground
      ? cssColorToAss(style.pillColor)
      : '&H66000000';
    const borderStyle = style.pillBackground ? 3 : 1;
    const outline = style.pillBackground
      ? Math.max(8, Math.round(12 * scaleRef))
      : Math.max(1.5, Number((style.strokeWidth * 0.65 * scaleRef).toFixed(1)));
    const shadow = style.pillBackground ? 0 : Math.max(1, Math.round(2.5 * scaleRef));
    const marginV = Math.max(
      28,
      Math.round(height * (1 - Math.max(15, Math.min(92, style.yPositionPct)) / 100))
    );
    const marginH = Math.round(width * 0.07);

    stylesMap.set(
      styleName,
      `Style: ${styleName},Inter,${fontSize},${primary},${primary},${outlineCol},${backCol},${bold},0,0,0,100,100,0,0,${borderStyle},${outline},${shadow},2,${marginH},${marginH},${marginV},1`
    );

    const baseBgr = cssColorToAssInlineBgr(style.textColor);
    const activeBgr = cssColorToAssInlineBgr(style.activeWordColor || '#FDE047');

    // Emit contiguous non-overlapping word slices across the phrase
    for (let i = 0; i < words.length; i++) {
      const wStart = clip.startTime + Math.max(0, words[i].startOffset);
      const nextOffset = i < words.length - 1 ? words[i + 1].startOffset : clip.duration;
      const wEnd = clip.startTime + Math.max(words[i].endOffset, nextOffset);
      if (wEnd - wStart < 0.03) continue;

      const renderedWords = words.map((wd, j) => {
        if (style.animation === 'typewriter' && j > i) return null;
        const clean = escapeAssText(applyTransform(wd.word, style.textTransform));
        if (j === i && activeBgr !== baseBgr) {
          return `{\\c${activeBgr}}${clean}{\\c${baseBgr}}`;
        }
        return clean;
      }).filter(Boolean);

      let animTag = '';
      if (i === 0) {
        if (style.animation === 'spring-pop') {
          animTag = '{\\fscx82\\fscy82\\t(0,115,\\fscx100\\fscy100)}';
        } else if (style.animation === 'smooth-fade') {
          animTag = '{\\fad(110,0)}';
        }
      }

      events.push(
        `Dialogue: 0,${formatAssTimestamp(wStart)},${formatAssTimestamp(wEnd)},${styleName},,0,0,0,,${animTag}${renderedWords.join(' ')}`
      );
    }
  });

  if (stylesMap.size === 0) {
    stylesMap.set(
      'Default',
      `Style: Default,Inter,36,&H00F7F5F5,&H00F7F5F5,&H000B0909,&H66000000,-1,0,0,0,100,100,0,0,1,3,2,2,48,48,96,1`
    );
  }

  return [
    '[Script Info]',
    'Title: Vela Schnitt-Bridge Subtitles',
    'ScriptType: v4.00+',
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    ...Array.from(stylesMap.values()),
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...events,
    '',
  ].join('\n');
}
