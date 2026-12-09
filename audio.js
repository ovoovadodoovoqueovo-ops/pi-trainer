// Sintetizador Web Audio API com 2 modos selecionáveis e volumes equalizados (curva psicoacústica + compressor):
// 1) 'classic': Escala musical clássica original (Dó4 a Mi5, timbre uniforme tipo marimba/piano)
// 2) 'varied':  10 instrumentos/efeitos bem diferentes entre si com volume percebido equilibrado

const CLASSIC_NOTES = {
  '0': { freq: 261.63, label: 'Dó' },   // C4
  '1': { freq: 293.66, label: 'Ré' },   // D4
  '2': { freq: 329.63, label: 'Mi' },   // E4
  '3': { freq: 349.23, label: 'Fá' },   // F4
  '4': { freq: 392.00, label: 'Sol' },  // G4
  '5': { freq: 440.00, label: 'Lá' },   // A4
  '6': { freq: 493.88, label: 'Si' },   // B4
  '7': { freq: 523.25, label: 'Dó⁺' },  // C5
  '8': { freq: 587.33, label: 'Ré⁺' },  // D5
  '9': { freq: 659.25, label: 'Mi⁺' },  // E5
};

const VARIED_NOTES = {
  '0': { freq: 130.81, label: 'Grave',   voice: 'sub' },      // C3 - Bumbo / Sub-grave audível em PC e celular
  '1': { freq: 164.81, label: 'Baixo',   voice: 'pluck' },    // E3 - Baixo Synth Pluck suave
  '2': { freq: 220.00, label: 'Madeira', voice: 'marimba' },  // A3 - Marimba oca encorpada
  '3': { freq: 261.63, label: 'Órgão',   voice: 'organ' },    // C4 - Acorde quente equilibrado
  '4': { freq: 329.63, label: '8-Bit',   voice: 'chip' },     // E4 - Arcade 8-bit nivelado
  '5': { freq: 392.00, label: 'Vibra',   voice: 'vibra' },    // G4 - Vibrafone com vibrato
  '6': { freq: 493.88, label: 'Zap',     voice: 'zap' },      // B4 - Synth glide melódico
  '7': { freq: 587.33, label: 'Sino',    voice: 'bell' },     // D5 - Sino metálico suave
  '8': { freq: 698.46, label: 'Bolha',   voice: 'bubble' },   // F5 - Gota / bolha d'água
  '9': { freq: 880.00, label: 'Cristal', voice: 'crystal' },  // A5 - Cristal duplo delicado
};

class PiAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterOut = null;
    this.muted = localStorage.getItem('pi_trainer_muted') === 'true';
    const savedMode = localStorage.getItem('pi_trainer_sound_mode');
    this.soundMode = savedMode === 'classic' ? 'classic' : 'varied';
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();

        // Compressor/nivelador suave no barramento mestre para evitar picos e uniformizar o volume
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-18, this.ctx.currentTime);
        comp.knee.setValueAtTime(12, this.ctx.currentTime);
        comp.ratio.setValueAtTime(4.5, this.ctx.currentTime);
        comp.attack.setValueAtTime(0.003, this.ctx.currentTime);
        comp.release.setValueAtTime(0.12, this.ctx.currentTime);

        const masterGain = this.ctx.createGain();
        masterGain.gain.setValueAtTime(0.92, this.ctx.currentTime);

        comp.connect(masterGain);
        masterGain.connect(this.ctx.destination);
        this.masterOut = comp;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  get dest() {
    return this.masterOut || (this.ctx && this.ctx.destination);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    localStorage.setItem('pi_trainer_muted', String(this.muted));
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  setSoundMode(mode) {
    this.soundMode = mode === 'classic' ? 'classic' : 'varied';
    localStorage.setItem('pi_trainer_sound_mode', this.soundMode);
    return this.soundMode;
  }

  toggleSoundMode() {
    return this.setSoundMode(this.soundMode === 'varied' ? 'classic' : 'varied');
  }

  getPalette() {
    return this.soundMode === 'classic' ? CLASSIC_NOTES : VARIED_NOTES;
  }

  getNoteInfo(digit) {
    return this.getPalette()[String(digit)] || { freq: 440, label: '' };
  }

  playDigit(digit) {
    if (this.muted) return;
    const key = String(digit);

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (this.soundMode === 'classic') {
      this._playClassicNote(ctx, CLASSIC_NOTES[key]);
    } else {
      this._playVariedNote(ctx, VARIED_NOTES[key]);
    }
  }

  // Modo original ("Notas Clássicas"): escala musical uniforme com compensação leve de agudos
  _playClassicNote(ctx, note) {
    if (!note) return;
    const now = ctx.currentTime;
    const out = this.dest;

    // Notas mais agudas precisam de ganho levemente menor para soarem no mesmo volume
    const eqScale = Math.pow(330 / note.freq, 0.25);
    const peakGain = 0.28 * eqScale;

    const oscMain = ctx.createOscillator();
    const oscHarm = ctx.createOscillator();
    const gainNode = ctx.createGain();
    const harmGain = ctx.createGain();

    oscMain.type = 'triangle';
    oscMain.frequency.setValueAtTime(note.freq, now);

    oscHarm.type = 'sine';
    oscHarm.frequency.setValueAtTime(note.freq * 2, now);
    harmGain.gain.setValueAtTime(0.15, now);

    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.linearRampToValueAtTime(peakGain, now + 0.01);
    gainNode.gain.exponentialRampToValueAtTime(0.0008, now + 0.28);

    oscMain.connect(gainNode);
    oscHarm.connect(harmGain);
    harmGain.connect(gainNode);
    gainNode.connect(out);

    oscMain.start(now);
    oscHarm.start(now);
    oscMain.stop(now + 0.30);
    oscHarm.stop(now + 0.30);
  }

  // Modo novo ("Sons Variados"): 10 timbres distintos com volume percebido (RMS + Fletcher-Munson) calibrado
  _playVariedNote(ctx, spec) {
    if (!spec) return;
    const now = ctx.currentTime;
    const f = spec.freq;
    const out = this.dest;

    switch (spec.voice) {
      case 'sub': {
        // 0: Bumbo grave encorpado (inclui 2º harmônico para soar firme também em alto-falantes pequenos)
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const overGain = ctx.createGain();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(f * 1.75, now);
        osc.frequency.exponentialRampToValueAtTime(f, now + 0.05);

        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(f * 2, now);
        overGain.gain.setValueAtTime(0.32, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.42, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

        osc.connect(gain);
        overtone.connect(overGain);
        overGain.connect(gain);
        gain.connect(out);

        osc.start(now);
        overtone.start(now);
        osc.stop(now + 0.28);
        overtone.stop(now + 0.28);
        break;
      }

      case 'pluck': {
        // 1: Baixo Synth Pluck (ressonância controlada Q=1.8 para não gerar pico estridente)
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);

        filter.type = 'lowpass';
        filter.Q.setValueAtTime(1.8, now);
        filter.frequency.setValueAtTime(f * 6.5, now);
        filter.frequency.exponentialRampToValueAtTime(f * 1.5, now + 0.19);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.26, now + 0.007);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(out);

        osc.start(now);
        osc.stop(now + 0.28);
        break;
      }

      case 'marimba': {
        // 2: Marimba de madeira (corpo mais presente para igualar o volume das notas médias)
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const g1 = ctx.createGain();
        const g2 = ctx.createGain();

        osc1.type = 'triangle';
        osc1.frequency.setValueAtTime(f, now);

        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(f * 3.98, now);

        g1.gain.setValueAtTime(0.001, now);
        g1.gain.linearRampToValueAtTime(0.36, now + 0.005);
        g1.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

        g2.gain.setValueAtTime(0.14, now);
        g2.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

        osc1.connect(g1);
        osc2.connect(g2);
        g1.connect(out);
        g2.connect(out);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.25);
        osc2.stop(now + 0.06);
        break;
      }

      case 'organ': {
        // 3: Acorde de órgão (envelope natural sem platô longo para não soar mais alto que os outros)
        const ratios = [1, 1.498, 2];
        const weights = [0.13, 0.065, 0.055]; // Soma = 0.25 com decaimento suave
        const master = ctx.createGain();

        master.gain.setValueAtTime(0.001, now);
        master.gain.linearRampToValueAtTime(0.90, now + 0.015);
        master.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        master.connect(out);

        ratios.forEach((r, idx) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = idx === 1 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(f * r, now);
          g.gain.setValueAtTime(weights[idx], now);
          osc.connect(g);
          g.connect(master);
          osc.start(now);
          osc.stop(now + 0.27);
        });
        break;
      }

      case 'chip': {
        // 4: 8-Bit Arcade (onda quadrada tem dobro de energia RMS -> ganho reduzido para 0.105)
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'square';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.setValueAtTime(f * 1.25, now + 0.05);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1850, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.105, now + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(out);

        osc.start(now);
        osc.stop(now + 0.24);
        break;
      }

      case 'vibra': {
        // 5: Vibrafone com vibrato equilibrado
        const osc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now);

        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(13, now);
        lfoGain.gain.setValueAtTime(9, now);

        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.27, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

        osc.connect(gain);
        gain.connect(out);

        osc.start(now);
        lfo.start(now);
        osc.stop(now + 0.28);
        lfo.stop(now + 0.28);
        break;
      }

      case 'zap': {
        // 6: Synth Zap suave (lowpass controlado em vez de bandpass ressonante)
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f * 1.65, now);
        osc.frequency.exponentialRampToValueAtTime(f, now + 0.075);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1750, now);
        filter.Q.setValueAtTime(1.0, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.007);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(out);

        osc.start(now);
        osc.stop(now + 0.24);
        break;
      }

      case 'bell': {
        // 7: Sino FM suave (atenuado na faixa de 1-2 kHz onde o ouvido é mais sensível)
        const carrier = ctx.createOscillator();
        const mod = ctx.createOscillator();
        const modGain = ctx.createGain();
        const gain = ctx.createGain();

        carrier.type = 'sine';
        carrier.frequency.setValueAtTime(f, now);

        mod.type = 'sine';
        mod.frequency.setValueAtTime(f * 2.41, now);

        modGain.gain.setValueAtTime(f * 0.75, now);
        modGain.gain.exponentialRampToValueAtTime(1, now + 0.18);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.155, now + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

        mod.connect(modGain);
        modGain.connect(carrier.frequency);
        carrier.connect(gain);
        gain.connect(out);

        carrier.start(now);
        mod.start(now);
        carrier.stop(now + 0.29);
        mod.stop(now + 0.29);
        break;
      }

      case 'bubble': {
        // 8: Bolha d'água ("blop" macio, ganho reduzido para não saltar na faixa aguda)
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(f * 0.52, now);
        osc.frequency.exponentialRampToValueAtTime(f * 1.22, now + 0.095);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.19, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

        osc.connect(gain);
        gain.connect(out);

        osc.start(now);
        osc.stop(now + 0.18);
        break;
      }

      case 'crystal':
      default: {
        // 9: Cristal duplo delicado (ganho bem mais suave em 880-1175 Hz para igualar os graves)
        const playSparkle = (t, freq, dur, peak) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(peak, t + 0.007);
          gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
          osc.connect(gain);
          gain.connect(out);
          osc.start(t);
          osc.stop(t + dur + 0.01);
        };
        playSparkle(now, f, 0.12, 0.12);
        playSparkle(now + 0.055, f * 1.25, 0.20, 0.11);
        break;
      }
    }
  }

  playError() {
    if (navigator.vibrate) {
      try {
        navigator.vibrate([90, 40, 150]);
      } catch (_) {}
    }

    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.dest;

    const playBuzzPulse = (startTime, duration, startFreq, endFreq) => {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc1.type = 'sawtooth';
      osc2.type = 'square';

      osc1.frequency.setValueAtTime(startFreq, startTime);
      osc1.frequency.linearRampToValueAtTime(endFreq, startTime + duration);

      osc2.frequency.setValueAtTime(startFreq * 0.71, startTime);
      osc2.frequency.linearRampToValueAtTime(endFreq * 0.69, startTime + duration);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(850, startTime);

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(0.21, startTime + 0.01);
      gain.gain.setValueAtTime(0.19, startTime + duration - 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(out);

      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + duration + 0.01);
      osc2.stop(startTime + duration + 0.01);
    };

    playBuzzPulse(now, 0.12, 175, 145);
    playBuzzPulse(now + 0.14, 0.23, 140, 96);
  }
}

window.CLASSIC_NOTES = CLASSIC_NOTES;
window.VARIED_NOTES = VARIED_NOTES;
window.piAudio = new PiAudioEngine();
