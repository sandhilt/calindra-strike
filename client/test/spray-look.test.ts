import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  NEON_CORE_ERODE_PX, NEON_GLOW_BLUR_PX, NEON_HALO_MARGIN_PX, RAINBOW_PAINT, RAINBOW_STOPS, SHEEN_ALPHA, addRainbowStops, drawSprayShape, erosionOffsets,
  isRainbowPaint, paintNeonSpray, paintRainbowSpray, rainbowColors, sheenStops,
} from '../src/game/render/spray-look.ts';

describe('rainbow spray paint', () => {
  it('only the rainbow marker is rainbow paint, never a player colour', () => {
    assert.equal(isRainbowPaint(RAINBOW_PAINT), true);
    assert.equal(isRainbowPaint('#9b9b94'), false);
  });

  it('runs red to violet, evenly, and the two ends differ', () => {
    const colors = rainbowColors(RAINBOW_STOPS);
    assert.equal(colors.length, RAINBOW_STOPS);
    assert.equal(colors[0], 'hsl(0 100% 60%)');
    assert.equal(colors[4], 'hsl(150 100% 60%)');
    assert.equal(colors[RAINBOW_STOPS - 1], 'hsl(300 100% 60%)');
    assert.equal(new Set(colors).size, RAINBOW_STOPS);
  });

  it('paints neon bands: full saturation and a lit lightness, never the dim 50% of a paint swatch', () => {
    for (const color of rainbowColors()) {
      const match = /^hsl\((\d+(?:\.\d+)?) 100% (\d+)%\)$/.exec(color);
      assert.ok(match, color);
      assert.ok(Number(match[2]) >= 55 && Number(match[2]) <= 70, color);
    }
  });

  it('spreads the stops across the gradient from 0 to 1 in order', () => {
    const stops: [number, string][] = [];
    addRainbowStops({ addColorStop: (offset, color) => stops.push([offset, color]) }, 3);
    assert.deepEqual(stops, [[0, 'hsl(0 100% 60%)'], [0.5, 'hsl(150 100% 60%)'], [1, 'hsl(300 100% 60%)']]);
  });

  it('erodes with eight neighbours at the set distance, all different', () => {
    const offsets = erosionOffsets(NEON_CORE_ERODE_PX);
    assert.equal(offsets.length, 8);
    for (const [dx, dy] of offsets) assert.ok(Math.abs(Math.hypot(dx, dy) - NEON_CORE_ERODE_PX) < 1e-9);
    assert.equal(new Set(offsets.map(([dx, dy]) => `${dx.toFixed(3)},${dy.toFixed(3)}`)).size, 8);
  });

  it('the gloss is a diagonal band: transparent at the edges, one white peak in the middle', () => {
    const stops = sheenStops();
    assert.equal(stops.length, 3);
    const [[a, colorA], [b, colorB], [c, colorC]] = stops;
    assert.ok(0 <= a && a < b && b < c && c <= 1);
    assert.equal(colorA, 'rgba(255, 255, 255, 0)');
    assert.equal(colorB, `rgba(255, 255, 255, ${SHEEN_ALPHA})`);
    assert.equal(colorC, 'rgba(255, 255, 255, 0)');
  });
});

describe('spray painters', () => {
  type Call = [string, ...unknown[]];
  function recorder(filter?: string): { g: CanvasRenderingContext2D; calls: Call[] } {
    const calls: Call[] = [];
    const g = new Proxy<Record<string, unknown>>({ filter }, {
      get: (target, key: string) => {
        if (key in target) return target[key];
        if (key === 'createLinearGradient') {
          return (...args: unknown[]) => {
            calls.push([key, ...args]);
            return { addColorStop: (...stop: unknown[]) => calls.push(['addColorStop', ...stop]) };
          };
        }
        return (...args: unknown[]) => { calls.push([key, ...args]); };
      },
      set: (target, key: string, value) => {
        target[key] = value;
        calls.push([`set ${key}`, value]);
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;
    return { g, calls };
  }

  it('without the Eitri mark it fills a disc in the middle of the texture', () => {
    const { g, calls } = recorder();
    drawSprayShape(g, null, 256, '#ff0000');
    const arc = calls.find(([name]) => name === 'arc');
    assert.deepEqual(arc, ['arc', 128, 128, 120, 0, Math.PI * 2]);
    assert.ok(calls.some(([name]) => name === 'fill'));
  });

  it('with the Eitri mark it draws it centred, then keeps only its shape in the fill', () => {
    const { g, calls } = recorder();
    const image = { naturalWidth: 512, naturalHeight: 256 } as HTMLImageElement;
    drawSprayShape(g, image, 256, '#00ff00');
    const draw = calls.find(([name]) => name === 'drawImage');
    assert.deepEqual(draw, ['drawImage', image, 0, 64, 256, 128]);
    const sourceIn = calls.findIndex(([name, value]) => name === 'set globalCompositeOperation' && value === 'source-in');
    const fill = calls.findIndex(([name]) => name === 'fillRect');
    assert.ok(sourceIn > -1 && sourceIn < fill);
  });

  for (const filter of ['none', undefined]) {
    it(`paints the neon spray with ${filter ? 'canvas filters' : 'shadowBlur'}`, (t) => {
      const shape = recorder();
      const core = recorder();
      const { g, calls } = recorder(filter);
      const shapeCanvas = { getContext: () => shape.g };
      const coreCanvas = { getContext: () => core.g };
      const canvases = [shapeCanvas, coreCanvas];
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: { createElement: () => canvases.shift() },
      });
      t.after(() => Reflect.deleteProperty(globalThis, 'document'));

      if (filter) {
        paintRainbowSpray(g, null, 256);
        assert.ok(shape.calls.some(([name, x, y]) => name === 'translate' && x === NEON_HALO_MARGIN_PX && y === NEON_HALO_MARGIN_PX));
        const inner = 256 - 2 * NEON_HALO_MARGIN_PX;
        assert.ok(shape.calls.some(([name, , , radius]) => name === 'arc' && radius === 120 * (inner / 256)));
        assert.equal(shape.calls.filter(([name]) => name === 'addColorStop').length, RAINBOW_STOPS);
      } else {
        canvases.shift();
        paintNeonSpray(g, shapeCanvas as unknown as HTMLCanvasElement, 256);
      }
      const draws = calls.filter(([name]) => name === 'drawImage');
      assert.deepEqual(draws.map(([, canvas]) => canvas), [shapeCanvas, shapeCanvas, shapeCanvas, shapeCanvas, coreCanvas]);
      assert.deepEqual(calls.filter(([name, value]) => name === 'set filter' && value !== 'none').map(([, value]) => value),
        filter ? [...NEON_GLOW_BLUR_PX.map((px) => `blur(${px}px)`), 'blur(2px)'] : []);
      assert.deepEqual(calls.filter(([name, value]) => name === 'set shadowBlur' && value !== 0).map(([, value]) => value),
        filter ? [] : [16, 16, 16]);
      assert.equal(core.calls.filter(([name, value]) => name === 'set globalCompositeOperation' && value === 'destination-in').length, 8);
      assert.equal(calls.filter(([name]) => name === 'addColorStop').length, 3);
      assert.equal(g.filter, filter);
      assert.equal(g.shadowBlur, 0);
      assert.equal(g.globalAlpha, 1);
      assert.equal(g.globalCompositeOperation, 'source-over');
    });
  }
});
