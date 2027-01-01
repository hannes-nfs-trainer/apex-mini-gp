// UI, HUD, Mini-Map, Multi-Touch (Steer/Gas/Brake/Drift) & Desktop Input controller

import {
  PHYSICS,
  TIRE_COMPOUNDS,
  UPGRADE_DEFS,
  SETUP_PRESETS,
  CAR_COLOR_PRESETS,
  ACCENT_COLOR_PRESETS,
  HELMET_COLOR_PRESETS,
  TIRE_RING_PRESETS,
  HUD_LAYOUT_KEYS,
  sanitizeHudLayout,
  computeCarDisplayRatings,
  formatTime,
  formatMoney
} from './config.js';
import { TRACK_DEFS } from './tracks.js';

const PIT_CARD_RING_CIRCUMFERENCE = 2 * Math.PI * 22;
const ERS_RING_CIRCUMFERENCE = 2 * Math.PI * 21;

const SETUP_SLIDER_DEFS = [
  { key: 'downforce',  icon: '🪽', title: 'Flügel & Abtrieb',  left: 'Top-Speed (Monza)',    right: 'Kurven-Grip (Monaco)' },
  { key: 'gearRatio',  icon: '⚙️', title: 'Getriebe-Übersetzung', left: 'Kurz (Antritt)',    right: 'Lang (Endtempo)' },
  { key: 'brakeBias',  icon: '🛑', title: 'Bremsbalance',      left: 'Heck (Agiles Drehen)', right: 'Front (Stabil)' },
  { key: 'suspension', icon: '🛞', title: 'Fahrwerk-Balance',  left: 'Weich (Drift-Flow)',   right: 'Straff (Präzision)' }
];

export class UIController {
  constructor(callbacks) {
    this.cb = callbacks;

    this.input = { left: false, right: false, gas: false, brake: false, reverse: false, drift: false, boost: false };
    this.keyState = { left: false, right: false, gas: false, brake: false, drift: false, boost: false };
    this.touchState = {
      steerPointerId: null,
      steerValue: 0,       // Continuous analog -1..+1
      gasPointerId: null,
      brakePointerId: null,
      brakeStartY: 0,
      brakeDownTime: 0,
      brakeSlideDrift: false,
      tapDriftLatch: false,
      boostPointerId: null
    };
    this.autoGas = true;
    this.countdownLaunchMode = false;
    this._ignoreGasPointerId = null;
    this.pitStopsEnabled = true;
    this.pitRequested = false;
    this._pitAllowed = true;
    this._pitGoTimer = 0;
    this._pitGoLabel = 'GO!';
    this._lightsVisible = false;
    this._launchVisible = false;
    this.launchResultTimer = 0;
    this._touchScale = 1;
    this.hudLayout = null;
    this._hudEditorOpen = false;
    this._hudEditorReturnScreen = 'menu';
    this._hudEditorDraft = null;
    this._hudEditorDrag = null;
    this.totalLaps = 5;
    this._pitMinigameActive = false;
    this._carFeedbackText = '';
    this._carFeedbackKind = '';
    this._carFeedbackTimer = 0;
    this._trackSvgCache = new Map();
    this._trackGeomCache = new Map();
    this._previewTrackId = null;
    this.lastPlayerSpeed = 0;
    this.trackFilter = 'all';
    this.playMode = 'race'; // 'race' | 'timetrial'
    this._lastSaveData = null;
    this.activeMenuTab = 'race'; // 'race' | 'settings'
    this.activeGarageTab = 'upgrades';
    this.flyoverActive = false;
    this.flyoverIsRaceIntro = false;
    this._isScrubbingFlyover = false;
    this._flyCache = {};
    this._flyHudAccum = 1;
    this.isGarageDragging = false;
    this._garageDragPointerId = null;
    this._garageLastX = 0;

    this.els = {
      menuOverlay: document.getElementById('menu-overlay'),
      menuNavBtns: Array.from(document.querySelectorAll('#menu-nav .menu-nav-btn')),
      menuTabRace: document.getElementById('menu-tab-race'),
      menuTabSettings: document.getElementById('menu-tab-settings'),
      btnQuickSettings: document.getElementById('btn-quick-settings'),
      quickSetupSummary: document.getElementById('quick-setup-summary'),
      btnSettingsDone: document.getElementById('btn-settings-done'),
      trackPicker: document.getElementById('track-picker'),
      trackFilters: Array.from(document.querySelectorAll('#track-filters .filter-pill')),
      modeSwitchPills: Array.from(document.querySelectorAll('#track-mode-switch .mode-pill')),
      segCompound: Array.from(document.querySelectorAll('#seg-compound .seg-btn')),
      toggleQualifying: document.getElementById('toggle-qualifying'),
      pillQualifying: document.getElementById('pill-qualifying'),
      toggleWeather: document.getElementById('toggle-weather'),
      pillWeather: document.getElementById('pill-weather'),
      champSub: document.getElementById('champ-sub'),
      miniChampSub: document.getElementById('mini-champ-sub'),
      menuMoney: document.getElementById('menu-money'),
      btnInstallApp: document.getElementById('btn-install-app'),
      installOverlay: document.getElementById('install-overlay'),
      btnInstallClose: document.getElementById('btn-install-close'),
      btnMenuSound: document.getElementById('btn-menu-sound'),
      soundModalOverlay: document.getElementById('sound-modal-overlay'),
      btnSoundModalClose: document.getElementById('btn-sound-modal-close'),
      btnModalSoundToggle: document.getElementById('btn-modal-sound-toggle'),
      pillModalSound: document.getElementById('pill-modal-sound'),
      btnModalSoundReset: document.getElementById('btn-modal-sound-reset'),
      modalMixerSliders: document.getElementById('modal-mixer-sliders'),
      trackPreviewOverlay: document.getElementById('track-preview-overlay'),
      tpMapStage: document.getElementById('tp-map-stage'),
      tpLegBranch: document.getElementById('tp-leg-branch'),
      tpKicker: document.getElementById('tp-kicker'),
      tpTitle: document.getElementById('tp-title'),
      tpSub: document.getElementById('tp-sub'),
      tpStatLen: document.getElementById('tp-stat-len'),
      tpStatElev: document.getElementById('tp-stat-elev'),
      tpStatRoutes: document.getElementById('tp-stat-routes'),
      tpStatBest: document.getElementById('tp-stat-best'),
      btnTpCancel: document.getElementById('btn-tp-cancel'),
      btnTpStart: document.getElementById('btn-tp-start'),
      btnOpenGarage: document.getElementById('btn-open-garage'),
      statGold: document.getElementById('stat-gold'),
      statSilver: document.getElementById('stat-silver'),
      statBronze: document.getElementById('stat-bronze'),
      btnChampionship: document.getElementById('btn-championship'),
      btnMiniChampionship: document.getElementById('btn-mini-championship'),
      segLaps: Array.from(document.querySelectorAll('#seg-laps .seg-btn')),
      segDiff: Array.from(document.querySelectorAll('#seg-diff .seg-btn')),
      toggleDriftmode: document.getElementById('toggle-driftmode'),
      pillDriftmode: document.getElementById('pill-driftmode'),
      togglePitstops: document.getElementById('toggle-pitstops'),
      pillPitstops: document.getElementById('pill-pitstops'),
      toggleAutogas: document.getElementById('toggle-autogas'),
      pillAutogas: document.getElementById('pill-autogas'),
      toggleRacingline: document.getElementById('toggle-racingline'),
      pillRacingline: document.getElementById('pill-racingline'),
      toggleCarhud: document.getElementById('toggle-carhud'),
      pillCarhud: document.getElementById('pill-carhud'),
      toggleSound: document.getElementById('toggle-sound'),
      pillSound: document.getElementById('pill-sound'),
      btnSoundReset: document.getElementById('btn-sound-reset'),
      menuMixerSliders: document.getElementById('menu-mixer-sliders'),
      sliderSteerSens: document.getElementById('slider-steer-sens'),
      valSteerSens: document.getElementById('val-steer-sens'),
      pauseSteerSens: document.getElementById('pause-steer-sens'),
      valPauseSteerSens: document.getElementById('val-pause-steer-sens'),
      sliderTouchSize: document.getElementById('slider-touch-size'),
      valTouchSize: document.getElementById('val-touch-size'),
      pauseTouchSize: document.getElementById('pause-touch-size'),
      valPauseTouchSize: document.getElementById('val-pause-touch-size'),
      segTouchSize: Array.from(document.querySelectorAll('#seg-touch-size .seg-btn, #pause-seg-touch-size .seg-btn')),
      touchSizePreview: document.getElementById('touch-size-preview'),
      sliderCamDist: document.getElementById('slider-cam-dist'),
      valCamDist: document.getElementById('val-cam-dist'),
      pauseCamDist: document.getElementById('pause-cam-dist'),
      valPauseCamDist: document.getElementById('val-pause-cam-dist'),
      segCamDist: Array.from(document.querySelectorAll('#seg-cam-dist .seg-btn')),
      btnPauseDriftmode: document.getElementById('btn-pause-driftmode'),
      pillPauseDriftmode: document.getElementById('pill-pause-driftmode'),
      btnPauseAutogas: document.getElementById('btn-pause-autogas'),
      pillPauseAutogas: document.getElementById('pill-pause-autogas'),
      btnPauseRacingline: document.getElementById('btn-pause-racingline'),
      pillPauseRacingline: document.getElementById('pill-pause-racingline'),
      soundSliders: {
        masterVolume: {
          menu: document.getElementById('slider-vol-master'),
          menuVal: document.getElementById('val-vol-master'),
          pause: document.getElementById('pause-vol-master'),
          pauseVal: document.getElementById('val-pause-master'),
          modal: document.getElementById('modal-vol-master'),
          modalVal: document.getElementById('val-modal-master'),
          preview: 'master'
        },
        musicVolume: {
          menu: document.getElementById('slider-vol-music'),
          menuVal: document.getElementById('val-vol-music'),
          pause: document.getElementById('pause-vol-music'),
          pauseVal: document.getElementById('val-pause-music'),
          modal: document.getElementById('modal-vol-music'),
          modalVal: document.getElementById('val-modal-music'),
          preview: null
        },
        engineVolume: {
          menu: document.getElementById('slider-vol-engine'),
          menuVal: document.getElementById('val-vol-engine'),
          pause: document.getElementById('pause-vol-engine'),
          pauseVal: document.getElementById('val-pause-engine'),
          modal: document.getElementById('modal-vol-engine'),
          modalVal: document.getElementById('val-modal-engine'),
          preview: 'engine'
        },
        tiresVolume: {
          menu: document.getElementById('slider-vol-tires'),
          menuVal: document.getElementById('val-vol-tires'),
          pause: document.getElementById('pause-vol-tires'),
          pauseVal: document.getElementById('val-pause-tires'),
          modal: document.getElementById('modal-vol-tires'),
          modalVal: document.getElementById('val-modal-tires'),
          preview: 'tires'
        },
        sfxVolume: {
          menu: document.getElementById('slider-vol-sfx'),
          menuVal: document.getElementById('val-vol-sfx'),
          pause: document.getElementById('pause-vol-sfx'),
          pauseVal: document.getElementById('val-pause-sfx'),
          modal: document.getElementById('modal-vol-sfx'),
          modalVal: document.getElementById('val-modal-sfx'),
          preview: 'sfx'
        }
      },
      btnPauseSoundToggle: document.getElementById('btn-pause-sound-toggle'),
      pillPauseSound: document.getElementById('pill-pause-sound'),
      pauseMixerSliders: document.getElementById('pause-mixer-sliders'),

      hud: document.getElementById('hud'),
      hudPos: document.getElementById('hud-pos'),
      hudLap: document.getElementById('hud-lap'),
      hudStopPill: document.getElementById('hud-stop-pill'),
      hudStops: document.getElementById('hud-stops'),
      hudTrackShort: document.getElementById('hud-track-short'),
      hudLapTime: document.getElementById('hud-laptime'),
      hudGap: document.getElementById('hud-gap'),
      hudWeatherPill: document.getElementById('hud-weather-pill'),
      hudWeatherVal: document.getElementById('hud-weather-val'),
      hudDamagePill: document.getElementById('hud-damage-pill'),
      hudDamageVal: document.getElementById('hud-damage-val'),
      hudSpeed: document.getElementById('hud-speed'),
      hudCompTag: document.getElementById('hud-comp-tag'),
      hudTirePct: document.getElementById('hud-tire-pct'),
      hudTireBar: document.getElementById('hud-tire-bar'),
      hudTireBurn: document.getElementById('hud-tire-burn'),
      hudFuelPct: document.getElementById('hud-fuel-pct'),
      hudFuelBar: document.getElementById('hud-fuel-bar'),
      hudFuelBurn: document.getElementById('hud-fuel-burn'),
      gaugeTiresWrap: document.getElementById('gauge-tires-wrap'),
      gaugeFuelWrap: document.getElementById('gauge-fuel-wrap'),
      gaugeDrsWrap: document.getElementById('gauge-drs-wrap'),
      hudDrsLabel: document.getElementById('hud-drs-label'),
      hudDrsPct: document.getElementById('hud-drs-pct'),
      hudDrsBar: document.getElementById('hud-drs-bar'),
      hudDriftBadge: document.getElementById('hud-drift-badge'),
      hudPitAlert: document.getElementById('hud-pit-alert'),
      hudFps: document.getElementById('hud-fps'),

      startGantryCard: document.getElementById('start-gantry-card'),
      startLights: document.getElementById('start-lights'),
      lightDots: Array.from(document.querySelectorAll('#start-lights .light-dot')),
      launchBarWrap: document.getElementById('launch-bar-wrap'),
      launchLabel: document.getElementById('launch-label'),
      launchFill: document.getElementById('launch-fill'),
      launchNeedle: document.getElementById('launch-needle'),
      launchSub: document.getElementById('launch-sub'),
      launchPips: [
        document.getElementById('launch-pip-0'),
        document.getElementById('launch-pip-1'),
        document.getElementById('launch-pip-2')
      ],
      launchResultPill: document.getElementById('launch-result-pill'),
      launchResultTitle: document.getElementById('launch-result-title'),
      launchResultSub: document.getElementById('launch-result-sub'),
      raceBanner: document.getElementById('race-banner'),

      pitHudCard: document.getElementById('pit-hud-card'),
      pitCardRingArc: document.getElementById('pit-card-ring-arc'),
      pitCardTime: document.getElementById('pit-card-time'),
      pitCardStatus: document.getElementById('pit-card-status'),
      pitCardTiming: document.getElementById('pit-card-timing'),
      pitCompBtns: Array.from(document.querySelectorAll('#pit-comp-btns .pit-comp-btn')),

      carMiniHud: document.getElementById('car-mini-hud'),
      carMiniFeedback: document.getElementById('car-mini-feedback'),
      carMiniTireRow: document.getElementById('car-mini-tire-row'),
      carMiniComp: document.getElementById('car-mini-comp'),
      carMiniTireFill: document.getElementById('car-mini-tire-fill'),
      carMiniErsRow: document.getElementById('car-mini-ers-row'),
      carMiniErsFill: document.getElementById('car-mini-ers-fill'),

      pitMgPipsWrap: document.getElementById('pit-mg-pips'),
      pitMgPips: [
        document.getElementById('pit-mg-pip-0'),
        document.getElementById('pit-mg-pip-1')
      ],
      pitMgGood: document.getElementById('pit-mg-good'),
      pitMgSweet: document.getElementById('pit-mg-sweet'),
      pitMgCursor: document.getElementById('pit-mg-cursor'),
      btnPitMgTap: document.getElementById('btn-pit-mg-tap'),

      minimapCanvas: document.getElementById('minimap-canvas'),
      btnHudLine: document.getElementById('btn-hud-line'),
      btnHudMute: document.getElementById('btn-hud-mute'),
      btnHudPause: document.getElementById('btn-hud-pause'),

      touchSteerPad: document.getElementById('touch-steer-pad'),
      touchSteerRail: document.getElementById('touch-steer-rail'),
      touchSteerKnob: document.getElementById('touch-steer-knob'),
      touchSteerFill: document.getElementById('touch-steer-fill'),
      touchGasBtn: document.getElementById('touch-gas-btn'),
      touchGasDot: document.getElementById('touch-gas-dot'),
      touchBrakeBtn: document.getElementById('touch-brake-btn'),
      touchBoostBtn: document.getElementById('touch-boost-btn'),
      touchErsRing: document.getElementById('touch-ers-ring'),
      touchPitBtn: document.getElementById('touch-pit-btn'),
      touchPitCode: document.getElementById('touch-pit-code'),
      touchPitState: document.getElementById('touch-pit-state'),
      safeAreaProbe: document.getElementById('safe-area-probe'),

      btnOpenHudEditorMenu: document.getElementById('btn-open-hud-editor-menu'),
      btnOpenHudEditorPause: document.getElementById('btn-open-hud-editor-pause'),
      hudEditorOverlay: document.getElementById('hud-editor-overlay'),
      hudEditorStage: document.getElementById('hud-editor-stage'),
      btnHudEdReset: document.getElementById('btn-hud-ed-reset'),
      btnHudEdCancel: document.getElementById('btn-hud-ed-cancel'),
      btnHudEdSave: document.getElementById('btn-hud-ed-save'),
      hudEditorItems: {
        steer: document.getElementById('hud-ed-steer'),
        brake: document.getElementById('hud-ed-brake'),
        gas: document.getElementById('hud-ed-gas'),
        boost: document.getElementById('hud-ed-boost'),
        pit: document.getElementById('hud-ed-pit')
      },
      hudLiveItems: {
        steer: document.getElementById('touch-steer-pad'),
        brake: document.getElementById('touch-brake-btn'),
        gas: document.getElementById('touch-gas-btn'),
        boost: document.getElementById('touch-boost-btn'),
        pit: document.getElementById('touch-pit-btn')
      },

      qualiGridOverlay: document.getElementById('quali-grid-overlay'),
      qualiGridKicker: document.getElementById('quali-grid-kicker'),
      qualiGridTitle: document.getElementById('quali-grid-title'),
      qualiGridChip: document.getElementById('quali-grid-chip'),
      qualiGridTbody: document.getElementById('quali-grid-tbody'),
      btnQualiMenu: document.getElementById('btn-quali-menu'),
      btnQualiStartRace: document.getElementById('btn-quali-start-race'),

      pauseOverlay: document.getElementById('pause-overlay'),
      pauseSubtitle: document.getElementById('pause-subtitle'),
      btnResume: document.getElementById('btn-resume'),
      btnRestart: document.getElementById('btn-restart'),
      btnQuitMenu: document.getElementById('btn-quit-menu'),

      resultsOverlay: document.getElementById('results-overlay'),
      resultsKicker: document.getElementById('results-kicker'),
      resultsTitle: document.getElementById('results-title'),
      resultsPrizeChip: document.getElementById('results-prize-chip'),
      resultsFlChip: document.getElementById('results-fl-chip'),
      resultsTbody: document.getElementById('results-tbody'),
      thTotalPts: document.getElementById('th-total-pts'),
      btnResultsMenu: document.getElementById('btn-results-menu'),
      btnResultsGarage: document.getElementById('btn-results-garage'),
      btnResultsNext: document.getElementById('btn-results-next'),

      garageOverlay: document.getElementById('garage-overlay'),
      garageStage: document.getElementById('garage-stage'),
      garageCarNum: document.getElementById('garage-car-num'),
      garageCarName: document.getElementById('garage-car-name'),
      garageMoney: document.getElementById('garage-money'),
      garageTabs: Array.from(document.querySelectorAll('#garage-tabs .garage-tab')),
      garageTabBodies: {
        upgrades: document.getElementById('garage-tab-upgrades'),
        balance: document.getElementById('garage-tab-balance'),
        custom: document.getElementById('garage-tab-custom')
      },
      garageGrid: document.getElementById('garage-grid'),
      setupPresets: document.getElementById('setup-presets'),
      setupSliders: document.getElementById('setup-sliders'),
      customNameInput: document.getElementById('custom-name-input'),
      customNumberInput: document.getElementById('custom-number-input'),
      customColorNative: document.getElementById('custom-color-native'),
      swatchesCarColor: document.getElementById('swatches-car-color'),
      swatchesAccent: document.getElementById('swatches-accent'),
      swatchesHelmet: document.getElementById('swatches-helmet'),
      swatchesTireRing: document.getElementById('swatches-tirering'),
      btnResetCustom: document.getElementById('btn-reset-custom'),
      statBars: {
        speed: document.getElementById('stat-bar-speed'),
        accel: document.getElementById('stat-bar-accel'),
        grip: document.getElementById('stat-bar-grip'),
        braking: document.getElementById('stat-bar-braking'),
        endurance: document.getElementById('stat-bar-endurance')
      },
      statVals: {
        speed: document.getElementById('stat-val-speed'),
        accel: document.getElementById('stat-val-accel'),
        grip: document.getElementById('stat-val-grip'),
        braking: document.getElementById('stat-val-braking'),
        endurance: document.getElementById('stat-val-endurance')
      },
      btnGarageClose: document.getElementById('btn-garage-close'),

      podiumOverlay: document.getElementById('podium-overlay'),
      podiumHeadline: document.getElementById('podium-headline'),
      podiumStage: document.getElementById('podium-stage'),
      podiumPlayerSummary: document.getElementById('podium-player-summary'),
      btnPodiumMenu: document.getElementById('btn-podium-menu'),
      btnPodiumReplay: document.getElementById('btn-podium-replay'),

      flyoverOverlay: document.getElementById('flyover-overlay'),
      flyoverInfoCard: document.querySelector('#flyover-overlay .flyover-info-card'),
      flyoverLiveText: document.getElementById('flyover-live-text'),
      flyoverCounter: document.getElementById('flyover-counter'),
      flyoverBranchPill: document.getElementById('flyover-branch-pill'),
      flyoverTitle: document.getElementById('flyover-title'),
      flyoverSub: document.getElementById('flyover-sub'),
      flyoverSector: document.getElementById('flyover-sector'),
      flyoverPct: document.getElementById('flyover-pct'),
      flyoverLen: document.getElementById('flyover-len'),
      flyoverAlt: document.getElementById('flyover-alt'),
      btnFlyoverPrev: document.getElementById('btn-flyover-prev'),
      btnFlyoverNext: document.getElementById('btn-flyover-next'),
      btnFlyoverClose: document.getElementById('btn-flyover-close'),
      flyoverScrubber: document.getElementById('flyover-scrubber'),
      btnFlyoverPlay: document.getElementById('btn-flyover-play'),
      btnFlyoverSpeed: document.getElementById('btn-flyover-speed'),
      btnFlyoverBranch: document.getElementById('btn-flyover-branch'),
      flyoverCamPills: Array.from(document.querySelectorAll('#flyover-cam-pills .fly-cam-pill')),
      btnFlyoverDrive: document.getElementById('btn-flyover-drive'),
      flyoverIntroFill: document.getElementById('flyover-intro-fill'),
      btnFlyoverIntroCam: document.getElementById('btn-flyover-intro-cam'),
      btnFlyoverIntroSkip: document.getElementById('btn-flyover-intro-skip')
    };

    this.minimapCtx = this.els.minimapCanvas.getContext('2d');
    this._minimapStaticCanvas = document.createElement('canvas');
    this._minimapStaticCanvas.width = this.els.minimapCanvas.width;
    this._minimapStaticCanvas.height = this.els.minimapCanvas.height;
    this._minimapStaticCtx = this._minimapStaticCanvas.getContext('2d');
    this._minimapTrackId = null;
    this._minimapScale = 1;
    this._minimapOx = 0;
    this._minimapOy = 0;
    this._hudAccum = 1; // Force immediate render on first frame
    this._hudCache = {};
    this.bannerTimer = 0;

    this._bindMenuEvents();
    this._bindPwaInstall();
    this._bindTouchControls();
    this._bindKeyboardControls();
    this._bindHudLayoutEditor();
    this.applyHudLayout();
  }

