import assert from 'node:assert/strict';
import { canExportSpec, canUseModel, PLANS, STUDIO_MODELS } from '../src/billing/plans.ts';
import {
  computeCutPlanStats,
  extractJsonObject,
  parseTimeValue,
  validateCutPlan,
} from '../src/bridge/cutPlanSchema.ts';
import { cutPlanToTracks } from '../src/bridge/cutPlanToTimeline.ts';
import type { BridgeAssetRef } from '../src/bridge/cutPlan.types.ts';
import { buildSmartLocalCutPlan } from '../src/bridge/geminiCutPlanner.ts';
import { applySegmentDirectives, parsePromptDirectives } from '../src/bridge/promptDirectiveParser.ts';
import { DEFAULT_COLOR_GRADE } from '../src/constants/presets.ts';
import { analyzeAudioDsp } from '../src/engine/dspAnalyzer.ts';
import { TRANSLATIONS } from '../src/i18n/translations.ts';
import { compileTimelineToFfmpeg } from '../src/render/timelineToFfmpeg.ts';
import type { MediaAsset, TimelineTrack } from '../src/types/editor.ts';

// 1) Bilingual DE / EN key parity
const deKeys = Object.keys(TRANSLATIONS.de).sort();
const enKeys = Object.keys(TRANSLATIONS.en).sort();
assert.deepEqual(deKeys, enKeys, 'DE and EN translation dictionaries must have identical keys');
for (const k of deKeys) {
  assert.ok(TRANSLATIONS.de[k as keyof typeof TRANSLATIONS.de].length > 0, `Empty DE key: ${k}`);
  assert.ok(TRANSLATIONS.en[k as keyof typeof TRANSLATIONS.en].length > 0, `Empty EN key: ${k}`);
}

// 2) Subscription tiers & model gating (Free / Pro / Studio)
assert.equal(PLANS.free.monthlyEur, 0);
assert.equal(PLANS.pro.monthlyEur, 9);
assert.equal(PLANS.studio.monthlyEur, 24);
assert.equal(canUseModel('free', 'vela-core'), true);
assert.equal(canUseModel('free', 'gemini-3.5-flash-lite'), true);
assert.equal(canUseModel('free', 'gemini-4-hydrogen'), true);
assert.equal(canUseModel('free', 'gemini-4-neon'), false);
assert.equal(canUseModel('free', 'gemini-4-carbon'), false);
assert.equal(canUseModel('pro', 'gemini-4-neon'), true);
assert.equal(canUseModel('pro', 'gemini-4-argon'), true);
assert.equal(canUseModel('pro', 'gemini-4-carbon'), false);
assert.equal(canUseModel('studio', 'gemini-4-carbon'), true);
assert.equal(canExportSpec('free', '1080p', 30).allowed, true);
assert.equal(canExportSpec('free', '4k', 30).allowed, false);
assert.equal(canExportSpec('pro', '4k', 30).allowed, true);
assert.equal(canExportSpec('pro', '4k', 60).allowed, false);
assert.equal(canExportSpec('studio', '4k', 60).allowed, true);
assert.equal(STUDIO_MODELS.length, 6);

