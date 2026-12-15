import { DEFAULT_ANIM_DURATION, overlayBox } from '../bridge/overlayGeometry.ts';
import type {
  AspectRatio,
  MediaAsset,
  ReframeSettings,
  TimelineClip,
  TimelineTrack,
} from '../types/editor.ts';
import { buildAssSubtitles } from './assSubtitles.ts';

export interface FfmpegCompileOptions {
  aspectRatio: AspectRatio;
  resolution: '720p' | '1080p' | '4k';
  fps: 24 | 30 | 60;
  voiceClarity: boolean;
  autoDucking: boolean;
  /** True (default) enables FFmpeg EBU R128 `loudnorm=I=-14:TP=-1.5:LRA=11` audio normalization */
  enableLoudnorm?: boolean;
  /** True enables subtle transition polish across cut boundaries */
  enableSfxTransitions?: boolean;
  reframe?: ReframeSettings;
}

export interface StagedFfmpegInput {
  /** Filename inside the FFmpeg working directory, e.g. "in_0.mp4" */
  virtualName: string;
  assetId: string;
  kind: 'video' | 'image' | 'audio';
  /** True when the media asset is verified to carry an audio track */
  hasAudioStream: boolean;
  /** Optional separate WAV filename when audio comes from an in-memory AudioBuffer (e.g. demo asset) */
  separateAudioVirtualName?: string;
}

export interface CompiledFfmpegJob {
  width: number;
  height: number;
  fps: number;
  totalDuration: number;
  inputs: StagedFfmpegInput[];
  assContent: string | null;
  filterComplex: string;
  /** Complete CLI argument vector (without leading `ffmpeg` binary name) */
  args: string[];
  outputName: string;
}

export function resolveDimensions(
  aspectRatio: AspectRatio,
  resolution: '720p' | '1080p' | '4k'
): { width: number; height: number } {
  const base = resolution === '4k' ? 2160 : resolution === '1080p' ? 1080 : 720;
  const long = resolution === '4k' ? 3840 : resolution === '1080p' ? 1920 : 1280;
  if (aspectRatio === '9:16') return { width: base, height: long };
  if (aspectRatio === '1:1') return { width: base, height: base };
  if (aspectRatio === '4:5') {
    const h = Math.round((base * 5) / 4 / 2) * 2;
    return { width: base, height: h };
  }
  return { width: long, height: base };
}

function extForAsset(asset: MediaAsset): string {
  const m = asset.name.match(/\.([a-z0-9]{2,5})$/i);
  if (m) return m[1].toLowerCase();
  if (asset.kind === 'image') return 'jpg';
  if (asset.kind === 'audio') return 'mp3';
  return 'mp4';
}

const f3 = (n: number) => Math.max(0, n).toFixed(3);

function peakScaleForClip(clip: TimelineClip): number {
  let peak = clip.transform.scale || 1;
  for (const kf of clip.keyframes) {
    if (kf.property === 'scale' && kf.value > peak) peak = kf.value;
  }
  return Math.max(1, Math.min(1.35, peak));
}

function linearToDb(vol: number): number {
  if (vol <= 0.001) return -48;
  return Number((20 * Math.log10(vol)).toFixed(2));
}

/** Builds chained FFmpeg `atempo` filters (valid range per filter is 0.5..2.0). */
function buildAtempoChain(speed: number): string {
  if (Math.abs(speed - 1) <= 0.03) return '';
  if (Math.abs(speed - 2) <= 0.02) return ',atempo=2.0';
  const parts: string[] = [];
  let rem = Math.max(0.25, Math.min(4.0, speed));
  while (rem > 2.0) {
    parts.push('atempo=2.0');
    rem /= 2.0;
  }
  while (rem < 0.5) {
    parts.push('atempo=0.5');
    rem /= 0.5;
  }
  if (Math.abs(rem - 1) > 0.01) {
    parts.push(`atempo=${rem.toFixed(4)}`);
  }
  return parts.length ? `,${parts.join(',')}` : '';
}

/**
 * Pure, deterministic compiler from Vela's non-destructive Timeline to an FFmpeg filtergraph.
 * Testable in Node without DOM or WebGL.
 */
