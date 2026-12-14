import type { ElementId, SpellBlueprint } from '../types';

const PENTATONIC_RATIOS = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2] as const;

export class SpellAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private masterVolume = 0.4;

  public get isMuted(): boolean {
    return this.muted;
  }

  public get volume(): number {
    return this.masterVolume;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public setVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  public playSealChime(chainIndex = 0): void {
    const ctx = this.getActiveContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const ratio = PENTATONIC_RATIOS[chainIndex % PENTATONIC_RATIOS.length] ?? 1;
    const freq = 523.25 * ratio;

    // Two softly detuned sine/triangle partials for a glassy arcane chime
    for (const [detune, vol] of [
      [1, 0.16],
      [2.005, 0.06],
    ] as const) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * detune, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol * this.masterVolume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  }

  /**
   * Layered natural procedural sound shaped by the spell's primary element & speed/size stats.
   */
  public playSpellCast(blueprint: SpellBlueprint): void {
    const ctx = this.getActiveContext();
    if (!ctx) return;

    const primary = blueprint.elements[0];
    const pitchScale = Math.max(0.65, Math.min(1.5, blueprint.stats.speed / 28));
    const sizeWeight = Math.max(0.7, Math.min(1.6, blueprint.stats.radius / 0.7));

    this.triggerElementVoice(ctx, primary, pitchScale, sizeWeight, 1.0);

    // Subtle secondary element harmonic layer when fused
    const secondary = blueprint.elements[1];
    if (secondary) {
      this.triggerElementVoice(ctx, secondary, pitchScale * 1.06, sizeWeight, 0.55);
    }
  }

  public playSpellImpact(blueprint: SpellBlueprint, impulseStrength = 20): void {
    const ctx = this.getActiveContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const weight = Math.max(0.4, Math.min(1.8, Math.abs(impulseStrength) / 22));

    // Layer 1: Deep natural sub-thump
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115 / Math.sqrt(weight), now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.28 * weight);
    subGain.gain.setValueAtTime(0.45 * this.masterVolume * Math.min(1.3, weight), now);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32 * weight);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.34 * weight);

    // Layer 2: Filtered debris / elemental burst noise
    const noise = ctx.createBufferSource();
    noise.buffer = this.ensureNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = blueprint.tags.includes('FROZEN') ? 'highpass' : 'lowpass';
    filter.frequency.setValueAtTime(blueprint.tags.includes('FROZEN') ? 2600 : 1200, now);
    filter.frequency.exponentialRampToValueAtTime(
      blueprint.tags.includes('FROZEN') ? 5200 : 180,
      now + 0.35 * weight
    );
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.32 * this.masterVolume, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38 * weight);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.4 * weight);
  }

  public playReaction(): void {
    const ctx = this.getActiveContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Resonant burst + shimmering harmonic triad
    const noise = ctx.createBufferSource();
    noise.buffer = this.ensureNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(900, now);
    bp.frequency.exponentialRampToValueAtTime(280, now + 0.45);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.35 * this.masterVolume, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.5);

    for (const freq of [330, 495, 660]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.25, now + 0.35);
      gain.gain.setValueAtTime(0.1 * this.masterVolume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    }
  }

  public playBlinkDash(): void {
    const ctx = this.getActiveContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.2;
    filter.frequency.setValueAtTime(380, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.14);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28 * this.masterVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.2);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.noiseBuffer = null;
    }
  }

  private triggerElementVoice(
    ctx: AudioContext,
    element: ElementId,
    pitchScale: number,
    sizeWeight: number,
    mix: number
  ): void {
    const now = ctx.currentTime;
    const vol = this.masterVolume * mix;

    switch (element) {
      case 'FIRE': {
        // Warm crackling whoosh (bandpass noise sweep + low flame rumble)
        this.playFilteredNoise(ctx, now, 'bandpass', 320 * pitchScale, 1100, 0.38 * sizeWeight, 0.36 * vol, 1.1);
        this.playTone(ctx, now, 'sine', 120 / sizeWeight, 58, 0.32 * sizeWeight, 0.26 * vol);
        break;
      }
      case 'WATER': {
        // Crisp crystalline chime + high frosty hiss
        this.playTone(ctx, now, 'triangle', 1320 * pitchScale, 980 * pitchScale, 0.28, 0.16 * vol);
        this.playTone(ctx, now, 'sine', 1980 * pitchScale, 1650 * pitchScale, 0.22, 0.12 * vol);
        this.playFilteredNoise(ctx, now, 'highpass', 3800, 6200, 0.18, 0.14 * vol, 1.0);
        break;
      }
      case 'WIND': {
        // Resonant sweeping air gust
        this.playFilteredNoise(ctx, now, 'bandpass', 260, 1450 * pitchScale, 0.45 * sizeWeight, 0.38 * vol, 2.8);
        break;
      }
      case 'SPACE': {
        // Sharp electrical crack + low thunder roll
        this.playFilteredNoise(ctx, now, 'highpass', 1800, 5400, 0.14, 0.34 * vol, 0.8);
        this.playTone(ctx, now, 'sawtooth', 420 * pitchScale, 95, 0.16, 0.15 * vol);
        this.playTone(ctx, now, 'sine', 90, 38, 0.42, 0.26 * vol);
        break;
      }
      case 'DARK': {
        // Deep descending gravity hum + eerie sub-vibration
        this.playTone(ctx, now, 'sine', 145 / sizeWeight, 42, 0.55 * sizeWeight, 0.36 * vol);
        this.playTone(ctx, now, 'triangle', 151 / sizeWeight, 45, 0.52 * sizeWeight, 0.18 * vol);
        break;
      }
      case 'LIGHT': {
        // Radiant shimmering harmonic swell
        this.playTone(ctx, now, 'sine', 520 * pitchScale, 680 * pitchScale, 0.36, 0.18 * vol);
        this.playTone(ctx, now, 'triangle', 780 * pitchScale, 1020 * pitchScale, 0.3, 0.1 * vol);
        break;
      }
      case 'TIME': {
        // Soft organic airy bloom
        this.playTone(ctx, now, 'sine', 392 * pitchScale, 523 * pitchScale, 0.38, 0.18 * vol);
        this.playFilteredNoise(ctx, now, 'bandpass', 1200, 2200, 0.3, 0.12 * vol, 3.0);
        break;
      }
      case 'EARTH':
      default: {
        // Heavy seismic thud + gritty low-pass rock crunch
        this.playTone(ctx, now, 'sine', 105 / sizeWeight, 36, 0.36 * sizeWeight, 0.38 * vol);
        this.playFilteredNoise(ctx, now, 'lowpass', 650, 160, 0.34 * sizeWeight, 0.34 * vol, 0.8);
        break;
      }
    }
  }

  private playTone(
    ctx: AudioContext,
    now: number,
    type: OscillatorType,
    startHz: number,
    endHz: number,
    duration: number,
    peakGain: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, startHz), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, endHz), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, peakGain), now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  private playFilteredNoise(
    ctx: AudioContext,
    now: number,
    filterType: BiquadFilterType,
    startHz: number,
    endHz: number,
    duration: number,
    peakGain: number,
    q: number
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(60, startHz), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, endHz), now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, peakGain), now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.04);
  }

  private getActiveContext(): AudioContext | null {
    if (this.muted || this.masterVolume <= 0) return null;
    return this.ensureContext();
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;

    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;

    this.ctx = new AudioCtor();
    return this.ctx;
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const length = Math.floor(ctx.sampleRate * 0.8);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Warm pink-tinted noise (much more natural than harsh white noise!)
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
    }
    this.noiseBuffer = buffer;
    return buffer;
  }
}
