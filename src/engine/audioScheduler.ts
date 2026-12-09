import { MediaAsset, TimelineClip, TimelineTrack } from '../types/editor';
import { getAudioContext } from './audioSynth';
import { getOrCreateVideoElement, pauseAllVideoElements } from './compositor';

interface ActiveVoiceNode {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

class AudioPlaybackScheduler {
  private activeNodes: ActiveVoiceNode[] = [];
  private isPlaying = false;

  public stop() {
    for (const node of this.activeNodes) {
      try {
        node.source.stop();
        node.source.disconnect();
        node.gain.disconnect();
      } catch {
        // Already stopped
      }
    }
    this.activeNodes = [];
    pauseAllVideoElements();
    this.isPlaying = false;
  }

  public start(
    tracks: TimelineTrack[],
    assets: MediaAsset[],
    playheadTime: number,
    masterVolume: number,
    isRawOriginal = false,
    options?: { audioClarity?: boolean; autoDucking?: boolean }
  ) {
    this.stop();
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    this.isPlaying = true;

    const mainTrack = tracks.find((t) => t.type === 'video-main');

    if (isRawOriginal) {
      const rawClip = mainTrack?.clips[0];
      const rawAsset =
        (rawClip?.assetId && assets.find((a) => a.id === rawClip.assetId)) ||
        assets.find((a) => a.kind === 'video');
      if (rawAsset?.audioBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = rawAsset.audioBuffer;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.9 * masterVolume, ctx.currentTime);
        src.connect(gain);
        gain.connect(ctx.destination);
        const offset = playheadTime % Math.max(0.2, rawAsset.audioBuffer.duration);
        try {
          src.start(ctx.currentTime, offset);
          this.activeNodes.push({ source: src, gain });
        } catch {
          // Ignore out-of-range start
        }
      } else if (rawAsset?.objectUrl) {
        const vid = getOrCreateVideoElement(rawAsset);
        if (vid) {
          vid.muted = false;
          vid.volume = Math.min(1, masterVolume);
        }
      }
      return;
    }

    const speechWindows: Array<[number, number]> = (mainTrack && !mainTrack.muted ? mainTrack.clips : [])
      .filter((c) => !c.muted && c.volume > 0.05)
      .map((c) => [c.startTime, c.startTime + c.duration]);

    const allAudioClips: Array<{ clip: TimelineClip; trackMuted: boolean }> = [];
    for (const tr of tracks) {
      if (tr.type === 'video-main' || tr.type === 'video-overlay' || tr.type === 'audio-sfx') {
        for (const c of tr.clips) {
          allAudioClips.push({ clip: c, trackMuted: tr.muted });
        }
      }
    }

    const now = ctx.currentTime;
    const useClarity = Boolean(options?.audioClarity);
    const useAutoDucking = options?.autoDucking ?? true;

    for (const { clip, trackMuted } of allAudioClips) {
      if (trackMuted || clip.muted || !clip.assetId) continue;
      const asset = assets.find((a) => a.id === clip.assetId);
      if (!asset) continue;

      const clipEnd = clip.startTime + clip.duration;
      if (clipEnd <= playheadTime) continue;

      if (!asset.audioBuffer) {
        if (asset.kind === 'video' && asset.objectUrl) {
          const vid = getOrCreateVideoElement(asset);
          if (vid && playheadTime >= clip.startTime && playheadTime < clipEnd) {
            vid.muted = false;
            vid.volume = Math.min(1, clip.volume * masterVolume);
          }
        }
        continue;
      }

      const whenOffset = Math.max(0, clip.startTime - playheadTime);
      const offsetIntoClip = Math.max(0, playheadTime - clip.startTime);
      const offsetIntoBuffer = Math.min(
        asset.audioBuffer.duration - 0.02,
        clip.sourceIn + offsetIntoClip
      );
      const remainingDuration = Math.max(0.01, clipEnd - Math.max(playheadTime, clip.startTime));

      const source = ctx.createBufferSource();
      source.buffer = asset.audioBuffer;
      const gain = ctx.createGain();

      const baseGain = clip.volume * masterVolume;
      const startAt = now + whenOffset;
      const endAt = startAt + remainingDuration;

      if (useAutoDucking && clip.duckUnderSpeech && speechWindows.length > 0) {
        const startAbs = Math.max(playheadTime, clip.startTime);
        const isDucked = speechWindows.some(([a, b]) => startAbs >= a && startAbs <= b);
        gain.gain.setValueAtTime(baseGain * (isDucked ? 0.25 : 1), startAt);
        for (const [sa, sb] of speechWindows) {
          if (sa > startAbs && sa < clipEnd) {
            gain.gain.linearRampToValueAtTime(baseGain * 0.25, now + (sa - playheadTime) + 0.12);
          }
          if (sb > startAbs && sb < clipEnd) {
            gain.gain.linearRampToValueAtTime(baseGain, now + (sb - playheadTime) + 0.25);
          }
        }
      } else {
        // Click-free 20ms/25ms micro cross-ramps on cut boundaries
        const fadeIn = Math.max(0.02, Math.min(clip.fadeIn || 0.02, remainingDuration * 0.25));
        const fadeOut = Math.max(0.025, Math.min(clip.fadeOut || 0.025, remainingDuration * 0.25));
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.linearRampToValueAtTime(baseGain, startAt + fadeIn);
        if (endAt - fadeOut > startAt + fadeIn) {
          gain.gain.setValueAtTime(baseGain, endAt - fadeOut);
          gain.gain.linearRampToValueAtTime(0.0001, endAt);
        }
      }

      if (useClarity && (clip.type === 'video-main' || clip.type === 'video-overlay')) {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 85;
        const presence = ctx.createBiquadFilter();
        presence.type = 'highshelf';
        presence.frequency.value = 3200;
        presence.gain.value = 3.5;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -20;
        comp.ratio.value = 3;
        source.connect(hp);
        hp.connect(presence);
        presence.connect(comp);
        comp.connect(gain);
      } else {
        source.connect(gain);
      }

      gain.connect(ctx.destination);
      try {
        source.start(startAt, Math.max(0, offsetIntoBuffer), remainingDuration);
        this.activeNodes.push({ source, gain });
      } catch {
        // Ignore out-of-range buffer start
      }
    }
  }

  public resyncIfPlaying(
    tracks: TimelineTrack[],
    assets: MediaAsset[],
    playheadTime: number,
    masterVolume: number,
    isRawOriginal = false,
    options?: { audioClarity?: boolean; autoDucking?: boolean }
  ) {
    if (this.isPlaying) {
      this.start(tracks, assets, playheadTime, masterVolume, isRawOriginal, options);
    }
  }

  public get active(): boolean {
    return this.isPlaying;
  }
}

export const audioScheduler = new AudioPlaybackScheduler();
