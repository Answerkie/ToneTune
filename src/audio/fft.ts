/**
 * Lightweight in-place radix-2 Cooley-Tukey FFT for power-of-two real signals.
 * Used for offline audio-file analysis and deterministic DSP testing.
 */
export function computeMagnitudeSpectrumDb(
  samples: Float32Array,
  fftSize = 4096,
): Float32Array {
  const n = fftSize;
  const real = new Float32Array(n);
  const imag = new Float32Array(n);

  // Apply Hann window to minimize spectral leakage
  const limit = Math.min(samples.length, n);
  for (let i = 0; i < limit; i++) {
    const window = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
    real[i] = samples[i] * window;
  }

  // Bit-reversal permutation
  let j = 0;
  for (let i = 1; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = real[i];
      real[i] = real[j];
      real[j] = tr;
    }
  }

  // Iterative FFT butterflies
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wLenCos = Math.cos(angle);
    const wLenSin = Math.sin(angle);

    for (let i = 0; i < n; i += len) {
      let wCos = 1;
      let wSin = 0;
      for (let k = 0; k < half; k++) {
        const idx1 = i + k;
        const idx2 = idx1 + half;
        const tReal = real[idx2] * wCos - imag[idx2] * wSin;
        const tImag = real[idx2] * wSin + imag[idx2] * wCos;

        real[idx2] = real[idx1] - tReal;
        imag[idx2] = imag[idx1] - tImag;
        real[idx1] += tReal;
        imag[idx1] += tImag;

        const nextCos = wCos * wLenCos - wSin * wLenSin;
        wSin = wCos * wLenSin + wSin * wLenCos;
        wCos = nextCos;
      }
    }
  }

  const bins = n >> 1;
  const dbSpectrum = new Float32Array(bins);
  // Coherent gain compensation for Hann window (~0.5) * N/2
  const scale = n * 0.25;
  for (let k = 0; k < bins; k++) {
    const mag = Math.hypot(real[k], imag[k]) / scale;
    dbSpectrum[k] = 20 * Math.log10(Math.max(mag, 1e-6));
  }
  return dbSpectrum;
}
