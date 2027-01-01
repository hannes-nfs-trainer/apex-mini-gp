// APEX MINI GP – Dynamic Adaptive F1 Action Soundtrack & Realistic Motorsport Sound Engine (Web Audio API, iOS Safari safe)
// Features:
// - Adaptive 32-bar F1 / Hans-Zimmer-inspired Action Soundtrack with 4 track-themed keys, sidechain kick pumping,
//   stereo soundstage, 16th-note cello/string ostinato, soaring dual-detuned brass melodies, tension breakdowns,
//   escalating snare rolls & risers, massive impact drops & Final Lap Overdrive (+8 BPM & +2 semitone adrenaline lift!)
// - Real-time race reactivity: Wheel-to-wheel duel tension, Boost/ERS turbo shimmer, Pit-Lane filter duck & exit drop,
//   escalating 5-light countdown suspense, overtake lifts & triumphant Podium victory anthem!
// - Independent Mixer Buses (Master, Musik, Motor & Gas, Reifen & Drift, Effekte & Funk) with zero reverb bleed
// - Realistic rubber-on-asphalt tire screech, engine burble, gas intake surge & tactile Launch Control rev blips!

// 8-Bar Heroic D Minor Motorsport Progression (A-Theme + B-Theme Anthem + C-Theme Suspense + D-Theme Climax!)
// Frequencies transpose cleanly by track theme (classic Dm, night Fm, street Em, epic Cm) & Final Lap (+2 semitones)!
const ACTION_CHORDS = [
  {
    bass: 73.42, fifth: 110.00, mid: 146.83, top: 220.00,
    arp: [293.66, 349.23, 440.00, 587.33, 659.25, 587.33, 440.00, 349.23],
    stab: [293.66, 349.23, 440.00],
    ostinato: [146.83, 146.83, 174.61, 146.83, 220.00, 146.83, 174.61, 164.81],
    lead: { 0: { f: 587.33, d: 0.44 }, 6: { f: 523.25, d: 0.24 }, 8: { f: 587.33, d: 0.22 }, 10: { f: 440.00, d: 0.48 } },
    leadClimax: { 0: { f: 587.33, d: 0.36 }, 4: { f: 659.25, d: 0.22 }, 6: { f: 698.46, d: 0.34 }, 10: { f: 587.33, d: 0.48 } }
  },
  {
    bass: 58.27, fifth: 87.31, mid: 116.54, top: 174.61,
    arp: [233.08, 293.66, 349.23, 466.16, 587.33, 466.16, 349.23, 293.66],
    stab: [233.08, 293.66, 349.23],
    ostinato: [116.54, 116.54, 146.83, 116.54, 174.61, 116.54, 146.83, 130.81],
    lead: { 0: { f: 466.16, d: 0.42 }, 6: { f: 440.00, d: 0.26 }, 10: { f: 349.23, d: 0.46 } },
    leadClimax: { 0: { f: 698.46, d: 0.38 }, 6: { f: 659.25, d: 0.24 }, 10: { f: 587.33, d: 0.48 } }
  },
  {
    bass: 65.41, fifth: 98.00, mid: 130.81, top: 196.00,
    arp: [261.63, 329.63, 392.00, 523.25, 659.25, 523.25, 392.00, 329.63],
    stab: [261.63, 329.63, 392.00],
    ostinato: [130.81, 130.81, 164.81, 130.81, 196.00, 130.81, 164.81, 146.83],
    lead: { 0: { f: 523.25, d: 0.38 }, 6: { f: 587.33, d: 0.28 }, 10: { f: 659.25, d: 0.50 } },
    leadClimax: { 0: { f: 523.25, d: 0.28 }, 4: { f: 587.33, d: 0.28 }, 8: { f: 659.25, d: 0.32 }, 12: { f: 783.99, d: 0.36 } }
  },
  {
    bass: 55.00, fifth: 82.41, mid: 110.00, top: 164.81,
    arp: [220.00, 277.18, 329.63, 440.00, 554.37, 440.00, 329.63, 277.18],
    stab: [220.00, 277.18, 329.63],
    ostinato: [110.00, 110.00, 138.59, 110.00, 164.81, 110.00, 138.59, 164.81],
    lead: { 0: { f: 587.33, d: 0.30 }, 4: { f: 523.25, d: 0.30 }, 8: { f: 440.00, d: 0.58 } },
    leadClimax: { 0: { f: 880.00, d: 0.42 }, 6: { f: 783.99, d: 0.26 }, 10: { f: 659.25, d: 0.52 } }
  },
  {
    bass: 73.42, fifth: 110.00, mid: 146.83, top: 220.00,
    arp: [293.66, 349.23, 440.00, 587.33, 698.46, 587.33, 440.00, 349.23],
    stab: [293.66, 349.23, 440.00],
    ostinato: [146.83, 146.83, 174.61, 146.83, 220.00, 174.61, 220.00, 261.63],
    lead: { 0: { f: 587.33, d: 0.38 }, 6: { f: 659.25, d: 0.28 }, 10: { f: 698.46, d: 0.48 } },
    leadClimax: { 0: { f: 587.33, d: 0.32 }, 4: { f: 698.46, d: 0.26 }, 8: { f: 880.00, d: 0.54 } }
  },
  {
    bass: 49.00, fifth: 73.42, mid: 98.00, top: 146.83,
    arp: [196.00, 233.08, 293.66, 392.00, 466.16, 392.00, 293.66, 233.08],
    stab: [196.00, 233.08, 293.66],
    ostinato: [98.00, 98.00, 116.54, 98.00, 146.83, 98.00, 116.54, 146.83],
    lead: { 0: { f: 587.33, d: 0.40 }, 6: { f: 523.25, d: 0.28 }, 10: { f: 466.16, d: 0.48 } },
    leadClimax: { 0: { f: 783.99, d: 0.38 }, 6: { f: 698.46, d: 0.26 }, 10: { f: 587.33, d: 0.48 } }
  },
  {
    bass: 58.27, fifth: 87.31, mid: 116.54, top: 174.61,
    arp: [233.08, 293.66, 349.23, 466.16, 587.33, 466.16, 349.23, 293.66],
    stab: [233.08, 349.23, 466.16],
    ostinato: [116.54, 116.54, 146.83, 174.61, 146.83, 174.61, 233.08, 174.61],
    lead: { 0: { f: 466.16, d: 0.34 }, 6: { f: 523.25, d: 0.28 }, 10: { f: 587.33, d: 0.48 } },
    leadClimax: { 0: { f: 698.46, d: 0.32 }, 4: { f: 783.99, d: 0.28 }, 8: { f: 880.00, d: 0.32 }, 12: { f: 932.33, d: 0.34 } }
  },
  {
    bass: 65.41, fifth: 98.00, mid: 130.81, top: 196.00,
    arp: [261.63, 329.63, 392.00, 523.25, 659.25, 587.33, 523.25, 440.00],
    stab: [261.63, 392.00, 523.25],
    ostinato: [130.81, 146.83, 164.81, 196.00, 164.81, 196.00, 220.00, 261.63],
    lead: { 0: { f: 659.25, d: 0.36 }, 6: { f: 587.33, d: 0.26 }, 10: { f: 659.25, d: 0.46 } },
    leadClimax: { 0: { f: 880.00, d: 0.34 }, 6: { f: 783.99, d: 0.26 }, 10: { f: 880.00, d: 0.24 }, 13: { f: 1046.50, d: 0.32 } }
  }
];

// Triumphant Major-Key Podium / Victory Celebration Progression: D -> A -> Bm -> G
const VICTORY_CHORDS = [
  { bass: 73.42, mid: 146.83, top: 220.00, arp: [293.66, 369.99, 440.00, 587.33], stab: [293.66, 369.99, 440.00], lead: { 0: { f: 587.33, d: 0.44 }, 6: { f: 659.25, d: 0.28 }, 10: { f: 739.99, d: 0.48 } } },
  { bass: 55.00, mid: 110.00, top: 164.81, arp: [220.00, 277.18, 329.63, 440.00], stab: [220.00, 277.18, 329.63], lead: { 0: { f: 659.25, d: 0.42 }, 6: { f: 587.33, d: 0.28 }, 10: { f: 554.37, d: 0.46 } } },
  { bass: 61.74, mid: 123.47, top: 185.00, arp: [246.94, 293.66, 369.99, 493.88], stab: [246.94, 293.66, 369.99], lead: { 0: { f: 587.33, d: 0.38 }, 6: { f: 739.99, d: 0.28 }, 10: { f: 880.00, d: 0.50 } } },
  { bass: 49.00, mid: 98.00,  top: 146.83, arp: [196.00, 246.94, 293.66, 392.00], stab: [196.00, 246.94, 293.66], lead: { 0: { f: 783.99, d: 0.36 }, 6: { f: 739.99, d: 0.28 }, 10: { f: 659.25, d: 0.48 } } }
];

const AMBIENT_CHORDS = ACTION_CHORDS;

// Track theme -> distinct musical key & stylistic brightness!
const TRACK_MUSIC_PROFILES = {
  classic:    { semitones: 0,  bpmOffset: 0,  arpBias: 0.0,  brassBias: 0.15 },
  night:      { semitones: 3,  bpmOffset: 2,  arpBias: 0.25, brassBias: 0.05 },
  garage:     { semitones: 3,  bpmOffset: 4,  arpBias: 0.30, brassBias: 0.00 },
  harbor:     { semitones: 2,  bpmOffset: 1,  arpBias: 0.10, brassBias: 0.10 },
  street:     { semitones: 2,  bpmOffset: 2,  arpBias: 0.15, brassBias: 0.10 },
  volcano:    { semitones: -2, bpmOffset: 2,  arpBias: 0.05, brassBias: 0.25 },
  arctic:     { semitones: -2, bpmOffset: 0,  arpBias: 0.20, brassBias: 0.15 },
  eifel:      { semitones: -2, bpmOffset: 0,  arpBias: 0.05, brassBias: 0.20 },
  alps:       { semitones: -2, bpmOffset: 1,  arpBias: 0.10, brassBias: 0.22 },
  dune:       { semitones: 1,  bpmOffset: 1,  arpBias: 0.15, brassBias: 0.15 },
  brazil:     { semitones: 2,  bpmOffset: 2,  arpBias: 0.15, brassBias: 0.15 },
  california: { semitones: 3,  bpmOffset: 2,  arpBias: 0.22, brassBias: 0.10 }
};

