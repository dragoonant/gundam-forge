import { describe, expect, it } from 'vitest';
import { AUDIO_MANIFEST, logEventToSfx } from '../src/audio/audio.ts';
import type { LogEventType } from '../src/engine/types.ts';

describe('Audio Map & Log Event Coverage', () => {
  it('Every core gameplay LogEvent maps to a valid SfxKind in AUDIO_MANIFEST', () => {
    const types: LogEventType[] = [
      'UNIT_DEPLOY',
      'BASE_DEPLOY',
      'COMMAND_PLAY',
      'DRAW',
      'RESOURCE_ADD',
      'PILOT_PAIR',
      'LINK_ACTIVATE',
      'ATTACK_DECLARE',
      'BLOCK_DECLARE',
      'DAMAGE_UNIT',
      'DAMAGE_BASE',
      'SHIELD_BREAK',
      'BURST_TRIGGER',
      'BREACH_DAMAGE',
      'UNIT_DESTROY',
      'BASE_DESTROY',
      'UNIT_RECOVER',
      'BUFF_STAT',
      'PHASE_CHANGE',
    ];
    for (const t of types) {
      const sfx = logEventToSfx({ seq: 1, turn: 1, seat: 0, type: t, message: 'test' });
      expect(sfx).not.toBeNull();
      expect(AUDIO_MANIFEST.sfx[sfx!]).toBeDefined();
    }
  });
});
