/**
 * Web Audio DJ Mixing Engine for Dual Vinyl Pro Mixer
 * Provides per-deck 3-Band Isolator EQ, Resonant Sweep Filter,
 * Tempo/BPM-aware FX (Echo, Reverb, Flanger, Lo-Fi Crush),
 * Equal-Power / Linear / Scratch-Cut Crossfader curves,
 * Live VU/Spectrum analysis, BPM/Waveform detection, and 8-Pad DJ Sampler.
 */

export type CrossfaderCurve = 'smooth' | 'linear' | 'cut';
export type DjFxType = 'echo' | 'reverb' | 'flanger' | 'crush';
export type SamplerPadId =
  | 'airhorn'
  | 'siren'
  | 'subdrop'
  | 'kick'
  | 'clap'
  | 'hihat'
  | 'riser'
  | 'scratch';

export interface DeckEqState {
  low: number; // -1 to +1 (0 = unity)
  mid: number;
  high: number;
  killLow: boolean;
  killMid: boolean;
  killHigh: boolean;
}

export interface DeckFxState {
  type: DjFxType;
  enabled: boolean;
  wet: number; // 0 to 1
  param: number; // 0 to 1 (delay time / flanger speed / crush amount)
}

export const DEFAULT_DECK_EQ: DeckEqState = {
  low: 0,
  mid: 0,
  high: 0,
  killLow: false,
  killMid: false,
  killHigh: false,
};

export const DEFAULT_DECK_FX: DeckFxState = {
  type: 'echo',
  enabled: false,
  wet: 0.45,
  param: 0.5,
};

export function computeCrossfadeGains(
  cf: number,
  curve: CrossfaderCurve
): { gainA: number; gainB: number } {
  // Normalize [-1, 1] -> [0, 1]
  const t = Math.max(0, Math.min(1, (cf + 1) / 2));

  if (curve === 'linear') {
    return {
      gainA: cf <= 0 ? 1 : Math.max(0, 1 - cf),
      gainB: cf >= 0 ? 1 : Math.max(0, 1 + cf),
    };
  }

  if (curve === 'cut') {
    // Sharp scratch cut: both stay near 100% until extreme edges
    const gainA = cf > 0.75 ? Math.max(0, (1 - cf) / 0.25) : 1;
    const gainB = cf < -0.75 ? Math.max(0, (1 + cf) / 0.25) : 1;
    return { gainA, gainB };
  }

  // 'smooth' — Equal-power cosine/sine crossfade
  return {
    gainA: Math.cos(t * 0.5 * Math.PI),
    gainB: Math.sin(t * 0.5 * Math.PI),
  };
}

let sharedCtx: AudioContext | null = null;
let sharedMasterGain: GainNode | null = null;
let sharedMasterAnalyser: AnalyserNode | null = null;
const connectedElements = new WeakMap<HTMLAudioElement, DjDeckChain>();

export function getDjAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    sharedCtx = new AudioCtx();
    sharedMasterGain = sharedCtx.createGain();
    sharedMasterGain.gain.value = 1;
    sharedMasterAnalyser = sharedCtx.createAnalyser();
    sharedMasterAnalyser.fftSize = 256;
    sharedMasterAnalyser.smoothingTimeConstant = 0.75;
    sharedMasterGain.connect(sharedMasterAnalyser);
    sharedMasterAnalyser.connect(sharedCtx.destination);
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function setMasterOutputGain(gain: number): void {
  const ctx = getDjAudioContext();
  if (!ctx || !sharedMasterGain) return;
  sharedMasterGain.gain.setTargetAtTime(Math.max(0, Math.min(1.2, gain)), ctx.currentTime, 0.02);
}

export function getMasterVuLevel(): number {
  if (!sharedMasterAnalyser) return 0;
  const buf = new Uint8Array(sharedMasterAnalyser.frequencyBinCount);
  sharedMasterAnalyser.getByteTimeDomainData(buf);
  let peak = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = Math.abs(buf[i] - 128) / 128;
    if (v > peak) peak = v;
  }
  return Math.min(1, peak * 1.4);
}

function createReverbImpulse(ctx: AudioContext, duration = 2.0, decay = 2.4): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * duration);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

function createCrushCurve(amount: number): Float32Array<ArrayBuffer> {
  const steps = Math.max(2, Math.round(32 - amount * 28));
  const samples = 256;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.round(x * steps) / steps;
  }
  return curve;
}

export class DjDeckChain {
  private ctx: AudioContext;
  private trimNode: GainNode;
  private lowEq: BiquadFilterNode;
  private midEq: BiquadFilterNode;
  private highEq: BiquadFilterNode;
  private filterNode: BiquadFilterNode;

