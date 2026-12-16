// Run with node --test tests/fourier.test.cjs from FourierLab.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../src/fourier.js');
const { analyze, order, reconstruct, at } = globalThis.Fourier;
const tau = 2 * Math.PI;

function near(actual, expected, epsilon = 1e-10) {
  if (!(Math.abs(actual - expected) <= epsilon)) {
    assert.fail('Expected ' + expected + ' ± ' + epsilon + ', got ' + actual);
  }
}

function samples(n, formula) {
  const x = new Float64Array(n), y = new Float64Array(n);
  for (let j = 0; j < n; j++) [x[j], y[j]] = formula(j / n, j);
  return { x, y };
}

// Direct DFT oracle, with neither FFT nor slot wrapping.
function dft({ x, y }, k) {
  let real = 0, imag = 0;
  for (let j = 0; j < x.length; j++) {
    const a = tau * j * k / x.length;
    real += x[j] * Math.cos(a) - y[j] * Math.sin(a);
    imag -= y[j] * Math.cos(a) + x[j] * Math.sin(a);
  }
  return [real / x.length, imag / x.length];
}

// Independent polar-form reference, including arbitrary off-grid times.
function synth(coeffs, t) {
  let x = 0, y = 0;
  for (const { k, amp, phase } of coeffs) {
    x += amp * Math.cos(phase + tau * k * t);
    y += amp * Math.sin(phase + tau * k * t);
  }
  return { x, y };
}

function fixture(n) {
  let state = 23;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  return samples(n, () => [100 * random(), 60 * random() - 70]);
}

test('all signed coefficients match the direct DFT and conserve energy', () => {
  for (const n of [1, 2, 4, 8, 16, 64, 128, 256]) {
    const path = fixture(n);
    const before = structuredClone(path);
    const coeffs = analyze(path);
    assert.deepEqual(path, before);
    assert.equal(coeffs.length, n);
    let inputPower = 0, outputPower = 0;
    for (let i = 0; i < n; i++) {
      const term = coeffs[i];
      const k = 2 * i < n ? i : i - n;
      assert.equal(term.k, k);
      const [a, b] = dft(path, k);
      near(term.re, a);
      near(term.im, b);
      near(term.amp, Math.sqrt(a * a + b * b));
      near(term.amp * Math.cos(term.phase), a);
      near(term.amp * Math.sin(term.phase), b);
      inputPower += (path.x[i] ** 2 + path.y[i] ** 2) / n;
      outputPower += term.amp ** 2;
    }
    near(outputPower, inputPower);
  }
});

test('clockwise SVG circle has only the offset and k = -1', () => {
  const path = samples(128, t => [41 + 25 * Math.cos(tau * t), 13 + 25 * Math.sin(tau * t)]);
  const coeffs = order(analyze(path));
  assert.equal(coeffs[0].k, 0);
  near(coeffs[0].re, 41);
  near(coeffs[0].im, -13);
  assert.equal(coeffs[1].k, -1);
  near(coeffs[1].re, 25);
  near(coeffs[1].im, 0);
  for (const c of coeffs.slice(2)) near(c.amp, 0, 1e-13);
  const point = at(coeffs.slice(0, 2), 0.25);
  near(point.x, 41);
  near(point.y, -38);
});

test('mixed frequencies with independent phases are not forced into conjugate pairs', () => {
  const expected = [
    { k: 0, amp: 1, phase: 0.1 }, { k: 7, amp: 5, phase: -0.9 },
    { k: -7, amp: 2, phase: 0.2 }, { k: -10, amp: 3, phase: -2.1 }
  ];
  const path = samples(64, t => {
    const p = synth(expected, t);
    return [p.x, -p.y];
  });
  const coeffs = analyze(path);
  for (const { k, amp, phase } of expected) {
    const found = coeffs.find(c => c.k === k);
    near(found.amp, amp);
    near(found.phase, phase);
  }
  const sorted = order(coeffs, 'amplitude');
  assert.deepEqual(sorted.slice(0, 4).map(c => c.k), [0, 7, -10, -7]);
  for (const c of sorted.slice(4)) near(c.amp, 0, 1e-13);
});

test('sorting preserves original order and uses a deterministic tie break', () => {
  const coeffs = analyze(samples(8, (_, j) => [j === 0 ? 1 : 0, 0]));
  const before = structuredClone(coeffs);
  const shuffled = coeffs.slice().reverse();
  for (const mode of ['frequency', 'amplitude']) {
    const result = order(shuffled, mode);
    assert.deepEqual(result.map(c => c.k), [0, 1, -1, 2, -2, 3, -3, -4]);
    assert.notEqual(result, shuffled);
    assert.deepEqual(shuffled, before.slice().reverse());
  }
});

test('Nyquist is a single negative rotation between even-grid samples', () => {
  const c = analyze(samples(8, (_, j) => [(-1) ** j, 0]));
  assert.equal(c[4].k, -4);
  near(c[4].re, 1);
  assert.equal(c.some(t => t.k === 4), false);
  const out = reconstruct(c, 16);
  near(out.x[1], 0);
  near(out.y[1], -1);
  near(at(c, 1 / 16).y, -1);
});

test('arbitrary subsets agree with direct sums on and off the denser grid', () => {
  const all = analyze(fixture(64));
  for (const selected of [[], [all[0]], [all[58], all[3], all[32]], order(all).slice(0, 19), all]) {
    const m = 512;
    const out = reconstruct(selected, m);
    assert.ok(out.x instanceof Float64Array && out.y instanceof Float64Array);
    assert.equal(out.x.length, m);
    assert.equal(out.y.length, m);
    for (let j = 0; j < m; j++) {
      const expected = synth(selected, j / m);
      near(out.x[j], expected.x);
      near(out.y[j], expected.y);
    }
    for (const t of [-2.25, -0.1, 0, Math.SQRT2 / 2, 0.999993, 1, 2.875]) {
      const expected = synth(selected, t);
      const actual = at(selected, t);
      near(actual.x, expected.x);
      near(actual.y, expected.y);
    }
    assert.deepEqual(at(selected, 0), at(selected, 1));
  }
});

test('max size and smaller sizes after table reuse reproduce all complex samples', () => {
  for (const n of [16384, 4096, 256, 32, 2, 1]) {
    const path = fixture(n);
    const coeffs = analyze(path);
    for (const stride of [1, 4]) {
      const out = reconstruct(coeffs, stride * n);
      for (let j = 0; j < n; j++) {
        near(out.x[j * stride], path.x[j], 1e-12);
        near(out.y[j * stride], -path.y[j], 1e-12);
      }
    }
    for (const j of [0, n >> 1, n - 1]) {
      const point = at(coeffs, j / n);
      near(point.x, path.x[j], 1e-12);
      near(point.y, -path.y[j], 1e-12);
    }
  }
});

test('reject malformed sizes, coordinates and aliased output', () => {
  for (const n of [0, 3, 15, 32768]) assert.throws(() => analyze(fixture(n)), RangeError);
  for (const m of [0, 3, 131072]) assert.throws(() => reconstruct([], m), RangeError);
  assert.throws(() => analyze({ x: [1, 2], y: [0] }), RangeError);
  assert.throws(() => analyze({ x: [1, 2], y: [NaN, 1] }), RangeError);
  assert.throws(() => reconstruct([{ k: 4, re: 1, im: 1 }], 8), RangeError);
  assert.throws(() => at([], NaN), RangeError);
  assert.throws(() => order([], 'unrecognized'), RangeError);
});