// Dynamic Multi-Groove Patterns (varied across sections for maximum momentum & tension!)
const BASS_PATTERN_RACE    = [2, 0, 1, 1, 0, 1, 2, 0, 1, 0, 1, 1, 0, 1, 2, 1];
const BASS_PATTERN_CLIMAX  = [2, 1, 2, 1, 0, 1, 2, 1, 2, 0, 1, 2, 1, 1, 2, 1];
const BASS_PATTERN_MENU    = [2, 0, 0, 1, 0, 0, 1, 0, 2, 0, 0, 1, 0, 1, 1, 0];
const KICK_PATTERN_RACE    = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0];
const KICK_PATTERN_CLIMAX  = [1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0];
const SNARE_PATTERN_RACE   = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];
const STAB_PATTERN_RACE    = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0];
const STAB_PATTERN_DUEL    = [1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0];

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export class SoundEngine {
  constructor(initialSettings = true) {
    if (typeof initialSettings === 'boolean') {
      this.enabled = initialSettings;
      this.masterVol = 0.85;
      this.musicVol = 1.0;
      this.engineVol = 1.0;
      this.tiresVol = 1.0;
      this.sfxVol = 1.0;
    } else {
      const s = initialSettings || {};
      this.enabled = s.soundEnabled !== false;
      this.masterVol = Math.max(0, Math.min(1, (s.masterVolume ?? 85) / 100));
      this.musicVol = Math.max(0, Math.min(1, (s.musicVolume ?? 100) / 100));
      this.engineVol = Math.max(0, Math.min(1, (s.engineVolume ?? 100) / 100));
      this.tiresVol = Math.max(0, Math.min(1, (s.tiresVolume ?? 100) / 100));
      this.sfxVol = Math.max(0, Math.min(1, (s.sfxVolume ?? 100) / 100));
    }
    this.ctx = null;
    this.masterGain = null;
    this.dryBus = null;
    this.reverbSend = null;
    this.reverbNode = null;

    // Independent Channel Sub-Buses (zero reverb bleed when any channel is set to 0%!)
    this.musicDryBus = null;
    this.musicRevBus = null;
    this.musicSceneFilter = null;   // Sweeps down in Pit Lane / Pause, opens wide on Track / Boost!
    this.musicPumpGain = null;      // Subtle studio sidechain ducking on every Kick for crisp punch!
    this.musicMelDry = null;
    this.musicMelRev = null;
    this.engineBus = null;
    this.tiresDryBus = null;
    this.tiresRevBus = null;
    this.sfxDryBus = null;
    this.sfxRevBus = null;
    this._lastPreviewAt = 0;

    // Airy, light relaxing background music pad (no heavy constant drone!)
    this.musicPadGain = null;
    this.musicPadFilter = null;
    this.padOscMid = null;
    this.padOscTop = null;
    this.padOscWarm = null;

    // Subtle organic engine burble ("Motor-Gluckern" — pulsed filtered air, zero steady hum!)
    this.burbleGain = null;
    this.burbleFilter = null;
    this.burbleModGain = null;
    this.burblePulseOscA = null;
    this.burblePulseOscB = null;

    // Dynamic acceleration & gas intake surge (rises ONLY on throttle / acceleration!)
    this.gasIntakeGain = null;
    this.gasIntakeFilter = null;
    this.gasTurboGain = null;
    this.gasTurboFilter = null;

    // Aerodynamic wind & passing rival whoosh
    this.airGain = null;
    this.airFilter = null;
    this.rivalAirGain = null;
    this.rivalAirFilter = null;

    // REALISTIC Drift / Tire Screech (100% granular multi-band resonant noise — ZERO howling sine waves!)
    this.tireChirpGain = null;
    this.tireChirpFilterA = null;
    this.tireChirpFilterB = null;
    this.tireGrainLfo = null;
    this.tireScrubGain = null;
    this.tireScrubFilter = null;
    this.wetSprayGain = null;
    this.wetSprayFilter = null;

    // Track surfaces & rain
    this.offroadGain = null;
    this.kerbGain = null;
    this.kerbOsc = null;
    this.crowdGain = null;
    this.crowdFilter = null;
    this.rainGain = null;

    this.pinkNoiseBuffer = null;
    this.whiteNoiseBuffer = null;
    this.unlocked = false;
    this.racingActive = false;
    this.countdownActive = false;
    this.appHidden = false;

    // Smooth runtime envelopes & musical state
    this.lastUpdateTime = 0;
    this.currentGear = 1;
    this.prevSpeed = 0;
    this.prevThrottle = 0;
    this.smoothSpeedFrac = 0;
    this.smoothAccelEnv = 0;
    this.smoothTireChirpEnv = 0;
    this.smoothTireScrubEnv = 0;
    this.smoothSprayEnv = 0;
    this.liftBurbleTimer = 0;
    this.liftBurbleCooldown = 0;
    this.scoreTime = 0;
    this.chordIndex = 0;
    this.seqAccum = 0;
    this.seqStep = 0;       // 0..15 within current bar
    this.seqBar = 0;        // continuous bar counter (32-bar dynamic arrangement!)
    this.raceIntensity = 0; // smooth 0..1 driven by car speed, boost, slipstream & duel pressure
    this.duelIntensity = 0; // smooth 0..1 driven by wheel-to-wheel proximity to rivals!
    this.boostFlash = 0;    // decaying 0..1 energy spike on active boost
    this.musicTrackTheme = 'classic';
    this.musicFinalLap = false;
    this.musicCountdownLights = 0;
    this.musicPodiumMode = false;
    this._lastOvertakeStingerAt = 0;
    this.crowdCheerLevel = 0;
    this.backfireArmed = true;
  }

  unlock() {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 3.0;
      comp.attack.value = 0.012;
      comp.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled && !this.appHidden ? this._computedMasterGain() : 0;
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);

      this.dryBus = this.ctx.createGain();
      this.dryBus.gain.value = 1.0;
      this.dryBus.connect(this.masterGain);

      // Warm Concert-Hall Reverb (gives felt piano & tire screech natural spacious air)
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this._createHallReverbIR(2.2, 2.7);
      const revReturn = this.ctx.createGain();
      revReturn.gain.value = 0.34;
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 1.0;
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(revReturn);
      revReturn.connect(this.masterGain);

      // Independent Mixer Buses (Music / Engine / Tires / SFX) -> Dry + Reverb Send
      const makeBus = (val, dest) => {
        const g = this.ctx.createGain();
        g.gain.value = val;
        g.connect(dest);
        return g;
      };
      this.musicDryBus = makeBus(this.musicVol, this.dryBus);
      this.musicRevBus = makeBus(this.musicVol, this.reverbSend);

      // Dynamic Scene Filter (smooth Pit-Lane / Pause underwater duck -> explodes wide open on Track/Boost!)
      this.musicSceneFilter = this.ctx.createBiquadFilter();
      this.musicSceneFilter.type = 'lowpass';
      this.musicSceneFilter.frequency.value = 16000;
      this.musicSceneFilter.Q.value = 0.7;
      this.musicSceneFilter.connect(this.musicDryBus);

      // Sidechain-pumped melodic bus (bass, strings, pads, brass, arps) so drums punch cleanly through the mix!
      this.musicPumpGain = this.ctx.createGain();
      this.musicPumpGain.gain.value = 1.0;
      this.musicPumpGain.connect(this.musicSceneFilter);
      this.musicMelDry = this.musicPumpGain;
      this.musicMelRev = this.ctx.createGain();
      this.musicMelRev.gain.value = 1.0;
      this.musicMelRev.connect(this.musicRevBus);

      this.engineBus = makeBus(this.engineVol, this.dryBus);
      this.tiresDryBus = makeBus(this.tiresVol, this.dryBus);
      this.tiresRevBus = makeBus(this.tiresVol, this.reverbSend);
      this.sfxDryBus = makeBus(this.sfxVol, this.dryBus);
      this.sfxRevBus = makeBus(this.sfxVol, this.reverbSend);

      // Silent 1-sample kick wakes Safari / WebKit hardware audio cleanly
      const kick = this.ctx.createBufferSource();
      kick.buffer = this.ctx.createBuffer(1, 1, 22050);
      kick.connect(this.ctx.destination);
      kick.start(0);

      // Generate both Pink Noise (warm burble/asphalt/wind) & Crisp White Noise (realistic rubber tire grain!)
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * 2.5);
      this.pinkNoiseBuffer = this.ctx.createBuffer(1, len, sr);
      this.whiteNoiseBuffer = this.ctx.createBuffer(1, len, sr);
      const pink = this.pinkNoiseBuffer.getChannelData(0);
      const white = this.whiteNoiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        white[i] = w;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        pink[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.05) * 1.8));
      }

      this._setupRelaxedMusicPad();
      this._setupEngineBurbleAndGas();
      this._setupRealisticDriftTires();
      this._setupAtmosphereLayers();

      if (this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
      this.unlocked = true;
    } catch (err) {
      console.warn('[APEX Audio] Web Audio init failed:', err);
    }
  }

  _createHallReverbIR(durationSec = 2.2, decayPow = 2.7) {
    const sr = this.ctx.sampleRate;
    const length = Math.floor(sr * durationSec);
    const ir = this.ctx.createBuffer(2, length, sr);
    for (let ch = 0; ch < 2; ch++) {
      const buf = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.min(1, i / (sr * 0.024)) * Math.pow(1 - t, decayPow);
        const w = Math.random() * 2 - 1;
        const alpha = 0.22 - t * 0.14;
        lp += alpha * (w - lp);
        buf[i] = lp * env * 0.82;
      }
    }
    return ir;
  }

  /**
   * Light, airy, whisper-warm chord cushion (high-passed above 120 Hz so there is ZERO muddy bass hum!)
   */
  _setupRelaxedMusicPad() {
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 125;

    this.musicPadFilter = this.ctx.createBiquadFilter();
    this.musicPadFilter.type = 'lowpass';
    this.musicPadFilter.frequency.value = 520;
    this.musicPadFilter.Q.value = 0.6;

    this.musicPadGain = this.ctx.createGain();
    this.musicPadGain.gain.value = 0;

    const c = AMBIENT_CHORDS[0];
    const makeAirVoice = (freq, detune, gainVal) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.detune.value = detune;
      const g = this.ctx.createGain();
      g.gain.value = gainVal;
      osc.connect(g);
      g.connect(hp);
      osc.start();
      return osc;
    };

    // Soft open airy fifths — purely atmospheric cushion under the felt piano, zero low drone!
    this.padOscWarm = makeAirVoice(c.mid, -4, 0.34);
    this.padOscMid = makeAirVoice(c.top, 4, 0.30);
    this.padOscTop = makeAirVoice(c.mid * 2.0, -2, 0.18);

    hp.connect(this.musicPadFilter);
    this.musicPadFilter.connect(this.musicPadGain);
    this.musicPadGain.connect(this.musicMelRev);
    const subtleDry = this.ctx.createGain();
    subtleDry.gain.value = 0.42;
    this.musicPadGain.connect(subtleDry);
    subtleDry.connect(this.musicMelDry);
  }

  /**
   * 1) Subtle organic Engine Burble ("Motor-Gluckern") — low-passed pulsed exhaust air, ZERO steady hum!
   * 2) Dynamic Gas & Acceleration Induction Sound — rises cleanly ONLY when accelerating / pressing gas!
   */
  _setupEngineBurbleAndGas() {
    // --- A) Subtle Engine Burble ("Gluckern" = rhythmic low-frequency pulsed air, NOT a steady drone!) ---
    const burbleSrc = this.ctx.createBufferSource();
    burbleSrc.buffer = this.pinkNoiseBuffer;
    burbleSrc.loop = true;

    this.burbleFilter = this.ctx.createBiquadFilter();
    this.burbleFilter.type = 'bandpass';
    this.burbleFilter.frequency.value = 115;
    this.burbleFilter.Q.value = 1.6;

    // Dual-rate organic amplitude modulation creates realistic uneven V-engine exhaust burble ("blub-blub-blub")!
    this.burbleModGain = this.ctx.createGain();
    this.burbleModGain.gain.value = 0.55;

    this.burblePulseOscA = this.ctx.createOscillator();
    this.burblePulseOscA.type = 'sine';
    this.burblePulseOscA.frequency.value = 16;
    const pulseDepthA = this.ctx.createGain();
    pulseDepthA.gain.value = 0.38;
    this.burblePulseOscA.connect(pulseDepthA);
    pulseDepthA.connect(this.burbleModGain.gain);

    this.burblePulseOscB = this.ctx.createOscillator();
    this.burblePulseOscB.type = 'sine';
    this.burblePulseOscB.frequency.value = 24.7; // Non-integer ratio -> organic natural gurgle!
    const pulseDepthB = this.ctx.createGain();
    pulseDepthB.gain.value = 0.24;
    this.burblePulseOscB.connect(pulseDepthB);
    pulseDepthB.connect(this.burbleModGain.gain);

    this.burbleGain = this.ctx.createGain();
    this.burbleGain.gain.value = 0;

    burbleSrc.connect(this.burbleFilter);
    this.burbleFilter.connect(this.burbleModGain);
    this.burbleModGain.connect(this.burbleGain);
    this.burbleGain.connect(this.engineBus);

    burbleSrc.start();
    this.burblePulseOscA.start();
    this.burblePulseOscB.start();

    // --- B) Throttle / Acceleration Intake Rush (breathes up smoothly when accelerating!) ---
    const intakeSrc = this.ctx.createBufferSource();
    intakeSrc.buffer = this.pinkNoiseBuffer;
    intakeSrc.loop = true;

    this.gasIntakeFilter = this.ctx.createBiquadFilter();
    this.gasIntakeFilter.type = 'bandpass';
    this.gasIntakeFilter.frequency.value = 260;
    this.gasIntakeFilter.Q.value = 2.1;

    this.gasIntakeGain = this.ctx.createGain();
    this.gasIntakeGain.gain.value = 0;

    intakeSrc.connect(this.gasIntakeFilter);
    this.gasIntakeFilter.connect(this.gasIntakeGain);
    this.gasIntakeGain.connect(this.engineBus);
    intakeSrc.start();

    // Subtle crisp turbo spool air layer on strong acceleration / DRS / Drift Boost
    const turboSrc = this.ctx.createBufferSource();
    turboSrc.buffer = this.whiteNoiseBuffer;
    turboSrc.loop = true;

    this.gasTurboFilter = this.ctx.createBiquadFilter();
    this.gasTurboFilter.type = 'bandpass';
    this.gasTurboFilter.frequency.value = 1150;
    this.gasTurboFilter.Q.value = 4.2;

    this.gasTurboGain = this.ctx.createGain();
    this.gasTurboGain.gain.value = 0;

    turboSrc.connect(this.gasTurboFilter);
    this.gasTurboFilter.connect(this.gasTurboGain);
    this.gasTurboGain.connect(this.engineBus);
    turboSrc.start();

    // --- C) High-speed aero airflow & passing rival whoosh ---
    const airSrc = this.ctx.createBufferSource();
    airSrc.buffer = this.pinkNoiseBuffer;
    airSrc.loop = true;
    this.airFilter = this.ctx.createBiquadFilter();
    this.airFilter.type = 'bandpass';
    this.airFilter.frequency.value = 440;
    this.airFilter.Q.value = 0.7;
    this.airGain = this.ctx.createGain();
    this.airGain.gain.value = 0;
    airSrc.connect(this.airFilter);
    this.airFilter.connect(this.airGain);
    this.airGain.connect(this.sfxDryBus);
    airSrc.start();

    const rivalSrc = this.ctx.createBufferSource();
    rivalSrc.buffer = this.pinkNoiseBuffer;
    rivalSrc.loop = true;
    this.rivalAirFilter = this.ctx.createBiquadFilter();
    this.rivalAirFilter.type = 'bandpass';
    this.rivalAirFilter.frequency.value = 500;
    this.rivalAirFilter.Q.value = 1.3;
    this.rivalAirGain = this.ctx.createGain();
    this.rivalAirGain.gain.value = 0;
    rivalSrc.connect(this.rivalAirFilter);
    this.rivalAirFilter.connect(this.rivalAirGain);
    this.rivalAirGain.connect(this.sfxDryBus);
    rivalSrc.start();
  }

  /**
   * REALISTIC Rubber-on-Asphalt Tire Screech & Drift Friction!
   * 100% filtered noise formants (ZERO howling sine oscillators!) -> authentic grainy "skrrr-shhh" tire slip!
   */
  _setupRealisticDriftTires() {
    // 1) Primary realistic rubber tire screech: dual narrowband resonant formants driven by crisp white noise!
    const noiseA = this.ctx.createBufferSource();
    noiseA.buffer = this.whiteNoiseBuffer;
    noiseA.loop = true;

    const noiseB = this.ctx.createBufferSource();
    noiseB.buffer = this.whiteNoiseBuffer;
    noiseB.loop = true;

    // Formant A (~1180-1520 Hz): main rubber stick-slip squeal band (Q=7.5 gives real gritty screech, NEVER pure sine whistle!)
    this.tireChirpFilterA = this.ctx.createBiquadFilter();
    this.tireChirpFilterA.type = 'bandpass';
    this.tireChirpFilterA.frequency.value = 1220;
    this.tireChirpFilterA.Q.value = 7.5;

    // Formant B (~2150-2650 Hz): subtle crisp tire-tread bite overtone (lower gain, soft cap!)
    this.tireChirpFilterB = this.ctx.createBiquadFilter();
    this.tireChirpFilterB.type = 'bandpass';
    this.tireChirpFilterB.frequency.value = 2250;
    this.tireChirpFilterB.Q.value = 8.5;

    // Fast organic road-grain micro-flutter (19 Hz) creates authentic asphalt stick-slip texture!
    this.tireGrainLfo = this.ctx.createOscillator();
    this.tireGrainLfo.type = 'sine';
    this.tireGrainLfo.frequency.value = 19;
    const grainDepthA = this.ctx.createGain();
    grainDepthA.gain.value = 75;
    const grainDepthB = this.ctx.createGain();
    grainDepthB.gain.value = 120;
    this.tireGrainLfo.connect(grainDepthA);
    this.tireGrainLfo.connect(grainDepthB);
    grainDepthA.connect(this.tireChirpFilterA.frequency);
    grainDepthB.connect(this.tireChirpFilterB.frequency);

    const gA = this.ctx.createGain();
    gA.gain.value = 0.85;
    const gB = this.ctx.createGain();
    gB.gain.value = 0.34;

    // Warm high-cut prevents piercing harshness on iPhone speakers
    const warmCap = this.ctx.createBiquadFilter();
    warmCap.type = 'lowpass';
    warmCap.frequency.value = 3100;

    this.tireChirpGain = this.ctx.createGain();
    this.tireChirpGain.gain.value = 0;

    noiseA.connect(this.tireChirpFilterA);
    noiseB.connect(this.tireChirpFilterB);
    this.tireChirpFilterA.connect(gA);
    this.tireChirpFilterB.connect(gB);
    gA.connect(warmCap);
    gB.connect(warmCap);
    warmCap.connect(this.tireChirpGain);
    this.tireChirpGain.connect(this.tiresDryBus);

    // Subtle track-space tail
    const revTap = this.ctx.createGain();
    revTap.gain.value = 0.16;
    this.tireChirpGain.connect(revTap);
    revTap.connect(this.tiresRevBus);

    noiseA.start(0);
    noiseB.start(0, 0.73); // Decorrelated start offset so stereo texture sounds wide & natural!
    this.tireGrainLfo.start();

    // 2) Asphalt Rubber Scrub Bed (520-820 Hz pink noise) — physical body of wide tires sliding on tarmac!
    const scrubSrc = this.ctx.createBufferSource();
    scrubSrc.buffer = this.pinkNoiseBuffer;
    scrubSrc.loop = true;
    this.tireScrubFilter = this.ctx.createBiquadFilter();
    this.tireScrubFilter.type = 'bandpass';
    this.tireScrubFilter.frequency.value = 580;
    this.tireScrubFilter.Q.value = 1.4;
    this.tireScrubGain = this.ctx.createGain();
    this.tireScrubGain.gain.value = 0;
    scrubSrc.connect(this.tireScrubFilter);
    this.tireScrubFilter.connect(this.tireScrubGain);
    this.tireScrubGain.connect(this.tiresDryBus);
    scrubSrc.start();

    // 3) Wet asphalt hydro-spray crossfade in rain
    const spraySrc = this.ctx.createBufferSource();
    spraySrc.buffer = this.pinkNoiseBuffer;
    spraySrc.loop = true;
    this.wetSprayFilter = this.ctx.createBiquadFilter();
    this.wetSprayFilter.type = 'bandpass';
    this.wetSprayFilter.frequency.value = 1500;
    this.wetSprayFilter.Q.value = 0.75;
    this.wetSprayGain = this.ctx.createGain();
    this.wetSprayGain.gain.value = 0;
    spraySrc.connect(this.wetSprayFilter);
    this.wetSprayFilter.connect(this.wetSprayGain);
    this.wetSprayGain.connect(this.tiresDryBus);
    spraySrc.start();
  }

  _setupAtmosphereLayers() {
    const offSrc = this.ctx.createBufferSource();
    offSrc.buffer = this.pinkNoiseBuffer;
    offSrc.loop = true;
    const offFilter = this.ctx.createBiquadFilter();
    offFilter.type = 'lowpass';
    offFilter.frequency.value = 185;
    this.offroadGain = this.ctx.createGain();
    this.offroadGain.gain.value = 0;
    offSrc.connect(offFilter);
    offFilter.connect(this.offroadGain);
    this.offroadGain.connect(this.tiresDryBus);
    offSrc.start();

    // Soft kerb rib vibration
    this.kerbOsc = this.ctx.createOscillator();
    this.kerbOsc.type = 'triangle';
    this.kerbOsc.frequency.value = 38;
    const kerbFilter = this.ctx.createBiquadFilter();
    kerbFilter.type = 'lowpass';
    kerbFilter.frequency.value = 110;
    this.kerbGain = this.ctx.createGain();
    this.kerbGain.gain.value = 0;
    this.kerbOsc.connect(kerbFilter);
    kerbFilter.connect(this.kerbGain);
    this.kerbGain.connect(this.tiresDryBus);
    this.kerbOsc.start();

    // Distant grandstand celebration swell
    const crowdSrc = this.ctx.createBufferSource();
    crowdSrc.buffer = this.pinkNoiseBuffer;
    crowdSrc.loop = true;
    this.crowdFilter = this.ctx.createBiquadFilter();
    this.crowdFilter.type = 'bandpass';
    this.crowdFilter.frequency.value = 620;
    this.crowdFilter.Q.value = 0.7;
    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = 0;
    crowdSrc.connect(this.crowdFilter);
    this.crowdFilter.connect(this.crowdGain);
    this.crowdGain.connect(this.sfxDryBus);
    crowdSrc.start();

    // Soft dynamic rain ambience
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = this.pinkNoiseBuffer;
    rainSrc.loop = true;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1750;
    rainFilter.Q.value = 0.65;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.sfxDryBus);
    rainSrc.start();
  }

  _computedMasterGain() {
    // 85% default maps cleanly to 0.70 (exact established studio headroom), 100% -> 0.82
    return Math.max(0, Math.min(1, this.masterVol)) * 0.82;
  }

  applySoundSettings(settings = {}) {
    if (typeof settings.soundEnabled === 'boolean') {
      this.enabled = settings.soundEnabled;
    }
    if (Number.isFinite(settings.masterVolume)) {
      this.masterVol = Math.max(0, Math.min(1, settings.masterVolume / 100));
    }
    if (Number.isFinite(settings.musicVolume)) {
      this.musicVol = Math.max(0, Math.min(1, settings.musicVolume / 100));
    }
    if (Number.isFinite(settings.engineVolume)) {
      this.engineVol = Math.max(0, Math.min(1, settings.engineVolume / 100));
    }
    if (Number.isFinite(settings.tiresVolume)) {
      this.tiresVol = Math.max(0, Math.min(1, settings.tiresVolume / 100));
    }
    if (Number.isFinite(settings.sfxVolume)) {
      this.sfxVol = Math.max(0, Math.min(1, settings.sfxVolume / 100));
    }
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.enabled && !this.appHidden ? this._computedMasterGain() : 0, now, 0.04);
    if (this.musicDryBus) this.musicDryBus.gain.setTargetAtTime(this.musicVol, now, 0.04);
    if (this.musicRevBus) this.musicRevBus.gain.setTargetAtTime(this.musicVol, now, 0.04);
    if (this.engineBus) this.engineBus.gain.setTargetAtTime(this.engineVol, now, 0.04);
    if (this.tiresDryBus) this.tiresDryBus.gain.setTargetAtTime(this.tiresVol, now, 0.04);
    if (this.tiresRevBus) this.tiresRevBus.gain.setTargetAtTime(this.tiresVol, now, 0.04);
    if (this.sfxDryBus) this.sfxDryBus.gain.setTargetAtTime(this.sfxVol, now, 0.04);
    if (this.sfxRevBus) this.sfxRevBus.gain.setTargetAtTime(this.sfxVol, now, 0.04);
  }

  playChannelPreview(channel) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.unlocked || !this.ctx) return;
    const nowMs = performance.now();
    if (nowMs - this._lastPreviewAt < 260) return;
    this._lastPreviewAt = nowMs;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});

    if (channel === 'engine') {
      this.playLaunchRevBlip(0.68, false, false);
    } else if (channel === 'tires') {
      this.playLaunchWheelspin(0.55);
    } else if (channel === 'sfx' || channel === 'master') {
      this.playRadioBeep();
    }
  }

  resumeIfNeeded() {
    if (this.ctx && this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
    }
  }

  setAppHidden(hidden) {
    this.appHidden = !!hidden;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (this.appHidden) {
      this.masterGain.gain.setTargetAtTime(0, now, 0.08);
    } else {
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      this.masterGain.gain.setTargetAtTime(this.enabled ? this._computedMasterGain() : 0, now, 0.14);
    }
  }

  setEnabled(enabled, withFeedback = false) {
    this.enabled = enabled;
    if (enabled) this.unlock();
    if (this.masterGain && this.ctx) {
      if (enabled && this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
      this.masterGain.gain.setTargetAtTime(enabled && !this.appHidden ? this._computedMasterGain() : 0, this.ctx.currentTime, 0.06);
      if (enabled && withFeedback) {
        this.playRadioBeep();
      }
    }
  }

  setRacingActive(active) {
    this.racingActive = active;
    if (active) {
      this.lastUpdateTime = this.ctx ? this.ctx.currentTime : 0;
      return;
    }
    this.countdownActive = false;
    this.smoothAccelEnv = 0;
    this.smoothTireChirpEnv = 0;
    this.smoothTireScrubEnv = 0;
    this.smoothSprayEnv = 0;
    if (this.ctx && this.burbleGain) {
      const now = this.ctx.currentTime;
      this.burbleGain.gain.setTargetAtTime(0, now, 0.14);
      this.gasIntakeGain.gain.setTargetAtTime(0, now, 0.12);
      this.gasTurboGain.gain.setTargetAtTime(0, now, 0.12);
      this.airGain.gain.setTargetAtTime(0, now, 0.12);
      this.rivalAirGain.gain.setTargetAtTime(0, now, 0.10);
      this.tireChirpGain.gain.setTargetAtTime(0, now, 0.16);
      this.tireScrubGain.gain.setTargetAtTime(0, now, 0.16);
      this.wetSprayGain.gain.setTargetAtTime(0, now, 0.14);
      this.offroadGain.gain.setTargetAtTime(0, now, 0.10);
      this.kerbGain.gain.setTargetAtTime(0, now, 0.08);
      this.crowdGain.gain.setTargetAtTime(0, now, 0.18);
      if (this.rainGain) this.rainGain.gain.setTargetAtTime(0, now, 0.18);
    }
  }

  setTrackMusicTheme(theme = 'classic') {
    this.musicTrackTheme = TRACK_MUSIC_PROFILES[theme] ? theme : 'classic';
  }

  _getMusicPitchMul() {
    const prof = TRACK_MUSIC_PROFILES[this.musicTrackTheme] || TRACK_MUSIC_PROFILES.classic;
    const semi = prof.semitones + (this.musicFinalLap ? 2 : 0);
    return Math.pow(2, semi / 12);
  }

  _routeMusic(node, pan = 0, revAmt = 0.25, pumped = true) {
    const dryDest = pumped ? (this.musicMelDry || this.musicDryBus) : (this.musicSceneFilter || this.musicDryBus);
    const revDest = pumped ? (this.musicMelRev || this.musicRevBus) : this.musicRevBus;
    let out = node;
    if (pan !== 0 && typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      node.connect(p);
      out = p;
    }
    out.connect(dryDest);
    if (revAmt > 0.01 && revDest) {
      const r = this.ctx.createGain();
      r.gain.value = revAmt;
      out.connect(r);
      r.connect(revDest);
    }
  }

  triggerRaceMusicDrop() {
    // Snap sequencer cleanly to Beat 0 of Bar 0 with a massive Lights-Out Impact Crash + Sub-Boom + Brass Hit!
    this.musicFinalLap = false;
    this.musicPodiumMode = false;
    this.musicCountdownLights = 0;
    this.seqStep = 0;
    this.seqBar = 0;
    this.seqAccum = 0.25;
    if (this.unlocked && this.ctx && this.enabled && !this.appHidden && this.ctx.state === 'running') {
      const now = this.ctx.currentTime;
      const pm = this._getMusicPitchMul();
      const c = ACTION_CHORDS[0];
      if (this.musicSceneFilter) {
        this.musicSceneFilter.frequency.cancelScheduledValues(now);
        this.musicSceneFilter.frequency.setTargetAtTime(16000, now, 0.05);
      }
      this._playImpactCrash(now, 0.16, 1.35);
      this._playSubDrop(now, c.bass * pm, 0.20, 0.65);
      this._playBrassBraaam(now, c.bass * 2 * pm, 0.13, 0.72, 0.85);
    }
  }

  triggerFinalLapMusic() {
    if (this.musicFinalLap) return;
    this.musicFinalLap = true;
    // Jump cleanly into the High-Octane Climax Section with +8 BPM & +2 Semitone adrenaline key shift!
    this.seqBar = 24;
    this.seqStep = 0;
    this.seqAccum = 0.25;
    if (!this.unlocked || !this.ctx || !this.enabled || this.appHidden || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const pm = this._getMusicPitchMul();
    const c = ACTION_CHORDS[0];
    this._playImpactCrash(now, 0.17, 1.45);
    this._playSubDrop(now, c.bass * pm, 0.18, 0.55);
    // Ascending heroic Final-Lap Brass Call (5th -> Octave!)
    this._playActionLead(now, c.fifth * 4 * pm, 0.095, 0.18, 0.9, -0.18);
    this._playActionLead(now + 0.15, c.mid * 4 * pm, 0.125, 0.62, 1.0, 0.18);
  }

  triggerPitExitDrop() {
    if (!this.unlocked || !this.ctx || !this.enabled || this.appHidden || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const pm = this._getMusicPitchMul();
    const c = ACTION_CHORDS[this.chordIndex] || ACTION_CHORDS[0];
    if (this.musicSceneFilter) {
      this.musicSceneFilter.frequency.cancelScheduledValues(now);
      this.musicSceneFilter.frequency.setValueAtTime(900, now);
      this.musicSceneFilter.frequency.exponentialRampToValueAtTime(16000, now + 0.32);
    }
    this._playImpactCrash(now, 0.125, 0.95);
    this._playBrassBraaam(now, c.bass * 2 * pm, 0.105, 0.45, 0.8);
  }

  playOvertakeStinger() {
    if (!this.unlocked || !this.ctx || !this.enabled || this.appHidden || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this._lastOvertakeStingerAt < 3800) return;
    this._lastOvertakeStingerAt = nowMs;
    const now = this.ctx.currentTime;
    const pm = this._getMusicPitchMul();
    const c = ACTION_CHORDS[this.chordIndex] || ACTION_CHORDS[0];
    // Crisp exhilarating 2-note stereo synth/brass lift in the active key!
    this._playActionArp(now, c.top * 2 * pm, 0.068, 0.95, -0.35);
    this._playActionLead(now + 0.06, c.mid * 4 * pm, 0.075, 0.30, 0.95, 0.30);
    this.boostFlash = Math.min(1, this.boostFlash + 0.45);
  }

  playFinishFanfare(position = 1) {
    this.musicFinalLap = false;
    this.musicPodiumMode = position <= 3;
    if (!this.unlocked || !this.ctx || !this.enabled || this.appHidden || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this._playImpactCrash(now, 0.16, 1.6);
    if (position <= 3) {
      // Triumphant Major-Key F1 Podium Anthem Fanfare (D5 -> E5 -> F#5 -> A5 -> D6!)
      const fanfare = [
        { f: 587.33, t: 0.00, d: 0.16, v: 0.10 },
        { f: 659.25, t: 0.14, d: 0.16, v: 0.105 },
        { f: 739.99, t: 0.28, d: 0.22, v: 0.115 },
        { f: 880.00, t: 0.48, d: 0.24, v: 0.12 },
        { f: 1174.66, t: 0.70, d: 0.95, v: 0.135 }
      ];
      fanfare.forEach((n, idx) => {
        this._playActionLead(now + n.t, n.f, n.v, n.d, 0.95, idx % 2 === 0 ? -0.22 : 0.22);
      });
      this._playBrassBraaam(now + 0.70, 146.83, 0.12, 1.05, 0.85);
    } else {
      // Dramatic heroic finish cadence
      this._playActionLead(now, 440.0, 0.095, 0.26, 0.75, -0.15);
      this._playActionLead(now + 0.22, 587.33, 0.11, 0.65, 0.82, 0.15);
    }
  }

  /**
   * Dynamic High-Octane Adaptive F1 Action Soundtrack!
   * Reacts live to speed, active Boost/ERS, wheel-to-wheel rival duels, Pit Lane entry/exit,
   * Rain/Wetness, 5-Red-Light Countdown escalation, Final Lap Overdrive & Podium celebration!
   * Routed 100% through musicSceneFilter / musicDryBus + musicRevBus so the Musik slider controls everything cleanly.
   */
  updateAmbientMusic(dt, appState = 'menu', playerCar = null, musicCtx = null) {
    if (!this.unlocked || !this.ctx || !this.enabled || this.appHidden) return;
    if (this.ctx.state !== 'running') return;
    const safeDt = Math.min(0.06, Math.max(0.001, dt || 0.016));
    const now = this.ctx.currentTime;

    const isPaused = appState === 'paused';
    const isCountdown = appState === 'countdown';
    const isFlyover = appState === 'flyover' || appState === 'race_intro' || appState === 'intro_transition';
    const isRacing = appState === 'racing' || appState === 'finishing';
    const isPodium = appState === 'podium' || (appState === 'results' && this.musicPodiumMode);
    const isMenu = !isPaused && !isCountdown && !isFlyover && !isRacing && !isPodium;
    if (isMenu) {
      this.musicFinalLap = false;
      this.musicPodiumMode = false;
    }

    const prof = TRACK_MUSIC_PROFILES[this.musicTrackTheme] || TRACK_MUSIC_PROFILES.classic;
    const inPit = Boolean(isRacing && playerCar && (playerCar.pitState === 'entering' || playerCar.pitState === 'servicing'));
    const wetness = musicCtx && musicCtx.wetness ? Math.max(0, Math.min(1, musicCtx.wetness)) : 0;
    const isFinalLap = Boolean(isRacing && (this.musicFinalLap || (musicCtx && musicCtx.isFinalLap)));
    const litLights = musicCtx && Number.isFinite(musicCtx.countdownStep) ? musicCtx.countdownStep : this.musicCountdownLights;

    // 1) Measure live race excitement: Speed + Active Boost + Wheel-to-Wheel Duel Pressure!
    let boosting = false;
    let targetEnergy = isRacing ? 0.56 : isCountdown ? (0.38 + litLights * 0.11) : isFlyover ? 0.50 : isPodium ? 0.62 : isPaused ? 0.10 : 0.34;
    let targetDuel = 0;

    if (isRacing && playerCar) {
      const spdFrac = Math.min(1, Math.abs(playerCar.speed || 0) / 56);
      boosting =
        (playerCar.driftBoostTimer || 0) > 0 ||
        (playerCar.drsActiveTimer || 0) > 0 ||
        (playerCar.launchBoostTimer || 0) > 0 ||
        (playerCar.slipstreamBoostTimer || 0) > 0 ||
        (playerCar.apexBoostTimer || 0) > 0.2;
      if (boosting) this.boostFlash = Math.min(1, this.boostFlash + safeDt * 4.5);
      else this.boostFlash = Math.max(0, this.boostFlash - safeDt * 2.2);

      // Detect close wheel-to-wheel rival pressure (< 22u) or slipstream battle!
      let minDist = 999;
      const allCars = musicCtx && musicCtx.cars;
      if (allCars && allCars.length > 1) {
        for (let i = 0; i < allCars.length; i++) {
          const other = allCars[i];
          if (other === playerCar || other.pitState !== 'none') continue;
          const d = Math.hypot(other.x - playerCar.x, other.z - playerCar.z);
          if (d < minDist) minDist = d;
        }
      }
      const proxPressure = minDist < 22 ? Math.pow(1 - minDist / 22, 1.3) : 0;
      targetDuel = Math.min(1, Math.max(proxPressure, playerCar.inSlipstream ? 0.72 : 0, isFinalLap ? 0.55 : 0));

      targetEnergy = Math.min(
        1,
        0.38 + spdFrac * 0.42 + (boosting ? 0.24 : 0) + targetDuel * 0.18 + (isFinalLap ? 0.22 : 0) + this.boostFlash * 0.12
      );
      if (inPit) targetEnergy = 0.26;
    } else {
      this.boostFlash = Math.max(0, this.boostFlash - safeDt * 2.5);
    }

    this.raceIntensity += (targetEnergy - this.raceIntensity) * Math.min(1, safeDt * 4.2);
    this.duelIntensity += (targetDuel - this.duelIntensity) * Math.min(1, safeDt * 3.5);

    // 2) Smooth Dynamic Master Scene Filter (cockpit low-pass in Pit/Pause -> crisp wide-open shimmer on Track/Boost!)
    if (this.musicSceneFilter) {
      let targetSceneHz = 15000;
      if (isPaused) targetSceneHz = 680;
      else if (inPit) targetSceneHz = 620;
      else if (isCountdown) targetSceneHz = 1900 + litLights * 1450;
      else if (isRacing) targetSceneHz = 5200 + this.raceIntensity * 10800 - wetness * 1400;
      else if (isFlyover) targetSceneHz = 8800;
      else targetSceneHz = 7200;
      this.musicSceneFilter.frequency.setTargetAtTime(Math.max(480, targetSceneHz), now, inPit || isPaused ? 0.18 : 0.24);
    }

    // Warm cinematic string pad cushion (transposed cleanly to active key!)
    const padVol = isPaused ? 0.028 : inPit ? 0.036 : isRacing ? (0.050 + this.raceIntensity * 0.024 + wetness * 0.014) : isFlyover ? 0.054 : isCountdown ? (0.042 + litLights * 0.008) : 0.044;
    const padCutoff = isPaused ? 320 : isRacing ? (680 + this.raceIntensity * 520 + (isFinalLap ? 240 : 0)) : isFlyover ? 720 : 540;
    this.musicPadFilter.frequency.setTargetAtTime(padCutoff, now, 0.28);
    this.musicPadGain.gain.setTargetAtTime(padVol, now, 0.28);

    // 3) Adaptive Tempo (138 BPM base racing -> 146 BPM Final Lap Overdrive + subtle speed push!)
    const bpm = isRacing
      ? 138 + prof.bpmOffset + (isFinalLap ? 8 : 0) + (boosting ? 2 : 0)
      : isCountdown
      ? 126 + litLights * 3
      : isFlyover
      ? 128 + prof.bpmOffset
      : isPodium
      ? 128
      : isPaused
      ? 104
      : 124;
    const stepDur = 60 / bpm / 4;
    this.seqAccum += safeDt;
    if (this.seqAccum < stepDur) return;
    this.seqAccum = Math.min(this.seqAccum - stepDur, stepDur * 0.5);

    const step = this.seqStep;
    const barInCycle = this.seqBar % 32; // 4 x 8-bar dynamic cinema sections!
    const useVictory = isPodium;
    const chords = useVictory ? VICTORY_CHORDS : ACTION_CHORDS;
    const chordIdx = this.seqBar % chords.length;
    const c = chords[chordIdx];
    const pm = useVictory ? 1.0 : this._getMusicPitchMul();

    if (step === 0) {
      this.chordIndex = chordIdx;
      this.padOscWarm.frequency.setTargetAtTime(c.mid * pm, now, 0.18);
      this.padOscMid.frequency.setTargetAtTime(c.top * pm, now, 0.18);
      this.padOscTop.frequency.setTargetAtTime(c.mid * 2.0 * pm, now, 0.18);
    }

    const energy = this.raceIntensity;
    const duel = this.duelIntensity;

    if (isPaused) {
      if (step === 0 || step === 8) {
        this._playActionBass(now, c.bass * 2.0 * pm, 0.055, 0.16, 0.20);
      }
      if (step === 0) {
        this._triggerRelaxedPianoNote(now, c.arp[0] * pm, 0.045, 'music');
      }
    } else if (isCountdown) {
      // === ESCALATING 5-RED-LIGHTS STARTING-GRID SUSPENSE ===
      const tension = Math.min(1, 0.2 + litLights * 0.16);
      // Heavy heartbeat sub-kick accelerates from 1/2-note to 1/4-note to double-pulse at 5 red lights!
      if (step === 0 || step === 8 || (litLights >= 3 && (step === 4 || step === 12)) || (litLights >= 5 && step % 2 === 0)) {
        this._playActionKick(now, 0.13 + tension * 0.07, false);
      }
      // Rising driving 16th-note pulse bass climbs octave & filter cutoff with each light!
      if (step % 2 === 0 || litLights >= 4) {
        const accent = step % 4 === 0 ? 1.18 : 0.72;
        this._playActionBass(now, c.bass * 2.0 * pm, (0.08 + tension * 0.045) * accent, 0.24 + tension * 0.58, 0.095);
      }
      // Urgent clock-tick / crisp tension hi-hat + rising snare-rim clicks as all 5 lights glow!
      this._playActionHat(now, (step % 4 === 2 ? 0.036 : 0.022) * (0.7 + tension * 0.6), litLights >= 5 && step % 4 === 2, step % 2 === 0 ? -0.25 : 0.25);
      if (litLights >= 4 && step === 0) {
        this._playTensionRiser(now, stepDur * 16, 0.075 + tension * 0.04);
      }
      if (litLights >= 3 && step % 4 === 0) {
        this._playSpiccatoString(now, c.ostinato[(step / 2) % c.ostinato.length] * 2 * pm, 0.042 + tension * 0.032, 0.4 + tension * 0.5, step % 8 === 0 ? -0.35 : 0.35);
      }
    } else if (isPodium) {
      // === TRIUMPHANT MAJOR-KEY F1 PODIUM VICTORY ANTHEM ===
      if (KICK_PATTERN_RACE[step]) this._playActionKick(now, 0.17, true);
      if (SNARE_PATTERN_RACE[step]) this._playActionSnare(now, 0.11, true);
      if (step % 2 === 0) this._playActionHat(now, step % 4 === 2 ? 0.036 : 0.020, step % 4 === 2, step % 4 === 0 ? -0.25 : 0.25);
      if (step === 0 && chordIdx === 0) this._playImpactCrash(now, 0.11, 1.15);
      const bHit = BASS_PATTERN_RACE[step];
      if (bHit) this._playActionBass(now, c.bass * 2.0, bHit === 2 ? 0.125 : 0.095, 0.48, 0.13);
      if (STAB_PATTERN_RACE[step]) this._playActionStringStab(now, c.stab, 0.068, 0.68);
      if (step % 2 === 0) {
        const arpNote = c.arp[(step / 2) % c.arp.length];
        this._playActionArp(now, arpNote * 2.0, 0.044, 0.72, step % 4 === 0 ? -0.4 : 0.4);
      }
      const leadEvt = c.lead[step];
      if (leadEvt) this._playActionLead(now, leadEvt.f, 0.092, leadEvt.d, 0.80, 0.08);
    } else if (isRacing) {
      // === FULL 32-BAR ADAPTIVE HIGH-OCTANE F1 ACTION SCORE ===
      // Final Lap locks into Section 3 (Climax Overdrive); otherwise evolves organically across 4 distinct acts:
      // 0 (Bars 0-7):  Driving Pulse & Zimmer Cello Ostinato
      // 1 (Bars 8-15): Soaring Heroic F1 Anthem Brass
      // 2 (Bars 16-23): Dramatic Tension Breakdown (16-19) -> Snare Roll & Sweeping Riser Build (20-23)
      // 3 (Bars 24-31): FULL CLIMAX OVERDRIVE (Impact Drop + Harmonized Anthem + Turbo Arps + Taiko Fills!)
      const section = isFinalLap ? 3 : Math.floor(barInCycle / 8);
      const barInSec = barInCycle % 8;
      const isBreakdown = section === 2 && barInSec < 4;
      const isBuildUp = section === 2 && barInSec >= 4;
      const isFillBar = (this.seqBar % 4) === 3 || (isFinalLap && (this.seqBar % 2) === 1);
      const isClimaxFill = (this.seqBar % 8) === 7 || isFinalLap;

      // 0) Section Transition Crashes, Brass "Braaam" Hits & Tension Risers!
      if (step === 0) {
        if ((section === 1 || section === 3) && barInSec === 0) {
          this._playImpactCrash(now, 0.145 + energy * 0.035, 1.35);
          this._playSubDrop(now, c.bass * pm, 0.17, 0.55);
          this._playBrassBraaam(now, c.bass * 2.0 * pm, 0.115 + prof.brassBias * 0.12, 0.65, 0.72 + energy * 0.25);
        } else if (section === 3 && barInSec === 4) {
          this._playImpactCrash(now, 0.11, 1.0);
        } else if (isBuildUp && barInSec === 6) {
          // 2-bar sweeping cinema riser straight into the Bar 24 Climax Drop!
          this._playTensionRiser(now, stepDur * 32, 0.125);
        } else if (isFillBar && section !== 2 && energy > 0.62) {
          // Short 1-bar micro-riser before key phrase turns
          this._playTensionRiser(now, stepDur * 16, 0.068);
        }
      }

      // 1) Punchy Sidechained Kick Drum
      const kickPattern = (section === 3 || duel > 0.55) ? KICK_PATTERN_CLIMAX : KICK_PATTERN_RACE;
      if (isBreakdown) {
        // Dramatic half-time cinema boom on Beat 1 only (creates huge tension & contrast!)
        if (step === 0) this._playActionKick(now, 0.22, true);
      } else if (isBuildUp) {
        // Escalating 4-on-floor -> 8th-note kick push into the drop!
        const hit = barInSec >= 7 ? (step % 2 === 0 && step < 12) : (step % 4 === 0);
        if (hit) this._playActionKick(now, 0.18 + (barInSec - 4) * 0.015, true);
      } else if (kickPattern[step]) {
        const kickAcc = step === 0 ? 1.12 : 0.94;
        this._playActionKick(now, (0.195 + energy * 0.045) * kickAcc, true);
      }

      // 2) Crisp Layered Snare / Clap + Escalating Build-Up Snare Rolls!
      if (isBuildUp) {
        // Classic EDM / Zimmer action snare roll: 4ths -> 8ths -> rapid 16ths right before Bar 24 drop!
        const rollStep = barInSec === 4 ? (step % 4 === 0)
          : barInSec === 5 ? (step % 2 === 0)
          : barInSec === 6 ? (step % 2 === 0 || step >= 12)
          : true; // Bar 23: full 16th-note crescendo roll!
        if (rollStep) {
          const ramp = ((barInSec - 4) * 16 + step) / 64;
          this._playActionSnare(now, 0.055 + ramp * 0.115, step % 4 === 0);
        }
      } else if (!isBreakdown) {
        if (SNARE_PATTERN_RACE[step]) {
          this._playActionSnare(now, 0.13 + energy * 0.04, true);
        } else if (isFillBar && (step === 14 || (isClimaxFill && step === 15))) {
          this._playActionSnare(now, 0.092, false);
        } else if (duel > 0.45 && (step === 7 || step === 15)) {
          // Urgent ghost snare hits during wheel-to-wheel battles!
          this._playActionSnare(now, 0.042 * duel, false);
        }
      }

      // 3) Driving Stereo 16th-Note Hi-Hat & Shaker Forward Momentum
      const isOffbeat = step % 4 === 2;
      const hatPan = (step % 2 === 0) ? -0.28 : 0.28;
      if (!isBreakdown || step % 2 === 0) {
        const hatVol = isOffbeat ? 0.044 : (step % 2 === 0 ? 0.025 : 0.020);
        const openHat = isOffbeat && (section === 1 || section === 3 || boosting || isFinalLap);
        this._playActionHat(now, hatVol * (0.78 + energy * 0.48 + (isFinalLap ? 0.20 : 0)), openHat, hatPan);
      }

      // 4) Epic Stereo Taiko / Floor-Tom Fills at Phrase Turns & Climax!
      if (isFillBar && !isBuildUp && step >= 12) {
        const tomPitches = isClimaxFill ? [156, 134, 114, 90] : [136, 0, 112, 92];
        const tp = tomPitches[step - 12];
        if (tp > 0) this._playActionTom(now, tp * pm, 0.165 + energy * 0.03, (step - 13.5) * 0.28);
      } else if (isBreakdown && (step === 6 || step === 14)) {
        // Deep cinematic taiko heartbeat echoes during breakdown
        this._playActionTom(now, 96 * pm, 0.13, step === 6 ? -0.35 : 0.35);
      }

      // 5) Galloping Synth / Reese Bass Ostinato (tighter & octave-jumping in Climax & Final Lap!)
      const bPat = (section === 3 || isFinalLap) ? BASS_PATTERN_CLIMAX : BASS_PATTERN_RACE;
      const bHit = isBreakdown ? (step === 0 || step === 6 || step === 10 ? 1 : 0) : bPat[step];
      if (bHit) {
        const octJump = ((section === 3 || boosting || isFinalLap) && (step % 4 === 2 || step === 15)) ? 2.0 : 1.0;
        const bFreq = c.bass * 2.0 * octJump * pm;
        const bVol = (bHit === 2 ? 0.15 : 0.115) * (0.85 + energy * 0.28);
        const bBright = isBreakdown ? 0.26 : (0.40 + energy * 0.52 + (boosting ? 0.14 : 0));
        this._playActionBass(now, bFreq, bVol, bBright, isBreakdown ? 0.22 : 0.11);
      }

      // 6) Hans-Zimmer 16th-Note Driving Cello/Viola Ostinato (ALWAYS alive in duels, breakdowns, climax & high speed!)
      if (isBreakdown || isBuildUp || duel > 0.32 || energy > 0.52 || section === 0) {
        const ostFreq = c.ostinato[step % c.ostinato.length] * (isBuildUp ? 2.0 : 1.0) * pm;
        const accent = step % 4 === 0 ? 1.25 : (step % 2 === 0 ? 0.92 : 0.72);
        const ostVol = (isBreakdown || isBuildUp ? 0.068 : 0.044 + duel * 0.032) * accent * (0.75 + energy * 0.35);
        this._playSpiccatoString(now, ostFreq, ostVol, 0.38 + energy * 0.52 + duel * 0.22, step % 2 === 0 ? -0.38 : 0.38);
      }

      // 7) Syncopated Orchestral Action String Stabs (intensify into urgent DUEL rhythm when battling a rival!)
      const stabPat = (duel > 0.48 || isFinalLap) ? STAB_PATTERN_DUEL : STAB_PATTERN_RACE;
      if (!isBreakdown && stabPat[step]) {
        const stabFreqs = c.stab.map((f) => f * pm);
        const stabVol = (section === 3 || duel > 0.5 ? 0.078 : 0.056) * (0.82 + energy * 0.35);
        this._playActionStringStab(now, stabFreqs, stabVol, 0.42 + energy * 0.55);
      }

      // 8) Shimmering Stereo 16th-Note Turbo Arpeggio (Sections 2 & 3, Night tracks, OR instantaneously on Boost/ERS!)
      const showArp = section >= 2 || boosting || energy > (0.74 - prof.arpBias) || isFinalLap;
      if (showArp) {
        const arpBase = c.arp[(step + (this.seqBar % 2) * 2) % c.arp.length] * pm;
        const arpOct = (boosting || isFinalLap) && step % 4 === 3 ? 2.0 : 1.0;
        const arpVol = (boosting ? 0.062 : section === 3 || isFinalLap ? 0.052 : 0.038) * (step % 2 === 0 ? 1.0 : 0.74);
        const arpPan = Math.sin(step * 0.85) * 0.55;
        this._playActionArp(now, arpBase * arpOct, arpVol, 0.52 + energy * 0.48 + (boosting ? 0.2 : 0), arpPan);
      }

      // 9) Heroic Soaring F1 Anthem Brass/Synth Lead (Distinct B-Section & D-Section Climax Melodies + Octave Harmony!)
      const leadMap = (section === 3 || isFinalLap) ? (c.leadClimax || c.lead) : c.lead;
      const leadEvt = leadMap[step];
      if (leadEvt && !isBreakdown && (section === 1 || section === 3 || isFinalLap || (section === 2 && barInSec >= 6 && step === 0))) {
        const leadVol = (section === 3 || isFinalLap ? 0.105 : 0.088) * (0.88 + energy * 0.24 + prof.brassBias * 0.3);
        const leadBright = 0.52 + energy * 0.48 + (isFinalLap ? 0.15 : 0);
        this._playActionLead(now, leadEvt.f * pm, leadVol, leadEvt.d, leadBright, -0.14);
        // On Climax or Final Lap, add soaring harmonic brass layer (5th / octave power!) for goosebump scale!
        if ((section === 3 && energy > 0.62) || isFinalLap) {
          this._playActionLead(now, leadEvt.f * 0.5 * pm, leadVol * 0.55, leadEvt.d, leadBright * 0.85, 0.22);
        }
      }
    } else if (isFlyover) {
      // === PRE-RACE INTRO / FLYOVER: CINEMATIC GRAND PRIX BROADCAST BUILD ===
      if (step === 0 || step === 8) this._playActionKick(now, 0.14, true);
      if (step === 12) this._playActionSnare(now, 0.075, true);
      if (step % 2 === 0) this._playActionHat(now, step % 4 === 2 ? 0.028 : 0.016, false, step % 4 === 0 ? -0.3 : 0.3);
      if (BASS_PATTERN_MENU[step]) this._playActionBass(now, c.bass * 2.0 * pm, 0.105, 0.38, 0.14);
      if (step % 2 === 0) {
        this._playSpiccatoString(now, c.ostinato[(step / 2) % c.ostinato.length] * pm, 0.048, 0.52, step % 4 === 0 ? -0.35 : 0.35);
      }
      const leadEvt = c.lead[step];
      if (leadEvt) this._playActionLead(now, leadEvt.f * pm, 0.075, leadEvt.d * 1.1, 0.55, 0.1);
    } else {
      // === MENU / GARAGE / RESULTS: ENERGETIC F1 PADDOCK GROOVE (124 BPM) ===
      if (step === 0 || step === 8) this._playActionKick(now, 0.125, true);
      if (step === 4 || step === 12) this._playActionSnare(now, 0.062, false);
      if (step % 2 === 0) this._playActionHat(now, step % 4 === 2 ? 0.026 : 0.015, false, step % 4 === 0 ? -0.25 : 0.25);
      const bHit = BASS_PATTERN_MENU[step];
      if (bHit) this._playActionBass(now, c.bass * 2.0 * pm, bHit === 2 ? 0.10 : 0.075, 0.34, 0.14);
      if (step % 4 === 0) {
        const arpNote = c.arp[(step / 4) % c.arp.length] * pm;
        this._playActionArp(now, arpNote, 0.046, 0.42, (step % 8 === 0) ? -0.32 : 0.32);
      }
      const leadEvt = c.lead[step];
      if (leadEvt && (barInCycle % 16) >= 8) {
        this._playActionLead(now, leadEvt.f * pm, 0.058, leadEvt.d * 1.1, 0.38, 0.12);
      }
    }

    this.seqStep++;
    if (this.seqStep >= 16) {
      this.seqStep = 0;
      this.seqBar++;
    }
  }

  _playActionKick(now, vol, withPump = true) {
    // Punchy sub-body + crisp beater transient click!
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(148, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.068);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.175);

    osc.connect(g);
    this._routeMusic(g, 0, 0.04, false);
    osc.start(now);
    osc.stop(now + 0.19);

    // Subtle studio sidechain ducking on melodic layers -> drums punch cleanly through the mix!
    if (withPump && this.musicPumpGain) {
      const pg = this.musicPumpGain.gain;
      pg.cancelScheduledValues(now);
      pg.setValueAtTime(0.96, now);
      pg.linearRampToValueAtTime(0.68, now + 0.010);
      pg.exponentialRampToValueAtTime(1.0, now + 0.125);
    }
  }

  _playSubDrop(now, freq, vol = 0.18, dur = 0.60) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.max(48, Math.min(95, freq * 1.4)), now);
    osc.frequency.exponentialRampToValueAtTime(34, now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(g);
    this._routeMusic(g, 0, 0.08, false);
    osc.start(now);
    osc.stop(now + dur + 0.04);
  }

  _playImpactCrash(now, vol = 0.14, dur = 1.25) {
    if (!this.whiteNoiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3200, now);
    hp.frequency.exponentialRampToValueAtTime(1800, now + dur);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 10500;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(g);
    this._routeMusic(g, 0, 0.55, false);
    src.start(now, Math.random() * 0.8);
    src.stop(now + dur + 0.05);
  }

  _playTensionRiser(now, durSec = 1.8, vol = 0.10) {
    if (!this.whiteNoiseBuffer) return;
    const dur = Math.max(0.5, Math.min(4.2, durSec));
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.6;
    bp.frequency.setValueAtTime(320, now);
    bp.frequency.exponentialRampToValueAtTime(5600, now + dur * 0.96);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + dur * 0.94);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    src.connect(bp);
    bp.connect(g);
    this._routeMusic(g, 0, 0.40, false);
    src.start(now, Math.random() * 0.5);
    src.stop(now + dur + 0.04);
  }

  _playBrassBraaam(now, freq, vol = 0.12, dur = 0.65, brightness = 0.78) {
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.value = 1.6;
    flt.frequency.setValueAtTime(240, now);
    flt.frequency.exponentialRampToValueAtTime(1100 + brightness * 1100, now + 0.08);
    flt.frequency.exponentialRampToValueAtTime(420, now + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.04);
    g.gain.setValueAtTime(vol * 0.85, now + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur + 0.10);

    flt.connect(g);
    this._routeMusic(g, 0, 0.52, true);

    [-8, 0, 8].forEach((det, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(idx === 1 ? freq * 0.5 : freq, now);
      osc.detune.value = det;
      osc.connect(flt);
      osc.start(now);
      osc.stop(now + dur + 0.14);
    });
  }

  _playSpiccatoString(now, freq, vol = 0.055, brightness = 0.6, pan = 0) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);

    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(Math.min(4800, freq * (2.4 + brightness * 2.2)), now);
    flt.Q.value = 1.25;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.095);

    osc.connect(flt);
    flt.connect(g);
    this._routeMusic(g, pan, 0.34, true);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  _playActionSnare(now, vol, withBody = true) {
    if (this.whiteNoiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteNoiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1200;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 5400;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.135);

      src.connect(hp);
      hp.connect(lp);
      lp.connect(g);
      this._routeMusic(g, 0, 0.32, false);
      src.start(now, Math.random() * 1.2);
      src.stop(now + 0.15);
    }
    if (withBody) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(215, now);
      osc.frequency.exponentialRampToValueAtTime(125, now + 0.055);
      const bg = this.ctx.createGain();
      bg.gain.setValueAtTime(vol * 0.58, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(bg);
      this._routeMusic(bg, 0, 0.08, false);
      osc.start(now);
      osc.stop(now + 0.085);
    }
  }

  _playActionHat(now, vol, open = false, pan = 0) {
    if (!this.whiteNoiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = open ? 6400 : 7800;
    flt.Q.value = 1.9;
    const dur = open ? 0.105 : 0.032;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt);
    flt.connect(g);
    this._routeMusic(g, pan, open ? 0.18 : 0.04, false);
    src.start(now, Math.random() * 1.5);
    src.stop(now + dur + 0.012);
  }

  _playActionTom(now, freq, vol, pan = 0) {
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.54, now + 0.17);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = 560;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    osc.connect(flt);
    flt.connect(g);
    this._routeMusic(g, pan, 0.38, false);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  _playActionBass(now, freq, vol, brightness = 0.5, dur = 0.12) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);

    // Subtle sub-octave weight for modern cinema bass punch!
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq * 0.5, now);

    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.value = 2.6;
    const peakHz = 360 + brightness * 1120;
    flt.frequency.setValueAtTime(peakHz, now);
    flt.frequency.exponentialRampToValueAtTime(170, now + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.025);

    const sg = this.ctx.createGain();
    sg.gain.value = 0.42;

    osc.connect(flt);
    sub.connect(sg);
    sg.connect(g);
    flt.connect(g);
    this._routeMusic(g, 0, 0.12, true);

    osc.start(now);
    sub.start(now);
    osc.stop(now + dur + 0.04);
    sub.stop(now + dur + 0.04);
  }

  _playActionStringStab(now, freqs, vol, brightness = 0.5) {
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.value = 1.2;
    flt.frequency.setValueAtTime(820 + brightness * 1450, now);
    flt.frequency.exponentialRampToValueAtTime(440, now + 0.16);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.010);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.175);

    flt.connect(g);
    this._routeMusic(g, 0, 0.44, true);

    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freqs[i], now);
      osc.detune.value = (i - 1) * 5;
      osc.connect(flt);
      osc.start(now);
      osc.stop(now + 0.195);
    }
  }

  _playActionArp(now, freq, vol, brightness = 0.5, pan = 0) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);

    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.value = 1.8;
    flt.frequency.setValueAtTime(1400 + brightness * 1900, now);
    flt.frequency.exponentialRampToValueAtTime(620, now + 0.14);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.155);

    osc.connect(flt);
    flt.connect(g);
    this._routeMusic(g, pan, 0.38, true);

    osc.start(now);
    osc.stop(now + 0.17);
  }

  _playActionLead(now, freq, vol, dur = 0.42, brightness = 0.5, pan = 0) {
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.value = 1.5;
    flt.frequency.setValueAtTime(580, now);
    flt.frequency.exponentialRampToValueAtTime(1650 + brightness * 1250, now + 0.045);
    flt.frequency.exponentialRampToValueAtTime(860, now + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.028);
    g.gain.setValueAtTime(vol * 0.88, now + Math.max(0.05, dur * 0.65));
    g.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.09);

    flt.connect(g);
    this._routeMusic(g, pan, 0.54, true);

    // Expressive dual-detuned brass/synth lead with subtle pitch-swell attack!
    [-7, 7].forEach((det) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * 0.992, now);
      osc.frequency.exponentialRampToValueAtTime(freq, now + 0.028);
      osc.detune.value = det;
      osc.connect(flt);
      osc.start(now);
      osc.stop(now + dur + 0.11);
    });
  }

  _triggerRelaxedPianoNote(now, freq, vol, bus = 'music') {
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0, now);

    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.0005, now);
    g1.gain.linearRampToValueAtTime(vol, now + 0.028);
    g1.gain.exponentialRampToValueAtTime(0.0005, now + 1.55);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.0004, now);
    g2.gain.linearRampToValueAtTime(vol * 0.14, now + 0.018);
    g2.gain.exponentialRampToValueAtTime(0.0004, now + 0.60);

    const dryTarget = bus === 'sfx' ? this.sfxDryBus : this.musicDryBus;
    const revTarget = bus === 'sfx' ? this.sfxRevBus : this.musicRevBus;
    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(dryTarget);
    g1.connect(revTarget);
    g2.connect(revTarget);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.60);
    osc2.stop(now + 0.65);
  }

  _triggerWarmBassPluck(now, freq, vol) {
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = 340;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 1.8);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.musicRevBus);
    osc.start(now);
    osc.stop(now + 1.85);
  }

  /**
   * Subtle idle + live Launch-Control RPM burble on the starting grid (reacts to Gas tapping!)
   */
  updateCountdownGrid(litLights, rpm = 0.08, isOverRev = false) {
    this.musicCountdownLights = Math.max(0, Math.min(5, litLights || 0));
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    this.countdownActive = true;
    const now = this.ctx.currentTime;
    const r = Math.max(0, Math.min(1, rpm));
    this.burblePulseOscA.frequency.setTargetAtTime(14 + litLights * 1.1 + r * 22, now, 0.05);
    this.burblePulseOscB.frequency.setTargetAtTime(22 + litLights * 1.6 + r * 33, now, 0.05);
    this.burbleFilter.frequency.setTargetAtTime(105 + litLights * 8 + r * 140, now, 0.05);
    this.burbleGain.gain.setTargetAtTime(0.055 + r * 0.065, now, 0.06);

    // Subtle gas-intake breath while revving on the grid
    this.gasIntakeFilter.frequency.setTargetAtTime(210 + r * 340, now, 0.05);
    const overRevPulse = isOverRev ? (0.55 + 0.45 * Math.sin(now * 58)) : 1.0;
    this.gasIntakeGain.gain.setTargetAtTime(Math.max(0, r - 0.14) * 0.095 * overRevPulse, now, 0.05);
  }

  /**
   * Tactile F1 Gas-Tap Engine Rev Blip during Launch Control countdown!
   */
  playLaunchRevBlip(rpm = 0.5, isOverRev = false, withSweetCue = true) {
    if (!this.unlocked || !this.ctx || !this.enabled || !this.pinkNoiseBuffer) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const r = Math.max(0.05, Math.min(1, rpm));

    // Crisp filtered intake rev surge on engine bus
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    const startHz = 180 + r * 180;
    const peakHz = isOverRev ? 680 : 320 + r * 290;
    flt.frequency.setValueAtTime(startHz, now);
    flt.frequency.exponentialRampToValueAtTime(peakHz, now + 0.075);
    flt.frequency.exponentialRampToValueAtTime(startHz * 0.85, now + 0.24);
    flt.Q.value = 2.4;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(isOverRev ? 0.16 : 0.13, now + 0.024);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    src.connect(flt);
    flt.connect(g);
    g.connect(this.engineBus);
    src.start(now);
    src.stop(now + 0.28);

    // Subtle soft confirmation ping when tapping cleanly inside the green zone (or buzz if redline!)
    if (withSweetCue) {
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      if (isOverRev) {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(210, now);
        osc.frequency.setValueAtTime(175, now + 0.05);
        og.gain.setValueAtTime(0.001, now);
        og.gain.linearRampToValueAtTime(0.065, now + 0.01);
        og.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      } else if (r >= 0.56 && r <= 0.85) {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33 + r * 140, now);
        og.gain.setValueAtTime(0.001, now);
        og.gain.linearRampToValueAtTime(0.052, now + 0.01);
        og.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(293.66 + r * 240, now);
        og.gain.setValueAtTime(0.001, now);
        og.gain.linearRampToValueAtTime(0.028, now + 0.01);
        og.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      }
      osc.connect(og);
      og.connect(this.sfxDryBus);
      osc.start(now);
      osc.stop(now + 0.15);
    }
  }

  /**
   * Short realistic rubber wheelspin chirp on redline over-rev launch (and tires slider preview)
   */
  playLaunchWheelspin(strength = 0.85) {
    if (!this.unlocked || !this.ctx || !this.enabled || !this.whiteNoiseBuffer) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const s = Math.max(0.2, Math.min(1, strength));
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(1250, now);
    flt.frequency.exponentialRampToValueAtTime(1520, now + 0.20);
    flt.frequency.exponentialRampToValueAtTime(1080, now + 0.42);
    flt.Q.value = 6.5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16 * s, now + 0.045);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

    src.connect(flt);
    flt.connect(g);
    g.connect(this.tiresDryBus);
    g.connect(this.tiresRevBus);
    src.start(now);
    src.stop(now + 0.46);
  }

  /**
   * Smoothly computes realistic tire screech & asphalt scrub intensity from chassis lean (bodyRoll), slip & drift
   */
  computeTireSquealIntensity(playerCar, wetness = 0) {
    if (!playerCar) return { squeal: 0, scrub: 0, spray: 0, pitchNorm: 0 };
    const absSpeed = Math.abs(playerCar.speed || 0);
    const isOffroad =
      playerCar.surface === 'grass' ||
      playerCar.surface === 'gravel' ||
      playerCar.surface === 'sand';
    const isPitting = playerCar.pitState !== 'none';
    const isTowed = playerCar.towState && playerCar.towState !== 'none';
    if (isOffroad || isPitting || isTowed || absSpeed < 10) {
      return { squeal: 0, scrub: 0, spray: 0, pitchNorm: 0 };
    }

    const speedGate = smoothstep(10, 23, absSpeed);
    const leanNorm = Math.min(1, Math.abs(playerCar.bodyRoll || 0) / 0.068);
    const leanTrigger = smoothstep(0.40, 0.92, leanNorm);
    const slipTrigger = smoothstep(0.18, 0.85, playerCar.slipAmount || 0);
    const driftTrigger = smoothstep(0.10, 0.85, playerCar.driftIntensity || 0);
    const hardBrakeTrigger =
      (playerCar.brakeInput || 0) > 0.72 && absSpeed > 24 && (playerCar.tireHealth || 100) < 40
        ? 0.45
        : 0;

    const combinedLoad = Math.min(
      1,
      Math.max(leanTrigger * 0.85, slipTrigger, driftTrigger * 0.98, hardBrakeTrigger)
    );
    const wornFactor = (playerCar.tireHealth || 100) < 25 ? 1.15 : 1.0;

    const dryFactor = 1 - smoothstep(0.25, 0.85, wetness);
    const wetFactor = smoothstep(0.20, 0.85, wetness);

    const frontSlideBoost = (playerCar.frontSlideAmount || 0) * 0.22;
    const squeal = Math.min(1, (combinedLoad + frontSlideBoost * 0.45) * speedGate * wornFactor * dryFactor);
    const scrub = Math.min(1, (Math.max(driftTrigger * 0.95, slipTrigger * 0.80, leanTrigger * 0.55) + frontSlideBoost) * speedGate * dryFactor);
    const spray = Math.min(1, (0.25 + combinedLoad * 0.75) * speedGate * wetFactor);
    const pitchNorm = Math.min(1, 0.35 * (absSpeed / 58) + 0.45 * combinedLoad + 0.20 * leanNorm);

    return { squeal, scrub, spray, pitchNorm };
  }

  updateContinuous(playerCar, allCars = [], weather = null) {
    if (!this.unlocked || !this.ctx || !this.enabled || !this.racingActive || !playerCar || this.appHidden) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    // Throttle WebAudio parameter scheduling to ~30 Hz (smooth 60-180ms time constants -> identical audio, 4x less main-thread overhead on 120Hz!)
    const rawDt = now - (this.lastUpdateTime || 0);
    if (this.lastUpdateTime && rawDt < 0.032) return;
    const dt = Math.min(0.06, Math.max(0.008, rawDt || 0.033));
    this.lastUpdateTime = now;

    const absSpeed = Math.abs(playerCar.speed || 0);
    const speedFrac = Math.min(1.22, absSpeed / 58);
    this.smoothSpeedFrac += (speedFrac - this.smoothSpeedFrac) * Math.min(1, dt * 6);

    const throttle = playerCar.throttleInput || 0;
    const accelRate = Math.max(0, (absSpeed - this.prevSpeed) / Math.max(0.008, dt));
    this.prevSpeed = absSpeed;

    const isTowed = playerCar.towState && playerCar.towState !== 'none';
    const isPitting = playerCar.pitState !== 'none';
    const boostActive =
      playerCar.driftBoostTimer > 0 ||
      playerCar.slipstreamBoostTimer > 0 ||
      (playerCar.drsActiveTimer || 0) > 0 ||
      (playerCar.launchBoostTimer || 0) > 0;
    const wetness =
      weather && (weather.state === 'rain' || weather.state === 'drying')
        ? Math.max(0, Math.min(1, weather.wetness || 0))
        : 0;

    // 1. SUBTLE ORGANIC ENGINE BURBLE ("Motor-Gluckern") + LIFT-OFF BURBLE ("blub-blub")!
    const gearThresholds = [0, 0.16, 0.34, 0.52, 0.70, 0.86, 1.30];
    let gear = 1;
    for (let g = 1; g <= 6; g++) {
      if (speedFrac >= gearThresholds[g - 1]) gear = g;
    }
    if (!isPitting && !isTowed && gear > this.currentGear && absSpeed > 10 && throttle > 0.3) {
      // Crisp, subtle upshift breath
      this._playSoftShiftPop(0.42);
    }
    this.currentGear = gear;

    // Sports-car lift-off exhaust burble when stepping off the gas into a braking zone!
    this.liftBurbleCooldown = Math.max(0, this.liftBurbleCooldown - dt);
    if (!isPitting && !isTowed && this.prevThrottle > 0.55 && throttle < 0.12 && absSpeed > 18 && this.liftBurbleCooldown <= 0) {
      this._playLiftOffBurble();
      this.liftBurbleCooldown = 0.9;
    }
    this.prevThrottle = throttle;

    const burbleHzA = isPitting ? 13 : 15 + this.smoothSpeedFrac * 14 + throttle * 4;
    const burbleHzB = burbleHzA * 1.54;
    this.burblePulseOscA.frequency.setTargetAtTime(burbleHzA, now, 0.08);
    this.burblePulseOscB.frequency.setTargetAtTime(burbleHzB, now, 0.08);
    this.burbleFilter.frequency.setTargetAtTime(105 + this.smoothSpeedFrac * 65 + throttle * 35, now, 0.09);
    // Cozy, quiet background burble — NEVER a loud constant drone!
    const burbleVol = isTowed ? 0.045 : isPitting ? 0.055 : 0.065 + (1 - throttle * 0.35) * 0.032 + this.smoothSpeedFrac * 0.025;
    this.burbleGain.gain.setTargetAtTime(burbleVol, now, 0.09);

    // 2. DYNAMIC GAS & ACCELERATION INDUCTION SURGE (only rises when pressing Gas / accelerating!)
    const accelNorm = Math.min(1, accelRate / 22);
    const targetAccelEnv =
      isPitting || isTowed
        ? 0
        : Math.min(1, throttle * (0.35 + accelNorm * 0.65) * (0.25 + this.smoothSpeedFrac * 0.75) + (boostActive ? 0.14 : 0));
    const accelRateSmooth = targetAccelEnv > this.smoothAccelEnv ? 6.0 : 4.2;
    this.smoothAccelEnv += (targetAccelEnv - this.smoothAccelEnv) * Math.min(1, dt * accelRateSmooth);

    const gMin = gearThresholds[gear - 1];
    const gMax = gearThresholds[gear];
    const gProg = Math.max(0, Math.min(1, (speedFrac - gMin) / Math.max(0.10, gMax - gMin)));

    // Warm air-intake growl sweeps upward cleanly with throttle & RPM!
    const intakeHz = 210 + gProg * 210 + this.smoothSpeedFrac * 240 + (boostActive ? 75 : 0);
    this.gasIntakeFilter.frequency.setTargetAtTime(intakeHz, now, 0.07);
    this.gasIntakeGain.gain.setTargetAtTime(this.smoothAccelEnv * 0.125, now, 0.07);

    // Subtle warm turbo/intake air rush on hard acceleration & boost (gentle, never shrill!)
    const turboHz = 820 + gProg * 360 + this.smoothSpeedFrac * 420 + (boostActive ? 190 : 0);
    this.gasTurboFilter.frequency.setTargetAtTime(turboHz, now, 0.08);
    this.gasTurboGain.gain.setTargetAtTime(Math.max(0, this.smoothAccelEnv - 0.30) * 0.028 + (boostActive ? 0.010 : 0), now, 0.08);

    // 3. VELVET AERO WIND & PASSING RIVAL WHOOSH
    const hasSlip = playerCar.inSlipstream || playerCar.slipstreamBoostTimer > 0;
    const airVol =
      isPitting || isTowed
        ? 0
        : Math.max(0, (this.smoothSpeedFrac - 0.30) * 0.08) + (hasSlip ? 0.055 : 0) + (boostActive ? 0.018 : 0);
    this.airGain.gain.setTargetAtTime(airVol, now, 0.12);
    this.airFilter.frequency.setTargetAtTime(360 + this.smoothSpeedFrac * 480 + (hasSlip ? 240 : 0), now, 0.12);
    this._updatePassingRivalWhoosh(playerCar, allCars, now);

    // 4. REALISTIC RUBBER TIRE SCREECH & DRIFT FRICTION (Zero sine howling! Smooth fade-in & fade-out!)
    const tire = this.computeTireSquealIntensity(playerCar, wetness);

    // Asymmetric smooth envelope: responsive ~0.16s swell-in & velvety ~0.36s fade-out!
    const chRate = tire.squeal > this.smoothTireChirpEnv ? 6.2 : 3.0;
    this.smoothTireChirpEnv += (tire.squeal - this.smoothTireChirpEnv) * Math.min(1, dt * chRate);

    const scRate = tire.scrub > this.smoothTireScrubEnv ? 5.6 : 3.2;
    this.smoothTireScrubEnv += (tire.scrub - this.smoothTireScrubEnv) * Math.min(1, dt * scRate);

    const spRate = tire.spray > this.smoothSprayEnv ? 4.8 : 2.8;
    this.smoothSprayEnv += (tire.spray - this.smoothSprayEnv) * Math.min(1, dt * spRate);

    // Realistic tire screech frequency formants (slight organic shift with speed & slip load)
    const formA = 1140 + tire.pitchNorm * 360;
    const formB = 2050 + tire.pitchNorm * 580;
    this.tireChirpFilterA.frequency.setTargetAtTime(formA, now, 0.08);
    this.tireChirpFilterB.frequency.setTargetAtTime(formB, now, 0.08);
    this.tireGrainLfo.frequency.setTargetAtTime(16 + tire.pitchNorm * 10, now, 0.10);

    const chirpVol = Math.pow(Math.max(0, this.smoothTireChirpEnv), 1.3) * 0.28;
    const scrubVol = Math.pow(Math.max(0, this.smoothTireScrubEnv), 1.2) * 0.19;
    const sprayVol = this.smoothSprayEnv * 0.10;

    this.tireChirpGain.gain.setTargetAtTime(chirpVol, now, 0.06);
    this.tireScrubGain.gain.setTargetAtTime(scrubVol, now, 0.07);
    this.tireScrubFilter.frequency.setTargetAtTime(480 + tire.pitchNorm * 320, now, 0.08);
    this.wetSprayGain.gain.setTargetAtTime(sprayVol, now, 0.10);
    this.wetSprayFilter.frequency.setTargetAtTime(1250 + this.smoothSpeedFrac * 620, now, 0.10);

    // 5. KERB, OFFROAD, CROWD & RAIN
    const onKerb = playerCar.surface === 'curb' && absSpeed > 8;
    const onOffroad = playerCar.surface === 'grass' || playerCar.surface === 'gravel' || playerCar.surface === 'sand';
    this.kerbOsc.frequency.setTargetAtTime(30 + speedFrac * 24, now, 0.05);
    this.kerbGain.gain.setTargetAtTime(onKerb ? Math.min(0.10, 0.04 + speedFrac * 0.06) : 0, now, 0.05);
    this.offroadGain.gain.setTargetAtTime(onOffroad ? Math.min(0.17, speedFrac * 0.19) : 0, now, 0.09);

    this.crowdCheerLevel = Math.max(0, this.crowdCheerLevel - dt * 0.30);
    this.crowdGain.gain.setTargetAtTime(this.crowdCheerLevel * 0.11, now, 0.18);
    this.crowdFilter.frequency.setTargetAtTime(600 + this.crowdCheerLevel * 360, now, 0.18);

    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(wetness * 0.085, now, 0.22);
    }

    if ((playerCar.backfireTimer || 0) > 0.16) {
      if (this.backfireArmed) {
        this.backfireArmed = false;
        this._playSoftShiftPop(0.70);
      }
    } else {
      this.backfireArmed = true;
    }
  }

  _playSoftShiftPop(intensity = 0.5) {
    if (!this.unlocked || !this.ctx || !this.enabled || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = 210;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.085 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.engineBus);
    src.start(now);
    src.stop(now + 0.085);
  }

  /**
   * Subtle realistic sports-car lift-off exhaust burble ("blub-blub-blub" on throttle release!)
   */
  _playLiftOffBurble() {
    if (!this.unlocked || !this.ctx || !this.enabled || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    const offsets = [0, 0.09, 0.19];
    offsets.forEach((off, idx) => {
      const t0 = now + off;
      const src = this.ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 145 - idx * 14;
      flt.Q.value = 2.0;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.065 * (1 - idx * 0.22), t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.075);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.engineBus);
      src.start(t0);
      src.stop(t0 + 0.085);
    });
  }

  _updatePassingRivalWhoosh(playerCar, allCars, now) {
    if (!allCars || allCars.length <= 1) {
      this.rivalAirGain.gain.setTargetAtTime(0, now, 0.10);
      return;
    }
    let closest = null;
    let closestDist = 34;
    for (let i = 0; i < allCars.length; i++) {
      const other = allCars[i];
      if (other === playerCar || other.pitState === 'servicing' || other.towState !== 'none') continue;
      const d = Math.hypot(other.x - playerCar.x, other.z - playerCar.z);
      if (d < closestDist) {
        closestDist = d;
        closest = other;
      }
    }
    if (!closest || Math.abs(closest.speed) < 8) {
      this.rivalAirGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }
    const dx = closest.x - playerCar.x;
    const dz = closest.z - playerCar.z;
    const invD = 1 / Math.max(1.5, closestDist);
    const closing = -((closest.vx - playerCar.vx) * dx + (closest.vz - playerCar.vz) * dz) * invD;
    const doppler = Math.max(0.75, Math.min(1.30, 1 + closing / 140));
    const prox = Math.max(0, 1 - closestDist / 34);
    const relSpd = Math.min(1, Math.hypot(closest.vx - playerCar.vx, closest.vz - playerCar.vz) / 22);
    const vol = prox * prox * (0.035 + relSpd * 0.09);

    this.rivalAirFilter.frequency.setTargetAtTime(460 * doppler, now, 0.06);
    this.rivalAirGain.gain.setTargetAtTime(vol, now, 0.08);
  }

  playRadioBeep() {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    [587.33, 880.0].forEach((freq, idx) => {
      const t0 = now + idx * 0.075;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.10, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
      osc.connect(g);
      g.connect(this.sfxDryBus);
      g.connect(this.sfxRevBus);
      osc.start(t0);
      osc.stop(t0 + 0.12);
    });
  }

  triggerCrowdCheer(strength = 0.85) {
    this.crowdCheerLevel = Math.max(this.crowdCheerLevel, Math.min(1.1, strength));
  }

  /**
   * Mario-Kart / F1 Grand Prix Broadcast Intro Fanfare as the wide scenic track preview opens!
   */
  playRaceIntroFanfare() {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    this.triggerCrowdCheer(0.55);

    // Bright heroic ascending Grand Prix fanfare motif (D4 -> F4 -> A4 -> C5 -> D5!)
    const notes = [
      { f: 293.66, t: 0.00, d: 0.28, v: 0.09 },
      { f: 349.23, t: 0.18, d: 0.28, v: 0.095 },
      { f: 440.00, t: 0.36, d: 0.32, v: 0.105 },
      { f: 523.25, t: 0.56, d: 0.34, v: 0.105 },
      { f: 587.33, t: 0.78, d: 0.95, v: 0.125 }
    ];
    for (const n of notes) {
      const t0 = now + n.t;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(n.f, t0);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(n.f * 3.8, t0);
      flt.frequency.exponentialRampToValueAtTime(n.f * 1.9, t0 + n.d);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0005, t0);
      g.gain.linearRampToValueAtTime(n.v, t0 + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + n.d);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.musicDryBus);
      g.connect(this.musicRevBus);
      osc.start(t0);
      osc.stop(t0 + n.d + 0.04);
    }

    // Warm resonant low brass cushion (D3 + A3)
    [146.83, 220.0].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.11 : 0.075, now + 0.20);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 1.85);
      osc.connect(g);
      g.connect(this.musicDryBus);
      g.connect(this.musicRevBus);
      osc.start(now);
      osc.stop(now + 1.90);
    });
  }

  /**
   * Exhilarating Transition-to-Start Sound (plays as camera swoops down onto the Starting Grid!):
   * Rising heroic chord swell + F1 engines igniting on the grid -> lands seamlessly into the 5 Start Lights!
   */
  playRaceIntroToGridSound(durationSec = 0.85) {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const dur = Math.max(0.45, Math.min(1.2, durationSec));

    // 1) Crisp ascending Mario-Kart / F1 grid-ready arpeggio + brass swell leading straight into Beat 1!
    const arp = [293.66, 369.99, 440.00, 587.33]; // D4 -> F#4 -> A4 -> D5 triumphant lift!
    arp.forEach((freq, idx) => {
      const t0 = now + idx * (dur * 0.16);
      const osc = this.ctx.createOscillator();
      osc.type = idx === arp.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0008, t0);
      g.gain.linearRampToValueAtTime(idx === arp.length - 1 ? 0.14 : 0.095, t0 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + (idx === arp.length - 1 ? 0.52 : 0.24));
      osc.connect(g);
      g.connect(this.sfxDryBus);
      g.connect(this.sfxRevBus);
      osc.start(t0);
      osc.stop(t0 + 0.56);
    });

    // 2) Cinematic camera-swoop air whoosh + F1 Grid Engine Ignition Rev!
    if (this.pinkNoiseBuffer) {
      const whoosh = this.ctx.createBufferSource();
      whoosh.buffer = this.pinkNoiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(220, now);
      flt.frequency.exponentialRampToValueAtTime(1180, now + dur * 0.72);
      flt.frequency.exponentialRampToValueAtTime(340, now + dur);
      flt.Q.value = 1.9;
      const wg = this.ctx.createGain();
      wg.gain.setValueAtTime(0.001, now);
      wg.gain.linearRampToValueAtTime(0.14, now + dur * 0.55);
      wg.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.04);
      whoosh.connect(flt);
      flt.connect(wg);
      wg.connect(this.sfxDryBus);
      whoosh.start(now);
      whoosh.stop(now + dur + 0.08);

      // F1 grid engine rev-up as all 8 cars come into focus!
      const eng = this.ctx.createBufferSource();
      eng.buffer = this.pinkNoiseBuffer;
      const eFlt = this.ctx.createBiquadFilter();
      eFlt.type = 'bandpass';
      eFlt.frequency.setValueAtTime(160, now + dur * 0.20);
      eFlt.frequency.exponentialRampToValueAtTime(520, now + dur * 0.78);
      eFlt.frequency.exponentialRampToValueAtTime(240, now + dur + 0.14);
      eFlt.Q.value = 2.8;
      const eg = this.ctx.createGain();
      eg.gain.setValueAtTime(0.001, now + dur * 0.20);
      eg.gain.linearRampToValueAtTime(0.15, now + dur * 0.65);
      eg.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.18);
      eng.connect(eFlt);
      eFlt.connect(eg);
      eg.connect(this.engineBus);
      eng.start(now + dur * 0.20);
      eng.stop(now + dur + 0.22);
    }

    // 3) Crisp "GRID READY" harmonic bell landing right as the 5 Start Lights appear!
    const bellT = now + dur * 0.86;
    [587.33, 880.0].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, bellT);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0008, bellT);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.11 : 0.075, bellT + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, bellT + 0.36);
      osc.connect(g);
      g.connect(this.sfxDryBus);
      g.connect(this.sfxRevBus);
      osc.start(bellT);
      osc.stop(bellT + 0.40);
    });
  }

  playStartBeep(isGo = false) {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;

    if (!isGo) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.15, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
      osc.connect(g);
      g.connect(this.sfxDryBus);
      g.connect(this.sfxRevBus);
      osc.start(now);
      osc.stop(now + 0.22);
      return;
    }

    // Warm resonant D-minor start chord + quick acceleration air launch!
    [146.83, 220.0, 293.66, 349.23, 587.33].forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(idx < 2 ? 0.11 : 0.075, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.85);
      osc.connect(g);
      g.connect(this.sfxDryBus);
      g.connect(this.sfxRevBus);
      osc.start(now);
      osc.stop(now + 0.90);
    });
    this.triggerCrowdCheer(0.85);
  }

  playImpact(strength = 0.5) {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0.15, Math.min(1, strength));

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.16);
    og.gain.setValueAtTime(0.26 * s, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(og);
    og.connect(this.sfxDryBus);
    osc.start(now);
    osc.stop(now + 0.20);

    if (this.pinkNoiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 360;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.14 * s, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      src.connect(flt);
      flt.connect(ng);
      ng.connect(this.sfxDryBus);
      src.start(now);
      src.stop(now + 0.14);
    }
  }

  playPitService(duration = 2.35) {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const dur = Math.max(1.0, duration);

    const fracs = [0.16, 0.25, 0.64, 0.73];
    for (const f of fracs) {
      const t0 = now + dur * f;
      const burstLen = Math.min(0.18, dur * 0.10);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, t0);
      osc.frequency.exponentialRampToValueAtTime(960, t0 + burstLen * 0.35);
      osc.frequency.exponentialRampToValueAtTime(440, t0 + burstLen);

      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 940;
      flt.Q.value = 1.8;

      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.18, t0 + 0.016);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + burstLen);

      osc.connect(flt);
      flt.connect(g);
      g.connect(this.sfxDryBus);
      osc.start(t0);
      osc.stop(t0 + burstLen + 0.02);
    }

    // Crisp jack drop thump
    const tDrop = now + dur * 0.83;
    const drop = this.ctx.createOscillator();
    const dg = this.ctx.createGain();
    drop.type = 'sine';
    drop.frequency.setValueAtTime(102, tDrop);
    drop.frequency.exponentialRampToValueAtTime(36, tDrop + 0.12);
    dg.gain.setValueAtTime(0.24, tDrop);
    dg.gain.exponentialRampToValueAtTime(0.001, tDrop + 0.14);
    drop.connect(dg);
    dg.connect(this.sfxDryBus);
    drop.start(tDrop);
    drop.stop(tDrop + 0.15);
  }

  playLightsOut() {
    this.playStartBeep(true);
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    // Crisp high-contrast Lights-Out relay snap transient
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1046.5, now);
    osc.frequency.exponentialRampToValueAtTime(523.25, now + 0.085);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.sfxDryBus);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playFalseStartBuzz() {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    [0, 0.13].forEach((off) => {
      const t0 = now + off;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(155, t0);
      osc.frequency.linearRampToValueAtTime(125, t0 + 0.10);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 520;
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.14, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.sfxDryBus);
      osc.start(t0);
      osc.stop(t0 + 0.12);
    });
  }

  playApexChime() {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    [659.25, 987.77].forEach((freq, idx) => {
      const t0 = now + idx * 0.036;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.065 : 0.08, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.22);
      osc.connect(g);
      g.connect(this.sfxDryBus);
      g.connect(this.sfxRevBus);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
  }

  playPitTimingHit(grade = 'good') {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    if (grade === 'miss') {
      // Dull metallic wheel-nut jam clank
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.14);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 460;
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.sfxDryBus);
      osc.start(now);
      osc.stop(now + 0.16);
      return;
    }
    // Crisp pneumatic F1 wheel-gun zip + harmonic hit confirmation
    const isPerfect = grade === 'perfect';
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isPerfect ? 640 : 500, now);
    osc.frequency.exponentialRampToValueAtTime(isPerfect ? 1320 : 920, now + 0.075);
    osc.frequency.exponentialRampToValueAtTime(isPerfect ? 880 : 620, now + 0.16);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(isPerfect ? 0.18 : 0.13, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g);
    g.connect(this.sfxDryBus);
    g.connect(this.sfxRevBus);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playPitGo() {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    [587.33, 880.0].forEach((freq, idx) => {
      const t0 = now + idx * 0.08;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.14, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      osc.connect(g);
      g.connect(this.sfxDryBus);
      g.connect(this.sfxRevBus);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
  }

  /**
   * Clean Acceleration Surge + Subtle Harmonic Chime on Drift / DRS / Launch Boost!
   */
  playBoost(kind = 'drift_mini') {
    if (kind === 'apex') {
      this.playApexChime();
      return;
    }
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const isUltra = kind === 'drift_ultra';
    const isSuper = isUltra || kind === 'drift_super' || kind === 'drs';
    const isLaunch = kind === 'launch';
    const c = AMBIENT_CHORDS[this.chordIndex] || AMBIENT_CHORDS[0];

    // Subtle warm intake whoosh surge (quiet & refined, never overpowering!)
    if (this.pinkNoiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(280, now);
      flt.frequency.exponentialRampToValueAtTime(isUltra ? 1020 : isSuper ? 860 : 680, now + 0.30);
      flt.Q.value = 1.0;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(isUltra ? 0.058 : isSuper ? 0.044 : 0.032, now + 0.07);
      ng.gain.exponentialRampToValueAtTime(0.001, now + (isUltra ? 0.50 : 0.38));
      src.connect(flt);
      flt.connect(ng);
      ng.connect(this.sfxDryBus);
      ng.connect(this.sfxRevBus);
      src.start(now);
      src.stop(now + 0.54);
    }

    // Soft airy piano accent matching the relaxing ambient score (routed on SFX bus!)
    const notes = isUltra
      ? [c.mid * 2, c.top * 2, c.mid * 4]
      : isSuper || isLaunch
      ? [c.mid * 2, c.top * 2]
      : [c.top * 2];
    notes.forEach((f, idx) => {
      this._triggerRelaxedPianoNote(now + idx * 0.045, f, (isUltra ? 0.050 : 0.038) / (idx * 0.45 + 1), 'sfx');
    });
  }

  playTowHorn() {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    [0, 0.22].forEach((off) => {
      const t0 = now + off;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(392, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      osc.connect(g);
      g.connect(this.sfxDryBus);
      g.connect(this.sfxRevBus);
      osc.start(t0);
      osc.stop(t0 + 0.20);
    });
  }

  playUpgradeBuy() {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    [293.66, 440.0, 587.33, 739.99].forEach((freq, idx) => {
      this._triggerRelaxedPianoNote(now + idx * 0.055, freq, 0.085, 'sfx');
    });
  }

  playLapChime(isFinal = false) {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    if (isFinal) this.triggerCrowdCheer(0.95);
    const notes = isFinal
      ? [293.66, 440.0, 587.33, 739.99]
      : [440.0, 587.33];
    notes.forEach((freq, idx) => {
      this._triggerRelaxedPianoNote(now + idx * 0.075, freq, isFinal ? 0.10 : 0.08, 'sfx');
    });
  }
}
