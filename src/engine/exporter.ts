import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { ASPECT_RATIO_DIMENSIONS } from '../constants/presets';
import { AspectRatio, HeadlineBadge, MediaAsset, ReframeSettings, TimelineTrack } from '../types/editor';
import { renderTimelineFrame, seekAssetsForTimestamp } from './compositor';

export interface ExportProgress {
  phase: 'preparing' | 'audio' | 'video' | 'muxing' | 'done';
  progressPct: number;
  detail: string;
}

export function getTimelineDuration(tracks: TimelineTrack[]): number {
  let maxEnd = 0;
  for (const tr of tracks) {
    for (const c of tr.clips) {
      maxEnd = Math.max(maxEnd, c.startTime + c.duration);
    }
  }
  return Math.max(2, maxEnd);
}

async function renderOfflineAudioMix(
  tracks: TimelineTrack[],
  assets: MediaAsset[],
  durationSec: number,
  masterVolume: number,
  options?: { audioClarity?: boolean; autoDucking?: boolean }
): Promise<AudioBuffer> {
  const sampleRate = 44100;
  const offline = new OfflineAudioContext(2, Math.ceil(durationSec * sampleRate), sampleRate);
  const useClarity = Boolean(options?.audioClarity);
  const useAutoDucking = options?.autoDucking ?? true;

  const mainTrack = tracks.find((t) => t.type === 'video-main');
  const speechWindows: Array<[number, number]> = (mainTrack && !mainTrack.muted ? mainTrack.clips : [])
    .filter((c) => !c.muted && c.volume > 0.05)
    .map((c) => [c.startTime, c.startTime + c.duration]);

  for (const tr of tracks) {
    if (tr.muted) continue;
    if (tr.type !== 'video-main' && tr.type !== 'video-overlay' && tr.type !== 'audio-sfx') continue;
    for (const clip of tr.clips) {
      if (clip.muted || !clip.assetId) continue;
      const asset = assets.find((a) => a.id === clip.assetId);
      if (!asset?.audioBuffer) continue;

      const src = offline.createBufferSource();
      src.buffer = asset.audioBuffer;
      const gain = offline.createGain();
      const vol = clip.volume * masterVolume;

      if (useAutoDucking && clip.duckUnderSpeech && speechWindows.length > 0) {
        gain.gain.setValueAtTime(vol, clip.startTime);
        for (const [sa, sb] of speechWindows) {
          if (sa < clip.startTime + clip.duration && sb > clip.startTime) {
            gain.gain.linearRampToValueAtTime(vol * 0.25, Math.max(0, sa) + 0.08);
            gain.gain.linearRampToValueAtTime(vol, Math.min(durationSec, sb) + 0.2);
          }
        }
      } else {
        const dur = Math.max(0.05, clip.duration);
        const fadeIn = Math.max(0.02, Math.min(clip.fadeIn || 0.02, dur * 0.25));
        const fadeOut = Math.max(0.025, Math.min(clip.fadeOut || 0.025, dur * 0.25));
        gain.gain.setValueAtTime(0.0001, clip.startTime);
        gain.gain.linearRampToValueAtTime(vol, clip.startTime + fadeIn);
        if (dur > fadeIn + fadeOut) {
          gain.gain.setValueAtTime(vol, clip.startTime + dur - fadeOut);
          gain.gain.linearRampToValueAtTime(0.0001, clip.startTime + dur);
        }
      }

      if (useClarity && (clip.type === 'video-main' || clip.type === 'video-overlay')) {
        const hp = offline.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 85;
        const presence = offline.createBiquadFilter();
        presence.type = 'highshelf';
        presence.frequency.value = 3200;
        presence.gain.value = 3.5;
        const comp = offline.createDynamicsCompressor();
        comp.threshold.value = -20;
        comp.ratio.value = 3;
        src.connect(hp);
        hp.connect(presence);
        presence.connect(comp);
        comp.connect(gain);
      } else {
        src.connect(gain);
      }
      gain.connect(offline.destination);
      try {
        src.start(clip.startTime, Math.max(0, clip.sourceIn), Math.max(0.05, clip.duration));
      } catch {
        // Ignore out-of-range buffer start
      }
    }
  }

  return offline.startRendering();
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
    ),
  ]);
}

