import React from 'react';
import {
  AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig,
} from 'remotion';
import type { LaunchData, Scene } from './types';

// Sizes scale with the shorter side, so one layout serves 16:9, 1:1 and 9:16.
const useUnit = () => {
  const { width, height } = useVideoConfig();
  return Math.min(width, height) / 1080;
};
const useTall = () => {
  const { width, height } = useVideoConfig();
  return height > width;
};

const font = (d: LaunchData) =>
  d.direction === 'rtl'
    ? d.brand.arabicFont ?? '"Noto Sans Arabic", "Noto Naskh Arabic", Tahoma, sans-serif'
    : d.brand.font ?? 'Inter, "Helvetica Neue", Arial, sans-serif';

const Enter: React.FC<{ delay?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ delay = 0, children, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: { damping: 200 }, durationInFrames: Math.round(fps * 0.6) });
  return <div style={{ opacity: p, transform: `translateY(${(1 - p) * 24}px)`, ...style }}>{children}</div>;
};

// Words arrive one after another: readable with the sound off.
const Words: React.FC<{ text: string; size: number; color: string; weight?: number }> = ({ text, size, color, weight = 700 }) => {
  const { fps } = useVideoConfig();
  const words = text.split(/\s+/);
  const step = Math.max(1, Math.round(fps * 0.06));
  return (
    <div style={{ fontSize: size, lineHeight: 1.1, fontWeight: weight, color, letterSpacing: '-0.02em', display: 'flex', flexWrap: 'wrap', gap: `0 ${size * 0.25}px` }}>
      {words.map((w, i) => <Enter key={i} delay={i * step}>{w}</Enter>)}
    </div>
  );
};

const Footage: React.FC<{ d: LaunchData; scene: Scene; frameStyle?: React.CSSProperties }> = ({ d, scene, frameStyle }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const u = useUnit();
  const z = scene.zoom;
  // Ease into the zoom over the first second, hold, then ease out before the cut.
  const zin = spring({ frame: frame - Math.round(fps * 0.4), fps, config: { damping: 200 }, durationInFrames: fps });
  const zout = interpolate(frame, [scene.durationInFrames - Math.round(fps * 0.6), scene.durationInFrames], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const scale = z ? 1 + (z.scale - 1) * zin * (1 - zout) : 1;
  return (
    <div style={{ borderRadius: (d.brand.radius ?? 18) * u, overflow: 'hidden', boxShadow: `0 ${30 * u}px ${80 * u}px rgba(0,0,0,0.35)`, background: '#000', ...frameStyle }}>
      <div style={{ transform: `scale(${scale})`, transformOrigin: z ? `${z.x * 100}% ${z.y * 100}%` : 'center', width: '100%', height: '100%' }}>
        {scene.footage
          ? <OffthreadVideo src={staticFile(scene.footage)} startFrom={Math.round((scene.footageStartSec ?? 0) * fps)} muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : <AbsoluteFill style={{ background: d.brand.colors.accent }} />}
      </div>
    </div>
  );
};

const Callout: React.FC<{ d: LaunchData; text: string }> = ({ d, text }) => {
  const u = useUnit();
  return (
    <Enter delay={12} style={{ position: 'absolute', insetInlineStart: 60 * u, top: 60 * u }}>
      <div style={{ background: d.brand.colors.accent, color: d.brand.colors.bg, fontWeight: 700, fontSize: 34 * u, padding: `${14 * u}px ${24 * u}px`, borderRadius: 999 }}>{text}</div>
    </Enter>
  );
};

const SceneView: React.FC<{ d: LaunchData; scene: Scene }> = ({ d, scene }) => {
  const u = useUnit();
  const tall = useTall();
  const { colors } = d.brand;
  const pad = 96 * u;
  const onScreen = scene.text ?? scene.voiceText;

  if (scene.type === 'title') {
    return (
      <AbsoluteFill style={{ padding: pad, justifyContent: 'center' }}>
        <Words text={onScreen} size={(tall ? 96 : 110) * u} color={colors.fg} />
      </AbsoluteFill>
    );
  }
  if (scene.type === 'footage') {
    return (
      <AbsoluteFill style={{ padding: pad * 0.6, justifyContent: 'center', alignItems: 'center' }}>
        <Footage d={d} scene={scene} frameStyle={{ width: '100%', aspectRatio: '16 / 10', maxHeight: '100%' }} />
        {scene.callout ? <Callout d={d} text={scene.callout} /> : null}
      </AbsoluteFill>
    );
  }
  if (scene.type === 'feature') {
    return (
      <AbsoluteFill style={{ padding: pad, gap: 56 * u, flexDirection: tall ? 'column' : 'row', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ flex: tall ? '0 0 auto' : '0 0 38%' }}>
          <Enter><div style={{ fontSize: 76 * u, fontWeight: 800, color: colors.fg, lineHeight: 1.05, letterSpacing: '-0.02em' }}>{scene.title ?? onScreen}</div></Enter>
          {scene.body ? <Enter delay={8}><div style={{ fontSize: 38 * u, color: colors.muted ?? colors.fg, marginTop: 24 * u, lineHeight: 1.35 }}>{scene.body}</div></Enter> : null}
        </div>
        {scene.footage ? <Footage d={d} scene={scene} frameStyle={{ flex: 1, width: tall ? '100%' : undefined, aspectRatio: '16 / 10' }} /> : null}
      </AbsoluteFill>
    );
  }
  // cta
  return (
    <AbsoluteFill style={{ padding: pad, justifyContent: 'center', alignItems: 'center', textAlign: 'center', gap: 40 * u }}>
      {d.brand.logo ? <Enter><Img src={staticFile(d.brand.logo)} style={{ height: 120 * u }} /></Enter> : <Enter><div style={{ fontSize: 64 * u, fontWeight: 800, color: colors.fg }}>{d.brand.name}</div></Enter>}
      <Words text={onScreen} size={84 * u} color={colors.fg} />
      {scene.url ? (
        <Enter delay={14}>
          <div style={{ background: colors.accent, color: colors.bg, fontSize: 44 * u, fontWeight: 700, padding: `${22 * u}px ${44 * u}px`, borderRadius: 999 }}>{scene.url}</div>
        </Enter>
      ) : null}
    </AbsoluteFill>
  );
};

// Burned-in captions for muted feeds: the spoken line, split into readable chunks over its duration.
const Captions: React.FC<{ d: LaunchData; scene: Scene }> = ({ d, scene }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const u = useUnit();
  const chunks: string[] = [];
  let cur = '';
  for (const w of scene.voiceText.split(/\s+/)) {
    if (cur && (cur + ' ' + w).length > 42) { chunks.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) chunks.push(cur);
  const total = chunks.reduce((n, c) => n + c.length, 0) || 1;
  const voiceFrames = Math.max(1, Math.round(scene.voiceMs / 1000 * fps));
  let acc = 0;
  let current = '';
  for (const c of chunks) {
    const end = acc + voiceFrames * c.length / total;
    if (frame < end) { current = c; break; }
    acc = end;
  }
  if (!current) return null;
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 70 * u }}>
      <div style={{ background: 'rgba(0,0,0,0.72)', color: '#fff', fontSize: 40 * u, fontWeight: 600, padding: `${10 * u}px ${22 * u}px`, borderRadius: 12 * u, maxWidth: '86%', textAlign: 'center', lineHeight: 1.3 }}>
        {current}
      </div>
    </AbsoluteFill>
  );
};

