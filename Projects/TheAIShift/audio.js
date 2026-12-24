// Lightweight 8-bit procedural chiptune SFX using Web Audio API.
// Zero audio files, zero network calls, instant mute support.

class RetroAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
  }

  tone(freq, duration, type = "square", gain = 0.08, delay = 0, slideTo = null) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const vol = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + duration);
    }

    vol.gain.setValueAtTime(0.0001, now);
    vol.gain.linearRampToValueAtTime(gain, now + 0.008);
    vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(vol);
    vol.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.015);
  }

  jump() {
    this.tone(240, 0.12, "square", 0.07, 0, 520);
  }

  coin() {
    this.tone(988, 0.07, "square", 0.07, 0);
    this.tone(1319, 0.16, "square", 0.07, 0.065);
  }

  penny() {
    this.tone(540, 0.06, "triangle", 0.05, 0, 420);
  }

  bump() {
    this.tone(150, 0.09, "square", 0.09, 0, 95);
  }

  stomp() {
    this.tone(420, 0.06, "square", 0.08, 0, 160);
    this.tone(260, 0.09, "triangle", 0.07, 0.05, 620);
  }

  powerup() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => this.tone(n, 0.09, "square", 0.07, i * 0.06));
  }

  laserWarn() {
    this.tone(660, 0.09, "sawtooth", 0.06, 0);
    this.tone(440, 0.09, "sawtooth", 0.06, 0.12);
    this.tone(660, 0.09, "sawtooth", 0.06, 0.24);
  }

  laserFire() {
    this.tone(880, 0.32, "sawtooth", 0.08, 0, 140);
  }

  starUpgrade() {
    const notes = [523, 659, 784, 1046, 1319, 1568];
    notes.forEach((n, i) => this.tone(n, 0.11, "square", 0.08, i * 0.055));
  }

  launchpad() {
    this.tone(300, 0.22, "square", 0.08, 0, 980);
  }

  hurt() {
    this.tone(310, 0.11, "sawtooth", 0.08, 0, 110);
    this.tone(190, 0.18, "sawtooth", 0.08, 0.1, 75);
  }

  worldClear() {
    const notes = [523, 659, 784, 1046, 784, 1046];
    const times = [0, 0.09, 0.18, 0.27, 0.4, 0.5];
    notes.forEach((n, i) => this.tone(n, 0.12, "square", 0.08, times[i]));
  }

  talk() {
    this.tone(520, 0.045, "triangle", 0.055, 0, 680);
    this.tone(720, 0.05, "triangle", 0.045, 0.045, 780);
  }

  victory() {
    const notes = [523, 659, 784, 1046, 988, 1046, 1319, 1568];
    notes.forEach((n, i) => this.tone(n, 0.13, "square", 0.08, i * 0.095));
  }
}

export const audio = new RetroAudio();
