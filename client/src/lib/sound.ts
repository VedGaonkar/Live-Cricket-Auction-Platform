class BroadcastSoundEngine {
  private ctx: AudioContext | null = null;
  private localMuted = false;

  private ensureContext(): AudioContext | null {
    if (this.localMuted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setLocalMuted(muted: boolean): void {
    this.localMuted = muted;
  }

  public isLocalMuted(): boolean {
    return this.localMuted;
  }

  private tone(freq: number, durationSec: number, type: OscillatorType, gainPeak: number, delaySec = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playTick(pitchFactor = 1): void {
    this.tone(520 * pitchFactor, 0.045, 'triangle', 0.08);
  }

  public playLockIn(): void {
    this.tone(587.33, 0.14, 'sine', 0.15, 0);
    this.tone(880, 0.25, 'triangle', 0.18, 0.08);
  }

  public playPlayerReveal(): void {
    this.tone(392.0, 0.18, 'triangle', 0.12, 0);
    this.tone(523.25, 0.22, 'triangle', 0.14, 0.09);
    this.tone(659.25, 0.35, 'sine', 0.16, 0.18);
  }

  public playBidUpdate(): void {
    this.tone(740, 0.06, 'sine', 0.07);
  }

  public playSoldFanfare(): void {
    // Gavel strike + victorious champagne chord
    this.tone(130, 0.16, 'square', 0.18, 0);
    this.tone(523.25, 0.22, 'triangle', 0.16, 0.08);
    this.tone(659.25, 0.24, 'triangle', 0.16, 0.18);
    this.tone(783.99, 0.28, 'triangle', 0.18, 0.28);
    this.tone(1046.5, 0.55, 'sine', 0.2, 0.38);
  }

  public playUnsoldGavel(): void {
    this.tone(196.0, 0.22, 'sawtooth', 0.1, 0);
    this.tone(146.83, 0.38, 'triangle', 0.14, 0.14);
  }
}

export const soundEngine = new BroadcastSoundEngine();
