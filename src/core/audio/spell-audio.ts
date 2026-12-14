import type { SpellBlueprint } from '../types';

const PENTATONIC_RATIOS = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2] as const;

export class SpellAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private masterVolume = 0.35;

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

  /**
   * Ascending crystalline chime played when a hand seal locks or spoken rune registers.
   */
  public playSealChime(chainIndex = 0): void {
    const ctx = this.getActiveContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const ratio = PENTATONIC_RATIOS[chainIndex % PENTATONIC_RATIOS.length] ?? 1;
    const freq = 523.25 * ratio; // C5 pentatonic scale

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.02, now + 0.14);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.22 * this.masterVolume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  /**
   * Procedural spell cast sound dynamically shaped by the blueprint's AudioProfile.
   */
  public playSpellCast(blueprint: SpellBlueprint): void {
    const ctx = this.getActiveContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const { baseFrequencyHz, waveform, filterCutoffHz, attackMs, decayMs } = blueprint.audio;
    const attack = Math.max(0.005, attackMs / 1000);
    const decay = Math.max(0.08, decayMs / 1000);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterCutoffHz, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, filterCutoffHz * 0.35), now + attack + decay);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.4 * this.masterVolume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + attack + decay);

    filter.connect(gain);
    gain.connect(ctx.destination);

    if (waveform === 'noise') {
      const buffer = this.ensureNoiseBuffer(ctx);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(filter);
      src.start(now);
      src.stop(now + attack + decay + 0.05);
    } else {
      const osc = ctx.createOscillator();
      osc.type = waveform;
      osc.frequency.setValueAtTime(baseFrequencyHz, now);
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, baseFrequencyHz * 0.65),
        now + attack + decay
      );
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + attack + decay + 0.05);
    }
  }

  /**
   * Procedural impact thump & crackle scaled by impact impulse.
   */
  public playSpellImpact(blueprint: SpellBlueprint, impulseStrength = 20): void {
    const ctx = this.getActiveContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const weight = Math.max(0.3, Math.min(2.0, Math.abs(impulseStrength) / 25));

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.max(55, blueprint.audio.baseFrequencyHz * 0.45), now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.25 * weight);

    gain.gain.setValueAtTime(0.45 * this.masterVolume * Math.min(1.4, weight), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28 * weight);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3 * weight);
  }

  public playReaction(): void {
    const ctx = this.getActiveContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    for (const freq of [220, 330, 440, 660]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.4, now + 0.32);

      gain.gain.setValueAtTime(0.08 * this.masterVolume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    }
  }

  public playBlinkDash(): void {
    const ctx = this.getActiveContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.14);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.3 * this.masterVolume, now);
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
    const length = Math.floor(ctx.sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }
}
