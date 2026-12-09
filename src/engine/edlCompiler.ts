import {
  CAPTION_STYLE_PRESETS,
  DEFAULT_COLOR_GRADE,
} from '../constants/presets';
import {
  AspectRatio,
  CaptionStyle,
  HeadlineBadge,
  MediaAsset,
  TimelineClip,
  TimelineMarker,
  TimelineTrack,
} from '../types/editor';
import { CompiledEDL } from '../types/edl';

function cloneTracks(tracks: TimelineTrack[]): TimelineTrack[] {
  return tracks.map((t) => ({
    ...t,
    clips: t.clips.map((c) => ({
      ...c,
      transform: { ...c.transform },
      keyframes: c.keyframes.map((k) => ({ ...k })),
      speedCurve: {
        ...c.speedCurve,
        points: c.speedCurve.points.map((p) => ({ ...p })),
      },
      colorGrade: { ...c.colorGrade },
      captionWords: c.captionWords ? c.captionWords.map((w) => ({ ...w })) : undefined,
      captionStyle: c.captionStyle ? { ...c.captionStyle } : undefined,
    })),
  }));
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

// Organic editorial cadence weights so cuts feel human rather than metronomic
const CADENCE_VARIATIONS = [0.9, 1.06, 1.14, 0.94];

export function applyCompiledEDLToTracks(
  prevTracks: TimelineTrack[],
  assets: MediaAsset[],
  edl: CompiledEDL,
  currentAspectRatio: AspectRatio
): {
  tracks: TimelineTrack[];
  aspectRatio: AspectRatio;
  headlineBadge?: HeadlineBadge;
  markers?: TimelineMarker[];
} {
  const tracks = cloneTracks(prevTracks);
  let nextAspectRatio = currentAspectRatio;
  let nextHeadlineBadge: HeadlineBadge | undefined;
  let nextMarkers: TimelineMarker[] | undefined;

  const getTrack = (type: TimelineTrack['type']) =>
    tracks.find((t) => t.type === type)!;

  const originTag: TimelineClip['aiOrigin'] = edl.title.startsWith('Reference Match')
    ? 'style-dna'
    : 'ai-director';

  for (const op of edl.operations) {
    if (op.op === 'slice_and_remove_ranges') {
      const mainTrack = getTrack('video-main');
      const sortedGaps = op.removeRanges
        .slice()
        .sort((a, b) => a.start - b.start);

      const newClips: TimelineClip[] = [];
      let timelineCursor = 0;

      for (const clip of mainTrack.clips.slice().sort((a, b) => a.startTime - b.startTime)) {
        let segStart = clip.sourceIn;
        const segEnd = clip.sourceOut;

        for (const gap of sortedGaps) {
          if (gap.end <= segStart || gap.start >= segEnd) continue;
          if (gap.start > segStart + 0.15) {
            const keepDur = gap.start - segStart;
            newClips.push({
              ...clip,
              id: uid('clip'),
              startTime: Number(timelineCursor.toFixed(3)),
              duration: Number(keepDur.toFixed(3)),
              sourceIn: Number(segStart.toFixed(3)),
              sourceOut: Number(gap.start.toFixed(3)),
              aiOrigin: originTag,
            });
            timelineCursor += keepDur;
          }
          segStart = Math.max(segStart, gap.end);
        }

        if (segEnd - segStart > 0.15) {
          const keepDur = segEnd - segStart;
          newClips.push({
            ...clip,
            id: uid('clip'),
            startTime: Number(timelineCursor.toFixed(3)),
            duration: Number(keepDur.toFixed(3)),
            sourceIn: Number(segStart.toFixed(3)),
            sourceOut: Number(segEnd.toFixed(3)),
            aiOrigin: originTag,
          });
          timelineCursor += keepDur;
        }
      }

      if (newClips.length > 0) {
        mainTrack.clips = newClips;
      }
    } else if (op.op === 'subdivide_clips_by_rhythm') {
      const mainTrack = getTrack('video-main');
      const targetDur = Math.max(0.85, op.targetClipDurationSec);
      const subdivided: TimelineClip[] = [];
      let cursor = 0;

      for (const clip of mainTrack.clips.slice().sort((a, b) => a.startTime - b.startTime)) {
        if (clip.duration <= targetDur * 1.35) {
          subdivided.push({
            ...clip,
            startTime: Number(cursor.toFixed(3)),
            aiOrigin: originTag,
          });
          cursor += clip.duration;
          continue;
        }
        const count = Math.max(2, Math.round(clip.duration / targetDur));
        const weights = Array.from(
          { length: count },
          (_, i) => CADENCE_VARIATIONS[(subdivided.length + i) % CADENCE_VARIATIONS.length]
        );
        const weightSum = weights.reduce((a, b) => a + b, 0);
        const sourceSpan = clip.sourceOut - clip.sourceIn;
        let srcCursor = clip.sourceIn;

        for (let i = 0; i < count; i++) {
          const frac = weights[i] / weightSum;
          const sliceTlDur = clip.duration * frac;
          const sliceSrcDur = sourceSpan * frac;
          subdivided.push({
            ...clip,
            id: i === 0 ? clip.id : uid('clip'),
            name: `${clip.name.split(' #')[0]} #${subdivided.length + 1}`,
            startTime: Number(cursor.toFixed(3)),
            duration: Number(sliceTlDur.toFixed(3)),
            sourceIn: Number(srcCursor.toFixed(3)),
            sourceOut: Number((srcCursor + sliceSrcDur).toFixed(3)),
            aiOrigin: originTag,
          });
          cursor += sliceTlDur;
          srcCursor += sliceSrcDur;
        }
      }
      mainTrack.clips = subdivided;
    } else if (op.op === 'tighten_cuts') {
      const mainTrack = getTrack('video-main');
      const factor = Math.max(0.5, Math.min(0.95, op.factor));
      let cursor = 0;
      mainTrack.clips = mainTrack.clips
        .slice()
        .sort((a, b) => a.startTime - b.startTime)
        .map((clip) => {
          const nextDur = Math.max(0.6, Number((clip.duration * factor).toFixed(3)));
          const center = (clip.sourceIn + clip.sourceOut) / 2;
          const halfSpan = nextDur / 2;
          const nextClip: TimelineClip = {
            ...clip,
            startTime: Number(cursor.toFixed(3)),
            duration: nextDur,
            sourceIn: Number(Math.max(0, center - halfSpan).toFixed(3)),
            sourceOut: Number((Math.max(0, center - halfSpan) + nextDur).toFixed(3)),
            aiOrigin: originTag,
          };
          cursor += nextDur;
          return nextClip;
        });
    } else if (op.op === 'set_clip_keyframes') {
      const mainTrack = getTrack('video-main');
      mainTrack.clips.forEach((clip, idx) => {
        if (op.targetClipIndex !== undefined && idx !== op.targetClipIndex) return;
        if (op.clearKeyframes) {
          clip.keyframes = [];
          clip.transform.scale = 1.0;
          return;
        }
        if (op.alternatingOnly && idx % 2 === 0) {
          // Subtle reverse drift on non-push shots for natural film continuity
          clip.keyframes = [
            { id: uid('kf'), timeOffset: 0, property: 'scale', value: 1.03, easing: 'ease-in-out' },
            {
              id: uid('kf'),
              timeOffset: Number(clip.duration.toFixed(2)),
              property: 'scale',
              value: 1.0,
              easing: 'ease-in-out',
            },
          ];
          clip.aiOrigin = originTag;
          return;
        }
        if (op.keyframes) {
          clip.keyframes = op.keyframes.map((k) => ({
            ...k,
            id: uid('kf'),
            timeOffset:
              k.timeOffset >= clip.duration
                ? Number(clip.duration.toFixed(2))
                : Number(k.timeOffset.toFixed(2)),
          }));
        }
        clip.aiOrigin = originTag;
      });
    } else if (op.op === 'set_color_grade') {
      const mainTrack = getTrack('video-main');
      const overlayTrack = getTrack('video-overlay');
      for (const c of [...mainTrack.clips, ...overlayTrack.clips]) {
        c.colorGrade = { ...DEFAULT_COLOR_GRADE, ...c.colorGrade, ...op.grade };
        c.aiOrigin = originTag;
      }
    } else if (op.op === 'set_transitions') {
      const mainTrack = getTrack('video-main');
      mainTrack.clips.forEach((clip, idx) => {
        if (idx > 0) {
          clip.transitionIn = op.transition;
          clip.transitionDuration = Math.min(clip.duration * 0.4, op.duration);
        }
      });
    } else if (op.op === 'set_speed_curve') {
      const mainTrack = getTrack('video-main');
      mainTrack.clips.forEach((clip, idx) => {
        if (op.targetClipIndex !== undefined && idx !== op.targetClipIndex) return;
        clip.speedCurve = {
          presetId: op.speedCurve.presetId,
          points: op.speedCurve.points.map((p) => ({ ...p })),
        };
      });
    } else if (op.op === 'generate_captions') {
      const mainTrack = getTrack('video-main');
      const captionTrack = getTrack('captions');
      const style: CaptionStyle = {
        ...CAPTION_STYLE_PRESETS['hormozi-pop'],
        ...op.style,
      };
      const newCaptions: TimelineClip[] = [];

      for (const clip of mainTrack.clips) {
        const asset = assets.find((a) => a.id === clip.assetId);
        const segs = asset?.transcriptSegments;
        if (segs && segs.length > 0) {
          const overlapping = segs.filter(
            (s) => s.end > clip.sourceIn + 0.05 && s.start < clip.sourceOut - 0.05
          );
          if (overlapping.length > 0) {
            for (const seg of overlapping) {
              const sStart = Math.max(clip.sourceIn, seg.start);
              const sEnd = Math.min(clip.sourceOut, seg.end);
              const tlStart = clip.startTime + (sStart - clip.sourceIn);
              const tlDur = Math.max(0.3, sEnd - sStart);

              const words = seg.words
                .map((w) => {
                  const absStart = seg.start + w.startOffset;
                  const absEnd = seg.start + w.endOffset;
                  const mid = (absStart + absEnd) / 2;
                  if (mid < sStart - 0.04 || mid > sEnd + 0.04) return null;
                  return {
                    word: w.word,
                    startOffset: Number(Math.max(0, absStart - sStart).toFixed(3)),
                    endOffset: Number(Math.min(tlDur, Math.max(0.08, absEnd - sStart)).toFixed(3)),
                  };
                })
                .filter((w): w is NonNullable<typeof w> => w !== null && w.endOffset > w.startOffset);

              if (words.length === 0) continue;
              const slicedPhrase = words.map((w) => w.word).join(' ');

              newCaptions.push({
                id: uid('cap'),
                trackId: captionTrack.id,
                type: 'captions',
                name: slicedPhrase,
                startTime: Number(tlStart.toFixed(3)),
                duration: Number(tlDur.toFixed(3)),
                sourceIn: 0,
                sourceOut: tlDur,
                transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1, borderRadius: 0 },
                keyframes: [],
                speedCurve: { presetId: 'normal', points: [{ t: 0, v: 1 }, { t: 1, v: 1 }] },
                colorGrade: { ...DEFAULT_COLOR_GRADE },
                transitionIn: 'none',
                transitionDuration: 0,
                volume: 0,
                muted: true,
                fadeIn: 0,
                fadeOut: 0,
                captionText: slicedPhrase,
                captionWords: words,
                captionStyle: { ...style },
                aiOrigin: originTag,
              });
            }
            continue;
          }
        }

        const fallbackPhrases = [
          'Crafted with precision',
          'Snappy pacing and rhythm',
          'Every frame hits cleanly',
          'Cut inside Vela Studio',
        ];
        const phrase = fallbackPhrases[newCaptions.length % fallbackPhrases.length];
        const wordsArr = phrase.split(' ');
        const step = clip.duration / wordsArr.length;
        newCaptions.push({
          id: uid('cap'),
          trackId: captionTrack.id,
          type: 'captions',
          name: phrase,
          startTime: clip.startTime,
          duration: clip.duration,
          sourceIn: 0,
          sourceOut: clip.duration,
          transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1, borderRadius: 0 },
          keyframes: [],
          speedCurve: { presetId: 'normal', points: [{ t: 0, v: 1 }, { t: 1, v: 1 }] },
          colorGrade: { ...DEFAULT_COLOR_GRADE },
          transitionIn: 'none',
          transitionDuration: 0,
          volume: 0,
          muted: true,
          fadeIn: 0,
          fadeOut: 0,
          captionText: phrase,
          captionWords: wordsArr.map((w, i) => ({
            word: w,
            startOffset: Number((i * step).toFixed(2)),
            endOffset: Number(((i + 1) * step).toFixed(2)),
          })),
          captionStyle: { ...style },
          aiOrigin: originTag,
        });
      }

      captionTrack.clips = newCaptions;
    } else if (op.op === 'update_caption_style') {
      const captionTrack = getTrack('captions');
      for (const cap of captionTrack.clips) {
        cap.captionStyle = {
          ...(cap.captionStyle || CAPTION_STYLE_PRESETS['minimal-apple']),
          ...op.style,
        };
      }
    } else if (op.op === 'inject_sfx_on_cuts') {
      const mainTrack = getTrack('video-main');
      const audioTrack = getTrack('audio-sfx');
      const sfxAsset =
        assets.find((a) => a.sfxKind === op.sfxKind) ||
        assets.find((a) => a.kind === 'audio' && a.sfxKind !== 'music-bed');
      if (!sfxAsset) continue;

      const existingMusic = audioTrack.clips.filter((c) => {
        const a = assets.find((ast) => ast.id === c.assetId);
        return a?.sfxKind === 'music-bed';
      });

      const sfxClips: TimelineClip[] = [];
      const everyN = Math.max(1, op.everyNthCut ?? 1);
      mainTrack.clips.forEach((clip, idx) => {
        if (idx === 0 || idx % everyN !== 0) return;
        const start = Math.max(0, Number((clip.startTime - sfxAsset.duration * 0.4).toFixed(3)));
        sfxClips.push({
          id: uid('sfx'),
          trackId: audioTrack.id,
          type: 'audio-sfx',
          name: sfxAsset.name.replace(/\.wav$/i, ''),
          assetId: sfxAsset.id,
          startTime: start,
          duration: Number(sfxAsset.duration.toFixed(3)),
          sourceIn: 0,
          sourceOut: sfxAsset.duration,
          transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1, borderRadius: 0 },
          keyframes: [],
          speedCurve: { presetId: 'normal', points: [{ t: 0, v: 1 }, { t: 1, v: 1 }] },
          colorGrade: { ...DEFAULT_COLOR_GRADE },
          transitionIn: 'none',
          transitionDuration: 0,
          volume: op.volume,
          muted: false,
          fadeIn: 0.02,
          fadeOut: 0.05,
          aiOrigin: originTag,
        });
      });
      audioTrack.clips = [...existingMusic, ...sfxClips];
    } else if (op.op === 'configure_music_ducking') {
      const mainTrack = getTrack('video-main');
      const audioTrack = getTrack('audio-sfx');
      const totalDur = mainTrack.clips.reduce(
        (max, c) => Math.max(max, c.startTime + c.duration),
        8
      );
      const musicAsset = assets.find((a) => a.sfxKind === 'music-bed');
      const hasMusic = audioTrack.clips.some((c) => c.assetId === musicAsset?.id);

      if (musicAsset && !hasMusic) {
        const dur = Math.min(musicAsset.duration, totalDur);
        audioTrack.clips.unshift({
          id: uid('music'),
          trackId: audioTrack.id,
          type: 'audio-sfx',
          name: musicAsset.name.replace(/\.wav$/i, ''),
          assetId: musicAsset.id,
          startTime: 0,
          duration: Number(dur.toFixed(2)),
          sourceIn: 0,
          sourceOut: Number(dur.toFixed(2)),
          transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1, borderRadius: 0 },
          keyframes: [],
          speedCurve: { presetId: 'normal', points: [{ t: 0, v: 1 }, { t: 1, v: 1 }] },
          colorGrade: { ...DEFAULT_COLOR_GRADE },
          transitionIn: 'none',
          transitionDuration: 0,
          volume: op.musicVolume,
          muted: false,
          fadeIn: 0.4,
          fadeOut: 0.8,
          duckUnderSpeech: op.duckUnderSpeech,
          aiOrigin: originTag,
        });
      } else {
        for (const c of audioTrack.clips) {
          const a = assets.find((ast) => ast.id === c.assetId);
          if (a?.sfxKind === 'music-bed') {
            c.duckUnderSpeech = op.duckUnderSpeech;
            c.volume = op.musicVolume;
          }
        }
      }
    } else if (op.op === 'add_fx_layer') {
      const mainTrack = getTrack('video-main');
      const fxTrack = getTrack('fx');
      const totalDur = mainTrack.clips.reduce(
        (max, c) => Math.max(max, c.startTime + c.duration),
        6
      );
      fxTrack.clips.push({
        id: uid('fx'),
        trackId: fxTrack.id,
        type: 'fx',
        name: op.fxType.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()),
        startTime: 0,
        duration: Number(totalDur.toFixed(2)),
        sourceIn: 0,
        sourceOut: Number(totalDur.toFixed(2)),
        transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1, borderRadius: 0 },
        keyframes: [],
        speedCurve: { presetId: 'normal', points: [{ t: 0, v: 1 }, { t: 1, v: 1 }] },
        colorGrade: { ...DEFAULT_COLOR_GRADE },
        transitionIn: 'none',
        transitionDuration: 0,
        volume: 0,
        muted: false,
        fadeIn: 0,
        fadeOut: 0,
        fxType: op.fxType,
        fxIntensity: op.intensity,
        aiOrigin: originTag,
      });
    } else if (op.op === 'auto_reframe') {
      nextAspectRatio = op.aspectRatio;
      const mainTrack = getTrack('video-main');
      mainTrack.clips.forEach((c, idx) => {
        const boost = op.scaleBoost ?? 1.06;
        c.transform.scale = boost;
        c.transform.x = idx % 2 === 0 ? 0 : (op.focusX ?? 0);
        c.transform.y = op.focusY ?? 0;
        c.aiOrigin = originTag;
      });
    } else if (op.op === 'set_headline_badge') {
      nextHeadlineBadge = { ...op.badge };
    } else if (op.op === 'set_chapter_markers') {
      const mainTrack = getTrack('video-main');
      const totalDur = Math.max(
        2,
        mainTrack.clips.reduce((max, c) => Math.max(max, c.startTime + c.duration), 0)
      );
      nextMarkers = op.markers.map((m, idx) => {
        const t =
          typeof m.timeSec === 'number'
            ? m.timeSec
            : Math.min(totalDur - 0.1, Math.max(0, (m.timeRatio ?? idx * 0.25) * totalDur));
        return {
          id: uid('mrk'),
          time: Number(t.toFixed(2)),
          label: m.label,
          kind: m.kind,
        };
      });
    }
  }

  return {
    tracks,
    aspectRatio: nextAspectRatio,
    headlineBadge: nextHeadlineBadge,
    markers: nextMarkers,
  };
}
