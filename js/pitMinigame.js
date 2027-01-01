// Interactive F1 Pit-Stop Timing Minigame (2.0s – 3.5s depending on player timing!)
// 2 quick, thumb-friendly timing beats during active pit servicing:
//   Step 1: Reifenwechsel (Wheel Gun timing)
//   Step 2: Freigabe (Jack Drop & Launch timing)
// Auto-resolves cleanly if the player doesn't tap, so nobody ever gets stuck in the pit box.

const STEP_CONFIGS = [
  {
    id: 'tires',
    label: 'REIFENWECHSEL',
    hint: 'Grün treffen',
    speed: 1.24,
    sweetHalf: 0.125,
    goodHalf: 0.255,
    maxTime: 1.55
  },
  {
    id: 'release',
    label: 'FREIGABE',
    hint: 'GO!',
    speed: 1.42,
    sweetHalf: 0.115,
    goodHalf: 0.24,
    maxTime: 1.35
  }
];

export class PitStopMinigame {
  constructor() {
    this.reset();
  }

  reset() {
    this.active = false;
    this.finished = false;
    this.stepIndex = 0;       // 0 = tires, 1 = release
    this.cursor = 0.06;       // 0..1 sweeping position
    this.dir = 1;
    this.sweetCenter = 0.56;  // Randomized per step in [0.42..0.72]
    this.stepElapsed = 0;
    this.results = [];        // Array of 'perfect' | 'good' | 'miss'
    this.lastGrade = null;
    this.feedbackTimer = 0;
    this.computedDuration = 2.6;
    this.baseCrewScale = 1.0;
    this.damagePenalty = 0;
    this.summaryText = '';
    this.pendingEvent = null; // { type: 'hit'|'finished', grade, duration }
  }

  /**
   * Start minigame right when player car halts on its F1 pit-box marks.
   */
  start(car, crewScale = 1.0) {
    this.reset();
    this.active = true;
    this.baseCrewScale = Math.max(0.58, Math.min(1.0, crewScale));
    const dmg = Math.max(0, Math.min(1, car?.damage || 0));
    this.damagePenalty = dmg > 0.08 ? 0.35 + dmg * 0.95 : 0;
    this._setupStep(0);
    // Start with a moderate initial estimate; updates live after Step 1 & Step 2!
    this.computedDuration = this._computeDurationFromResults();
  }

  _setupStep(idx) {
    this.stepIndex = idx;
    this.cursor = 0.05;
    this.dir = 1;
    this.stepElapsed = 0;
    // Slight variation keeps every stop engaging while always giving plenty of reaction time
    this.sweetCenter = idx === 0
      ? 0.50 + (Math.random() - 0.5) * 0.16
      : 0.56 + (Math.random() - 0.5) * 0.18;
  }

  getCurrentStepConfig() {
    return STEP_CONFIGS[this.stepIndex] || STEP_CONFIGS[STEP_CONFIGS.length - 1];
  }

  /**
   * Maps timing grades to clean F1 pit-stop durations centered directly on PHYSICS.pitStopDuration (2.35s)
   * so baseline player & AI stand times are 1:1 identical, with a crisp +/-0.35s timing reward/penalty!
   */
  _computeDurationFromResults() {
    let baseStop = 2.35;
    for (let i = 0; i < STEP_CONFIGS.length; i++) {
      const r = this.results[i];
      if (!r) {
        baseStop += 0.0;
      } else if (r === 'perfect') {
        baseStop -= 0.18;
      } else if (r === 'good') {
        baseStop += 0.0;
      } else {
        baseStop += 0.22;
      }
    }
    // Baseline range: 1.99s (2x perfect) .. 2.35s (2x good = identical to AI!) .. 2.79s (2x miss)
    const scaled = Math.max(1.0, baseStop * this.baseCrewScale) + this.damagePenalty * this.baseCrewScale;
    return Math.round(scaled * 100) / 100;
  }

  /**
   * Triggered by thumb tap on the pit timing button/bar OR keyboard Space / Enter / Up.
   */
  triggerTap() {
    if (!this.active || this.finished) return null;
    // Tiny 0.08s debounce after step switch so a double-tap never skips step 2 by accident
    if (this.stepElapsed < 0.08) return null;

    const cfg = this.getCurrentStepConfig();
    const dist = Math.abs(this.cursor - this.sweetCenter);
    let grade = 'miss';
    if (dist <= cfg.sweetHalf) {
      grade = 'perfect';
    } else if (dist <= cfg.goodHalf) {
      grade = 'good';
    }
    return this._recordGrade(grade);
  }

  _recordGrade(grade) {
    this.results.push(grade);
    this.lastGrade = grade;
    this.feedbackTimer = 0.55;
    this.computedDuration = this._computeDurationFromResults();

    if (this.stepIndex + 1 < STEP_CONFIGS.length) {
      this._setupStep(this.stepIndex + 1);
      this.pendingEvent = { type: 'hit', grade, duration: this.computedDuration, stepDone: this.stepIndex };
    } else {
      this.finished = true;
      const pCount = this.results.filter((r) => r === 'perfect').length;
      const mCount = this.results.filter((r) => r === 'miss').length;
      const durTxt = this.computedDuration.toFixed(1).replace('.', ',');
      if (pCount === 2) {
        this.summaryText = `TOP-STOPP · ${durTxt}s`;
      } else if (mCount === 0) {
        this.summaryText = `SAUBER · ${durTxt}s`;
      } else {
        this.summaryText = `FERTIG · ${durTxt}s`;
      }
      this.pendingEvent = { type: 'finished', grade, duration: this.computedDuration, summary: this.summaryText };
    }
    return this.pendingEvent;
  }

  /**
   * Step sweeping bar at 60 Hz during active pit servicing.
   */
  step(dt, car) {
    this.pendingEvent = null;
    if (!this.active) return null;

    if (this.feedbackTimer > 0) {
      this.feedbackTimer = Math.max(0, this.feedbackTimer - dt);
    }

    if (this.finished) {
      return null;
    }

    const cfg = this.getCurrentStepConfig();
    this.stepElapsed += dt;
    this.cursor += this.dir * cfg.speed * dt;
    if (this.cursor >= 0.98) {
      this.cursor = 0.98;
      this.dir = -1;
    } else if (this.cursor <= 0.02) {
      this.cursor = 0.02;
      this.dir = 1;
    }

    // Auto-resolve step if timer runs out (keeps pit stops brisk even if player doesn't tap!)
    const timeLimit = Math.min(cfg.maxTime, Math.max(0.7, (car ? (car.pitDuration - car.pitTimer) : 1.5)));
    if (this.stepElapsed >= timeLimit) {
      return this._recordGrade('miss');
    }
    return null;
  }

  getRenderState() {
    const cfg = this.getCurrentStepConfig();
    return {
      active: this.active,
      finished: this.finished,
      stepIndex: this.stepIndex,
      totalSteps: STEP_CONFIGS.length,
      label: cfg.label,
      hint: cfg.hint,
      cursor: this.cursor,
      sweetCenter: this.sweetCenter,
      sweetHalf: cfg.sweetHalf,
      goodHalf: cfg.goodHalf,
      results: this.results,
      lastGrade: this.lastGrade,
      feedbackTimer: this.feedbackTimer,
      computedDuration: this.computedDuration,
      summaryText: this.summaryText
    };
  }
}
