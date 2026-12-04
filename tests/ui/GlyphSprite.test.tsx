// @vitest-environment jsdom
// Validates: Requirements 2.2 (spec 04, task 6.1)
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SPECIES } from '../../src/core/constants';
import { Glyph } from '../../src/ui/glyphs/Glyph';
import { GlyphSprite } from '../../src/ui/glyphs/GlyphSprite';
import { glyphId } from '../../src/ui/glyphs/glyphId';
import { GLYPH_SHAPES, type GlyphShape } from '../../src/ui/glyphs/glyphShapes';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

describe('GlyphSprite and Glyph', () => {
  it('has one 32 by 32 symbol per species, in SPECIES order, hidden from assistive technology', () => {
    act(() => {
      root.render(<GlyphSprite />);
    });
    const sprite = container.querySelector('svg.glyph-sprite');
    expect(sprite?.getAttribute('aria-hidden')).toBe('true');
    const symbols = [...container.querySelectorAll('symbol')];
    expect(symbols.map((s) => s.id)).toEqual(SPECIES.map(glyphId));
    for (const symbol of symbols) {
      expect(symbol.getAttribute('viewBox')).toBe('0 0 32 32');
      expect(symbol.querySelectorAll('path, rect, circle').length).toBeGreaterThan(1);
    }
    expect(new Set(symbols.map((s) => s.innerHTML)).size).toBe(SPECIES.length); // all different
  });

  it('draws in currentColor only, so a glyph follows the text color and forced colors', () => {
    act(() => {
      root.render(<GlyphSprite />);
    });
    const colors = [...container.querySelectorAll('symbol *')].flatMap((el) =>
      ['fill', 'stroke'].map((attr) => el.getAttribute(attr)).filter((v) => v !== null),
    );
    expect(new Set(colors)).toEqual(new Set(['none', 'currentColor']));
  });

  it('draws each symbol from glyphShapes.ts, the shapes the extension Overlay draws too', () => {
    act(() => {
      root.render(<GlyphSprite />);
    });
    /** [element, geometry] in drawing order; a cut is its group of shapes. */
    const expected = (shapes: readonly GlyphShape[]): string[] =>
      shapes.flatMap((shape): string[] => {
        switch (shape.kind) {
          case 'line':
          case 'solid':
            return [`path ${shape.d}`];
          case 'dot':
            return [`circle ${String(shape.cx)},${String(shape.cy)},${String(shape.r)}`];
          case 'box':
            return [`rect ${String(shape.x)},${String(shape.y)},${String(shape.width)}`];
          case 'cut':
            return [`g url(#glyph-doppelganger-cut)`, ...expected(shape.shapes)];
        }
      });
    const drawn = (el: Element): string[] =>
      [...el.children].flatMap((child) => {
        const a = (name: string): string => child.getAttribute(name) ?? '';
        if (child.localName === 'path') return [`path ${a('d')}`];
        if (child.localName === 'circle') return [`circle ${a('cx')},${a('cy')},${a('r')}`];
        if (child.localName === 'rect') return [`rect ${a('x')},${a('y')},${a('width')}`];
        return [`g ${a('mask')}`, ...drawn(child)];
      });
    for (const species of SPECIES) {
      const symbol = container.querySelector(`#${glyphId(species)}`);
      expect(symbol === null ? [] : drawn(symbol), species).toEqual(
        expected(GLYPH_SHAPES[species]),
      );
    }
    // The one cut's mask hides the shapes behind where its path is, 4 units wide.
    const mask = container.querySelector('mask#glyph-doppelganger-cut path');
    expect(mask?.getAttribute('stroke-width')).toBe('4');
  });

  it('Glyph points at its species symbol and is decorative', () => {
    act(() => {
      root.render(<Glyph species="Doppelganger" className="extra" />);
    });
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('class')).toBe('glyph extra');
    expect(svg?.querySelector('use')?.getAttribute('href')).toBe('#glyph-doppelganger');
  });
});
