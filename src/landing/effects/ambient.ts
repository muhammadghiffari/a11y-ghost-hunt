/**
 * The ambient sound of the landing page (spec 06 Requirement 12): a quiet night wind and a low
 * hum, made by the Web Audio API from generated noise and two sine tones. No audio file is
 * fetched and nothing recorded is played. It is loaded by import() only after the visitor turns
 * the sound on, and the AudioContext it plays into is created in that click (the hook), so the
 * browser's autoplay rules and the page agree: nothing plays before the visitor asks for it.
 *
 * Quiet by construction: the whole mix goes through one master gain of AMBIENT_LEVEL, which
 * fades in over FADE_IN_S, so there is no sudden onset; tests/e2e/landing-effects.spec.ts
 * measures the peak and the RMS of what reaches the speakers.
 */

/** The master gain at full level: about -24 dB, so the mix stays far below full scale. */
export const AMBIENT_LEVEL = 0.06;
const FADE_IN_S = 2.5;
const FADE_OUT_S = 0.5;
const HIDE_FADE_S = 0.25;
const NOISE_SECONDS = 4;

export interface Ambient {
  /** Fades out and suspends the context (the tab is hidden). */
  pause(): void;
  /** Resumes the context and fades back in (the tab is visible again). */
  resume(): void;
  /** Fades out and closes the context for good. */
  stop(): void;
}

/** A small seeded generator, so the wind is the same noise on every visit. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

/** Brown-ish noise (leaky integrated white noise), normalised to a peak of 1, looped. */
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * NOISE_SECONDS);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const random = seeded(1031);
  let level = 0;
  let peak = 0;
  for (let i = 0; i < length; i += 1) {
    level = 0.985 * level + (random() * 2 - 1) * 0.15;
    data[i] = level;
    peak = Math.max(peak, Math.abs(level));
  }
  if (peak > 0) for (let i = 0; i < length; i += 1) data[i] = (data[i] ?? 0) / peak;
  // Fade the loop's seam over 50 ms so the loop point does not click.
  const seam = Math.min(length, Math.floor(ctx.sampleRate * 0.05));
  for (let i = 0; i < seam; i += 1) {
    const t = i / seam;
    const end = length - seam + i;
    data[end] = (data[end] ?? 0) * (1 - t) + (data[i] ?? 0) * t;
  }
  return buffer;
}

function lfo(ctx: BaseAudioContext, hz: number, depth: number, target: AudioParam): OscillatorNode {
  const osc = ctx.createOscillator();
  osc.frequency.value = hz;
  const amount = ctx.createGain();
  amount.gain.value = depth;
  osc.connect(amount);
  amount.connect(target);
  return osc;
}

export interface AmbientGraph {
  master: GainNode;
  sources: AudioScheduledSourceNode[];
}

/**
 * Builds the mix into `out` and starts it at `when`: wind (filtered noise whose band and
 * strength drift slowly, in cycles of 9 to 16 seconds) and a hum (55 Hz and its fifth, through a
 * low-pass). The page plays it through startAmbient.
 */
export function buildAmbient(ctx: BaseAudioContext, out: AudioNode, when: number): AmbientGraph {
  const master = ctx.createGain();
  master.gain.setValueAtTime(0, when);
  master.gain.linearRampToValueAtTime(AMBIENT_LEVEL, when + FADE_IN_S);
  master.connect(out);

  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer(ctx);
  noise.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 420;
  band.Q.value = 0.8;
  const wind = ctx.createGain();
  wind.gain.value = 0.55;
  noise.connect(band);
  band.connect(wind);
  wind.connect(master);

  const hum = ctx.createGain();
  hum.gain.value = 0.12;
  const low = ctx.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 300;
  hum.connect(low);
  low.connect(master);
  const tones = [55, 82.41].map((hz) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = hz;
    osc.connect(hum);
    return osc;
  });

  const sources: AudioScheduledSourceNode[] = [
    noise,
    ...tones,
    lfo(ctx, 1 / 16, 160, band.frequency),
    lfo(ctx, 1 / 9, 0.25, wind.gain),
  ];
  for (const source of sources) source.start(when);
  return { master, sources };
}

/** Starts the mix in a context the caller created in the visitor's click. */
export function startAmbient(ctx: AudioContext): Ambient {
  const graph = buildAmbient(ctx, ctx.destination, ctx.currentTime);
  let stopped = false;

  const fadeTo = (value: number, seconds: number): void => {
    const now = ctx.currentTime;
    const gain = graph.master.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(value, now + seconds);
  };

  return {
    pause() {
      if (stopped || ctx.state !== 'running') return;
      fadeTo(0, HIDE_FADE_S);
      window.setTimeout(() => {
        if (!stopped && document.visibilityState === 'hidden') void ctx.suspend();
      }, HIDE_FADE_S * 1000);
    },
    resume() {
      if (stopped) return;
      void ctx.resume().then(() => {
        if (!stopped) fadeTo(AMBIENT_LEVEL, FADE_IN_S);
      });
    },
    stop() {
      if (stopped) return;
      stopped = true;
      if (ctx.state !== 'running') {
        void ctx.close();
        return;
      }
      fadeTo(0, FADE_OUT_S);
      window.setTimeout(() => {
        for (const source of graph.sources) source.stop();
        void ctx.close();
      }, FADE_OUT_S * 1000);
    },
  };
}
