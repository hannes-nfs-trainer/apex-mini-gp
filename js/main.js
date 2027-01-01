// APEX MINI GP – Main Game Controller & Fixed-Timestep (60 Hz) Loop

import {
  FIXED_DT,
  DRIVERS,
  PHYSICS,
  TIRE_COMPOUNDS,
  DIFFICULTY_PRESETS,
  UPGRADE_DEFS,
  SETUP_PRESETS,
  DEFAULT_CUSTOM,
  sanitizeHudLayout,
  getPlayerUpgradeStats,
  applyCustomToPlayerDriver,
  formatTime,
  loadSaveData,
  writeSaveData
} from './config.js';
import { TRACK_DEFS, buildTrack, getStartingGrid, sampleTrackAtS } from './tracks.js';
import { createCarState, snapshotCarStates, stepCarPhysics, resolveCarCollisions, snapCarToTrackSurface } from './physics.js';
import { computeAIControls } from './ai.js';
import { PitStopMinigame } from './pitMinigame.js';
import { GhostRecorder, loadGhostLap, sampleGhostPose } from './ghost.js';
import { GameRenderer } from './renderer.js';
import { SoundEngine } from './audio.js';
import { ChampionshipManager } from './championship.js';
import { UIController } from './ui.js';

// On localhost (Mac dev/testing), unregister any old SW so fresh edits always load immediately.
// On HTTPS / iPhone PWA, register the Service Worker and auto-apply updates cleanly in the menu!
let swUpdatePending = false;
let activeAppRef = null;

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (isLocal) {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((r) => r.unregister());
    }).catch(() => {});
  } else {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      if (!activeAppRef || activeAppRef.state === 'menu') {
        reloaded = true;
        window.location.reload();
      } else {
        swUpdatePending = true;
      }
    });

    navigator.serviceWorker.register('./sw.js').then((reg) => {
      reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) reg.update().catch(() => {});
      });
    }).catch(() => {});
  }
}