  // FX bus
  private dryGain: GainNode;
  private wetGain: GainNode;
  private delayNode: DelayNode;
  private delayFeedback: GainNode;
  private reverbNode: ConvolverNode;
  private flangerDelay: DelayNode;
  private flangerFeedback: GainNode;
  private flangerLfo: OscillatorNode;
  private flangerLfoGain: GainNode;
  private crushShaper: WaveShaperNode;
  private fxSum: GainNode;

  private outputGain: GainNode;
  private analyser: AnalyserNode;
  private freqBuf: Uint8Array<ArrayBuffer>;
  private timeBuf: Uint8Array<ArrayBuffer>;

  private currentFxType: DjFxType = 'echo';

  constructor(audioEl: HTMLAudioElement) {
    const ctx = getDjAudioContext();
    if (!ctx || !sharedMasterGain) {
      throw new Error('Web Audio API unavailable');
    }
    this.ctx = ctx;

    const source = ctx.createMediaElementSource(audioEl);
    this.trimNode = ctx.createGain();

    // 3-band isolator EQ
    this.lowEq = ctx.createBiquadFilter();
    this.lowEq.type = 'lowshelf';
    this.lowEq.frequency.value = 320;

    this.midEq = ctx.createBiquadFilter();
    this.midEq.type = 'peaking';
    this.midEq.frequency.value = 1000;
    this.midEq.Q.value = 0.7;

    this.highEq = ctx.createBiquadFilter();
    this.highEq.type = 'highshelf';
    this.highEq.frequency.value = 3200;

    // Resonant DJ sweep filter
    this.filterNode = ctx.createBiquadFilter();
    this.filterNode.type = 'lowpass';
    this.filterNode.frequency.value = 20000;
    this.filterNode.Q.value = 1.0;

    // FX nodes
    this.dryGain = ctx.createGain();
    this.wetGain = ctx.createGain();
    this.wetGain.gain.value = 0;
    this.fxSum = ctx.createGain();

    // Echo
    this.delayNode = ctx.createDelay(2.0);
    this.delayNode.delayTime.value = 0.375;
    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.42;
    this.delayNode.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);

    // Reverb
    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = createReverbImpulse(ctx, 2.2, 2.5);

    // Flanger
    this.flangerDelay = ctx.createDelay(0.05);
    this.flangerDelay.delayTime.value = 0.005;
    this.flangerFeedback = ctx.createGain();
    this.flangerFeedback.gain.value = 0.55;
    this.flangerDelay.connect(this.flangerFeedback);
    this.flangerFeedback.connect(this.flangerDelay);
    this.flangerLfo = ctx.createOscillator();
    this.flangerLfo.frequency.value = 0.35;
    this.flangerLfoGain = ctx.createGain();
    this.flangerLfoGain.gain.value = 0.0025;
    this.flangerLfo.connect(this.flangerLfoGain);
    this.flangerLfoGain.connect(this.flangerDelay.delayTime);
    this.flangerLfo.start();

    // Bitcrusher / Lo-Fi
    this.crushShaper = ctx.createWaveShaper();
    this.crushShaper.curve = createCrushCurve(0.5);

    // Output + Analyser
    this.outputGain = ctx.createGain();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.analyser.smoothingTimeConstant = 0.72;
    this.freqBuf = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    this.timeBuf = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

    // Core chain wiring
    source
      .connect(this.trimNode)
      .connect(this.lowEq)
      .connect(this.midEq)
      .connect(this.highEq)
      .connect(this.filterNode);

    // Dry path
    this.filterNode.connect(this.dryGain);
    this.dryGain.connect(this.fxSum);

    // Default FX path (Echo)
    this.filterNode.connect(this.delayNode);
    this.delayNode.connect(this.wetGain);
    this.wetGain.connect(this.fxSum);