export const Launch: React.FC<{ data: LaunchData; cut: string }> = ({ data: d, cut }) => {
  const c = d.cuts[cut];
  return (
    <AbsoluteFill style={{ background: d.brand.colors.bg, fontFamily: font(d), direction: d.direction }}>
      {d.music ? <Audio src={staticFile(d.music.file)} volume={d.music.volume ?? 0.12} loop /> : null}
      {c.scenes.map(s => (
        <Sequence key={`${s.line}-${s.from}`} from={s.from} durationInFrames={s.durationInFrames} name={`${s.type}: ${s.line}`}>
          <SceneView d={d} scene={s} />
          <Captions d={d} scene={s} />
          <Audio src={staticFile(`${d.voiceDir}/${s.audio}`)} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

// The opening title, fully drawn: used for the thumbnail and stills.
export const Thumbnail: React.FC<{ data: LaunchData }> = ({ data: d }) => {
  const first = d.cuts.hero.scenes[0];
  const u = Math.min(1920, 1080) / 1080;
  return (
    <AbsoluteFill style={{ background: d.brand.colors.bg, fontFamily: font(d), direction: d.direction, padding: 110 * u, justifyContent: 'center', gap: 36 * u }}>
      <div style={{ fontSize: 40 * u, fontWeight: 700, color: d.brand.colors.accent }}>{d.brand.name}</div>
      <div style={{ fontSize: 120 * u, fontWeight: 800, color: d.brand.colors.fg, lineHeight: 1.05, letterSpacing: '-0.02em', maxWidth: '85%' }}>
        {first?.text ?? first?.voiceText ?? d.brand.name}
      </div>
    </AbsoluteFill>
  );
};
