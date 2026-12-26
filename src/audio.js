export class SoundEngine {
  constructor() {
    this.enabled = true;
    this.context = null;
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (enabled) this.unlock();
  }

  unlock() {
    if (!this.enabled) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!this.context) this.context = new AudioContext();
    if (this.context.state === 'suspended') this.context.resume().catch(() => {});
  }

  tone(frequency, duration, type = 'square', volume = 0.035, delay = 0, endFrequency = null) {
    if (!this.enabled || !this.context) return;
    const start = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  play(name) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.context) return;
    const sounds = {
      move: () => this.tone(170, 0.045, 'square', 0.018, 0, 130),
      attack: () => this.tone(150, 0.09, 'sawtooth', 0.035, 0, 65),
      special: () => {
        this.tone(220, 0.12, 'square', 0.03, 0, 440);
        this.tone(440, 0.1, 'square', 0.02, 0.08, 660);
      },
      shard: () => {
        this.tone(440, 0.09, 'square', 0.025);
        this.tone(660, 0.12, 'square', 0.025, 0.08);
      },
      danger: () => this.tone(110, 0.16, 'sawtooth', 0.035, 0, 70),
      heal: () => this.tone(330, 0.16, 'sine', 0.03, 0, 660),
      click: () => this.tone(260, 0.035, 'square', 0.015),
      win: () => [0, 0.12, 0.24, 0.38].forEach((delay, index) => this.tone([330, 440, 660, 880][index], 0.2, 'square', 0.03, delay)),
      lose: () => [0, 0.16, 0.32].forEach((delay, index) => this.tone([220, 165, 110][index], 0.24, 'sawtooth', 0.025, delay))
    };
    sounds[name]?.();
  }
}