// 3) Audio DSP analyzer (stutter rejection + speech segments + hook window + beat detection)
const fakeMainWithPeaks: MediaAsset = {
  id: 'dsp-vid',
  name: 'talk.mp4',
  kind: 'video',
  sourceType: 'uploaded',
  hasAudioTrack: true,
  duration: 12,
  width: 1080,
  height: 1920,
  // 120 buckets (0.1s each): speech 0.5-3.0s, brief 0.1s stutter at 4.0s, silent 4.2-5.5s, speech 5.6-10.8s
  waveformPeaks: Array.from({ length: 120 }, (_, i) => {
    const t = i * 0.1;
    if (t >= 0.5 && t <= 3.0) return 0.72;
    if (t >= 4.0 && t < 4.1) return 0.55; // isolated 100ms stutter
    if (t >= 5.6 && t <= 10.8) return 0.85;
    return 0.02;
  }),
  thumbnails: [],
  dominantColors: ['#000000', '#888888', '#FFFFFF'],
};
const fakeMusic: MediaAsset = {
  id: 'dsp-mus',
  name: 'beat.mp3',
  kind: 'audio',
  sourceType: 'uploaded',
  duration: 20,
  width: 0,
  height: 0,
  waveformPeaks: Array.from({ length: 100 }, (_, i) => (i % 5 === 0 ? 0.9 : 0.2)),
  thumbnails: [],
  dominantColors: ['#000000', '#888888', '#FFFFFF'],
};
const dsp = analyzeAudioDsp(fakeMainWithPeaks, fakeMusic, { tight: true });
assert.ok(dsp.speechSegments.length >= 2, 'DSP should detect separated speech blocks');
assert.ok(dsp.bestHookWindow !== null, 'DSP should compute best cold-open hook window');
assert.ok(dsp.musicBeats.length > 0, 'DSP should extract music beat timestamps');

// 4) Time parsing & CutPlan schema validation
assert.equal(parseTimeValue(4.25), 4.25);
assert.equal(parseTimeValue('01:05.5'), 65.5);
assert.equal(parseTimeValue('00:02:10'), 130);

const refs: BridgeAssetRef[] = [
  { ref: 'main_video', assetId: 'vid-1', role: 'main', kind: 'video', name: 'raw.mp4', duration: 10 },
  { ref: 'image_1', assetId: 'img-1', role: 'overlay', kind: 'image', name: 'chart.png', duration: 3 },
  { ref: 'music_1', assetId: 'mus-1', role: 'music', kind: 'audio', name: 'beat.mp3', duration: 30 },
];

const rawFromModel = extractJsonObject(`\`\`\`json
{
  "title": "Demo Cut",
  "summary": "Zwei Pausen entfernt, Chart eingeblendet, Musik geduckt.",
  "transcript": [
    {
      "start": 0.4,
      "end": 2.4,
      "text": "Willkommen zum neuen Update",
      "words": [
        { "w": "Willkommen", "start": 0.4, "end": 1.0 },
        { "w": "zum", "start": 1.0, "end": 1.3 },
        { "w": "neuen", "start": 1.3, "end": 1.8 },
        { "w": "Update", "start": 1.8, "end": 2.4 }
      ]
    },
    { "start": 4.2, "end": 7.0, "text": "Hier seht ihr die Zahlen im Detail" }
  ],
  "keepSegments": [
    { "start": "00:00.3", "end": "00:02.5", "reason": "Intro" },
    { "start": 4.1, "end": 15.0, "reason": "Main (clamped to 10s)" }
  ],
  "overlays": [
    {
      "assetRef": "image_1",
      "start": 4.4,
      "end": 6.8,
      "layout": "pip-top-right",
      "animationIn": "pop",
      "animationOut": "fade",
      "kenBurns": true,
      "reason": "Er spricht über die Zahlen"
    },
    {
      "assetRef": "hallucinated_image_99",
      "start": 1.0,
      "end": 2.5,
      "layout": "fullscreen",
      "animationIn": "fade",
      "animationOut": "fade",
      "reason": "Must be filtered out"
    }
  ],
  "captions": {
    "presetId": "tiktok-pop",
    "lines": [
      { "start": 0.4, "end": 2.4, "text": "Willkommen zum neuen Update" },
      { "start": 4.2, "end": 7.0, "text": "Hier seht ihr die Zahlen im Detail" }
    ]
  },
  "audio": {
    "voiceGainDb": 25,
    "voiceClarity": true,
    "musicRef": "music_1",
    "musicGainDb": -16,
    "duckUnderSpeech": true,
    "duckDb": -11
  },
  "zooms": [{ "start": 0.5, "end": 1.8, "scale": 1.12 }]
}
\`\`\``);

const plan = validateCutPlan(rawFromModel, { mainDuration: 10, refs });
assert.equal(plan.overlays.length, 1, 'Hallucinated assetRef must be removed');
assert.equal(plan.audio.voiceGainDb, 9, 'Voice gain must be clamped to +9 dB');
assert.equal(plan.keepSegments.length, 2);
assert.ok(plan.keepSegments[1].end <= 10.001, 'Segment end must be clamped to video duration');

