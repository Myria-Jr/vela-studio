import assert from 'node:assert/strict';
import {
  computeCutPlanStats,
  extractJsonObject,
  parseTimeValue,
  validateCutPlan,
} from '../src/bridge/cutPlanSchema.ts';
import { cutPlanToTracks } from '../src/bridge/cutPlanToTimeline.ts';
import type { BridgeAssetRef } from '../src/bridge/cutPlan.types.ts';
import { DEFAULT_COLOR_GRADE } from '../src/constants/presets.ts';
import { compileTimelineToFfmpeg } from '../src/render/timelineToFfmpeg.ts';
import type { MediaAsset, TimelineTrack } from '../src/types/editor.ts';

// 1) Time parsing
assert.equal(parseTimeValue(4.25), 4.25);
assert.equal(parseTimeValue('01:05.5'), 65.5);
assert.equal(parseTimeValue('00:02:10'), 130);

// 2) CutPlan validation + clamping + unknown ref filtering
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

// 3) Timeline mapping + FFmpeg compilation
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

const job = compileTimelineToFfmpeg(tracks, assets, {
  aspectRatio: '16:9',
  resolution: '720p',
  fps: 30,
  voiceClarity: true,
  autoDucking: true,
});

assert.ok(job.assContent && job.assContent.includes('Dialogue:'), 'ASS subtitles must be generated');
assert.ok(job.filterComplex.includes('sidechaincompress'), 'Sidechain ducking must be in filtergraph');
assert.ok(job.filterComplex.includes('loudnorm=I=-14'), 'Loudnorm -14 LUFS must be in filtergraph');
assert.ok(job.filterComplex.includes('ass=subs.ass:fontsdir=fonts'), 'ASS burn-in must be in filtergraph');

console.log('[test-bridge] PASS — CutPlan validator, timeline mapper, ASS generator, and FFmpeg compiler verified.');
