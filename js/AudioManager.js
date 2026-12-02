// ===== AudioManager: fully synthesised sound (no audio files, nothing fetched at runtime) =====
// Effects are triggered by the animators at the exact frame a hoof / foot / wheel / blade lands.
// Master / effects / ambience volumes and a mute switch; the AudioContext is created on first user gesture.
(function (root) {
  'use strict';

  class AudioManager {
    constructor() {
      this.ctx = null; this.muted = false; this.vol = { master: 0.7, sfx: 0.9, amb: 0.35 };
      this.voices = 0; this.ambOn = false; this.alt = 0;
      try { const s = JSON.parse(localStorage.getItem('chaturanga.audio') || 'null'); if (s) { Object.assign(this.vol, s.vol || {}); this.muted = !!s.muted; } } catch (e) { /* storage unavailable */ }
    }
    save() { try { localStorage.setItem('chaturanga.audio', JSON.stringify({ vol: this.vol, muted: this.muted })); } catch (e) { /* ignore */ } }

    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        const c = this.ctx = new AC();
        this.master = c.createGain(); this.sfx = c.createGain(); this.amb = c.createGain();
        const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
        this.sfx.connect(this.master); this.amb.connect(this.master); this.master.connect(comp); comp.connect(c.destination);
        const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noise = buf; this.apply();
        // short synthetic room reverb for gongs / conch
        const irLen = c.sampleRate * 1.6, ir = c.createBuffer(2, irLen, c.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const dd = ir.getChannelData(ch); for (let i = 0; i < irLen; i++) dd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 2.6); }
        this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.35; this.verb.connect(vg); vg.connect(this.sfx);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      if (!this.ambOn) this.startAmbience();
    }
    apply() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.vol.master, t, 0.03);
      this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.03); this.amb.gain.setTargetAtTime(this.vol.amb, t, 0.05);
    }
    setVolume(kind, v) { this.vol[kind] = Math.max(0, Math.min(1, v)); this.apply(); this.save(); }
    setMuted(m) { this.muted = m; this.apply(); this.save(); }
    toggleMute() { this.setMuted(!this.muted); return this.muted; }

    // ---- building blocks ----
    _env(g, t, a, peak, d) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
    _noise(t, dur, type, f1, f2, peak, a, q, to) {
      const c = this.ctx; if (!c || this.voices > 28) return;
      const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = 0.8 + Math.random() * 0.4;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f1, t); if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur); f.Q.value = q || 0.8;
      const g = c.createGain(); this._env(g, t, a || 0.004, peak, dur);
      s.connect(f); f.connect(g); g.connect(to || this.sfx); s.start(t, Math.random()); s.stop(t + dur + (a || 0.004) + 0.05);
      this.voices++; s.onended = () => this.voices--;
    }
    _tone(t, type, f1, f2, dur, peak, a, to, detune) {
      const c = this.ctx; if (!c || this.voices > 28) return null;
      const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f1, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      if (detune) o.detune.value = detune;
      const g = c.createGain(); this._env(g, t, a || 0.004, peak, dur);
      o.connect(g); g.connect(to || this.sfx); o.start(t); o.stop(t + dur + (a || 0.004) + 0.05);
      this.voices++; o.onended = () => this.voices--; return { o, g };
    }

    // ---- named sounds ----
    play(name, o) {
      if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
      const f = this['_' + name]; if (!f) return;
      try { f.call(this, this.ctx.currentTime + 0.005, o || {}); } catch (e) { /* audio must never break gameplay */ }
    }
    _select(t) { this._tone(t, 'triangle', 760, 520, 0.09, 0.18); this._noise(t, 0.04, 'bandpass', 1800, 0, 0.12); }
    _place(t) { this._tone(t, 'sine', 180, 90, 0.12, 0.35); this._noise(t, 0.05, 'lowpass', 900, 0, 0.25); }
    _hoof(t, o) { const v = (this.alt = (this.alt + 1) % 2) ? 1 : 0.85; this._noise(t, 0.07, 'bandpass', 1100 * v, 500, 0.5 * (o.gain || 1), 0.002, 1.2); this._tone(t, 'sine', 150 * v, 70, 0.1, 0.35 * (o.gain || 1)); }
    _step(t, o) { this._noise(t, 0.07, 'lowpass', 650, 250, 0.3 * (o.gain || 1), 0.004); this._tone(t, 'sine', 95, 55, 0.09, 0.2 * (o.gain || 1)); }
    _stomp(t, o) { this._tone(t, 'sine', 62, 30, 0.34, 0.8 * (o.gain || 1), 0.004); this._noise(t, 0.25, 'lowpass', 280, 90, 0.5 * (o.gain || 1), 0.004); this._noise(t + 0.01, 0.1, 'bandpass', 1500, 600, 0.1, 0.002); }
    _wheel(t, o) { this._noise(t, 0.16, 'lowpass', 260, 140, 0.35 * (o.gain || 1), 0.02); this._noise(t, 0.03, 'bandpass', 2400, 0, 0.12, 0.001, 3); this._tone(t, 'square', 70, 60, 0.12, 0.05); }
    _swish(t, o) { this._noise(t, o.dur || 0.22, 'bandpass', 500, 3200, 0.38, 0.05, 1.5); }
    _clash(t, o) {
      const g = o.gain || 1; this._noise(t, 0.09, 'highpass', 3500, 0, 0.6 * g, 0.001);
      [1180, 1830, 2760, 3910].forEach((f, i) => this._tone(t, 'sine', f * (1 + i * 0.003), f * 0.985, 0.45 - i * 0.07, 0.14 * g, 0.001));
      this._tone(t, 'sine', 140, 80, 0.14, 0.3 * g);
    }
    _shield(t, o) { const g = o.gain || 1; this._tone(t, 'sine', 210, 70, 0.2, 0.7 * g); this._noise(t, 0.1, 'bandpass', 900, 400, 0.45 * g); this._noise(t, 0.05, 'highpass', 4000, 0, 0.18 * g); }
    _impact(t, o) { const g = o.gain || 1; this._tone(t, 'sine', 100, 34, 0.5, 0.95 * g, 0.003); this._noise(t, 0.35, 'lowpass', 600, 120, 0.6 * g, 0.003); this._noise(t, 0.08, 'bandpass', 1800, 900, 0.3 * g); }
    _fall(t, o) { const g = o.gain || 1; this._tone(t, 'sine', 70, 28, 0.55, 0.8 * g, 0.01); this._noise(t, 0.5, 'lowpass', 420, 90, 0.5 * g, 0.01); }
    _arrow(t) { this._noise(t, 0.16, 'bandpass', 1200, 3600, 0.3, 0.01, 2); this._tone(t, 'triangle', 220, 120, 0.1, 0.18); }
    _neigh(t) {
      const a = this._tone(t, 'sawtooth', 620, 1250, 0.35, 0.28, 0.03); if (!a) return;
      a.o.frequency.exponentialRampToValueAtTime(520, t + 0.75);
      const lfo = this.ctx.createOscillator(), lg = this.ctx.createGain(); lfo.frequency.value = 22; lg.gain.value = 55; lfo.connect(lg); lg.connect(a.o.frequency); lfo.start(t); lfo.stop(t + 0.9);
      const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 2; a.g.disconnect(); a.g.connect(f); f.connect(this.sfx);
      this._env(a.g, t, 0.04, 0.3, 0.7); this._noise(t, 0.6, 'bandpass', 2600, 1400, 0.1, 0.05);
    }
    _trumpet(t) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter(), f2 = this.ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(240, t); o.frequency.linearRampToValueAtTime(520, t + 0.28); o.frequency.linearRampToValueAtTime(430, t + 0.9); o.frequency.linearRampToValueAtTime(300, t + 1.3);
      const lfo = this.ctx.createOscillator(), lg = this.ctx.createGain(); lfo.frequency.value = 17; lg.gain.value = 14; lfo.connect(lg); lg.connect(o.frequency);
      f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 3; f2.type = 'peaking'; f2.frequency.value = 1900; f2.gain.value = 8;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.1); g.gain.setValueAtTime(0.5, t + 0.9); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
      o.connect(f); f.connect(f2); f2.connect(g); g.connect(this.sfx); g.connect(this.verb);
      o.start(t); lfo.start(t); o.stop(t + 1.5); lfo.stop(t + 1.5);
      this._noise(t, 1.1, 'bandpass', 1400, 900, 0.12, 0.08);
    }
    _drum(t, o) { const g = o.gain || 1; this._tone(t, 'sine', 120, 52, 0.5, 0.9 * g, 0.004, this.sfx); this._noise(t, 0.12, 'bandpass', 500, 200, 0.4 * g); this._tone(t, 'sine', 120, 52, 0.5, 0.2, 0.004, this.verb); }
    _bell(t, o) { const f0 = o.f || 440; [1, 2.76, 5.4, 8.93].forEach((m, i) => { const x = this._tone(t, 'sine', f0 * m, f0 * m * 0.998, 1.6 - i * 0.3, 0.3 / (i + 1), 0.002); if (x) x.g.connect(this.verb); }); }
    _gong(t) { [1, 1.5, 2.02, 2.76, 3.9].forEach((m, i) => { const x = this._tone(t, 'sine', 82 * m, 82 * m * 0.99, 3.2 - i * 0.4, 0.5 / (i + 1), 0.01); if (x) x.g.connect(this.verb); }); this._noise(t, 1.2, 'lowpass', 900, 150, 0.3, 0.02); }
    _check(t) { this._bell(t, { f: 392 }); this._bell(t + 0.28, { f: 392 }); this._drum(t, { gain: 0.7 }); }
    _checkmate(t) { this._gong(t); this._drum(t, { gain: 1 }); this._drum(t + 0.4, { gain: 0.8 }); this._drum(t + 0.8, { gain: 1 }); this._conch(t + 1.2, { low: 1 }); }
    _conch(t, o) {                 // shankh: swelling nasal horn with overtones
      const base = o.low ? 146.8 : 233, d = 2.2;
      [1, 2, 3, 4].forEach((m, i) => {
        const x = this._tone(t, i % 2 ? 'sawtooth' : 'triangle', base * m, base * m * 1.01, d, 0.14 / (i + 1), 0.45);
        if (x) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1300; x.g.disconnect(); x.g.connect(f); f.connect(this.sfx); f.connect(this.verb); }
      });
    }
    _pluck(t, o) { const f = o.f || 330; const x = this._tone(t, 'triangle', f * 1.02, f, 1.0, 0.3, 0.002); this._tone(t, 'sine', f * 2.01, f * 2, 0.5, 0.1, 0.002); this._noise(t, 0.04, 'bandpass', f * 6, 0, 0.1); if (x) x.g.connect(this.verb); }
    _victory(t) {                  // conch + sitar-like arpeggio in raga Bhairav
      this._conch(t, {}); const sc = [261.6, 277.2, 329.6, 349.2, 392, 415.3, 493.9, 523.3];
      [0, 2, 4, 7, 4, 6, 7].forEach((n, i) => this._pluck(t + 0.5 + i * 0.22, { f: sc[n] }));
      this._drum(t + 0.6, { gain: 0.6 }); this._drum(t + 1.4, { gain: 0.8 });
    }
    _promote(t) { [523, 659, 784, 1047].forEach((f, i) => this._bell(t + i * 0.1, { f })); this._swish(t, { dur: 0.5 }); }
    _flourish(t) { [392, 523, 659].forEach((f, i) => this._pluck(t + i * 0.08, { f })); this._swish(t, {}); }

    // ---- ambience: wind, tanpura drone, fire crackle ----
    startAmbience() {
      const c = this.ctx; this.ambOn = true;
      const w = c.createBufferSource(); w.buffer = this.noise; w.loop = true;
      const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 420; wf.Q.value = 0.7;
      const wg = c.createGain(); wg.gain.value = 0.18;
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.13; lg.gain.value = 0.1; lfo.connect(lg); lg.connect(wg.gain); lfo.start();
      w.connect(wf); wf.connect(wg); wg.connect(this.amb); w.start();
      // tanpura: Sa-Pa-Sa-Sa strings, detuned and slowly breathing
      [65.4, 98, 130.8, 130.8].forEach((f, i) => {
        const o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter(), l2 = c.createOscillator(), lg2 = c.createGain();
        o.type = 'sawtooth'; o.frequency.value = f * (i === 3 ? 1.004 : 1); lp.type = 'lowpass'; lp.frequency.value = 520;
        g.gain.value = 0.035; l2.frequency.value = 0.18 + i * 0.07; lg2.gain.value = 0.03; l2.connect(lg2); lg2.connect(g.gain); l2.start(i);
        o.connect(lp); lp.connect(g); g.connect(this.amb); o.start();
      });
      const crack = () => {
        if (!this.ctx) return;
        if (!this.muted && this.ctx.state === 'running') { const t = this.ctx.currentTime; this._noise(t, 0.02 + Math.random() * 0.03, 'highpass', 2500 + Math.random() * 3000, 0, 0.05 + Math.random() * 0.06, 0.001, 1, this.amb); }
        this._crackT = setTimeout(crack, 90 + Math.random() * 380);
      };
      crack();
    }
  }

  root.AudioManager = AudioManager;
})(window);
