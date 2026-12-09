import React from 'react';
import { Composition, Still } from 'remotion';
import data from './data.json';
import { Launch, Thumbnail } from './Launch';
import type { LaunchData } from './types';

const d = data as unknown as LaunchData;

// Hero at 16:9; every cut in launch.json at 1:1 and 9:16; one thumbnail still.
const SIZES = {
  '16x9': { width: 1920, height: 1080 },
  '1x1': { width: 1080, height: 1080 },
  '9x16': { width: 1080, height: 1920 },
} as const;

export const RemotionRoot: React.FC = () => {
  // src/data.json is written by `npm run prepare-data -- --market <market>`; nothing to show before that.
  if (!d.cuts?.hero) return null;
  const comps: { id: string; cut: string; size: keyof typeof SIZES }[] = [{ id: 'hero-16x9', cut: 'hero', size: '16x9' }];
  for (const cut of Object.keys(d.cuts)) {
    if (cut === 'hero') continue;
    comps.push({ id: `${cut}-1x1`, cut, size: '1x1' }, { id: `${cut}-9x16`, cut, size: '9x16' });
  }
  return (
    <>
      {comps.map(c => (
        <Composition
          key={c.id}
          id={c.id}
          component={Launch}
          durationInFrames={d.cuts[c.cut].durationInFrames}
          fps={d.fps}
          {...SIZES[c.size]}
          defaultProps={{ data: d, cut: c.cut }}
        />
      ))}
      <Still id="thumbnail" component={Thumbnail} {...SIZES['16x9']} defaultProps={{ data: d }} />
    </>
  );
};
