/*
 * A two-way radio: a voice made of buzz and formants that follows the vowels of the written line, so it sounds like
 * someone talking through bad static without being understood. No files. BaseRadio(ctx, out).talk(text, who) returns seconds.
 */
window.BaseRadio = (ctx, out) => {
  const FORMANTS = { a: [760, 1300], e: [480, 1900], i: [310, 2250], o: [480, 900], u: [340, 760] };
  const SYLLABLE_SECONDS = 0.135;
  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const filt = (type, hz, q) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; return f; };
  const hiss = (t, sec) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(t, Math.random() * 2); s.stop(t + sec); return s; };
  const curve = new Float32Array(257).map((_, i) => Math.tanh((i / 128 - 1) * 3.2));
  const beep = (t, hz, sec, v, to) => { const o = ctx.createOscillator(), g = gain(0); o.frequency.value = hz; g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, t + sec - 0.01); g.gain.linearRampToValueAtTime(0, t + sec); o.connect(g).connect(to); o.start(t); o.stop(t + sec + 0.01); };
  return {
    talk(text, who, v = 1) {
      const t0 = ctx.currentTime + 0.03, plain = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const parts = plain.match(/[aeiou]+|[bcdfghjklmnpqrstvwxyz]+|[.,!?:]+/g) ?? [];
      const bus = gain(v), low = filt('lowpass', 2900, 0.8), high = filt('highpass', 420, 0.8), dirt = ctx.createWaveShaper();
      dirt.curve = curve;
      const mix = gain(1); mix.connect(high).connect(dirt).connect(low).connect(bus).connect(out);
      const buzz = ctx.createOscillator(), voice = gain(0), f1 = filt('bandpass', 500, 5), f2 = filt('bandpass', 1500, 8), g2 = gain(0.75);
      buzz.type = 'sawtooth'; buzz.connect(voice); voice.connect(f1).connect(mix); voice.connect(f2).connect(g2).connect(mix);
      const breath = gain(0), base = who === 'suporte' ? 176 : 108;
      let t = t0 + 0.2, n = 0;
      for (const p of parts) {
        if (/[.,!?:]/.test(p)) { t += p[0] === ',' ? 0.12 : 0.26; n = 0; continue; }
        if (/[aeiou]/.test(p)) {
          const len = SYLLABLE_SECONDS * (0.85 + Math.random() * 0.4) + (p.length - 1) * 0.05, hz = base * (1.16 - Math.min(n++, 9) * 0.028 + Math.random() * 0.08);
          const [a, b] = FORMANTS[p[0]], [c, d] = FORMANTS[p[p.length - 1]];
          buzz.frequency.setTargetAtTime(hz, t, 0.03);
          f1.frequency.setTargetAtTime(a, t, 0.02); f2.frequency.setTargetAtTime(b, t, 0.02);
          f1.frequency.setTargetAtTime(c, t + len / 2, 0.03); f2.frequency.setTargetAtTime(d, t + len / 2, 0.03);
          voice.gain.setTargetAtTime(1.5, t, 0.012); voice.gain.setTargetAtTime(0.05, t + len - 0.03, 0.014);
          t += len;
        } else {
          const len = 0.035 + Math.min(p.length, 3) * 0.014, hard = /[sfxzcjt]/.test(p);
          breath.gain.setValueAtTime(hard ? 0.4 : 0.1, t); breath.gain.setValueAtTime(0, t + len); t += len;
        }
      }
      const end = t + 0.12, total = end - t0 + 0.28;
      voice.gain.setValueAtTime(0, end);
      buzz.start(t0); buzz.stop(end);
      hiss(t0, end - t0).connect(filt('highpass', 1800, 0.7)).connect(breath).connect(mix);
      const bed = gain(0.05); hiss(t0, end - t0 + 0.2).connect(bed).connect(mix);
      // the static swells now and then and eats a syllable
      for (let x = t0 + 0.6; x < end; x += 0.7 + Math.random() * 1.1) { bed.gain.setTargetAtTime(0.05 + Math.random() * 0.22, x, 0.02); bed.gain.setTargetAtTime(0.05, x + 0.1, 0.04); }
      const key = gain(0); key.gain.setValueAtTime(0.7, t0); key.gain.exponentialRampToValueAtTime(0.001, t0 + 0.13); key.gain.setValueAtTime(0.6, end + 0.1); key.gain.exponentialRampToValueAtTime(0.001, end + 0.27);
      hiss(t0, end - t0 + 0.28).connect(key).connect(mix);
      beep(end, who === 'suporte' ? 1320 : 980, 0.09, 0.22, bus);
      const last = hiss(t0, total); last.connect(gain(0)); last.onended = () => bus.disconnect();
      return total;
    },
  };
};
