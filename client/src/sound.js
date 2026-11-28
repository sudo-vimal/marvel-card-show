class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('mcs_muted') === 'true';
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('mcs_muted', String(this.muted));
    return this.muted;
  }

  playTone(freq, duration = 0.12, type = 'sine', volume = 0.12, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + duration);
  }

  cardSelect() {
    this.playTone(520, 0.06, 'triangle', 0.08);
  }

  cardPass() {
    this.playTone(340, 0.09, 'sine', 0.1, 0);
    this.playTone(480, 0.11, 'sine', 0.1, 0.05);
  }

  yourTurn() {
    this.playTone(587.33, 0.1, 'triangle', 0.11, 0);     // D5
    this.playTone(880, 0.16, 'triangle', 0.11, 0.08);      // A5
  }

  threeOfAKindReady() {
    this.playTone(523.25, 0.1, 'sine', 0.14, 0);           // C5
    this.playTone(659.25, 0.1, 'sine', 0.14, 0.08);        // E5
    this.playTone(783.99, 0.18, 'sine', 0.16, 0.16);       // G5
  }

  showAlarm() {
    this.playTone(880, 0.14, 'sawtooth', 0.14, 0);
    this.playTone(1174.66, 0.24, 'sawtooth', 0.16, 0.1);
  }

  victoryFanfare() {
    this.playTone(523.25, 0.12, 'triangle', 0.14, 0);
    this.playTone(659.25, 0.12, 'triangle', 0.14, 0.1);
    this.playTone(783.99, 0.12, 'triangle', 0.14, 0.2);
    this.playTone(1046.5, 0.35, 'triangle', 0.18, 0.3);
  }
}

export const sound = new SoundEngine();
