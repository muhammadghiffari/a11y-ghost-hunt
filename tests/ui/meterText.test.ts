import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { levelLabel, levelSentence } from '../../src/core/level';
import { levelChangeText, meterText } from '../../src/ui/state/meterText';

const level = fc.integer({ min: 0, max: 100 });

describe('meterText and levelChangeText (R4.1 to R4.3)', () => {
  it('writes the value text and the visible sentence of the same level', () => {
    expect(meterText(62)).toEqual({
      valueText: '62 out of 100, Haunted',
      visible: 'Haunting level 62 of 100: Haunted',
      number: '62',
      label: 'Haunted',
    });
    expect(meterText(0).valueText).toBe('0 out of 100, Calm');
    expect(meterText(100).valueText).toBe('100 out of 100, Cursed');
  });

  it('reads out-of-range and fractional levels the way levelSentence does', () => {
    expect(meterText(-3).valueText).toBe('0 out of 100, Calm');
    expect(meterText(Number.NaN).valueText).toBe('0 out of 100, Calm');
    expect(meterText(140).visible).toBe(levelSentence(140));
    expect(meterText(19.5)).toMatchObject({ number: '20', label: 'Restless' });
  });

  it('says how the level moved', () => {
    expect(levelChangeText(62, 31)).toBe('62 to 31');
    expect(levelChangeText(31, 62)).toBe('31 to 62');
    expect(levelChangeText(62, 62)).toBe('No change: 62');
  });

  it('Property 9: Meter text is consistent', () => {
    // Feature: 04-haunted-ui, Property 9
    // Validates: Requirements 4.1, 4.2, 4.3
    fc.assert(
      fc.property(level, level, (n, other) => {
        const text = meterText(n);
        expect(text.valueText.startsWith(`${String(n)} `)).toBe(true);
        expect(text.valueText).toContain(levelLabel(n));
        expect(text.visible).toBe(levelSentence(n));
        // The visible text holds the same number (first) and the same label.
        expect(text.visible.match(/\d+/)?.[0]).toBe(String(n));
        expect(text.visible.indexOf(text.number)).toBe(text.visible.search(/\d/));
        expect(text.visible).toContain(text.label);
        expect(text.label).toBe(levelLabel(n));

        const change = levelChangeText(n, other);
        if (n !== other) {
          expect(change.match(/\d+/g)).toEqual([String(n), String(other)]);
        } else {
          expect(change).toBe(`No change: ${String(n)}`);
        }
      }),
    );
  });
});
