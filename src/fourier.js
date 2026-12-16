// Complex Fourier series on a unit period. Only analyze() accepts SVG coordinates.
(() => {
  'use strict';
  const TAU = 2 * Math.PI;
  let size = 0, cos, sin;

  function checkSize(n, limit) {
    if (!Number.isInteger(n) || n < 1 || n > limit || (n & (n - 1))) {
      throw new RangeError('点数必须是 2 的整数次幂，且不超过 ' + limit + '。');
    }
  }

  // Unscaled radix-2 FFT. Reuse the largest table for smaller transforms.
  function transform(x, y, sign) {
    const n = x.length;
    if (n > size) {
      size = n;
      cos = new Float64Array(n / 2);
      sin = new Float64Array(n / 2);
      for (let i = 0; i < cos.length; i++) {
        cos[i] = Math.cos(TAU * i / n);
        sin[i] = Math.sin(TAU * i / n);
      }
      if (n >= 4) cos[n / 4] = 0;
    }

    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      while (j & bit) {
        j ^= bit;
        bit >>= 1;
      }
      j ^= bit;
      if (i < j) {
        const a = x[i], b = y[i];
        x[i] = x[j]; y[i] = y[j];
        x[j] = a; y[j] = b;
      }
    }
    for (let width = 2; width <= n; width *= 2) {
      const half = width / 2, stride = size / width;
      for (let start = 0; start < n; start += width) {
        for (let i = start, p = 0; i < start + half; i++, p += stride) {
          const j = i + half, c = cos[p], s = sign * sin[p];
          const a = x[j] * c - y[j] * s;
          const b = x[j] * s + y[j] * c;
          x[j] = x[i] - a; y[j] = y[i] - b;
          x[i] += a; y[i] += b;
        }
      }
    }
  }

  // c_k = (1/N) sum_j (x_j - i y_svg,j) exp(-2 pi i k j/N).
  function analyze({ x, y }) {
    const n = x.length;
    checkSize(n, 16384);
    if (y.length !== n) throw new RangeError('横、纵坐标的采样点数必须相同。');
    const a = new Float64Array(n), b = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      if (!Number.isFinite(x[i]) || !Number.isFinite(y[i])) {
        throw new RangeError('采样点含有无效坐标。');
      }
      a[i] = x[i] / n;
      b[i] = -y[i] / n;
    }
    transform(a, b, -1);
    return Array.from({ length: n }, (_, i) => {
      // Complex signals need both signs independently. Keep Nyquist only at -N/2.
      const k = i < n / 2 ? i : i - n;
      const re = a[i] + 0, im = b[i] + 0; // normalize negative zero before atan2
      const amp = Math.hypot(re, im);
      if (!Number.isFinite(amp)) throw new RangeError('轮廓坐标过大，请先缩小图形。');
      return { k, re, im, amp, phase: amp ? Math.atan2(im, re) : 0 };
    });
  }

  function order(coeffs, mode = 'amplitude') {
    if (mode !== 'amplitude' && mode !== 'frequency') {
      throw new RangeError('请选择按幅值或频率排序。');
    }
    return coeffs.slice().sort((a, b) => {
      if (mode === 'amplitude' && a.k && b.k && a.amp !== b.amp) {
        return b.amp - a.amp;
      }
      return Math.abs(a.k) - Math.abs(b.k) || b.k - a.k;
    });
  }

  function reconstruct(selected, m) {
    checkSize(m, 65536);
    const x = new Float64Array(m), y = new Float64Array(m);
    for (const { k, re, im } of selected) {
      if (!Number.isInteger(k) || k < -m / 2 || k >= m / 2) {
        throw new RangeError('重建点数不足，无法容纳所选频率。');
      }
      // Pad between the two signs so -1 stays one revolution backwards.
      const i = k < 0 ? m + k : k;
      x[i] += re; y[i] += im;
    }
    transform(x, y, 1);
    return { x, y };
  }

  // Evaluate the same sum off-grid. Compensated sums preserve small contributions.
  function at(selected, t) {
    if (!Number.isFinite(t)) throw new RangeError('时间参数无效。');
    const u = t % 1;
    let x = 0, y = 0, ex = 0, ey = 0;
    for (const { k, re, im } of selected) {
      const turns = k * u;
      const angle = TAU * (turns - Math.round(turns));
      const c = Math.cos(angle), s = Math.sin(angle);
      const dx = re * c - im * s - ex, dy = re * s + im * c - ey;
      const nx = x + dx, ny = y + dy;
      ex = (nx - x) - dx; ey = (ny - y) - dy;
      x = nx; y = ny;
    }
    return { x, y };
  }

  globalThis.Fourier = Object.freeze({ analyze, order, reconstruct, at });
})();
