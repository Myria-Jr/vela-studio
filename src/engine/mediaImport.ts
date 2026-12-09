import { MediaAsset } from '../types/editor';
import { extractWaveformPeaks, getAudioContext } from './audioSynth';

export async function importLocalMediaFile(file: File): Promise<MediaAsset> {
  const objectUrl = URL.createObjectURL(file);
  const isAudio = file.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|aac)$/i.test(file.name);

  let audioBuffer: AudioBuffer | undefined;
  let waveformPeaks: number[] = [];
  try {
    const arr = await file.arrayBuffer();
    const ctx = getAudioContext();
    audioBuffer = await ctx.decodeAudioData(arr.slice(0));
    waveformPeaks = extractWaveformPeaks(audioBuffer, 120);
  } catch {
    // Fallback below will derive visual motion/energy peaks for videos without browser-decodable audio
  }

  if (isAudio) {
    const duration = audioBuffer?.duration || 10;
    return {
      id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: file.name,
      kind: 'audio',
      sourceType: 'uploaded',
      file,
      objectUrl,
      duration,
      width: 0,
      height: 0,
      audioBuffer,
      waveformPeaks: waveformPeaks.length ? waveformPeaks : new Array(100).fill(0.28),
      thumbnails: [],
      dominantColors: ['#161618', '#A8A5A0', '#D6D3CD'],
    };
  }

  return new Promise<MediaAsset>((resolve) => {
    const video = document.createElement('video');
    video.src = objectUrl;
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    const fallbackResolve = () => {
      resolve({
        id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        kind: 'video',
        sourceType: 'uploaded',
        file,
        objectUrl,
        duration: audioBuffer?.duration || 12,
        width: 1920,
        height: 1080,
        audioBuffer,
        waveformPeaks: waveformPeaks.length ? waveformPeaks : new Array(100).fill(0.24),
        thumbnails: [],
        dominantColors: ['#161618', '#A8A5A0', '#D6D3CD'],
      });
    };

    video.onerror = fallbackResolve;
    video.onloadedmetadata = async () => {
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 12;
      const width = video.videoWidth || 1920;
      const height = video.videoHeight || 1080;

      const thumbs: string[] = [];
      let dominantColors: [string, string, string] = ['#161618', '#A8A5A0', '#D6D3CD'];
      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = 160;
      thumbCanvas.height = 90;
      const tCtx = thumbCanvas.getContext('2d', { willReadFrequently: true });

      const sampleCount = 8;
      const visualEnergyPeaks: number[] = [];
      let prevPx: Uint8ClampedArray | null = null;

      for (let i = 0; i < sampleCount; i++) {
        const sampleTime = Math.min(duration - 0.05, Math.max(0, (i / sampleCount) * duration));
        try {
          await new Promise<void>((resSeek) => {
            const onSeeked = () => {
              video.removeEventListener('seeked', onSeeked);
              resSeek();
            };
            video.addEventListener('seeked', onSeeked);
            video.currentTime = sampleTime;
            setTimeout(onSeeked, 350);
          });
          if (tCtx) {
            tCtx.drawImage(video, 0, 0, thumbCanvas.width, thumbCanvas.height);
            thumbs.push(thumbCanvas.toDataURL('image/jpeg', 0.72));
            const px = tCtx.getImageData(0, 0, thumbCanvas.width, thumbCanvas.height).data;

            if (i === 1) {
              const rgbHex = (offset: number) =>
                '#' +
                [px[offset], px[offset + 1], px[offset + 2]]
                  .map((v) => v.toString(16).padStart(2, '0'))
                  .join('');
              dominantColors = [
                rgbHex((20 * 160 + 30) * 4),
                rgbHex((45 * 160 + 80) * 4),
                rgbHex((70 * 160 + 130) * 4),
              ];
            }

            if (prevPx) {
              let diff = 0;
              for (let p = 0; p < px.length; p += 32) {
                diff += Math.abs(px[p] - prevPx[p]) + Math.abs(px[p + 1] - prevPx[p + 1]);
              }
              visualEnergyPeaks.push(Math.min(1, Math.max(0.15, diff / ((px.length / 32) * 80))));
            } else {
              visualEnergyPeaks.push(0.45);
            }
            prevPx = new Uint8ClampedArray(px);
          }
        } catch {
          visualEnergyPeaks.push(0.25);
        }
      }

      const finalPeaks =
        waveformPeaks.length > 0
          ? waveformPeaks
          : Array.from({ length: 100 }, (_, idx) => {
              const mapped = visualEnergyPeaks[Math.floor((idx / 100) * visualEnergyPeaks.length)] ?? 0.25;
              return Number((mapped * (0.7 + 0.3 * Math.sin(idx * 0.6))).toFixed(2));
            });

      resolve({
        id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        kind: 'video',
        sourceType: 'uploaded',
        file,
        objectUrl,
        duration,
        width,
        height,
        audioBuffer,
        waveformPeaks: finalPeaks,
        thumbnails: thumbs,
        dominantColors,
      });
    };
  });
}