    this.fxSum.connect(this.outputGain);
    this.outputGain.connect(this.analyser);
    this.analyser.connect(sharedMasterGain);
  }

  static attach(audioEl: HTMLAudioElement): DjDeckChain | null {
    const existing = connectedElements.get(audioEl);
    if (existing) return existing;
    try {
      const chain = new DjDeckChain(audioEl);
      connectedElements.set(audioEl, chain);
      return chain;
    } catch {
      return null;
    }
  }

  setTrim(trim: number): void {
    this.trimNode.gain.setTargetAtTime(Math.max(0.2, Math.min(2.0, trim)), this.ctx.currentTime, 0.02);
  }

  setEq(eq: DeckEqState): void {
    const t = this.ctx.currentTime;
    const mapDb = (v: number, killed: boolean) => {
      if (killed) return -45;
      if (v <= 0) return v * 36; // -1 -> -36dB
      return v * 8; // +1 -> +8dB
    };
    this.lowEq.gain.setTargetAtTime(mapDb(eq.low, eq.killLow), t, 0.02);
    this.midEq.gain.setTargetAtTime(mapDb(eq.mid, eq.killMid), t, 0.02);
    this.highEq.gain.setTargetAtTime(mapDb(eq.high, eq.killHigh), t, 0.02);
  }

  setFilter(knob: number): void {
    const t = this.ctx.currentTime;
    if (Math.abs(knob) < 0.03) {
      this.filterNode.type = 'lowpass';
      this.filterNode.Q.setTargetAtTime(0.7, t, 0.02);
      this.filterNode.frequency.setTargetAtTime(20000, t, 0.02);
      return;
    }
    this.filterNode.Q.setTargetAtTime(3.2, t, 0.02);
    if (knob < 0) {
      this.filterNode.type = 'lowpass';
      // -1 -> 80Hz, 0 -> 20000Hz
      const freq = 20000 * Math.pow(80 / 20000, -knob);
      this.filterNode.frequency.setTargetAtTime(Math.max(60, Math.min(20000, freq)), t, 0.02);
    } else {
      this.filterNode.type = 'highpass';
      // 0 -> 20Hz, +1 -> 6500Hz
      const freq = 20 * Math.pow(6500 / 20, knob);
      this.filterNode.frequency.setTargetAtTime(Math.max(20, Math.min(12000, freq)), t, 0.02);
    }
  }

  setFx(fx: DeckFxState, bpm = 120): void {
    const t = this.ctx.currentTime;
    if (fx.type !== this.currentFxType) {
      // Re-route wet FX node cleanly
      try {
        this.filterNode.disconnect(this.delayNode);
      } catch {}
      try {
        this.filterNode.disconnect(this.reverbNode);
      } catch {}
      try {
        this.filterNode.disconnect(this.flangerDelay);
      } catch {}
      try {
        this.filterNode.disconnect(this.crushShaper);
      } catch {}
      try {
        this.delayNode.disconnect(this.wetGain);
      } catch {}
      try {
        this.reverbNode.disconnect(this.wetGain);
      } catch {}
      try {
        this.flangerDelay.disconnect(this.wetGain);
      } catch {}
      try {
        this.crushShaper.disconnect(this.wetGain);
      } catch {}

      if (fx.type === 'echo') {
        this.filterNode.connect(this.delayNode);
        this.delayNode.connect(this.wetGain);
      } else if (fx.type === 'reverb') {
        this.filterNode.connect(this.reverbNode);
        this.reverbNode.connect(this.wetGain);
      } else if (fx.type === 'flanger') {
        this.filterNode.connect(this.flangerDelay);
        this.flangerDelay.connect(this.wetGain);
      } else {
        this.filterNode.connect(this.crushShaper);
        this.crushShaper.connect(this.wetGain);
      }
      this.currentFxType = fx.type;
    }

    if (!fx.enabled) {
      this.wetGain.gain.setTargetAtTime(0, t, 0.03);
      this.dryGain.gain.setTargetAtTime(1, t, 0.03);
      return;
    }

    const wet = Math.max(0, Math.min(1, fx.wet));
    this.wetGain.gain.setTargetAtTime(wet, t, 0.03);
    this.dryGain.gain.setTargetAtTime(fx.type === 'crush' ? 1 - wet * 0.8 : 1, t, 0.03);

    // Update FX parameter
    if (fx.type === 'echo') {
      const beatSec = 60 / Math.max(60, Math.min(200, bpm));
      const subdivisions = [0.25, 0.5, 0.75, 1.0];
      const idx = Math.min(3, Math.floor(fx.param * 3.99));
      this.delayNode.delayTime.setTargetAtTime(beatSec * subdivisions[idx], t, 0.04);
      this.delayFeedback.gain.setTargetAtTime(0.25 + fx.param * 0.45, t, 0.03);
    } else if (fx.type === 'flanger') {
      this.flangerLfo.frequency.setTargetAtTime(0.1 + fx.param * 2.2, t, 0.03);
    } else if (fx.type === 'crush') {
      this.crushShaper.curve = createCrushCurve(fx.param);
    }
  }

  setOutputGain(gain: number): void {
    this.outputGain.gain.setTargetAtTime(Math.max(0, Math.min(1, gain)), this.ctx.currentTime, 0.02);
  }

  getVuLevel(): number {
    this.analyser.getByteTimeDomainData(this.timeBuf);
    let peak = 0;
    for (let i = 0; i < this.timeBuf.length; i++) {
      const v = Math.abs(this.timeBuf[i] - 128) / 128;
      if (v > peak) peak = v;
    }
    return Math.min(1, peak * 1.45);
  }

  getSpectrum(): Uint8Array {
    this.analyser.getByteFrequencyData(this.freqBuf);
    return this.freqBuf;
  }
}

