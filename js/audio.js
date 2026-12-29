// APEX MINI GP – Hans Zimmer Style Cinematic Procedural Sound Engine (Web Audio API, 0 external files, iOS Safari safe)
// Features:
// - Lush procedural Concert-Hall Reverb (AIR Studios style warm dark tail)
// - Adaptive Hans Zimmer D-Minor Score: breathing low cello/organ chords (Dm -> Bb -> F -> C),
//   driving 16th-note ostinato pulse & deep cinematic Taiko heartbeat synced dynamically to race pace!
// - Ultra-smooth velvet kinetic sub-pulse & aero wind (ZERO harsh buzzing sawtooth engine noise!)
// - Silky-smooth progressive tire squeal ("Auto-Quietschen"): fades in & out smoothly past a cornering lean/roll
//   threshold using resonant singing rubber harmonics + soft asphalt scrub (and wet hydro-spray in rain).
// - Cinematic Zimmer brass/string blooms for 5-light start, DRS/Boost swells, fastest laps & finish!

// D Minor Zimmer progression: Dm -> Bb -> F -> C (warm chords + relaxing felt-piano notes + driving ostinato)
const ZIMMER_CHORDS = [
  {
    bass: 73.42, fifth: 110.00, mid: 146.83, top: 174.61,
    piano: [293.66, 440.00, 349.23, 329.63, 293.66, 440.00, 523.25, 440.00], // D4 A4 F4 E4 D4 A4 C5 A4
    arp: [146.83, 220.00, 293.66, 349.23, 220.00, 293.66, 329.63, 220.00]
  }, // Dm
  {
    bass: 58.27, fifth: 87.31, mid: 116.54, top: 146.83,
    piano: [293.66, 349.23, 466.16, 440.00, 349.23, 293.66, 349.23, 440.00], // D4 F4 Bb4 A4 F4 D4 F4 A4
    arp: [116.54, 174.61, 233.08, 293.66, 174.61, 233.08, 261.63, 174.61]
  }, // Bb
  {
    bass: 87.31, fifth: 130.81, mid: 174.61, top: 220.00,
    piano: [349.23, 440.00, 523.25, 440.00, 349.23, 523.25, 587.33, 523.25], // F4 A4 C5 A4 F4 C5 D5 C5
    arp: [174.61, 261.63, 349.23, 440.00, 261.63, 349.23, 392.00, 261.63]
  }, // F
  {
    bass: 65.41, fifth: 98.00, mid: 130.81, top: 164.81,
    piano: [329.63, 392.00, 440.00, 392.00, 329.63, 293.66, 329.63, 392.00], // E4 G4 A4 G4 E4 D4 E4 G4
    arp: [130.81, 196.00, 261.63, 329.63, 196.00, 261.63, 293.66, 220.00]
  }  // C -> gentle resolution
];

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export class SoundEngine {
  constructor(initialEnabled = true) {
    this.enabled = initialEnabled;
    this.ctx = null;
    this.masterGain = null;
    this.dryBus = null;
    this.reverbSend = null;
    this.reverbNode = null;

    // Hans Zimmer continuous orchestral pad layers
    this.scoreGain = null;
    this.padFilter = null;
    this.padOscBass = null;
    this.padOscFifth = null;
    this.padOscMid = null;
    this.padOscTop = null;
    this.padLfo = null;

    // Subtle velvet kinetic car bed (NO harsh sawtooth!)
    this.motionGain = null;
    this.motionFilter = null;
    this.motionSubOsc = null;
    this.motionBodyOsc = null;

    // Aerodynamic wind & Doppler passing whoosh
    this.airGain = null;
    this.airFilter = null;
    this.rivalAirGain = null;
    this.rivalAirFilter = null;

    // Silky singing tire squeal ("schönes Auto-Quietschen") + velvet tarmac scrub
    this.squealGain = null;
    this.squealOscA = null;
    this.squealOscB = null;
    this.squealLfo = null;
    this.squealFilter = null;
    this.scrubGain = null;
    this.scrubFilter = null;
    this.wetSprayGain = null;
    this.wetSprayFilter = null;

    // Tactile track surfaces & atmosphere
    this.offroadGain = null;
    this.kerbGain = null;
    this.kerbOsc = null;
    this.crowdGain = null;
    this.crowdFilter = null;
    this.rainGain = null;

    this.noiseBuffer = null;
    this.unlocked = false;
    this.racingActive = false;
    this.countdownActive = false;

    // Musical & smooth envelope runtime state
    this.lastUpdateTime = 0;
    this.currentGear = 1;
    this.smoothSpeedFrac = 0;
    this.smoothSquealEnv = 0;
    this.smoothScrubEnv = 0;
    this.smoothSprayEnv = 0;
    this.scoreTime = 0;
    this.chordIndex = 0;
    this.ostinatoAccum = 0;
    this.ostinatoStep = 0;
    this.pianoAccum = 0.55;
    this.pianoStep = 0;
    this.appHidden = false;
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

      // Mastering dynamics keeps orchestral swells & tire harmonics lush and clean on iPhone 13 mini speakers
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 3.2;
      comp.attack.value = 0.012;
      comp.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? 0.68 : 0;
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);

      this.dryBus = this.ctx.createGain();
      this.dryBus.gain.value = 1.0;
      this.dryBus.connect(this.masterGain);

      // Procedural Concert-Hall Reverb (warm dark decay inspired by AIR Studios)
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this._createCinematicReverbIR(2.1, 2.8);
      const revReturn = this.ctx.createGain();
      revReturn.gain.value = 0.36;
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 1.0;
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(revReturn);
      revReturn.connect(this.masterGain);

      // Silent 1-sample kick wakes Safari / WebKit hardware audio cleanly
      const kick = this.ctx.createBufferSource();
      kick.buffer = this.ctx.createBuffer(1, 1, 22050);
      kick.connect(this.ctx.destination);
      kick.start(0);

      // Velvety pink noise buffer (2.5s seamless loop)
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * 2.5);
      this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.06) * 1.8));
      }

      this._setupZimmerScoreLayer();
      this._setupVelvetMotionLayer();
      this._setupSilkyTireSquealLayer();
      this._setupAtmosphereLayers();

      if (this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
      this.unlocked = true;
    } catch (err) {
      console.warn('[APEX Audio] Web Audio init failed:', err);
    }
  }

  _createCinematicReverbIR(durationSec = 2.1, decayPow = 2.8) {
    const sr = this.ctx.sampleRate;
    const length = Math.floor(sr * durationSec);
    const ir = this.ctx.createBuffer(2, length, sr);
    for (let ch = 0; ch < 2; ch++) {
      const buf = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Soft pre-delay bloom + exponential warm dark decay (no harsh metallic ring)
        const env = Math.min(1, i / (sr * 0.022)) * Math.pow(1 - t, decayPow);
        const white = Math.random() * 2 - 1;
        // Progressively darker tail (simulates orchestral hall absorption)
        const alpha = 0.24 - t * 0.16;
        lp += alpha * (white - lp);
        buf[i] = lp * env * 0.85;
      }
    }
    return ir;
  }

  _setupZimmerScoreLayer() {
    this.padFilter = this.ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = 320;
    this.padFilter.Q.value = 0.9;

    this.scoreGain = this.ctx.createGain();
    this.scoreGain.gain.value = 0;

    // 4-voice warm cinematic cello/organ choir (pure sine & triangle — zero harsh buzz!)
    const chord = ZIMMER_CHORDS[0];
    const makePadVoice = (type, freq, detuneCents, gainVal) => {
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detuneCents;
      const g = this.ctx.createGain();
      g.gain.value = gainVal;
      osc.connect(g);
      g.connect(this.padFilter);
      osc.start();
      return osc;
    };

    this.padOscBass = makePadVoice('sine', chord.bass, 0, 0.42);
    this.padOscFifth = makePadVoice('triangle', chord.fifth, -4, 0.24);
    this.padOscMid = makePadVoice('triangle', chord.mid, 5, 0.22);
    this.padOscTop = makePadVoice('sine', chord.top, -3, 0.14);

    // Slow organic orchestral breathing LFO on pad filter
    this.padLfo = this.ctx.createOscillator();
    this.padLfo.type = 'sine';
    this.padLfo.frequency.value = 0.18;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 38;
    this.padLfo.connect(lfoGain);
    lfoGain.connect(this.padFilter.frequency);
    this.padLfo.start();

    this.padFilter.connect(this.scoreGain);
    this.scoreGain.connect(this.dryBus);
    this.scoreGain.connect(this.reverbSend);
  }

  _setupVelvetMotionLayer() {
    // Deep, whisper-clean kinetic pulse (replaces irritating buzzy motor!)
    this.motionFilter = this.ctx.createBiquadFilter();
    this.motionFilter.type = 'lowpass';
    this.motionFilter.frequency.value = 220;
    this.motionFilter.Q.value = 0.7;

    this.motionGain = this.ctx.createGain();
    this.motionGain.gain.value = 0;

    this.motionSubOsc = this.ctx.createOscillator();
    this.motionSubOsc.type = 'sine';
    this.motionSubOsc.frequency.value = 54;
    const subG = this.ctx.createGain();
    subG.gain.value = 0.58;

    this.motionBodyOsc = this.ctx.createOscillator();
    this.motionBodyOsc.type = 'triangle';
    this.motionBodyOsc.frequency.value = 108;
    const bodyG = this.ctx.createGain();
    bodyG.gain.value = 0.24;

    this.motionSubOsc.connect(subG);
    this.motionBodyOsc.connect(bodyG);
    subG.connect(this.motionFilter);
    bodyG.connect(this.motionFilter);
    this.motionFilter.connect(this.motionGain);
    this.motionGain.connect(this.dryBus);

    this.motionSubOsc.start();
    this.motionBodyOsc.start();

    // Silky aero wind flow (gives pure speed & slipstream rush)
    const airSrc = this.ctx.createBufferSource();
    airSrc.buffer = this.noiseBuffer;
    airSrc.loop = true;
    this.airFilter = this.ctx.createBiquadFilter();
    this.airFilter.type = 'bandpass';
    this.airFilter.frequency.value = 420;
    this.airFilter.Q.value = 0.75;
    this.airGain = this.ctx.createGain();
    this.airGain.gain.value = 0;
    airSrc.connect(this.airFilter);
    this.airFilter.connect(this.airGain);
    this.airGain.connect(this.dryBus);
    airSrc.start();

    // Passing rival cinematic aero Doppler whoosh (no buzzy oscillators!)
    const rivalSrc = this.ctx.createBufferSource();
    rivalSrc.buffer = this.noiseBuffer;
    rivalSrc.loop = true;
    this.rivalAirFilter = this.ctx.createBiquadFilter();
    this.rivalAirFilter.type = 'bandpass';
    this.rivalAirFilter.frequency.value = 520;
    this.rivalAirFilter.Q.value = 1.4;
    this.rivalAirGain = this.ctx.createGain();
    this.rivalAirGain.gain.value = 0;
    rivalSrc.connect(this.rivalAirFilter);
    this.rivalAirFilter.connect(this.rivalAirGain);
    this.rivalAirGain.connect(this.dryBus);
    this.rivalAirGain.connect(this.reverbSend);
    rivalSrc.start();
  }

  _setupSilkyTireSquealLayer() {
    // 1) Singing performance rubber resonance ("schönes Auto-Quietschen")
    // Two warm pure sine formants (fundamental + musical fifth harmonic) with gentle organic stick-slip vibrato!
    this.squealFilter = this.ctx.createBiquadFilter();
    this.squealFilter.type = 'bandpass';
    this.squealFilter.frequency.value = 880;
    this.squealFilter.Q.value = 2.8;

    const squealSilkCap = this.ctx.createBiquadFilter();
    squealSilkCap.type = 'lowpass';
    squealSilkCap.frequency.value = 1950;
    squealSilkCap.Q.value = 0.6;

    this.squealGain = this.ctx.createGain();
    this.squealGain.gain.value = 0;

    this.squealOscA = this.ctx.createOscillator();
    this.squealOscA.type = 'sine';
    this.squealOscA.frequency.value = 820;
    const sqAGain = this.ctx.createGain();
    sqAGain.gain.value = 0.72;

    this.squealOscB = this.ctx.createOscillator();
    this.squealOscB.type = 'sine';
    this.squealOscB.frequency.value = 1226;
    const sqBGain = this.ctx.createGain();
    sqBGain.gain.value = 0.24;

    // Gentle stick-slip vibrato gives real rubber texture instead of a static synth tone
    this.squealLfo = this.ctx.createOscillator();
    this.squealLfo.type = 'sine';
    this.squealLfo.frequency.value = 6.2;
    const lfoDepthA = this.ctx.createGain();
    lfoDepthA.gain.value = 16;
    const lfoDepthB = this.ctx.createGain();
    lfoDepthB.gain.value = 24;
    this.squealLfo.connect(lfoDepthA);
    this.squealLfo.connect(lfoDepthB);
    lfoDepthA.connect(this.squealOscA.frequency);
    lfoDepthB.connect(this.squealOscB.frequency);

    // Subtle filtered pink noise blended into the rubber resonance so it feels physical on hot tarmac
    const squealTexSrc = this.ctx.createBufferSource();
    squealTexSrc.buffer = this.noiseBuffer;
    squealTexSrc.loop = true;
    const squealTexGain = this.ctx.createGain();
    squealTexGain.gain.value = 0.26;
    squealTexSrc.connect(squealTexGain);
    squealTexGain.connect(this.squealFilter);

    this.squealOscA.connect(sqAGain);
    this.squealOscB.connect(sqBGain);
    sqAGain.connect(this.squealFilter);
    sqBGain.connect(this.squealFilter);
    this.squealFilter.connect(squealSilkCap);
    squealSilkCap.connect(this.squealGain);
    this.squealGain.connect(this.dryBus);

    // Small tasteful reverb send so cornering tire squeal blooms cinematically into the track space!
    const squealRevTap = this.ctx.createGain();
    squealRevTap.gain.value = 0.35;
    this.squealGain.connect(squealRevTap);
    squealRevTap.connect(this.reverbSend);

    this.squealOscA.start();
    this.squealOscB.start();
    this.squealLfo.start();
    squealTexSrc.start();

    // 2) Velvet low-mid tarmac scrub bed for deeper drifts (warm, never hiss!)
    const scrubSrc = this.ctx.createBufferSource();
    scrubSrc.buffer = this.noiseBuffer;
    scrubSrc.loop = true;
    this.scrubFilter = this.ctx.createBiquadFilter();
    this.scrubFilter.type = 'bandpass';
    this.scrubFilter.frequency.value = 460;
    this.scrubFilter.Q.value = 1.1;
    this.scrubGain = this.ctx.createGain();
    this.scrubGain.gain.value = 0;
    scrubSrc.connect(this.scrubFilter);
    this.scrubFilter.connect(this.scrubGain);
    this.scrubGain.connect(this.dryBus);
    scrubSrc.start();

    // 3) Wet asphalt hydro-spray crossfade when cornering/drifting in rain
    const spraySrc = this.ctx.createBufferSource();
    spraySrc.buffer = this.noiseBuffer;
    spraySrc.loop = true;
    this.wetSprayFilter = this.ctx.createBiquadFilter();
    this.wetSprayFilter.type = 'bandpass';
    this.wetSprayFilter.frequency.value = 1450;
    this.wetSprayFilter.Q.value = 0.75;
    this.wetSprayGain = this.ctx.createGain();
    this.wetSprayGain.gain.value = 0;
    spraySrc.connect(this.wetSprayFilter);
    this.wetSprayFilter.connect(this.wetSprayGain);
    this.wetSprayGain.connect(this.dryBus);
    spraySrc.start();
  }

  _setupAtmosphereLayers() {
    // Off-road soft gravel/sand rumble
    const offSrc = this.ctx.createBufferSource();
    offSrc.buffer = this.noiseBuffer;
    offSrc.loop = true;
    const offFilter = this.ctx.createBiquadFilter();
    offFilter.type = 'lowpass';
    offFilter.frequency.value = 190;
    this.offroadGain = this.ctx.createGain();
    this.offroadGain.gain.value = 0;
    offSrc.connect(offFilter);
    offFilter.connect(this.offroadGain);
    this.offroadGain.connect(this.dryBus);
    offSrc.start();

    // Soft tactile kerb rumble (warm sine/triangle rib vibration instead of harsh square wave)
    this.kerbOsc = this.ctx.createOscillator();
    this.kerbOsc.type = 'triangle';
    this.kerbOsc.frequency.value = 42;
    const kerbFilter = this.ctx.createBiquadFilter();
    kerbFilter.type = 'lowpass';
    kerbFilter.frequency.value = 120;
    this.kerbGain = this.ctx.createGain();
    this.kerbGain.gain.value = 0;
    this.kerbOsc.connect(kerbFilter);
    kerbFilter.connect(this.kerbGain);
    this.kerbGain.connect(this.dryBus);
    this.kerbOsc.start();

    // Distant warm stadium swell
    const crowdSrc = this.ctx.createBufferSource();
    crowdSrc.buffer = this.noiseBuffer;
    crowdSrc.loop = true;
    this.crowdFilter = this.ctx.createBiquadFilter();
    this.crowdFilter.type = 'bandpass';
    this.crowdFilter.frequency.value = 620;
    this.crowdFilter.Q.value = 0.7;
    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = 0;
    crowdSrc.connect(this.crowdFilter);
    this.crowdFilter.connect(this.crowdGain);
    this.crowdGain.connect(this.dryBus);
    this.crowdGain.connect(this.reverbSend);
    crowdSrc.start();

    // Soft cinematic rain patter
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1750;
    rainFilter.Q.value = 0.65;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.dryBus);
    rainSrc.start();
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
      this.masterGain.gain.setTargetAtTime(this.enabled ? 0.68 : 0, now, 0.14);
    }
  }

  setEnabled(enabled, withFeedback = false) {
    this.enabled = enabled;
    if (enabled) this.unlock();
    if (this.masterGain && this.ctx) {
      if (enabled && this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
      this.masterGain.gain.setTargetAtTime(enabled && !this.appHidden ? 0.68 : 0, this.ctx.currentTime, 0.06);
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
    this.smoothSquealEnv = 0;
    this.smoothScrubEnv = 0;
    this.smoothSprayEnv = 0;
    // Fade out car & track SFX smoothly while KEEPING the relaxing background music flowing seamlessly!
    if (this.ctx && this.motionGain) {
      const now = this.ctx.currentTime;
      this.motionGain.gain.setTargetAtTime(0, now, 0.14);
      this.airGain.gain.setTargetAtTime(0, now, 0.14);
      this.rivalAirGain.gain.setTargetAtTime(0, now, 0.12);
      this.squealGain.gain.setTargetAtTime(0, now, 0.16);
      this.scrubGain.gain.setTargetAtTime(0, now, 0.16);
      this.wetSprayGain.gain.setTargetAtTime(0, now, 0.16);
      this.offroadGain.gain.setTargetAtTime(0, now, 0.12);
      this.kerbGain.gain.setTargetAtTime(0, now, 0.10);
      this.crowdGain.gain.setTargetAtTime(0, now, 0.22);
      if (this.rainGain) this.rainGain.gain.setTargetAtTime(0, now, 0.22);
    }
  }

  /**
   * Continuous Relaxing Hans-Zimmer Ambient Piano & Warm Pad Score — plays across Menu, Garage, Pause, Results & Podium,
   * and smoothly crossfades into the active racing score without EVER dropping to silence!
   */
  updateAmbientMusic(dt, appState = 'menu') {
    if (!this.unlocked || !this.ctx || !this.enabled || this.appHidden) return;
    if (this.ctx.state !== 'running') return;
    const safeDt = Math.min(0.08, Math.max(0.001, dt || 0.016));
    const now = this.ctx.currentTime;

    // During active racing or countdown, updateContinuous / updateCountdownGrid drive the dynamic score layers;
    // everywhere else (menu, garage, pause, results, podium) play the serene, relaxing ambient piano + pad!
    if (appState === 'racing' || appState === 'finishing' || appState === 'countdown') {
      return;
    }

    this.scoreTime += safeDt;
    const barDuration = 4.2; // Calm 16.8s cinematic ambient chord progression
    const nextChordIdx = Math.floor(this.scoreTime / barDuration) % ZIMMER_CHORDS.length;
    if (nextChordIdx !== this.chordIndex) {
      this.chordIndex = nextChordIdx;
      const c = ZIMMER_CHORDS[this.chordIndex];
      this.padOscBass.frequency.setTargetAtTime(c.bass, now, 0.70);
      this.padOscFifth.frequency.setTargetAtTime(c.fifth, now, 0.70);
      this.padOscMid.frequency.setTargetAtTime(c.mid, now, 0.70);
      this.padOscTop.frequency.setTargetAtTime(c.top, now, 0.70);
    }

    const isPaused = appState === 'paused';
    const isGarage = appState === 'garage';
    const targetPadVol = isPaused ? 0.11 : isGarage ? 0.15 : 0.165;
    const targetCutoff = isPaused ? 225 : isGarage ? 275 : 295;
    this.padFilter.frequency.setTargetAtTime(targetCutoff, now, 0.45);
    this.scoreGain.gain.setTargetAtTime(targetPadVol, now, 0.45);

    // Gentle contemplative felt-piano notes floating into concert-hall reverb (~1 note every 0.88s)
    const noteGap = isPaused ? 1.15 : 0.88;
    this.pianoAccum += safeDt;
    if (this.pianoAccum >= noteGap) {
      this.pianoAccum -= noteGap;
      const c = ZIMMER_CHORDS[this.chordIndex];
      const step = this.pianoStep % c.piano.length;
      this.pianoStep++;
      // Leave soft musical breathing room on beat 6 occasionally so it feels human & hypnotic
      if (step !== 6 || this.chordIndex % 2 === 0) {
        const freq = c.piano[step];
        const vel = (step === 0 ? 1.0 : step === 4 ? 0.85 : 0.68) * (isPaused ? 0.045 : 0.072);
        this._triggerRelaxedPianoNote(now, freq, vel);
      }
    }
  }

  _triggerRelaxedPianoNote(now, freq, vol) {
    // Soft felt-piano synthesis: warm sine fundamental + whisper-quiet octave harmonic into hall reverb!
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0, now);

    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.0006, now);
    g1.gain.linearRampToValueAtTime(vol, now + 0.032);
    g1.gain.exponentialRampToValueAtTime(0.0006, now + 1.55);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.0004, now);
    g2.gain.linearRampToValueAtTime(vol * 0.16, now + 0.020);
    g2.gain.exponentialRampToValueAtTime(0.0004, now + 0.65);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(this.dryBus);
    g1.connect(this.reverbSend);
    g2.connect(this.reverbSend);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.60);
    osc2.stop(now + 0.70);
  }

  /**
   * Hans Zimmer pre-start tension: rising deep cello pedal + warm harmonic suspense
   */
  updateCountdownGrid(litLights) {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    this.countdownActive = true;
    const now = this.ctx.currentTime;
    const c = ZIMMER_CHORDS[0];
    this.padOscBass.frequency.setTargetAtTime(c.bass, now, 0.25);
    this.padOscFifth.frequency.setTargetAtTime(c.fifth, now, 0.25);
    this.padOscMid.frequency.setTargetAtTime(c.mid, now, 0.25);
    this.padOscTop.frequency.setTargetAtTime(c.top, now, 0.25);
    this.padFilter.frequency.setTargetAtTime(220 + litLights * 68, now, 0.18);
    this.scoreGain.gain.setTargetAtTime(0.16 + litLights * 0.025, now, 0.16);
    this.motionGain.gain.setTargetAtTime(0.035 + litLights * 0.006, now, 0.14);
    this.motionSubOsc.frequency.setTargetAtTime(52 + litLights * 3.5, now, 0.12);
    this.motionBodyOsc.frequency.setTargetAtTime(104 + litLights * 7.0, now, 0.12);
    this.crowdGain.gain.setTargetAtTime(0.03 + litLights * 0.008, now, 0.18);
  }

  /**
   * Smoothly computes target tire-squeal intensity from chassis lean (bodyRoll), slip & drift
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

    const speedGate = smoothstep(10, 24, absSpeed);
    // Cornering lean angle ("ab einer gewissen Neigung"): bodyRoll is 0..0.085
    const leanNorm = Math.min(1, Math.abs(playerCar.bodyRoll || 0) / 0.068);
    const leanTrigger = smoothstep(0.38, 0.92, leanNorm);
    const slipTrigger = smoothstep(0.18, 0.85, playerCar.slipAmount || 0);
    const driftTrigger = smoothstep(0.10, 0.88, playerCar.driftIntensity || 0);
    const hardBrakeTrigger =
      (playerCar.brakeInput || 0) > 0.72 && absSpeed > 24 && (playerCar.tireHealth || 100) < 40
        ? 0.45
        : 0;

    // Combine gracefully: leaning cleanly into fast corners produces singing rubber, drifting deepens it
    const combinedLoad = Math.min(
      1,
      Math.max(leanTrigger * 0.88, slipTrigger, driftTrigger * 0.96, hardBrakeTrigger)
    );
    const wornFactor = (playerCar.tireHealth || 100) < 25 ? 1.18 : 1.0;

    // Smooth dry -> wet crossfade (no harsh dry squealing on drenched asphalt!)
    const dryFactor = 1 - smoothstep(0.25, 0.85, wetness);
    const wetFactor = smoothstep(0.20, 0.85, wetness);

    const squeal = Math.min(1, combinedLoad * speedGate * wornFactor * dryFactor);
    const scrub = Math.min(1, Math.max(driftTrigger * 0.95, slipTrigger * 0.75) * speedGate * dryFactor);
    const spray = Math.min(1, (0.25 + combinedLoad * 0.75) * speedGate * wetFactor);
    const pitchNorm = Math.min(1, 0.35 * (absSpeed / 58) + 0.45 * combinedLoad + 0.20 * leanNorm);

    return { squeal, scrub, spray, pitchNorm };
  }

  updateContinuous(playerCar, allCars = [], weather = null) {
    if (!this.unlocked || !this.ctx || !this.enabled || !this.racingActive || !playerCar) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const dt = Math.min(0.05, Math.max(0.004, now - (this.lastUpdateTime || now - 0.016)));
    this.lastUpdateTime = now;

    const absSpeed = Math.abs(playerCar.speed || 0);
    const speedFrac = Math.min(1.22, absSpeed / 58);
    this.smoothSpeedFrac += (speedFrac - this.smoothSpeedFrac) * Math.min(1, dt * 6);

    const throttle = playerCar.throttleInput || 0;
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

    // 1. HANS ZIMMER ADAPTIVE ORCHESTRAL SCORE (Dm -> Bb -> F -> C)
    this.scoreTime += dt;
    const barDuration = 3.2; // 12.8s full cinematic phrase
    const nextChordIdx = Math.floor(this.scoreTime / barDuration) % ZIMMER_CHORDS.length;
    if (nextChordIdx !== this.chordIndex) {
      this.chordIndex = nextChordIdx;
      const c = ZIMMER_CHORDS[this.chordIndex];
      this.padOscBass.frequency.setTargetAtTime(c.bass, now, 0.45);
      this.padOscFifth.frequency.setTargetAtTime(c.fifth, now, 0.45);
      this.padOscMid.frequency.setTargetAtTime(c.mid, now, 0.45);
      this.padOscTop.frequency.setTargetAtTime(c.top, now, 0.45);
    }

    const energy = isPitting || isTowed ? 0.20 : Math.min(1, 0.28 + this.smoothSpeedFrac * 0.62 + (boostActive ? 0.28 : 0));
    const padCutoff = 230 + energy * 340 + (boostActive ? 190 : 0) - wetness * 50;
    this.padFilter.frequency.setTargetAtTime(padCutoff, now, 0.20);
    this.scoreGain.gain.setTargetAtTime(0.18 + energy * 0.14, now, 0.22);

    // Soft felt-piano melody also floats gently underneath calm racing & pit stops!
    this.pianoAccum += dt;
    if (this.pianoAccum >= 0.96) {
      this.pianoAccum -= 0.96;
      const c = ZIMMER_CHORDS[this.chordIndex];
      const pNote = c.piano[this.pianoStep % c.piano.length];
      this.pianoStep++;
      this._triggerRelaxedPianoNote(now, pNote, isPitting || isTowed ? 0.062 : 0.036);
    }

    // Driving 16th-note Zimmer ostinato pulse + deep Taiko heartbeat (124 BPM -> 0.121s/step)
    const stepDur = 0.121;
    this.ostinatoAccum += dt;
    if (this.ostinatoAccum >= stepDur) {
      this.ostinatoAccum -= stepDur;
      const step = this.ostinatoStep % 16;
      this.ostinatoStep++;

      if (!isPitting && !isTowed && this.smoothSpeedFrac > 0.18) {
        const c = ZIMMER_CHORDS[this.chordIndex];
        const noteHz = c.arp[step % c.arp.length];
        const accent = step % 4 === 0 ? 1.0 : step % 2 === 0 ? 0.68 : 0.48;
        const pulseVol = smoothstep(0.18, 0.72, this.smoothSpeedFrac) * accent * (boostActive ? 1.25 : 1.0);
        if (pulseVol > 0.02) {
          this._triggerZimmerOstinatoNote(now, noteHz, pulseVol * 0.085, boostActive);
        }

        // Deep orchestral Taiko / Sub-Tom pulse on cinematic beats (0, 6, 8, 12)
        if ((step === 0 || step === 8 || (step === 6 && energy > 0.62)) && this.smoothSpeedFrac > 0.34) {
          const hitStrength = (step === 0 ? 1.0 : 0.68) * smoothstep(0.32, 0.85, this.smoothSpeedFrac);
          this._triggerCinematicTaiko(now, c.bass, hitStrength * 0.15);
        }
      }
    }

    // 2. VELVET SUB-KINETIC CAR MOTION (Calm, deep, zero irritating buzz!)
    const gearThresholds = [0, 0.16, 0.34, 0.52, 0.70, 0.86, 1.30];
    let gear = 1;
    for (let g = 1; g <= 6; g++) {
      if (speedFrac >= gearThresholds[g - 1]) gear = g;
    }
    this.currentGear = gear;
    const gMin = gearThresholds[gear - 1];
    const gMax = gearThresholds[gear];
    const gProg = Math.max(0, Math.min(1, (speedFrac - gMin) / Math.max(0.10, gMax - gMin)));

    const baseSubHz = isTowed ? 46 : isPitting ? 54 : 50 + gear * 5.2 + gProg * 19 + (boostActive ? 8 : 0);
    this.motionSubOsc.frequency.setTargetAtTime(baseSubHz, now, 0.07);
    this.motionBodyOsc.frequency.setTargetAtTime(baseSubHz * 2.0, now, 0.07);
    this.motionFilter.frequency.setTargetAtTime(160 + this.smoothSpeedFrac * 170 + throttle * 65, now, 0.09);
    const motionVol = isPitting ? 0.04 : isTowed ? 0.045 : 0.055 + this.smoothSpeedFrac * 0.055 + throttle * 0.025;
    this.motionGain.gain.setTargetAtTime(motionVol, now, 0.09);

    // 3. VELVET AERO WIND & PASSING RIVAL WHOOSH
    const hasSlip = playerCar.inSlipstream || playerCar.slipstreamBoostTimer > 0;
    const airVol =
      isPitting || isTowed
        ? 0
        : Math.max(0, (this.smoothSpeedFrac - 0.25) * 0.11) + (hasSlip ? 0.09 : 0) + (boostActive ? 0.08 : 0);
    this.airGain.gain.setTargetAtTime(airVol, now, 0.12);
    this.airFilter.frequency.setTargetAtTime(
      340 + this.smoothSpeedFrac * 520 + (hasSlip ? 260 : 0) + (boostActive ? 280 : 0),
      now,
      0.12
    );
    this._updatePassingRivalWhoosh(playerCar, allCars, now);

    // 4. SILKY PROGRESSIVE TIRE SQUEAL ("Schönes Auto-Quietschen" with buttery fade-in & fade-out!)
    const tire = this.computeTireSquealIntensity(playerCar, wetness);

    // Asymmetric smooth envelope: velvet fade-in (~0.18s) & ultra-smooth fade-out (~0.36s)!
    const sqRate = tire.squeal > this.smoothSquealEnv ? 5.8 : 2.9;
    this.smoothSquealEnv += (tire.squeal - this.smoothSquealEnv) * Math.min(1, dt * sqRate);

    const scRate = tire.scrub > this.smoothScrubEnv ? 5.2 : 3.1;
    this.smoothScrubEnv += (tire.scrub - this.smoothScrubEnv) * Math.min(1, dt * scRate);

    const spRate = tire.spray > this.smoothSprayEnv ? 4.5 : 2.8;
    this.smoothSprayEnv += (tire.spray - this.smoothSprayEnv) * Math.min(1, dt * spRate);

    // Musical singing rubber pitch glides smoothly with cornering load & speed (740..1040 Hz)
    const sqFreqA = 740 + tire.pitchNorm * 290;
    const sqFreqB = sqFreqA * 1.496; // Warm musical fifth harmonic!
    this.squealOscA.frequency.setTargetAtTime(sqFreqA, now, 0.09);
    this.squealOscB.frequency.setTargetAtTime(sqFreqB, now, 0.09);
    this.squealFilter.frequency.setTargetAtTime(sqFreqA * 1.08, now, 0.09);
    this.squealLfo.frequency.setTargetAtTime(5.4 + tire.pitchNorm * 3.2, now, 0.12);

    // Gentle non-linear gain curve so threshold entry is whisper-soft and full drift sings cleanly!
    const squealVol = Math.pow(Math.max(0, this.smoothSquealEnv), 1.35) * 0.145;
    const scrubVol = Math.pow(Math.max(0, this.smoothScrubEnv), 1.25) * 0.105;
    const sprayVol = this.smoothSprayEnv * 0.095;

    this.squealGain.gain.setTargetAtTime(squealVol, now, 0.07);
    this.scrubGain.gain.setTargetAtTime(scrubVol, now, 0.08);
    this.scrubFilter.frequency.setTargetAtTime(410 + tire.pitchNorm * 240, now, 0.09);
    this.wetSprayGain.gain.setTargetAtTime(sprayVol, now, 0.10);
    this.wetSprayFilter.frequency.setTargetAtTime(1250 + this.smoothSpeedFrac * 650, now, 0.10);

    // 5. SOFT TACTILE KERB, OFFROAD, CROWD & RAIN
    const onKerb = playerCar.surface === 'curb' && absSpeed > 8;
    const onOffroad = playerCar.surface === 'grass' || playerCar.surface === 'gravel' || playerCar.surface === 'sand';
    this.kerbOsc.frequency.setTargetAtTime(32 + speedFrac * 26, now, 0.05);
    this.kerbGain.gain.setTargetAtTime(onKerb ? Math.min(0.11, 0.045 + speedFrac * 0.065) : 0, now, 0.05);
    this.offroadGain.gain.setTargetAtTime(onOffroad ? Math.min(0.18, speedFrac * 0.20) : 0, now, 0.09);

    this.crowdCheerLevel = Math.max(0, this.crowdCheerLevel - dt * 0.30);
    this.crowdGain.gain.setTargetAtTime(0.012 + this.crowdCheerLevel * 0.12, now, 0.18);
    this.crowdFilter.frequency.setTargetAtTime(600 + this.crowdCheerLevel * 380, now, 0.18);

    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(wetness * 0.085, now, 0.22);
    }

    // Subtle deep cinematic backfire thump once per heavy braking zone (never spammed!)
    if ((playerCar.backfireTimer || 0) > 0.16) {
      if (this.backfireArmed) {
        this.backfireArmed = false;
        this._playSoftSubPop(0.55);
      }
    } else {
      this.backfireArmed = true;
    }
  }

  _triggerZimmerOstinatoNote(now, freq, vol, bright = false) {
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(bright ? 1450 : 920, now);
    flt.frequency.exponentialRampToValueAtTime(340, now + 0.14);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0008, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.17);

    osc.connect(flt);
    flt.connect(g);
    g.connect(this.dryBus);
    g.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  _triggerCinematicTaiko(now, rootHz, vol) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.max(72, rootHz * 1.35), now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.18);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.010);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);

    osc.connect(g);
    g.connect(this.dryBus);
    g.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 0.26);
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
    const vol = prox * prox * (0.04 + relSpd * 0.10);

    this.rivalAirFilter.frequency.setTargetAtTime(480 * doppler, now, 0.06);
    this.rivalAirGain.gain.setTargetAtTime(vol, now, 0.08);
  }

  _playSoftSubPop(intensity = 0.5) {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(105, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.06 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
    osc.connect(g);
    g.connect(this.dryBus);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  /**
   * Warm Cinematic Team-Radio Chime (D5 -> A5 in hall reverb, never shrill)
   */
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
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
      osc.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbSend);
      osc.start(t0);
      osc.stop(t0 + 0.12);
    });
  }

  triggerCrowdCheer(strength = 0.85) {
    this.crowdCheerLevel = Math.max(this.crowdCheerLevel, Math.min(1.1, strength));
  }

  /**
   * Hans Zimmer 5-Light Start Sequence: deep sub-pulse on each red light, glorious D-minor brass bloom on GO!
   */
  playStartBeep(isGo = false) {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;

    if (!isGo) {
      // Deep Zimmer suspense pulse + crisp glass harmonic ping
      this._triggerCinematicTaiko(now, 73.42, 0.24);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.16, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbSend);
      osc.start(now);
      osc.stop(now + 0.24);
      return;
    }

    // LIGHTS OUT: Iconic Hans Zimmer D-minor orchestral brass/string bloom!
    this._triggerCinematicTaiko(now, 73.42, 0.34);
    const chordFreqs = [73.42, 146.83, 220.0, 293.66, 349.23, 587.33];
    chordFreqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = idx < 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);

      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(260, now);
      flt.frequency.exponentialRampToValueAtTime(1400, now + 0.18);
      flt.frequency.exponentialRampToValueAtTime(420, now + 0.95);

      const g = this.ctx.createGain();
      const peak = idx < 2 ? 0.14 : 0.085;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.045);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 1.05);

      osc.connect(flt);
      flt.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbSend);
      osc.start(now);
      osc.stop(now + 1.10);
    });
    this.triggerCrowdCheer(0.95);
  }

  playImpact(strength = 0.5) {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0.15, Math.min(1, strength));

    // Deep cinematic impact thump
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(98, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.18);
    og.gain.setValueAtTime(0.28 * s, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    osc.connect(og);
    og.connect(this.dryBus);
    og.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 0.22);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 380;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.14 * s, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      src.connect(flt);
      flt.connect(ng);
      ng.connect(this.dryBus);
      src.start(now);
      src.stop(now + 0.15);
    }
  }

  /**
   * Refined F1 Pit-Crew Wheel-Gun Symphony + deep hydraulic jack drop
   */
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
      osc.frequency.exponentialRampToValueAtTime(980, t0 + burstLen * 0.35);
      osc.frequency.exponentialRampToValueAtTime(440, t0 + burstLen);

      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 960;
      flt.Q.value = 1.8;

      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.20, t0 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + burstLen);

      osc.connect(flt);
      flt.connect(g);
      g.connect(this.dryBus);
      osc.start(t0);
      osc.stop(t0 + burstLen + 0.02);
    }

    const tDrop = now + dur * 0.83;
    this._triggerCinematicTaiko(tDrop, 88, 0.28);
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
      g.gain.linearRampToValueAtTime(0.16, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
      osc.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbSend);
      osc.start(t0);
      osc.stop(t0 + 0.26);
    });
  }

  /**
   * Hans Zimmer Golden Orchestral Swell + Velvet Aero Whoosh (DRS / Launch / Drift / Slingshot)
   */
  playBoost(kind = 'drift_mini') {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const isUltra = kind === 'drift_ultra';
    const isSuper = isUltra || kind === 'drift_super' || kind === 'drs';
    const isLaunch = kind === 'launch';
    const c = ZIMMER_CHORDS[this.chordIndex] || ZIMMER_CHORDS[0];

    // Warm harmonic riser chord (root fifth + soaring octave; Ultra adds glorious high 5th!)
    const freqs = isUltra
      ? [c.mid, c.mid * 1.5, c.mid * 2.0, c.mid * 3.0]
      : isSuper || isLaunch
      ? [c.mid, c.mid * 1.5, c.mid * 2.0]
      : [c.mid, c.mid * 1.5];
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * 0.96, now);
      osc.frequency.exponentialRampToValueAtTime(f * (isSuper ? 1.18 : 1.06), now + 0.42);

      const g = this.ctx.createGain();
      const peak = (isSuper || isLaunch ? 0.11 : 0.075) / (idx + 1);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.09);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.62);

      osc.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbSend);
      osc.start(now);
      osc.stop(now + 0.66);
    });

    // Velvet airflow whoosh
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(360, now);
      flt.frequency.exponentialRampToValueAtTime(isSuper ? 1280 : 920, now + 0.34);
      flt.Q.value = 1.0;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(isSuper ? 0.12 : 0.08, now + 0.08);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      src.connect(flt);
      flt.connect(ng);
      ng.connect(this.dryBus);
      ng.connect(this.reverbSend);
      src.start(now);
      src.stop(now + 0.50);
    }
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
      g.gain.linearRampToValueAtTime(0.12, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      osc.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbSend);
      osc.start(t0);
      osc.stop(t0 + 0.20);
    });
  }

  playUpgradeBuy() {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    // Warm D-major harmonic triad bloom
    [293.66, 440.0, 587.33, 739.99].forEach((freq, idx) => {
      const t0 = now + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);
      osc.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbSend);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }

  /**
   * Soaring Hans Zimmer Lap / Checkered-Flag Harmonic Chord
   */
  playLapChime(isFinal = false) {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    if (isFinal) this.triggerCrowdCheer(1.0);
    const notes = isFinal
      ? [146.83, 293.66, 440.0, 587.33, 739.99] // Triumphant D-major cinematic finale!
      : [293.66, 440.0, 587.33];                // Clean D-minor/fifth lap shimmer
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.07;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 0 && isFinal ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(isFinal ? 0.13 : 0.10, t0 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + (isFinal ? 0.95 : 0.42));
      osc.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbSend);
      osc.start(t0);
      osc.stop(t0 + (isFinal ? 1.0 : 0.45));
    });
  }
}