export function compileTimelineToFfmpeg(
  tracks: TimelineTrack[],
  assets: MediaAsset[],
  options: FfmpegCompileOptions
): CompiledFfmpegJob {
  const { width: W, height: H } = resolveDimensions(options.aspectRatio, options.resolution);
  const fps = options.fps;

  const mainTrack = tracks.find((t) => t.type === 'video-main');
  const overlayTrack = tracks.find((t) => t.type === 'video-overlay');
  const captionTrack = tracks.find((t) => t.type === 'captions');
  const audioTrack = tracks.find((t) => t.type === 'audio-sfx');

  const mainClips = (mainTrack && !mainTrack.hidden ? mainTrack.clips : [])
    .filter((c) => c.assetId && c.duration >= 0.08)
    .slice()
    .sort((a, b) => a.startTime - b.startTime);

  if (mainClips.length === 0) {
    throw new Error('Die Hauptspur enthält noch keinen Video-Clip zum Rendern.');
  }

  const assetMap = new Map(assets.map((a) => [a.id, a]));
  const stagedByAssetId = new Map<string, { index: number; audioIndex?: number; entry: StagedFfmpegInput }>();
  const inputs: StagedFfmpegInput[] = [];
  const inputArgs: string[] = [];
  let ffInputCounter = 0;

  const ensureMainVideoInput = (asset: MediaAsset) => {
    const existing = stagedByAssetId.get(asset.id);
    if (existing) return existing;

    const ext = asset.sourceType === 'procedural-demo' ? 'webm' : extForAsset(asset);
    const virtualName = `in_${inputs.length}.${ext}`;
    const isUploadedWithAudio =
      asset.sourceType === 'uploaded' && Boolean(asset.audioBuffer || asset.kind === 'video');
    const needsSeparateWav =
      asset.sourceType === 'procedural-demo' && Boolean(asset.audioBuffer);

    const separateAudioVirtualName = needsSeparateWav ? `in_${inputs.length}_voice.wav` : undefined;
    const entry: StagedFfmpegInput = {
      virtualName,
      assetId: asset.id,
      kind: asset.kind,
      hasAudioStream:
        asset.sourceType === 'uploaded' && Boolean(asset.audioBuffer || asset.hasAudioTrack),
      separateAudioVirtualName,
    };
    inputs.push(entry);

    const videoIdx = ffInputCounter++;
    inputArgs.push('-i', virtualName);

    let audioIdx: number | undefined;
    if (separateAudioVirtualName) {
      audioIdx = ffInputCounter++;
      inputArgs.push('-i', separateAudioVirtualName);
    }

    const rec = { index: videoIdx, audioIndex: audioIdx, entry };
    stagedByAssetId.set(asset.id, rec);
    return rec;
  };

  // Pre-stage primary clips
  for (const clip of mainClips) {
    const asset = assetMap.get(clip.assetId!);
    if (!asset) {
      throw new Error(`Medien-Asset für Clip „${clip.name}“ wurde nicht gefunden.`);
    }
    ensureMainVideoInput(asset);
  }

  const filters: string[] = [];
  const concatPairs: string[] = [];
  let timelineDuration = 0;

  // 1) Main video + voice segments (supports per-segment speed curves via setpts + atempo)
  mainClips.forEach((clip, idx) => {
    const asset = assetMap.get(clip.assetId!)!;
    const staged = ensureMainVideoInput(asset);
    const s = Math.max(0, clip.sourceIn);
    const e = Math.max(s + 0.08, Math.min(asset.duration || clip.sourceOut, clip.sourceOut));
    const segDur = e - s;
    const rawSpeed = segDur / Math.max(0.08, clip.duration);
    const speedFactor = Math.max(0.25, Math.min(4.0, Math.abs(rawSpeed - 1) > 0.03 ? rawSpeed : 1));
    const outDur = segDur / speedFactor;
    timelineDuration += outDur;

    const fill = options.reframe?.fillMode === 'fill';
    const baseFit = fill
      ? `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`
      : `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=0x070708`;

    const peakScale = peakScaleForClip(clip);
    const zoomChain =
      peakScale > 1.015
        ? `,crop=trunc(iw/${peakScale.toFixed(2)}/2)*2:trunc(ih/${peakScale.toFixed(2)}/2)*2,scale=${W}:${H}`
        : '';

    const g = clip.colorGrade;
    const hasGrade =
      Math.abs(g.exposure) > 1 || Math.abs(g.contrast) > 1 || Math.abs(g.saturation) > 1;
    const eqChain = hasGrade
      ? `,eq=brightness=${(g.exposure / 250).toFixed(3)}:contrast=${(1 + g.contrast / 140).toFixed(3)}:saturation=${Math.max(0, 1 + g.saturation / 100).toFixed(3)}`
      : '';

    const speedPtsExpr =
      Math.abs(speedFactor - 2) <= 0.02
        ? '0.5*(PTS-STARTPTS)'
        : Math.abs(speedFactor - 1) > 0.03
        ? `(PTS-STARTPTS)/${speedFactor.toFixed(4)}`
        : 'PTS-STARTPTS';

    filters.push(
      `[${staged.index}:v]trim=start=${f3(s)}:end=${f3(e)},setpts=${speedPtsExpr},${baseFit},fps=${fps}${zoomChain}${eqChain},setsar=1,format=yuv420p[vseg${idx}]`
    );

    const voiceMuted = Boolean(mainTrack?.muted || clip.muted);
    const fadeOutStart = Math.max(0, outDur - 0.02);
    const clipGainDb =
      typeof clip.gainDb === 'number' ? clip.gainDb : linearToDb(clip.volume ?? 1);
    const gainFilter = Math.abs(clipGainDb) > 0.15 ? `,volume=${clipGainDb.toFixed(2)}dB` : '';
    const atempoChain = buildAtempoChain(speedFactor);

    if (voiceMuted) {
      filters.push(
        `anullsrc=r=44100:cl=stereo,atrim=0:${f3(outDur)},asetpts=PTS-STARTPTS[aseg${idx}]`
      );
    } else if (typeof staged.audioIndex === 'number') {
      filters.push(
        `[${staged.audioIndex}:a]atrim=start=${f3(s)}:end=${f3(e)},asetpts=PTS-STARTPTS${atempoChain},aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,afade=t=in:st=0:d=0.02,afade=t=out:st=${f3(fadeOutStart)}:d=0.02${gainFilter}[aseg${idx}]`
      );
    } else if (staged.entry.hasAudioStream) {
      filters.push(
        `[${staged.index}:a]atrim=start=${f3(s)}:end=${f3(e)},asetpts=PTS-STARTPTS${atempoChain},aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,afade=t=in:st=0:d=0.02,afade=t=out:st=${f3(fadeOutStart)}:d=0.02${gainFilter}[aseg${idx}]`
      );
    } else {
      filters.push(
        `anullsrc=r=44100:cl=stereo,atrim=0:${f3(outDur)},asetpts=PTS-STARTPTS[aseg${idx}]`
      );
    }

    concatPairs.push(`[vseg${idx}][aseg${idx}]`);
  });

  let currentVideoPad = 'vmain';
  let rawVoicePad = 'avoice_raw';
  if (mainClips.length === 1) {
    currentVideoPad = 'vseg0';
    rawVoicePad = 'aseg0';
  } else {
    filters.push(
      `${concatPairs.join('')}concat=n=${mainClips.length}:v=1:a=1[${currentVideoPad}][${rawVoicePad}]`
    );
  }

  // 2) Animated Image & Video Overlays
  const overlayClips = (overlayTrack && !overlayTrack.hidden ? overlayTrack.clips : [])
    .filter((c) => c.assetId && c.startTime < timelineDuration - 0.1 && c.duration >= 0.3)
    .slice()
    .sort((a, b) => a.startTime - b.startTime);

  overlayClips.forEach((ov, idx) => {
    const asset = assetMap.get(ov.assetId!);
    if (!asset) return;

    const T0 = Math.max(0, ov.startTime);
    const T1 = Math.min(timelineDuration, ov.startTime + ov.duration);
    const dur = T1 - T0;
    if (dur < 0.25) return;

    // Each overlay gets its own FFmpeg input so -loop 1 / trim is isolated cleanly
    const ext = asset.sourceType === 'procedural-demo' ? 'webm' : extForAsset(asset);
    const virtualName = `ov_${idx}.${ext}`;
    inputs.push({
      virtualName,
      assetId: asset.id,
      kind: asset.kind,
      hasAudioStream: false,
    });
    const ovInputIdx = ffInputCounter++;
    if (asset.kind === 'image') {
      inputArgs.push('-loop', '1', '-t', f3(dur + 0.1), '-i', virtualName);
    } else {
      inputArgs.push('-i', virtualName);
    }

    const layout = ov.overlayLayout || 'pip-top-right';
    const box = overlayBox(layout, W, H, asset.width || W, asset.height || H);
    const animDur = Math.min(ov.animationDuration ?? DEFAULT_ANIM_DURATION, dur / 2.5);
    const animIn = ov.animationIn || 'fade';
    const animOut = ov.animationOut || 'fade';

    const isTransparentGraphic = layout === 'badge-top-right' || layout === 'banner-top';
    const totalFrames = Math.max(2, Math.round(dur * fps));
    const scaleOrKenBurns = isTransparentGraphic
      ? `scale=${box.w}:${box.h},fps=${fps}`
      : asset.kind === 'image' && ov.kenBurns
      ? `scale=${Math.round(box.w * 1.16)}:${Math.round(box.h * 1.16)}:force_original_aspect_ratio=increase,crop=${Math.round(box.w * 1.16)}:${Math.round(box.h * 1.16)},zoompan=z='min(1.10,1+0.10*on/${totalFrames})':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${box.w}x${box.h}:fps=${fps}`
      : `scale=${box.w}:${box.h}:force_original_aspect_ratio=increase,crop=${box.w}:${box.h},fps=${fps}`;

    const trimHead =
      asset.kind === 'video'
        ? `trim=start=${f3(ov.sourceIn)}:end=${f3(ov.sourceIn + dur)},setpts=PTS-STARTPTS,`
        : `trim=0:${f3(dur)},setpts=PTS-STARTPTS,`;

    const fadeIn = animIn !== 'none' && animDur > 0.04 ? `,fade=t=in:st=0:d=${f3(animDur)}:alpha=1` : '';
    const fadeOut =
      animOut !== 'none' && animDur > 0.04
        ? `,fade=t=out:st=${f3(Math.max(0, dur - animDur))}:d=${f3(animDur)}:alpha=1`
        : '';

    const ovPad = `ovimg${idx}`;
    filters.push(
      `[${ovInputIdx}:v]${trimHead}${scaleOrKenBurns},setsar=1,format=rgba${fadeIn}${fadeOut},setpts=PTS+${f3(T0)}/TB[${ovPad}]`
    );

    const slideX = Math.round(W * 0.1);
    const slideY = Math.round(H * 0.1);
    const xExpr =
      animIn === 'slide-left' && animDur > 0.04
        ? `'if(lt(t,${f3(T0 + animDur)}),${box.x + slideX}-${slideX}*(t-${f3(T0)})/${f3(animDur)},${box.x})'`
        : `${box.x}`;

    let yExpr = `${box.y}`;
    if (animIn === 'slide-up' && animDur > 0.04) {
      yExpr = `'if(lt(t,${f3(T0 + animDur)}),${box.y + slideY}-${slideY}*(t-${f3(T0)})/${f3(animDur)},${box.y})'`;
    } else if (animOut === 'slide-down' && animDur > 0.04) {
      const outStart = T1 - animDur;
      yExpr = `'if(gt(t,${f3(outStart)}),${box.y}+${slideY}*(t-${f3(outStart)})/${f3(animDur)},${box.y})'`;
    }

    const nextPad = `vov${idx}`;
    filters.push(
      `[${currentVideoPad}][${ovPad}]overlay=x=${xExpr}:y=${yExpr}:enable='between(t,${f3(T0)},${f3(T1)})':eof_action=pass:format=auto[${nextPad}]`
    );
    currentVideoPad = nextPad;
  });

  // 3) Burned-in ASS Subtitles
  const captionClips = (captionTrack && !captionTrack.hidden ? captionTrack.clips : []).filter(
    (c) => c.startTime < timelineDuration && c.duration >= 0.15
  );
  let assContent: string | null = null;
  if (captionClips.length > 0) {
    assContent = buildAssSubtitles(captionClips, W, H);
    const subPad = 'vsub';
    filters.push(`[${currentVideoPad}]ass=subs.ass:fontsdir=fonts,format=yuv420p[${subPad}]`);
    currentVideoPad = subPad;
  } else {
    const fmtPad = 'vfmt';
    filters.push(`[${currentVideoPad}]format=yuv420p[${fmtPad}]`);
    currentVideoPad = fmtPad;
  }

  // 4) Broadcast Voice Clarity + Music Bed + Sidechain Ducking + Optional -14 LUFS Loudnorm
  const loudnormEnabled = options.enableLoudnorm !== false;
  const loudnormSuffix = loudnormEnabled ? ',loudnorm=I=-14:TP=-1.5:LRA=11' : '';
  const sfxPolish =
    options.enableSfxTransitions && mainClips.length > 1 ? ',acompressor=threshold=-20dB:ratio=2:attack=8:release=120' : '';
  const clarityChain = options.voiceClarity
    ? `highpass=f=85,equalizer=f=3200:t=h:w=1.2:g=3,acompressor=threshold=-18dB:ratio=3:attack=10:release=140${sfxPolish}`
    : `anull${sfxPolish}`;

  const musicClips = (audioTrack && !audioTrack.muted ? audioTrack.clips : []).filter(
    (c) => !c.muted && c.assetId && c.startTime < timelineDuration
  );
  const primaryMusic =
    musicClips.find((c) => c.role === 'music' || c.duckUnderSpeech) || musicClips[0];
  const musicAsset = primaryMusic ? assetMap.get(primaryMusic.assetId!) : undefined;

  let finalAudioPad = 'aout';
  if (musicAsset) {
    const isSyntheticAudio = musicAsset.sourceType === 'procedural-demo';
    const musicExt = isSyntheticAudio ? 'wav' : extForAsset(musicAsset);
    const musicVirtualName = `music_0.${musicExt}`;
    inputs.push({
      virtualName: musicVirtualName,
      assetId: musicAsset.id,
      kind: 'audio',
      hasAudioStream: true,
      separateAudioVirtualName: isSyntheticAudio ? musicVirtualName : undefined,
    });
    const musicInputIdx = ffInputCounter++;
    inputArgs.push('-stream_loop', '-1', '-i', musicVirtualName);

    const musDur = Math.min(timelineDuration, Math.max(0.5, primaryMusic!.duration));
    const musStart = Math.max(0, primaryMusic!.startTime);
    const musGainDb =
      typeof primaryMusic!.gainDb === 'number'
        ? primaryMusic!.gainDb
        : linearToDb(primaryMusic!.volume ?? 0.25);
    const fadeIn = Math.max(0.05, Math.min(musDur / 2, primaryMusic!.fadeIn || 0.8));
    const fadeOut = Math.max(0.05, Math.min(musDur / 2, primaryMusic!.fadeOut || 1.5));
    const delayMs = Math.round(musStart * 1000);
    const delayFilter = delayMs > 0 ? `,adelay=${delayMs}|${delayMs}` : '';

    filters.push(
      `[${musicInputIdx}:a]atrim=start=${f3(primaryMusic!.sourceIn)}:end=${f3(primaryMusic!.sourceIn + musDur)},asetpts=PTS-STARTPTS,aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=${musGainDb.toFixed(2)}dB,afade=t=in:st=0:d=${f3(fadeIn)},afade=t=out:st=${f3(Math.max(0, musDur - fadeOut))}:d=${f3(fadeOut)}${delayFilter},apad=whole_dur=${f3(timelineDuration)}[mus_pre]`
    );

    const useDuck = Boolean(options.autoDucking || primaryMusic!.duckUnderSpeech);
    if (useDuck) {
      filters.push(`[${rawVoicePad}]${clarityChain},asplit=2[voice_mix][voice_key]`);
      filters.push(
        `[mus_pre][voice_key]sidechaincompress=threshold=0.035:ratio=7:attack=25:release=320[mus_duck]`
      );
      filters.push(
        `[voice_mix][mus_duck]amix=inputs=2:duration=first:dropout_transition=0:normalize=0${loudnormSuffix},aresample=44100[${finalAudioPad}]`
      );
    } else {
      filters.push(`[${rawVoicePad}]${clarityChain}[voice_mix]`);
      filters.push(
        `[voice_mix][mus_pre]amix=inputs=2:duration=first:dropout_transition=0:normalize=0${loudnormSuffix},aresample=44100[${finalAudioPad}]`
      );
    }
  } else {
    filters.push(
      `[${rawVoicePad}]${clarityChain}${loudnormSuffix},aresample=44100[${finalAudioPad}]`
    );
  }

  const filterComplex = filters.join(';\n');
  const outputName = 'output.mp4';

  const args: string[] = [
    '-y',
    ...inputArgs,
    '-filter_complex',
    filterComplex,
    '-map',
    `[${currentVideoPad}]`,
    '-map',
    `[${finalAudioPad}]`,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '22',
    '-pix_fmt',
    'yuv420p',
    '-r',
    String(fps),
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-ar',
    '44100',
    '-t',
    f3(timelineDuration),
    '-movflags',
    '+faststart',
    outputName,
  ];

  return {
    width: W,
    height: H,
    fps,
    totalDuration: Number(timelineDuration.toFixed(3)),
    inputs,
    assContent,
    filterComplex,
    args,
    outputName,
  };
}