  _bindPwaInstall() {
    const btn = this.els.btnInstallApp;
    const overlay = this.els.installOverlay;
    const closeBtn = this.els.btnInstallClose;
    if (!btn) return;

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    if (isStandalone) {
      btn.classList.add('hidden');
      return;
    }

    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    let deferredPrompt = null;

    if (isIOS) {
      btn.classList.remove('hidden');
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      btn.classList.remove('hidden');
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      btn.classList.add('hidden');
      if (overlay) overlay.classList.add('hidden');
    });

    btn.addEventListener('click', async () => {
      this.cb.onUnlockAudio();
      if (deferredPrompt) {
        deferredPrompt.prompt();
        try { await deferredPrompt.userChoice; } catch {}
        deferredPrompt = null;
        return;
      }
      if (overlay) overlay.classList.remove('hidden');
    });

    if (closeBtn && overlay) {
      closeBtn.addEventListener('click', () => overlay.classList.add('hidden'));
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.classList.add('hidden');
      });
    }
  }

  _bindMenuEvents() {
    this.els.menuNavBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.setMenuTab(btn.dataset.menutab || 'race');
      });
    });

    if (this.els.btnQuickSettings) {
      this.els.btnQuickSettings.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.setMenuTab('settings');
      });
    }

    if (this.els.btnSettingsDone) {
      this.els.btnSettingsDone.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.setMenuTab('race');
      });
    }

    this.els.btnChampionship.addEventListener('click', () => {
      this.cb.onUnlockAudio();
      this.cb.onStartChampionship('world');
    });

    this.els.btnMiniChampionship.addEventListener('click', () => {
      this.cb.onUnlockAudio();
      this.cb.onStartChampionship('mini');
    });

    this.els.trackFilters.forEach((pill) => {
      pill.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.trackFilter = pill.dataset.filter || 'all';
        this.els.trackFilters.forEach((b) => b.classList.toggle('active', b === pill));
        if (this._lastSaveData) this._renderTrackCards(this._lastSaveData);
      });
    });

    this.els.modeSwitchPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.playMode = pill.dataset.playmode || 'race';
        this.els.modeSwitchPills.forEach((b) => b.classList.toggle('active', b === pill));
        if (this._lastSaveData) this._renderTrackCards(this._lastSaveData);
      });
    });

    this.els.segCompound.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.cb.onSetSetting('startCompound', btn.dataset.compound);
      });
    });

    if (this.els.toggleQualifying) {
      this.els.toggleQualifying.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.cb.onToggleSetting('qualifyingEnabled');
      });
    }

    if (this.els.toggleWeather) {
      this.els.toggleWeather.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.cb.onToggleSetting('dynamicWeather');
      });
    }

    this.els.pitCompBtns.forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.cb.onUnlockAudio();
        if (this.cb.onSelectPitCompound) this.cb.onSelectPitCompound(btn.dataset.pitcomp);
      }, { passive: false });
    });

    this.els.segLaps.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.cb.onSetSetting('totalLaps', Number(btn.dataset.laps));
      });
    });

    this.els.segDiff.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.cb.onSetSetting('difficulty', btn.dataset.diff);
      });
    });

    this.els.toggleDriftmode.addEventListener('click', () => {
      this.cb.onUnlockAudio();
      this.cb.onToggleHandlingMode();
    });

    if (this.els.btnPauseDriftmode) {
      this.els.btnPauseDriftmode.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.cb.onToggleHandlingMode();
      });
    }

    this.els.togglePitstops.addEventListener('click', () => {
      this.cb.onUnlockAudio();
      this.cb.onToggleSetting('pitStopsEnabled');
    });

    this.els.toggleAutogas.addEventListener('click', () => {
      this.cb.onUnlockAudio();
      this.cb.onToggleSetting('autoGas');
    });

    if (this.els.btnPauseAutogas) {
      this.els.btnPauseAutogas.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.cb.onToggleSetting('autoGas');
      });
    }

    if (this.els.toggleRacingline) {
      this.els.toggleRacingline.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.cb.onToggleSetting('dynamicRacingLine');
      });
    }
    if (this.els.btnPauseRacingline) {
      this.els.btnPauseRacingline.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.cb.onToggleSetting('dynamicRacingLine');
      });
    }
    if (this.els.btnHudLine) {
      this.els.btnHudLine.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        if (this.cb.onToggleRacingLine) this.cb.onToggleRacingLine();
        else this.cb.onToggleSetting('dynamicRacingLine');
      });
    }
    if (this.els.toggleCarhud) {
      this.els.toggleCarhud.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.cb.onToggleSetting('carHudRings');
      });
    }

    // Pit-Stop Timing Strip instant pointerdown handler (zero 300ms click delay on mobile!)
    const triggerPitTap = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.cb.onUnlockAudio();
      if (this.cb.onPitTimingTap) this.cb.onPitTimingTap();
    };
    if (this.els.pitCardTiming) {
      this.els.pitCardTiming.addEventListener('pointerdown', triggerPitTap, { passive: false });
    }
    if (this.els.btnPitMgTap) {
      this.els.btnPitMgTap.addEventListener('pointerdown', triggerPitTap, { passive: false });
    }

    // Open HUD Layout Editor from Settings or Pause Menu
    if (this.els.btnOpenHudEditorMenu) {
      this.els.btnOpenHudEditorMenu.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.openHudEditor('menu');
      });
    }
    if (this.els.btnOpenHudEditorPause) {
      this.els.btnOpenHudEditorPause.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.openHudEditor('pause');
      });
    }

    // Qualifying Starting Grid buttons
    if (this.els.btnQualiMenu) {
      this.els.btnQualiMenu.addEventListener('click', () => this.cb.onReturnToMenu());
    }
    if (this.els.btnQualiStartRace) {
      this.els.btnQualiStartRace.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        if (this.cb.onStartRaceFromQuali) this.cb.onStartRaceFromQuali();
      });
    }

    this.els.toggleSound.addEventListener('click', () => {
      this.cb.onUnlockAudio();
      this.cb.onToggleSetting('soundEnabled');
    });

    if (this.els.btnPauseSoundToggle) {
      this.els.btnPauseSoundToggle.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.cb.onToggleSetting('soundEnabled');
      });
    }

    if (this.els.btnModalSoundToggle) {
      this.els.btnModalSoundToggle.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.cb.onToggleSetting('soundEnabled');
      });
    }

    if (this.els.btnSoundReset) {
      this.els.btnSoundReset.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        if (this.cb.onResetSoundSettings) this.cb.onResetSoundSettings();
      });
    }

    if (this.els.btnModalSoundReset) {
      this.els.btnModalSoundReset.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        if (this.cb.onResetSoundSettings) this.cb.onResetSoundSettings();
      });
    }

    if (this.els.btnMenuSound && this.els.soundModalOverlay) {
      this.els.btnMenuSound.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.els.soundModalOverlay.classList.remove('hidden');
      });
      if (this.els.btnSoundModalClose) {
        this.els.btnSoundModalClose.addEventListener('click', () => {
          this.els.soundModalOverlay.classList.add('hidden');
        });
      }
      this.els.soundModalOverlay.addEventListener('click', (e) => {
        if (e.target === this.els.soundModalOverlay) {
          this.els.soundModalOverlay.classList.add('hidden');
        }
      });
    }

    // Pre-Race Track Map Preview Modal (confirm before launching track)
    if (this.els.trackPreviewOverlay) {
      if (this.els.btnTpCancel) {
        this.els.btnTpCancel.addEventListener('click', () => this.closeTrackPreview());
      }
      if (this.els.btnTpStart) {
        this.els.btnTpStart.addEventListener('click', () => this._confirmTrackPreview());
      }
      this.els.trackPreviewOverlay.addEventListener('click', (e) => {
        if (e.target === this.els.trackPreviewOverlay) this.closeTrackPreview();
      });
    }

    // Steering Sensitivity slider (40%..130%, synced live between Options Menu & Pause Overlay)
    const bindSteerSens = (el) => {
      if (!el) return;
      el.addEventListener('input', (e) => {
        const val = Math.max(40, Math.min(130, parseInt(e.target.value, 10) || 100));
        this.cb.onSetSetting('steerSensitivity', val);
      });
    };
    bindSteerSens(this.els.sliderSteerSens);
    bindSteerSens(this.els.pauseSteerSens);

    // Mobile Touch Button Size sliders + S/M/L/XL presets (70%..145%, live-synced between Options & Pause!)
    const bindTouchSize = (el) => {
      if (!el) return;
      el.addEventListener('input', (e) => {
        const val = Math.max(70, Math.min(145, parseInt(e.target.value, 10) || 100));
        this.cb.onSetSetting('touchButtonSize', val);
      });
    };
    bindTouchSize(this.els.sliderTouchSize);
    bindTouchSize(this.els.pauseTouchSize);
    this.els.segTouchSize.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        const val = Math.max(70, Math.min(145, parseInt(btn.dataset.touchsize, 10) || 100));
        this.cb.onSetSetting('touchButtonSize', val);
      });
    });

    // Camera Distance / Zoom sliders + quick presets (55%..135%, live 3D update in Pause!)
    const bindCamDist = (el) => {
      if (!el) return;
      el.addEventListener('input', (e) => {
        const val = Math.max(55, Math.min(135, parseInt(e.target.value, 10) || 100));
        this.cb.onSetSetting('cameraDistance', val);
      });
    };
    bindCamDist(this.els.sliderCamDist);
    bindCamDist(this.els.pauseCamDist);
    this.els.segCamDist.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        const val = Math.max(55, Math.min(135, parseInt(btn.dataset.camdist, 10) || 100));
        this.cb.onSetSetting('cameraDistance', val);
      });
    });

    // Granular Sound Mixer Sliders (both Options Menu & Pause Overlay stay live-synced!)
    Object.entries(this.els.soundSliders).forEach(([settingKey, refs]) => {
      const bindSlider = (el) => {
        if (!el) return;
        el.addEventListener('input', (e) => {
          this.cb.onUnlockAudio();
          const val = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
          this.cb.onSetSetting(settingKey, val, null);
        });
        // Play subtle channel test preview on release (change) so dragging feels crisp & quiet
        el.addEventListener('change', (e) => {
          this.cb.onUnlockAudio();
          const val = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
          this.cb.onSetSetting(settingKey, val, val > 0 ? refs.preview : null);
        });
      };
      bindSlider(refs.menu);
      bindSlider(refs.pause);
      bindSlider(refs.modal);
    });

    this.els.btnHudMute.addEventListener('click', () => {
      this.cb.onUnlockAudio();
      this.cb.onToggleSetting('soundEnabled');
    });

    this.els.btnHudPause.addEventListener('click', () => this.cb.onTogglePause());
    this.els.btnResume.addEventListener('click', () => this.cb.onTogglePause());
    this.els.btnRestart.addEventListener('click', () => this.cb.onRestartRace());
    this.els.btnQuitMenu.addEventListener('click', () => this.cb.onReturnToMenu());
    this.els.btnResultsMenu.addEventListener('click', () => this.cb.onReturnToMenu());
    this.els.btnResultsGarage.addEventListener('click', () => {
      this.cb.onUnlockAudio();
      this.cb.onOpenGarage('results');
    });
    this.els.btnResultsNext.addEventListener('click', () => this.cb.onResultsNext());
    this.els.btnOpenGarage.addEventListener('click', () => {
      this.cb.onUnlockAudio();
      this.cb.onOpenGarage('menu');
    });
    if (this.els.btnMenuGarageCta) {
      this.els.btnMenuGarageCta.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.cb.onOpenGarage('menu');
      });
    }
    this.els.btnGarageClose.addEventListener('click', () => this.cb.onCloseGarage());
    this.els.btnPodiumMenu.addEventListener('click', () => this.cb.onReturnToMenu());
    this.els.btnPodiumReplay.addEventListener('click', () => this.cb.onStartChampionship('world'));

    // Track Camera Flyover controls
    if (this.els.btnFlyoverPrev) {
      this.els.btnFlyoverPrev.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        if (this.cb.onStepFlyoverTrack) this.cb.onStepFlyoverTrack(-1);
      });
    }
    if (this.els.btnFlyoverNext) {
      this.els.btnFlyoverNext.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        if (this.cb.onStepFlyoverTrack) this.cb.onStepFlyoverTrack(1);
      });
    }
    if (this.els.btnFlyoverClose) {
      this.els.btnFlyoverClose.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        if (this.cb.onCloseFlyover) this.cb.onCloseFlyover();
      });
    }
    if (this.els.btnFlyoverPlay) {
      this.els.btnFlyoverPlay.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        if (this.cb.onToggleFlyoverPause) this.cb.onToggleFlyoverPause();
      });
    }
    if (this.els.btnFlyoverSpeed) {
      this.els.btnFlyoverSpeed.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        if (this.cb.onCycleFlyoverSpeed) this.cb.onCycleFlyoverSpeed();
      });
    }
    if (this.els.btnFlyoverBranch) {
      this.els.btnFlyoverBranch.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        if (this.cb.onToggleFlyoverBranch) this.cb.onToggleFlyoverBranch();
      });
    }
    if (this.els.flyoverCamPills && this.els.flyoverCamPills.length > 0) {
      this.els.flyoverCamPills.forEach((pill) => {
        pill.addEventListener('click', () => {
          this.cb.onUnlockAudio();
          if (this.cb.onSetFlyoverCameraMode) this.cb.onSetFlyoverCameraMode(pill.dataset.cam || 'heli');
        });
      });
    }
    if (this.els.btnFlyoverDrive) {
      this.els.btnFlyoverDrive.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        if (this.cb.onDriveFromFlyover) this.cb.onDriveFromFlyover();
      });
    }
    if (this.els.btnFlyoverIntroSkip) {
      this.els.btnFlyoverIntroSkip.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        if (this.cb.onSkipRaceIntro) this.cb.onSkipRaceIntro();
      });
    }
    if (this.els.btnFlyoverIntroCam) {
      this.els.btnFlyoverIntroCam.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        if (this.cb.onCycleFlyoverCameraMode) this.cb.onCycleFlyoverCameraMode();
      });
    }
    if (this.els.flyoverScrubber) {
      this.els.flyoverScrubber.addEventListener('pointerdown', () => {
        this._isScrubbingFlyover = true;
      });
      const endScrub = () => {
        this._isScrubbingFlyover = false;
      };
      this.els.flyoverScrubber.addEventListener('pointerup', endScrub);
      this.els.flyoverScrubber.addEventListener('pointercancel', endScrub);
      this.els.flyoverScrubber.addEventListener('change', endScrub);
      this.els.flyoverScrubber.addEventListener('input', (e) => {
        const val = Math.max(0, Math.min(1000, parseInt(e.target.value, 10) || 0));
        if (this.cb.onScrubFlyover) this.cb.onScrubFlyover(val / 1000);
      });
    }

    // Garage tabs
    this.els.garageTabs.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.setGarageTab(btn.dataset.tab);
      });
    });

    // Interactive 360° drag-to-spin on 3D Showroom stage
    const stage = this.els.garageStage;
    if (stage) {
      stage.addEventListener('pointerdown', (e) => {
        this.isGarageDragging = true;
        this._garageDragPointerId = e.pointerId;
        this._garageLastX = e.clientX;
        try { stage.setPointerCapture(e.pointerId); } catch {}
      });
      stage.addEventListener('pointermove', (e) => {
        if (!this.isGarageDragging || e.pointerId !== this._garageDragPointerId) return;
        const dx = e.clientX - this._garageLastX;
        this._garageLastX = e.clientX;
        this.cb.onGarageDrag(dx * 0.012);
      });
      const endDrag = (e) => {
        if (e.pointerId !== this._garageDragPointerId) return;
        this.isGarageDragging = false;
        this._garageDragPointerId = null;
      };
      stage.addEventListener('pointerup', endDrag);
      stage.addEventListener('pointercancel', endDrag);
    }

    // Customizer live inputs
    if (this.els.customNameInput) {
      this.els.customNameInput.addEventListener('input', (e) => {
        this.cb.onSetCustom('name', e.target.value);
      });
    }
    if (this.els.customNumberInput) {
      this.els.customNumberInput.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        if (Number.isFinite(val)) {
          this.cb.onSetCustom('number', Math.max(1, Math.min(99, val)));
        }
      });
    }
    if (this.els.customColorNative) {
      this.els.customColorNative.addEventListener('input', (e) => {
        this.cb.onSetCustom('color', e.target.value);
      });
    }
    if (this.els.btnResetCustom) {
      this.els.btnResetCustom.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.cb.onResetCustom();
      });
    }
  }

  _bindTouchControls() {
    const prevent = (e) => e.preventDefault();
    document.addEventListener('gesturestart', prevent, { passive: false });
    document.addEventListener('gesturechange', prevent, { passive: false });

    // Left Thumb: True Proportional Analog Steering Rail (calm precision curve, full lock cleanly at rail edges!)
    const steerPad = this.els.touchSteerPad;
    const steerRail = this.els.touchSteerRail || steerPad;
    const updateSteerFromX = (clientX) => {
      const rect = steerRail.getBoundingClientRect();
      const center = rect.left + rect.width * 0.5;
      const halfTravel = Math.max(44, rect.width * 0.49);
      const raw = Math.max(-1, Math.min(1, (clientX - center) / halfTravel));
      const dead = 0.075;
      let val = 0;
      if (Math.abs(raw) > dead) {
        const norm = (Math.abs(raw) - dead) / (1 - dead);
        // Smooth progressive curve: surgical fine-steering through center 75%, intentional drift lock at rail edges!
        val = Math.sign(raw) * (0.28 * norm + 0.72 * Math.pow(norm, 2.4));
      }
      this.touchState.steerValue = val;
      if (Math.abs(val) < 0.20) {
        this.touchState.tapDriftLatch = false;
      }
      this._syncInputState();
    };

    steerPad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onUnlockAudio();
      this.touchState.steerPointerId = e.pointerId;
      try { steerPad.setPointerCapture(e.pointerId); } catch {}
      updateSteerFromX(e.clientX);
    }, { passive: false });

    steerPad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.touchState.steerPointerId) return;
      e.preventDefault();
      updateSteerFromX(e.clientX);
    }, { passive: false });

    const releaseSteer = (e) => {
      if (e.pointerId !== this.touchState.steerPointerId) return;
      this.touchState.steerPointerId = null;
      this.touchState.steerValue = 0;
      this.touchState.tapDriftLatch = false;
      this._syncInputState();
    };
    steerPad.addEventListener('pointerup', releaseSteer);
    steerPad.addEventListener('pointercancel', releaseSteer);

    // Right Thumb Brake Circle: Press = Brake · Slide Up (or Brake+Gas / quick tap in corner) = Purist Drift!
    const brakeEl = this.els.touchBrakeBtn;
    brakeEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onUnlockAudio();
      this.touchState.brakePointerId = e.pointerId;
      this.touchState.brakeStartY = e.clientY;
      this.touchState.brakeDownTime = performance.now();
      this.touchState.brakeSlideDrift = false;
      try { brakeEl.setPointerCapture(e.pointerId); } catch {}
      this._syncInputState();
    }, { passive: false });

    brakeEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.touchState.brakePointerId) return;
      e.preventDefault();
      const dy = this.touchState.brakeStartY - e.clientY;
      const shouldDrift = dy > 22;
      if (shouldDrift !== this.touchState.brakeSlideDrift) {
        this.touchState.brakeSlideDrift = shouldDrift;
        this._syncInputState();
      }
    }, { passive: false });

    const relBrake = (e) => {
      if (e.pointerId !== this.touchState.brakePointerId) return;
      const holdMs = performance.now() - this.touchState.brakeDownTime;
      // Quick trail-brake tap (<480ms) while turning latches a smooth drift until you straighten out!
      if (!this.touchState.brakeSlideDrift && holdMs < 480 && Math.abs(this.touchState.steerValue) > 0.30) {
        this.touchState.tapDriftLatch = true;
      }
      this.touchState.brakePointerId = null;
      this.touchState.brakeSlideDrift = false;
      this._syncInputState();
    };
    brakeEl.addEventListener('pointerup', relBrake);
    brakeEl.addEventListener('pointercancel', relBrake);

    const bindHoldBtn = (el, key) => {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.cb.onUnlockAudio();
        this.touchState[key] = e.pointerId;
        try { el.setPointerCapture(e.pointerId); } catch {}
        this._syncInputState();
      }, { passive: false });

      const rel = (e) => {
        if (e.pointerId === this._ignoreGasPointerId) {
          this._ignoreGasPointerId = null;
        }
        if (e.pointerId !== this.touchState[key]) return;
        this.touchState[key] = null;
        this._syncInputState();
      };
      el.addEventListener('pointerup', rel);
      el.addEventListener('pointercancel', rel);
    };

    bindHoldBtn(this.els.touchGasBtn, 'gasPointerId');
    bindHoldBtn(this.els.touchBoostBtn, 'boostPointerId');

    // Right-Side Auto-Box Toggle Button (instant 0ms response on Touch & Mouse without double-fire!)
    if (this.els.touchPitBtn) {
      this.els.touchPitBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.cb.onUnlockAudio();
        this.togglePitRequested();
      }, { passive: false });
    }
  }

  _bindKeyboardControls() {
    const onKey = (e, down) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (down) this.cb.onUnlockAudio();

      if (this._hudEditorOpen) {
        if (down && !e.repeat && e.code === 'Escape') {
          e.preventDefault();
          this.closeHudEditor(false);
        }
        return;
      }

      // Dedicated keyboard controls while watching a Track Camera Flyover or Pre-Race Intro
      if (this.flyoverActive) {
        if (!down) return;
        if (this.flyoverIsRaceIntro) {
          if (e.code === 'Enter' || e.code === 'NumpadEnter') {
            e.preventDefault();
            if (!e.repeat && this.cb.onSkipRaceIntro) this.cb.onSkipRaceIntro();
          } else if (e.code === 'KeyC' && !e.repeat) {
            if (this.cb.onCycleFlyoverCameraMode) this.cb.onCycleFlyoverCameraMode();
          } else if (e.code === 'Escape' && !e.repeat) {
            e.preventDefault();
            if (this.cb.onCloseFlyover) this.cb.onCloseFlyover();
          } else if (e.code === 'KeyM' && !e.repeat) {
            this.cb.onToggleSetting('soundEnabled');
          }
          return;
        }
        if (e.code === 'Escape') {
          e.preventDefault();
          if (this.cb.onCloseFlyover) this.cb.onCloseFlyover();
        } else if (e.code === 'Space') {
          e.preventDefault();
          if (this.cb.onToggleFlyoverPause) this.cb.onToggleFlyoverPause();
        } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          e.preventDefault();
          if (this.cb.onStepFlyoverTrack) this.cb.onStepFlyoverTrack(-1);
        } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          e.preventDefault();
          if (this.cb.onStepFlyoverTrack) this.cb.onStepFlyoverTrack(1);
        } else if (e.code === 'KeyC') {
          if (this.cb.onCycleFlyoverCameraMode) this.cb.onCycleFlyoverCameraMode();
        } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
          e.preventDefault();
          if (this.cb.onDriveFromFlyover) this.cb.onDriveFromFlyover();
        } else if (e.code === 'KeyM' && !e.repeat) {
          this.cb.onToggleSetting('soundEnabled');
        }
        return;
      }

      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyA':
          this.keyState.left = down;
          if (e.code === 'ArrowLeft') e.preventDefault();
          break;
        case 'ArrowRight':
        case 'KeyD':
          this.keyState.right = down;
          if (e.code === 'ArrowRight') e.preventDefault();
          break;
        case 'ArrowUp':
        case 'KeyW':
          this.keyState.gas = down;
          if (e.code === 'ArrowUp') e.preventDefault();
          break;
        case 'ArrowDown':
        case 'KeyS':
          this.keyState.brake = down;
          if (e.code === 'ArrowDown') e.preventDefault();
          break;
        case 'Space':
        case 'KeyE':
          if (down && !e.repeat && this._pitMinigameActive && this.cb.onPitTimingTap) {
            e.preventDefault();
            this.cb.onPitTimingTap();
            return;
          }
          this.keyState.boost = down;
          if (e.code === 'Space') e.preventDefault();
          break;
        case 'KeyB':
          if (down && !e.repeat) {
            this.togglePitRequested();
          }
          return;
        case 'KeyL':
          if (down && !e.repeat) {
            if (this.cb.onToggleRacingLine) this.cb.onToggleRacingLine();
            else this.cb.onToggleSetting('dynamicRacingLine');
          }
          return;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.keyState.drift = down;
          break;
        case 'Escape':
          if (down && !e.repeat && this.els.trackPreviewOverlay && !this.els.trackPreviewOverlay.classList.contains('hidden')) {
            this.closeTrackPreview();
            return;
          }
          if (down && !e.repeat && this.els.soundModalOverlay && !this.els.soundModalOverlay.classList.contains('hidden')) {
            this.els.soundModalOverlay.classList.add('hidden');
            return;
          }
          if (down && !e.repeat) this.cb.onTogglePause();
          return;
        case 'Enter':
          if (down && !e.repeat && this._pitMinigameActive && this.cb.onPitTimingTap) {
            e.preventDefault();
            this.cb.onPitTimingTap();
            return;
          }
          if (down && !e.repeat && this.els.qualiGridOverlay && !this.els.qualiGridOverlay.classList.contains('hidden')) {
            e.preventDefault();
            if (this.cb.onStartRaceFromQuali) this.cb.onStartRaceFromQuali();
            return;
          }
          if (down && !e.repeat && this.els.trackPreviewOverlay && !this.els.trackPreviewOverlay.classList.contains('hidden')) {
            e.preventDefault();
            this._confirmTrackPreview();
            return;
          }
          return;
        case 'KeyP':
          if (down && !e.repeat) this.cb.onTogglePause();
          return;
        case 'KeyM':
          if (down && !e.repeat) this.cb.onToggleSetting('soundEnabled');
          return;
        default:
          return;
      }
      this._syncInputState();
    };

    window.addEventListener('keydown', (e) => onKey(e, true));
    window.addEventListener('keyup', (e) => onKey(e, false));
    window.addEventListener('blur', () => this.clearInputs());
  }

  clearInputs() {
    this._ignoreGasPointerId = null;
    this.keyState = { left: false, right: false, gas: false, brake: false, drift: false, boost: false };
    this.touchState = {
      steerPointerId: null,
      steerValue: 0,
      gasPointerId: null,
      brakePointerId: null,
      brakeStartY: 0,
      brakeDownTime: 0,
      brakeSlideDrift: false,
      tapDriftLatch: false,
      boostPointerId: null
    };
    this._syncInputState();
  }

  setCountdownLaunchMode(active) {
    const wasActive = this.countdownLaunchMode;
    this.countdownLaunchMode = !!active;
    // In Auto-Gas mode, if finger is still on the outer pedal right as GO! fires from the final launch tap,
    // ignore that touch until lifted so it NEVER accidentally engages Reverse off the starting line!
    if (wasActive && !this.countdownLaunchMode && this.autoGas && this.touchState.gasPointerId !== null) {
      this._ignoreGasPointerId = this.touchState.gasPointerId;
      this.touchState.gasPointerId = null;
    }
    if (this.els.touchGasBtn) {
      this.els.touchGasBtn.classList.toggle('launch-tap-mode', this.countdownLaunchMode);
    }
    this._syncInputState();
  }

  isLaunchGasPressed() {
    return Boolean(this.keyState.gas || this.touchState.gasPointerId !== null);
  }

  isLaunchBoostPressed() {
    return Boolean(this.keyState.boost || this.touchState.boostPointerId !== null);
  }

  triggerCarFeedback(kind, text) {
    this._carFeedbackKind = kind || 'apex';
    this._carFeedbackText = text || '';
    this._carFeedbackTimer = 1.15;
  }

  _syncInputState() {
    const touchBrakeDown = this.touchState.brakePointerId !== null;
    const touchOuterDown = this.touchState.gasPointerId !== null; // Gas when manual (or during Launch countdown); Reverse (∨) when Auto-Gas!
    const touchReverseDown = this.autoGas && !this.countdownLaunchMode && touchOuterDown;
    const touchGasDown = (!this.autoGas || this.countdownLaunchMode) && touchOuterDown;
    const isMovingFast = Math.abs(this.lastPlayerSpeed || 0) > 8.5;

    // Only allow slide-up / dual-pedal drift when moving fast — when slow/stuck, Brake ALWAYS brakes & reverses cleanly!
    const allowSlideDrift = this.touchState.brakeSlideDrift && isMovingFast;
    const dualPedalDrift = !this.autoGas && touchBrakeDown && touchGasDown && isMovingFast && Math.abs(this.touchState.steerValue) > 0.25;
    const touchDrift =
      allowSlideDrift ||
      dualPedalDrift ||
      (this.touchState.tapDriftLatch && isMovingFast && Math.abs(this.touchState.steerValue) > 0.24);

    this.input.left = this.keyState.left || this.touchState.steerValue < -0.05;
    this.input.right = this.keyState.right || this.touchState.steerValue > 0.05;
    this.input.brake = this.keyState.brake || (touchBrakeDown && !allowSlideDrift && !dualPedalDrift);
    this.input.reverse = touchReverseDown;
    this.input.gas = this.keyState.gas || touchGasDown;
    this.input.drift = this.keyState.drift || touchDrift;
    this.input.boost = this.keyState.boost || this.touchState.boostPointerId !== null;

    // Update purist analog steering rail visuals
    const sv = this.touchState.steerPointerId !== null
      ? this.touchState.steerValue
      : (this.keyState.right ? 1 : 0) - (this.keyState.left ? 1 : 0);
    if (this.els.touchSteerRail) {
      this.els.touchSteerRail.classList.toggle('active', this.touchState.steerPointerId !== null);
    }
    if (this.els.touchSteerKnob) {
      const railW = this.els.touchSteerRail?.clientWidth || 168;
      const knobW = this.els.touchSteerKnob.offsetWidth || 34;
      const travelPx = Math.max(36, (railW - knobW - 6) * 0.5);
      this.els.touchSteerKnob.style.transform = `translate3d(${(sv * travelPx).toFixed(1)}px, 0, 0)`;
    }
    if (this.els.touchSteerFill) {
      const pct = Math.min(50, Math.abs(sv) * 46);
      this.els.touchSteerFill.style.width = `${pct.toFixed(1)}%`;
      this.els.touchSteerFill.style.left = sv >= 0 ? '50%' : `${(50 - pct).toFixed(1)}%`;
    }

    if (this.els.touchBrakeBtn) {
      this.els.touchBrakeBtn.classList.toggle('pressed', touchBrakeDown);
      this.els.touchBrakeBtn.classList.toggle('drifting', touchDrift);
    }
    if (this.els.touchBoostBtn) this.els.touchBoostBtn.classList.toggle('pressed', this.input.boost);
    if (this.els.touchGasBtn) {
      this.els.touchGasBtn.classList.toggle('pressed', touchOuterDown);
      this.els.touchGasBtn.classList.toggle('reversing', touchReverseDown);
    }
  }

  getPlayerControls() {
    let steer = 0;
    let isAnalogSteer = false;
    if (this.touchState.steerPointerId !== null) {
      steer = this.touchState.steerValue;
      isAnalogSteer = true;
    } else {
      if (this.keyState.left) steer -= 1;
      if (this.keyState.right) steer += 1;
    }

    const touchBrakeDown = this.touchState.brakePointerId !== null;
    const touchOuterDown = this.touchState.gasPointerId !== null;
    const touchReverseDown = this.autoGas && touchOuterDown;
    const touchGasDown = !this.autoGas && touchOuterDown;
    const isMovingFast = Math.abs(this.lastPlayerSpeed || 0) > 8.5;
    const allowSlideDrift = this.touchState.brakeSlideDrift && isMovingFast;
    const dualPedalDrift = !this.autoGas && touchBrakeDown && touchGasDown && isMovingFast && Math.abs(steer) > 0.25;

    let brake = 0;
    let throttle = 0;
    let reverse = false;
    if (touchReverseDown) {
      reverse = true;
      brake = 1;
      throttle = 0;
    } else if (allowSlideDrift || dualPedalDrift) {
      // Smooth power-slide drift without killing speed!
      brake = 0.14;
      throttle = 0.92;
    } else {
      brake = this.input.brake ? 1 : 0;
      throttle = brake > 0 ? 0 : (this.autoGas || this.input.gas) ? 1 : 0;
    }
    return { throttle, brake, reverse, steer, isAnalogSteer, drift: this.input.drift, boost: this.input.boost, wantPit: this.pitRequested };
  }

  setPitRequested(active, { silent = false } = {}) {
    const next = Boolean(active);
    if (this.pitRequested === next) return;
    this.pitRequested = next;
    this._hudCache.pitBtnKey = '';
    if (!silent && this.cb.onPitRequestToggle) {
      this.cb.onPitRequestToggle(this.pitRequested);
    }
  }

  togglePitRequested() {
    if (!this.pitStopsEnabled || !this._pitAllowed) return;
    this.setPitRequested(!this.pitRequested);
  }

  triggerPitGoBanner(durationSec, compoundId) {
    this._pitGoTimer = 1.05;
    const durStr = Number.isFinite(durationSec) ? `${durationSec.toFixed(1).replace('.', ',')}s` : '';
    const comp = TIRE_COMPOUNDS[compoundId] || TIRE_COMPOUNDS.soft;
    this._pitGoLabel = durStr ? `GO! · ${durStr} · ${comp.short}` : `GO! · ${comp.short}`;
  }

  /* ==================== HUD LAYOUT EDITOR & SAFE-AREA POSITIONING ==================== */
  getSafeAreaInsets() {
    let top = 0, right = 0, bottom = 0, left = 0;
    const probe = this.els.safeAreaProbe;
    if (probe && typeof window !== 'undefined' && window.getComputedStyle) {
      const cs = window.getComputedStyle(probe);
      top = parseFloat(cs.paddingTop) || 0;
      right = parseFloat(cs.paddingRight) || 0;
      bottom = parseFloat(cs.paddingBottom) || 0;
      left = parseFloat(cs.paddingLeft) || 0;
    }
    return { top, right, bottom, left };
  }

  _getControlSize(key, el = null) {
    if (el && el.offsetWidth > 12 && el.offsetHeight > 12) {
      return { w: el.offsetWidth, h: el.offsetHeight };
    }
    const s = this._touchScale || 1;
    const W = window.innerWidth || 812;
    const H = window.innerHeight || 375;
    const compact = H <= 460;
    switch (key) {
      case 'steer':
        return { w: Math.min(W * 0.44, (compact ? 176 : 190) * s), h: (compact ? 58 : 66) * s };
      case 'brake': {
        const d = (compact ? 58 : 62) * s;
        return { w: d, h: d };
      }
      case 'gas': {
        const d = (compact ? (this.autoGas ? 60 : 68) : (this.autoGas ? 64 : 72)) * s;
        return { w: d, h: d };
      }
      case 'boost': {
        const d = (compact ? 48 : 54) * s;
        return { w: d, h: d };
      }
      case 'pit':
        return { w: (compact ? 62 : 68) * s, h: (compact ? 42 : 46) * s };
      default:
        return { w: 60 * s, h: 60 * s };
    }
  }

  _clampHudCenter(key, cx, cy, el = null) {
    const W = Math.max(240, window.innerWidth || 812);
    const H = Math.max(200, window.innerHeight || 375);
    const safe = this.getSafeAreaInsets();
    const { w, h } = this._getControlSize(key, el);
    const pad = 8;
    const minX = safe.left + pad + w * 0.5;
    const maxX = Math.max(minX, W - safe.right - pad - w * 0.5);
    const minY = safe.top + pad + h * 0.5;
    const maxY = Math.max(minY, H - safe.bottom - pad - h * 0.5);
    return {
      cx: Math.max(minX, Math.min(maxX, cx)),
      cy: Math.max(minY, Math.min(maxY, cy)),
      w,
      h,
      W,
      H
    };
  }

  getDefaultHudCenters(itemsMap = null) {
    const W = Math.max(240, window.innerWidth || 812);
    const H = Math.max(200, window.innerHeight || 375);
    const safe = this.getSafeAreaInsets();
    const s = this._touchScale || 1;
    const sz = (k) => this._getControlSize(k, itemsMap ? itemsMap[k] : null);
    const steerSz = sz('steer');
    const brakeSz = sz('brake');
    const gasSz = sz('gas');
    const boostSz = sz('boost');
    const pitSz = sz('pit');

    const padX = 14;
    const padY = 14;
    const gap = Math.round(12 * s);

    const steerCx = safe.left + padX + steerSz.w * 0.5;
    const steerCy = H - safe.bottom - padY - steerSz.h * 0.5;

    const gasCx = W - safe.right - padX - gasSz.w * 0.5;
    const gasCy = H - safe.bottom - padY - gasSz.h * 0.5;
    const brakeCx = gasCx - gasSz.w * 0.5 - gap - brakeSz.w * 0.5;
    const brakeCy = H - safe.bottom - padY - brakeSz.h * 0.5;

    const topRowY = Math.min(gasCy - gasSz.h * 0.5, brakeCy - brakeSz.h * 0.5) - gap;
    const pitCx = W - safe.right - padX - pitSz.w * 0.5;
    const pitCy = topRowY - pitSz.h * 0.5;
    const boostCx = brakeCx;
    const boostCy = topRowY - boostSz.h * 0.5;

    return {
      steer: this._clampHudCenter('steer', steerCx, steerCy, itemsMap?.steer),
      brake: this._clampHudCenter('brake', brakeCx, brakeCy, itemsMap?.brake),
      gas:   this._clampHudCenter('gas', gasCx, gasCy, itemsMap?.gas),
      boost: this._clampHudCenter('boost', boostCx, boostCy, itemsMap?.boost),
      pit:   this._clampHudCenter('pit', pitCx, pitCy, itemsMap?.pit)
    };
  }

  _positionControlMap(itemsMap, layout) {
    if (!itemsMap) return;
    const W = Math.max(240, window.innerWidth || 812);
    const H = Math.max(200, window.innerHeight || 375);
    const defaults = this.getDefaultHudCenters(itemsMap);

    for (const key of HUD_LAYOUT_KEYS) {
      const el = itemsMap[key];
      if (!el) continue;
      const custom = layout && layout[key];
      const targetCx = custom ? custom.x * W : defaults[key].cx;
      const targetCy = custom ? custom.y * H : defaults[key].cy;
      const clamped = this._clampHudCenter(key, targetCx, targetCy, el);
      el.style.left = `${(clamped.cx - clamped.w * 0.5).toFixed(1)}px`;
      el.style.top = `${(clamped.cy - clamped.h * 0.5).toFixed(1)}px`;
      el.style.right = 'auto';
      el.style.bottom = 'auto';
    }
  }

  applyHudLayout(layout = this.hudLayout) {
    this._positionControlMap(this.els.hudLiveItems, layout);
    if (this._hudEditorOpen) {
      this._positionControlMap(this.els.hudEditorItems, this._hudEditorDraft);
    }
  }

  _bindHudLayoutEditor() {
    const onResize = () => this.applyHudLayout();
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('orientationchange', () => setTimeout(onResize, 60), { passive: true });

    if (this.els.btnHudEdReset) {
      this.els.btnHudEdReset.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this._hudEditorDraft = null;
        this._positionControlMap(this.els.hudEditorItems, null);
      });
    }
    if (this.els.btnHudEdCancel) {
      this.els.btnHudEdCancel.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.closeHudEditor(false);
      });
    }
    if (this.els.btnHudEdSave) {
      this.els.btnHudEdSave.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.closeHudEditor(true);
      });
    }

    const items = this.els.hudEditorItems || {};
    for (const key of HUD_LAYOUT_KEYS) {
      const el = items[key];
      if (!el) continue;

      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const rect = el.getBoundingClientRect();
        const centerX = rect.left + rect.width * 0.5;
        const centerY = rect.top + rect.height * 0.5;
        this._hudEditorDrag = {
          key,
          el,
          pointerId: e.pointerId,
          grabDx: e.clientX - centerX,
          grabDy: e.clientY - centerY
        };
        el.classList.add('dragging');
        try { el.setPointerCapture(e.pointerId); } catch {}
      }, { passive: false });

      el.addEventListener('pointermove', (e) => {
        const drag = this._hudEditorDrag;
        if (!drag || drag.key !== key || e.pointerId !== drag.pointerId) return;
        e.preventDefault();
        const rawCx = e.clientX - drag.grabDx;
        const rawCy = e.clientY - drag.grabDy;
        const clamped = this._clampHudCenter(key, rawCx, rawCy, el);
        el.style.left = `${(clamped.cx - clamped.w * 0.5).toFixed(1)}px`;
        el.style.top = `${(clamped.cy - clamped.h * 0.5).toFixed(1)}px`;
        if (!this._hudEditorDraft) {
          this._hudEditorDraft = this._snapshotEditorDraft();
        }
        this._hudEditorDraft[key] = {
          x: Math.round((clamped.cx / clamped.W) * 10000) / 10000,
          y: Math.round((clamped.cy / clamped.H) * 10000) / 10000
        };
      }, { passive: false });

      const endDrag = (e) => {
        const drag = this._hudEditorDrag;
        if (!drag || drag.key !== key || e.pointerId !== drag.pointerId) return;
        el.classList.remove('dragging');
        this._hudEditorDrag = null;
      };
      el.addEventListener('pointerup', endDrag);
      el.addEventListener('pointercancel', endDrag);
    }
  }

  _snapshotEditorDraft() {
    const defaults = this.getDefaultHudCenters(this.els.hudEditorItems);
    const W = Math.max(240, window.innerWidth || 812);
    const H = Math.max(200, window.innerHeight || 375);
    const snap = {};
    for (const key of HUD_LAYOUT_KEYS) {
      const existing = this._hudEditorDraft?.[key] || this.hudLayout?.[key];
      if (existing) {
        snap[key] = { x: existing.x, y: existing.y };
      } else {
        snap[key] = {
          x: Math.round((defaults[key].cx / W) * 10000) / 10000,
          y: Math.round((defaults[key].cy / H) * 10000) / 10000
        };
      }
    }
    return snap;
  }

  openHudEditor(returnScreen = 'menu') {
    if (!this.els.hudEditorOverlay) return;
    this._hudEditorOpen = true;
    this._hudEditorReturnScreen = returnScreen;
    this._hudEditorDraft = this.hudLayout ? sanitizeHudLayout(this.hudLayout) : null;
    this.els.hudEditorOverlay.classList.remove('hidden');
    this._positionControlMap(this.els.hudEditorItems, this._hudEditorDraft);
    requestAnimationFrame(() => {
      if (this._hudEditorOpen) {
        this._positionControlMap(this.els.hudEditorItems, this._hudEditorDraft);
      }
    });
  }

  closeHudEditor(saveChanges = false) {
    if (!this._hudEditorOpen) return;
    this._hudEditorOpen = false;
    this._hudEditorDrag = null;
    if (this.els.hudEditorOverlay) {
      this.els.hudEditorOverlay.classList.add('hidden');
    }
    if (saveChanges) {
      const clean = this._hudEditorDraft ? sanitizeHudLayout(this._hudEditorDraft) : null;
      this.hudLayout = clean;
      if (this.cb.onSaveHudLayout) {
        this.cb.onSaveHudLayout(clean);
      }
      this.applyHudLayout(this.hudLayout);
    }
  }

  _canAffordAnyUpgrade(saveData) {
    const money = saveData.money || 0;
    const upg = saveData.upgrades || {};
    return Object.values(UPGRADE_DEFS).some((def) => {
      const lvl = upg[def.key] || 0;
      return lvl < def.maxLevel && money >= def.costs[lvl];
    });
  }

  setMenuTab(tab) {
    this.activeMenuTab = tab === 'settings' ? 'settings' : 'race';
    this.els.menuNavBtns.forEach((b) => b.classList.toggle('active', b.dataset.menutab === this.activeMenuTab));
    if (this.els.menuTabRace) this.els.menuTabRace.classList.toggle('hidden', this.activeMenuTab !== 'race');
    if (this.els.menuTabSettings) this.els.menuTabSettings.classList.toggle('hidden', this.activeMenuTab !== 'settings');
  }

  renderMenu(saveData) {
    this.setMenuTab('race');
    this.els.menuMoney.textContent = formatMoney(saveData.money);
    const affordable = this._canAffordAnyUpgrade(saveData);
    this.els.btnOpenGarage.classList.toggle('can-afford', affordable);
    this.els.btnResultsGarage.classList.toggle('can-afford', affordable);

    this.els.statGold.textContent = String(saveData.trophies.gold || 0);
    this.els.statSilver.textContent = String(saveData.trophies.silver || 0);
    this.els.statBronze.textContent = String(saveData.trophies.bronze || 0);

    this._lastSaveData = saveData;
    this.syncSettings(saveData.settings);
    this._renderTrackCards(saveData);
  }

  _getTrackSvgGeom(track) {
    if (this._trackGeomCache.has(track.id)) {
      return this._trackGeomCache.get(track.id);
    }
    const pts = track.controlPoints || [];
    if (pts.length < 3) return null;

    const cr = (p0, p1, p2, p3, t) => {
      const t2 = t * t;
      const t3 = t2 * t;
      return 0.5 * (
        (2 * p1) +
        (-p0 + p2) * t +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * t3
      );
    };

    const n = pts.length;
    const stepsPerSeg = 5;
    const loop = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let s = 0; s < stepsPerSeg; s++) {
        const t = s / stepsPerSeg;
        loop.push([cr(p0[0], p1[0], p2[0], p3[0], t), cr(p0[1], p1[1], p2[1], p3[1], t)]);
      }
    }

    // Approximate circuit length in world units (~1u ≈ 1.4m scale -> km display)
    let worldLen = 0;
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i];
      const b = loop[(i + 1) % loop.length];
      worldLen += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }

    // Build open Catmull-Rom curves for every alternate shortcut road
    const branchPolys = [];
    if (Array.isArray(track.branches)) {
      for (const br of track.branches) {
        const iStart = ((Math.round((br.startU || 0) * loop.length) % loop.length) + loop.length) % loop.length;
        const iEnd = ((Math.round((br.endU || 0) * loop.length) % loop.length) + loop.length) % loop.length;
        const raw = [loop[iStart], ...(br.midPoints || []).map((p) => [p[0], p[1]]), loop[iEnd]];
        const bPts = [];
        for (let i = 0; i < raw.length - 1; i++) {
          const p0 = raw[Math.max(0, i - 1)];
          const p1 = raw[i];
          const p2 = raw[i + 1];
          const p3 = raw[Math.min(raw.length - 1, i + 2)];
          for (let s = 0; s < 5; s++) {
            const t = s / 5;
            bPts.push([cr(p0[0], p1[0], p2[0], p3[0], t), cr(p0[1], p1[1], p2[1], p3[1], t)]);
          }
        }
        bPts.push(raw[raw.length - 1]);
        branchPolys.push({ pts: bPts, label: br.label || '' });
      }
    }

    const pitPts = Array.isArray(track.pitControlPoints)
      ? track.pitControlPoints.map((p) => [p[0], p[1]])
      : [];

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    const expand = (p) => {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minZ) minZ = p[1];
      if (p[1] > maxZ) maxZ = p[1];
    };
    loop.forEach(expand);
    branchPolys.forEach((b) => b.pts.forEach(expand));
    pitPts.forEach(expand);

    // Locate closest loop index to startPoint for crisp Start/Finish marker & heading
    const sp = track.startPoint ? [track.startPoint[0], track.startPoint[1]] : loop[0];
    let startIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < loop.length; i++) {
      const d = Math.hypot(loop[i][0] - sp[0], loop[i][1] - sp[1]);
      if (d < bestD) { bestD = d; startIdx = i; }
    }

    const geom = { loop, branchPolys, pitPts, minX, maxX, minZ, maxZ, sp, startIdx, worldLen };
    this._trackGeomCache.set(track.id, geom);
    return geom;
  }

  _getTrackPreviewSvg(track) {
    if (this._trackSvgCache.has(track.id)) {
      return this._trackSvgCache.get(track.id);
    }
    const g = this._getTrackSvgGeom(track);
    if (!g) return '';

    const W = 68, H = 46, pad = 6;
    const spanX = Math.max(1, g.maxX - g.minX);
    const spanZ = Math.max(1, g.maxZ - g.minZ);
    const scale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanZ);
    const ox = (W - spanX * scale) * 0.5 - g.minX * scale;
    const oy = (H - spanZ * scale) * 0.5 - g.minZ * scale;
    const toXY = (p) => `${(p[0] * scale + ox).toFixed(1)},${(p[1] * scale + oy).toFixed(1)}`;

    const mainD = 'M' + g.loop.map(toXY).join('L') + 'Z';
    // Natural, non-colored thinner side-road style for alternate shortcut paths
    const branchMarkup = g.branchPolys
      .map((b) => `<path d="M${b.pts.map(toXY).join('L')}" fill="none" stroke="rgba(226,232,240,0.62)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`)
      .join('');

    const sx = (g.sp[0] * scale + ox).toFixed(1);
    const sy = (g.sp[1] * scale + oy).toFixed(1);
    const accent = track.accentColor || '#ff3b30';

    const svg = `<svg class="track-mini-svg" viewBox="0 0 ${W} ${H}" aria-hidden="true">
      ${branchMarkup}
      <path d="${mainD}" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="4.8" stroke-linejoin="round"/>
      <path d="${mainD}" fill="none" stroke="${accent}" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="${sx}" cy="${sy}" r="2.5" fill="#ffffff" stroke="#0b101b" stroke-width="1"/>
    </svg>`;
    this._trackSvgCache.set(track.id, svg);
    return svg;
  }

  _buildLargeTrackMapSvg(track) {
    const g = this._getTrackSvgGeom(track);
    if (!g) return '';

    const W = 320, H = 206, pad = 20;
    const spanX = Math.max(1, g.maxX - g.minX);
    const spanZ = Math.max(1, g.maxZ - g.minZ);
    const scale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanZ);
    const ox = (W - spanX * scale) * 0.5 - g.minX * scale;
    const oy = (H - spanZ * scale) * 0.5 - g.minZ * scale;
    const px = (p) => p[0] * scale + ox;
    const py = (p) => p[1] * scale + oy;
    const toXY = (p) => `${px(p).toFixed(1)},${py(p).toFixed(1)}`;

    const mainD = 'M' + g.loop.map(toXY).join('L') + 'Z';
    // Branches rendered naturally as narrower, curvier tarmac roads — ZERO neon color coding!
    const branchCasing = g.branchPolys
      .map((b) => `<path d="M${b.pts.map(toXY).join('L')}" fill="none" stroke="#0b1220" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round"/>`)
      .join('');
    const branchRoad = g.branchPolys
      .map((b) => `<path d="M${b.pts.map(toXY).join('L')}" fill="none" stroke="#64748b" stroke-width="5.0" stroke-linecap="round" stroke-linejoin="round"/>`)
      .join('');
    const branchLine = g.branchPolys
      .map((b) => `<path d="M${b.pts.map(toXY).join('L')}" fill="none" stroke="rgba(241,245,249,0.52)" stroke-width="1.1" stroke-dasharray="3.5 3.5" stroke-linecap="round" stroke-linejoin="round"/>`)
      .join('');

    const pitMarkup = g.pitPts.length >= 2
      ? `<path d="M${g.pitPts.map(toXY).join('L')}" fill="none" stroke="rgba(148,163,184,0.45)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`
      : '';

    // 3 subtle directional chevrons along the circuit to make driving direction unmistakable
    const arrows = [0.22, 0.55, 0.84].map((frac) => {
      const idx = (g.startIdx + Math.floor(frac * g.loop.length)) % g.loop.length;
      const pA = g.loop[idx];
      const pB = g.loop[(idx + 2) % g.loop.length];
      const ax = px(pA), ay = py(pA);
      const ang = Math.atan2(py(pB) - ay, px(pB) - ax) * (180 / Math.PI);
      return `<g transform="translate(${ax.toFixed(1)},${ay.toFixed(1)}) rotate(${ang.toFixed(1)})"><path d="M-3,-3.2 L2.5,0 L-3,3.2" fill="none" stroke="#ffffff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" opacity="0.88"/></g>`;
    }).join('');

    // Perpendicular white Start/Finish line bar
    const pS0 = g.loop[(g.startIdx - 1 + g.loop.length) % g.loop.length];
    const pS1 = g.loop[(g.startIdx + 1) % g.loop.length];
    const sx = px(g.sp), sy = py(g.sp);
    const sAng = Math.atan2(py(pS1) - py(pS0), px(pS1) - px(pS0)) * (180 / Math.PI);
    const accent = track.accentColor || '#ff3b30';

    return `<svg class="tp-map-svg" viewBox="0 0 ${W} ${H}" aria-label="Streckenkarte ${track.name}">
      <defs>
        <pattern id="tp-grid-pat" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(148,163,184,0.08)" stroke-width="1"/>
        </pattern>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#tp-grid-pat)" rx="10"/>
      ${pitMarkup}
      ${branchCasing}
      <path d="${mainD}" fill="none" stroke="#0b1220" stroke-width="13.5" stroke-linejoin="round"/>
      ${branchRoad}
      <path d="${mainD}" fill="none" stroke="#64748b" stroke-width="8.5" stroke-linejoin="round"/>
      ${branchLine}
      <path d="${mainD}" fill="none" stroke="${accent}" stroke-width="2.6" stroke-linejoin="round" opacity="0.95"/>
      ${arrows}
      <g transform="translate(${sx.toFixed(1)},${sy.toFixed(1)}) rotate(${sAng.toFixed(1)})">
        <rect x="-2.2" y="-8.5" width="4.4" height="17" rx="1.4" fill="#ffffff" stroke="#0b1220" stroke-width="1.2"/>
        <rect x="-1.1" y="-6.2" width="2.2" height="3.1" fill="#0b1220"/>
        <rect x="-1.1" y="0" width="2.2" height="3.1" fill="#0b1220"/>
      </g>
    </svg>`;
  }

  openTrackPreview(trackId) {
    const t = TRACK_DEFS.find((x) => x.id === trackId);
    if (!t || !this.els.trackPreviewOverlay) return;
    this._previewTrackId = trackId;

    const g = this._getTrackSvgGeom(t);
    const brCount = Array.isArray(t.branches) ? t.branches.length : 0;
    const isTT = this.playMode === 'timetrial';
    const isWeekend = this.playMode === 'weekend';
    const weekendLaps = this.totalLaps <= 8 ? this.totalLaps : 5;
    const best = this._lastSaveData?.bestLaps?.[t.id];
    const kmVal = g ? ((g.worldLen * 1.45) / 1000).toFixed(2).replace('.', ',') : '—';

    if (this.els.tpMapStage) this.els.tpMapStage.innerHTML = this._buildLargeTrackMapSvg(t);
    if (this.els.tpLegBranch) this.els.tpLegBranch.classList.toggle('hidden', brCount === 0);
    if (this.els.tpKicker) {
      this.els.tpKicker.textContent = isTT
        ? '⏱️ ZEITFAHREN · STRECKEN-KARTE'
        : isWeekend
        ? `🏁 RENNWÖCHENENDE · Q1 + ${weekendLaps} RUNDEN`
        : `EINZELRENNEN · ${this.totalLaps} RUNDEN`;
    }
    if (this.els.tpTitle) this.els.tpTitle.textContent = `${t.flag ? t.flag + ' ' : ''}${t.name}`;
    if (this.els.tpSub) this.els.tpSub.textContent = t.tag || '';
    if (this.els.tpStatLen) this.els.tpStatLen.textContent = `${kmVal} km`;
    if (this.els.tpStatElev) this.els.tpStatElev.textContent = t.elevBadge || 'Flach';
    if (this.els.tpStatRoutes) {
      this.els.tpStatRoutes.textContent = brCount > 0
        ? (brCount === 1 ? '1 Abkürzung' : `${brCount} Abkürzungen`)
        : 'Rundkurs';
    }
    if (this.els.tpStatBest) {
      this.els.tpStatBest.textContent = best ? `${isTT ? '👻 ' : ''}${formatTime(best)}` : '—';
    }
    if (this.els.btnTpStart) {
      this.els.btnTpStart.textContent = isTT
        ? '⏱️ Zeitfahren starten'
        : isWeekend
        ? `🏁 Qualifying + ${weekendLaps} Rd starten`
        : '🏁 Rennen starten';
    }
    this.els.trackPreviewOverlay.classList.remove('hidden');
  }

  closeTrackPreview() {
    this._previewTrackId = null;
    if (this.els.trackPreviewOverlay) {
      this.els.trackPreviewOverlay.classList.add('hidden');
    }
  }

  _confirmTrackPreview() {
    const id = this._previewTrackId;
    if (!id) return;
    this.cb.onUnlockAudio();
    this.closeTrackPreview();
    if (this.playMode === 'timetrial' && this.cb.onStartTimeTrial) {
      this.cb.onStartTimeTrial(id);
    } else if (this.playMode === 'weekend' && this.cb.onStartWeekend) {
      this.cb.onStartWeekend(id);
    } else {
      this.cb.onStartSingleRace(id);
    }
  }

  _renderTrackCards(saveData) {
    const adventureIds = new Set([
      'stelvio', 'volcano_caldera', 'arctic_glacier',
      'hyper_speedway', 'mt_fuji_touge', 'dubai_skybridge', 'grand_canyon_mega'
    ]);
    const splitShowcaseIds = new Set(['tokyo_garage', 'alps_split', 'tokyo_split', 'canyon_split']);
    const isAdventure = (t) => adventureIds.has(t.id);
    const isF1Classic = (t) => !adventureIds.has(t.id) && !splitShowcaseIds.has(t.id);
    const hasBranches = (t) => Array.isArray(t.branches) && t.branches.length > 0;

    const totalCount = TRACK_DEFS.length;
    const advCount = TRACK_DEFS.filter(isAdventure).length;
    const classicCount = TRACK_DEFS.filter(isF1Classic).length;
    const brTracksCount = TRACK_DEFS.filter(hasBranches).length;

    this.els.trackFilters.forEach((pill) => {
      if (pill.dataset.filter === 'all') pill.textContent = `Alle (${totalCount})`;
      else if (pill.dataset.filter === 'adventure') pill.textContent = `🌋 Abenteuer (${advCount})`;
      else if (pill.dataset.filter === 'classic') pill.textContent = `🏁 F1-Kurse (${classicCount})`;
      else if (pill.dataset.filter === 'branches') pill.textContent = `🔀 Routen (${brTracksCount})`;
    });

    this.els.trackPicker.innerHTML = '';

    const buildCard = (t) => {
      const best = saveData.bestLaps[t.id];
      const isNight = t.theme === 'night' || t.theme === 'garage' || t.theme === 'volcano';
      const isArctic = t.theme === 'arctic';
      const brCount = Array.isArray(t.branches) ? t.branches.length : 0;
      const card = document.createElement('div');
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.className = `track-card${isNight ? ' is-night' : ''}${isArctic ? ' is-arctic' : ''}${brCount > 0 ? ' has-branches' : ''}`;
      card.dataset.trackId = t.id;
      card.style.setProperty('--track-accent', t.accentColor);

      const brBadge = brCount > 0
        ? `<span class="track-chip chip-branch" title="${brCount} Abzweigung(en)">🔀 ${brCount === 1 ? '1 Cut' : `${brCount} Routen`}</span>`
        : '';
      const elevChip = t.elevBadge
        ? `<span class="track-chip chip-elev">${t.elevBadge}</span>`
        : '';
      const bestText = best
        ? formatTime(best)
        : (this.playMode === 'timetrial' ? 'Kein Ghost' : '—');

      // Show exact alternate-route names when browsing the "Routen" filter!
      const subText = (this.trackFilter === 'branches' && brCount > 0)
        ? t.branches.map((b) => b.label).join(' · ')
        : t.tag;

      card.innerHTML = `
        <div class="track-svg-box">${this._getTrackPreviewSvg(t)}</div>
        <div class="track-info">
          <div class="track-row-top">
            <span class="track-name">${t.flag || ''} ${t.name}</span>
          </div>
          <div class="track-tag">${subText}</div>
          <div class="track-row-bot">
            <span class="track-chips">${brBadge}${elevChip}</span>
            <span class="track-best">${this.playMode === 'timetrial' && best ? '👻 ' : ''}${bestText}</span>
          </div>
        </div>
      `;
      const activateCard = () => {
        this.cb.onUnlockAudio();
        this.openTrackPreview(t.id);
      };
      card.addEventListener('click', activateCard);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          activateCard();
        }
      });
      return card;
    };

    if (this.trackFilter === 'all') {
      const groups = [
        { title: '🌋 Abenteuer- & Bergstrecken', tracks: TRACK_DEFS.filter(isAdventure) },
        { title: '🏁 F1- & Welt-Rennstrecken', tracks: TRACK_DEFS.filter(isF1Classic) },
        { title: '🔀 Multi-Routen & Drift-Kurse', tracks: TRACK_DEFS.filter((t) => splitShowcaseIds.has(t.id)) }
      ];
      for (const g of groups) {
        if (!g.tracks.length) continue;
        const section = document.createElement('div');
        section.className = 'track-group-section';
        const hdr = document.createElement('div');
        hdr.className = 'track-group-header';
        hdr.innerHTML = `<span>${g.title}</span><span class="track-group-count">${g.tracks.length}</span>`;
        const grid = document.createElement('div');
        grid.className = 'track-group-grid';
        for (const t of g.tracks) {
          grid.appendChild(buildCard(t));
        }
        section.appendChild(hdr);
        section.appendChild(grid);
        this.els.trackPicker.appendChild(section);
      }
    } else {
      const filtered = TRACK_DEFS.filter((t) => {
        if (this.trackFilter === 'adventure') return isAdventure(t);
        if (this.trackFilter === 'branches') return hasBranches(t);
        if (this.trackFilter === 'classic') return isF1Classic(t);
        return true;
      });
      const grid = document.createElement('div');
      grid.className = 'track-group-grid';
      for (const t of filtered) {
        grid.appendChild(buildCard(t));
      }
      this.els.trackPicker.appendChild(grid);
    }
  }

  syncSettings(settings) {
    this.autoGas = !!settings.autoGas;
    this.pitStopsEnabled = !!settings.pitStopsEnabled;
    this.totalLaps = settings.totalLaps || 10;

    this.els.champSub.textContent = `${TRACK_DEFS.length} GP · ${this.totalLaps} Rd · 2× Pokal-Bonus`;
    if (this.els.miniChampSub) {
      this.els.miniChampSub.textContent = `4 Klassiker · Spa, Monaco, Interlagos & Nürburgring`;
    }

    this.els.segLaps.forEach((b) => b.classList.toggle('active', Number(b.dataset.laps) === this.totalLaps));
    this.els.segDiff.forEach((b) => b.classList.toggle('active', b.dataset.diff === settings.difficulty));
    const startComp = settings.startCompound || 'soft';
    this.els.segCompound.forEach((b) => b.classList.toggle('active', b.dataset.compound === startComp));

    if (this.els.toggleQualifying) {
      const qOn = !!settings.qualifyingEnabled;
      this.els.toggleQualifying.classList.toggle('active', qOn);
      this.els.pillQualifying.textContent = qOn ? 'AN' : 'AUS';
    }
    if (this.els.toggleWeather) {
      const wOn = settings.dynamicWeather !== false;
      this.els.toggleWeather.classList.toggle('active', wOn);
      this.els.pillWeather.textContent = wOn ? 'AN' : 'AUS';
    }

    const isDrift = settings.handlingMode === 'drift';
    this.els.toggleDriftmode.classList.toggle('active', isDrift);
    this.els.pillDriftmode.textContent = isDrift ? 'DRIFT' : 'GRIP';
    if (this.els.btnPauseDriftmode) {
      this.els.btnPauseDriftmode.classList.toggle('active', isDrift);
    }
    if (this.els.pillPauseDriftmode) {
      this.els.pillPauseDriftmode.textContent = isDrift ? 'DRIFT' : 'GRIP';
    }

    this.els.togglePitstops.classList.toggle('active', settings.pitStopsEnabled);
    this.els.pillPitstops.textContent = settings.pitStopsEnabled ? 'AN' : 'AUS';

    this.els.toggleAutogas.classList.toggle('active', settings.autoGas);
    this.els.pillAutogas.textContent = settings.autoGas ? 'AN' : 'AUS';
    if (this.els.btnPauseAutogas) {
      this.els.btnPauseAutogas.classList.toggle('active', settings.autoGas);
    }
    if (this.els.pillPauseAutogas) {
      this.els.pillPauseAutogas.textContent = settings.autoGas ? 'AN' : 'AUS';
    }
    if (this.els.touchGasBtn) {
      this.els.touchGasBtn.classList.toggle('auto-active', settings.autoGas);
    }

    const lineOn = settings.dynamicRacingLine !== false;
    if (this.els.toggleRacingline) {
      this.els.toggleRacingline.classList.toggle('active', lineOn);
      this.els.pillRacingline.textContent = lineOn ? 'AN' : 'AUS';
    }
    if (this.els.btnPauseRacingline) {
      this.els.btnPauseRacingline.classList.toggle('active', lineOn);
    }
    if (this.els.pillPauseRacingline) {
      this.els.pillPauseRacingline.textContent = lineOn ? 'AN' : 'AUS';
    }
    if (this.els.btnHudLine) {
      this.els.btnHudLine.classList.toggle('active-line', lineOn);
    }

    const carHudOn = settings.carHudRings !== false;
    if (this.els.toggleCarhud) {
      this.els.toggleCarhud.classList.toggle('active', carHudOn);
      this.els.pillCarhud.textContent = carHudOn ? 'AN' : 'AUS';
    }

    const soundOn = settings.soundEnabled !== false;
    const masterZero = Number.isFinite(settings.masterVolume) && settings.masterVolume <= 0;
    this.els.toggleSound.classList.toggle('active', soundOn);
    this.els.pillSound.textContent = soundOn ? 'AN' : 'AUS';
    if (this.els.btnPauseSoundToggle) {
      this.els.btnPauseSoundToggle.classList.toggle('active', soundOn);
    }
    if (this.els.pillPauseSound) {
      this.els.pillPauseSound.textContent = soundOn ? 'AN' : 'AUS';
    }
    if (this.els.btnModalSoundToggle) {
      this.els.btnModalSoundToggle.classList.toggle('active', soundOn);
    }
    if (this.els.pillModalSound) {
      this.els.pillModalSound.textContent = soundOn ? 'AN' : 'AUS';
    }
    if (this.els.btnMenuSound) {
      const effectivelyMuted = !soundOn || masterZero;
      this.els.btnMenuSound.textContent = effectivelyMuted ? '🔇' : '🔊';
      this.els.btnMenuSound.classList.toggle('muted', effectivelyMuted);
    }
    if (this.els.menuMixerSliders) {
      this.els.menuMixerSliders.classList.toggle('muted', !soundOn);
    }
    if (this.els.pauseMixerSliders) {
      this.els.pauseMixerSliders.classList.toggle('muted', !soundOn);
    }
    if (this.els.modalMixerSliders) {
      this.els.modalMixerSliders.classList.toggle('muted', !soundOn);
    }
    this.els.btnHudMute.textContent = soundOn ? '🔊' : '🔇';

    // Sync Sound Mixer Sliders (Options + Pause + Main Menu Modal)
    const volDefaults = {
      masterVolume: 85,
      musicVolume: 100,
      engineVolume: 100,
      tiresVolume: 100,
      sfxVolume: 100
    };
    Object.entries(this.els.soundSliders).forEach(([key, refs]) => {
      const val = Number.isFinite(settings[key]) ? Math.max(0, Math.min(100, Math.round(settings[key]))) : volDefaults[key];
      if (refs.menu && document.activeElement !== refs.menu) refs.menu.value = String(val);
      if (refs.menuVal) refs.menuVal.textContent = `${val}%`;
      if (refs.pause && document.activeElement !== refs.pause) refs.pause.value = String(val);
      if (refs.pauseVal) refs.pauseVal.textContent = `${val}%`;
      if (refs.modal && document.activeElement !== refs.modal) refs.modal.value = String(val);
      if (refs.modalVal) refs.modalVal.textContent = `${val}%`;
    });

    // Sync Steering Sensitivity Sliders (Options + Pause)
    const steerSens = Number.isFinite(settings.steerSensitivity)
      ? Math.max(40, Math.min(130, Math.round(settings.steerSensitivity)))
      : 100;
    if (this.els.sliderSteerSens && document.activeElement !== this.els.sliderSteerSens) {
      this.els.sliderSteerSens.value = String(steerSens);
    }
    if (this.els.pauseSteerSens && document.activeElement !== this.els.pauseSteerSens) {
      this.els.pauseSteerSens.value = String(steerSens);
    }
    const tag = steerSens <= 70 ? 'Sehr sanft' : steerSens < 95 ? 'Sanft' : steerSens <= 105 ? 'Ausgewogen' : 'Direkt';
    if (this.els.valSteerSens) {
      this.els.valSteerSens.textContent = `${steerSens}% · ${tag}`;
    }
    if (this.els.valPauseSteerSens) {
      this.els.valPauseSteerSens.textContent = `${steerSens}% · ${tag}`;
    }

    // Sync Mobile Touch Button Size (Options + Pause + Live CSS --touch-scale!)
    const touchSize = Number.isFinite(settings.touchButtonSize)
      ? Math.max(70, Math.min(145, Math.round(settings.touchButtonSize)))
      : 100;
    const touchScale = touchSize / 100;
    this._touchScale = touchScale;
    document.documentElement.style.setProperty('--touch-scale', touchScale.toFixed(2));
    if (Object.prototype.hasOwnProperty.call(settings, 'hudLayout')) {
      this.hudLayout = sanitizeHudLayout(settings.hudLayout);
    }
    this.applyHudLayout(this.hudLayout);
    if (this.els.sliderTouchSize && document.activeElement !== this.els.sliderTouchSize) {
      this.els.sliderTouchSize.value = String(touchSize);
    }
    if (this.els.pauseTouchSize && document.activeElement !== this.els.pauseTouchSize) {
      this.els.pauseTouchSize.value = String(touchSize);
    }
    const sizeTag = touchSize <= 85 ? 'Kompakt' : touchSize <= 108 ? 'Normal' : touchSize <= 128 ? 'Groß' : 'Sehr groß';
    if (this.els.valTouchSize) {
      this.els.valTouchSize.textContent = `${touchSize}% · ${sizeTag}`;
    }
    if (this.els.valPauseTouchSize) {
      this.els.valPauseTouchSize.textContent = `${touchSize}%`;
    }
    this.els.segTouchSize.forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.touchsize) === touchSize);
    });
    if (this.els.touchSizePreview) {
      this.els.touchSizePreview.style.setProperty('--preview-scale', touchScale.toFixed(2));
    }

    // Sync Camera Distance Sliders & Presets (Options + Pause)
    const camDist = Number.isFinite(settings.cameraDistance)
      ? Math.max(55, Math.min(135, Math.round(settings.cameraDistance)))
      : 100;
    if (this.els.sliderCamDist && document.activeElement !== this.els.sliderCamDist) {
      this.els.sliderCamDist.value = String(camDist);
    }
    if (this.els.pauseCamDist && document.activeElement !== this.els.pauseCamDist) {
      this.els.pauseCamDist.value = String(camDist);
    }
    const camTag = camDist <= 70 ? 'Sehr nah' : camDist <= 90 ? 'Nah' : camDist <= 112 ? 'Normal' : 'Weit';
    if (this.els.valCamDist) {
      this.els.valCamDist.textContent = `${camDist}% · ${camTag}`;
    }
    if (this.els.valPauseCamDist) {
      this.els.valPauseCamDist.textContent = `${camDist}% · ${camTag}`;
    }
    this.els.segCamDist.forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.camdist) === camDist);
    });

    this.els.gaugeTiresWrap.classList.toggle('hidden', !settings.pitStopsEnabled);
    this.els.gaugeFuelWrap.classList.toggle('hidden', !settings.pitStopsEnabled);
    this.els.hudStopPill.classList.toggle('hidden', !settings.pitStopsEnabled);
    if (!settings.pitStopsEnabled) {
      this.els.hudPitAlert.classList.add('hidden');
      this.setPitRequested(false, { silent: true });
      if (this.els.touchPitBtn) this.els.touchPitBtn.classList.add('hidden');
    }

    // Update clean single-line setup summary on Home screen
    if (this.els.quickSetupSummary) {
      const diffMap = { auto: '🤖 Auto', easy: 'Leicht', medium: 'Mittel', pro: 'Profi' };
      const compInfo = TIRE_COMPOUNDS[startComp] || TIRE_COMPOUNDS.soft;
      const parts = [
        `${this.totalLaps} Runden`,
        diffMap[settings.difficulty] || '🤖 Auto',
        `${compInfo.emoji} ${compInfo.label}`
      ];
      if (settings.qualifyingEnabled) parts.push('🏁 Qualifying');
      if (settings.dynamicWeather !== false && settings.pitStopsEnabled) parts.push('🌧️ Wetter');
      if (!settings.pitStopsEnabled) parts.push('Sprint (ohne Box)');
      if (isDrift) parts.push('Drift');
      this.els.quickSetupSummary.textContent = parts.join('  ·  ');
    }
  }

  setGarageTab(tab) {
    this.activeGarageTab = tab;
    this.els.garageTabs.forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    Object.entries(this.els.garageTabBodies).forEach(([key, el]) => {
      if (el) el.classList.toggle('hidden', key !== tab);
    });
  }

  updateGarageLiveStats(saveData) {
    const ratings = computeCarDisplayRatings(saveData.upgrades, saveData.setup);
    for (const [k, val] of Object.entries(ratings)) {
      if (this.els.statBars[k]) this.els.statBars[k].style.width = `${val}%`;
      if (this.els.statVals[k]) this.els.statVals[k].textContent = String(val);
    }
    const c = saveData.custom || {};
    if (this.els.garageCarNum) this.els.garageCarNum.textContent = `#${c.number || 1}`;
    if (this.els.garageCarName) this.els.garageCarName.textContent = c.name || 'DU (APEX)';
  }

  renderGarage(saveData) {
    const money = saveData.money || 0;
    const upg = saveData.upgrades || {};
    const setup = saveData.setup || {};
    const custom = saveData.custom || {};

    this.els.garageMoney.textContent = formatMoney(money);
    this.els.menuMoney.textContent = formatMoney(money);
    const affordable = this._canAffordAnyUpgrade(saveData);
    this.els.btnOpenGarage.classList.toggle('can-afford', affordable);
    if (this.els.btnMenuGarageCta) this.els.btnMenuGarageCta.classList.toggle('can-afford', affordable);
    this.els.btnResultsGarage.classList.toggle('can-afford', affordable);

    this.setGarageTab(this.activeGarageTab || 'upgrades');
    this.updateGarageLiveStats(saveData);

    // 1) Tab: Upgrades (6 performance & strategy categories!)
    this.els.garageGrid.innerHTML = '';
    for (const def of Object.values(UPGRADE_DEFS)) {
      const lvl = Math.max(0, Math.min(def.maxLevel, upg[def.key] || 0));
      const isMax = lvl >= def.maxLevel;
      const nextCost = isMax ? 0 : def.costs[lvl];
      const canBuy = !isMax && money >= nextCost;

      let pipsHtml = '';
      for (let i = 0; i < def.maxLevel; i++) {
        pipsHtml += `<span class="pip ${i < lvl ? 'filled' : ''}"></span>`;
      }

      const card = document.createElement('div');
      card.className = 'upgrade-card';
      card.innerHTML = `
        <div class="upgrade-top">
          <span class="upgrade-icon">${def.icon}</span>
          <span class="upgrade-lvl">Stufe ${lvl}/${def.maxLevel}</span>
        </div>
        <div class="upgrade-name">${def.name}</div>
        <div class="upgrade-desc">${def.desc}</div>
        <div class="upgrade-pips">${pipsHtml}</div>
        <div class="upgrade-effect">${def.effectText(lvl)}</div>
      `;

      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.className = `btn ${isMax ? 'is-max' : 'btn-primary'} upgrade-buy-btn`;
      buyBtn.disabled = !canBuy;
      buyBtn.textContent = isMax ? 'MAXIMAL AUSGEBAUT ✓' : `Verbessern · ${formatMoney(nextCost)}`;
      if (canBuy) {
        buyBtn.addEventListener('click', () => {
          this.cb.onUnlockAudio();
          this.cb.onBuyUpgrade(def.key);
        });
      }
      card.appendChild(buyBtn);
      this.els.garageGrid.appendChild(card);
    }

    // 2) Tab: Balance & F1 Setup Presets + 4 Tactile Sliders
    this.els.setupPresets.innerHTML = '';
    for (const [key, preset] of Object.entries(SETUP_PRESETS)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn';
      btn.innerHTML = `<strong>${preset.label}</strong><span>${preset.desc}</span>`;
      btn.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.cb.onApplySetupPreset(key);
      });
      this.els.setupPresets.appendChild(btn);
    }

    this.els.setupSliders.innerHTML = '';
    for (const def of SETUP_SLIDER_DEFS) {
      const val = Math.max(-5, Math.min(5, Math.round(setup[def.key] || 0)));
      const card = document.createElement('div');
      card.className = 'setup-card';
      const valText = val > 0 ? `+${val}` : val === 0 ? '0 (Neutral)' : String(val);
      card.innerHTML = `
        <div class="setup-head">
          <span class="setup-title">${def.icon} ${def.title}</span>
          <span class="setup-val">${valText}</span>
        </div>
        <input type="range" class="setup-range" min="-5" max="5" step="1" value="${val}">
        <div class="setup-ends">
          <span>◀ ${def.left}</span>
          <span>${def.right} ▶</span>
        </div>
      `;
      const range = card.querySelector('input');
      const valEl = card.querySelector('.setup-val');
      range.addEventListener('input', (e) => {
        const next = parseInt(e.target.value, 10);
        valEl.textContent = next > 0 ? `+${next}` : next === 0 ? '0 (Neutral)' : String(next);
        this.cb.onSetSetup(def.key, next);
      });
      this.els.setupSliders.appendChild(card);
    }

    // 3) Tab: Visual Customizer (Name, Number, Paint, Accent, Helmet, Pirelli Ring)
    if (this.els.customNameInput && document.activeElement !== this.els.customNameInput) {
      this.els.customNameInput.value = custom.name || 'DU (APEX)';
    }
    if (this.els.customNumberInput && document.activeElement !== this.els.customNumberInput) {
      this.els.customNumberInput.value = String(custom.number || 1);
    }
    if (this.els.customColorNative) {
      this.els.customColorNative.value = custom.color || '#e52521';
    }

    const renderSwatches = (container, list, activeHex, onPick) => {
      container.innerHTML = '';
      for (const item of list) {
        const hex = typeof item === 'string' ? item : item.hex;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `swatch-btn${hex.toLowerCase() === (activeHex || '').toLowerCase() ? ' active' : ''}`;
        btn.style.backgroundColor = hex;
        if (typeof item === 'object' && item.name) btn.title = item.name;
        btn.addEventListener('click', () => {
          this.cb.onUnlockAudio();
          onPick(hex);
        });
        container.appendChild(btn);
      }
    };

    renderSwatches(this.els.swatchesCarColor, CAR_COLOR_PRESETS, custom.color, (hex) => this.cb.onSetCustom('color', hex));
    renderSwatches(this.els.swatchesAccent, ACCENT_COLOR_PRESETS, custom.accent, (hex) => this.cb.onSetCustom('accent', hex));
    renderSwatches(this.els.swatchesHelmet, HELMET_COLOR_PRESETS, custom.helmet, (hex) => this.cb.onSetCustom('helmet', hex));

    this.els.swatchesTireRing.innerHTML = '';
    for (const item of TIRE_RING_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `swatch-pill${item.hex.toLowerCase() === (custom.tireRing || '').toLowerCase() ? ' active' : ''}`;
      btn.innerHTML = `<span class="swatch-ring-dot" style="color:${item.hex}"></span>${item.label}`;
      btn.addEventListener('click', () => {
        this.cb.onUnlockAudio();
        this.cb.onSetCustom('tireRing', item.hex);
      });
      this.els.swatchesTireRing.appendChild(btn);
    }
  }

  showScreen(screen) {
    this.flyoverActive = screen === 'flyover';
    this.els.menuOverlay.classList.toggle('hidden', screen !== 'menu');
    this.els.hud.classList.toggle('hidden', screen !== 'race' && screen !== 'pause');
    this.els.pauseOverlay.classList.toggle('hidden', screen !== 'pause');
    this.els.resultsOverlay.classList.toggle('hidden', screen !== 'results');
    if (this.els.qualiGridOverlay) {
      this.els.qualiGridOverlay.classList.toggle('hidden', screen !== 'quali_grid');
    }
    this.els.garageOverlay.classList.toggle('hidden', screen !== 'garage');
    this.els.podiumOverlay.classList.toggle('hidden', screen !== 'podium');
    if (this.els.flyoverOverlay) {
      this.els.flyoverOverlay.classList.toggle('hidden', screen !== 'flyover');
    }
    if (this.els.soundModalOverlay) {
      this.els.soundModalOverlay.classList.add('hidden');
    }
    this.closeTrackPreview();
    if (this._hudEditorOpen) {
      this.closeHudEditor(false);
    }
    if (screen === 'race') {
      this.applyHudLayout(this.hudLayout);
    } else {
      this._pitMinigameActive = false;
      this._pitGoTimer = 0;
      if (this.els.pitHudCard) this.els.pitHudCard.classList.add('hidden');
      if (this.els.carMiniHud) this.els.carMiniHud.classList.add('hidden');
      if (this.els.launchBarWrap) this.els.launchBarWrap.classList.add('hidden');
      if (this.els.startGantryCard) this.els.startGantryCard.classList.add('hidden');
      if (this.els.launchResultPill) this.els.launchResultPill.classList.add('hidden');
    }
  }

  setFlyoverFading(fading) {
    if (this.els.flyoverOverlay) {
      this.els.flyoverOverlay.classList.toggle('is-fading-out', Boolean(fading));
    }
  }

  syncFlyoverUI(track, flyState, trackIdx, trackCount, badgeOverride = null) {
    if (!track || !this.els.flyoverOverlay) return;
    this._flyCache = {};
    this._flyHudAccum = 1;
    const isIntro = Boolean(flyState.isRaceIntro);
    this.flyoverIsRaceIntro = isIntro;
    this.els.flyoverOverlay.classList.toggle('is-race-intro', isIntro);
    this.els.flyoverOverlay.classList.remove('is-fading-out');
    if (this.els.flyoverLiveText) {
      this.els.flyoverLiveText.textContent = isIntro ? 'RENN-VORSCHAU' : 'STRECKEN-KAMERAFAHRT';
    }
    if (this.els.flyoverInfoCard) {
      this.els.flyoverInfoCard.style.borderLeftColor = track.accentColor || '#ff3b30';
    }
    if (this.els.flyoverCounter) {
      this.els.flyoverCounter.textContent = badgeOverride || `${trackIdx + 1} / ${trackCount}`;
    }
    if (this.els.flyoverTitle) {
      this.els.flyoverTitle.textContent = `${track.flag || ''} ${track.name}`.trim();
    }
    if (this.els.flyoverSub) {
      this.els.flyoverSub.textContent = track.tag || '';
    }
    if (this.els.flyoverLen) {
      const km = ((track.totalLength || 1000) / 1000).toFixed(2).replace('.', ',');
      this.els.flyoverLen.textContent = `${km} km`;
    }
    if (this.els.flyoverAlt) {
      this.els.flyoverAlt.classList.toggle('hidden', isIntro || !track.hasElevation);
    }
    if (this.els.flyoverPct) {
      this.els.flyoverPct.classList.toggle('hidden', isIntro);
    }
    if (this.els.btnFlyoverIntroCam) {
      this.els.btnFlyoverIntroCam.classList.toggle('hidden', isIntro);
    }
    const hasBranches = Array.isArray(track.branches) && track.branches.length > 0;
    if (this.els.btnFlyoverBranch) {
      this.els.btnFlyoverBranch.classList.toggle('hidden', !hasBranches);
      this.els.btnFlyoverBranch.classList.toggle('active', Boolean(flyState.includeBranch));
      this.els.btnFlyoverBranch.textContent = flyState.includeBranch ? '🔀 Route: AN' : '🔀 Route: AUS';
    }
    if (this.els.btnFlyoverPlay) {
      this.els.btnFlyoverPlay.textContent = flyState.paused ? '▶' : '⏸';
    }
    if (this.els.btnFlyoverSpeed) {
      const spdTxt = flyState.speedMul === 0.5 ? '0,5×' : `${flyState.speedMul}×`;
      this.els.btnFlyoverSpeed.textContent = spdTxt;
    }
    if (this.els.flyoverCamPills) {
      this.els.flyoverCamPills.forEach((pill) => {
        pill.classList.toggle('active', pill.dataset.cam === flyState.cameraMode);
      });
    }
    if (this.els.btnFlyoverIntroCam) {
      const camLabels = { heli: '🚁 Helikopter', low: '🏎️ Tiefflug', pano: '🌐 Panorama' };
      this.els.btnFlyoverIntroCam.textContent = camLabels[flyState.cameraMode] || '🚁 Helikopter';
    }
    if (this.els.flyoverIntroFill && isIntro) {
      this.els.flyoverIntroFill.style.width = `${Math.round(((flyState.u % 1) + 1) % 1 * 100)}%`;
    }
    if (this.els.btnFlyoverDrive) {
      this.els.btnFlyoverDrive.textContent =
        this.playMode === 'timetrial' ? '⏱️ Zeitfahren starten ▶' : '🏁 Jetzt fahren ▶';
    }
  }

  updateFlyoverTelemetry(track, flyState, liveInfo, dt = 0.016) {
    if (!track || !this.els.flyoverOverlay) return;
    this._flyHudAccum += dt;
    if (this._flyHudAccum < 0.05) return;
    this._flyHudAccum = 0;

    const u = ((flyState.u % 1) + 1) % 1;
    const pct = Math.round(u * 100);
    const sector = u < 0.333 ? 1 : u < 0.666 ? 2 : 3;
    const c = this._flyCache;

    if (flyState.isRaceIntro && liveInfo && liveInfo.shotLabel) {
      const shotTxt = `📍 ${liveInfo.shotIndex + 1} / ${liveInfo.shotCount} · ${liveInfo.shotLabel}`;
      if (c.shotTxt !== shotTxt) {
        c.shotTxt = shotTxt;
        if (this.els.flyoverSector) this.els.flyoverSector.textContent = shotTxt;
      }
      if (this.els.flyoverIntroFill) {
        const fillPct = Math.round((liveInfo.progress || 0) * 100);
        if (c.fillPct !== fillPct) {
          c.fillPct = fillPct;
          this.els.flyoverIntroFill.style.width = `${fillPct}%`;
        }
      }
      return;
    }

    if (c.pct !== pct) {
      c.pct = pct;
      if (this.els.flyoverPct) this.els.flyoverPct.textContent = `${pct}%`;
      if (flyState.isRaceIntro && this.els.flyoverIntroFill) {
        this.els.flyoverIntroFill.style.width = `${pct}%`;
      }
    }
    if (c.sector !== sector) {
      c.sector = sector;
      if (this.els.flyoverSector) this.els.flyoverSector.textContent = `SEKTOR ${sector} / 3`;
    }
    if (this.els.flyoverScrubber && !this._isScrubbingFlyover) {
      const sVal = Math.round(u * 1000);
      if (c.sVal !== sVal) {
        c.sVal = sVal;
        this.els.flyoverScrubber.value = String(sVal);
      }
    }
    if (track.hasElevation && this.els.flyoverAlt && liveInfo) {
      const altMeters = Math.round((liveInfo.y || 0) * 3.2);
      if (c.alt !== altMeters) {
        c.alt = altMeters;
        this.els.flyoverAlt.textContent = `↑ ${altMeters} m`;
      }
    }
    if (this.els.flyoverBranchPill) {
      const brLabel = liveInfo && liveInfo.activeBranch ? (liveInfo.activeBranch.label || '🔀 ABZWEIGUNG') : '';
      if (c.brLabel !== brLabel) {
        c.brLabel = brLabel;
        this.els.flyoverBranchPill.classList.toggle('hidden', !brLabel);
        if (brLabel) this.els.flyoverBranchPill.textContent = brLabel;
      }
    }
  }

  _syncStartGantryVisibility() {
    if (!this.els.startGantryCard) return;
    this.els.startGantryCard.classList.toggle('hidden', !this._lightsVisible && !this._launchVisible);
  }

  updateLaunchBar(visible, launchState = null) {
    this._launchVisible = Boolean(visible);
    if (!this.els.launchBarWrap) return;
    this.els.launchBarWrap.classList.toggle('hidden', !visible);
    this._syncStartGantryVisibility();
    if (!visible || !launchState) {
      if (this.els.startGantryCard) {
        this.els.startGantryCard.classList.remove('state-green', 'state-ready', 'state-red');
      }
      return;
    }

    const rpm = Math.max(0, Math.min(1, launchState.rpm ?? 0));
    const pct = Math.max(2, Math.min(98, rpm * 100));
    const inGreen = rpm >= 0.56 && rpm <= 0.85 && !launchState.overRevHold;
    const isRed = rpm > 0.85 || !!launchState.overRevHold;
    const goodTaps = launchState.goodTaps || 0;
    const isReady = inGreen && goodTaps >= 3;

    if (this.els.launchNeedle) {
      this.els.launchNeedle.style.left = `${pct}%`;
    }
    if (this.els.launchFill) {
      this.els.launchFill.style.width = `${pct}%`;
      this.els.launchFill.classList.toggle('in-green', inGreen);
      this.els.launchFill.classList.toggle('in-red', isRed);
    }

    if (this.els.startGantryCard) {
      this.els.startGantryCard.classList.toggle('state-green', inGreen);
      this.els.startGantryCard.classList.toggle('state-ready', isReady);
      this.els.startGantryCard.classList.toggle('state-red', isRed || !!launchState.falseStart);
    }
    this.els.launchBarWrap.classList.toggle('tap-pulse', (launchState.pulse || 0) > 0.35);

    if (this.els.launchPips) {
      this.els.launchPips.forEach((pip, idx) => {
        if (!pip) return;
        pip.classList.toggle('lit', goodTaps > idx && !isRed);
        pip.classList.toggle('warn', isRed || !!launchState.falseStart);
      });
    }

    if (this.els.launchLabel) {
      if (launchState.falseStart) {
        this.els.launchLabel.textContent = 'FRÜHSTART!';
        this.els.launchLabel.style.color = '#fb7185';
      } else if (launchState.overRevHold || isRed) {
        this.els.launchLabel.textContent = 'ÜBERDREHT';
        this.els.launchLabel.style.color = '#fb7185';
      } else if (isReady) {
        this.els.launchLabel.textContent = launchState.allFiveLit ? 'BEREIT · LIGHTS OUT' : 'OPTIMAL ✓';
        this.els.launchLabel.style.color = '#4ade80';
      } else if (inGreen) {
        this.els.launchLabel.textContent = 'SWEET SPOT';
        this.els.launchLabel.style.color = '#86efac';
      } else {
        this.els.launchLabel.textContent = launchState.allFiveLit ? 'LIGHTS OUT BEREIT' : 'GAS TIPPEN';
        this.els.launchLabel.style.color = launchState.allFiveLit ? '#fde047' : '#f1f5f9';
      }
    }

    if (this.els.launchSub) {
      if (launchState.falseStart || launchState.lastCue === 'early') {
        this.els.launchSub.textContent = 'Zu früh gestartet';
        this.els.launchSub.style.color = '#fca5a5';
      } else if (launchState.lastCue === 'hold') {
        this.els.launchSub.textContent = 'Tippen, nicht halten';
        this.els.launchSub.style.color = '#fca5a5';
      } else if (launchState.lastCue === 'fast') {
        this.els.launchSub.textContent = 'Ruhiger tippen';
        this.els.launchSub.style.color = '#fdba74';
      } else if (launchState.lastCue === 'slow') {
        this.els.launchSub.textContent = 'Etwas schneller';
        this.els.launchSub.style.color = '#fde047';
      } else if (launchState.allFiveLit) {
        this.els.launchSub.textContent = 'Auf Lichter-Aus achten!';
        this.els.launchSub.style.color = '#fde047';
      } else if (inGreen) {
        this.els.launchSub.textContent = 'Im grünen Bereich halten';
        this.els.launchSub.style.color = '#86efac';
      } else {
        this.els.launchSub.textContent = 'Grünen Optimal-Bereich treffen';
        this.els.launchSub.style.color = '#94a3b8';
      }
    }
  }

  showLaunchResult(kind, title, sub = '', duration = 1.75) {
    if (!this.els.launchResultPill) {
      this.showBanner(title, duration);
      return;
    }
    this.els.raceBanner.classList.add('hidden');
    this.bannerTimer = 0;
    this.els.launchResultPill.className = `launch-result-pill is-${kind || 'good'}`;
    if (this.els.launchResultTitle) this.els.launchResultTitle.textContent = title;
    if (this.els.launchResultSub) this.els.launchResultSub.textContent = sub || '';
    this.launchResultTimer = duration;
  }

  setTrackHeader(track, totalLaps, championshipInfo = null, sessionTag = null) {
    this.totalLaps = totalLaps;
    this._hudAccum = 1;
    this._hudCache = {};
    const prefix = track.flag ? `${track.flag} ` : '';
    if (sessionTag) {
      this.els.hudTrackShort.textContent = `${prefix}${track.shortName} · ${sessionTag}`;
      this.els.pauseSubtitle.textContent = `${prefix}${track.name} · ${sessionTag}`;
      return;
    }
    this.els.hudTrackShort.textContent = championshipInfo
      ? `${prefix}${track.shortName} (${championshipInfo.raceNumber}/${championshipInfo.totalRaces})`
      : `${prefix}${track.shortName}`;
    this.els.pauseSubtitle.textContent = `${prefix}${track.name} · ${totalLaps} Runden`;
  }

  updateStartLights(litCount, isGo, visible, isLightsOut = false) {
    this._lightsVisible = Boolean(visible);
    this.els.startLights.classList.toggle('hidden', !visible);
    this._syncStartGantryVisibility();
    if (this.els.startGantryCard) {
      this.els.startGantryCard.classList.toggle('is-lights-out', Boolean(visible && isLightsOut));
    }
    if (!visible) return;
    this.els.startLights.classList.toggle('is-lights-out', Boolean(isLightsOut));
    this.els.lightDots.forEach((dot, idx) => {
      dot.classList.toggle('red', !isGo && !isLightsOut && idx < litCount);
      dot.classList.toggle('green', Boolean(isGo && !isLightsOut));
      dot.classList.toggle('lights-out', Boolean(isLightsOut));
    });
  }

  updateFpsDisplay(fps) {
    if (!this.els.hudFps) return;
    const rounded = Math.max(1, Math.round(fps || 0));
    if (this._lastFpsText === rounded) return;
    this._lastFpsText = rounded;
    this.els.hudFps.textContent = `${rounded} FPS`;
    this.els.hudFps.classList.toggle('warn', rounded < 50);
  }

  showBanner(text, duration = 1.6) {
    this.els.raceBanner.textContent = text;
    this.els.raceBanner.classList.remove('hidden');
    this.bannerTimer = duration;
  }

  tickBanner(dt) {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.els.raceBanner.classList.add('hidden');
      }
    }
    if (this.launchResultTimer > 0) {
      this.launchResultTimer -= dt;
      if (this.launchResultTimer <= 0 && this.els.launchResultPill) {
        this.els.launchResultPill.classList.add('hidden');
      }
    }
    if (this._pitGoTimer > 0) {
      this._pitGoTimer = Math.max(0, this._pitGoTimer - dt);
    }
  }

  updateHUD(playerCar, cars, track, renderer, extras = {}, dt = 0.016) {
    if (playerCar) {
      this.lastPlayerSpeed = playerCar.speed || 0;
      if (this.els.touchBrakeBtn) {
        this.els.touchBrakeBtn.classList.toggle('reversing', (playerCar.speed || 0) < -0.6);
      }
    }
    const mode = extras.sessionMode || 'race'; // 'race' | 'timetrial' | 'qualifying'
    const weather = extras.weather || null;
    const ghostData = extras.ghostData || null;
    const pitMg = extras.pitMinigame || null;
    const showCarHud = extras.showCarHud !== false;

    // 1) Unified Clean F1 Pit-Stop HUD Card (60 FPS smooth ring + timing sweep + compact tire buttons!)
    this._updateUnifiedPitCard(playerCar, pitMg, mode);

    // 2) Subtle Diegetic Mini-HUD directly beside Player Car (Tire + ERS + Apex/Understeer feedback)
    if (this._carFeedbackTimer > 0) {
      this._carFeedbackTimer = Math.max(0, this._carFeedbackTimer - dt);
    }
    if (this.els.carMiniHud) {
      const showMini = Boolean(showCarHud && playerCar && playerCar.pitState === 'none' && !playerCar.finished);
      this.els.carMiniHud.classList.toggle('hidden', !showMini);
      if (showMini) {
        const sp = renderer.projectToScreen(playerCar.x, (playerCar.y || 0) + 0.35, playerCar.z);
        this.els.carMiniHud.style.transform = `translate3d(${sp.x.toFixed(1)}px, ${(sp.y + 28).toFixed(1)}px, 0) translateX(-50%)`;
        if (this.els.carMiniTireRow) {
          this.els.carMiniTireRow.classList.toggle('hidden', !(this.pitStopsEnabled && mode === 'race'));
        }
        if (this.els.carMiniFeedback) {
          const showFb = this._carFeedbackTimer > 0 && Boolean(this._carFeedbackText);
          this.els.carMiniFeedback.classList.toggle('hidden', !showFb);
          if (showFb) {
            this.els.carMiniFeedback.textContent = this._carFeedbackText;
            this.els.carMiniFeedback.className = `car-mini-feedback is-${this._carFeedbackKind}`;
          }
        }
      }
    }

    // Throttle DOM text/gauge updates & minimap redraw to ~20 Hz (zero DOM layout thrashing -> silky 60/120 FPS!)
    this._hudAccum += dt;
    if (this._hudAccum < 0.048) return;
    this._hudAccum = 0;

    const c = this._hudCache;
    let posHtml, lapHtml;
    if (mode === 'timetrial') {
      posHtml = `⏱️<small> TT</small>`;
      lapHtml = `${playerCar.lap}<small>∞</small>`;
    } else if (mode === 'qualifying') {
      posHtml = `🏁<small> Q1</small>`;
      lapHtml = `1<small>/1</small>`;
    } else {
      posHtml = `P${playerCar.position}<small>/${cars.length}</small>`;
      const dispLap = Math.min(this.totalLaps, playerCar.lap);
      lapHtml = `${dispLap}<small>/${this.totalLaps}</small>`;
    }
    if (c.posHtml !== posHtml) { c.posHtml = posHtml; this.els.hudPos.innerHTML = posHtml; }
    if (c.lapHtml !== lapHtml) { c.lapHtml = lapHtml; this.els.hudLap.innerHTML = lapHtml; }

    const stopsStr = String(playerCar.pitCount);
    if (c.stopsStr !== stopsStr) { c.stopsStr = stopsStr; this.els.hudStops.textContent = stopsStr; }

    const lapTimeStr = formatTime(playerCar.currentLapTime);
    if (c.lapTimeStr !== lapTimeStr) { c.lapTimeStr = lapTimeStr; this.els.hudLapTime.textContent = lapTimeStr; }

    // Live gap to leader OR Ghost-Car time delta in Time Trial / Qualifying!
    if (mode === 'timetrial') {
      if (ghostData && Number.isFinite(ghostData.lapTime)) {
        const refProgressTime = ghostData.lapTime * (playerCar.trackS / track.totalLength);
        const delta = playerCar.currentLapTime - refProgressTime;
        const sign = delta <= 0 ? '' : '+';
        const cls = delta <= 0 ? 'delta-fast' : 'delta-slow';
        const gapHtml = `👻 <b class="${cls}">${sign}${delta.toFixed(2)}s</b> · REC ${formatTime(ghostData.lapTime)}`;
        if (c.gapHtml !== gapHtml) { c.gapHtml = gapHtml; this.els.hudGap.innerHTML = gapHtml; }
      } else {
        const gapTxt = `ZEITFAHREN · BEST ${formatTime(playerCar.bestLapTime)}`;
        if (c.gapHtml !== gapTxt) { c.gapHtml = gapTxt; this.els.hudGap.textContent = gapTxt; }
      }
    } else if (mode === 'qualifying') {
      const gapTxt = `QUALIFYING · FLIEGENDE RUNDE`;
      if (c.gapHtml !== gapTxt) { c.gapHtml = gapTxt; this.els.hudGap.textContent = gapTxt; }
    } else {
      let leader = null;
      for (let i = 0; i < cars.length; i++) {
        if (cars[i].position === 1) { leader = cars[i]; break; }
      }
      let gapTxt;
      if (leader && leader !== playerCar && playerCar.totalProgress > 0) {
        const distBehind = Math.max(0, leader.totalProgress - playerCar.totalProgress);
        const estSec = distBehind / 42;
        gapTxt = `GAP +${estSec.toFixed(1)}s · BEST ${formatTime(playerCar.bestLapTime)}`;
      } else {
        gapTxt = `FÜHRUNG · BEST ${formatTime(playerCar.bestLapTime)}`;
      }
      if (c.gapHtml !== gapTxt) { c.gapHtml = gapTxt; this.els.hudGap.textContent = gapTxt; }
    }

    // Weather Pill (shown cleanly whenever rain is approaching/active/drying!)
    if (this.els.hudWeatherPill) {
      const showWeather = weather && weather.state !== 'dry';
      this.els.hudWeatherPill.classList.toggle('hidden', !showWeather);
      if (showWeather) {
        const wTxt =
          weather.state === 'warning'
            ? '⛅ REGEN NAHT'
            : weather.state === 'rain'
            ? '🌧️ REGEN'
            : '🌦️ TROCKNET';
        if (c.wTxt !== wTxt) { c.wTxt = wTxt; this.els.hudWeatherVal.textContent = wTxt; }
      }
    }

    // Light Damage Pill (shown cleanly whenever damage > 12%, repaired in pit!)
    if (this.els.hudDamagePill) {
      const dmgPct = Math.round((playerCar.damage || 0) * 100);
      this.els.hudDamagePill.classList.toggle('hidden', dmgPct < 12);
      if (dmgPct >= 12) {
        const dTxt = `🔧 -${Math.max(1, Math.round((playerCar.damage || 0) * 10))}% TEMPO`;
        if (c.dTxt !== dTxt) { c.dTxt = dTxt; this.els.hudDamageVal.textContent = dTxt; }
      }
    }

    const kmhStr = String(Math.round(Math.max(0, playerCar.speed) * PHYSICS.displayKmhScale));
    if (c.kmhStr !== kmhStr) { c.kmhStr = kmhStr; this.els.hudSpeed.textContent = kmhStr; }

    // ERS-Boost Gauge (auto MGU-K brake regen + thumb tap deploy!) & Live Touch ERS Ring
    const ersFrac = Math.max(0, Math.min(1, playerCar.drsCharge || 0));
    const drsPct = Math.round(ersFrac * 100);
    const ersMinPct = Math.round((PHYSICS.ersMinActivation ?? 0.18) * 100);
    const drsActive = Boolean(playerCar.drsActive || (playerCar.drsActiveTimer || 0) > 0);
    const ersHarvesting = Boolean(playerCar.ersHarvesting && !drsActive && drsPct < 100);
    const drsReady = drsPct >= ersMinPct && !drsActive;
    if (this.els.hudDrsPct) {
      const drsLbl = drsActive ? '⚡ AN' : ersHarvesting ? '🔋 +' : '⚡ ERS';
      if (this.els.hudDrsLabel && c.drsLbl !== drsLbl) {
        c.drsLbl = drsLbl;
        this.els.hudDrsLabel.textContent = drsLbl;
      }
      const drsTxt = `${drsPct}%`;
      if (c.drsTxt !== drsTxt) { c.drsTxt = drsTxt; this.els.hudDrsPct.textContent = drsTxt; }
      const drsW = `${drsPct}%`;
      if (c.drsW !== drsW) { c.drsW = drsW; this.els.hudDrsBar.style.width = drsW; }
      this.els.gaugeDrsWrap.classList.toggle('ready', drsReady);
      this.els.gaugeDrsWrap.classList.toggle('active', drsActive);
      this.els.gaugeDrsWrap.classList.toggle('harvesting', ersHarvesting);
    }
    if (this.els.touchBoostBtn) {
      this.els.touchBoostBtn.classList.toggle('ready', drsReady || drsActive);
      this.els.touchBoostBtn.classList.toggle('active', drsActive);
      this.els.touchBoostBtn.classList.toggle('harvesting', ersHarvesting);
      if (this.els.touchErsRing) {
        const dashOff = (ERS_RING_CIRCUMFERENCE * (1 - ersFrac)).toFixed(1);
        if (c.ersRingOff !== dashOff) {
          c.ersRingOff = dashOff;
          this.els.touchErsRing.style.strokeDashoffset = dashOff;
        }
      }
    }
    if (this.els.carMiniErsFill) {
      const miniErsW = `${drsPct}%`;
      if (c.miniErsW !== miniErsW) { c.miniErsW = miniErsW; this.els.carMiniErsFill.style.width = miniErsW; }
      this.els.carMiniErsFill.classList.toggle('harvesting', ersHarvesting);
      this.els.carMiniErsFill.classList.toggle('active', drsActive);
    }

    // Active ERS, Apex, Launch, Drift Charge, Drift Boost & Slipstream Slingshot Badge (diff-cached -> zero idle DOM writes!)
    let badgeText = '';
    let badgeClass = '';
    if (drsActive) {
      badgeClass = 'boost-super';
      badgeText = `⚡ ERS BOOST AKTIV (${drsPct}%)`;
    } else if ((playerCar.launchBoostTimer || 0) > 0) {
      badgeClass = 'boost-super';
      badgeText = '🚀 RAKETENSTART BOOST!';
    } else if ((playerCar.apexBoostTimer || 0) > 0.35) {
      badgeClass = 'boost-apex';
      badgeText = '🎯 PERFECT APEX · EXIT BOOST!';
    } else if (playerCar.driftBoostTimer > 0) {
      const bonusPct = Math.round(14 + (playerCar.driftBoostPower || 0) * 21);
      if (playerCar.driftBoostTier >= 3) {
        badgeClass = 'boost-ultra';
        badgeText = `🚀 ULTRA DRIFT BOOST +${bonusPct}%!`;
      } else if (playerCar.driftBoostTier >= 2) {
        badgeClass = 'boost-super';
        badgeText = `⚡ SUPER DRIFT BOOST +${bonusPct}%!`;
      } else {
        badgeText = `🔥 DRIFT BOOST +${bonusPct}%!`;
      }
    } else if (playerCar.inSlipstream) {
      badgeClass = 'boost-slip';
      const pct = Math.round(playerCar.slipstreamCharge * 100);
      badgeText = pct >= 30 ? '💨 WINDSCHATTEN · AUSSCHEREN ZUM ÜBERHOLEN!' : `💨 WINDSCHATTEN ${pct}%`;
    } else if (playerCar.slipstreamBoostTimer > 0) {
      badgeClass = 'boost-slip';
      badgeText = '⚡ SLINGSHOT BOOST +16%!';
    } else if (playerCar.tiresRuined && Math.abs(playerCar.steerAngle || 0) > 0.16 && Math.abs(playerCar.speed || 0) > 10) {
      badgeText = '🛞 REIFEN KAPUTT · KEIN DRIFT!';
    } else if (playerCar.isDrifting && playerCar.driftIntensity > 0.16) {
      const pct = Math.min(100, Math.round((playerCar.driftCharge / 2.5) * 100));
      if (playerCar.driftCharge >= 1.85) {
        badgeClass = 'boost-ultra';
        badgeText = `🚀 ULTRA-BOOST BEREIT! (${pct}%)`;
      } else if (playerCar.driftCharge >= 0.95) {
        badgeClass = 'boost-super';
        badgeText = `⚡ SUPER-BOOST LÄDT (${pct}%)`;
      } else if (playerCar.driftCharge >= 0.22) {
        badgeText = `🔥 MINI-BOOST LÄDT (${pct}%)`;
      } else {
        badgeText = `🔥 DRIFT LÄDT...`;
      }
    } else if (playerCar.activeBranchLabel) {
      badgeClass = 'boost-slip';
      badgeText = `🔀 ABZWEIGUNG · ${playerCar.activeBranchLabel}`;
    }
    const badgeKey = `${badgeClass}|${badgeText}`;
    if (c.badgeKey !== badgeKey) {
      c.badgeKey = badgeKey;
      const badge = this.els.hudDriftBadge;
      badge.classList.remove('boost-super', 'boost-ultra', 'boost-slip', 'boost-apex');
      if (badgeText) {
        badge.classList.remove('hidden');
        if (badgeClass) badge.classList.add(badgeClass);
        badge.textContent = badgeText;
      } else {
        badge.classList.add('hidden');
      }
    }

    if (this.pitStopsEnabled && mode === 'race') {
      const tire = Math.round(playerCar.tireHealth);
      const fuel = Math.round(playerCar.fuel);
      const comp = TIRE_COMPOUNDS[playerCar.tireCompound] || TIRE_COMPOUNDS.soft;

      if (this.els.hudCompTag && c.compId !== comp.id) {
        c.compId = comp.id;
        this.els.hudCompTag.textContent = comp.short;
        this.els.hudCompTag.className = `comp-tag comp-${comp.id}`;
      }
      const cliffPct = PHYSICS.tireCliffHealth ?? 30;
      const tireTxt = `${tire}%`;
      if (c.tireTxt !== tireTxt) {
        c.tireTxt = tireTxt;
        this.els.hudTirePct.textContent = tireTxt;
        this.els.hudTireBar.style.width = tireTxt;
      }
      const tireCol = tire <= cliffPct ? '#ff3b30' : comp.color;
      if (c.tireCol !== tireCol) { c.tireCol = tireCol; this.els.hudTireBar.style.backgroundColor = tireCol; }
      this.els.gaugeTiresWrap.classList.toggle('low', tire < 42 && tire > cliffPct);
      this.els.gaugeTiresWrap.classList.toggle('critical', tire <= cliffPct);
      if (this.els.carMiniTireFill) {
        this.els.carMiniTireFill.style.width = tireTxt;
        this.els.carMiniTireFill.style.backgroundColor = tireCol;
      }
      if (this.els.carMiniComp && c.miniCompId !== comp.id) {
        c.miniCompId = comp.id;
        this.els.carMiniComp.textContent = comp.short;
        this.els.carMiniComp.className = `car-mini-dot comp-${comp.id}`;
      }
      const tBurn =
        playerCar.tireDrainNorm > 0.65 ? '▼▼▼' : playerCar.tireDrainNorm > 0.35 ? '▼▼' : playerCar.tireDrainNorm > 0.14 ? '▼' : '';
      if (c.tBurn !== tBurn) { c.tBurn = tBurn; this.els.hudTireBurn.textContent = tBurn; }

      const fuelTxt = `${fuel}%`;
      if (c.fuelTxt !== fuelTxt) {
        c.fuelTxt = fuelTxt;
        this.els.hudFuelPct.textContent = fuelTxt;
        this.els.hudFuelBar.style.width = fuelTxt;
      }
      const fuelCol = fuel < 25 ? '#ff3b30' : fuel < 45 ? '#f97316' : '#38bdf8';
      if (c.fuelCol !== fuelCol) { c.fuelCol = fuelCol; this.els.hudFuelBar.style.backgroundColor = fuelCol; }
      this.els.gaugeFuelWrap.classList.toggle('low', fuel < 35 && fuel >= 25);
      this.els.gaugeFuelWrap.classList.toggle('critical', fuel < 25);
      const fBurn =
        playerCar.fuelDrainNorm > 0.72 ? '▼▼' : playerCar.fuelDrainNorm > 0.32 ? '▼' : '';
      if (c.fBurn !== fBurn) { c.fBurn = fBurn; this.els.hudFuelBurn.textContent = fBurn; }

      const onFinalLap = this.totalLaps < 900 && playerCar.lap >= this.totalLaps;
      let alertText = '';
      let alertWarnOrange = false;
      if (playerCar.towState && playerCar.towState !== 'none') {
        alertWarnOrange = true;
        alertText =
          playerCar.towState === 'stopping' || playerCar.towState === 'arriving'
            ? '⛽ TANK LEER · ABSCHLEPPWAGEN KOMMT'
            : '🚛 ABSCHLEPPWAGEN → BOXENSTOPP';
      } else if (playerCar.pitState !== 'none') {
        alertText = ''; // Unified Pit-Stop Card handles clean pit status without duplicate pill!
      } else if (playerCar.inLimpMode) {
        alertText = 'TANK LEER · ABSCHLEPPWAGEN!';
      } else if (playerCar.tiresRuined) {
        alertText = onFinalLap ? '🛞 REIFEN KAPUTT · ZIEL LINIE!' : '🛞 REIFEN KAPUTT · SPEED-LIMIT!';
      } else if (!onFinalLap && (tire <= cliffPct || fuel < 25)) {
        alertWarnOrange = tire > 15 && fuel >= 14;
        alertText =
          tire <= cliffPct && fuel < 25 ? 'BOX! REIFEN & TANK' : tire <= cliffPct ? 'BOX! REIFEN >70% ABBAU' : 'BOX! BENZIN <25%';
      }
      const alertKey = `${alertWarnOrange ? 1 : 0}|${alertText}`;
      if (c.alertKey !== alertKey) {
        c.alertKey = alertKey;
        if (alertText) {
          this.els.hudPitAlert.classList.remove('hidden');
          this.els.hudPitAlert.classList.toggle('warn-orange', alertWarnOrange);
          this.els.hudPitAlert.textContent = alertText;
        } else {
          this.els.hudPitAlert.classList.add('hidden');
          this.els.hudPitAlert.classList.remove('warn-orange');
        }
      }
    }

    // Update Right-Side Auto-Box Toggle Button ("BOX" / "BOX AKTIV" / "EINFAHRT" / "IN BOX")
    const onFinalLapNow = this.totalLaps < 900 && playerCar && playerCar.lap >= this.totalLaps;
    const showPitBtn = Boolean(mode === 'race' && this.pitStopsEnabled && playerCar && !playerCar.finished);
    const inPitNow = Boolean(playerCar && playerCar.pitState !== 'none');
    const inTowNow = Boolean(playerCar && playerCar.towState && playerCar.towState !== 'none');
    const canTogglePit = showPitBtn && !inPitNow && !inTowNow && !onFinalLapNow && !playerCar.hasPittedThisLap;
    this._pitAllowed = canTogglePit;
    if (!canTogglePit && this.pitRequested) {
      this.pitRequested = false;
    }

    if (this.els.touchPitBtn) {
      const cliffPct = PHYSICS.tireCliffHealth ?? 30;
      const pitNeeded = canTogglePit && !this.pitRequested && (playerCar.tireHealth <= cliffPct || playerCar.fuel < 25 || playerCar.tiresRuined);
      const guiding = canTogglePit && this.pitRequested && Boolean(playerCar.autoPitGuiding);
      const btnMode = !showPitBtn
        ? 'hidden'
        : inPitNow
        ? 'in_pit'
        : guiding
        ? 'guiding'
        : this.pitRequested
        ? 'armed'
        : !canTogglePit
        ? 'disabled'
        : pitNeeded
        ? 'needed'
        : 'idle';
      if (c.pitBtnKey !== btnMode) {
        c.pitBtnKey = btnMode;
        this.els.touchPitBtn.classList.toggle('hidden', btnMode === 'hidden');
        this.els.touchPitBtn.classList.toggle('armed', btnMode === 'armed');
        this.els.touchPitBtn.classList.toggle('guiding', btnMode === 'guiding');
        this.els.touchPitBtn.classList.toggle('in-pit', btnMode === 'in_pit');
        this.els.touchPitBtn.classList.toggle('needed', btnMode === 'needed');
        this.els.touchPitBtn.classList.toggle('disabled', btnMode === 'disabled');
        this.els.touchPitBtn.setAttribute('aria-pressed', btnMode === 'armed' || btnMode === 'guiding' ? 'true' : 'false');
        if (this.els.touchPitCode && this.els.touchPitState) {
          if (btnMode === 'guiding') {
            this.els.touchPitCode.textContent = 'BOX';
            this.els.touchPitState.textContent = 'EINFAHRT';
          } else if (btnMode === 'armed') {
            this.els.touchPitCode.textContent = 'BOX';
            this.els.touchPitState.textContent = 'AKTIV';
          } else if (btnMode === 'in_pit') {
            this.els.touchPitCode.textContent = 'BOX';
            this.els.touchPitState.textContent = 'IN BOX';
          } else if (btnMode === 'disabled') {
            this.els.touchPitCode.textContent = 'BOX';
            this.els.touchPitState.textContent = onFinalLapNow ? 'ZIEL' : 'FERTIG';
          } else if (btnMode === 'needed') {
            this.els.touchPitCode.textContent = 'BOX!';
            this.els.touchPitState.textContent = 'STOPP';
          } else {
            this.els.touchPitCode.textContent = 'BOX';
            this.els.touchPitState.textContent = 'AUTO';
          }
        }
      }
    }

    this._drawMinimap(track, cars);
  }

  _updateUnifiedPitCard(playerCar, pitMg, mode) {
    const card = this.els.pitHudCard;
    if (!card) return;
    const isEntering = Boolean(mode === 'race' && playerCar && playerCar.pitState === 'entering');
    const isServicing = Boolean(mode === 'race' && playerCar && playerCar.pitState === 'servicing');
    const isGoFlash = Boolean(mode === 'race' && !isEntering && !isServicing && this._pitGoTimer > 0);
    const visible = isEntering || isServicing || isGoFlash;

    const timingActive = Boolean(isServicing && pitMg && pitMg.active && !pitMg.finished);
    this._pitMinigameActive = timingActive;
    card.classList.toggle('hidden', !visible);
    if (!visible) return;

    const isDropGo = isGoFlash || (isServicing && playerCar.pitPhase === 'drop_go');
    card.classList.toggle('state-go', isDropGo);

    if (this.els.pitCardRingArc) {
      let prog = 0;
      if (isGoFlash || isDropGo) {
        prog = 1;
      } else if (isServicing) {
        const pitDur = playerCar.pitDuration || PHYSICS.pitStopDuration;
        prog = Math.max(0, Math.min(1, playerCar.pitTimer / pitDur));
      } else if (isEntering) {
        prog = 0.08;
      }
      this.els.pitCardRingArc.style.strokeDashoffset = (PIT_CARD_RING_CIRCUMFERENCE * (1 - prog)).toFixed(1);
      this.els.pitCardRingArc.style.stroke = isDropGo ? '#22e564' : isServicing ? '#facc15' : '#38bdf8';
    }

    if (this.els.pitCardTime) {
      if (isDropGo) {
        this.els.pitCardTime.textContent = 'GO!';
      } else if (isServicing) {
        this.els.pitCardTime.textContent = `${playerCar.pitTimer.toFixed(1).replace('.', ',')}s`;
      } else {
        this.els.pitCardTime.textContent = 'LIMIT';
      }
    }

    if (this.els.pitCardStatus) {
      if (isGoFlash) {
        this.els.pitCardStatus.textContent = this._pitGoLabel || 'GO!';
      } else if (isServicing) {
        if (playerCar.pitPhase === 'drop_go') {
          this.els.pitCardStatus.textContent = 'GO!';
        } else if (pitMg && pitMg.finished && pitMg.summaryText) {
          this.els.pitCardStatus.textContent = pitMg.summaryText;
        } else {
          const phaseMap = {
            jack_up: 'AUFBOCKEN',
            wheels_off: 'REIFENWECHSEL',
            wheels_on: 'REIFENWECHSEL',
            bolt: 'REIFENWECHSEL',
            drop_go: 'GO!'
          };
          this.els.pitCardStatus.textContent = phaseMap[playerCar.pitPhase] || 'REIFENWECHSEL';
        }
      } else {
        this.els.pitCardStatus.textContent = 'BOXENEINFAHRT';
      }
    }

    const activePick = playerCar ? (playerCar.nextPitCompound || playerCar.tireCompound || 'soft') : 'soft';
    if (this._hudCache.pitCompPick !== activePick) {
      this._hudCache.pitCompPick = activePick;
      this.els.pitCompBtns.forEach((b) => b.classList.toggle('selected', b.dataset.pitcomp === activePick));
    }

    if (this.els.pitMgPipsWrap) {
      this.els.pitMgPipsWrap.classList.toggle('hidden', !isServicing || !pitMg || !pitMg.active);
    }
    if (this.els.pitCardTiming) {
      this.els.pitCardTiming.classList.toggle('hidden', !timingActive);
    }

    if (isServicing && pitMg && pitMg.active) {
      if (this.els.pitMgPips) {
        this.els.pitMgPips.forEach((pip, idx) => {
          if (!pip) return;
          const r = pitMg.results[idx];
          pip.className = `pit-mg-pip${r ? ` grade-${r}` : idx === pitMg.stepIndex && !pitMg.finished ? ' active' : ''}`;
        });
      }
      if (timingActive) {
        const sweetL = Math.max(0, (pitMg.sweetCenter - pitMg.sweetHalf) * 100);
        const sweetW = Math.min(100 - sweetL, pitMg.sweetHalf * 200);
        const goodL = Math.max(0, (pitMg.sweetCenter - pitMg.goodHalf) * 100);
        const goodW = Math.min(100 - goodL, pitMg.goodHalf * 200);
        if (this.els.pitMgGood) {
          this.els.pitMgGood.style.left = `${goodL.toFixed(1)}%`;
          this.els.pitMgGood.style.width = `${goodW.toFixed(1)}%`;
        }
        if (this.els.pitMgSweet) {
          this.els.pitMgSweet.style.left = `${sweetL.toFixed(1)}%`;
          this.els.pitMgSweet.style.width = `${sweetW.toFixed(1)}%`;
        }
        if (this.els.pitMgCursor) {
          this.els.pitMgCursor.style.left = `${(pitMg.cursor * 100).toFixed(1)}%`;
        }
      }
      card.classList.toggle('flash-perfect', pitMg.feedbackTimer > 0 && pitMg.lastGrade === 'perfect');
      card.classList.toggle('flash-good', pitMg.feedbackTimer > 0 && pitMg.lastGrade === 'good');
      card.classList.toggle('flash-miss', pitMg.feedbackTimer > 0 && pitMg.lastGrade === 'miss');
    } else {
      card.classList.remove('flash-perfect', 'flash-good', 'flash-miss');
    }
  }

  showQualiGrid(qualiData, track) {
    if (!this.els.qualiGridOverlay || !qualiData) return;
    const prefix = track.flag ? `${track.flag} ` : '';
    if (this.els.qualiGridKicker) {
      this.els.qualiGridKicker.textContent = qualiData.isWeekend
        ? `RENNWÖCHENENDE · ONE-SHOT QUALIFYING`
        : `ONE-SHOT QUALIFYING · STARTAUFSTELLUNG`;
    }
    if (this.els.qualiGridTitle) {
      this.els.qualiGridTitle.textContent = `${prefix}${track.name} · Startplatz P${qualiData.playerPos}`;
    }
    if (this.els.qualiGridChip) {
      this.els.qualiGridChip.textContent = qualiData.playerPos === 1
        ? `🥇 POLE POSITION · ${formatTime(qualiData.playerLapTime)}`
        : `⏱️ Deine Runde: ${formatTime(qualiData.playerLapTime)}`;
    }
    if (this.els.btnQualiStartRace) {
      this.els.btnQualiStartRace.textContent = `🏁 Rennen starten (${qualiData.raceLaps} Rd) ▶`;
    }
    if (this.els.qualiGridTbody) {
      this.els.qualiGridTbody.innerHTML = '';
      qualiData.entries.forEach((entry, idx) => {
        const tr = document.createElement('tr');
        if (entry.driver.isPlayer) tr.className = 'is-player';
        const gap = idx === 0 ? 'POLE' : `+${(entry.time - qualiData.poleTime).toFixed(2)}s`;
        tr.innerHTML = `
          <td><b>P${idx + 1}</b></td>
          <td>
            <div class="driver-cell">
              <span class="color-swatch" style="background:${entry.driver.color}"></span>
              <span>${entry.driver.name}</span>
            </div>
          </td>
          <td>${formatTime(entry.time)}</td>
          <td>${gap}</td>
        `;
        this.els.qualiGridTbody.appendChild(tr);
      });
    }
    this.showScreen('quali_grid');
  }

  _ensureStaticMinimap(track) {
    if (this._minimapTrackId === track.id) return;
    this._minimapTrackId = track.id;

    const canvas = this._minimapStaticCanvas;
    const ctx = this._minimapStaticCtx;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const pad = 12;
    const b = track.bounds;
    const scale = Math.min((w - pad * 2) / b.width, (h - pad * 2) / b.height);
    const ox = (w - b.width * scale) * 0.5 - b.minX * scale;
    const oy = (h - b.height * scale) * 0.5 - b.minZ * scale;
    this._minimapScale = scale;
    this._minimapOx = ox;
    this._minimapOy = oy;

    ctx.beginPath();
    for (let i = 0; i < track.samples.length; i += 4) {
      const p = track.samples[i];
      const mx = p.x * scale + ox;
      const my = p.z * scale + oy;
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 4.6;
    ctx.stroke();

    if (track.branches && track.branches.length > 0) {
      for (const br of track.branches) {
        ctx.beginPath();
        for (let i = 0; i < br.samples.length; i += 2) {
          const p = br.samples[i];
          const mx = p.x * scale + ox;
          const my = p.z * scale + oy;
          if (i === 0) ctx.moveTo(mx, my);
          else ctx.lineTo(mx, my);
        }
        // Natural narrower side-road on minimap (no neon color coding!)
        ctx.strokeStyle = 'rgba(255,255,255,0.32)';
        ctx.lineWidth = 3.0;
        ctx.stroke();
      }
    }

    ctx.beginPath();
    for (let i = 0; i < track.pitSamples.length; i += 4) {
      const p = track.pitSamples[i];
      const mx = p.x * scale + ox;
      const my = p.z * scale + oy;
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    }
    ctx.strokeStyle = '#22e564';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    const s0 = track.samples[0];
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(s0.x * scale + ox - 2, s0.z * scale + oy - 4, 4, 8);
  }

  _drawMinimap(track, cars) {
    this._ensureStaticMinimap(track);
    const canvas = this.els.minimapCanvas;
    const ctx = this.minimapCtx;
    const scale = this._minimapScale;
    const ox = this._minimapOx;
    const oy = this._minimapOy;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(this._minimapStaticCanvas, 0, 0);

    let player = null;
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      if (car.isPlayer) { player = car; continue; }
      ctx.beginPath();
      ctx.arc(car.x * scale + ox, car.z * scale + oy, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = car.driver.color;
      ctx.fill();
    }

    if (player) {
      const px = player.x * scale + ox;
      const py = player.z * scale + oy;
      ctx.beginPath();
      ctx.arc(px, py, 4.4, 0, Math.PI * 2);
      ctx.fillStyle = player.driver.color;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
  }

  showResults(result, track, saveData) {
    this.els.resultsKicker.textContent = result.isChampionship
      ? `MEISTERSCHAFT · RENNEN ${result.raceNumber}/${result.totalRaces} · ${result.totalLaps} RUNDEN`
      : `EINZELRENNEN · ${result.totalLaps} RUNDEN`;
    this.els.resultsTitle.textContent =
      `${track.flag ? track.flag + ' ' : ''}${track.name}${result.isNewTrackRecord ? ' · ★ NEUER REKORD!' : ''}`;

    const bonusParts = [];
    if (result.flPrize > 0) bonusParts.push(`+${formatMoney(result.flPrize)} FL`);
    if (result.champBonus > 0) bonusParts.push(`+${formatMoney(result.champBonus)} Pokal`);
    const bonusStr = bonusParts.length > 0 ? ` (${bonusParts.join(', ')})` : '';
    this.els.resultsPrizeChip.textContent = `💰 +${formatMoney(result.earnedMoney)} Preisgeld${bonusStr} · Konto: ${formatMoney(result.totalMoney)}`;
    if (saveData) {
      this.els.btnResultsGarage.classList.toggle('can-afford', this._canAffordAnyUpgrade(saveData));
    }

    if (result.fastestLapRow) {
      const rivalTxt = result.beatRival
        ? ` · ⭐ Rivale geschlagen (+${result.rivalBonus} Pkt)`
        : result.rivalName
        ? ` · ⭐ Rivale: ${result.rivalName}`
        : '';
      this.els.resultsFlChip.textContent = `⚡ FL: ${result.fastestLapRow.driver.name} (${formatTime(result.fastestLapRow.bestLap)}) +1${rivalTxt}`;
    } else {
      this.els.resultsFlChip.textContent = '⚡ Schnellste Runde: --';
    }

    this.els.thTotalPts.classList.toggle('hidden', !result.isChampionship);
    this.els.resultsTbody.innerHTML = '';

    for (const r of result.rows) {
      const tr = document.createElement('tr');
      if (r.driver.isPlayer) tr.className = 'is-player';
      const timeStr =
        r.pos === 1
          ? formatTime(r.finishTime)
          : `+${(r.finishTime - result.winnerTime).toFixed(2)}s`;
      const flBadge = r.hasFastestLap ? '<span class="fl-tag">FL +1</span>' : '';
      const rivalBadge = r.isRival
        ? '<span class="rival-tag">⭐ RIVALE</span>'
        : r.beatRival
        ? '<span class="rival-tag">⭐ +2</span>'
        : '';
      tr.innerHTML = `
        <td><b>P${r.pos}</b></td>
        <td>
          <div class="driver-cell">
            <span class="color-swatch" style="background:${r.driver.color}"></span>
            <span>${r.driver.name}${flBadge}${rivalBadge}</span>
          </div>
        </td>
        <td>${timeStr}</td>
        <td>${formatTime(r.bestLap)}</td>
        <td>${r.pitCount}</td>
        <td><b>+${r.racePoints}</b></td>
        <td class="${result.isChampionship ? '' : 'hidden'}"><b>${r.totalPoints} Pkt</b></td>
      `;
      this.els.resultsTbody.appendChild(tr);
    }

    if (result.isChampionship) {
      this.els.btnResultsNext.textContent = result.hasNextRace
        ? 'Nächstes Rennen ▶'
        : 'Zur Siegerehrung 🏆';
    } else {
      this.els.btnResultsNext.textContent = '↻ Nochmal fahren';
    }

    this.showScreen('results');
  }

  showPodium(result) {
    const top3 = result.standings.slice(0, 3);
    const playerRank = result.standings.findIndex((s) => s.driver.isPlayer) + 1;
    const playerEntry = result.standings[playerRank - 1];

    this.els.podiumHeadline.textContent =
      playerRank === 1
        ? '🏆 MEISTER! PLATZ 1!'
        : playerRank <= 3
        ? `🎉 PODIUM! PLATZ ${playerRank}!`
        : '🏁 MEISTERSCHAFT BEENDET';

    const order = [
      { rank: 2, cls: 'p2', medal: '🥈', data: top3[1] },
      { rank: 1, cls: 'p1', medal: '🏆', data: top3[0] },
      { rank: 3, cls: 'p3', medal: '🥉', data: top3[2] }
    ];

    this.els.podiumStage.innerHTML = order
      .map((slot) => {
        if (!slot.data) return '';
        return `
          <div class="podium-slot ${slot.cls}">
            <div class="podium-medal">${slot.medal}</div>
            <span class="color-swatch" style="background:${slot.data.driver.color};width:18px;height:6px;border-radius:99px"></span>
            <div class="podium-name">${slot.data.driver.name}</div>
            <div class="podium-team">${slot.data.driver.team}</div>
            <div class="podium-pts">${slot.data.points} Pkt</div>
          </div>
        `;
      })
      .join('');

    const trophyMsg =
      result.awardedTrophy === 'gold'
        ? ' · 🏆 Gold-Pokal gespeichert!'
        : result.awardedTrophy === 'silver'
        ? ' · 🥈 Silber-Pokal gespeichert!'
        : result.awardedTrophy === 'bronze'
        ? ' · 🥉 Bronze-Pokal gespeichert!'
        : '';

    const bonusTxt = result.champBonus > 0 ? ` · 💰 +${formatMoney(result.champBonus)} Meisterschafts-Bonus` : '';
    this.els.podiumPlayerSummary.textContent = `Dein Ergebnis: Platz ${playerRank} mit ${playerEntry?.points || 0} Punkten${trophyMsg}${bonusTxt}`;
    this.showScreen('podium');
  }
}
