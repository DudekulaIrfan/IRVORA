/* ============================================================
   TAVIBEE · NEON LINK — retro WebAudio engine
   All SFX + a tiny chiptune loop are synthesized (no assets).
   ============================================================ */

type ToneOpts = {
  freq: number;
  at?: number; // audio-context time offset (seconds from now)
  dur?: number;
  type?: OscillatorType;
  vol?: number;
  slideTo?: number;
  bus?: GainNode | null;
};

class RetroAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  soundOn = true;
  musicOn = true;

  private musicTimer: number | null = null;
  private nextStepTime = 0;
  private step = 0;

  /** Must be called from a user gesture. Safe to call repeatedly. */
  unlock(): void {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const AC: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.85;
      this.master.connect(this.ctx.destination);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.9;
      this.sfxBus.connect(this.master);

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.42;
      this.musicBus.connect(this.master);

      // white-noise buffer for hats / explosions
      const len = this.ctx.sampleRate * 0.5;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      if (this.musicOn) this.startMusic();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  configure(opts: { sound?: boolean; music?: boolean }): void {
    if (opts.sound !== undefined) this.soundOn = opts.sound;
    if (opts.music !== undefined) {
      this.musicOn = opts.music;
      if (this.musicOn) {
        this.unlock();
        this.startMusic();
      } else {
        this.stopMusic();
      }
    }
  }

  private tone(o: ToneOpts): void {
    if (!this.ctx || !this.sfxBus || !this.soundOn) return;
    const t0 = this.ctx.currentTime + (o.at ?? 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = o.type ?? "square";
    osc.frequency.setValueAtTime(Math.max(20, o.freq), t0);
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slideTo), t0 + (o.dur ?? 0.1));
    const vol = o.vol ?? 0.14;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur ?? 0.12));
    osc.connect(g);
    g.connect(o.bus ?? this.sfxBus);
    osc.start(t0);
    osc.stop(t0 + (o.dur ?? 0.12) + 0.03);
  }

  private noise(at = 0, dur = 0.08, vol = 0.12, hp = 6000): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuf || !this.soundOn) return;
    const t0 = this.ctx.currentTime + at;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = hp;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxBus);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  /* ---------------- SFX ---------------- */

  click(): void {
    this.tone({ freq: 680, dur: 0.05, type: "square", vol: 0.07 });
  }
  hover(): void {
    this.tone({ freq: 520, dur: 0.03, type: "square", vol: 0.035 });
  }
  pickup(): void {
    this.tone({ freq: 392, dur: 0.08, type: "triangle", vol: 0.18, slideTo: 660 });
  }
  extend(): void {
    this.tone({ freq: 540 + Math.random() * 60, dur: 0.028, type: "square", vol: 0.035 });
  }
  retrace(): void {
    this.tone({ freq: 360, dur: 0.04, type: "square", vol: 0.05, slideTo: 240 });
  }
  link(freq: number): void {
    this.tone({ freq, dur: 0.1, type: "square", vol: 0.13 });
    this.tone({ freq: freq * 1.25, at: 0.06, dur: 0.12, type: "square", vol: 0.11 });
    this.tone({ freq: freq * 2, at: 0.12, dur: 0.22, type: "triangle", vol: 0.12 });
    this.noise(0, 0.05, 0.05, 8000);
  }
  invalid(): void {
    this.tone({ freq: 180, dur: 0.16, type: "sawtooth", vol: 0.14, slideTo: 82 });
    this.noise(0, 0.12, 0.08, 900);
  }
  hint(): void {
    this.tone({ freq: 880, dur: 0.1, type: "sine", vol: 0.16 });
    this.tone({ freq: 1318.5, at: 0.1, dur: 0.22, type: "sine", vol: 0.14 });
  }
  undo(): void {
    this.tone({ freq: 430, dur: 0.07, type: "square", vol: 0.09, slideTo: 250 });
  }
  pause(): void {
    this.tone({ freq: 520, dur: 0.07, type: "square", vol: 0.08 });
    this.tone({ freq: 390, at: 0.07, dur: 0.1, type: "square", vol: 0.08 });
  }
  star(i: number): void {
    const notes = [783.99, 987.77, 1174.66];
    this.tone({ freq: notes[Math.min(i, 2)], dur: 0.16, type: "triangle", vol: 0.16 });
    this.tone({ freq: notes[Math.min(i, 2)] * 2, at: 0.02, dur: 0.18, type: "sine", vol: 0.08 });
  }
  win(): void {
    const seq = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    seq.forEach((f, i) => {
      this.tone({ freq: f, at: i * 0.11, dur: 0.22, type: "square", vol: 0.12 });
      this.tone({ freq: f / 2, at: i * 0.11, dur: 0.24, type: "triangle", vol: 0.1 });
    });
    this.noise(0.44, 0.25, 0.07, 5000);
  }
  timeout(): void {
    const seq = [392, 330, 262, 196];
    seq.forEach((f, i) => this.tone({ freq: f, at: i * 0.16, dur: 0.22, type: "sawtooth", vol: 0.12 }));
  }

  /* ---------------- Chiptune loop ---------------- */

  startMusic(): void {
    if (!this.ctx || !this.musicOn || this.musicTimer !== null) return;
    this.nextStepTime = this.ctx.currentTime + 0.08;
    this.step = 0;
    this.musicTimer = window.setInterval(() => this.scheduler(), 30);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduler(): void {
    if (!this.ctx) return;
    const stepDur = 60 / 132 / 4; // 132 BPM, 16th notes
    while (this.nextStepTime < this.ctx.currentTime + 0.14) {
      this.scheduleStep(this.step, this.nextStepTime, stepDur);
      this.nextStepTime += stepDur;
      this.step = (this.step + 1) % 64;
    }
  }

  private musicTone(freq: number, t: number, dur: number, type: OscillatorType, vol: number): void {
    if (!this.ctx || !this.musicBus) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private musicHat(t: number, vol = 0.05): void {
    if (!this.ctx || !this.musicBus || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 7000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    src.connect(f);
    f.connect(g);
    g.connect(this.musicBus);
    src.start(t);
    src.stop(t + 0.06);
  }

  private scheduleStep(step: number, t: number, stepDur: number): void {
    // 4-bar progression: Am – F – C – G  (roots in Hz, bass octave)
    const roots = [110.0, 87.31, 130.81, 98.0]; // A2 F2 C3 G2
    const bar = Math.floor(step / 16);
    const root = roots[bar % 4];
    const s16 = step % 16;

    // driving bass on 0, 3, 6, 8, 11, 14
    if ([0, 3, 6, 8, 11, 14].includes(s16)) {
      this.musicTone(s16 === 6 || s16 === 14 ? root * 2 : root, t, stepDur * 2.4, "square", 0.075);
    }
    // sparkly arpeggio (chord tones) on even 16ths
    if (s16 % 2 === 0) {
      const chord = [1, 1.2, 1.5, 2];
      const mult = chord[(step / 2) % 4 | 0];
      this.musicTone(root * 4 * mult, t, stepDur * 1.7, "triangle", 0.045);
    }
    // hats on off-beats
    if (s16 % 2 === 1) this.musicHat(t, 0.035);
    // kick-ish thump on quarters
    if (s16 % 4 === 0) this.musicTone(55, t, stepDur * 3, "sine", 0.12);
  }
}

export const audio = new RetroAudio();

let hapticsEnabled = true;
export function setHapticsEnabled(v: boolean): void {
  hapticsEnabled = v;
}

export function haptic(pattern: number | number[]): void {
  if (!hapticsEnabled) return;
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(pattern);
  } catch {
    /* unsupported */
  }
}
