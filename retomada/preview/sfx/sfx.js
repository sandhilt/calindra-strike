/*
 * Sounds of the zombie-map preview (a dark military base), all synthesised with WebAudio: no files, no network.
 * window.BaseSfx(ctx, out) returns the sounds. A one-shot builds its nodes when called and cuts them from the graph once
 * it has played. A bed (rain, lava, sprinkler, fire) runs until stop(), and set(v) eases its level toward v (0..1).
 * Style follows client/src/game/audio.ts and client/src/game/lava-gurgle.ts (read only).
 */
window.BaseSfx = (ctx, out) => {
  const sr = ctx.sampleRate;
  const TINY = 0.0001;
  /** Length of the shared noise buffer, in seconds: every noise source loops it from a random offset. */
  const NOISE_SECONDS = 4;
  /** Tuning value: how fast a bed's level follows set(v). */
  const BED_SMOOTH_SECONDS = 0.35;
  /** Tuning value: length of a thunder's rumble, in seconds, near or far. */
  const THUNDER_SECONDS = 3.2;

  const clamp01 = (x) => Math.min(1, Math.max(0, x));

  /** Seeded random numbers, so a seed (a person, a loop) always gives the same sound. */
  const mulberry32 = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  const gainNode = (g = 1) => {
    const node = ctx.createGain();
    node.gain.value = g;
    return node;
  };

  const noise = (() => {
    const buf = ctx.createBuffer(1, Math.round(sr * NOISE_SECONDS), sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  })();

  /** Buffers that are rendered once per context (the lava's bubbles, the fire's crackle) and reused by every call. */
  const loops = new Map();
  const loopOf = (key, seconds, fill) => {
    if (!loops.has(key)) {
      const buf = ctx.createBuffer(1, Math.round(sr * seconds), sr);
      fill(buf.getChannelData(0), mulberry32([...key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)));
      loops.set(key, buf);
    }
    return loops.get(key);
  };

  const noiseSrc = (t, rate = 1) => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    s.playbackRate.value = rate;
    s.start(t, Math.random() * (NOISE_SECONDS - 1));
    return s;
  };

  const loopSrc = (buf) => {
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.start(ctx.currentTime, Math.random() * buf.duration * 0.5);
    return s;
  };

  const filt = (type, hz, q = 0.7) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    return f;
  };

  /** When the source has ended, every node of its chain is cut from the graph. */
  const cleanupOn = (source, nodes) => {
    source.addEventListener('ended', () => {
      source.disconnect();
      for (const n of nodes) n.disconnect();
    }, { once: true });
  };

  /** source -> nodes in order -> dest, cut again when the source ends. */
  const chain = (source, nodes, dest) => {
    let prev = source;
    for (const n of nodes) {
      prev.connect(n);
      prev = n;
    }
    prev.connect(dest);
    cleanupOn(source, nodes);
  };

  /** Exponential envelope: a fast rise to `peak`, then a decay to silence over `decay` seconds. */
  const pluck = (g, t, peak, attack, decay) => {
    g.gain.setValueAtTime(TINY, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, TINY), t + attack);
    g.gain.exponentialRampToValueAtTime(TINY, t + attack + decay);
  };

  /** Linear envelope: rise, hold at `peak`, fall to zero. The total is attack + hold + release. */
  const swell = (g, t, peak, attack, hold, release) => {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + attack + hold);
    g.gain.linearRampToValueAtTime(0, t + attack + hold + release);
  };

  /** A noise burst with a fast attack and a decaying tail, through one filter. */
  const hit = (dest, t, { type = 'bandpass', hz, q = 0.7, peak, attack = 0.002, decay = 0.1, rate = 1 }) => {
    const s = noiseSrc(t, rate);
    const g = gainNode(0);
    pluck(g, t, peak, attack, decay);
    chain(s, [filt(type, hz, q), g], dest);
    s.stop(t + attack + decay + 0.02);
  };

  /** An oscillator sliding from f0 to f1 over `dur` seconds, optionally through a filter first. */
  const tone = (dest, t, wave, f0, f1, dur, peak, { attack = 0.003, filter = null } = {}) => {
    const o = ctx.createOscillator();
    o.type = wave;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = gainNode(0);
    pluck(g, t, peak, attack, dur - attack);
    chain(o, filter ? [filter, g] : [g], dest);
    o.start(t);
    o.stop(t + dur + 0.02);
  };

  /**
   * A looping bed. `wire(master)` starts its sources, connects them to `master` and returns them. The bed's level is
   * `master`, which starts silent and follows set(v) through a smooth exponential ease.
   */
  const bed = (level, wire) => {
    const master = gainNode(0);
    master.connect(out);
    const sources = wire(master);
    for (const s of sources) s.addEventListener('ended', () => master.disconnect(), { once: true });
    let stopped = false;
    return {
      set(v) {
        if (stopped) return;
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(clamp01(v) * level, now, BED_SMOOTH_SECONDS);
      },
      stop() {
        if (stopped) return;
        stopped = true;
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(0, now, 0.15);
        for (const s of sources) s.stop(now + 1);
      },
    };
  };

  /** One burst of a cough: breath through three formant bands that slide down, a short buzzing voice and a plosive. */
  const coughBurst = (t, amp, pitch, f1, f2, dur) => {
    const s = noiseSrc(t);
    const sum = gainNode(1);
    const throat = gainNode(0);
    pluck(throat, t, 0.5 * amp, 0.012, dur);
    const bands = [[f1, 6], [f2, 9], [f2 * 1.7, 12]].map(([hz, q]) => {
      const band = filt('bandpass', hz, q);
      band.frequency.setValueAtTime(hz, t);
      band.frequency.linearRampToValueAtTime(hz * 0.8, t + dur);
      s.connect(band).connect(sum);
      return band;
    });
    sum.connect(throat).connect(out);
    s.stop(t + dur + 0.02);
    cleanupOn(s, [sum, throat, ...bands]);
    tone(out, t, 'sawtooth', pitch * 1.1, pitch * 0.85, dur * 1.1, 0.35 * amp, { attack: 0.008, filter: filt('bandpass', f1, 4) });
    hit(out, t, { type: 'lowpass', hz: 1100, q: 0.7, peak: 0.45 * amp, attack: 0.002, decay: 0.04 });
  };

  /** Thunder's rolling body: a low noise swell with a deep sine under it, both dying out at `dur`. */
  const rumble = (t, level, lowpassHz, dur) => {
    const body = noiseSrc(t);
    const g = gainNode(0);
    swell(g, t, level, 0.25, dur - 1.45, 1.2);
    chain(body, [filt('lowpass', lowpassHz, 0.8), g], out);
    body.stop(t + dur + 0.02);
    tone(out, t, 'sine', 52, 34, dur, level * 0.4, { attack: 0.25 });
  };

  /** A big plant dying (falling) or coming back (rising): a turbine whine, a hum, relay ticks and one bang. */
  const plant = (v, rising) => {
    const t = ctx.currentTime;
    const dur = 1.5;
    const whine = ctx.createOscillator();
    whine.type = 'sawtooth';
    whine.frequency.setValueAtTime(rising ? 18 : 120, t);
    whine.frequency.exponentialRampToValueAtTime(rising ? 120 : 18, t + dur);
    const whineGain = gainNode(0);
    if (rising) swell(whineGain, t, 0.3 * v, 0.5, 0.5, 0.5);
    else swell(whineGain, t, 0.3 * v, 0.01, 0.99, 0.5);
    chain(whine, [filt('lowpass', 900, 0.8), whineGain], out);
    whine.start(t);
    whine.stop(t + dur + 0.02);

    const hum = ctx.createOscillator();
    hum.type = 'sine';
    hum.frequency.setValueAtTime(rising ? 36 : 60, t);
    hum.frequency.linearRampToValueAtTime(rising ? 60 : 36, t + dur);
    const humGain = gainNode(0);
    swell(humGain, t, 0.18 * v, 0.2, 1.0, 0.3);
    chain(hum, [humGain], out);
    hum.start(t);
    hum.stop(t + dur + 0.02);

    for (let i = 0; i < 5; i++) {
      hit(out, t + 0.1 + Math.random() * 1.1, { type: 'highpass', hz: 2000 + Math.random() * 1500, q: 1, peak: 0.2 * v, attack: 0.001, decay: 0.012 });
    }
    tone(out, t + (rising ? 1.3 : 1.2), 'sine', 90, 40, 0.2, 0.35 * v, { attack: 0.003 });
  };

  /** Bubbles of the lava: a pre-rendered 4 s loop of rising pops, the same shape as the lava gurgle in the game. */
  const lavaPops = () => loopOf('lava', 4, (d, rnd) => {
    for (let at = rnd() * 0.2; at < 3.7; at += 0.15 + rnd() * 0.5) {
      const hz = 180 + 160 * rnd();
      const n = Math.round((0.07 + 0.05 * rnd()) * sr);
      const start = Math.round(at * sr);
      for (let i = 0; i < n && start + i < d.length; i++) {
        const u = i / n;
        const rise = Math.sin(2 * Math.PI * hz * (i / sr) * (1 + u / 2));
        d[start + i] += rise * 0.4 * (1 - u) ** 2 * Math.min(1, i / (0.003 * sr));
      }
    }
  });

  /** Crackle of the fire: a pre-rendered 3 s loop of short, uneven clicks. */
  const fireCrackle = () => loopOf('fire', 3, (d, rnd) => {
    const len = Math.round(0.012 * sr);
    for (let k = 0; k < 90; k++) {
      const start = Math.floor(rnd() * (d.length - len));
      const amp = 0.2 + 0.8 * rnd() ** 3;
      for (let i = 0; i < len; i++) d[start + i] += (rnd() * 2 - 1) * amp * Math.exp(-i / (0.0015 * sr));
    }
  });

  return {
    /** One dry Geiger tick, about 3 ms. Called up to 40 times a second, so it stays two nodes. */
    geiger(v) {
      const t = ctx.currentTime;
      hit(out, t, { hz: 3800 + Math.random() * 1200, q: 1.1, peak: 0.8 * v, attack: 0.0003, decay: 0.0026, rate: 0.9 + Math.random() * 0.2 });
      tone(out, t, 'square', 2200, 1600, 0.003, 0.12 * v, { attack: 0.0002 });
    },

    /** A human cough: two bursts. The seed sets the voice's pitch and formants, so people differ. */
    cough(v, seed = 1) {
      const rnd = mulberry32(seed);
      const pitch = 115 + rnd() * 120;
      const f1 = 650 + rnd() * 450;
      const f2 = f1 * (1.9 + rnd() * 0.9);
      const t = ctx.currentTime;
      coughBurst(t, v, pitch, f1, f2, 0.11);
      coughBurst(t + 0.36 + rnd() * 0.1, v * 0.75, pitch * 0.93, f1 * 1.06, f2, 0.1);
    },

    /** Thunder: a crack and a 3 s rumble when near, only the far rumble otherwise. */
    thunder(v, near) {
      const t = ctx.currentTime;
      if (near) {
        hit(out, t, { type: 'highpass', hz: 1500, q: 0.6, peak: 0.45 * v, attack: 0.002, decay: 0.3 });
        hit(out, t, { type: 'lowpass', hz: 420, q: 0.7, peak: 0.3 * v, attack: 0.004, decay: 0.6 });
      }
      rumble(t + (near ? 0.1 : 0), near ? 0.9 * v : 0.8 * v, near ? 260 : 150, THUNDER_SECONDS);
    },

    /** Rain on the roof: a looping bed, silent until set(v). */
    rain() {
      return bed(0.16, (master) => {
        const now = ctx.currentTime;
        const hiss = noiseSrc(now);
        chain(hiss, [filt('highpass', 1800), filt('lowpass', 7000), gainNode(1)], master);
        const body = noiseSrc(now);
        chain(body, [filt('bandpass', 600, 0.5), gainNode(0.35)], master);
        return [hiss, body];
      });
    },

    /** A pair of fighters low overhead: the roar arrives, peaks and trails away. */
    jet(v) {
      const t = ctx.currentTime;
      for (const [type, hz, q, peak] of [['lowpass', 420, 0.7, 0.55], ['bandpass', 1900, 0.8, 0.22]]) {
        const s = noiseSrc(t);
        const g = gainNode(0.0001);
        g.gain.exponentialRampToValueAtTime(peak * v + 0.0002, t + 1.6);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 5.2);
        const f = filt(type, hz, q);
        f.frequency.setValueAtTime(hz * 1.5, t);
        f.frequency.exponentialRampToValueAtTime(hz * 0.5, t + 5);
        chain(s, [f, g], out);
        s.stop(t + 5.3);
      }
    },

    /** A helicopter passing: blade beats, level set by distance. */
    chopper() {
      return bed(0.5, (master) => {
        const now = ctx.currentTime;
        const air = noiseSrc(now);
        const beat = gainNode(0.5);
        const lfo = ctx.createOscillator();
        lfo.type = 'sawtooth';
        lfo.frequency.value = 11;
        const depth = gainNode(0.5);
        lfo.connect(depth);
        depth.connect(beat.gain);
        lfo.start(now);
        chain(air, [filt('lowpass', 520, 0.8), beat], master);
        return [air, lfo];
      });
    },

    /** Desert wind: a low body and a whistle that wander. */
    wind() {
      return bed(0.3, (master) => {
        const now = ctx.currentTime;
        const body = noiseSrc(now);
        chain(body, [filt('bandpass', 260, 0.6), gainNode(1)], master);
        const whistle = noiseSrc(now);
        const band = filt('bandpass', 900, 9);
        chain(whistle, [band, gainNode(0.5)], master);
        const sway = ctx.createOscillator();
        sway.frequency.value = 0.17;
        const depth = gainNode(380);
        sway.connect(depth);
        depth.connect(band.frequency);
        sway.start(now);
        return [body, whistle, sway];
      });
    },

    /** A quake of `seconds` (at least 2): a deep rumble with creaks and falling debris. */
    quake(seconds = 3, v = 1) {
      const len = Math.max(2, seconds);
      const t = ctx.currentTime;
      const end = t + len;

      const body = noiseSrc(t);
      const bodyGain = gainNode(0);
      swell(bodyGain, t, 1.2 * v, 0.6, len - 2.0, 1.4);
      chain(body, [filt('lowpass', 180, 0.8), bodyGain], out);
      body.stop(end + 0.02);

      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(44, t);
      sub.frequency.linearRampToValueAtTime(28, end);
      const subGain = gainNode(0);
      swell(subGain, t, 0.5 * v, 0.5, len - 1.9, 1.4);
      chain(sub, [subGain], out);
      sub.start(t);
      sub.stop(end + 0.02);

      for (let i = 0; i < Math.round(len * 2); i++) {
        hit(out, t + Math.random() * (len - 0.5), { hz: 260 + Math.random() * 240, q: 14, peak: 0.12 * v, attack: 0.06, decay: 0.25 });
      }
      for (let i = 0; i < Math.round(len * 8); i++) {
        hit(out, t + len * 0.9 * Math.random() ** 1.8, { type: 'highpass', hz: 900 + Math.random() * 1600, q: 0.8, peak: 0.1 * v, attack: 0.001, decay: 0.03 + Math.random() * 0.08 });
      }
      hit(out, t + len * 0.45, { type: 'lowpass', hz: 320, q: 0.7, peak: 0.45 * v, attack: 0.002, decay: 0.5 });
    },

    /** Lava under the floor: a low wet bed under bubble pops. */
    lava() {
      return bed(0.5, (master) => {
        const now = ctx.currentTime;
        const body = noiseSrc(now);
        chain(body, [filt('lowpass', 420, 0.6), gainNode(0.9)], master);
        const pops = loopSrc(lavaPops());
        chain(pops, [gainNode(0.8)], master);
        return [body, pops];
      });
    },

    /** Steam from a pipe: a 1.5 s hiss. */
    steam(v) {
      const t = ctx.currentTime;
      const s = noiseSrc(t);
      const g = gainNode(0);
      swell(g, t, 0.3 * v, 0.15, 0.85, 0.5);
      chain(s, [filt('highpass', 2800, 0.6), filt('lowpass', 9000, 0.6), g], out);
      s.stop(t + 1.52);
    },

    /** Sprinkler water: a looping spray bed that flutters a little. */
    sprinkler() {
      return bed(0.2, (master) => {
        const now = ctx.currentTime;
        const spray = noiseSrc(now);
        const flutter = gainNode(0.8);
        const wobble = ctx.createOscillator();
        wobble.frequency.value = 6;
        const depth = gainNode(0.25);
        wobble.connect(depth).connect(flutter.gain);
        wobble.start(now);
        cleanupOn(wobble, [depth]);
        chain(spray, [filt('bandpass', 2800, 0.8), filt('lowpass', 7000), flutter], master);
        return [spray, wobble];
      });
    },

    /** Fire: a looping roar with crackle on top. */
    fire() {
      return bed(0.3, (master) => {
        const now = ctx.currentTime;
        const roar = noiseSrc(now);
        chain(roar, [filt('lowpass', 380, 0.6), gainNode(1.2)], master);
        const crackle = loopSrc(fireCrackle());
        chain(crackle, [gainNode(1)], master);
        return [roar, crackle];
      });
    },

    /** An electric short circuit: a harsh buzz that wanders, with a few sparks. About 0.4 s. */
    spark(v) {
      const t = ctx.currentTime;
      const buzz = ctx.createOscillator();
      buzz.type = 'sawtooth';
      buzz.frequency.setValueAtTime(110, t);
      for (let i = 1; i <= 8; i++) buzz.frequency.setValueAtTime(90 + Math.random() * 140, t + i * 0.05);
      const band = filt('bandpass', 1500, 1.5);
      band.frequency.setValueAtTime(1500, t);
      band.frequency.linearRampToValueAtTime(2600, t + 0.2);
      band.frequency.linearRampToValueAtTime(1200, t + 0.4);
      const g = gainNode(0);
      swell(g, t, 0.35 * v, 0.01, 0.3, 0.09);
      chain(buzz, [band, g], out);
      buzz.start(t);
      buzz.stop(t + 0.42);
      for (let i = 0; i < 6; i++) {
        hit(out, t + Math.random() * 0.36, { type: 'highpass', hz: 3500, q: 0.8, peak: 0.35 * v, attack: 0.001, decay: 0.015 });
      }
    },

    /** A hydraulic sliding door: a climbing motor whine, fluid hiss and a latch at the end. About 0.5 s. */
    door(v) {
      const t = ctx.currentTime;
      const motor = ctx.createOscillator();
      motor.type = 'sawtooth';
      motor.frequency.setValueAtTime(70, t);
      motor.frequency.exponentialRampToValueAtTime(130, t + 0.5);
      const motorGain = gainNode(0);
      swell(motorGain, t, 0.12 * v, 0.08, 0.3, 0.12);
      chain(motor, [filt('lowpass', 600, 1), motorGain], out);
      motor.start(t);
      motor.stop(t + 0.52);

      const hiss = noiseSrc(t);
      const hissGain = gainNode(0);
      swell(hissGain, t, 0.14 * v, 0.05, 0.3, 0.15);
      chain(hiss, [filt('bandpass', 1400, 0.8), hissGain], out);
      hiss.stop(t + 0.52);

      tone(out, t + 0.44, 'sine', 95, 48, 0.08, 0.45 * v, { attack: 0.002 });
    },

    /** A heavy steel shutter closing: a rattle of ratchet clacks that quicken, then the slam. About 2.1 s. */
    slam(v) {
      const t = ctx.currentTime;
      const impactAt = 1.0;
      for (let i = 0; i < 12; i++) {
        const at = t + impactAt * (1 - (1 - i / 12) ** 2);
        hit(out, at, { hz: 1700 + Math.random() * 900, q: 3, peak: 0.22 * v, attack: 0.001, decay: 0.03 });
      }
      const T = t + impactAt;
      tone(out, T, 'sine', 72, 26, 1.1, 0.4 * v, { attack: 0.003 });
      tone(out, T, 'sine', 205, 200, 0.9, 0.08 * v);
      tone(out, T, 'triangle', 415, 410, 0.7, 0.07 * v);
      tone(out, T, 'sine', 760, 740, 0.45, 0.04 * v);
      hit(out, T, { type: 'lowpass', hz: 900, q: 0.6, peak: 0.3 * v, attack: 0.001, decay: 0.25 });
      hit(out, T, { hz: 2500, q: 6, peak: 0.08 * v, attack: 0.002, decay: 0.6 });
    },

    /** One 0.9 s military alarm blast: two tones sweeping up and back down, a fifth apart. */
    klaxon(v) {
      const t = ctx.currentTime;
      const sweep = (wave, from, to, peak) => {
        const o = ctx.createOscillator();
        o.type = wave;
        o.frequency.setValueAtTime(from, t);
        o.frequency.linearRampToValueAtTime(to, t + 0.45);
        o.frequency.linearRampToValueAtTime(from, t + 0.9);
        const g = gainNode(0);
        swell(g, t, peak, 0.02, 0.8, 0.08);
        chain(o, [filt('lowpass', 2600, 0.7), g], out);
        o.start(t);
        o.stop(t + 0.92);
      };
      sweep('sawtooth', 620, 1180, 0.2 * v);
      sweep('square', 930, 1770, 0.08 * v);
    },

    /** A big electric plant going dark: about 1.5 s. */
    powerDown(v) {
      plant(v, false);
    },

    /** A big electric plant coming back: about 1.5 s. */
    powerUp(v) {
      plant(v, true);
    },

    /** Underwater gurgle: a muffled wash with bubbles rising through it, thinning out. About 2.2 s. */
    drown(v) {
      const t = ctx.currentTime;
      const dur = 2.2;
      const body = noiseSrc(t);
      const bodyGain = gainNode(0);
      swell(bodyGain, t, 0.9 * v, 0.3, 1.5, 0.4);
      chain(body, [filt('lowpass', 380, 0.7), bodyGain], out);
      body.stop(t + dur + 0.02);
      let at = 0.1;
      let gap = 0.1;
      while (at < dur - 0.1) {
        const hz = 180 + Math.random() * 160;
        tone(out, t + at, 'sine', hz, hz * 1.9, 0.07 + Math.random() * 0.05, 0.12 * v, { attack: 0.004 });
        at += gap * (0.6 + 0.8 * Math.random());
        gap *= 1.05;
      }
    },
  };
};
