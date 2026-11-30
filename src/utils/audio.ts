// Web Audio API Sound Generator for EXNOVA QUANT TERMINAL

class SoundManager {
  private ctx: AudioContext | null = null;
  public enabled: boolean = true;

  private initContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  playBeep(freq = 587.33, duration = 0.15, type: OscillatorType = 'sine') {
    if (!this.enabled) return;
    try {
      this.initContext();
      if (!this.ctx) return;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

      gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + duration);
    } catch {
      // Audio suppressed or blocked by browser policy
    }
  }

  playSignalReady() {
    if (!this.enabled) return;
    this.playBeep(880, 0.2, 'triangle');
    setTimeout(() => this.playBeep(1174.66, 0.3, 'triangle'), 150);
  }

  playCountdownTick() {
    if (!this.enabled) return;
    this.playBeep(440, 0.08, 'sine');
  }

  playSuccessChime() {
    if (!this.enabled) return;
    this.playBeep(523.25, 0.15, 'sine');
    setTimeout(() => this.playBeep(659.25, 0.15, 'sine'), 120);
    setTimeout(() => this.playBeep(783.99, 0.3, 'sine'), 240);
  }
}

export const soundManager = new SoundManager();