export async function exportTimelineToMp4(
  tracks: TimelineTrack[],
  assets: MediaAsset[],
  aspectRatio: AspectRatio,
  quality: '1080p' | '720p',
  masterVolume: number,
  onProgress: (p: ExportProgress) => void,
  options?: {
    headlineBadge?: HeadlineBadge;
    reframe?: ReframeSettings;
    audioClarity?: boolean;
    autoDucking?: boolean;
  }
): Promise<{ blob: Blob; filename: string; mimeType: string }> {
  const baseDims = ASPECT_RATIO_DIMENSIONS[aspectRatio];
  const scaleFactor = quality === '720p' ? 720 / Math.min(baseDims.width, baseDims.height) : 1;
  const width = Math.round((baseDims.width * scaleFactor) / 2) * 2;
  const height = Math.round((baseDims.height * scaleFactor) / 2) * 2;
  const fps = 30;
  const duration = getTimelineDuration(tracks);
  const totalFrames = Math.ceil(duration * fps);

  onProgress({ phase: 'audio', progressPct: 8, detail: 'Rendering multi-track Web Audio mix...' });
  const mixedAudio = await renderOfflineAudioMix(tracks, assets, duration, masterVolume, {
    audioClarity: options?.audioClarity,
    autoDucking: options?.autoDucking,
  });

  const renderCanvas = document.createElement('canvas');
  renderCanvas.width = width;
  renderCanvas.height = height;

  const canUseWebCodecs =
    typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

  if (canUseWebCodecs) {
    try {
      // Probe supported H.264 profile (Level 4.0 vs 3.1)
      const candidateVideoConfigs: VideoEncoderConfig[] = [
        {
          codec: 'avc1.420028',
          width,
          height,
          bitrate: quality === '1080p' ? 6_000_000 : 3_200_000,
          framerate: fps,
        },
        {
          codec: 'avc1.42001f',
          width,
          height,
          bitrate: 2_800_000,
          framerate: fps,
        },
      ];

      let validVideoConfig: VideoEncoderConfig | null = null;
      for (const cfg of candidateVideoConfigs) {
        const sup = await VideoEncoder.isConfigSupported(cfg);
        if (sup.supported) {
          validVideoConfig = cfg;
          break;
        }
      }

      if (!validVideoConfig) {
        throw new Error('No supported H.264 VideoEncoder config found');
      }

      // Probe AAC AudioEncoder support upfront so unsupported platforms do NOT hang audioEncoder.flush()
      let validAudioConfig: AudioEncoderConfig | null = null;
      if (typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
        const aacCfg: AudioEncoderConfig = {
          codec: 'mp4a.40.2',
          numberOfChannels: 2,
          sampleRate: mixedAudio.sampleRate,
          bitrate: 192_000,
        };
        try {
          const aSup = await AudioEncoder.isConfigSupported(aacCfg);
          if (aSup.supported) {
            validAudioConfig = aacCfg;
          }
        } catch {
          validAudioConfig = null;
        }
      }

      let rejectEncoderErr: ((err: Error) => void) | null = null;
      const encoderErrorPromise = new Promise<never>((_, reject) => {
        rejectEncoderErr = reject;
      });

      const target = new ArrayBufferTarget();
      const muxer = new Muxer({
        target,
        video: {
          codec: 'avc',
          width,
          height,
        },
        ...(validAudioConfig
          ? {
              audio: {
                codec: 'aac',
                numberOfChannels: 2,
                sampleRate: mixedAudio.sampleRate,
              },
            }
          : {}),
        fastStart: 'in-memory',
      });

      const videoEncoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (e) => rejectEncoderErr?.(e instanceof Error ? e : new Error(String(e))),
      });
      videoEncoder.configure(validVideoConfig);

      let audioEncoder: AudioEncoder | null = null;
      if (validAudioConfig) {
        audioEncoder = new AudioEncoder({
          output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
          error: (e) => rejectEncoderErr?.(e instanceof Error ? e : new Error(String(e))),
        });
        audioEncoder.configure(validAudioConfig);

        const chL = mixedAudio.getChannelData(0);
        const chR = mixedAudio.getChannelData(1);
        const chunkFrames = 2048;
        for (let offset = 0; offset < mixedAudio.length; offset += chunkFrames) {
          while (audioEncoder.encodeQueueSize > 8) {
            await new Promise((r) => setTimeout(r, 4));
          }
          const count = Math.min(chunkFrames, mixedAudio.length - offset);
          const planar = new Float32Array(count * 2);
          planar.set(chL.subarray(offset, offset + count), 0);
          planar.set(chR.subarray(offset, offset + count), count);
          const audioData = new AudioData({
            format: 'f32-planar',
            sampleRate: mixedAudio.sampleRate,
            numberOfFrames: count,
            numberOfChannels: 2,
            timestamp: Math.round((offset / mixedAudio.sampleRate) * 1_000_000),
            data: planar,
          });
          audioEncoder.encode(audioData);
          audioData.close();
        }
      }

      for (let f = 0; f < totalFrames; f++) {
        // Backpressure so encoder queue never saturates or stalls
        while (videoEncoder.encodeQueueSize > 5) {
          await new Promise((r) => setTimeout(r, 6));
        }

        const t = f / fps;
        await seekAssetsForTimestamp(tracks, assets, t);
        renderTimelineFrame(
          renderCanvas,
          tracks,
          assets,
          t,
          aspectRatio,
          { enabled: false, mode: 'ai-edit', splitPct: 50, holdOriginal: false },
          false,
          { headlineBadge: options?.headlineBadge, reframe: options?.reframe }
        );

        const frame = new VideoFrame(renderCanvas, {
          timestamp: Math.round((f / fps) * 1_000_000),
          duration: Math.round((1 / fps) * 1_000_000),
        });
        videoEncoder.encode(frame, { keyFrame: f % 30 === 0 });
        frame.close();

        if (f % 6 === 0) {
          onProgress({
            phase: 'video',
            progressPct: Math.min(92, 12 + Math.round((f / totalFrames) * 80)),
            detail: `Compositing frame ${f + 1} / ${totalFrames} (${width}×${height})`,
          });
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      onProgress({ phase: 'muxing', progressPct: 95, detail: 'Finalizing MP4 container...' });

      const flushes: Array<Promise<void>> = [videoEncoder.flush()];
      if (audioEncoder) {
        flushes.push(audioEncoder.flush());
      }

      await Promise.race([
        withTimeout(Promise.all(flushes), 6500, 'MP4 encoder flush'),
        encoderErrorPromise,
      ]);

      try {
        videoEncoder.close();
        audioEncoder?.close();
      } catch {
        // Ignore close errors
      }

      muxer.finalize();

      const blob = new Blob([target.buffer], { type: 'video/mp4' });
      onProgress({ phase: 'done', progressPct: 100, detail: 'MP4 Master Complete' });
      return {
        blob,
        filename: `vela-studio-${quality}-${Date.now()}.mp4`,
        mimeType: 'video/mp4',
      };
    } catch (err) {
      console.warn('WebCodecs MP4 failed or unsupported, falling back to muxed WebM:', err);
    }
  }

  // Reliable MediaRecorder fallback with mixed Web Audio stream
  onProgress({ phase: 'video', progressPct: 14, detail: 'Rendering video stream (Fallback Encoder)...' });
  const canvasStream = renderCanvas.captureStream(fps);
  const audioCtx = new AudioContext();
  const dest = audioCtx.createMediaStreamDestination();
  const bufSrc = audioCtx.createBufferSource();
  bufSrc.buffer = mixedAudio;
  bufSrc.connect(dest);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
    ? 'video/webm;codecs=vp8'
    : 'video/webm';

  const recorder = new MediaRecorder(combinedStream, { mimeType: mime });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      audioCtx.close().catch(() => {});
      resolve(new Blob(chunks, { type: 'video/webm' }));
    };
  });

  recorder.start();
  bufSrc.start();
  for (let f = 0; f < totalFrames; f++) {
    const t = f / fps;
    await seekAssetsForTimestamp(tracks, assets, t);
    renderTimelineFrame(
      renderCanvas,
      tracks,
      assets,
      t,
      aspectRatio,
      { enabled: false, mode: 'ai-edit', splitPct: 50, holdOriginal: false },
      false,
      { headlineBadge: options?.headlineBadge, reframe: options?.reframe }
    );
    if (f % 5 === 0) {
      onProgress({
        phase: 'video',
        progressPct: Math.min(96, 14 + Math.round((f / totalFrames) * 82)),
        detail: `Encoding frame ${f + 1} / ${totalFrames}`,
      });
    }
    await new Promise((r) => setTimeout(r, 1000 / fps));
  }
  recorder.stop();
  const blob = await stopped;
  onProgress({ phase: 'done', progressPct: 100, detail: 'Video Export Complete' });
  return {
    blob,
    filename: `vela-studio-${quality}-${Date.now()}.webm`,
    mimeType: 'video/webm',
  };
}