const stats = computeCutPlanStats(plan, 10);
assert.ok(stats.finalDuration > 7 && stats.finalDuration < 9);

// 5) Timeline mapping + FFmpeg 4K 60fps & 720p compilation
const assets: MediaAsset[] = [
  {
    id: 'vid-1',
    name: 'raw.mp4',
    kind: 'video',
    sourceType: 'uploaded',
    hasAudioTrack: true,
    duration: 10,
    width: 1280,
    height: 720,
    waveformPeaks: [0.4, 0.7, 0.5],
    thumbnails: [],
    dominantColors: ['#000000', '#888888', '#FFFFFF'],
  },
  {
    id: 'img-1',
    name: 'chart.png',
    kind: 'image',
    sourceType: 'uploaded',
    duration: 3,
    width: 800,
    height: 600,
    waveformPeaks: [],
    thumbnails: [],
    dominantColors: ['#000000', '#888888', '#FFFFFF'],
  },
  {
    id: 'mus-1',
    name: 'beat.mp3',
    kind: 'audio',
    sourceType: 'uploaded',
    hasAudioTrack: true,
    duration: 30,
    width: 0,
    height: 0,
    waveformPeaks: [0.3, 0.5],
    thumbnails: [],
    dominantColors: ['#000000', '#888888', '#FFFFFF'],
  },
];

const emptyTracks: TimelineTrack[] = [
  {
    id: 'track-video-main',
    type: 'video-main',
    label: 'Main',
    color: '#FFF',
    muted: false,
    locked: false,
    hidden: false,
    clips: [
      {
        id: 'c0',
        trackId: 'track-video-main',
        type: 'video-main',
        name: 'raw',
        assetId: 'vid-1',
        startTime: 0,
        duration: 10,
        sourceIn: 0,
        sourceOut: 10,
        transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1, borderRadius: 0 },
        keyframes: [],
        speedCurve: { presetId: 'normal', points: [{ t: 0, v: 1 }, { t: 1, v: 1 }] },
        colorGrade: { ...DEFAULT_COLOR_GRADE },
        transitionIn: 'none',
        transitionDuration: 0,
        volume: 1,
        muted: false,
        fadeIn: 0,
        fadeOut: 0,
      },
    ],
  },
  { id: 'track-video-overlay', type: 'video-overlay', label: 'B-Roll', color: '#CCC', muted: false, locked: false, hidden: false, clips: [] },
  { id: 'track-captions', type: 'captions', label: 'Subs', color: '#AAA', muted: false, locked: false, hidden: false, clips: [] },
  { id: 'track-fx', type: 'fx', label: 'FX', color: '#888', muted: false, locked: false, hidden: false, clips: [] },
  { id: 'track-audio-sfx', type: 'audio-sfx', label: 'Audio', color: '#666', muted: false, locked: false, hidden: false, clips: [] },
];

const { tracks } = cutPlanToTracks({
  plan,
  prevTracks: emptyTracks,
  assets,
  mainAssetId: 'vid-1',
  refs,
});

assert.equal(tracks.find((t) => t.type === 'video-main')!.clips.length, 2);
assert.equal(tracks.find((t) => t.type === 'video-overlay')!.clips.length, 1);
assert.equal(tracks.find((t) => t.type === 'captions')!.clips.length, 2);
assert.equal(tracks.find((t) => t.type === 'audio-sfx')!.clips.length, 1);

const job4k = compileTimelineToFfmpeg(tracks, assets, {
  aspectRatio: '16:9',
  resolution: '4k',
  fps: 60,
  voiceClarity: true,
  autoDucking: true,
});

