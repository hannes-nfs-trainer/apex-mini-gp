// Authentic Formula 1 Procedural Soundscape (Web Audio API, zero external files, iOS Safari safe)
// Features:
// - Warm 8-speed F1 Power Unit + subtle MGU-K/turbo whine + seamless upshift cuts & downshift blips
// - Real Doppler-shifted nearby rival F1 cars flying past!
// - Iconic FIA 5-light start sequence + grid engine swell
// - F1 Team Radio chirp ("bee-boop!") on strategic alerts & pit calls
// - Authentic Pit Limiter stutter + speed-synced F1 pneumatic wheel-gun symphony
// - Tactile Kerb rumble ("brrrt") + soft tire slide + ERS/DRS Boost whoosh + Grandstand Crowd Cheer!

function makeSoftClipCurve(drive = 1.5) {
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * drive);
  }
  return curve;
}

export class SoundEngine {
  constructor(initialEnabled = true) {
    this.enabled = initialEnabled;
    this.ctx = null;
    this.masterGain = null;

    // Player F1 Power Unit layers
    this.engineGain = null;
    this.subOsc = null;
    this.coreOsc = null;
    this.harmOsc = null;
    this.mguOsc = null;
    this.mguGain = null;
    this.exhaustFilter = null;

    // Doppler rival F1 car layer
    this.rivalGain = null;
    this.rivalOsc1 = null;
    this.rivalOsc2 = null;
    this.rivalFilter = null;

    // Aero wind, soft tire slide, kerb rumble & crowd ambience
    this.airGain = null;
    this.airFilter = null;
    this.skidGain = null;
    this.skidFilter = null;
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

    // Dynamic 8-gear F1 gearbox state
    this.currentGear = 1;
    this.shiftCutTimer = 0;
    this.blipTimer = 0;
    this.smoothRpm = 0;
    this.prevThrottle = 0;
    this.wastegateCooldown = 0;
    this.lastUpdateTime = 0;
    this.crowdCheerLevel = 0;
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

      // Gentle master compressor keeps mix clear, rich & distortion-free on MacBook & iPhone speakers
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 16;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.008;
      comp.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? 0.62 : 0;
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);

      // Silent 1-sample buffer kick ensures Safari / WebKit hardware audio wakes immediately
      const kick = this.ctx.createBufferSource();
      kick.buffer = this.ctx.createBuffer(1, 1, 22050);
      kick.connect(this.ctx.destination);
      kick.start(0);

