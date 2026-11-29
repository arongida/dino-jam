/**
 * Tiny chiptune synth on the Web Audio API: one-shot sound effects plus a
 * step-sequenced music player. No audio files. Browsers only allow audio after
 * a user gesture, so call unlock() from a key/click handler first.
 */

type Wave = OscillatorType;
type Step = number | null; // semitones above the track root, or rest

interface Track {
  bpm: number;
  root: number; // MIDI note of the bass root
  bass: Step[];
  lead: Step[];
  leadWave: Wave;
  drums?: string; // k kick, s snare, h hat, . rest (one char per step)
}

const TRACKS: Record<string, Track> = {
  title: {
    bpm: 96, root: 45, leadWave: 'triangle',
    bass: [0, null, 0, null, -5, null, -5, null, -4, null, -4, null, -2, null, -2, null],
    lead: [12, 15, 19, 15, 12, 15, 19, 22, 8, 12, 15, 12, 10, 14, 17, 14],
  },
  jungle: {
    bpm: 132, root: 45, leadWave: 'square',
    bass: [0, 0, 12, 0, 0, 12, 0, 12, -4, -4, 8, -4, -2, -2, 10, -2],
    lead: [12, null, 15, 17, null, 19, 17, 15, 12, null, null, 10, 12, null, null, null],
    drums: 'k.h.s.h.k.k.s.h.',
  },
  swamp: {
    bpm: 112, root: 38, leadWave: 'triangle',
    bass: [0, null, 0, 3, null, 5, null, 6, 7, null, 5, null, 3, null, 0, null],
    lead: [24, null, 27, null, 29, 30, 29, 27, 24, null, 22, null, 24, null, null, null],
    drums: 'k...s..kk...s...',
  },
  volcano: {
    bpm: 148, root: 40, leadWave: 'square',
    bass: [0, 0, 1, 0, 0, 0, 1, 3, 0, 0, 1, 0, 5, 3, 1, 0],
    lead: [24, 25, 24, null, 27, null, 25, 24, 31, null, 29, 27, 25, null, 24, null],
    drums: 'k.hsk.hsk.hsk.ss',
  },
  fire: {
    bpm: 168, root: 40, leadWave: 'sawtooth',
    bass: [0, 12, 0, 12, 1, 13, 1, 13, 3, 15, 3, 15, 1, 13, 1, 13],
    lead: [24, null, 22, null, 20, null, 19, null, 17, 19, 20, 22, 24, null, null, null],
    drums: 'kkhskkhskkhskshs',
  },
  ending: {
    bpm: 76, root: 40, leadWave: 'triangle',
    bass: [0, null, null, null, -3, null, null, null, -7, null, null, null, -5, null, null, null],
    lead: [24, null, 23, null, 19, null, null, null, 21, null, 19, null, 16, null, null, null],
  },
};

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
const MUTE_KEY = 'extinctish-muted';

class Audio {
  private ctx?: AudioContext;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private noiseBuf?: AudioBuffer;
  private muted = false;