assert.equal(job4k.width, 3840);
assert.equal(job4k.height, 2160);
assert.equal(job4k.fps, 60);
assert.ok(job4k.assContent && job4k.assContent.includes('Dialogue:'), 'ASS subtitles must be generated');
assert.ok(job4k.filterComplex.includes('sidechaincompress'), 'Sidechain ducking must be in filtergraph');
assert.ok(job4k.filterComplex.includes('loudnorm=I=-14'), 'Loudnorm -14 LUFS must be in filtergraph');
assert.ok(job4k.filterComplex.includes('ass=subs.ass:fontsdir=fonts'), 'ASS burn-in must be in filtergraph');

// 6) Cut Engine v3 — Multi-directive parser (2x speed, intro, animations, multi-image placement, generated image)
const multiImgRefs: BridgeAssetRef[] = [
  { ref: 'main_video', assetId: 'vid-1', role: 'main', kind: 'video', name: 'raw.mp4', duration: 12 },
  { ref: 'image_1', assetId: 'img-1', role: 'overlay', kind: 'image', name: 'chart.png', duration: 3 },
  { ref: 'image_2', assetId: 'img-2', role: 'overlay', kind: 'image', name: 'photo.png', duration: 3 },
];
const parsedDirectives = parsePromptDirectives(
  'Mach ein Intro "Vela Studio Launch", von 4s bis 8s 2x Speed, Shake Animation bei 9s, Bild 1 zu dem Satz über Zahlen, Bild 2 bei 10s, und erstelle ein Bild von einem dunklen Kino.',
  12,
  multiImgRefs,
  plan.transcript
);
assert.equal(parsedDirectives.speedRanges.length, 1);
assert.equal(parsedDirectives.speedRanges[0].speed, 2);
assert.ok(parsedDirectives.intro && parsedDirectives.intro.title === 'Vela Studio Launch');
assert.ok(parsedDirectives.animations.length >= 1);
assert.equal(parsedDirectives.overlayPlacements.length, 2);
assert.ok(parsedDirectives.generatedImages.length >= 1);

const splitSegs = applySegmentDirectives([{ start: 0.2, end: 11.5 }], parsedDirectives.speedRanges, []);
assert.ok(splitSegs.some((s) => s.speed === 2), 'Speed override slice must preserve speed=2');

const localV3Plan = buildSmartLocalCutPlan(
  {
    prompt: 'Mach ein Intro "Tech Demo", von 2s bis 6s 2x speed, erstelle ein Bild von einer Kamera bei 7s, und animierte Untertitel.',
    mainAsset: fakeMainWithPeaks,
    overlayAssets: [assets[1]],
    musicAsset: fakeMusic,
    selectedModel: 'vela-core',
    allowHook: false,
  },
  refs,
  dsp
);
assert.ok(localV3Plan.intro, 'Local Cut Engine v3 must emit intro when asked');
assert.ok(localV3Plan.generatedImages && localV3Plan.generatedImages.length >= 1, 'Local Cut Engine v3 must plan generatedImages');
assert.ok(localV3Plan.keepSegments.some((s) => s.speed === 2), 'Local Cut Engine v3 must plan 2x speed segment');

const speedTestPlan = validateCutPlan(
  {
    ...localV3Plan,
    generatedImages: [],
    overlays: [],
  },
  { mainDuration: 10, refs }
);
const speedMapped = cutPlanToTracks({
  plan: speedTestPlan,
  prevTracks: emptyTracks,
  assets,
  mainAssetId: 'vid-1',
  refs,
});
const speedFfmpeg = compileTimelineToFfmpeg(speedMapped.tracks, assets, {
  aspectRatio: '16:9',
  resolution: '720p',
  fps: 30,
  voiceClarity: true,
  autoDucking: true,
});
assert.ok(speedFfmpeg.filterComplex.includes('setpts=(PTS-STARTPTS)/2.0000'), 'FFmpeg filtergraph must apply 2x video setpts');
assert.ok(speedFfmpeg.filterComplex.includes('atempo=2.0000'), 'FFmpeg filtergraph must apply 2x audio atempo');

console.log('[test-bridge] PASS — i18n DE/EN, billing gates, DSP analyzer, Cut Engine v3 (2x speed, intro, animations, image gen), and FFmpeg 4K/speed compiler verified.');
