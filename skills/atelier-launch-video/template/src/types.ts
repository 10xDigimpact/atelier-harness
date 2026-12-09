export type SceneType = 'title' | 'footage' | 'feature' | 'cta';

export type Scene = {
  line: string;
  type: SceneType;
  text?: string;          // on-screen words; defaults to the spoken line
  title?: string;         // feature scenes
  body?: string;
  footage?: string;       // file in public/, e.g. footage/close.mp4
  footageStartSec?: number;
  zoom?: { scale: number; x: number; y: number }; // zoom into a point of the footage (0..1)
  callout?: string;
  url?: string;           // cta
  from: number;
  durationInFrames: number;
  audio: string;
  voiceText: string;
  voiceMs: number;
};

export type Cut = { scenes: Scene[]; durationInFrames: number; warning?: string | null };

export type LaunchData = {
  market: string;
  fps: number;
  direction: 'ltr' | 'rtl';
  language: string;
  voiceDir: string;
  music: { file: string; volume?: number } | null;
  brand: {
    name: string;
    colors: { bg: string; fg: string; accent: string; muted?: string };
    font?: string;
    arabicFont?: string;
    logo?: string;
    radius?: number;
  };
  cuts: Record<string, Cut>;
};