  private track?: Track;
  private trackName = '';
  private step = 0;
  private nextTime = 0;
  private timer?: number;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      /* ignore */
    }
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyM') this.toggleMute();
    });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    });
  }

  /** Must be called from a user gesture. Safe to call repeatedly. */
  unlock(): void {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.35;
      this.musicBus.connect(this.master);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.6;
      this.sfxBus.connect(this.master);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    void this.ctx.resume();
  }

  toggleMute(): void {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      /* ignore */
    }
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.02);
  }

  // ------------------------------------------------------------ primitives
  private tone(freq: number, dur: number, wave: Wave, vol: number, slideTo?: number, delay = 0, bus?: GainNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus ?? this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, filter: BiquadFilterType, freq: number, freqTo?: number, delay = 0, bus?: GainNode): void {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuf) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t);
    if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(bus ?? this.sfxBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  private arp(freqs: number[], gap: number, dur: number, wave: Wave, vol: number): void {
    freqs.forEach((f, i) => this.tone(f, dur, wave, vol, undefined, i * gap));
  }

  // ------------------------------------------------------------ effects
  sfx(name: string): void {
    if (!this.ctx) return;
    switch (name) {
      case 'jump': return this.tone(280, 0.12, 'square', 0.15, 620);
      case 'eat': return this.tone(620, 0.06, 'square', 0.1, 940);
      case 'chomp': return this.arp([520, 830], 0.05, 0.07, 'square', 0.14);
      case 'crunch': return this.noise(0.09, 0.3, 'bandpass', 2500);
      case 'fossil': return this.arp([880, 1320], 0.05, 0.08, 'triangle', 0.2);
      case 'heal': return this.arp([660, 880, 1100], 0.05, 0.09, 'triangle', 0.2);
      case 'hit':
        this.noise(0.2, 0.35, 'lowpass', 1800, 300);
        return this.tone(220, 0.25, 'square', 0.18, 70);
      case 'smash': return this.noise(0.14, 0.3, 'lowpass', 1400, 200);
      case 'grow': return this.arp([440, 554, 659, 880], 0.07, 0.12, 'square', 0.14);
      case 'shrink': return this.arp([660, 523, 392, 294], 0.07, 0.12, 'square', 0.12);
      case 'roar':
        this.tone(130, 0.6, 'sawtooth', 0.22, 55);
        return this.noise(0.5, 0.25, 'lowpass', 900, 150);
      case 'charge': return this.noise(0.9, 0.22, 'bandpass', 300, 2400);
      case 'dash':
        this.noise(0.15, 0.25, 'highpass', 3000, 800);
        return this.tone(700, 0.1, 'square', 0.08, 1500);
      case 'spin': return this.tone(300, 0.45, 'triangle', 0.25, 900);
      case 'strike': return this.arp([1000, 1500, 2000], 0.04, 0.07, 'square', 0.12);
      case 'warn': return this.arp([1200, 1200], 0.12, 0.06, 'square', 0.1);
      case 'impact':
        this.noise(0.35, 0.3, 'lowpass', 900, 100);
        return this.tone(90, 0.35, 'sine', 0.35, 30);
      case 'death': return this.tone(440, 0.9, 'square', 0.16, 70);
      case 'glorp': return this.tone(220, 0.25, 'sine', 0.3, 90);
      case 'bzz': return this.tone(230, 0.18, 'sawtooth', 0.08, 210);
      case 'select': return this.tone(820, 0.04, 'square', 0.08);
      case 'confirm': return this.tone(600, 0.1, 'square', 0.12, 1200);
      case 'buy': return this.arp([523, 659, 784, 1047], 0.05, 0.1, 'triangle', 0.2);
      case 'deny': return this.tone(150, 0.18, 'square', 0.15, 110);
      case 'pause': return this.arp([880, 660], 0.07, 0.08, 'triangle', 0.15);
      case 'type': return this.tone(1150 + Math.random() * 150, 0.02, 'square', 0.04);
      case 'slam':
        this.noise(0.18, 0.3, 'lowpass', 2000, 200);
        return this.tone(110, 0.2, 'square', 0.15, 55);
      case 'boom':
        this.noise(2.2, 0.5, 'lowpass', 2500, 60);
        return this.tone(70, 2, 'sine', 0.5, 20);
      case 'whoosh': return this.noise(1.2, 0.2, 'bandpass', 400, 3000);
      case 'rumble': return this.noise(2.5, 0.35, 'lowpass', 300, 60);
      case 'land':
        this.noise(0.08, 0.15, 'lowpass', 700, 200);
        return this.tone(120, 0.08, 'sine', 0.25, 60);
      case 'stomp':
        this.tone(300, 0.12, 'square', 0.15, 90);
        return this.noise(0.06, 0.2, 'bandpass', 1500);
      case 'close': return this.arp([1320, 1760], 0.05, 0.08, 'triangle', 0.15);
      case 'screech': return this.tone(1800, 0.45, 'sawtooth', 0.06, 900);
      case 'snort': return this.noise(0.25, 0.2, 'bandpass', 500, 250);
      case 'creak': return this.tone(140, 0.5, 'sawtooth', 0.06, 95);
      case 'thud':
        this.noise(0.25, 0.35, 'lowpass', 600, 80);
        return this.tone(70, 0.3, 'sine', 0.4, 35);
      case 'sizzle': return this.noise(0.6, 0.12, 'highpass', 4000, 1500);
      case 'hatch': return this.arp([392, 523, 659, 784, 1047], 0.06, 0.1, 'triangle', 0.18);
    }
  }

  // ------------------------------------------------------------ music
  music(name: string | null): void {
    if (name === this.trackName) return;
    this.trackName = name ?? '';
    this.track = name ? TRACKS[name] : undefined;
    this.step = 0;
    if (this.ctx) this.nextTime = this.ctx.currentTime + 0.05;
    if (this.timer) window.clearInterval(this.timer);
    this.timer = undefined;
    if (this.track) this.timer = window.setInterval(() => this.schedule(), 25);
  }

  /** Lookahead scheduler: queue every step that starts within the next 120ms. */
  private schedule(): void {
    const ctx = this.ctx;
    const tr = this.track;
    if (!ctx || !tr) return;
    if (this.nextTime < ctx.currentTime) this.nextTime = ctx.currentTime + 0.02;
    const stepDur = 60 / tr.bpm / 2; // eighth notes
    while (this.nextTime < ctx.currentTime + 0.12) {
      const delay = this.nextTime - ctx.currentTime;
      const b = tr.bass[this.step % tr.bass.length];
      const l = tr.lead[this.step % tr.lead.length];
      if (b !== null) this.tone(midi(tr.root + b), stepDur * 0.9, 'triangle', 0.35, undefined, delay, this.musicBus);
      if (l !== null) this.tone(midi(tr.root + 12 + l), stepDur * 0.8, tr.leadWave, 0.1, undefined, delay, this.musicBus);
      const d = tr.drums?.[this.step % tr.drums.length];
      if (d === 'k') this.tone(150, 0.12, 'sine', 0.6, 40, delay, this.musicBus);
      if (d === 's') this.noise(0.1, 0.25, 'bandpass', 1800, undefined, delay, this.musicBus);
      if (d === 'h') this.noise(0.03, 0.12, 'highpass', 7000, undefined, delay, this.musicBus);
      this.nextTime += stepDur;
      this.step++;
    }
  }
}

export const audio = new Audio();