/**
 * Best-effort BPM & waveform peak extraction for local/CORS audio URLs.
 */
export async function analyzeAudioTrack(
  url: string
): Promise<{ bpm: number; peaks: number[] } | null> {
  try {
    const ctx = getDjAudioContext();
    if (!ctx) return null;
    const res = await fetch(url);
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    const audioBuf = await ctx.decodeAudioData(arr);

    const data = audioBuf.getChannelData(0);
    const sampleRate = audioBuf.sampleRate;

    // 1. Extract 80 normalized waveform peaks for visual display
    const numPeaks = 80;
    const blockSize = Math.max(1, Math.floor(data.length / numPeaks));
    const peaks: number[] = [];
    for (let i = 0; i < numPeaks; i++) {
      let max = 0;
      const start = i * blockSize;
      const end = Math.min(data.length, start + blockSize);
      const step = Math.max(1, Math.floor((end - start) / 64));
      for (let j = start; j < end; j += step) {
        const v = Math.abs(data[j]);
        if (v > max) max = v;
      }
      peaks.push(Math.min(1, max));
    }

    // 2. Simple energy-peak BPM estimation on first 30 seconds
    const analyzeSamples = Math.min(data.length, sampleRate * 30);
    const winSize = Math.floor(sampleRate * 0.04); // 40ms windows
    const energies: number[] = [];
    for (let i = 0; i < analyzeSamples; i += winSize) {
      let sum = 0;
      const end = Math.min(analyzeSamples, i + winSize);
      for (let j = i; j < end; j += 4) {
        sum += data[j] * data[j];
      }
      energies.push(sum / Math.max(1, (end - i) / 4));
    }

    // Autocorrelation over BPM 75..165
    let bestBpm = 120;
    let bestScore = -1;
    const minLag = Math.floor((60 / 165) / 0.04);
    const maxLag = Math.ceil((60 / 75) / 0.04);
    for (let lag = minLag; lag <= maxLag; lag++) {
      let score = 0;
      for (let i = 0; i < energies.length - lag; i++) {
        score += energies[i] * energies[i + lag];
      }
      if (score > bestScore) {
        bestScore = score;
        bestBpm = Math.round(60 / (lag * 0.04));
      }
    }

    return { bpm: bestBpm, peaks };
  } catch {
    return null;
  }
}

/**
 * Synthesized 8-Pad DJ Sampler (works 100% offline with zero external audio files).
 */
export function triggerSamplerPad(pad: SamplerPadId, volume = 0.75): void {
  const ctx = getDjAudioContext();
  if (!ctx || !sharedMasterGain) return;
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.value = Math.max(0, Math.min(1, volume));
  master.connect(sharedMasterGain);

  if (pad === 'kick') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    g.gain.setValueAtTime(1.0, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(g).connect(master);
    osc.start(now);
    osc.stop(now + 0.34);
  } else if (pad === 'subdrop') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.9);
    g.gain.setValueAtTime(0.95, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    osc.connect(g).connect(master);
    osc.start(now);
    osc.stop(now + 1.1);
  } else if (pad === 'clap' || pad === 'hihat') {
    const dur = pad === 'clap' ? 0.18 : 0.07;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = pad === 'clap' ? 'bandpass' : 'highpass';
    filter.frequency.value = pad === 'clap' ? 1400 : 7200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.8, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter).connect(g).connect(master);
    src.start(now);
  } else if (pad === 'airhorn') {
    [440, 554.37, 659.25].forEach((freq) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.985, now + 0.45);
      g.gain.setValueAtTime(0.22, now);
      g.gain.setValueAtTime(0.22, now + 0.32);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(g).connect(master);
      osc.start(now);
      osc.stop(now + 0.56);
    });
  } else if (pad === 'siren') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.linearRampToValueAtTime(1180, now + 0.25);
    osc.frequency.linearRampToValueAtTime(520, now + 0.5);
    osc.frequency.linearRampToValueAtTime(1180, now + 0.75);
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    osc.connect(g).connect(master);
    osc.start(now);
    osc.stop(now + 0.88);
  } else if (pad === 'riser') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(1800, now + 0.9);
    g.gain.setValueAtTime(0.05, now);
    g.gain.linearRampToValueAtTime(0.45, now + 0.85);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    osc.connect(g).connect(master);
    osc.start(now);
    osc.stop(now + 0.96);
  } else if (pad === 'scratch') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.linearRampToValueAtTime(90, now + 0.09);
    osc.frequency.linearRampToValueAtTime(420, now + 0.18);
    osc.frequency.linearRampToValueAtTime(110, now + 0.26);
    g.gain.setValueAtTime(0.4, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g).connect(master);
    osc.start(now);
    osc.stop(now + 0.3);
  }
}

