import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AudioLines,
  Captions,
  Diamond,
  Gauge,
  Move,
  Palette,
  Snowflake,
  Trash2,
  X,
} from 'lucide-react';
import {
  CAPTION_STYLE_PRESETS,
  LUT_PRESETS,
  SPEED_CURVE_PRESETS,
} from '../constants/presets';
import { useEditorStore } from '../store/useEditorStore';
import { ColorGradeParams, SpeedCurve } from '../types/editor';

type InspectorTab = 'color' | 'transform' | 'speed' | 'audio' | 'captions';

interface ManualInspectorSheetProps {
  onClose: () => void;
}

export const ManualInspectorPanel: React.FC<ManualInspectorSheetProps> = ({ onClose }) => {
  const tracks = useEditorStore((s) => s.tracks);
  const selectedClipId = useEditorStore((s) => s.selectedClipId);
  const playheadTime = useEditorStore((s) => s.playheadTime);

  const updateClipProps = useEditorStore((s) => s.updateClipProps);
  const updateClipColorGrade = useEditorStore((s) => s.updateClipColorGrade);
  const addOrUpdateKeyframe = useEditorStore((s) => s.addOrUpdateKeyframe);
  const deleteKeyframe = useEditorStore((s) => s.deleteKeyframe);
  const updateClipSpeedCurve = useEditorStore((s) => s.updateClipSpeedCurve);
  const freezeFrameClip = useEditorStore((s) => s.freezeFrameClip);

  const [tab, setTab] = useState<InspectorTab>('color');

  const allClips = tracks.flatMap((t) => t.clips);
  const selectedClip =
    allClips.find((c) => c.id === selectedClipId) ||
    tracks.find((t) => t.type === 'video-main')?.clips[0];

  const localTime = selectedClip
    ? Math.max(0, Math.min(selectedClip.duration, playheadTime - selectedClip.startTime))
    : 0;

  const gradeSliders: Array<{ key: keyof ColorGradeParams; label: string; min: number; max: number }> = [
    { key: 'exposure', label: 'Exposure', min: -100, max: 100 },
    { key: 'contrast', label: 'Contrast', min: -100, max: 100 },
    { key: 'highlights', label: 'Highlights', min: -100, max: 100 },
    { key: 'shadows', label: 'Shadows', min: -100, max: 100 },
    { key: 'temperature', label: 'Temperature', min: -100, max: 100 },
    { key: 'tint', label: 'Tint', min: -100, max: 100 },
    { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
    { key: 'vignette', label: 'Vignette', min: 0, max: 100 },
    { key: 'grain', label: 'Film Grain', min: 0, max: 100 },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4">
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 32 }}
        className="liquid-glass-elevated w-full md:max-w-md max-h-[84dvh] rounded-t-[28px] md:rounded-[28px] flex flex-col overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="text-[14px] font-semibold text-white truncate">
              {selectedClip ? selectedClip.name : 'Clip Inspector'}
            </div>
            {selectedClip && (
              <div className="text-[10.5px] text-white/45 font-mono tabular-timecode">
                {selectedClip.startTime.toFixed(2)}s • {selectedClip.duration.toFixed(2)}s
              </div>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close Inspector"
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!selectedClip ? (
          <div className="p-8 text-center text-[13px] text-white/55">
            Select a clip on the timeline to inspect Color, Motion, Speed, Audio, or Captions.
          </div>
        ) : (
          <>
            <div className="px-3 pt-2.5 grid grid-cols-5 gap-1 shrink-0">
              {(
                [
                  { id: 'color', label: 'Color', icon: Palette },
                  { id: 'transform', label: 'Motion', icon: Move },
                  { id: 'speed', label: 'Speed', icon: Gauge },
                  { id: 'audio', label: 'Audio', icon: AudioLines },
                  { id: 'captions', label: 'Text', icon: Captions },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setTab(item.id)}
                    className={`min-h-[46px] rounded-2xl text-[10.5px] font-medium flex flex-col items-center justify-center gap-0.5 transition ${
                      active ? 'bg-white text-black font-semibold' : 'text-white/60 hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              {tab === 'color' && (
                <>
                  <div className="grid grid-cols-4 gap-1.5">
                    {LUT_PRESETS.map((lut) => {
                      const active = selectedClip.colorGrade.lutId === lut.id;
                      return (
                        <button
                          key={lut.id}
                          onClick={() => updateClipColorGrade(selectedClip.id, lut.grade, true)}
                          className={`rounded-xl p-1.5 border text-center transition ${
                            active ? 'border-white/55 bg-white/[0.14]' : 'border-white/10 bg-white/[0.03]'
                          }`}
                        >
                          <div className="h-5 rounded-md mb-1" style={{ background: lut.swatch }} />
                          <div className="text-[9px] text-white/85 truncate">
                            {lut.name.split(' ')[0]}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2.5">
                    {gradeSliders.map((sl) => {
                      const val = Number(selectedClip.colorGrade[sl.key]);
                      return (
                        <div key={sl.key} className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-white/75">{sl.label}</span>
                            <span className="font-mono text-[#D6D3CD] tabular-timecode">
                              {val > 0 ? `+${val}` : val}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={sl.min}
                            max={sl.max}
                            value={val}
                            onChange={(e) =>
                              updateClipColorGrade(selectedClip.id, {
                                [sl.key]: Number(e.target.value),
                              })
                            }
                            className="vela-slider w-full"
                          />
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {tab === 'transform' && (
                <div className="space-y-3">
                  {selectedClip.type === 'video-overlay' && (
                    <div className="rounded-[10px] bg-[#0A0A0A] border border-white/[0.12] p-3 space-y-2.5">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#888888]">
                        Einblendung · Layout &amp; Animation
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          aria-label="Overlay Layout"
                          value={selectedClip.overlayLayout || 'pip-top-right'}
                          onChange={(e) =>
                            updateClipProps(
                              selectedClip.id,
                              { overlayLayout: e.target.value as typeof selectedClip.overlayLayout },
                              true
                            )
                          }
                          className="rounded-[7px] bg-black border border-white/[0.14] px-2 py-1.5 text-[11.5px] text-white outline-none"
                        >
                          <option value="pip-top-right">PiP Oben Rechts</option>
                          <option value="pip-top-left">PiP Oben Links</option>
                          <option value="center-card">Center Card</option>
                          <option value="pip-bottom">PiP Unten</option>
                          <option value="fullscreen">Vollbild</option>
                        </select>
                        <select
                          aria-label="Overlay Animation"
                          value={selectedClip.animationIn || 'pop'}
                          onChange={(e) =>
                            updateClipProps(
                              selectedClip.id,
                              { animationIn: e.target.value as typeof selectedClip.animationIn },
                              true
                            )
                          }
                          className="rounded-[7px] bg-black border border-white/[0.14] px-2 py-1.5 text-[11.5px] text-white outline-none"
                        >
                          <option value="pop">Pop-In</option>
                          <option value="slide-up">Slide Up</option>
                          <option value="slide-left">Slide Left</option>
                          <option value="zoom-in">Zoom-In</option>
                          <option value="fade">Fade</option>
                          <option value="none">Keine</option>
                        </select>
                      </div>
                      <label className="flex items-center justify-between text-[11.5px] text-[#EDEDED]">
                        <span>Ken-Burns Kamerafahrt</span>
                        <input
                          type="checkbox"
                          checked={Boolean(selectedClip.kenBurns)}
                          onChange={(e) =>
                            updateClipProps(selectedClip.id, { kenBurns: e.target.checked }, true)
                          }
                        />
                      </label>
                    </div>
                  )}
                  {(
                    [
                      { prop: 'scale', label: 'Scale', min: 0.3, max: 2.2, step: 0.02, def: selectedClip.transform.scale },
                      { prop: 'x', label: 'Position X', min: -400, max: 400, step: 4, def: selectedClip.transform.x },
                      { prop: 'y', label: 'Position Y', min: -400, max: 400, step: 4, def: selectedClip.transform.y },
                      { prop: 'rotation', label: 'Rotation °', min: -45, max: 45, step: 1, def: selectedClip.transform.rotation },
                      { prop: 'opacity', label: 'Opacity', min: 0, max: 1, step: 0.05, def: selectedClip.transform.opacity },
                    ] as const
                  ).map((item) => (
                    <div key={item.prop} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-white/75">{item.label}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[#D6D3CD] tabular-timecode">{item.def}</span>
                          <button
                            onClick={() =>
                              addOrUpdateKeyframe(selectedClip.id, {
                                timeOffset: Number(localTime.toFixed(2)),
                                property: item.prop,
                                value: item.def,
                                easing: 'apple-spring',
                              })
                            }
                            className="text-amber-300 p-1"
                          >
                            <Diamond className="w-3.5 h-3.5 fill-current" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={item.min}
                        max={item.max}
                        step={item.step}
                        value={item.def}
                        onChange={(e) =>
                          updateClipProps(
                            selectedClip.id,
                            { transform: { ...selectedClip.transform, [item.prop]: Number(e.target.value) } },
                            false
                          )
                        }
                        className="vela-slider w-full"
                      />
                    </div>
                  ))}

                  {selectedClip.keyframes.length > 0 && (
                    <div className="space-y-1 pt-2 border-t border-white/[0.08]">
                      {selectedClip.keyframes.map((kf) => (
                        <div
                          key={kf.id}
                          className="rounded-xl bg-white/[0.04] px-3 py-2 flex items-center justify-between text-[11px]"
                        >
                          <span className="text-amber-300 font-mono">
                            {kf.timeOffset.toFixed(2)}s • {kf.property} → {kf.value}
                          </span>
                          <button
                            onClick={() => deleteKeyframe(selectedClip.id, kf.id)}
                            className="text-white/50 hover:text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === 'speed' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    {(Object.keys(SPEED_CURVE_PRESETS) as Array<SpeedCurve['presetId']>)
                      .filter((k) => k !== 'custom')
                      .map((presetId) => (
                        <button
                          key={presetId}
                          onClick={() =>
                            updateClipSpeedCurve(selectedClip.id, SPEED_CURVE_PRESETS[presetId])
                          }
                          className={`min-h-[44px] rounded-xl text-[11.5px] font-medium capitalize border transition ${
                            selectedClip.speedCurve.presetId === presetId
                              ? 'm3-tonal-pill'
                              : 'bg-white/[0.04] border-white/10 text-white/75'
                          }`}
                        >
                          {presetId.replace('-', ' ')}
                        </button>
                      ))}
                  </div>
                  <button
                    onClick={() => freezeFrameClip(selectedClip.id)}
                    className="w-full min-h-[44px] rounded-full bg-white/12 text-white text-[12px] font-semibold flex items-center justify-center gap-2"
                  >
                    <Snowflake className="w-4 h-4 text-[#D6D3CD]" />
                    <span>Insert 2.0s Freeze Frame</span>
                  </button>
                </div>
              )}

              {tab === 'audio' && (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11.5px]">
                      <span className="text-white/80">Clip Volume</span>
                      <span className="font-mono text-emerald-300">
                        {Math.round(selectedClip.volume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.05}
                      value={selectedClip.volume}
                      onChange={(e) =>
                        updateClipProps(selectedClip.id, { volume: Number(e.target.value) }, false)
                      }
                      className="vela-slider w-full"
                    />
                  </div>
                  <label className="min-h-[46px] flex items-center justify-between rounded-2xl bg-white/[0.04] px-3.5 border border-white/10 cursor-pointer">
                    <span className="text-[12px] text-white">Mute Clip</span>
                    <input
                      type="checkbox"
                      checked={selectedClip.muted}
                      onChange={(e) => updateClipProps(selectedClip.id, { muted: e.target.checked })}
                    />
                  </label>
                </div>
              )}

              {tab === 'captions' && (
                <div className="space-y-3">
                  {selectedClip.type === 'captions' ? (
                    <input
                      value={selectedClip.captionText || ''}
                      onChange={(e) => {
                        const txt = e.target.value;
                        const words = txt.split(/\s+/).filter(Boolean);
                        const step = selectedClip.duration / Math.max(1, words.length);
                        updateClipProps(
                          selectedClip.id,
                          {
                            name: txt,
                            captionText: txt,
                            captionWords: words.map((w, i) => ({
                              word: w,
                              startOffset: Number((i * step).toFixed(2)),
                              endOffset: Number(((i + 1) * step).toFixed(2)),
                            })),
                          },
                          false
                        );
                      }}
                      className="w-full min-h-[44px] rounded-2xl bg-black/45 border border-white/15 px-3 text-[13px] text-white outline-none"
                    />
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {Object.values(CAPTION_STYLE_PRESETS).map((p) => (
                        <div
                          key={p.presetId}
                          className="rounded-xl bg-white/[0.04] p-2.5 border border-white/10 text-[11px]"
                        >
                          <div style={{ color: p.activeWordColor }} className="font-bold">
                            {p.presetId}
                          </div>
                          <div className="text-white/50">{p.animation}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
};