class ApexMiniGP {
  constructor() {
    this.saveData = loadSaveData();
    applyCustomToPlayerDriver(this.saveData);
    this.championship = new ChampionshipManager();
    this.audio = new SoundEngine(this.saveData.settings);
    this.renderer = new GameRenderer(document.getElementById('game-container'));
    this.renderer.setCameraDistanceScale((this.saveData.settings.cameraDistance || 100) / 100);

    this.ui = new UIController({
      onUnlockAudio: () => this.audio.unlock(),
      onStartChampionship: (tourType) => this.startChampionship(tourType),
      onStartSingleRace: (trackId) => this.startSingleRace(trackId),
      onStartWeekend: (trackId) => this.startWeekend(trackId),
      onStartRaceFromQuali: () => this.startRaceFromQuali(),
      onStartTimeTrial: (trackId) => this.startTimeTrial(trackId),
      onPitTimingTap: () => this.handlePitTimingTap(),
      onToggleRacingLine: () => this.toggleSetting('dynamicRacingLine'),
      onStartTrackFlyover: (trackId) => this.startTrackFlyover(trackId),
      onStepFlyoverTrack: (delta) => this.stepFlyoverTrack(delta),
      onToggleFlyoverPause: () => this.toggleFlyoverPause(),
      onCycleFlyoverSpeed: () => this.cycleFlyoverSpeed(),
      onSetFlyoverCameraMode: (mode) => this.setFlyoverCameraMode(mode),
      onCycleFlyoverCameraMode: () => this.cycleFlyoverCameraMode(),
      onToggleFlyoverBranch: () => this.toggleFlyoverBranch(),
      onScrubFlyover: (u) => this.scrubFlyover(u),
      onCloseFlyover: () => this.closeFlyover(),
      onDriveFromFlyover: () => this.driveFromFlyover(),
      onSkipRaceIntro: () => this.skipRaceIntro(),
      onSelectPitCompound: (comp) => this.selectPitCompound(comp),
      onPitRequestToggle: (active) => this.handlePitRequestToggle(active),
      onSaveHudLayout: (layout) => this.saveHudLayout(layout),
      onToggleSetting: (key) => this.toggleSetting(key),
      onSetSetting: (key, val, previewChannel) => this.setSetting(key, val, previewChannel),
      onResetSoundSettings: () => this.resetSoundSettings(),
      onToggleHandlingMode: () => this.toggleHandlingMode(),
      onTogglePause: () => this.togglePause(),
      onRestartRace: () => this.restartCurrentSession(),
      onReturnToMenu: () => this.returnToMenu(),
      onResultsNext: () => this.handleResultsNext(),
      onOpenGarage: (fromScreen) => this.openGarage(fromScreen),
      onCloseGarage: () => this.closeGarage(),
      onBuyUpgrade: (key) => this.buyUpgrade(key),
      onSetSetup: (key, val) => this.setSetup(key, val),
      onApplySetupPreset: (presetKey) => this.applySetupPreset(presetKey),
      onSetCustom: (key, val) => this.setCustom(key, val),
      onResetCustom: () => this.resetCustom(),
      onGarageDrag: (deltaYaw) => this.renderer.rotateGarageBy(deltaYaw)
    });

    this.state = 'menu';
    this.garageReturnScreen = 'menu';
    this._customDirtyForTrack = false;
    this.flyover = {
      trackIndex: 0,
      u: 0,
      speedMul: 1,
      paused: false,
      cameraMode: 'heli', // 'heli' | 'low' | 'pano'
      includeBranch: false,
      isRaceIntro: false,
      introBadge: null,
      introElapsed: 0,
      introTotalDur: 8.6,
      transitionTimer: 0,
      transitionDur: 0.85
    };
    this.currentTrack = buildTrack(TRACK_DEFS[0].id);
    this.cars = [];
    this.playerCar = null;
    this.raceTime = 0;
    this.countdownTimer = 0;
    this.countdownStep = 0;
    this.finishCooldown = 0;
    this.lastResult = null;
    this.prevPlayerLap = 1;
    this.prevPlayerPosition = 1;
    this.radioPitWarned = false;
    this.radioRuinedWarned = false;
    this.rivalAlertCooldown = 0;
    this.sessionMode = 'race'; // 'race' | 'timetrial' | 'qualifying'
    this.weekendMode = false;
    this.qualiGridResult = null;
    this.pitMinigame = new PitStopMinigame();
    this.rivalDriverId = null;
    this.sessionBestLap = Infinity;
    this.launch = this._createFreshLaunchState();
    this.launchReactionWindow = 0;
    this._launchWasUnderRevved = false;
    this.launchLightsOutAt = 0;
    this.prevRaceLaunchTap = false;
    this.weather = { state: 'dry', wetness: 0, willRain: false, warnLap: 99, startLap: 99, endLap: 99 };
    this.ghostRecorder = new GhostRecorder();
    this.ghostData = null;
    this.qualiNextTrackId = null;

    this.accumulator = 0;
    this.lastFrameTime = performance.now();
    this._fpsFrames = 0;
    this._fpsAccum = 0;
    this._staticScreenRendered = false;
    this._sortedCars = [];
    this._hudExtras = { sessionMode: 'race', weather: null, ghostData: null, pitMinigame: null, showCarHud: true };
    this._renderExtras = { weather: null, rivalDriverId: null, ghostPose: null, showRacingLine: true };
    this._musicCtx = { cars: null, wetness: 0, isFinalLap: false, countdownStep: 0 };

    this.renderer.loadTrack(this.currentTrack);
    this.audio.setTrackMusicTheme(this.currentTrack.theme || 'classic');
    this.renderer.setRacingLineVisible(this.saveData.settings.dynamicRacingLine !== false);
    this.ui.renderMenu(this.saveData);
    this.ui.showScreen('menu');

    // Global Web Audio unlock/resume on ANY user gesture (click, tap, keypress) so audio NEVER stays suspended!
    const wakeAudio = () => this.audio.unlock();
    window.addEventListener('pointerdown', wakeAudio, { capture: true, passive: true });
    window.addEventListener('touchstart', wakeAudio, { capture: true, passive: true });
    window.addEventListener('keydown', wakeAudio, { capture: true, passive: true });
    window.addEventListener('click', wakeAudio, { capture: true, passive: true });

    // Re-render paused/results/podium backdrops cleanly whenever viewport size changes
    const markStaticDirty = () => { this._staticScreenRendered = false; };
    window.addEventListener('resize', markStaticDirty, { passive: true });
    window.addEventListener('orientationchange', markStaticDirty, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.audio.setAppHidden(true);
        if (this.state === 'racing' || this.state === 'countdown') {
          this.togglePause(true);
        }
      } else {
        this.audio.setAppHidden(false);
        this.audio.resumeIfNeeded();
      }
    });

    requestAnimationFrame((ts) => this.loop(ts));
  }

  _createFreshLaunchState() {
    // Authentic F1 Lights-Out random hold (0.65s .. 2.10s after all 5 red lights illuminate at 3.25s!)
    const randomHold = 0.65 + Math.random() * 1.45;
    return {
      rpm: 0.08,
      targetRpm: 0.08,
      prevGasDown: false,
      prevBoostDown: false,
      holdTime: 0,
      overRevHold: false,
      falseStart: false,
      goTime: 3.25 + randomHold,
      randomHold,
      lastTapTime: -9,
      goodTaps: 0,
      tapCount: 0,
      lastCue: '',
      cueTimer: 0,
      pulse: 0,
      beatPhase: 0
    };
  }

  toggleSetting(key) {
    this.saveData.settings[key] = !this.saveData.settings[key];
    writeSaveData(this.saveData);
    this.audio.applySoundSettings(this.saveData.settings);
    if (key === 'soundEnabled') {
      this.audio.setEnabled(this.saveData.settings.soundEnabled, true);
    }
    if (key === 'dynamicRacingLine') {
      this.renderer.setRacingLineVisible(this.saveData.settings.dynamicRacingLine !== false);
      if (this.state === 'paused') this._staticScreenRendered = false;
    }
    this.ui.syncSettings(this.saveData.settings);
  }

  setSetting(key, value, previewChannel = null) {
    this.saveData.settings[key] = value;
    // Automatically unmute when the user raises any volume slider above 0%
    if (
      (key === 'masterVolume' || key === 'musicVolume' || key === 'engineVolume' || key === 'tiresVolume' || key === 'sfxVolume') &&
      value > 0 &&
      !this.saveData.settings.soundEnabled
    ) {
      this.saveData.settings.soundEnabled = true;
    }
    writeSaveData(this.saveData);
    if (
      key === 'masterVolume' ||
      key === 'musicVolume' ||
      key === 'engineVolume' ||
      key === 'tiresVolume' ||
      key === 'sfxVolume' ||
      key === 'soundEnabled'
    ) {
      this.audio.applySoundSettings(this.saveData.settings);
      if (previewChannel) {
        this.audio.playChannelPreview(previewChannel);
      }
    }
    if (key === 'cameraDistance') {
      this.renderer.setCameraDistanceScale((Number.isFinite(value) ? value : 100) / 100);
      if (this.state === 'paused') {
        this._staticScreenRendered = false;
      }
    }
    this.ui.syncSettings(this.saveData.settings);
  }

  resetSoundSettings() {
    this.saveData.settings.soundEnabled = true;
    this.saveData.settings.masterVolume = 85;
    this.saveData.settings.musicVolume = 100;
    this.saveData.settings.engineVolume = 100;
    this.saveData.settings.tiresVolume = 100;
    this.saveData.settings.sfxVolume = 100;
    writeSaveData(this.saveData);
    this.audio.applySoundSettings(this.saveData.settings);
    this.audio.playRadioBeep();
    this.ui.syncSettings(this.saveData.settings);
  }

  toggleHandlingMode() {
    this.saveData.settings.handlingMode =
      this.saveData.settings.handlingMode === 'drift' ? 'grip' : 'drift';
    writeSaveData(this.saveData);
    this.ui.syncSettings(this.saveData.settings);
  }

  openGarage(fromScreen = 'menu') {
    this.garageReturnScreen = fromScreen;
    this.stateBeforeGarage = this.state;
    this.state = 'garage';
    const playerDriver = applyCustomToPlayerDriver(this.saveData);
    this.renderer.enterGarageMode(playerDriver, this.saveData.setup);
    this.ui.renderGarage(this.saveData);
    this.ui.showScreen('garage');
  }

  closeGarage() {
    this.renderer.exitGarageMode();
    if (this._customDirtyForTrack && this.garageReturnScreen === 'menu') {
      this._customDirtyForTrack = false;
      this.renderer.loadTrack(this.currentTrack);
    }
    if (this.garageReturnScreen === 'results' && this.lastResult) {
      this.state = 'results';
      this.ui.showResults(this.lastResult, this.currentTrack, this.saveData);
    } else {
      this.state = 'menu';
      this.ui.renderMenu(this.saveData);
      this.ui.showScreen('menu');
    }
  }

  buyUpgrade(key) {
    const def = UPGRADE_DEFS[key];
    if (!def) return;
    if (!this.saveData.upgrades) this.saveData.upgrades = { engine: 0, brakes: 0, aero: 0, tires: 0, fuel: 0, pitstop: 0 };
    const lvl = this.saveData.upgrades[key] || 0;
    if (lvl >= def.maxLevel) return;
    const cost = def.costs[lvl];
    if ((this.saveData.money || 0) < cost) return;

    this.saveData.money -= cost;
    this.saveData.upgrades[key] = lvl + 1;
    writeSaveData(this.saveData);
    this.audio.playUpgradeBuy();
    this.ui.renderGarage(this.saveData);
  }

  setSetup(key, value) {
    if (!this.saveData.setup) this.saveData.setup = { downforce: 0, gearRatio: 0, brakeBias: 0, suspension: 0 };
    this.saveData.setup[key] = Math.max(-5, Math.min(5, Math.round(value)));
    writeSaveData(this.saveData);
    const playerDriver = applyCustomToPlayerDriver(this.saveData);
    this.renderer.updateGaragePreview(playerDriver, this.saveData.setup);
    this.ui.updateGarageLiveStats(this.saveData);
  }

  applySetupPreset(presetKey) {
    const preset = SETUP_PRESETS[presetKey];
    if (!preset) return;
    this.saveData.setup = { ...preset.setup };
    writeSaveData(this.saveData);
    const playerDriver = applyCustomToPlayerDriver(this.saveData);
    this.renderer.updateGaragePreview(playerDriver, this.saveData.setup);
    this.ui.renderGarage(this.saveData);
  }

  setCustom(key, value) {
    if (!this.saveData.custom) this.saveData.custom = { ...DEFAULT_CUSTOM };
    this.saveData.custom[key] = value;
    writeSaveData(this.saveData);
    this._customDirtyForTrack = true;
    const playerDriver = applyCustomToPlayerDriver(this.saveData);
    this.renderer.updateGaragePreview(playerDriver, this.saveData.setup);
    if (key === 'name' || key === 'number') {
      this.ui.updateGarageLiveStats(this.saveData);
    } else {
      this.ui.renderGarage(this.saveData);
    }
  }

  resetCustom() {
    this.saveData.custom = { ...DEFAULT_CUSTOM };
    writeSaveData(this.saveData);
    this._customDirtyForTrack = true;
    const playerDriver = applyCustomToPlayerDriver(this.saveData);
    this.renderer.updateGaragePreview(playerDriver, this.saveData.setup);
    this.ui.renderGarage(this.saveData);
  }

  getRaceOptions() {
    const s = this.saveData.settings;
    const isSolo = this.sessionMode === 'timetrial' || this.sessionMode === 'qualifying';
    const configuredLaps = s.totalLaps || 5;
    // Compact Race Weekend guarantees brisk 5–8 lap tactical races (defaults to 5 laps if user had 10/15 selected)
    const weekendLaps = configuredLaps <= 8 ? configuredLaps : 5;
    return {
      totalLaps:
        this.sessionMode === 'qualifying'
          ? 1
          : this.sessionMode === 'timetrial'
          ? 999
          : this.weekendMode
          ? weekendLaps
          : configuredLaps,
      pitStopsEnabled: !isSolo && !!s.pitStopsEnabled,
      handlingMode: s.handlingMode || 'grip',
      difficulty: s.difficulty || 'auto',
      startCompound: s.startCompound || 'soft',
      dynamicWeather: !isSolo && s.dynamicWeather !== false,
      qualifyingEnabled: !!s.qualifyingEnabled,
      autoGas: !!s.autoGas,
      dynamicRacingLine: s.dynamicRacingLine !== false,
      carHudRings: s.carHudRings !== false,
      steerSensitivity: (Number.isFinite(s.steerSensitivity) ? s.steerSensitivity : 100) / 100,
      weather: this.weather,
      isSoloSession: isSolo,
      upgrades: this.saveData.upgrades || { engine: 0, brakes: 0, aero: 0, tires: 0, fuel: 0, pitstop: 0 },
      setup: this.saveData.setup || { downforce: 0, gearRatio: 0, brakeBias: 0, suspension: 0 }
    };
  }

  selectPitCompound(comp) {
    if (!this.playerCar || !TIRE_COMPOUNDS[comp]) return;
    this.playerCar.nextPitCompound = comp;
    this.audio.playRadioBeep();
  }

  handlePitRequestToggle(active) {
    this.audio.playRadioBeep();
    if (this.state === 'racing' || this.state === 'countdown') {
      this.ui.showBanner(active ? '📻 BOX AKTIV · AUTO-EINFAHRT' : '📻 BOXENSTOPP ABGEBROCHEN', 1.15);
    }
  }

  saveHudLayout(layout) {
    this.saveData.settings.hudLayout = sanitizeHudLayout(layout);
    writeSaveData(this.saveData);
    this.audio.playRadioBeep();
  }

  restartCurrentSession() {
    if (this.sessionMode === 'timetrial') {
      this.startTimeTrial(this.currentTrack.id);
    } else if (this.sessionMode === 'qualifying') {
      this.startQualifying(this.currentTrack.id);
    } else {
      this.loadAndStartRace(this.currentTrack.id);
    }
  }

  startChampionship(tourType = 'world') {
    this.weekendMode = false;
    const firstTrackId = this.championship.startChampionship(tourType);
    if (this.saveData.settings.qualifyingEnabled) {
      this.startQualifying(firstTrackId);
    } else {
      this.loadAndStartRace(firstTrackId);
    }
  }

  startSingleRace(trackId) {
    this.weekendMode = false;
    const id = this.championship.startSingleRace(trackId);
    if (this.saveData.settings.qualifyingEnabled) {
      this.startQualifying(id);
    } else {
      this.loadAndStartRace(id);
    }
  }

  /**
   * Compact F1 Race Weekend: One-Shot Qualifying (1 flying lap, 100% ERS, Soft tires)
   * followed directly by a tactical 5-lap (or 8-lap) Grand Prix from your earned grid slot!
   */
  startWeekend(trackId) {
    this.weekendMode = true;
    const id = this.championship.startSingleRace(trackId);
    this.startQualifying(id);
  }

  startRaceFromQuali() {
    const nextId = this.qualiNextTrackId || this.currentTrack.id;
    this.qualiGridResult = null;
    this.loadAndStartRace(nextId, { skipIntro: true });
  }

  handlePitTimingTap() {
    if (this.state !== 'racing' || !this.playerCar || this.playerCar.pitState !== 'servicing') return;
    if (!this.pitMinigame.active || this.pitMinigame.finished) return;
    const ev = this.pitMinigame.triggerTap();
    if (!ev) return;
    this.audio.playPitTimingHit(ev.grade);
    this.playerCar.pitDuration = Math.max(this.playerCar.pitTimer + 0.28, this.pitMinigame.computedDuration);
  }

  startTrackFlyover(trackId) {
    const idx = Math.max(0, TRACK_DEFS.findIndex((t) => t.id === trackId));
    const def = TRACK_DEFS[idx] || TRACK_DEFS[0];
    if (this.renderer.garageActive) this.renderer.exitGarageMode();
    this.renderer.disposeCars();
    this.currentTrack = buildTrack(def.id);
    this.renderer.loadTrack(this.currentTrack);
    this.audio.setTrackMusicTheme(this.currentTrack.theme || 'classic');
    this.renderer.enterFlyoverMode();

    this.flyover.trackIndex = idx;
    this.flyover.u = 0;
    this.flyover.paused = false;
    this.flyover.isRaceIntro = false;
    this.flyover.introBadge = null;
    this.flyover.includeBranch = Array.isArray(this.currentTrack.branches) && this.currentTrack.branches.length > 0;

    this.audio.setRacingActive(false);
    this.ui.clearInputs();
    this.ui.setCountdownLaunchMode(false);
    this.ui.syncFlyoverUI(this.currentTrack, this.flyover, idx, TRACK_DEFS.length);
    this.ui.showScreen('flyover');
    this.state = 'flyover';
  }

  stepFlyoverTrack(delta) {
    if (this.state !== 'flyover') return;
    const total = TRACK_DEFS.length;
    const nextIdx = ((this.flyover.trackIndex + delta) % total + total) % total;
    this.startTrackFlyover(TRACK_DEFS[nextIdx].id);
  }

  toggleFlyoverPause() {
    if (this.state !== 'flyover') return;
    this.flyover.paused = !this.flyover.paused;
    this.ui.syncFlyoverUI(this.currentTrack, this.flyover, this.flyover.trackIndex, TRACK_DEFS.length);
  }

  cycleFlyoverSpeed() {
    if (this.state !== 'flyover') return;
    const speeds = [0.5, 1, 2];
    const i = speeds.indexOf(this.flyover.speedMul);
    this.flyover.speedMul = speeds[(i + 1) % speeds.length];
    this.ui.syncFlyoverUI(this.currentTrack, this.flyover, this.flyover.trackIndex, TRACK_DEFS.length);
  }

  setFlyoverCameraMode(mode) {
    if (this.state !== 'flyover' && this.state !== 'race_intro') return;
    if (mode !== 'heli' && mode !== 'low' && mode !== 'pano') return;
    this.flyover.cameraMode = mode;
    this.ui.syncFlyoverUI(this.currentTrack, this.flyover, this.flyover.trackIndex, TRACK_DEFS.length, this.flyover.introBadge);
  }

  cycleFlyoverCameraMode() {
    if (this.state !== 'flyover' && this.state !== 'race_intro') return;
    const modes = ['heli', 'low', 'pano'];
    const i = modes.indexOf(this.flyover.cameraMode);
    this.setFlyoverCameraMode(modes[(i + 1) % modes.length]);
  }

  toggleFlyoverBranch() {
    if (this.state !== 'flyover') return;
    this.flyover.includeBranch = !this.flyover.includeBranch;
    this.ui.syncFlyoverUI(this.currentTrack, this.flyover, this.flyover.trackIndex, TRACK_DEFS.length);
  }

  scrubFlyover(u) {
    if (this.state !== 'flyover') return;
    this.flyover.u = Math.max(0, Math.min(0.999, Number(u) || 0));
    this.renderer.resetFlyoverCamera();
  }

  closeFlyover() {
    if (this.renderer.flyoverActive) this.renderer.exitFlyoverMode();
    this.returnToMenu();
  }

  driveFromFlyover() {
    const trackId = this.currentTrack ? this.currentTrack.id : TRACK_DEFS[0].id;
    if (this.renderer.flyoverActive) this.renderer.exitFlyoverMode();
    if (this.ui.playMode === 'timetrial') {
      this.startTimeTrial(trackId);
    } else {
      const id = this.championship.startSingleRace(trackId);
      if (this.saveData.settings.qualifyingEnabled) {
        this.startQualifying(id);
      } else {
        this.loadAndStartRace(id, { skipIntro: true });
      }
    }
  }

  skipRaceIntro() {
    if (this.state !== 'race_intro' || (this.flyover.introElapsed || 0) < 0.28) return;
    this._beginIntroGridTransition();
  }

  _beginIntroGridTransition() {
    if (this.state !== 'race_intro') return;
    this.flyover.transitionTimer = 0;
    this.flyover.transitionDur = 0.85;
    this.renderer.startFlyoverToGridTransition(this.playerCar);
    this.audio.playRaceIntroToGridSound(this.flyover.transitionDur);
    this.ui.setFlyoverFading(true);
    this.state = 'intro_transition';
  }

  _beginGridCountdown() {
    const opts = this.getRaceOptions();
    if (this.renderer.flyoverActive) this.renderer.exitFlyoverMode();
    this.ui.setFlyoverFading(false);
    this.renderer.snapCameraToCar(this.playerCar);

    this.raceTime = 0;
    this.countdownTimer = 0;
    this.countdownStep = 0;
    this.finishCooldown = 0;
    this.lastResult = null;
    this.accumulator = 0;
    this.lastFrameTime = performance.now();
    this.launch = this._createFreshLaunchState();

    this.ui.clearInputs();
    this.ui.setPitRequested(false, { silent: true });
    this.ui.setCountdownLaunchMode(true);
    this.ui.syncSettings(this.saveData.settings);
    this.ui.setTrackHeader(
      this.currentTrack,
      opts.totalLaps,
      this.championship.mode === 'championship'
        ? { raceNumber: this.championship.raceIndex + 1, totalRaces: this.championship.trackOrder.length }
        : null
    );
    this.ui.updateStartLights(0, false, true);
    this.ui.updateLaunchBar(true, this.launch);
    const compInfo = TIRE_COMPOUNDS[this.playerCar.tireCompound] || TIRE_COMPOUNDS.soft;
    const rivalName = DRIVERS.find((d) => d.id === this.rivalDriverId)?.short || '';
    const rivalTag = rivalName ? ` · ⭐ Rivale: ${rivalName}` : '';
    this.ui.showBanner(`START P${this.playerCar.gridIndex + 1} · ${compInfo.emoji} ${compInfo.label}${rivalTag}`, 2.1);
    this.ui.showScreen('race');

    this.state = 'countdown';
    this.audio.setRacingActive(false);
  }

  startTimeTrial(trackId) {
    if (this.renderer.flyoverActive) this.renderer.exitFlyoverMode();
    applyCustomToPlayerDriver(this.saveData);
    this.sessionMode = 'timetrial';
    this.rivalDriverId = null;
    this.weather = { state: 'dry', wetness: 0, willRain: false, warnLap: 999, startLap: 999, endLap: 999 };
    this.currentTrack = buildTrack(trackId);
    this.renderer.loadTrack(this.currentTrack);
    this.audio.setTrackMusicTheme(this.currentTrack.theme || 'classic');

    const playerDriver = DRIVERS.find((d) => d.isPlayer) || DRIVERS[0];
    const gridSlots = getStartingGrid(this.currentTrack, 1);
    const car = createCarState(playerDriver, gridSlots[0], 0, this.currentTrack);
    car.tireCompound = 'soft';
    snapCarToTrackSurface(car, this.currentTrack);

    this.cars = [car];
    this.playerCar = car;
    this.prevPlayerLap = 1;
    this.sessionBestLap = this.saveData.bestLaps[trackId] || Infinity;
    this.ghostRecorder.reset();
    this.ghostData = loadGhostLap(trackId);

    this.renderer.buildCars(this.cars);
    if (this.ghostData) {
      this.renderer.buildGhostCar(playerDriver);
    }
    this.renderer.snapCameraToCar(this.playerCar);

    this.raceTime = 0;
    this.countdownTimer = 2.85; // Fast snappy start for Time Trial (~1.2s)
    this.countdownStep = 3;
    this.finishCooldown = 0;
    this.lastResult = null;
    this.accumulator = 0;

    this.ui.clearInputs();
    this.ui.setPitRequested(false, { silent: true });
    this.ui.setCountdownLaunchMode(false);
    this.ui.syncSettings({ ...this.saveData.settings, pitStopsEnabled: false });
    this.ui.setTrackHeader(this.currentTrack, 999, null, '⏱️ ZEITFAHREN');
    this.ui.updateStartLights(3, false, true);
    this.ui.updateLaunchBar(false);
    const ghostMsg = this.ghostData ? `👻 GHOST: ${formatTime(this.ghostData.lapTime)}` : '⏱️ ZEITFAHREN · BESTZEIT SETZEN!';
    this.ui.showBanner(ghostMsg, 2.2);
    this.ui.showScreen('race');
    this.state = 'countdown';
    this.audio.setRacingActive(false);
  }

  startQualifying(trackId) {
    if (this.renderer.flyoverActive) this.renderer.exitFlyoverMode();
    applyCustomToPlayerDriver(this.saveData);
    this.sessionMode = 'qualifying';
    this.qualiNextTrackId = trackId;
    this.rivalDriverId = null;
    this.weather = { state: 'dry', wetness: 0, willRain: false, warnLap: 999, startLap: 999, endLap: 999 };
    this.currentTrack = buildTrack(trackId);
    this.renderer.loadTrack(this.currentTrack);
    this.audio.setTrackMusicTheme(this.currentTrack.theme || 'classic');

    const playerDriver = DRIVERS.find((d) => d.isPlayer) || DRIVERS[0];
    // Flying start 70u before Start/Finish at 34 u/s so the player launches straight into their 1 hot lap!
    const flyPt = sampleTrackAtS(this.currentTrack, this.currentTrack.totalLength - 70);
    const flySlot = {
      x: flyPt.x,
      y: (flyPt.y || 0) + 0.05,
      z: flyPt.z,
      heading: Math.atan2(flyPt.tx, flyPt.tz),
      lateral: 0,
      s: flyPt.s
    };
    const car = createCarState(playerDriver, flySlot, 0, this.currentTrack);
    car.tireCompound = 'soft';
    car.drsCharge = 1.0; // Full 100% ERS battery for One-Shot Qualifying hot lap!
    car.speed = 34;
    car.vx = Math.sin(car.heading) * 34;
    car.vz = Math.cos(car.heading) * 34;
    car.lap = 0; // Crosses Start/Finish to begin timed Qualifying Lap 1!
    car.passedAllCheckpoints = true;
    car.nextCheckpoint = this.currentTrack.checkpoints.length;
    snapCarToTrackSurface(car, this.currentTrack);

    this.cars = [car];
    this.playerCar = car;
    this.prevPlayerLap = 0;
    this.ghostRecorder.reset();
    this.ghostData = loadGhostLap(trackId);

    this.renderer.buildCars(this.cars);
    if (this.ghostData) this.renderer.buildGhostCar(playerDriver);
    this.renderer.snapCameraToCar(this.playerCar);

    this.raceTime = 0;
    this.countdownTimer = 0;
    this.finishCooldown = 0;
    this.lastResult = null;
    this.accumulator = 0;

    this.ui.clearInputs();
    this.ui.setPitRequested(false, { silent: true });
    this.ui.setCountdownLaunchMode(false);
    this.ui.syncSettings({ ...this.saveData.settings, pitStopsEnabled: false });
    this.ui.setTrackHeader(this.currentTrack, 1, null, '🏁 QUALIFYING (1 RD)');
    this.ui.updateStartLights(0, false, false);
    this.ui.updateLaunchBar(false);
    this.ui.showBanner('🏁 QUALIFYING · 1 FLIEGENDE RUNDE!', 2.2);
    this.ui.showScreen('race');
    this.state = 'racing';
    this.audio.setRacingActive(true);
    this.audio.playRadioBeep();
  }

  _finishQualifying(playerLapTime) {
    const diff = DIFFICULTY_PRESETS[this.saveData.settings.difficulty] || DIFFICULTY_PRESETS.auto;
    // Realistic benchmark lap time for this track scaled by track length & difficulty
    const baseRef = (this.currentTrack.totalLength / (PHYSICS.maxSpeed * 0.80 * diff.paceMul));
    const entries = DRIVERS.map((d) => {
      if (d.isPlayer) return { driver: d, time: playerLapTime };
      const pace = d.ai?.pace || 0.98;
      const jitter = 0.985 + Math.random() * 0.03;
      return { driver: d, time: (baseRef / pace) * jitter };
    });
    entries.sort((a, b) => a.time - b.time);
    const gridOrder = entries.map((e) => e.driver);
    const playerPos = gridOrder.findIndex((d) => d.isPlayer) + 1;
    this.championship.setQualifyingGrid(gridOrder);

    this.audio.setRacingActive(false);
    this.audio.playLapChime(true);
    const raceLaps = this.weekendMode
      ? ((this.saveData.settings.totalLaps || 5) <= 8 ? (this.saveData.settings.totalLaps || 5) : 5)
      : (this.saveData.settings.totalLaps || 5);
    this.qualiGridResult = {
      entries,
      poleTime: entries[0]?.time || playerLapTime,
      playerPos,
      playerLapTime,
      raceLaps,
      isWeekend: this.weekendMode
    };
    this.state = 'quali_grid';
    this.ui.showQualiGrid(this.qualiGridResult, this.currentTrack);
  }

  _initRaceWeather(track, opts) {
    const canRain =
      opts.dynamicWeather &&
      opts.pitStopsEnabled &&
      opts.totalLaps >= 4 &&
      track.theme !== 'garage';
    const rainChance =
      track.theme === 'eifel' || track.theme === 'classic' || track.theme === 'brazil'
        ? 0.65
        : track.theme === 'arctic'
        ? 0.50
        : track.theme === 'volcano'
        ? 0.12
        : track.theme === 'dune' || track.theme === 'california'
        ? 0.25
        : 0.45;
    const willRain = canRain && Math.random() < rainChance;
    const warnLap = willRain ? Math.max(1, Math.min(opts.totalLaps - 2, Math.floor(opts.totalLaps * 0.35))) : 999;
    const startLap = willRain ? warnLap + 1 : 999;
    const endLap = willRain ? Math.min(opts.totalLaps + 1, startLap + Math.max(2, Math.round(opts.totalLaps * 0.42))) : 999;
    this.weather = { state: 'dry', wetness: 0, willRain, warnLap, startLap, endLap };
  }

  _updateRaceWeather(dt) {
    const w = this.weather;
    if (!w || !w.willRain) return;
    const lap = this.playerCar ? this.playerCar.lap : 1;

    if (w.state === 'dry' && lap >= w.warnLap) {
      w.state = 'warning';
      this.audio.playRadioBeep();
      this.ui.showBanner('📻 REGEN IN 1 RUNDE! Regenreifen bereithalten!', 2.8);
    } else if (w.state === 'warning' && lap >= w.startLap) {
      w.state = 'rain';
      this.audio.playRadioBeep();
      this.ui.showBanner('🌧️ REGEN SETZT EIN! Vorsicht – wenig Grip auf Slicks!', 2.8);
    } else if (w.state === 'rain' && lap >= w.endLap) {
      w.state = 'drying';
      this.audio.playRadioBeep();
      this.ui.showBanner('☀️ REGEN LÄSST NACH · STRECKE TROCKNET AB!', 2.4);
    } else if (w.state === 'drying' && w.wetness <= 0.02) {
      w.state = 'dry';
    }

    const targetWet =
      w.state === 'rain' ? 1.0 : w.state === 'warning' ? 0.14 : 0.0;
    const rate = w.state === 'rain' ? 0.14 : w.state === 'warning' ? 0.03 : 0.07;
    w.wetness += (targetWet - w.wetness) * Math.min(1, dt * rate * 3.0);
    if (w.state === 'dry') w.wetness = Math.max(0, w.wetness - dt * 0.12);
  }

  loadAndStartRace(trackId, { skipIntro = false } = {}) {
    if (this.renderer.flyoverActive) this.renderer.exitFlyoverMode();
    applyCustomToPlayerDriver(this.saveData);
    this.sessionMode = 'race';
    this.ghostData = null;
    this.ghostRecorder.reset();
    const opts = this.getRaceOptions();
    this.currentTrack = buildTrack(trackId);
    this.renderer.loadTrack(this.currentTrack);
    this.audio.setTrackMusicTheme(this.currentTrack.theme || 'classic');
    this._initRaceWeather(this.currentTrack, opts);

    const gridOrder = this.championship.getGridOrder();
    this.rivalDriverId = this.championship.getRivalDriverId(gridOrder);
    const gridSlots = getStartingGrid(this.currentTrack, gridOrder.length);

    this.cars = gridOrder.map((driver, idx) => {
      const c = createCarState(driver, gridSlots[idx], idx, this.currentTrack);
      // Player starts on chosen compound; AI splits strategically across Soft, Medium & Hard!
      if (driver.isPlayer) {
        c.tireCompound = opts.startCompound || 'soft';
      } else {
        const mod = idx % 3;
        c.tireCompound = mod === 0 ? 'soft' : mod === 1 ? 'medium' : (opts.totalLaps >= 7 ? 'hard' : 'medium');
      }
      snapCarToTrackSurface(c, this.currentTrack);
      return c;
    });
    this.playerCar = this.cars.find((c) => c.isPlayer) || this.cars[0];
    this.prevPlayerLap = 1;
    this.prevPlayerPosition = this.playerCar.gridIndex + 1;
    this.radioPitWarned = false;
    this.radioRuinedWarned = false;
    this.rivalAlertCooldown = 6.0; // Let Launch Control start banner shine cleanly before rival proximity radio!
    this.sessionBestLap = Infinity;
    this.launch = this._createFreshLaunchState();
    this.launchReactionWindow = 0;
    this.pitMinigame.reset();

    this.renderer.buildCars(this.cars);
    snapshotCarStates(this.cars);
    // Place all 8 F1 cars visibly on their starting grid slots before intro flyover or countdown!
    this._renderExtras.weather = this.weather;
    this._renderExtras.rivalDriverId = this.rivalDriverId;
    this._renderExtras.ghostPose = null;
    this._renderExtras.isFinalLap = false;
    this.renderer.updateVisuals(this.cars, this.playerCar, this.currentTrack, 0.016, 1, this._renderExtras);

    if (skipIntro) {
      this._beginGridCountdown();
      return;
    }

    // Automatic Mario-Kart-style Wide Scenic Pre-Race Showcase (3 curated highlight shots -> Start Sound!)
    const trackIdx = Math.max(0, TRACK_DEFS.findIndex((t) => t.id === this.currentTrack.id));
    const introBadge =
      this.championship.mode === 'championship'
        ? `GP ${this.championship.raceIndex + 1} / ${this.championship.trackOrder.length} · START P${this.playerCar.gridIndex + 1}`
        : `STARTPLATZ P${this.playerCar.gridIndex + 1} · ${opts.totalLaps} RD`;

    this.flyover.trackIndex = trackIdx;
    this.flyover.u = 0;
    this.flyover.paused = false;
    this.flyover.speedMul = 1;
    this.flyover.cameraMode = 'heli';
    this.flyover.includeBranch = false;
    this.flyover.isRaceIntro = true;
    this.flyover.introBadge = introBadge;
    this.flyover.introElapsed = 0;

    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }

    this.renderer.enterFlyoverMode({ showCars: true });
    this.flyover.introTotalDur = this.renderer.prepareRaceIntroShots(this.currentTrack, this.playerCar);
    this.audio.setRacingActive(false);
    this.audio.playRaceIntroFanfare();
    this.ui.clearInputs();
    this.ui.setPitRequested(false, { silent: true });
    this.ui.setCountdownLaunchMode(false);
    this.ui.syncFlyoverUI(this.currentTrack, this.flyover, trackIdx, TRACK_DEFS.length, introBadge);
    this.ui.showScreen('flyover');
    this.state = 'race_intro';
  }

  togglePause(forcePause = false) {
    if (this.state === 'racing' || this.state === 'countdown') {
      this._stateBeforePause = this.state;
      this.state = 'paused';
      this.audio.setRacingActive(false);
      this.ui.clearInputs();
      this.ui.showScreen('pause');
    } else if (this.state === 'paused' && !forcePause) {
      this.state = this._stateBeforePause || 'racing';
      this.lastFrameTime = performance.now();
      this.accumulator = 0;
      this.audio.setRacingActive(this.state === 'racing');
      this.ui.showScreen('race');
    }
  }

  returnToMenu() {
    if (swUpdatePending) {
      window.location.reload();
      return;
    }
    if (this.renderer.flyoverActive) this.renderer.exitFlyoverMode();
    this.weekendMode = false;
    this.qualiGridResult = null;
    this.pitMinigame.reset();
    this.state = 'menu';
    this.audio.setRacingActive(false);
    this.ui.setCountdownLaunchMode(false);
    this.ui.setPitRequested(false, { silent: true });
    this.ui.clearInputs();
    this.renderer.disposeCars();
    this.ui.renderMenu(this.saveData);
    this.ui.showScreen('menu');
  }

  handleResultsNext() {
    if (!this.lastResult) return;
    if (this.lastResult.isChampionship) {
      if (this.lastResult.hasNextRace) {
        const nextTrackId = this.championship.advanceToNextRace();
        if (this.saveData.settings.qualifyingEnabled) {
          this.startQualifying(nextTrackId);
        } else {
          this.loadAndStartRace(nextTrackId);
        }
      } else {
        this.state = 'podium';
        this.ui.showPodium(this.lastResult);
      }
    } else {
      this.championship.clearQualifyingGrid();
      if (this.weekendMode || this.saveData.settings.qualifyingEnabled) {
        this.startQualifying(this.currentTrack.id);
      } else {
        this.loadAndStartRace(this.currentTrack.id);
      }
    }
  }

  stepSimulation(dt) {
    this.ui.tickBanner(dt);

    if (this.state === 'countdown') {
      this.countdownTimer += dt;
      const L = this.launch;
      const GO_TIME = this.sessionMode === 'race' ? (L.goTime || 4.35) : 3.95;
      const lightsShouldBeLit = Math.min(5, Math.max(0, Math.floor((this.countdownTimer + 0.35) / 0.65)));
      if (this.countdownTimer < GO_TIME) {
        if (lightsShouldBeLit > this.countdownStep) {
          this.countdownStep = lightsShouldBeLit;
          this.ui.updateStartLights(this.countdownStep, false, true, false);
          this.audio.playStartBeep(false);
        }

        // Authentic F1 „Lights Out“ Launch Control:
        // 5 red lights illuminate 1..5, then hold for an unpredictable random delay (0.65s..2.10s)!
        // Keep RPM in the green zone (56%..85%) & react cleanly on Lights Out -> Raketenstart!
        // Jumping early (pressing Launch/Boost during the 5-lights hold) or over-revving triggers Frühstart/Wheelspin!
        if (this.sessionMode === 'race') {
          const gasDown = this.ui.isLaunchGasPressed();
          const boostDown = this.ui.isLaunchBoostPressed();
          const risingEdge = gasDown && !L.prevGasDown;
          const boostJumpEdge = boostDown && !L.prevBoostDown;
          L.prevGasDown = gasDown;
          L.prevBoostDown = boostDown;

          // Jump-Start / Frühstart detection: hitting Boost/Launch during the 5-lights hold!
          if (boostJumpEdge && this.countdownStep >= 4 && !L.falseStart) {
            L.falseStart = true;
            L.lastCue = 'early';
            L.cueTimer = 1.2;
            this.audio.playFalseStartBuzz();
            this.ui.showBanner('⚠️ FRÜHSTART! ZU FRÜH GESTARTET!', 1.2);
          }

          if (risingEdge) {
            const gap = L.lastTapTime >= 0 ? (this.countdownTimer - L.lastTapTime) : 0.55;
            L.lastTapTime = this.countdownTimer;
            L.tapCount++;
            L.pulse = 1.0;

            const kick = Math.max(0.15, 0.34 - 0.18 * L.targetRpm);
            L.targetRpm = Math.min(1.0, L.targetRpm + kick);

            if (L.tapCount === 1) {
              L.goodTaps = 1;
              if (!L.falseStart) L.lastCue = '';
            } else if (gap < 0.32) {
              L.targetRpm = Math.min(1.0, L.targetRpm + 0.11);
              if (!L.falseStart) {
                L.lastCue = 'fast';
                L.cueTimer = 0.70;
              }
            } else if (gap <= 0.80) {
              L.goodTaps++;
              if (!L.falseStart) {
                L.lastCue = 'good';
                L.cueTimer = 0.58;
              }
            } else if (!L.falseStart) {
              L.lastCue = 'slow';
              L.cueTimer = 0.70;
            }

            L.holdTime = 0;
            L.overRevHold = false;
            this.audio.playLaunchRevBlip(L.targetRpm, L.targetRpm > 0.85);
            if (this.playerCar && L.targetRpm > 0.52) {
              this.playerCar.backfireTimer = 0.11;
            }
          } else if (gasDown) {
            L.holdTime += dt;
            if (L.holdTime > 0.28) {
              // Holding Gas continuously floods RPM into the red limiter -> must feather/tap in rhythm!
              L.overRevHold = true;
              L.targetRpm = Math.min(1.0, L.targetRpm + 0.72 * dt);
              if (!L.falseStart) {
                L.lastCue = 'hold';
                L.cueTimer = 0.45;
              }
            }
          } else {
            L.holdTime = 0;
            L.overRevHold = false;
          }

          if (!L.overRevHold) {
            const decay = 0.05 + 0.48 * L.targetRpm;
            L.targetRpm = Math.max(0.06, L.targetRpm - decay * dt);
          }

          const resp = L.targetRpm > L.rpm ? 15.0 : 8.5;
          L.rpm += (L.targetRpm - L.rpm) * (1 - Math.exp(-resp * dt));
          L.pulse = Math.max(0, L.pulse - dt * 4.2);
          L.cueTimer = Math.max(0, L.cueTimer - dt);
          if (L.cueTimer <= 0 && !L.overRevHold && !L.falseStart) L.lastCue = '';
          L.beatPhase = (this.countdownTimer / 0.58) % 1;
          L.allFiveLit = this.countdownStep >= 5;

          if (this.playerCar && this.playerCar.backfireTimer > 0) {
            this.playerCar.backfireTimer = Math.max(0, this.playerCar.backfireTimer - dt);
          }

          this.ui.updateLaunchBar(true, L);
          this.audio.updateCountdownGrid(this.countdownStep, L.rpm, L.overRevHold || L.falseStart);
        } else {
          this.audio.updateCountdownGrid(this.countdownStep, 0.15, false);
        }
      } else {
        // LIGHTS OUT!! All 5 red lights snap OFF simultaneously!
        this.ui.updateStartLights(0, false, true, true);
        this.ui.updateLaunchBar(false);
        this.ui.setCountdownLaunchMode(false);
        this.audio.playLightsOut();
        this.launchReactionWindow = 0;
        this._launchWasUnderRevved = false;
        this.launchLightsOutAt = 0;
        this.prevRaceLaunchTap = this.ui.isLaunchGasPressed() || this.ui.isLaunchBoostPressed();

        if (this.sessionMode === 'race' && this.playerCar) {
          const inGreen = L.rpm >= 0.54 && L.rpm <= 0.86;
          const redline = L.rpm > 0.89 || L.overRevHold;
          if (L.falseStart || redline) {
            this.playerCar.launchWheelspinTimer = L.falseStart ? 0.85 : 0.60;
            this.audio.playLaunchWheelspin(1.0);
            this.ui.showLaunchResult(
              'wheelspin',
              '💨 WHEELSPIN!',
              L.falseStart ? 'Frühstart' : 'Überdreht',
              1.85
            );
          } else if (inGreen && L.goodTaps >= 3) {
            this.playerCar.launchBoostTimer = PHYSICS.launchBoostDur;
            this.playerCar.launchBoostPower = 1.0;
            this.audio.playBoost('launch');
            this.ui.showLaunchResult('perfect', '🚀 PERFEKTER START!', 'Optimal', 1.85);
          } else if (inGreen || (L.rpm >= 0.42 && L.rpm <= 0.88 && L.goodTaps >= 2)) {
            this.playerCar.launchBoostTimer = PHYSICS.launchBoostDur * 0.72;
            this.playerCar.launchBoostPower = 0.62;
            this.audio.playBoost('drift_mini');
            // Still allow a crisp Lights-Out reaction tap to upgrade to full Perfect Start!
            this.launchReactionWindow = 0.36;
            this.ui.showLaunchResult('good', '⚡ GUTER START!', '', 1.5);
          } else {
            // Open a 0.42s reaction window right after Lights Out; if missed -> clear "ZU LANGSAM" feedback!
            this.launchReactionWindow = 0.42;
            this._launchWasUnderRevved = true;
            this.ui.showBanner('🏁 GO!', 0.6);
          }
        } else {
          this.ui.showBanner('🏁 GO!', 1.0);
        }
        this.state = 'racing';
        this.audio.setRacingActive(true);
        this.audio.triggerRaceMusicDrop();
        setTimeout(() => {
          if (this.state === 'racing') {
            this.ui.updateStartLights(0, false, false, false);
          }
        }, 720);
      }
      return;
    }

    if (this.state !== 'racing' && this.state !== 'finishing') return;

    this.raceTime += dt;
    if (this.sessionMode === 'race') {
      this._updateRaceWeather(dt);
    }
    const opts = this.getRaceOptions();
    opts.raceTime = this.raceTime;

    // Lights-Out Reaction Window: crisp tap right after all 5 red lights snap off -> Perfekter Start!
    if (this.launchReactionWindow > 0 && this.playerCar) {
      this.launchReactionWindow = Math.max(0, this.launchReactionWindow - dt);
      const tapNow = this.ui.isLaunchGasPressed() || this.ui.isLaunchBoostPressed();
      if (tapNow && !this.prevRaceLaunchTap) {
        const reactSec = Math.max(0.08, this.raceTime);
        const reactTxt = `${reactSec.toFixed(2).replace('.', ',')}s`;
        this.launchReactionWindow = 0;
        this._launchWasUnderRevved = false;
        if (reactSec <= 0.28) {
          this.playerCar.launchBoostTimer = PHYSICS.launchBoostDur;
          this.playerCar.launchBoostPower = 1.0;
          this.audio.playBoost('launch');
          this.ui.showLaunchResult('perfect', '🚀 PERFEKTER START!', reactTxt, 1.85);
        } else {
          this.playerCar.launchBoostTimer = Math.max(this.playerCar.launchBoostTimer || 0, PHYSICS.launchBoostDur * 0.75);
          this.playerCar.launchBoostPower = Math.max(this.playerCar.launchBoostPower || 0, 0.72);
          this.audio.playBoost('drift_mini');
          this.ui.showLaunchResult('good', '⚡ GUTER START!', reactTxt, 1.6);
        }
      } else if (this.launchReactionWindow <= 0 && this._launchWasUnderRevved) {
        this._launchWasUnderRevved = false;
        this.ui.showLaunchResult('slow', '🐢 ZU LANGSAM', 'Start-Gas niedrig', 1.6);
      }
      this.prevRaceLaunchTap = tapNow;
    }

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      let controls;
      if (car.isPlayer && !car.finished) {
        controls = this.ui.getPlayerControls();
      } else {
        controls = computeAIControls(car, this.currentTrack, this.cars, dt, opts);
      }
      stepCarPhysics(car, controls, this.currentTrack, this.cars, this.raceTime, dt, opts);
    }

    resolveCarCollisions(this.cars, this.currentTrack);

    // Zero-allocation in-place race standings sort
    this._sortedCars.length = this.cars.length;
    for (let i = 0; i < this.cars.length; i++) this._sortedCars[i] = this.cars[i];
    this._sortedCars.sort((a, b) => b.totalProgress - a.totalProgress);
    for (let i = 0; i < this._sortedCars.length; i++) {
      this._sortedCars[i].position = i + 1;
    }

    const p = this.playerCar;

    // Thrilling stereo musical lift whenever the player cleanly overtakes a rival during racing!
    if (this.sessionMode === 'race' && !p.finished) {
      if (this.raceTime > 5.0 && p.pitState === 'none' && p.position < this.prevPlayerPosition) {
        this.audio.playOvertakeStinger();
      }
      this.prevPlayerPosition = p.position;
    }

    // Record Ghost-Car telemetry during Time Trial & Qualifying
    if ((this.sessionMode === 'timetrial' || this.sessionMode === 'qualifying') && p.lap >= 1) {
      this.ghostRecorder.record(p.currentLapTime, p);
    }

    if (p.wallImpact > 0.16 || p.carImpact > 0.18) {
      this.audio.playImpact(Math.max(p.wallImpact, p.carImpact));
    }
    if (p.boostEvent) {
      this.audio.playBoost(p.boostEvent);
    }
    if (p.apexHitEvent) {
      this.ui.triggerCarFeedback('apex', '🎯 APEX! +EXIT');
    } else if (p.understeerEvent) {
      this.ui.triggerCarFeedback('understeer', '⚠️ SPÄT GEBREMST');
    }

    // F1 Team Radio alerts for Ruined Tires & 70%-Wear Cliff (<= 30% tireHealth)
    const onFinalLap = opts.totalLaps < 900 && p.lap >= opts.totalLaps;
    if (opts.pitStopsEnabled && !onFinalLap && p.pitState === 'none' && p.towState === 'none') {
      if (p.tiresRuined && !this.radioRuinedWarned) {
        this.radioRuinedWarned = true;
        this.audio.playRadioBeep();
        this.ui.showBanner('📻 🛞 REIFEN KAPUTT! SPEED-LIMIT & KEIN DRIFT – SOFORT BOX!', 2.6);
      } else if ((p.tireHealth <= (PHYSICS.tireCliffHealth ?? 30) || p.fuel < 25) && !this.radioPitWarned) {
        this.radioPitWarned = true;
        this.audio.playRadioBeep();
        this.ui.showBanner('📻 BOX, BOX! REIFEN >70% ABGEBAUT / TANK NIEDRIG', 2.1);
      } else if (p.tireHealth > 50 && p.fuel > 50) {
        this.radioPitWarned = false;
        this.radioRuinedWarned = false;
      }
    }
    // Team Radio Rival Proximity Alert ("Rivale direkt vor dir!")
    this.rivalAlertCooldown = Math.max(0, (this.rivalAlertCooldown || 0) - dt);
    if (this.sessionMode === 'race' && this.rivalDriverId && this.rivalAlertCooldown <= 0 && p.pitState === 'none') {
      const rivalCar = this.cars.find((c) => c.id === this.rivalDriverId);
      if (rivalCar && rivalCar.position === p.position - 1 && Math.hypot(rivalCar.x - p.x, rivalCar.z - p.z) < 22) {
        this.rivalAlertCooldown = 28;
        this.audio.playRadioBeep();
        this.ui.showBanner(`📻 ⭐ RIVALE (${rivalCar.driver.short}) DIREKT VOR DIR! (+2 Pkt)`, 2.2);
      }
    }
    if (p.towEvent === 'out_of_fuel') {
      this.ui.setPitRequested(false, { silent: true });
      this.audio.playRadioBeep();
      this.ui.showBanner('⛽ TANK LEER! ABSCHLEPPWAGEN UNTERWEGS...', 2.4);
    } else if (p.towEvent === 'hooked') {
      this.audio.playTowHorn();
      this.ui.showBanner('🚛 AM ABSCHLEPPWAGEN → AB ZUM BOXENSTOPP!', 2.6);
    } else if (p.towEvent === 'delivered') {
      const upg = getPlayerUpgradeStats(opts.upgrades, opts.setup);
      const crewScale = Math.max(0.58, upg.pitDuration / PHYSICS.pitStopDuration);
      this.pitMinigame.start(p, crewScale);
      p.pitDuration = this.pitMinigame.computedDuration;
      this.audio.playPitService(p.pitDuration);
    }
    if (p.pitEvent === 'enter') {
      this.ui.setPitRequested(false, { silent: true });
      this.audio.playRadioBeep();
    } else if (p.pitEvent === 'service_start' && p.towEvent !== 'delivered') {
      const upg = getPlayerUpgradeStats(opts.upgrades, opts.setup);
      const crewScale = Math.max(0.58, upg.pitDuration / PHYSICS.pitStopDuration);
      this.pitMinigame.start(p, crewScale);
      p.pitDuration = this.pitMinigame.computedDuration;
      this.audio.playPitService(p.pitDuration);
    } else if (p.pitEvent === 'service_done') {
      this.ui.setPitRequested(false, { silent: true });
      this.pitMinigame.reset();
      this.audio.playPitGo();
      this.audio.triggerPitExitDrop();
      this.radioPitWarned = false;
      this.radioRuinedWarned = false;
      this.ui.triggerPitGoBanner(p.pitDuration, p.tireCompound);
    }

    // Step Interactive F1 Pit-Stop Timing Minigame during active player servicing
    if (p.pitState === 'servicing' && this.pitMinigame.active) {
      const ev = this.pitMinigame.step(dt, p);
      if (ev) {
        this.audio.playPitTimingHit(ev.grade);
        p.pitDuration = Math.max(p.pitTimer + 0.25, this.pitMinigame.computedDuration);
      }
    } else if (this.pitMinigame.active && p.pitState !== 'servicing') {
      this.pitMinigame.reset();
    }

    // Track fastest lap across all cars for Team Radio notification
    for (let i = 0; i < this.cars.length; i++) {
      if (this.cars[i].bestLapTime < this.sessionBestLap && !this.cars[i].isPlayer) {
        this.sessionBestLap = this.cars[i].bestLapTime;
      }
    }

    if (this.sessionMode === 'qualifying' && p.finished && this.state === 'racing') {
      this.state = 'finishing';
      const qTime = Number.isFinite(p.lastLapTime) ? p.lastLapTime : Number.isFinite(p.bestLapTime) ? p.bestLapTime : Math.max(10, p.currentLapTime);
      this.ghostRecorder.finishLap(this.currentTrack.id, qTime);
      if (!this.saveData.bestLaps[this.currentTrack.id] || qTime < this.saveData.bestLaps[this.currentTrack.id]) {
        this.saveData.bestLaps[this.currentTrack.id] = qTime;
        writeSaveData(this.saveData);
      }
      this._finishQualifying(qTime);
      return;
    }

    if (p.lap > this.prevPlayerLap) {
      const prevLap = this.prevPlayerLap;
      this.prevPlayerLap = p.lap;

      if (this.sessionMode === 'qualifying') {
        if (p.lap === 1) {
          this.ghostRecorder.reset();
          this.ui.showBanner('⏱️ ZEIT LÄUFT! ALLES GEBEN!', 1.5);
        }
      } else if (this.sessionMode === 'timetrial') {
        const finishedLapTime = Number.isFinite(p.lastLapTime) ? p.lastLapTime : p.bestLapTime;
        const lastSavedBest = this.saveData.bestLaps[this.currentTrack.id] || Infinity;
        this.ghostRecorder.finishLap(this.currentTrack.id, finishedLapTime);
        if (Number.isFinite(finishedLapTime) && finishedLapTime < lastSavedBest) {
          this.saveData.bestLaps[this.currentTrack.id] = finishedLapTime;
          writeSaveData(this.saveData);
          this.ghostData = loadGhostLap(this.currentTrack.id);
          if (this.ghostData) this.renderer.buildGhostCar(p.driver);
          this.audio.playLapChime(true);
          this.ui.showBanner(`★ NEUER REKORD: ${formatTime(finishedLapTime)} · 👻 GHOST GESPEICHERT!`, 2.4);
        } else {
          this.audio.playLapChime(false);
          this.ui.showBanner(`⏱️ RUNDE ${p.lap} · LETZTE ${formatTime(finishedLapTime)}`, 1.4);
        }
      } else if (!p.finished) {
        const beatFastest = prevLap >= 1 && Number.isFinite(p.lastLapTime) && p.lastLapTime < this.sessionBestLap;
        if (beatFastest) {
          this.sessionBestLap = p.lastLapTime;
          this.audio.playRadioBeep();
          this.audio.triggerCrowdCheer(0.65);
          this.ui.showBanner(`📻 ⚡ SCHNELLSTE RUNDE! (${formatTime(p.lastLapTime)})`, 2.0);
        } else if (p.lap === opts.totalLaps) {
          this.audio.playRadioBeep();
          this.audio.triggerCrowdCheer(0.8);
          this.audio.triggerFinalLapMusic();
          this.ui.showBanner('📻 LETZTE RUNDE! ALLES GEBEN!', 1.9);
        } else {
          this.audio.playLapChime(false);
          this.ui.showBanner(`RUNDE ${p.lap} / ${opts.totalLaps}`, 1.2);
        }
      }
    }

    if (this.sessionMode === 'race' && this.state === 'racing' && p.finished) {
      this.state = 'finishing';
      this.finishCooldown = 1.65;
      this.audio.playLapChime(true);
      this.audio.playFinishFanfare(p.position);
      if (p.position <= 3) this.audio.triggerCrowdCheer(1.2);
      this.ui.showBanner(`🏁 ZIEL! PLATZ P${p.position}`, 2.0);
    }

    if (this.sessionMode === 'race' && this.state === 'finishing') {
      this.finishCooldown -= dt;
      if (this.finishCooldown <= 0) {
        this.audio.setRacingActive(false);
        this.lastResult = this.championship.finalizeRace(
          this.cars,
          this.currentTrack,
          this.raceTime,
          opts.totalLaps,
          this.saveData,
          opts.difficulty,
          this.rivalDriverId
        );
        writeSaveData(this.saveData);
        this.state = 'results';
        this.ui.showResults(this.lastResult, this.currentTrack, this.saveData);
      }
    }
  }

  loop(now) {
    requestAnimationFrame((ts) => this.loop(ts));

    // Clamp frameDt cleanly to 45ms to prevent death-spiral stutter spikes after OS/tab hitches
    const rawDt = (now - this.lastFrameTime) / 1000;
    let frameDt = Math.min(0.045, Math.max(0.001, rawDt));
    this.lastFrameTime = now;

    // Eliminate OS rAF timer micro-jitter on 60Hz, 120Hz (ProMotion) & 144Hz displays -> silky frame pacing!
    if (Math.abs(frameDt - 1 / 60) < 0.0014) frameDt = 1 / 60;
    else if (Math.abs(frameDt - 1 / 120) < 0.0008) frameDt = 1 / 120;
    else if (Math.abs(frameDt - 1 / 144) < 0.0006) frameDt = 1 / 144;

    // Live FPS monitor (updates HUD pill at 2 Hz -> zero overhead!)
    this._fpsFrames++;
    this._fpsAccum += rawDt > 0 && rawDt < 0.5 ? rawDt : frameDt;
    if (this._fpsAccum >= 0.5) {
      this.ui.updateFpsDisplay(this._fpsFrames / this._fpsAccum);
      this._fpsFrames = 0;
      this._fpsAccum = 0;
    }

    // Dynamic Adaptive F1 Action Soundtrack across Menu, Garage, Flyover, Countdown, Racing, Pit, Final Lap & Podium!
    this._musicCtx.cars = this.cars;
    this._musicCtx.wetness = this.weather ? this.weather.wetness || 0 : 0;
    this._musicCtx.isFinalLap = Boolean(
      this.sessionMode === 'race' &&
      this.playerCar &&
      this.playerCar.lap >= (this.getRaceOptions().totalLaps || 5)
    );
    this._musicCtx.countdownStep = this.state === 'countdown' ? this.countdownStep : 0;
    this.audio.updateAmbientMusic(frameDt, this.state, this.playerCar, this._musicCtx);

    if (this.state === 'paused' || this.state === 'results' || this.state === 'podium' || this.state === 'quali_grid') {
      // Static overlay screen -> render once on entry instead of spinning the GPU 120x/sec!
      if (!this._staticScreenRendered) {
        this.renderer.render();
        this._staticScreenRendered = true;
      }
      return;
    }
    this._staticScreenRendered = false;

    if (this.state === 'garage') {
      this.renderer.renderGarageShowroom(frameDt, !this.ui.isGarageDragging);
      return;
    }

    if (this.state === 'flyover') {
      if (!this.flyover.paused && this.currentTrack) {
        const lapDuration = Math.max(22, Math.min(34, (this.currentTrack.totalLength || 1400) / 62));
        this.flyover.u = (this.flyover.u + (frameDt * this.flyover.speedMul) / lapDuration) % 1;
      }
      const liveInfo = this.renderer.renderTrackFlyover(this.currentTrack, this.flyover, frameDt);
      this.ui.updateFlyoverTelemetry(this.currentTrack, this.flyover, liveInfo, frameDt);
      return;
    }

    if (this.state === 'race_intro') {
      this.flyover.introElapsed = (this.flyover.introElapsed || 0) + frameDt;
      const totalDur = this.flyover.introTotalDur || 8.6;
      if (this.flyover.introElapsed >= totalDur) {
        this._beginIntroGridTransition();
        return;
      }
      const shotInfo = this.renderer.renderRaceIntroShowcase(this.currentTrack, this.flyover.introElapsed, frameDt);
      if (shotInfo) {
        this.flyover.u = shotInfo.progress;
      }
      this.ui.updateFlyoverTelemetry(this.currentTrack, this.flyover, shotInfo, frameDt);
      return;
    }

    if (this.state === 'intro_transition') {
      this.flyover.transitionTimer += frameDt;
      const progress = Math.min(1, this.flyover.transitionTimer / Math.max(0.2, this.flyover.transitionDur));
      this.renderer.renderFlyoverToGridTransition(this.currentTrack, progress, frameDt);
      if (progress >= 1) {
        this._beginGridCountdown();
      }
      return;
    }

    if (this.state === 'menu') {
      this.renderer.renderMenuBackdrop(this.currentTrack, frameDt);
      return;
    }

    this.accumulator += frameDt;
    // Snap accumulator cleanly on 60Hz boundary to prevent alternating 0-step / 2-step beat stutter!
    if (Math.abs(this.accumulator - FIXED_DT) < 0.0018) {
      this.accumulator = FIXED_DT;
    }
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < 2) {
      snapshotCarStates(this.cars);
      this.stepSimulation(FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps++;
      if (this.state === 'results' || this.state === 'quali_grid') break;
    }
    if (this.accumulator > FIXED_DT * 1.5) {
      this.accumulator = 0;
    }

    const alpha = Math.max(0, Math.min(1, this.accumulator / FIXED_DT));
    const ghostPose =
      this.ghostData && this.playerCar && this.playerCar.lap >= 1 && (this.sessionMode === 'timetrial' || this.sessionMode === 'qualifying')
        ? sampleGhostPose(this.ghostData, this.playerCar.currentLapTime)
        : null;
    this._renderExtras.weather = this.weather;
    this._renderExtras.rivalDriverId = this.rivalDriverId;
    this._renderExtras.ghostPose = ghostPose;
    this._renderExtras.showRacingLine = this.saveData.settings.dynamicRacingLine !== false;
    this._renderExtras.isFinalLap = this.sessionMode === 'race' && this.playerCar && this.playerCar.lap >= (this.getRaceOptions().totalLaps || 5);
    this.renderer.updateVisuals(this.cars, this.playerCar, this.currentTrack, frameDt, alpha, this._renderExtras);
    this.renderer.render();

    if (this.state === 'racing' || this.state === 'finishing') {
      this.audio.updateContinuous(this.playerCar, this.cars, this.weather);
    }
    if (this.state === 'countdown' || this.state === 'racing' || this.state === 'finishing') {
      this._hudExtras.sessionMode = this.sessionMode;
      this._hudExtras.weather = this.weather;
      this._hudExtras.ghostData = this.ghostData;
      this._hudExtras.pitMinigame = this.pitMinigame.active ? this.pitMinigame.getRenderState() : null;
      this._hudExtras.showCarHud = this.saveData.settings.carHudRings !== false;
      this.ui.updateHUD(this.playerCar, this.cars, this.currentTrack, this.renderer, this._hudExtras, frameDt);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  activeAppRef = new ApexMiniGP();
});
