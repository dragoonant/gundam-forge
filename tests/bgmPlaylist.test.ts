import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ARRANGED_BGM_TRACKS } from '../src/audio/bgmManifest.ts';
import { soundDirector } from '../src/audio/audio.ts';

describe('Arranged Gundam BGM 8-track playlist & seamless crossfade state', () => {
  it('ships all 8 ~1-minute arranged tracks on disk with valid hashes and requested inspirations', () => {
    expect(ARRANGED_BGM_TRACKS).toHaveLength(8);

    const inspirations = ARRANGED_BGM_TRACKS.map(t => t.inspiredBy.toLowerCase()).join(' | ');
    expect(inspirations).toContain('just communication');
    expect(inspirations).toContain('tracer');
    expect(inspirations).toContain('tobe! gundam');
    expect(inspirations).toContain('plazma');

    for (const track of ARRANGED_BGM_TRACKS) {
      expect(track.url).toMatch(/^\.\/audio\/music\/arranged\/.+\.mp3\?v=[a-f0-9]{8}$/);
      expect(track.durationSec).toBeGreaterThanOrEqual(55);
      expect(track.durationSec).toBeLessThanOrEqual(63);
      expect(track.bpm).toBeGreaterThanOrEqual(120);
      expect(track.bpm).toBeLessThanOrEqual(142);

      const rel = track.url.split('?')[0].replace(/^\.\//, '');
      const fullPath = path.resolve('public', rel);
      expect(fs.existsSync(fullPath), `Missing MP3 file: ${fullPath}`).toBe(true);
      expect(fs.statSync(fullPath).size).toBeGreaterThan(400_000);
    }
  });

  it('cycles seamlessly across all 8 tracks and switches between blend, loop, and classic modes', () => {
    soundDirector.configureBgm('blend', 'just-communication');
    expect(soundDirector.getBgmSnapshot().mode).toBe('blend');
    expect(soundDirector.getBgmSnapshot().currentTrackId).toBe('just-communication');

    soundDirector.nextBgmTrack();
    expect(soundDirector.getBgmSnapshot().currentTrackId).toBe('tracer');

    soundDirector.prevBgmTrack();
    expect(soundDirector.getBgmSnapshot().currentTrackId).toBe('just-communication');

    soundDirector.selectBgmTrack('plazma');
    expect(soundDirector.getBgmSnapshot().currentTrackId).toBe('plazma');

    soundDirector.configureBgm('loop', 'plazma');
    expect(soundDirector.getBgmSnapshot().mode).toBe('loop');

    soundDirector.configureBgm('classic');
    expect(soundDirector.getBgmSnapshot().mode).toBe('classic');

    // Selecting an arranged track automatically leaves classic mode back into blend
    soundDirector.selectBgmTrack('tobe-gundam');
    expect(soundDirector.getBgmSnapshot().mode).toBe('blend');
    expect(soundDirector.getBgmSnapshot().currentTrackId).toBe('tobe-gundam');
  });
});