      // Warm pink noise buffer (2 seconds seamless loop)
      const sr = this.ctx.sampleRate;
      const len = sr * 2.0;
      this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.10) * 1.9));
      }

      this._setupPlayerF1Unit();
      this._setupDopplerRivalLayer();
      this._setupTrackAndCrowdLayers();

      if (this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
      this.unlocked = true;
    } catch (err) {
      console.warn('[APEX Audio] Web Audio init failed:', err);
    }
  }

  resumeIfNeeded() {
    if (this.ctx && this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
    }
  }

  _setupPlayerF1Unit() {
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = makeSoftClipCurve(1.4);
    shaper.oversample = '2x';

    // Warm F1 exhaust body filter (clear on MacBook & iPhone speakers without harsh buzz)
    this.exhaustFilter = this.ctx.createBiquadFilter();
    this.exhaustFilter.type = 'lowpass';
    this.exhaustFilter.frequency.value = 520;
    this.exhaustFilter.Q.value = 1.8;

    // Gentle high-shelf taming keeps the F1 sound refined yet clearly present
    const silkShelf = this.ctx.createBiquadFilter();
    silkShelf.type = 'highshelf';
    silkShelf.frequency.value = 2100;
    silkShelf.gain.value = -4.2;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    // 1) Low crankshaft rumble
    this.subOsc = this.ctx.createOscillator();
    this.subOsc.type = 'sine';
    this.subOsc.frequency.value = 65;
    const subG = this.ctx.createGain();
    subG.gain.value = 0.34;

    // 2) F1 V6/V10 main firing order tone
    this.coreOsc = this.ctx.createOscillator();
    this.coreOsc.type = 'triangle';
    this.coreOsc.frequency.value = 130;
    const coreG = this.ctx.createGain();
    coreG.gain.value = 0.42;

    // 3) Characteristic F1 harmonic exhaust song
    this.harmOsc = this.ctx.createOscillator();
    this.harmOsc.type = 'sawtooth';
    this.harmOsc.frequency.value = 260;
    const harmG = this.ctx.createGain();
    harmG.gain.value = 0.24;

    this.subOsc.connect(subG);
    this.coreOsc.connect(coreG);
    this.harmOsc.connect(harmG);
    subG.connect(shaper);
    coreG.connect(shaper);
    harmG.connect(shaper);

    shaper.connect(this.exhaustFilter);
    this.exhaustFilter.connect(silkShelf);
    silkShelf.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    // 4) Subtle modern F1 MGU-K / Hybrid Turbo whine (very soft, silky!)
    this.mguOsc = this.ctx.createOscillator();
    this.mguOsc.type = 'sine';
    this.mguOsc.frequency.value = 520;
    this.mguGain = this.ctx.createGain();
    this.mguGain.gain.value = 0;
    this.mguOsc.connect(this.mguGain);
    this.mguGain.connect(this.masterGain);

    this.subOsc.start();
    this.coreOsc.start();
    this.harmOsc.start();
    this.mguOsc.start();
  }

  _setupDopplerRivalLayer() {
    // Nearby AI F1 cars flying past with real Doppler pitch shift!
    this.rivalFilter = this.ctx.createBiquadFilter();
    this.rivalFilter.type = 'bandpass';
    this.rivalFilter.frequency.value = 440;
    this.rivalFilter.Q.value = 1.6;

    this.rivalGain = this.ctx.createGain();
    this.rivalGain.gain.value = 0;

    this.rivalOsc1 = this.ctx.createOscillator();
    this.rivalOsc1.type = 'sawtooth';
    this.rivalOsc1.frequency.value = 160;

    this.rivalOsc2 = this.ctx.createOscillator();
    this.rivalOsc2.type = 'triangle';
    this.rivalOsc2.frequency.value = 240;

    const r1g = this.ctx.createGain();
    r1g.gain.value = 0.4;
    const r2g = this.ctx.createGain();
    r2g.gain.value = 0.6;

    this.rivalOsc1.connect(r1g);
    this.rivalOsc2.connect(r2g);
    r1g.connect(this.rivalFilter);
    r2g.connect(this.rivalFilter);
    this.rivalFilter.connect(this.rivalGain);
    this.rivalGain.connect(this.masterGain);

    this.rivalOsc1.start();
    this.rivalOsc2.start();
  }

  _setupTrackAndCrowdLayers() {
    // 1) Aero wind & slipstream rush
    const airSrc = this.ctx.createBufferSource();
    airSrc.buffer = this.noiseBuffer;
    airSrc.loop = true;
    this.airFilter = this.ctx.createBiquadFilter();
    this.airFilter.type = 'bandpass';
    this.airFilter.frequency.value = 520;
    this.airFilter.Q.value = 0.85;
    this.airGain = this.ctx.createGain();
    this.airGain.gain.value = 0;
    airSrc.connect(this.airFilter);
    this.airFilter.connect(this.airGain);
    this.airGain.connect(this.masterGain);
    airSrc.start();

    // 2) Warm rubber tire slide / drift scrub
    const skidSrc = this.ctx.createBufferSource();
    skidSrc.buffer = this.noiseBuffer;
    skidSrc.loop = true;
    this.skidFilter = this.ctx.createBiquadFilter();
    this.skidFilter.type = 'bandpass';
    this.skidFilter.frequency.value = 720;
    this.skidFilter.Q.value = 2.2;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    skidSrc.connect(this.skidFilter);
    this.skidFilter.connect(this.skidGain);
    this.skidGain.connect(this.masterGain);
    skidSrc.start();

    // 3) Off-road gravel/sand/grass sound
    const offSrc = this.ctx.createBufferSource();
    offSrc.buffer = this.noiseBuffer;
    offSrc.loop = true;
    const offFilter = this.ctx.createBiquadFilter();
    offFilter.type = 'lowpass';
    offFilter.frequency.value = 210;
    this.offroadGain = this.ctx.createGain();
    this.offroadGain.gain.value = 0;
    offSrc.connect(offFilter);
    offFilter.connect(this.offroadGain);
    this.offroadGain.connect(this.masterGain);
    offSrc.start();

    // 4) Authentic F1 Kerb rattle ("brrrt" serrated curb ribs!)
    this.kerbOsc = this.ctx.createOscillator();
    this.kerbOsc.type = 'square';
    this.kerbOsc.frequency.value = 38;
    const kerbFilter = this.ctx.createBiquadFilter();
    kerbFilter.type = 'lowpass';
    kerbFilter.frequency.value = 140;
    this.kerbGain = this.ctx.createGain();
    this.kerbGain.gain.value = 0;
    this.kerbOsc.connect(kerbFilter);
    kerbFilter.connect(this.kerbGain);
    this.kerbGain.connect(this.masterGain);
    this.kerbOsc.start();

    // 5) F1 Grandstand crowd ambience & celebratory roar!
    const crowdSrc = this.ctx.createBufferSource();
    crowdSrc.buffer = this.noiseBuffer;
    crowdSrc.loop = true;
    this.crowdFilter = this.ctx.createBiquadFilter();
    this.crowdFilter.type = 'bandpass';
    this.crowdFilter.frequency.value = 680;
    this.crowdFilter.Q.value = 0.7;
    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = 0;
    crowdSrc.connect(this.crowdFilter);
    this.crowdFilter.connect(this.crowdGain);
    this.crowdGain.connect(this.masterGain);
    crowdSrc.start();

    // 6) Soft dynamic rain shower ambience (gated smoothly by weather.wetness!)
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1850;
    rainFilter.Q.value = 0.65;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSrc.start();
  }

  setEnabled(enabled, withFeedback = false) {
    this.enabled = enabled;
    if (enabled) this.unlock();
    if (this.masterGain && this.ctx) {
      if (enabled && this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
      this.masterGain.gain.setTargetAtTime(enabled ? 0.62 : 0, this.ctx.currentTime, 0.04);
      if (enabled && withFeedback) {
        this.playRadioBeep();
      }
    }
  }

  setRacingActive(active) {
    this.racingActive = active;
    if (!active) {
      this.countdownActive = false;
      if (this.ctx && this.engineGain) {
        const now = this.ctx.currentTime;
        this.engineGain.gain.setTargetAtTime(0, now, 0.08);
        this.mguGain.gain.setTargetAtTime(0, now, 0.06);
        this.rivalGain.gain.setTargetAtTime(0, now, 0.08);
        this.airGain.gain.setTargetAtTime(0, now, 0.08);
        this.skidGain.gain.setTargetAtTime(0, now, 0.06);
        this.offroadGain.gain.setTargetAtTime(0, now, 0.06);
        this.kerbGain.gain.setTargetAtTime(0, now, 0.05);
        this.crowdGain.gain.setTargetAtTime(0, now, 0.12);
        if (this.rainGain) this.rainGain.gain.setTargetAtTime(0, now, 0.15);
      }
    }
  }

  /**
   * Subtle revving F1 starting grid tension during the 5-red-light countdown!
   */
  updateCountdownGrid(litLights) {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    this.countdownActive = true;
    const now = this.ctx.currentTime;
    const revHz = 95 + litLights * 14 + Math.sin(now * 16) * 4.0;
    this.subOsc.frequency.setTargetAtTime(revHz * 0.5, now, 0.05);
    this.coreOsc.frequency.setTargetAtTime(revHz, now, 0.05);
    this.harmOsc.frequency.setTargetAtTime(revHz * 1.99, now, 0.05);
    this.exhaustFilter.frequency.setTargetAtTime(460 + litLights * 95, now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.16 + litLights * 0.022, now, 0.06);
    this.crowdGain.gain.setTargetAtTime(0.055 + litLights * 0.012, now, 0.1);
  }

  updateContinuous(playerCar, allCars = [], weather = null) {
    if (!this.unlocked || !this.ctx || !this.enabled || !this.racingActive || !playerCar) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const dt = Math.min(0.05, Math.max(0.004, now - (this.lastUpdateTime || now - 0.016)));
    this.lastUpdateTime = now;

    const absSpeed = Math.abs(playerCar.speed);
    const speedFrac = Math.min(1.22, absSpeed / 58);
    const throttle = playerCar.throttleInput || 0;

    // 8-Speed Formula 1 Seamless Gearbox!
    const gearThresholds = [0, 0.13, 0.27, 0.41, 0.55, 0.69, 0.83, 0.96, 1.30];
    let gear = 1;
    for (let g = 1; g <= 8; g++) {
      if (speedFrac >= gearThresholds[g - 1]) gear = g;
    }

    const isTowed = playerCar.towState && playerCar.towState !== 'none';
    const isPitting = playerCar.pitState !== 'none';

    if (!isPitting && !isTowed && gear !== this.currentGear && absSpeed > 9) {
      if (gear > this.currentGear) {
        // Ultra-fast F1 seamless upshift cut + subtle exhaust crack
        this.shiftCutTimer = 0.048;
        this._playExhaustPop(0.32);
      } else {
        // Iconic F1 crisp downshift rev-match blip!
        this.blipTimer = 0.085;
        this._playExhaustPop(0.46);
      }
      this.currentGear = gear;
    }

    // Subtle turbo wastegate flutter when lifting sharply off high-speed throttle
    this.wastegateCooldown = Math.max(0, this.wastegateCooldown - dt);
    if (!isPitting && !isTowed && this.prevThrottle > 0.7 && throttle < 0.1 && speedFrac > 0.55 && this.wastegateCooldown <= 0) {
      this._playWastegateLift();
      this.wastegateCooldown = 1.2;
    }
    this.prevThrottle = throttle;

    if (this.shiftCutTimer > 0) this.shiftCutTimer = Math.max(0, this.shiftCutTimer - dt);
    if (this.blipTimer > 0) this.blipTimer = Math.max(0, this.blipTimer - dt);

    const gMin = gearThresholds[gear - 1];
    const gMax = gearThresholds[gear];
    let gearProg = Math.max(0, Math.min(1, (speedFrac - gMin) / Math.max(0.08, gMax - gMin)));
    if (this.blipTimer > 0) gearProg = Math.min(1.12, gearProg + 0.28);

    this.smoothRpm += (gearProg - this.smoothRpm) * Math.min(1, dt * 16);

    // Musical Formula 1 pitch band (clearly audible on laptop & iPhone speakers, warm & refined!)
    let coreHz = 104 + gear * 15 + this.smoothRpm * 98 + Math.sin(now * 34) * 1.2;
    let pitStutterMul = 1.0;

    if (isTowed) {
      coreHz = playerCar.towState === 'stopping' ? 56 : 68 + speedFrac * 22;
    } else if (playerCar.pitState === 'entering' || playerCar.pitState === 'exiting') {
      // Iconic F1 Pit Speed-Limiter rhythmic ignition-cut flutter ("brrr-t-t-t-t")!
      coreHz = 148;
      pitStutterMul = Math.sin(now * 86) > 0 ? 1.0 : 0.38;
    } else if (playerCar.pitState === 'servicing') {
      coreHz = 88;
    }

    const boostActive =
      playerCar.driftBoostTimer > 0 ||
      playerCar.slipstreamBoostTimer > 0 ||
      (playerCar.drsActiveTimer || 0) > 0 ||
      (playerCar.launchBoostTimer || 0) > 0;
    if (boostActive && !isPitting && !isTowed) {
      coreHz *= 1.09;
    }

    this.subOsc.frequency.setTargetAtTime(coreHz * 0.5, now, 0.03);
    this.coreOsc.frequency.setTargetAtTime(coreHz, now, 0.03);
    // F1 musical octave-plus-fifth character
    this.harmOsc.frequency.setTargetAtTime(coreHz * 1.995, now, 0.03);

    const loadFactor = isPitting || isTowed ? 0.34 : 0.42 + throttle * 0.58;
    const cutMul = (this.shiftCutTimer > 0 ? 0.28 : 1.0) * pitStutterMul;
    const cutoff = 480 + (speedFrac * 860 + this.smoothRpm * 620) * loadFactor + (boostActive ? 320 : 0);
    this.exhaustFilter.frequency.setTargetAtTime(cutoff, now, 0.04);

    const engineVol =
      (playerCar.pitState === 'servicing'
        ? 0.08
        : isTowed
        ? 0.11
        : 0.15 + speedFrac * 0.11 + throttle * 0.085) * cutMul;
    this.engineGain.gain.setTargetAtTime(engineVol, now, 0.04);

    // Silky MGU-K / ERS hybrid turbo whine (rises smoothly under full power & ERS/Drift/Slipstream boost!)
    const mguFreq = 520 + speedFrac * 480 + (boostActive ? 240 : 0);
    const mguVol =
      isPitting || isTowed ? 0 : Math.max(0, (speedFrac - 0.22) * 0.036 * throttle) + (boostActive ? 0.048 : 0);
    this.mguOsc.frequency.setTargetAtTime(mguFreq, now, 0.05);
    this.mguGain.gain.setTargetAtTime(mguVol, now, 0.06);

    // Real Doppler-shifted nearby rival F1 cars!
    this._updateDopplerRival(playerCar, allCars, now);

    // High-speed aero wind & slipstream rush
    const hasSlip = playerCar.inSlipstream || playerCar.slipstreamBoostTimer > 0;
    const airVol =
      isPitting || isTowed
        ? 0
        : Math.max(0, (speedFrac - 0.28) * 0.14) + (hasSlip ? 0.13 : 0) + (playerCar.driftBoostTimer > 0 ? 0.11 : 0);
    this.airGain.gain.setTargetAtTime(airVol, now, 0.07);
    this.airFilter.frequency.setTargetAtTime(
      420 + speedFrac * 620 + (hasSlip ? 320 : 0) + (playerCar.driftBoostTimer > 0 ? 360 : 0),
      now,
      0.07
    );

    // Soft tire slide / drift scrub
    const wornBoost = playerCar.tireHealth < 25 ? 1.35 : 1.0;
    const driftVol =
      playerCar.skidding && absSpeed > 9
        ? Math.min(0.28, (0.07 + playerCar.slipAmount * 0.18 + playerCar.driftIntensity * 0.08) * wornBoost)
        : 0;
    this.skidGain.gain.setTargetAtTime(driftVol, now, 0.05);
    this.skidFilter.frequency.setTargetAtTime(640 + playerCar.slipAmount * 280, now, 0.06);

    // Tactile F1 Kerb rattle ("brrrt") vs Offroad gravel/sand rumble
    const onKerb = playerCar.surface === 'curb' && absSpeed > 8;
    const onOffroad = playerCar.surface === 'grass' || playerCar.surface === 'gravel' || playerCar.surface === 'sand';
    this.kerbOsc.frequency.setTargetAtTime(28 + speedFrac * 38, now, 0.04);
    this.kerbGain.gain.setTargetAtTime(onKerb ? Math.min(0.22, 0.09 + speedFrac * 0.13) : 0, now, 0.03);
    this.offroadGain.gain.setTargetAtTime(onOffroad ? Math.min(0.32, speedFrac * 0.34) : 0, now, 0.05);

    // Background F1 Grandstand ambience + decaying celebration roar + dynamic rain patter!
    this.crowdCheerLevel = Math.max(0, this.crowdCheerLevel - dt * 0.32);
    const nearGrandstand = Math.abs(playerCar.z - 104) < 35 && Math.abs(playerCar.x) < 120;
    const baseAmbience = nearGrandstand ? 0.045 : 0.016;
    this.crowdGain.gain.setTargetAtTime(baseAmbience + this.crowdCheerLevel * 0.18, now, 0.14);
    this.crowdFilter.frequency.setTargetAtTime(640 + this.crowdCheerLevel * 440, now, 0.15);

    if (this.rainGain) {
      const w = weather && (weather.state === 'rain' || weather.state === 'drying') ? Math.max(0, Math.min(1, weather.wetness || 0)) : 0;
      this.rainGain.gain.setTargetAtTime(w * 0.095, now, 0.18);
    }
    if ((playerCar.backfireTimer || 0) > 0.18) {
      this._playExhaustPop(0.7);
    }
  }

  _updateDopplerRival(playerCar, allCars, now) {
    if (!allCars || allCars.length <= 1) {
      this.rivalGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    let closest = null;
    let closestDist = 42;
    for (let i = 0; i < allCars.length; i++) {
      const other = allCars[i];
      if (other === playerCar || other.pitState === 'servicing' || other.towState !== 'none') continue;
      const d = Math.hypot(other.x - playerCar.x, other.z - playerCar.z);
      if (d < closestDist) {
        closestDist = d;
        closest = other;
      }
    }

    if (!closest || Math.abs(closest.speed) < 6) {
      this.rivalGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    // True radial velocity for Doppler pitch shift (higher approaching, dropping sharply passing!)
    const dx = closest.x - playerCar.x;
    const dz = closest.z - playerCar.z;
    const invD = 1 / Math.max(1.5, closestDist);
    const rvx = closest.vx - playerCar.vx;
    const rvz = closest.vz - playerCar.vz;
    const closingSpeed = -(rvx * dx + rvz * dz) * invD; // positive = approaching
    const doppler = Math.max(0.76, Math.min(1.28, 1 + closingSpeed / 150));

    const rivalSpeedFrac = Math.min(1.15, Math.abs(closest.speed) / 58);
    const baseHz = (135 + rivalSpeedFrac * 115) * doppler;

    // Proximity attenuation (clearly audible passing Doppler F1 scream!)
    const prox = Math.max(0, 1 - closestDist / 42);
    const vol = prox * prox * 0.16;

    this.rivalOsc1.frequency.setTargetAtTime(baseHz, now, 0.04);
    this.rivalOsc2.frequency.setTargetAtTime(baseHz * 1.498, now, 0.04);
    this.rivalFilter.frequency.setTargetAtTime(320 + baseHz * 2.1, now, 0.05);
    this.rivalGain.gain.setTargetAtTime(vol, now, 0.06);
  }

  _playExhaustPop(intensity = 0.4) {
    if (!this.unlocked || !this.ctx || !this.enabled || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = 340;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.085 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.08);
  }

  _playWastegateLift() {
    if (!this.unlocked || !this.ctx || !this.enabled || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(1600, now);
    flt.frequency.exponentialRampToValueAtTime(900, now + 0.16);
    flt.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.18);
  }

  /**
   * Iconic Formula 1 Broadcast Team-Radio Chirp ("bee-boop!")
   */
  playRadioBeep() {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const notes = [1180, 1480];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.07;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.22, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.055);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.065);
    });
  }

  /**
   * Grandstand Crowd Roar (race start, fastest lap, final lap, finish podium!)
   */
  triggerCrowdCheer(strength = 0.85) {
    this.crowdCheerLevel = Math.max(this.crowdCheerLevel, Math.min(1.2, strength));
  }

  /**
   * Authentic FIA Formula 1 5-Light Start Gantry Beeps!
   */
  playStartBeep(isGo = false) {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(isGo ? 0.36 : 0.28, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.42 : 0.14));
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.45 : 0.16));
    if (isGo) this.triggerCrowdCheer(0.95);
  }

  playImpact(strength = 0.5) {
    if (!this.unlocked || !this.ctx || !this.enabled || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0.15, Math.min(1, strength));

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(122, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.14);
    og.gain.setValueAtTime(0.28 * s, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 480;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.18 * s, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(flt);
    flt.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.13);
  }

  /**
   * Speed-synced Formula 1 Pit-Crew Wheel-Gun Symphony (scales with upgraded Pit Crew duration!)
   */
  playPitService(duration = 2.35) {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const dur = Math.max(1.0, duration);

    // 4 rapid F1 pneumatic wheel-gun bursts synced to Unbolt (0.16/0.24) & Bolt-On (0.64/0.72)!
    const fracs = [0.16, 0.24, 0.64, 0.72];
    for (const f of fracs) {
      const t0 = now + dur * f;
      const burstLen = Math.min(0.20, dur * 0.11);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(640, t0);
      osc.frequency.exponentialRampToValueAtTime(1240, t0 + burstLen * 0.35);
      osc.frequency.exponentialRampToValueAtTime(510, t0 + burstLen);

      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 1180;
      flt.Q.value = 2.2;

      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.32, t0 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + burstLen);

      osc.connect(flt);
      flt.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + burstLen + 0.02);
    }

    // Crisp mechanical quick-jack drop thump right as car lands on tarmac (0.83)!
    const tDrop = now + dur * 0.83;
    const dropOsc = this.ctx.createOscillator();
    const dropGain = this.ctx.createGain();
    dropOsc.type = 'sine';
    dropOsc.frequency.setValueAtTime(115, tDrop);
    dropOsc.frequency.exponentialRampToValueAtTime(38, tDrop + 0.11);
    dropGain.gain.setValueAtTime(0.36, tDrop);
    dropGain.gain.exponentialRampToValueAtTime(0.001, tDrop + 0.12);
    dropOsc.connect(dropGain);
    dropGain.connect(this.masterGain);
    dropOsc.start(tDrop);
    dropOsc.stop(tDrop + 0.13);

    // Pressurized F1 fuel rig hiss
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 1450;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + 0.08);
      g.gain.linearRampToValueAtTime(0.06, now + 0.22);
      g.gain.setValueAtTime(0.06, now + dur * 0.85);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.96);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.masterGain);
      src.start(now + 0.08);
      src.stop(now + dur);
    }
  }

  playPitGo() {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    [660, 990].forEach((freq, idx) => {
      const t0 = now + idx * 0.075;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.20, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.16);
    });
  }

  playBoost(kind = 'drift_mini') {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const isSuper = kind === 'drift_super' || kind === 'drs';
    const isLaunch = kind === 'launch';
    const isSlip = kind === 'slingshot';

    // Modern F1 ERS / DRS / Launch Control turbine surge!
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const startF = isLaunch ? 380 : isSuper ? 340 : isSlip ? 290 : 300;
    const endF = isLaunch ? 980 : isSuper ? 880 : isSlip ? 680 : 620;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(endF, now + 0.26);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(isSuper ? 0.14 : 0.10, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.38);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(580, now);
      flt.frequency.exponentialRampToValueAtTime(isSuper ? 1750 : 1300, now + 0.28);
      flt.Q.value = 1.3;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(isSuper ? 0.16 : 0.11, now + 0.04);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      src.connect(flt);
      flt.connect(ng);
      ng.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.38);
    }
  }

  playTowHorn() {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    [0, 0.20].forEach((off) => {
      const t0 = now + off;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.18, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.16);
    });
  }

  playUpgradeBuy() {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    [523, 659, 988].forEach((freq, idx) => {
      const t0 = now + idx * 0.065;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.18, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.20);
    });
  }

  playLapChime(isFinal = false) {
    if (!this.unlocked || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    if (isFinal) this.triggerCrowdCheer(1.1);
    const notes = isFinal ? [523, 659, 784, 1046] : [587, 880];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.09;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.18, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
  }
}
