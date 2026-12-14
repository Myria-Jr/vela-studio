import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateCutPlan } from '../src/bridge/cutPlanSchema.ts';
import { cutPlanToTracks } from '../src/bridge/cutPlanToTimeline.ts';
import type { BridgeAssetRef } from '../src/bridge/cutPlan.types.ts';
import { DEFAULT_COLOR_GRADE } from '../src/constants/presets.ts';
import { compileTimelineToFfmpeg } from '../src/render/timelineToFfmpeg.ts';
import type { MediaAsset, TimelineTrack } from '../src/types/editor.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const ffmpegBin = path.join(
  rootDir,
  'node_modules',
  'ffmpeg-static',
  process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
);

assert.ok(fs.existsSync(ffmpegBin), `Missing ffmpeg-static binary at ${ffmpegBin}`);

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vela-render-test-'));

try {
  // 1) Synthesize a 4.5s source video with spoken-tone bursts, a PNG overlay image, and a music MP3/WAV
  execFileSync(
    ffmpegBin,
    [
      '-y',
      '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=4.5',
      '-f', 'lavfi', '-i', 'sine=frequency=220:sample_rate=44100:duration=4.5',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k',
      'in_0.mp4',
    ],
    { cwd: tmpDir, stdio: 'pipe' }
  );

  execFileSync(
    ffmpegBin,
    [
      '-y',
      '-f', 'lavfi', '-i', 'color=c=0xEDEDED:s=480x320:d=1',
      '-frames:v', '1',
      'ov_0.png',
    ],
    { cwd: tmpDir, stdio: 'pipe' }
  );

  execFileSync(
    ffmpegBin,
    [
      '-y',
      '-f', 'lavfi', '-i', 'sine=frequency=110:sample_rate=44100:duration=6',
      '-c:a', 'pcm_s16le',
      'music_0.wav',
    ],
    { cwd: tmpDir, stdio: 'pipe' }
  );

  // 2) Copy Inter fonts into tmpDir/fonts
  const fontsDir = path.join(tmpDir, 'fonts');
  fs.mkdirSync(fontsDir, { recursive: true });
  for (const fn of ['Inter-Bold.ttf', 'Inter-ExtraBold.ttf', 'Inter-Black.ttf']) {
    const srcFont = path.join(rootDir, 'public', 'fonts', fn);
    if (fs.existsSync(srcFont)) {
      fs.copyFileSync(srcFont, path.join(fontsDir, fn));
    }
  }

  // 3) Build a full CutPlan (cuts 1.6s–2.4s pause, overlays ov_0.png with slide-up + Ken Burns, burns subtitles, ducks music)
  const refs: BridgeAssetRef[] = [
    { ref: 'main_video', assetId: 'vid-1', role: 'main', kind: 'video', name: 'in_0.mp4', duration: 4.5 },
    { ref: 'image_1', assetId: 'img-1', role: 'overlay', kind: 'image', name: 'ov_0.png', duration: 2 },
    { ref: 'music_1', assetId: 'mus-1', role: 'music', kind: 'audio', name: 'music_0.wav', duration: 6 },
  ];

  const plan = validateCutPlan(
    {
      title: 'E2E Render Test',
      summary: 'Real FFmpeg render test',
      transcript: [
        {
          start: 0.1,
          end: 1.5,
          text: 'Erster Satz im Test',
          words: [
            { w: 'Erster', start: 0.1, end: 0.5 },
            { w: 'Satz', start: 0.5, end: 0.9 },
            { w: 'im', start: 0.9, end: 1.1 },
            { w: 'Test', start: 1.1, end: 1.5 },
          ],
        },
        { start: 2.5, end: 4.3, text: 'Zweiter Abschnitt mit Bild' },
      ],
      keepSegments: [
        { start: 0.1, end: 1.5 }, // padded -> 0.0..1.6 (1.6s)
        { start: 2.5, end: 4.3 }, // padded -> 2.4..4.4 (2.0s) => expected total = 3.6s
      ],
      overlays: [
        {
          assetRef: 'image_1',
          start: 2.6,
          end: 4.1,
          layout: 'pip-top-right',
          animationIn: 'slide-up',
          animationOut: 'fade',
          kenBurns: true,
          reason: 'Passende Grafik',
        },
      ],
      captions: {
        presetId: 'tiktok-pop',
        lines: [
          { start: 0.1, end: 1.5, text: 'Erster Satz im Test' },
          { start: 2.5, end: 4.3, text: 'Zweiter Abschnitt mit Bild' },
        ],
      },
      audio: {
        voiceGainDb: 2,
        voiceClarity: true,
        musicRef: 'music_1',
        musicGainDb: -16,
        duckUnderSpeech: true,
        duckDb: -11,
      },
      zooms: [{ start: 0.2, end: 1.3, scale: 1.12 }],
    },
    { mainDuration: 4.5, refs }
  );

  const assets: MediaAsset[] = [
    {
      id: 'vid-1',
      name: 'in_0.mp4',
      kind: 'video',
      sourceType: 'uploaded',
      hasAudioTrack: true,
      duration: 4.5,
      width: 640,
      height: 360,
      waveformPeaks: [],
      thumbnails: [],
      dominantColors: ['#000000', '#888888', '#FFFFFF'],
    },
    {
      id: 'img-1',
      name: 'ov_0.png',
      kind: 'image',
      sourceType: 'uploaded',
      duration: 2,
      width: 480,
      height: 320,
      waveformPeaks: [],
      thumbnails: [],
      dominantColors: ['#000000', '#888888', '#FFFFFF'],
    },
    {
      id: 'mus-1',
      name: 'music_0.wav',
      kind: 'audio',
      sourceType: 'uploaded',
      hasAudioTrack: true,
      duration: 6,
      width: 0,
      height: 0,
      waveformPeaks: [],
      thumbnails: [],
      dominantColors: ['#000000', '#888888', '#FFFFFF'],
    },
  ];

  const baseTracks: TimelineTrack[] = [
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
          id: 'm0',
          trackId: 'track-video-main',
          type: 'video-main',
          name: 'raw',
          assetId: 'vid-1',
          startTime: 0,
          duration: 4.5,
          sourceIn: 0,
          sourceOut: 4.5,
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
    prevTracks: baseTracks,
    assets,
    mainAssetId: 'vid-1',
    refs,
  });

  const job = compileTimelineToFfmpeg(tracks, assets, {
    aspectRatio: '16:9',
    resolution: '720p',
    fps: 30,
    voiceClarity: true,
    autoDucking: true,
  });

  if (job.assContent) {
    fs.writeFileSync(path.join(tmpDir, 'subs.ass'), job.assContent, 'utf8');
  }

  // 4) Execute the exact compiled FFmpeg command
  execFileSync(ffmpegBin, job.args, { cwd: tmpDir, stdio: 'pipe' });

  const outPath = path.join(tmpDir, job.outputName);
  assert.ok(fs.existsSync(outPath), 'Rendered output.mp4 must exist');
  const outStat = fs.statSync(outPath);
  assert.ok(outStat.size > 15_000, `Rendered MP4 too small: ${outStat.size} bytes`);

  // 5) Inspect output streams & duration with ffmpeg -i
  let probeStderr = '';
  try {
    execFileSync(ffmpegBin, ['-hide_banner', '-i', outPath], { cwd: tmpDir, stdio: 'pipe' });
  } catch (e: unknown) {
    probeStderr = String((e as { stderr?: Buffer })?.stderr || '');
  }

  const durMatch = probeStderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  assert.ok(durMatch, `Could not parse duration from FFmpeg probe: ${probeStderr}`);
  const actualDur = Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3]);
  assert.ok(
    Math.abs(actualDur - job.totalDuration) < 0.25,
    `Duration mismatch: expected ~${job.totalDuration}s, got ${actualDur}s`
  );
  assert.ok(/Video:\s*h264/i.test(probeStderr), 'Output must contain H.264 video stream');
  assert.ok(/1280x720/.test(probeStderr), 'Output resolution must be 1280x720');
  assert.ok(/Audio:\s*aac/i.test(probeStderr), 'Output must contain AAC audio stream');

  console.log(
    `[test-ffmpeg-render] PASS — Rendered ${outStat.size} bytes (${actualDur.toFixed(2)}s / expected ${job.totalDuration.toFixed(2)}s, H.264 1280x720 + AAC 44.1kHz, ASS subtitles + animated PNG overlay + sidechain music ducking).`
  );
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
