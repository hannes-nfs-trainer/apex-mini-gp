// Arcade formula physics with Drift Mode, speed/drift-scaled wear & 8-bay F1 team pit stops

import { PHYSICS, DIFFICULTY_PRESETS, TIRE_COMPOUNDS, getPlayerUpgradeStats } from './config.js';
import { queryTrackSurface, getExactSurfaceY, getFastSurfaceY, samplePitAtS, sampleTrackAtS, sampleBranchAtS, OBSTACLE_GRID_CELL } from './tracks.js';
import { sampleRacingLineAtS } from './racingLine.js';

export function createCarState(driver, gridSlot, gridIndex, track = null) {
  const initTrackIdx = track ? Math.floor((gridSlot.s / track.totalLength) * track.sampleCount) % track.sampleCount : 0;
  const initU = track ? gridSlot.s / track.totalLength : 0.98;
  return {
    id: driver.id,
    driver,
    isPlayer: driver.isPlayer,
    gridIndex,
    pitSlot: driver.pitSlot ?? gridIndex,

    // 3D Transform & motion
    x: gridSlot.x,
    y: gridSlot.y || 0,
    z: gridSlot.z,
    prevX: gridSlot.x,
    prevY: gridSlot.y || 0,
    prevZ: gridSlot.z,
    vx: 0,
    vz: 0,
    heading: gridSlot.heading,
    prevHeading: gridSlot.heading,
    pitch: 0,
    prevPitch: 0,
    roadRoll: 0,
    prevRoadRoll: 0,
    speed: 0,
    throttleInput: 0,
    brakeInput: 0,
    smoothThrottle: 0,
    smoothBrake: 0,
    smoothSteer: 0,
    yawRate: 0,
    reverseHoldTimer: 0,
    accelPitch: 0,
    prevAccelPitch: 0,
    bodyRoll: 0,
    prevBodyRoll: 0,
    steerAngle: 0,
    visualSteerAngle: 0,
    prevVisualSteerAngle: 0,
    wheelSpin: 0,
    slipAmount: 0,
    driftSlipAngle: 0,     // real physical slip angle (rad): atan2(latSpeed, fwdSpeed)
    frontSlideAmount: 0,   // 0..1 front-axle 4-wheel slide engagement past threshold angle
    driftDirection: 0,     // -1 (left) | 0 | +1 (right)
    driftExitHookTimer: 0, // short full-throttle corner-exit traction surge after straightening up
    driftExitHookPower: 0, // 0..1 strength of exit-hook traction boost
    driftIntensity: 0,     // 0..1 active drift intensity
    driftVisualAngle: 0,   // extra visual tail-out yaw while drifting
    prevDriftVisualAngle: 0,
    driftCharge: 0,        // 0..3.0 continuous drift duration charge -> scales boost power & duration!
    driftGraceTimer: 0,    // short grace window so micro-corrections don't lose drift charge
    driftBoostTimer: 0,
    driftBoostPower: 0,    // 0..1 continuous power of currently active drift boost
    driftBoostTier: 0,     // 0 | 1 (mini) | 2 (super) | 3 (ultra)
    isDrifting: false,
    curbRumble: 0,

    // Surface, Boost, DRS, Launch Control, Damage & Juice events
    surface: 'asphalt',
    wasOffroad: false,
    offroadRejoinTimer: 0,
    activeBranchId: null,
    activeBranchLabel: null,
    wallImpact: 0,
    carImpact: 0,
    damage: 0,                // 0..1 light damage (max -10% top speed, repaired in pit stop!)
    repairedDamage: false,
    inSlipstream: false,
    slipstreamCharge: 0,      // 0..1 builds while tucked behind a rival
    slipstreamBoostTimer: 0,  // persists after pulling out -> Slingshot overtake!
    slipstreamTargetId: null,
    drsCharge: PHYSICS.ersStartCharge ?? 0.40, // 0..1 ERS battery (recharges via MGU-K braking, slipstream & apexes!)
    drsActiveTimer: 0,        // legacy timer (kept synced for visual flame compatibility)
    drsActive: false,         // true while ERS boost is deploying
    ersHarvesting: false,     // true while braking recharges ERS via MGU-K
    ersToggleLatch: false,    // rising-edge tap toggle guard
    understeerAmount: 0,      // 0..1 mild front push when braking too late / entering corner too hot
    brakeLockup: false,       // true on heavy late braking -> dual front skidmarks + lockup smoke
    apexBoostTimer: 0,        // corner-exit traction surge awarded for hitting the apex cleanly!
    apexBoostQuality: 0,      // 0..1 quality of the apex hit
    apexCooldown: 0,          // prevents double-triggering in the same corner
    apexHitEvent: false,      // 1-tick event flag for HUD & audio feedback
    understeerEvent: false,   // 1-tick event flag when heavy late-brake understeer occurs
    understeerAlertCooldown: 0,
    launchBoostTimer: 0,      // Launch Control green-zone start boost
    launchBoostPower: 1.0,    // 1.0 = Perfect start, 0.55 = Good start
    launchWheelspinTimer: 0,  // Over-rev redline wheelspin bog at start
    backfireTimer: 0,         // blue exhaust flame pop on hard braking
    backfireCooldown: 0,
    kerbSparks: false,        // yellow-orange floor sparks on fast kerbs
    boostEvent: null,         // 'drift_mini' | 'drift_super' | 'slingshot' | 'drs' | 'apex' | null
    skidding: false,
    pitEvent: null,

    // Tire compound & Fuel strategy
    tireCompound: 'soft',     // 'soft' | 'hard' | 'wet'
    nextPitCompound: null,    // player/AI chosen compound for next pit stop
    tireHealth: 100,
    fuel: 100,
    tireDrainNorm: 0,      // 0..1 for HUD live wear indicator
    fuelDrainNorm: 0,      // 0..1 for HUD live fuel burn indicator
    inLimpMode: false,
    tiresRuined: false,    // true when tireHealth <= 12% -> strong speed limit & NO drifting!

    // Individual F1 team pit box state machine
    pitState: 'none',      // 'none' | 'entering' | 'servicing' | 'exiting'
    pitRequested: false,   // Player Auto-Box toggle armed
    autoPitGuiding: false, // True while Auto-Box is actively guiding car into pit entry
    pitS: 0,
    pitEntryStartS: 0,
    pitEntryOffX: 0,
    pitEntryOffZ: 0,
    pitEntryDecayDist: 26,
    pitTimer: 0,
    pitDuration: PHYSICS.pitStopDuration,
    pitBreakdown: null,
    pitLift: 0,            // 0..1 vertical jack lift animation during tire change
    prevPitLift: 0,
    pitWheelPull: 0,       // 0..1 outward wheel pull-off/mount animation during F1 pit stop
    prevPitWheelPull: 0,
    pitPhase: 'idle',      // 'idle' | 'jack_up' | 'wheels_off' | 'wheels_on' | 'bolt' | 'drop_go'
    pitStartTire: 100,
    pitStartFuel: 100,
    pitCount: 0,
    hasPittedThisLap: false,

    // F1 Recovery Tow Truck state machine (when fuel reaches 0%!)
    towState: 'none',      // 'none' | 'stopping' | 'arriving' | 'towing' | 'pit_towing'
    towTimer: 0,
    towS: 0,
    towX: gridSlot.x,
    towY: gridSlot.y || 0,
    towZ: gridSlot.z,
    towHeading: gridSlot.heading,
    prevTowX: gridSlot.x,
    prevTowY: gridSlot.y || 0,
    prevTowZ: gridSlot.z,
    prevTowHeading: gridSlot.heading,
    towEvent: null,        // 'out_of_fuel' | 'hooked' | 'delivered' | null

    // Lap & race progress
    trackIndex: initTrackIdx,
    trackS: gridSlot.s,
    prevU: initU,
    lap: 1,
    nextCheckpoint: 0,
    passedAllCheckpoints: false,
    lapStartTime: 0,
    currentLapTime: 0,
    lastLapTime: Infinity,
    bestLapTime: Infinity,
    finished: false,
    finishTime: 0,
    totalProgress: -10 - gridIndex,
    position: gridIndex + 1,

    // AI runtime memory
    aiGridLane: gridSlot.lateral,
    aiLaneOffset: gridSlot.lateral,
    aiTargetLane: gridSlot.lateral,
    aiLaunchDelay: driver.isPlayer ? 0 : 0.04 + (gridIndex * 0.022) + Math.random() * 0.08,
    aiDecisionTimer: 0.25 + gridIndex * 0.05,
    aiPassSide: 0,
    aiPassCommitTimer: 0,
    aiMistakeTimer: 0,
    aiMistakeFactor: 1,
    aiWantsPit: false,
    // Realistic staggered critical tire-wear threshold per AI driver (~19%..35% remaining health = 65%..81% wear)
    aiPitTireThresh: driver.isPlayer ? 0 : Math.max(19, Math.min(35, 21 + ((gridIndex * 3) % 7) * 2.1 + (Math.random() - 0.5) * 3.0))
  };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Predictive Smart Auto-Gas Corner Throttle Assist (Player Auto-Gas mode only):
 * Scans upcoming main-track OR active-branch curvature ahead and smoothly lifts off / trail-brakes
 * into tight corners & hairpins so ALL 23 tracks (incl. Monaco, Mt. Fuji, Stelvio, Nürburgring & curvy shortcuts)
 * are cleanly drivable & driftable with Auto-Gas, while keeping 100% full throttle on straights & exits!
 */
function computeAutoGasCornerAssist(car, track, q, fwdSpeed, rawSteer, handlingMode, wetness, compound, pitStopsEnabled) {
  if (fwdSpeed <= 14.5) return { throttle: 1, brake: 0 };

  const onBranch = Boolean(q.onBranch && q.branch);
  const br = onBranch ? q.branch : null;
  const brStartS = br ? (q.branchQuery?.sample?.s ?? q.sample?.s ?? 0) : 0;
  const mainBaseS = q.mainSample ? q.mainSample.s : (q.sample ? q.sample.s : car.trackS);

  const sampleAhead = (dist) => {
    if (br) {
      const targetBrS = brStartS + dist;
      if (targetBrS <= br.totalLength) {
        return sampleBranchAtS(br, targetBrS);
      }
      const overflow = targetBrS - br.totalLength;
      return sampleTrackAtS(track, br.endU * track.totalLength + overflow);
    }
    return sampleTrackAtS(track, mainBaseS + dist);
  };

  // Grip-adjusted lateral speed budget: fast & aggressive enough for lively drifting & competitive pace,
  // yet safe enough to clear tight 12-20m hairpins (Monaco, Stelvio, Mt. Fuji, Tokyo Garage) cleanly!
  let latBudget = handlingMode === 'drift' ? 27.5 : 26.0;
  if (wetness > 0.1 && compound.id !== 'wet') {
    latBudget *= 1 - wetness * 0.28;
  }
  if (pitStopsEnabled && car.tireHealth < 25) {
    latBudget *= 0.80 + 0.20 * (car.tireHealth / 25);
  }
  // Slightly tighter safety margin on narrow walled street/garage/mountain courses & twisty narrow shortcut branches
  const isTightWalled =
    onBranch || track.halfWidth <= 9.2 || track.theme === 'harbor' || track.theme === 'garage' || track.theme === 'night';
  if (isTightWalled) latBudget *= onBranch ? 0.72 : 0.91;

  // Progressive comfortable deceleration budget (stronger braking margin on steep downhill approaches!)
  const curSlope = q.sample?.slope || 0;
  const downhillPenalty = curSlope < -0.04 ? Math.min(0.24, Math.abs(curSlope) * 1.4) : 0;
  const comfortDecel = (onBranch ? 22.0 : 25.0) * (1 - downhillPenalty);

  let vTarget = PHYSICS.maxSpeed * 1.25;
  const lookDists = onBranch ? [6, 14, 24, 38, 54, 72] : [8, 18, 30, 46, 66, 88];
  const halfChord = onBranch ? 5.0 : 6.5;

  for (let i = 0; i < lookDists.length; i++) {
    const d = lookDists[i];
    const pA = sampleAhead(Math.max(0, d - halfChord));
    const pB = sampleAhead(d + halfChord);
    const hA = Math.atan2(pA.tx, pA.tz);
    const hB = Math.atan2(pB.tx, pB.tz);
    const dHead = Math.abs(wrapAngle(hB - hA));
    const chordLen = Math.hypot(pB.x - pA.x, pB.z - pA.z) || (halfChord * 2);
    const curv = dHead / Math.max(6, chordLen);
    if (curv < 0.0065) continue;

    // Account for downhill slope at the corner itself too
    const cornerSlope = ((pA.slope || 0) + (pB.slope || 0)) * 0.5;
    const slopeFactor = cornerSlope < -0.04 ? (1 - Math.min(0.18, Math.abs(cornerSlope) * 0.95)) : 1.0;
    const vApex = Math.max(15.5, Math.min(PHYSICS.maxSpeed * 1.15, Math.sqrt((latBudget * slopeFactor) / curv)));
    const distToBrake = Math.max(0, d - 7.5);
    const vAllowed = Math.sqrt(vApex * vApex + 2 * comfortDecel * distToBrake);
    if (vAllowed < vTarget) vTarget = vAllowed;
  }

  // Gentle mid-corner steer modulation: if player holds very hard steer while still carrying excess speed,
  // slightly ease throttle so the nose bites the apex instead of pushing wide into the outer wall
  if (Math.abs(rawSteer) > 0.78 && fwdSpeed > 26) {
    const steerCap = 36 + (1 - Math.min(1, (Math.abs(rawSteer) - 0.78) / 0.22)) * 18;
    if (steerCap < vTarget) vTarget = Math.min(vTarget, (vTarget + steerCap) * 0.5);
  }

  const excess = fwdSpeed - vTarget;
  if (excess <= 0) {
    return { throttle: 1, brake: 0 };
  }
  if (excess < 3.4) {
    // Silky lift-off phase into flowing bends
    return { throttle: Math.max(0.10, 1 - excess / 3.6), brake: 0 };
  }
  // Smooth progressive corner braking right into ideal apex / drift speed
  const autoBrake = Math.min(0.78, (excess - 2.4) / 11.0);
  return { throttle: 0, brake: autoBrake };
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Snapshot previous physics transforms before a fixed step for silky sub-frame render interpolation
 */
export function snapshotCarStates(cars) {
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    c.prevX = c.x;
    c.prevY = c.y;
    c.prevZ = c.z;
    c.prevHeading = c.heading;
    c.prevPitch = c.pitch;
    c.prevRoadRoll = c.roadRoll || 0;
    c.prevAccelPitch = c.accelPitch || 0;
    c.prevBodyRoll = c.bodyRoll || 0;
    c.prevDriftVisualAngle = c.driftVisualAngle;
    c.prevVisualSteerAngle = c.visualSteerAngle || 0;
    c.prevPitLift = c.pitLift;
    c.prevPitWheelPull = c.pitWheelPull || 0;
    c.prevTowX = c.towX;
    c.prevTowY = c.towY;
    c.prevTowZ = c.towZ;
    c.prevTowHeading = c.towHeading;
  }
}

/**
 * Step a single car's physics by FIXED_DT
 * controls = { throttle: 0..1, brake: 0..1, steer: -1..1, drift?: boolean, wantPit?: boolean }
 * options = { totalLaps, pitStopsEnabled, handlingMode: 'grip'|'drift', difficulty: 'easy'|'medium'|'pro' }
 */
export function stepCarPhysics(car, controls, track, allCars, raceTime, dt, options) {
  const { totalLaps, pitStopsEnabled, handlingMode, difficulty, upgrades, setup, weather, isSoloSession } = options;
  const diff = DIFFICULTY_PRESETS[difficulty] || DIFFICULTY_PRESETS.medium;
  const sharedUpg = getPlayerUpgradeStats(upgrades, setup);
  const upg = car.isPlayer ? sharedUpg : null;
  // Same pit-lane speed limit & baseline pit stop duration for BOTH player & AI!
  const pitUpg = sharedUpg;
  const wetness = Math.max(0, Math.min(1, weather?.wetness || 0));
  const compound = TIRE_COMPOUNDS[car.tireCompound] || TIRE_COMPOUNDS.soft;
  if (car.pitState === 'none') {
    car.pitDuration = pitUpg ? pitUpg.pitDuration : PHYSICS.pitStopDuration;
  }

  car.wallImpact = 0;
  car.carImpact = 0;
  car.pitEvent = null;
  car.towEvent = null;
  car.boostEvent = null;
  car.repairedDamage = false;
  car.skidding = false;
  car.brakeLockup = false;
  car.kerbSparks = false;
  car.inSlipstream = false;
  car.ersHarvesting = false;
  car.apexHitEvent = false;
  car.understeerEvent = false;
  car.slipstreamTargetId = null;
  car.apexCooldown = Math.max(0, (car.apexCooldown || 0) - dt);
  car.understeerAlertCooldown = Math.max(0, (car.understeerAlertCooldown || 0) - dt);
  car.backfireTimer = Math.max(0, (car.backfireTimer || 0) - dt);
  car.backfireCooldown = Math.max(0, (car.backfireCooldown || 0) - dt);
  car.wheelSpin += car.speed * dt * 2.1;

  // Handle F1 Recovery Tow Truck sequence when out of fuel!
  if (car.towState !== 'none') {
    stepTowSequence(car, track, raceTime, dt, totalLaps, pitUpg);
    return;
  }

  // Handle automated F1 pit lane & team pit box sequence (same pit speed & stand time for Player & AI!)
  if (car.pitState !== 'none') {
    stepPitSequence(car, track, raceTime, dt, totalLaps, pitUpg);
    return;
  }
  car.pitLift = 0;
  car.pitWheelPull = 0;
  car.pitPhase = 'idle';

  // Out of fuel -> trigger F1 Recovery Tow Truck back to pit box!
  if (pitStopsEnabled && !car.finished && car.fuel <= 0.01) {
    car.fuel = 0;
    car.inLimpMode = true;
    car.towState = 'stopping';
    car.towTimer = 0;
    car.towEvent = 'out_of_fuel';
    car.pitRequested = false;
    car.autoPitGuiding = false;
    car.driftIntensity = 0;
    car.driftVisualAngle = 0;
    car.frontSlideAmount = 0;
    car.driftSlipAngle = 0;
    car.driftDirection = 0;
    car.driftExitHookTimer = 0;
    car.driftExitHookPower = 0;
    car.driftCharge = 0;
    car.driftBoostTimer = 0;
    car.slipstreamCharge = 0;
    car.slipstreamBoostTimer = 0;
    car.isDrifting = false;
    stepTowSequence(car, track, raceTime, dt, totalLaps, pitUpg);
    return;
  }

  const fwdX = Math.sin(car.heading);
  const fwdZ = Math.cos(car.heading);
  const rightX = -Math.cos(car.heading);
  const rightZ = Math.sin(car.heading);

  let fwdSpeed = car.vx * fwdX + car.vz * fwdZ;
  let latSpeed = car.vx * rightX + car.vz * rightZ;

  const q = queryTrackSurface(track, car.x, car.z, car.trackIndex, 34, false);
  car.trackIndex = q.index;
  car.surface = q.surface;

  const isOffroad = q.surface === 'grass' || q.surface === 'gravel' || q.surface === 'sand';
  const isCurb = q.surface === 'curb';

  // Smooth Pit Lane Entry Trigger (manual OR Auto-Box generous capture -> ZERO missed pit entries!)
  // Blocked on the player's FINAL LAP so you can NEVER accidentally enter the pits right before the finish line and lose!
  const isPlayerFinalLap = car.isPlayer && totalLaps < 900 && car.lap >= totalLaps;
  const canPit = !car.finished && !car.hasPittedThisLap && car.lap >= 1 && car.lap <= totalLaps && !isPlayerFinalLap;
  const wantAutoPit = Boolean(car.isPlayer && controls.wantPit && canPit && pitStopsEnabled);
  car.pitRequested = wantAutoPit;
  car.autoPitGuiding = false;

  const uNow = q.sample.u;
  const distToPitEntryU = ((track.pitEntryU - uNow) + 1) % 1;
  const distToPitEntryM = distToPitEntryU * track.totalLength;

  if (canPit && pitStopsEnabled) {
    const pit = q.pitInfo;
    const nearPitEntry = pit.index >= 1 && pit.index <= 30 && pit.dist < track.pitHalfWidth + 1.5;
    const enteringManually =
      car.isPlayer &&
      nearPitEntry &&
      fwdSpeed > 3 &&
      q.lateral < -(track.halfWidth - 0.6);
    // Generous Auto-Box capture right across the entry mouth (pit.index <= 26 stays cleanly BEFORE the concrete pit wall!)
    const enteringAutoBox =
      wantAutoPit &&
      !q.onBranch &&
      fwdSpeed > 2 &&
      ((pit.index >= 0 && pit.index <= 26 && pit.dist < track.halfWidth + track.pitHalfWidth + 11.5) ||
        (distToPitEntryM < 22 && q.lateral < 2.5));
    const enteringAI = !car.isPlayer && controls.wantPit && pit.index <= 34 && pit.dist < track.pitHalfWidth + 6.5;

    if (enteringManually || enteringAutoBox || enteringAI) {
      const clampedIdx = enteringAutoBox ? Math.min(12, pit.index) : pit.index;
      const startPitS = Math.max(0, track.pitSamples[clampedIdx]?.s ?? pit.sample.s ?? 0);
      const startPt = samplePitAtS(track, startPitS);
      car.pitState = 'entering';
      car.pitRequested = false;
      car.autoPitGuiding = false;
      car.pitS = startPitS;
      car.pitEntryStartS = startPitS;
      car.pitEntryOffX = car.x - startPt.x;
      car.pitEntryOffZ = car.z - startPt.z;
      const offMag = Math.hypot(car.pitEntryOffX, car.pitEntryOffZ);
      car.pitEntryDecayDist = Math.max(26, Math.min(46, offMag * 2.1 + 14));
      car.pitEvent = 'enter';
      car.slipAmount = 0;
      car.driftIntensity = 0;
      car.driftVisualAngle = 0;
      car.frontSlideAmount = 0;
      car.driftSlipAngle = 0;
      car.driftDirection = 0;
      car.driftExitHookTimer = 0;
      car.driftExitHookPower = 0;
      car.isDrifting = false;
      car.skidding = false;
      stepPitSequence(car, track, raceTime, dt, totalLaps, pitUpg);
      return;
    }
  }

  // Top speed & acceleration multipliers (Garage Tuning/Upgrades + AI difficulty + Drift Boost + Slipstream!)
  let topSpeed = PHYSICS.maxSpeed * (upg ? upg.topSpeedMul : 1.0);
  let boostAccelMul = upg ? upg.accelMul : 1.0;

  if (!car.isPlayer && car.driver.ai) {
    topSpeed *= car.driver.ai.pace * diff.paceMul * car.aiMistakeFactor;
  }

  // Active Progressive Drift Boost (scales continuously from +14% Mini up to +35% Ultra!)
  if (car.driftBoostTimer > 0) {
    car.driftBoostTimer = Math.max(0, car.driftBoostTimer - dt);
    const bp = Math.max(0, Math.min(1, car.driftBoostPower || 0));
    topSpeed *= 1.14 + bp * 0.21;
    boostAccelMul *= 1.45 + bp * 0.55;
    if (car.driftBoostTimer === 0) {
      car.driftBoostTier = 0;
      car.driftBoostPower = 0;
    }
  }

  // Full-Throttle Corner-Exit Traction Hook (fires when straightening slightly out of a 4-wheel slide on gas!)
  if ((car.driftExitHookTimer || 0) > 0) {
    car.driftExitHookTimer = Math.max(0, car.driftExitHookTimer - dt);
    const hp = Math.max(0, Math.min(1, car.driftExitHookPower || 0));
    if (car.isPlayer && (controls.throttle || 0) > 0.5) {
      boostAccelMul *= 1 + 0.18 * hp;
      topSpeed *= 1 + 0.03 * hp;
    }
    if (car.driftExitHookTimer === 0) {
      car.driftExitHookPower = 0;
    }
  }

  // Slipstream drafting behind rival + Slingshot Carryover for clean overtaking!
  let closestDraftDist = PHYSICS.slipstreamDist;
  let draftTarget = null;
  if (!isOffroad && fwdSpeed > 18) {
    for (let i = 0; i < allCars.length; i++) {
      const other = allCars[i];
      if (!other || other === car || other.pitState !== 'none' || other.towState !== 'none') continue;
      const dx = other.x - car.x;
      const dz = other.z - car.z;
      const ahead = dx * fwdX + dz * fwdZ;
      if (ahead > 4.2 && ahead < closestDraftDist) {
        const side = Math.abs(dx * rightX + dz * rightZ);
        if (side < PHYSICS.slipstreamWidth) {
          closestDraftDist = ahead;
          draftTarget = other;
        }
      }
    }
  }

  if (draftTarget) {
    car.inSlipstream = true;
    car.slipstreamTargetId = draftTarget.id;
    const prevCharge = car.slipstreamCharge;
    car.slipstreamCharge = Math.min(1, car.slipstreamCharge + dt * 1.35);
    // Charge ERS battery while drafting behind a rival (not while ERS is actively deploying)!
    if (!car.drsActive) {
      car.drsCharge = Math.min(1, (car.drsCharge || 0) + dt * 0.28);
    }
    // Lock in Slingshot Carryover so pulling out sideways KEEPS your overtake speed!
    if (car.slipstreamCharge >= 0.28) {
      if (prevCharge < 0.28 && car.slipstreamBoostTimer <= 0.1) {
        car.boostEvent = 'slingshot';
      }
      car.slipstreamBoostTimer = PHYSICS.slipstreamSlingshotDur * (upg ? upg.boostDurMul : 1.0);
    }
  } else {
    car.slipstreamCharge = Math.max(0, car.slipstreamCharge - dt * 1.1);
  }

  // ERS-Boost System:
  // - Tap ERS button (or Space/E) on straights to deploy (tap again or hit Brake to pause & save battery!)
  // - Automatically recharges via MGU-K every time you brake!
  const boostBtnDown = Boolean(controls.boost);
  const boostRisingEdge = boostBtnDown && !car.ersToggleLatch;
  car.ersToggleLatch = boostBtnDown;

  const isBrakingHardNow = Boolean(controls.reverse) || (controls.brake || 0) > 0.18;
  if (car.drsActive && (isBrakingHardNow || car.inLimpMode || (car.drsCharge || 0) <= 0.005 || fwdSpeed < 8)) {
    // Automatically cancel ERS on braking so zero battery is wasted in corners!
    car.drsActive = false;
    car.drsActiveTimer = 0;
  } else if (car.isPlayer && boostRisingEdge) {
    if (car.drsActive) {
      // Tap again to save remaining ERS charge!
      car.drsActive = false;
      car.drsActiveTimer = 0;
    } else if ((car.drsCharge || 0) >= (PHYSICS.ersMinActivation ?? 0.18) && !car.inLimpMode && fwdSpeed > 10) {
      car.drsActive = true;
      car.boostEvent = 'drs';
    }
  } else if (!car.isPlayer) {
    // AI deploys ERS on straights until battery drops to ~15% or entering a corner
    if (!car.drsActive && boostBtnDown && (car.drsCharge || 0) >= 0.55 && !car.inLimpMode && fwdSpeed > 22) {
      car.drsActive = true;
    } else if (car.drsActive && ((car.drsCharge || 0) <= 0.12 || isBrakingHardNow)) {
      car.drsActive = false;
    }
  }

  if (car.drsActive) {
    const durMul = upg ? upg.boostDurMul : 1.0;
    const drainRate = (PHYSICS.ersDeployDrainRate ?? 0.38) / durMul;
    car.drsCharge = Math.max(0, (car.drsCharge || 0) - drainRate * dt);
    car.drsActiveTimer = car.drsCharge > 0 ? Math.max(0.12, car.drsCharge / drainRate) : 0;
    topSpeed *= PHYSICS.drsSpeedBoost;
    boostAccelMul *= PHYSICS.drsAccelBoost;
    if (car.drsCharge <= 0.005) {
      car.drsCharge = 0;
      car.drsActive = false;
      car.drsActiveTimer = 0;
    }
  } else {
    car.drsActiveTimer = 0;
  }

  // Apex-Hit Corner-Exit Traction Surge (reward for clean braking & clipping the inside apex!)
  if ((car.apexBoostTimer || 0) > 0) {
    car.apexBoostTimer = Math.max(0, car.apexBoostTimer - dt);
    const aq = Math.max(0.4, Math.min(1, car.apexBoostQuality || 0.7));
    if (car.isPlayer && (controls.throttle || 0) > 0.30) {
      topSpeed *= 1 + ((PHYSICS.apexBoostSpeed ?? 1.055) - 1) * aq;
      boostAccelMul *= 1 + ((PHYSICS.apexBoostAccel ?? 1.18) - 1) * aq;
    }
  }

  // Launch Control Green-Zone Start Boost (scales smoothly between Good & Perfect!)
  if ((car.launchBoostTimer || 0) > 0) {
    car.launchBoostTimer = Math.max(0, car.launchBoostTimer - dt);
    const lp = car.launchBoostPower ?? 1.0;
    topSpeed *= 1 + (PHYSICS.launchBoostSpeed - 1) * lp;
    boostAccelMul *= 1 + (PHYSICS.launchBoostAccel - 1) * lp;
  }

  // Launch Control Redline Over-Rev Wheelspin Bog (brief traction loss if player held/mashed gas!)
  if ((car.launchWheelspinTimer || 0) > 0) {
    car.launchWheelspinTimer = Math.max(0, car.launchWheelspinTimer - dt);
    boostAccelMul *= 0.72;
  }

  // Light Damage top-speed penalty (max -10%, repaired cleanly on next pit stop!)
  if ((car.damage || 0) > 0.01) {
    topSpeed *= 1 - car.damage * PHYSICS.maxDamageSpeedLoss;
  }

  if (car.slipstreamBoostTimer > 0) {
    car.slipstreamBoostTimer = Math.max(0, car.slipstreamBoostTimer - dt);
    const slipScale = car.isPlayer ? 1.0 : (diff.slipMul ?? 0.9);
    const slipSpeedFactor = 1 + (PHYSICS.slipstreamSpeedBoost - 1) * slipScale;
    const slipAccelFactor = 1 + (PHYSICS.slipstreamAccelBoost - 1) * slipScale;
    topSpeed *= slipSpeedFactor;
    boostAccelMul *= slipAccelFactor;
  }

  // Fair F1 grid launch parity (no unfair AI rocket-launch straight into player's rear bumper!)
  // Once up to racing speed (speed > 26), difficulty pace kicks in cleanly
  if (!car.isPlayer && fwdSpeed > 26) {
    boostAccelMul *= Math.max(0.96, Math.min(1.06, diff.paceMul));
  }

  // Fuel Limp Mode + Tire Wear Cliff (>= 70% wear -> tireHealth <= 30%) & Ruined Tires!
  const cliffH = PHYSICS.tireCliffHealth ?? 30;
  car.inLimpMode = pitStopsEnabled && car.fuel <= 0.01;
  car.tiresRuined = pitStopsEnabled && car.tireHealth <= 12;
  if (car.inLimpMode) {
    topSpeed *= PHYSICS.limpSpeedFactor;
  } else if (pitStopsEnabled && car.tireHealth < cliffH) {
    if (car.tireHealth <= 12) {
      // Kaputte Reifen (<= 12%): starke Speed-Limitierung (82% bei 12% -> 52% bei 0%!)
      const frac = Math.max(0, car.tireHealth / 12);
      topSpeed *= 0.52 + frac * 0.30;
    } else {
      // Spürbarer Abbau ab 70% Verschleiß (12..30% Restprofil): 82% -> 100%
      const frac = (car.tireHealth - 12) / Math.max(1, cliffH - 12);
      topSpeed *= 0.82 + frac * 0.18;
    }
  }

  // Track smooth asphalt-rejoin pickup when returning from grass/gravel/sand onto the track!
  if (car.isPlayer && car.wasOffroad && !isOffroad) {
    car.offroadRejoinTimer = 0.62;
  }
  if ((car.offroadRejoinTimer || 0) > 0) {
    car.offroadRejoinTimer = isOffroad ? 0 : Math.max(0, car.offroadRejoinTimer - dt);
  }
  car.wasOffroad = isOffroad;

  const asphaltTopSpeed = topSpeed;
  if (isOffroad) {
    const effOffroadDrag = car.isPlayer ? Math.max(track.offroadDrag || 0.56, 0.62) : track.offroadDrag;
    topSpeed *= effOffroadDrag;
  }

  const wantReverse = Boolean(controls.reverse);
  const manualBrake = wantReverse ? 1 : Math.max(0, Math.min(1, controls.brake || 0));
  let rawSteer = Math.max(-1, Math.min(1, controls.steer || 0));
  let rawThrottle = wantReverse ? 0 : Math.max(0, Math.min(1, controls.throttle || 0));
  let rawBrake = manualBrake;

  // Auto-Box Smooth Approach Guiding: when player toggled BOX AKTIV and approaches the pit straight,
  // smoothly guide steering onto the pit-entry line & modulate approach speed so the pit mouth is NEVER missed!
  if (wantAutoPit && !q.onBranch && !wantReverse && (distToPitEntryM < 175 || (q.pitInfo && q.pitInfo.index <= 28 && q.pitInfo.dist < track.halfWidth + 24))) {
    car.autoPitGuiding = true;
    const approachFrac = Math.max(0, Math.min(1, 1 - distToPitEntryM / 175));
    let aimX, aimZ;
    if (distToPitEntryM < 62) {
      const pGoal = track.pitSamples[Math.min(8, Math.max(2, (q.pitInfo?.index || 0) + 2))];
      aimX = pGoal.x;
      aimZ = pGoal.z;
    } else {
      const look = Math.min(36, Math.max(16, distToPitEntryM * 0.45));
      const ptAhead = sampleTrackAtS(track, q.sample.s + look);
      const latShift = -(track.halfWidth * (0.55 + 0.55 * approachFrac));
      aimX = ptAhead.x + ptAhead.nx * latShift;
      aimZ = ptAhead.z + ptAhead.nz * latShift;
    }
    const desiredH = Math.atan2(aimX - car.x, aimZ - car.z);
    const angErr = wrapAngle(desiredH - car.heading);
    const guideSteer = Math.max(-1, Math.min(1, -angErr * 2.55));
    // Smoothly increase auto-guide authority as car closes in on the pit entry mouth
    const guideBlend = 0.45 + 0.55 * Math.pow(approachFrac, 0.7);
    rawSteer = rawSteer * (1 - guideBlend) + guideSteer * guideBlend;

    // Gentle speed control near pit mouth so the car enters cleanly without overshooting
    const targetApproachSpd = Math.max(pitUpg.pitSpeedLimit + 4, 30 + (1 - approachFrac) * 16);
    if (fwdSpeed > targetApproachSpd + 2) {
      rawThrottle = Math.min(rawThrottle, 0.15);
      rawBrake = Math.max(rawBrake, Math.min(0.85, (fwdSpeed - targetApproachSpd) / 14));
    } else if (fwdSpeed < 18 && rawThrottle < 0.5) {
      rawThrottle = 0.75;
    }
  }

  // Smart Adaptive Auto-Gas Corner Assist: prevents slamming into tight hairpins at 300 km/h when Auto-Gas is ON!
  if (car.isPlayer && options.autoGas && !wantReverse && !car.autoPitGuiding && manualBrake < 0.05 && rawThrottle > 0.5 && !isOffroad) {
    const assist = computeAutoGasCornerAssist(
      car, track, q, fwdSpeed, rawSteer, handlingMode, wetness, compound, pitStopsEnabled
    );
    rawThrottle = Math.min(rawThrottle, assist.throttle);
    rawBrake = Math.max(rawBrake, assist.brake);
  }

  // Cut residual throttle IMMEDIATELY when braking or reversing (prevents Auto-Gas from fighting reverse gear!)
  if (rawBrake > 0.1 || wantReverse) {
    car.smoothThrottle = 0;
  } else {
    // Crisp, immediate throttle response (zero lag when rejoining track or coming off grass/brakes!)
    const thrRate = rawThrottle > car.smoothThrottle ? (car.isPlayer ? 22.0 : 14.0) : 16.0;
    car.smoothThrottle += (rawThrottle - car.smoothThrottle) * Math.min(1, dt * thrRate);
    if (car.isPlayer && (car.offroadRejoinTimer || 0) > 0.50 && rawThrottle > 0.2) {
      car.smoothThrottle = Math.max(car.smoothThrottle, rawThrottle);
    }
  }

  const brkRate = rawBrake > car.smoothBrake ? 15.0 : 18.0;
  car.smoothBrake += (rawBrake - car.smoothBrake) * Math.min(1, dt * brkRate);

  // Calm, speed-adaptive steering smoothing (filters micro-tremors at high speed, instant self-centering on release!)
  const spdNormSmooth = Math.min(1, Math.abs(fwdSpeed) / PHYSICS.maxSpeed);
  let steerSmoothRate;
  if (!car.isPlayer) {
    steerSmoothRate = 16.0;
  } else {
    const baseRate = controls.isAnalogSteer
      ? (11.5 - spdNormSmooth * 2.8) + car.driftIntensity * 2.2
      : (9.8 - spdNormSmooth * 2.8) + car.driftIntensity * 2.0;
    if (Math.abs(rawSteer) < 0.05) {
      steerSmoothRate = baseRate * 1.60; // Instant, clean self-centering on release
    } else if (rawSteer * car.smoothSteer < 0) {
      steerSmoothRate = baseRate * 1.50; // Crisp, controlled counter-steer & S-curve transitions
    } else {
      steerSmoothRate = baseRate;
    }
  }
  car.smoothSteer += (rawSteer - car.smoothSteer) * (1 - Math.exp(-steerSmoothRate * dt));

  const throttle = car.smoothThrottle;
  const brake = car.smoothBrake;
  const steer = car.smoothSteer;

  // Measure real physical slip angle BEFORE yaw update:
  // Right turn (steer > 0, yawRate < 0) -> latSpeed < 0 -> prevSlipAngle < 0
  // Left turn  (steer < 0, yawRate > 0) -> latSpeed > 0 -> prevSlipAngle > 0
  // => steer * prevSlipAngle < 0 means steering DEEPER into the slide; > 0 means COUNTER-STEERING!
  const curSpeed2D = Math.hypot(fwdSpeed, latSpeed);
  const prevSlipAngle = fwdSpeed > 3.5 ? Math.atan2(latSpeed, fwdSpeed) : 0;
  const absSlip = Math.abs(prevSlipAngle);
  const isCounterSteering = car.isPlayer && absSlip > 0.08 && steer * prevSlipAngle > 0.05;
  const hasActiveSlide =
    absSlip > 0.10 || (car.frontSlideAmount || 0) > 0.12 || car.driftIntensity > 0.22;
  // Straightening = actively counter-steering OR unwinding steering near center (< 0.30).
  // Modulating steering between 0.32..1.00 during an active drift HOLDS the drift smoothly across wide, medium & tight curves!
  const isStraightening =
    car.isPlayer &&
    hasActiveSlide &&
    (isCounterSteering ||
      Math.abs(steer) < 0.30 ||
      (Math.abs(rawSteer) < 0.26 && Math.abs(rawSteer) < Math.abs(car.smoothSteer) - 0.18));

  // Universal All-Corner Drift Triggering with Smooth Hold Hysteresis:
  // - Straights & gentle lane changes (< 0.70) stay 100% pure, calm Grip (zero twitchiness!)
  // - Tight hairpins (from ~50 km/h / 9.5 u/s), medium bends & fast sweepers ALL initiate drift smoothly:
  //   * Grip mode entry: |steer| > 0.70 (or > 0.54 while trail-braking!) -> natural corner push
  //   * Drift-Modus entry: |steer| > 0.36
  //   * Explicit Drift (Shift / Brake-Slide / Brake-Tap): |steer| > 0.22
  // - Once drifting, holding ANY steering >= 0.32 sustains the drift so you can modulate wide sweepers & tight hairpins effortlessly!
  const wasAlreadyDrifting = Boolean(car.isDrifting);
  const minDriftSpeed = wasAlreadyDrifting ? 8.0 : 9.5;
  const entrySteerThresh =
    handlingMode === 'drift'
      ? 0.36
      : brake > 0.10
      ? 0.54
      : 0.70;
  const holdDriftSteer = wasAlreadyDrifting && Math.abs(steer) > 0.32;
  const firmCornerPush =
    car.isPlayer &&
    fwdSpeed > minDriftSpeed &&
    !isCounterSteering &&
    (Math.abs(steer) > entrySteerThresh || holdDriftSteer) &&
    (throttle > 0.12 || brake > 0.08 || fwdSpeed > 13.5);
  const driftRequested =
    !isOffroad &&
    !car.tiresRuined &&
    fwdSpeed > minDriftSpeed &&
    !isCounterSteering &&
    Math.abs(steer) > 0.22 &&
    (Boolean(controls.drift) || firmCornerPush);

  car.throttleInput = throttle;
  car.brakeInput = brake;
  car.steerAngle += (steer * 0.52 - car.steerAngle) * Math.min(1, dt * 18);

  // Continuous Progressive Drift Charging (0..3.0) -> Instant Auto-Fired Boost on Drift Exit!
  // With ruined tires (<= 12%), drifting & drift-boost charging are disabled!
  const wasDrifting = car.isDrifting;
  if (car.tiresRuined) {
    car.isDrifting = false;
    car.driftGraceTimer = 0;
    car.driftCharge = 0;
  } else if (driftRequested) {
    car.isDrifting = true;
    car.driftGraceTimer = 0.22;
    if (Math.abs(steer) > 0.22 && (absSlip < 0.14 || steer * (car.driftDirection || 0) >= 0)) {
      car.driftDirection = Math.sign(steer);
    }
    const garageBoost = track.theme === 'garage' ? 1.15 : 1.0;
    const steerScale = 0.65 + 0.35 * Math.min(1, Math.abs(steer) / 0.7);
    car.driftCharge = Math.min(3.0, car.driftCharge + dt * garageBoost * steerScale * (0.76 + 0.38 * Math.min(1, fwdSpeed / 36)));
    if ((car.drsActiveTimer || 0) <= 0) {
      car.drsCharge = Math.min(1, (car.drsCharge || 0) + dt * 0.12);
    }
  } else if (car.isDrifting && car.driftGraceTimer > 0 && !isStraightening && Math.abs(steer) > 0.24 && !isOffroad && fwdSpeed > 8.0) {
    // Brief grace window prevents micro-corrections from cutting a long drift short (skipped if actively straightening!)
    car.driftGraceTimer = Math.max(0, car.driftGraceTimer - dt);
  } else {
    car.isDrifting = false;
    car.driftGraceTimer = 0;
    if (absSlip < 0.07) car.driftDirection = 0;
    if (wasDrifting && !car.inLimpMode && fwdSpeed > 9 && car.driftCharge >= 0.22) {
      const boostDurMul = upg ? upg.boostDurMul : 1.0;
      const power = Math.max(0, Math.min(1, (car.driftCharge - 0.22) / 2.28));
      const speedMul = 1.14 + power * 0.21;
      const instantKick = 2.6 + power * 7.8; // Smooth launch paired with Exit-Hook lateral-to-forward transfer!
      const duration = (1.0 + power * 1.85) * boostDurMul;

      car.driftBoostPower = power;
      car.driftBoostTimer = Math.max(car.driftBoostTimer, duration);
      if (car.driftCharge >= 1.85) {
        car.driftBoostTier = 3;
        car.boostEvent = 'drift_ultra';
      } else if (car.driftCharge >= 0.95) {
        car.driftBoostTier = Math.max(car.driftBoostTier, 2);
        car.boostEvent = 'drift_super';
      } else {
        car.driftBoostTier = Math.max(car.driftBoostTier, 1);
        car.boostEvent = 'drift_mini';
      }
      fwdSpeed = Math.min(topSpeed * speedMul, fwdSpeed + instantKick);
    }
    car.driftCharge = Math.max(0, car.driftCharge - dt * 4.5);
  }

  // Keep slow hairpin drifts lush & lively (never fading out at 60-90 km/h!), scaling smoothly up to full 1.0!
  const targetDrift = car.isDrifting ? Math.min(1, 0.48 + (fwdSpeed / PHYSICS.maxSpeed) * 0.78) : 0;
  car.driftIntensity += (targetDrift - car.driftIntensity) * Math.min(1, dt * (car.isDrifting ? 10.5 : (isStraightening ? 13.5 : 9.5)));

  // Two-Stage Drift Progression (Player):
  // Stage 1 (|slip| < ~8°): Rear kicks out crisply while front bites into the turn!
  // Stage 2 (|slip| > ~8° -> 18°): Front axle ALSO breaks smoothly into a controlled 4-wheel corner slide!
  if (car.isPlayer) {
    const canFrontSlide =
      !isOffroad &&
      !car.tiresRuined &&
      fwdSpeed > 9.0 &&
      !isStraightening &&
      (car.driftIntensity > 0.16 || absSlip > 0.18);
    const frontSlideTrigger = smoothstep(0.13, 0.30, absSlip);
    const targetFrontSlide = canFrontSlide
      ? frontSlideTrigger * Math.min(1, 0.42 + car.driftIntensity * 0.68)
      : 0;
    const fsRate =
      targetFrontSlide > (car.frontSlideAmount || 0)
        ? 7.4
        : isStraightening
        ? 14.5
        : 8.8;
    car.frontSlideAmount = (car.frontSlideAmount || 0) + (targetFrontSlide - (car.frontSlideAmount || 0)) * (1 - Math.exp(-fsRate * dt));
  } else {
    car.frontSlideAmount = 0;
  }

  // Acceleration / Carbon-Ceramic Braking / Smooth Momentum Coasting + Proportional 3D Slope Top-Speed & Gravity!
  const prevFwdSpeed = fwdSpeed;
  const slopeAlongCar = (q.sample.slope || 0) * (fwdX * q.sample.tx + fwdZ * q.sample.tz);
  if (Math.abs(slopeAlongCar) > 0.005 && !car.inLimpMode) {
    fwdSpeed -= slopeAlongCar * PHYSICS.slopeGravityAccel * dt;
    if (slopeAlongCar > 0.005) {
      // Climbing uphill -> proportionally lower top speed (up to -24% on steep alpine ramps!)
      const uphillLoss = Math.min(0.24, slopeAlongCar * 0.92);
      topSpeed *= 1 - uphillLoss;
    } else if (slopeAlongCar < -0.005) {
      // Descending downhill -> proportionally higher top speed (up to +15%) & extra gravity pull!
      const downhillGain = Math.min(0.15, Math.abs(slopeAlongCar) * 0.68);
      topSpeed *= 1 + downhillGain;
      boostAccelMul *= 1 + Math.min(0.18, Math.abs(slopeAlongCar) * 0.80);
    }
  }

  if (throttle > 0.01 && !(isOffroad && fwdSpeed >= topSpeed)) {
    // Kamm's Circle (Traction Circle) in deep 4-wheel slide:
    // Gentle speed trim at high entry speed (> 165 km/h), full lively drive in slow & uphill hairpins so drifts never bog down!
    const highSpdSlideFactor = smoothstep(26, 46, fwdSpeed);
    const fsDriveScale =
      car.isPlayer && !isStraightening && (car.frontSlideAmount || 0) > 0.05
        ? 1 - (0.14 + 0.26 * highSpdSlideFactor) * (car.frontSlideAmount || 0) * Math.min(1, absSlip / 0.36)
        : 1.0;
    // Instant crisp pickup when rejoining asphalt from offroad (no sluggish bog, no need to re-press gas!)
    const rejoinBoost =
      car.isPlayer && !isOffroad && (car.offroadRejoinTimer || 0) > 0
        ? 1 + 0.24 * Math.min(1, car.offroadRejoinTimer / 0.45)
        : 1.0;
    const revRecoverBoost = fwdSpeed < 0 ? 1.45 : 1.0;
    const accelPower = (car.inLimpMode ? PHYSICS.accel * 0.48 : PHYSICS.accel) * boostAccelMul * fsDriveScale * rejoinBoost * revRecoverBoost;
    // Keep crisp engine torque offroad (base ratio on road topSpeed so grass/gravel never kills throttle response!)
    const torqueRefTop = car.isPlayer && isOffroad ? Math.max(topSpeed, asphaltTopSpeed) : topSpeed;
    const speedRatio = Math.max(0, fwdSpeed / torqueRefTop);
    const torque = Math.max(0.28, 1 - speedRatio * 0.64);
    fwdSpeed += accelPower * throttle * torque * dt;
    if (isOffroad && fwdSpeed > topSpeed) fwdSpeed = topSpeed;
  }

  if (wantReverse) {
    // Dedicated instant Reverse (Auto-Gas right circle ∨): brakes quickly if rolling forward, then reverses strongly!
    if (fwdSpeed > 2.5) {
      const baseBrake = PHYSICS.brakeDecel * (upg ? upg.brakeMul : 1.0);
      fwdSpeed = Math.max(0, fwdSpeed - baseBrake * dt);
    } else {
      fwdSpeed -= PHYSICS.accel * 0.85 * dt;
      if (fwdSpeed < -PHYSICS.reverseMax) fwdSpeed = -PHYSICS.reverseMax;
    }
    car.reverseHoldTimer = 0.35;
  } else if (brake > 0.01) {
    if (fwdSpeed > 2.2) {
      // Smooth, authoritative F1 carbon-ceramic braking (softens slightly below 30% tire health!)
      const baseBrake = PHYSICS.brakeDecel * (upg ? upg.brakeMul : 1.0);
      const wetBrakePenalty = 1 - wetness * (compound.id === 'wet' ? 0.06 : 0.24);
      const wearBrakePenalty =
        pitStopsEnabled && car.tireHealth < cliffH
          ? 0.86 + 0.14 * (car.tireHealth / cliffH)
          : 1.0;
      const decel = (driftRequested ? baseBrake * 0.42 : baseBrake) * wetBrakePenalty * wearBrakePenalty;
      if (brake > 0.62 && prevFwdSpeed > 24 && car.backfireCooldown <= 0) {
        car.backfireTimer = 0.22;
        car.backfireCooldown = 0.62;
      }
      // Automatic MGU-K Kinetic Energy Regeneration (ERS charges whenever braking!)
      if (!isOffroad && brake > 0.12 && fwdSpeed > 10 && !car.drsActive) {
        const regenSpeedFrac = Math.min(1.1, fwdSpeed / PHYSICS.maxSpeed);
        const regen = (PHYSICS.ersBrakeRegenRate ?? 0.34) * brake * (0.42 + 0.58 * regenSpeedFrac) * dt;
        car.drsCharge = Math.min(1, (car.drsCharge || 0) + regen);
        car.ersHarvesting = true;
      }
      fwdSpeed -= decel * brake * dt;
      if (fwdSpeed < 0) fwdSpeed = 0;
      car.reverseHoldTimer = 0;
    } else if (manualBrake > 0.1) {
      // Short 0.15s hold when slow/stuck cleanly engages strong Reverse Gear (even on steep hills or against walls!)
      car.reverseHoldTimer = (car.reverseHoldTimer || 0) + dt;
      if (car.reverseHoldTimer > 0.15) {
        fwdSpeed -= PHYSICS.accel * 0.80 * Math.max(0.6, brake) * dt;
        if (fwdSpeed < -PHYSICS.reverseMax) fwdSpeed = -PHYSICS.reverseMax;
      } else {
        fwdSpeed = Math.max(0, fwdSpeed - PHYSICS.brakeDecel * dt);
      }
    }
  } else {
    car.reverseHoldTimer = 0;
    if (throttle <= 0.04) {
      // Realistic low rolling resistance + light quadratic aero drag -> car glides gracefully on lift-off!
      // (Makes active braking into corners genuinely necessary & rewarding!)
      const speedFrac = Math.min(1.2, Math.abs(fwdSpeed) / PHYSICS.maxSpeed);
      const coastLoss = PHYSICS.coastDecel + PHYSICS.aeroDragDecel * speedFrac * speedFrac;
      if (fwdSpeed > 0) {
        fwdSpeed = Math.max(0, fwdSpeed - coastLoss * dt);
      } else if (fwdSpeed < 0) {
        fwdSpeed = Math.min(0, fwdSpeed + coastLoss * 2.2 * dt);
      }
    }
  }

  if (fwdSpeed > topSpeed) {
    // Smooth progressive offroad throttling (slows you cleanly to the offroad speed cap without feeling dead!)
    const dragRate = isOffroad ? (car.isPlayer ? 16.5 : 22) : 11.5;
    fwdSpeed = Math.max(topSpeed, fwdSpeed - dragRate * dt);
  }

  // Smooth chassis weight-transfer pitch (nose dips elegantly under braking, squats under acceleration!)
  const longAccel = (fwdSpeed - prevFwdSpeed) / dt;
  const targetAccelPitch = Math.max(-0.036, Math.min(0.048, -longAccel * 0.00078));
  car.accelPitch += (targetAccelPitch - car.accelPitch) * Math.min(1, dt * 11);

  // Fluid, Speed-Sensitive Steering + Controlled Drift Turn-In + Trail-Braking!
  // Faster speed = calmer, wider, planted F1 steering; adjustable via player steerSensitivity setting!
  // Corner Grip Intelligence (Player on main track):
  // 1) Late-braking / hot corner entry -> tactile light front-end understeer + brake lockup skidmarks
  // 2) Clean braking + clipping the inside Apex -> rewarding Apex-Exit acceleration surge + ERS bonus!
  let targetUndersteer = 0;
  if (car.isPlayer && !isOffroad && !q.onBranch && fwdSpeed > 14) {
    const rl = sampleRacingLineAtS(track, car.trackS);
    const overspeed = fwdSpeed - rl.idealSpeed;

    // Late braking / overspeed corner entry -> subtle, readable front-end understeer (never spinout!)
    if (rl.apexSeverity > 0.18 && Math.abs(steer) > 0.30 && !car.isDrifting) {
      const hotEntry = overspeed > 4.5 ? Math.min(1, (overspeed - 4.5) / 14.0) : 0;
      const heavyBrakeTurn = brake > 0.62 && Math.abs(steer) > 0.48 && fwdSpeed > 22
        ? Math.min(0.7, ((brake - 0.58) / 0.42) * 0.65)
        : 0;
      targetUndersteer = Math.min(1, (hotEntry + heavyBrakeTurn) * (0.55 + 0.45 * rl.apexSeverity));
      if (targetUndersteer > 0.42 && (car.understeerAlertCooldown || 0) <= 0) {
        car.understeerEvent = true;
        car.understeerAlertCooldown = 2.6;
      }
    }

    // Brake lockup ("Verbremser") detection: hard braking while overspeeding, turning sharply, or on worn tires
    if (brake > 0.68 && fwdSpeed > 20 && (overspeed > 3.5 || Math.abs(steer) > 0.46 || (pitStopsEnabled && car.tireHealth < cliffH))) {
      car.brakeLockup = true;
    }

    // Apex-Hit Detection: clean speed & close to inside apex line in a genuine corner!
    if (rl.apexProximity > 0.52 && (car.apexCooldown || 0) <= 0 && fwdSpeed > 16) {
      const apexDist = Math.abs(q.lateral - rl.offset);
      const isCleanLine = apexDist < 3.6 && (car.understeerAmount || 0) < 0.30 && !car.brakeLockup && car.wallImpact < 0.12;
      if (isCleanLine) {
        const quality = Math.max(0.50, Math.min(1.0, 1.0 - apexDist / 4.2));
        car.apexBoostTimer = PHYSICS.apexBoostDur ?? 1.15;
        car.apexBoostQuality = quality;
        car.apexCooldown = 1.9;
        car.apexHitEvent = true;
        car.boostEvent = 'apex';
        if (!car.drsActive) {
          car.drsCharge = Math.min(1, (car.drsCharge || 0) + (PHYSICS.apexErsBonus ?? 0.07) * quality);
        }
      }
    }
  }
  car.understeerAmount = (car.understeerAmount || 0) + (targetUndersteer - (car.understeerAmount || 0)) * Math.min(1, dt * 8.5);

  const absSpeed = Math.abs(fwdSpeed);
  const trailBrake = brake * Math.min(1, absSpeed / 20);
  const playerSteerSens = Math.max(0.40, Math.min(1.40, options.steerSensitivity ?? 1.0));
  let targetYawRate = 0;
  if (absSpeed > 0.35) {
    const speedFactor = fwdSpeed < 0 ? Math.min(1, absSpeed / 5.2) : Math.min(1, absSpeed / 10.5);
    const speedNorm = Math.min(1.15, absSpeed / PHYSICS.maxSpeed);

    let effectiveStability;
    let driftBonus;
    let baseSteerRate;
    if (car.isPlayer) {
      baseSteerRate = (PHYSICS.playerSteerRate || 1.92) * playerSteerSens;
      // Planted speed-sensitive Grip curve: 83% at 100 km/h -> 72% at 150 km/h -> 50% at 250 km/h -> 38% at 300 km/h!
      const gripStability = 1 - Math.min(0.62, Math.pow(speedNorm, 1.15) * 0.62);
      // All-Corner Drift Rotation:
      // - Fast sweepers: calm, modulatable wide arcs (hold 40-65% steer for sweeping 230+ km/h drifts!)
      // - Tight hairpins (55-135 km/h): extra low-speed hairpin rotation unlocks tight 8-14m apex carving!
      const driftUnlock = Math.max(gripStability, 0.64);
      effectiveStability = gripStability + (driftUnlock - gripStability) * car.driftIntensity * 0.62;
      const hairpinDriftAssist = (1 - smoothstep(0.16, 0.56, speedNorm)) * Math.max(0, (Math.abs(steer) - 0.55) / 0.45);
      driftBonus = 1 + (0.40 + 0.28 * hairpinDriftAssist) * car.driftIntensity * (upg ? upg.driftSlipMul : 1.0);
    } else {
      baseSteerRate = PHYSICS.steerRate;
      effectiveStability = 1 - Math.min(0.42, Math.pow(speedNorm, 1.35) * 0.42);
      driftBonus = 1 + (PHYSICS.driftSteerBonus - 1) * car.driftIntensity * (upg ? upg.driftSlipMul : 1.0);
    }

    const trailBrakeTurnBonus =
      1 +
      (PHYSICS.trailBrakeSteerBonus + (car.isPlayer && car.isDrifting ? 0.14 : 0)) *
        (upg ? upg.trailBrakeSteerMul : 1.0) *
        trailBrake *
        (1 - (car.understeerAmount || 0) * 0.85);
    const wornSteerPenalty = pitStopsEnabled && car.tireHealth < cliffH ? 0.84 + 0.16 * (car.tireHealth / cliffH) : 1.0;
    const understeerTurnLoss = 1 - (car.understeerAmount || 0) * 0.25;
    const dirSign = fwdSpeed >= 0 ? 1 : -1;
    targetYawRate =
      -steer * baseSteerRate * (upg ? upg.steerMul : 1.0) * speedFactor * effectiveStability * trailBrakeTurnBonus * wornSteerPenalty * understeerTurnLoss * driftBonus * dirSign;

    // Player 4-Wheel Slide Anti-Spin Guard & Crisp Straightening/Counter-Steer Recovery!
    if (car.isPlayer && fwdSpeed > 8 && absSlip > 0.08) {
      const pushingDeeper = targetYawRate * prevSlipAngle > 0;
      if (pushingDeeper) {
        // Layer 1: Smooth yaw balance past front-slide angle (~12° -> 26°) + strong over-rotation wall (~26° -> 33°)
        // Keeps tight-hairpin carving (~11-13u radius!) while making spinouts & nose-in over-rotation IMPOSSIBLE!
        const slideBalance = smoothstep(0.21, 0.46, absSlip);
        const spinLimit = smoothstep(0.45, 0.57, absSlip);
        const antiSpinMul = (1 - slideBalance * 0.24) * (1 - spinLimit * 0.68);
        targetYawRate *= antiSpinMul;
      } else if (isCounterSteering) {
        // Layer 2a: Authoritative, clean counter-steer recovery (never sluggish, zero reverse whip!)
        targetYawRate *= 1.28;
      }
      // Layer 2b: Natural front-caster self-alignment when unwinding near straight (|steer| < 0.36)
      if (isStraightening && Math.abs(steer) < 0.36) {
        const centerWeight = 1 - Math.abs(steer) / 0.36;
        targetYawRate += -prevSlipAngle * 2.45 * centerWeight;
      }
    }
  }
  // Smooth, planted angular-velocity response (zero twitchiness at speed, crisp unwind on exit!)
  const yawDampRate = !car.isPlayer
    ? 18.0
    : (14.5 - Math.min(1, absSpeed / PHYSICS.maxSpeed) * 2.8) +
      car.driftIntensity * 2.4 +
      (isStraightening ? 5.5 : 0);
  car.yawRate += (targetYawRate - car.yawRate) * (1 - Math.exp(-yawDampRate * dt));
  car.heading = wrapAngle(car.heading + car.yawRate * dt);

  // Visual 2-Stage Chassis Angle & Realistic Front-Wheel Counter-Steer:
  // Stage 1: tail kicks out sharply; Stage 2 (4-wheel slide): balanced planted slide + subtle front counter-steer!
  const fs = car.frontSlideAmount || 0;
  let targetVisualDrift;
  if (car.isPlayer) {
    const rawVis = prevSlipAngle * (0.24 + 0.14 * fs) - steer * car.driftIntensity * (0.22 - 0.10 * fs);
    targetVisualDrift = Math.max(-0.26, Math.min(0.26, rawVis));
    const visRate = isStraightening ? 14.0 : 9.0;
    car.driftVisualAngle += (targetVisualDrift - car.driftVisualAngle) * Math.min(1, dt * visRate);

    // Front wheels point into turn during Grip/Stage 1, then smoothly counter-steer partway into the slide during 4-wheel drift!
    const counterSteerTarget = Math.max(-0.46, Math.min(0.46, (prevSlipAngle + car.driftVisualAngle) * 0.62));
    const wheelCounterBlend = isStraightening ? 0 : smoothstep(0.18, 0.85, fs) * 0.82;
    const targetVisualSteer = car.steerAngle * (1 - wheelCounterBlend) + counterSteerTarget * wheelCounterBlend;
    car.visualSteerAngle = (car.visualSteerAngle || 0) + (targetVisualSteer - (car.visualSteerAngle || 0)) * Math.min(1, dt * 15.0);
  } else {
    targetVisualDrift = -steer * car.driftIntensity * 0.34;
    car.driftVisualAngle += (targetVisualDrift - car.driftVisualAngle) * Math.min(1, dt * 8.0);
    car.visualSteerAngle = car.steerAngle;
  }

  const nFwdX = Math.sin(car.heading);
  const nFwdZ = Math.cos(car.heading);
  const nRightX = -Math.cos(car.heading);
  const nRightZ = Math.sin(car.heading);

  const worldVx = fwdSpeed * fwdX + latSpeed * rightX;
  const worldVz = fwdSpeed * fwdZ + latSpeed * rightZ;
  let newFwd = worldVx * nFwdX + worldVz * nFwdZ;
  let newLat = worldVx * nRightX + worldVz * nRightZ;

  // Connected lateral grip curve: Tire Compound (Soft/Hard/Wet) + Dynamic Weather Wetness + Downforce + Trail-Braking!
  const speedRatio = Math.min(1.1, absSpeed / PHYSICS.maxSpeed);
  const compoundGripMul = compound.gripMul * (1 - wetness) + compound.wetGripMul * wetness;
  let grip =
    PHYSICS.baseGrip *
    compoundGripMul *
    (0.90 + 0.20 * speedRatio) *
    (1 + PHYSICS.trailBrakeGripBonus * (upg ? upg.trailBrakeGripMul : 1.0) * trailBrake) *
    (upg ? upg.tireGripMul : 1.0);
  if (pitStopsEnabled) {
    if (car.tireHealth < cliffH) {
      // Noticeable F1 tire grip cliff past 70% wear (<= 30% health remaining)!
      const lowRatio = Math.max(0, car.tireHealth / cliffH);
      grip *= PHYSICS.wornGripFactor + (0.84 - PHYSICS.wornGripFactor) * (lowRatio * lowRatio * 0.35 + lowRatio * 0.65);
    } else {
      grip *= 0.84 + 0.16 * ((car.tireHealth - cliffH) / (100 - cliffH));
    }
  }
  if ((car.understeerAmount || 0) > 0.05) {
    // Mild front wash-out when entering a bend too hot / braking too late
    grip *= 1 - car.understeerAmount * 0.22;
  }
  if (isOffroad) grip *= car.isPlayer ? Math.max(track.offroadGrip, 0.64) : track.offroadGrip;
  if (isCurb) grip *= wetness > 0.25 ? 0.84 : 0.93;

  // Player Two-Stage Drift Lateral Grip + Full-Throttle Straighten-Up Exit Hook!
  const straighteningExit =
    car.isPlayer &&
    !isOffroad &&
    !car.tiresRuined &&
    isStraightening &&
    throttle > 0.48 &&
    newFwd > 12 &&
    (absSlip > 0.09 || fs > 0.12 || wasDrifting);

  if (car.driftIntensity > 0.06 && !straighteningExit) {
    // Stage 1 (rear kicks out): 0.44 agile turn-in -> Stage 2 (4-wheel slide): eases smoothly to 0.32 for effortless wide, medium & tight drifts!
    const baseDriftGrip = car.isPlayer ? (0.44 - 0.12 * fs) : PHYSICS.driftGripFactor;
    const driftFactor = track.theme === 'garage' ? baseDriftGrip * 0.90 : baseDriftGrip;
    grip *= 1 - (1 - driftFactor) * car.driftIntensity;
  } else if (straighteningExit) {
    // Progressive, silky front-to-rear tire hook-up as you straighten up on throttle (stronger as steer unwinds -> zero 1-frame jerk!)
    const unwindFactor = isCounterSteering ? 1.0 : Math.max(0.25, 1 - Math.abs(steer) / 0.78);
    grip *= 1.18 + (0.45 + 0.32 * throttle) * unwindFactor;
  } else if (car.isPlayer && (car.driftExitHookTimer || 0) > 0) {
    // Keep crisp planted exit stability right after hooking up!
    grip *= 1.18;
  }

  const latBeforeDamp = newLat;
  const damp = Math.exp(-grip * dt);
  newLat *= damp;
  const latScrubbed = Math.abs(latBeforeDamp - newLat);

  if (car.isPlayer && !isOffroad && !car.tiresRuined && newFwd > 10) {
    if (straighteningExit) {
      // Convert scrubbed sideways slide momentum cleanly into forward exit speed + latch Exit-Hook Traction Surge!
      const exitLaunch = latScrubbed * (0.46 + 0.20 * throttle);
      newFwd = Math.min(topSpeed * 1.10, newFwd + exitLaunch);
      const hookStr = Math.min(1, Math.max(absSlip / 0.34, fs * 0.85));
      if (hookStr > 0.20) {
        car.driftExitHookTimer = Math.max(car.driftExitHookTimer || 0, 0.45);
        car.driftExitHookPower = Math.max(car.driftExitHookPower || 0, hookStr);
      }
    } else if (car.driftIntensity > 0.15 && fs > 0.04) {
      // Corner-Aware 4-Wheel Slide Dynamics (works seamlessly on fast sweepers, medium bends AND tight hairpins!):
      // 1) Fast sweepers (moderate steer 0.35-0.65) keep thrilling high drift flow (~215-255 km/h);
      //    deep full-lock corners trim excess entry speed smoothly into the apex window (~175-195 km/h)
      //    while strong low-speed carry keeps slow/uphill hairpins lively without stalling!
      const deepLockFrac = Math.max(0.25, Math.min(1, (Math.abs(steer) - 0.25) / 0.75));
      const sweetSpeed = 35.5 + (1 - deepLockFrac) * 12.5;
      const excessOverDriftSweet = Math.max(0, newFwd - sweetSpeed);
      const scrubDecel = (excessOverDriftSweet * 0.44 + 2.2 * deepLockFrac) * fs * Math.min(1, absSlip / 0.38);
      const lowSpeedCarry = newFwd < 34 ? latScrubbed * (0.20 + 0.16 * fs) * Math.max(0.25, throttle) : 0;
      newFwd = Math.max(10, newFwd + lowSpeedCarry - scrubDecel * dt);

      // 2) Controlled 4-wheel inward apex-slide glide: pulls the sliding car smoothly INTO the curve arc
      //    (slightly stronger in slow tight hairpins so even 8-12m switchbacks carve cleanly without washing wide!)
      if (steer * prevSlipAngle < 0) {
        const speedNormSlide = Math.min(1, curSpeed2D / 28);
        const tightApexMul = 1 + 0.45 * (1 - smoothstep(14, 34, curSpeed2D));
        const apexGlide = steer * fs * speedNormSlide * 4.6 * tightApexMul * dt;
        newLat += apexGlide;
      }
    }

    // Layer 3 Anti-Spin Hard Safety Ceiling (~32° / 0.56 rad):
    // Mathematically impossible to spin out backwards or over-rotate, even at 130% steer sensitivity or wet/worn tires!
    const postSlip = Math.atan2(newLat, Math.max(2.0, newFwd));
    const maxSlipRad = 0.56;
    if (Math.abs(postSlip) > maxSlipRad) {
      const clampedSlip = Math.sign(postSlip) * maxSlipRad;
      const spdMag = Math.hypot(newFwd, newLat);
      newFwd = Math.cos(clampedSlip) * spdMag;
      newLat = Math.sin(clampedSlip) * spdMag;
      if (car.yawRate * postSlip > 0) {
        car.yawRate *= 0.80;
      }
    }
  }

  car.driftSlipAngle = newFwd > 3.5 ? Math.atan2(newLat, newFwd) : 0;

  const slipRatio = Math.min(1, Math.max(Math.abs(newLat) / 13.5, car.driftIntensity * 0.85, fs * 0.72));
  if (slipRatio > 0.24 && newFwd > 10 && !driftRequested && !straighteningExit && !(isOffroad && car.isPlayer && throttle > 0.2)) {
    newFwd -= slipRatio * 2.1 * dt;
  }

  // Silky cornering body roll synced to lateral g-force & 4-wheel slide weight shift
  const targetRoll = Math.max(-0.088, Math.min(0.088, (steer * speedRatio * 0.052) + (newLat * 0.0044)));
  car.bodyRoll += (targetRoll - car.bodyRoll) * Math.min(1, dt * 10.5);

  car.slipAmount = slipRatio;
  car.skidding =
    !isOffroad &&
    (car.brakeLockup || (car.launchWheelspinTimer || 0) > 0 || car.driftIntensity > 0.22 || slipRatio > 0.30 || (brake > 0.78 && newFwd > 24 && car.tireHealth < cliffH));
  car.curbRumble = isCurb && absSpeed > 8 ? Math.min(1, absSpeed / 30) : isOffroad && absSpeed > 6 ? 0.55 : 0;
  car.kerbSparks = isCurb && absSpeed > 26;

  car.vx = newFwd * nFwdX + newLat * nRightX;
  car.vz = newFwd * nFwdZ + newLat * nRightZ;
  car.speed = newFwd;

  car.x += car.vx * dt;
  car.z += car.vz * dt;

  // Solid obstacle collisions (pit wall, bollards, start towers, tire stacks, tunnel ribs, garages & scenery)
  resolveObstacleCollisions(car, track, nFwdX, nFwdZ, !wantReverse && rawThrottle > 0.15);

  // Continuous 3D guardrail barrier containment (ALWAYS enforced even after hitting a trackside bollard!)
  const postQ = queryTrackSurface(track, car.x, car.z, car.trackIndex, 34, track.hasElevation && !car.isPlayer);
  car.trackIndex = postQ.index;

  // On the player's FINAL LAP (or when Pit Stops are disabled), keep the pit-entry mouth softly sealed
  // so drifting slightly north before the finish line guides you straight to the checkered flag instead of into the pit wall!
  if (car.isPlayer && (isPlayerFinalLap || !pitStopsEnabled) && postQ.lateral < 0 && !postQ.onBranch) {
    const inPitMouthX =
      Math.abs(car.z - track.pitCenterPoint.z) < 28 &&
      car.x > track.pitSamples[0].x - 14 &&
      car.x < track.pitSamples[track.pitSamples.length - 1].x + 14;
    if (inPitMouthX) {
      const s0 = track.samples[postQ.index];
      const closedNorthLim = (s0.wallOffNeg ?? track.wallOffset) - 1.48;
      const pen = -postQ.lateral - closedNorthLim;
      if (pen > 0) {
        car.x += s0.nx * (pen + 0.06);
        car.z += s0.nz * (pen + 0.06);
        const vn = car.vx * s0.nx + car.vz * s0.nz;
        if (vn < 0) {
          const pushOut = Math.min(4.0, 1.2 + Math.abs(vn) * 0.18);
          car.vx -= vn * s0.nx;
          car.vz -= vn * s0.nz;
          car.vx += s0.nx * pushOut;
          car.vz += s0.nz * pushOut;
          car.vx *= 0.97;
          car.vz *= 0.97;
        }
        // Gently straighten nose along finish straight when grazing the closed pit mouth
        const guideH = Math.atan2(s0.tx + s0.nx * 0.12, s0.tz + s0.nz * 0.12);
        const hErr = wrapAngle(guideH - car.heading);
        if (Math.sin(car.heading) * s0.nx + Math.cos(car.heading) * s0.nz < 0.12 && !wantReverse) {
          car.heading = wrapAngle(car.heading + hErr * Math.min(0.38, dt * 8.0 + 0.10));
          if (car.yawRate * hErr < 0) car.yawRate *= 0.25;
        }
        const uFwdX = Math.sin(car.heading);
        const uFwdZ = Math.cos(car.heading);
        car.speed = car.vx * uFwdX + car.vz * uFwdZ;
      }
    }
  }

  if (postQ.wallHit) {
    const wNx = postQ.wallNx;
    const wNz = postQ.wallNz;

    if (car.isPlayer && !wantReverse && car.speed >= -1.5) {
      // Anti-Stick Guardrail Containment + Gentle Auto-Straighten along track direction!
      // Pushes the car cleanly off the barrier & aligns the nose smoothly (~7.5° back toward track) so you NEVER get wedged!
      car.x += wNx * (postQ.wallPenetration + 0.07);
      car.z += wNz * (postQ.wallPenetration + 0.07);

      // Compute exact wall-parallel tangent pointing forward down the circuit
      let wTx = -wNz;
      let wTz = wNx;
      const samp = postQ.sample;
      if (samp && (wTx * samp.tx + wTz * samp.tz < 0)) {
        wTx = -wTx;
        wTz = -wTz;
      }

      const cFwdX = Math.sin(car.heading);
      const cFwdZ = Math.cos(car.heading);
      const noseDotWallN = cFwdX * wNx + cFwdZ * wNz;     // < 0 means nose points INTO wall
      const noseDotForward = cFwdX * wTx + cFwdZ * wTz;   // > -0.35 means not intentionally driving backwards

      const vn = car.vx * wNx + car.vz * wNz;
      const vt = car.vx * wTx + car.vz * wTz;
      const speedBefore = Math.hypot(car.vx, car.vz);

      if (vn < 0) {
        const impactStrength = Math.min(1, Math.abs(vn) / 28);
        if (impactStrength > 0.16) car.wallImpact = Math.max(car.wallImpact, impactStrength);

        // Gentle non-bouncy separation cushion away from the barrier
        const pushOut = Math.min(5.2, 1.5 + Math.abs(vn) * 0.20);
        // Proportional impact scrub (ONLY on real angled impact, zero 60Hz sticky friction when gliding parallel!)
        const impactAngleFrac = Math.min(1, Math.abs(vn) / Math.max(8, speedBefore));
        const streetExtra = (track.theme === 'harbor' || track.theme === 'night' || track.theme === 'garage') ? 0.04 : 0;
        const retained = 1 - Math.min(0.28, impactAngleFrac * (0.26 + streetExtra));

        let newVt = vt;
        if (noseDotForward > -0.35) {
          // Redirect deflected momentum smoothly forward along the barrier instead of stalling dead!
          const minGlide = rawThrottle > 0.15 ? 9.5 : 0;
          newVt = Math.max(vt * (1 - impactAngleFrac * 0.12), speedBefore * retained * 0.86, minGlide);
        } else {
          newVt = vt * 0.94;
        }
        car.vx = wTx * newVt + wNx * pushOut;
        car.vz = wTz * newVt + wNz * pushOut;
      } else if (rawThrottle > 0.15 && noseDotWallN < 0.08 && noseDotForward > -0.35) {
        // Already pinned/scraping along the wall with gas held -> gently nudge off the guardrail
        const minGlide = Math.max(vt, 9.0);
        car.vx = wTx * minGlide + wNx * 1.4;
        car.vz = wTz * minGlide + wNz * 1.4;
      }

      // Smoothly straighten the car's nose parallel to the track (~8° clear of the wall) whenever angled into the barrier!
      if (noseDotWallN < 0.14 && noseDotForward > -0.40) {
        const guideH = Math.atan2(wTx + wNx * 0.14, wTz + wNz * 0.14);
        const hErr = wrapAngle(guideH - car.heading);
        const impactDeflect = vn < -1.2 ? Math.min(0.45, 0.14 + Math.abs(vn) * 0.013) : 0;
        const steadyAlign = Math.min(0.32, dt * (9.5 + (noseDotWallN < -0.35 ? 6.0 : 0)));
        car.heading = wrapAngle(car.heading + hErr * Math.max(impactDeflect, steadyAlign));
        if (car.yawRate * hErr < 0) {
          car.yawRate *= 0.20;
        }
        car.driftVisualAngle *= 0.78;
        car.frontSlideAmount = (car.frontSlideAmount || 0) * 0.72;
      }

      const uFwdX = Math.sin(car.heading);
      const uFwdZ = Math.cos(car.heading);
      car.speed = car.vx * uFwdX + car.vz * uFwdZ;
    } else {
      // AI cars & intentional player reversing: exact flush containment
      car.x += wNx * postQ.wallPenetration;
      car.z += wNz * postQ.wallPenetration;

      const vn = car.vx * wNx + car.vz * wNz;
      if (vn < 0) {
        const impactStrength = Math.min(1, Math.abs(vn) / 28);
        if (impactStrength > 0.16) car.wallImpact = Math.max(car.wallImpact, impactStrength);
        car.vx -= vn * wNx;
        car.vz -= vn * wNz;
        const wallScrub = (track.theme === 'harbor' || track.theme === 'night' || track.theme === 'garage') ? 0.92 : 0.95;
        car.vx *= wallScrub;
        car.vz *= wallScrub;
        car.speed = car.vx * nFwdX + car.vz * nFwdZ;
      }
    }
  }

  // Light damage accumulation from hard wall/barrier impacts (disabled in solo Time Trial / Qualifying)
  if (!isSoloSession && car.wallImpact > 0.30) {
    car.damage = Math.min(1, (car.damage || 0) + (car.wallImpact - 0.26) * 0.26);
  }

  // Non-linear Speed- & Drift-Scaled Tire Wear (modulated by Soft/Hard/Wet compound & dry overheating!) & Fuel Consumption
  if (pitStopsEnabled && !car.finished) {
    const lapLengthNorm = Math.min(1.0, 1300 / Math.max(1150, track.totalLength));
    const speedFrac = Math.min(1.15, Math.abs(car.speed) / PHYSICS.maxSpeed);
    const speedCurve = Math.pow(speedFrac, 1.7);

    // Wet tires overheat & wear faster on dry tarmac; Soft wears fastest; Hard goes 5+ laps!
    const compoundWearMul =
      compound.id === 'wet'
        ? compound.wearMul * (wetness < 0.25 ? compound.dryHeatMul : 0.92)
        : compound.wearMul * (wetness > 0.4 ? 0.90 : 1.0);

    // Tire wear rises strongly with high speed AND much faster when drifting!
    const activeDrift = Math.max(car.driftIntensity, car.slipAmount > 0.22 ? car.slipAmount * 0.85 : 0);
    let tireDrain =
      (PHYSICS.tireWearIdle +
        PHYSICS.tireWearSpeedMax * speedCurve +
        PHYSICS.tireWearDriftMax * activeDrift * (0.45 + 0.55 * speedFrac)) *
      lapLengthNorm *
      compoundWearMul;

    if (brake > 0.5 && car.speed > 14) {
      tireDrain += PHYSICS.tireWearBrakeExtra * brake * speedFrac * lapLengthNorm * compoundWearMul;
    }
    if (isOffroad && Math.abs(car.speed) > 4) {
      tireDrain += PHYSICS.tireWearOffroadExtra * (0.4 + 0.6 * speedFrac) * lapLengthNorm;
    }

    // Apply identical Tire Compound wear factor to Player & AI (1:1 tire wear parity!)
    // Fuel Tank upgrade continues to scale fuel burn cleanly.
    if (pitUpg) tireDrain *= pitUpg.tireWearMul;

    car.tireHealth = Math.max(0, car.tireHealth - tireDrain * dt);
    car.tireDrainNorm = Math.min(1, tireDrain / 3.4);

    // Fuel consumption rises non-linearly with speed, throttle AND proportionally with uphill slope!
    // Climbing burns noticeably more fuel (+up to 95% on steep ramps); descending saves fuel (-up to 45%)!
    const slopeFuelMul =
      slopeAlongCar > 0
        ? 1 + Math.min(0.95, slopeAlongCar * 3.6)
        : Math.max(0.55, 1 - Math.abs(slopeAlongCar) * 1.85);
    const fuelSpeedCurve = 0.22 + 0.78 * Math.pow(speedFrac, 1.65);
    let fuelDrain =
      (PHYSICS.fuelBurnIdle + PHYSICS.fuelBurnSpeedMax * throttle * fuelSpeedCurve * slopeFuelMul) * lapLengthNorm;
    if (upg) fuelDrain *= upg.fuelBurnMul;
    car.fuel = Math.max(0, car.fuel - fuelDrain * dt);
    car.fuelDrainNorm = Math.min(1, fuelDrain / 2.2);
  } else {
    car.tireDrainNorm = 0;
    car.fuelDrainNorm = 0;
  }

  // Exact 4-wheel + front-wing + diffuser 3D road-contact solver:
  // Guarantees ZERO uphill sink, ZERO fork drop, ZERO curb-straddle burying, ZERO dip/crest clipping!
  car.activeBranchId = postQ.onBranch && postQ.branch ? postQ.branch.id : null;
  car.activeBranchLabel = postQ.onBranch && postQ.branch ? postQ.branch.label : null;
  snapCarToTrackSurface(car, track, postQ);

  updateLapProgress(car, track, postQ.sample, raceTime, totalLaps, false);
}

/**
 * Ultra-fast zero-GC 3D contact grounding solver!
 * - Flat tracks: O(1) instant snap
 * - AI cars on elevated tracks: exact centerline surfaceY + slope pitch (eliminates 56 redundant queries/tick!)
 * - Player car on elevated tracks: exact 4-wheel fast ribbon lookup (zero allocations, zero wheel sink!)
 */
export function snapCarToTrackSurface(car, track, preQuery = null) {
  if (!track) return;
  if (!track.hasElevation) {
    car.y = 0.05;
    car.pitch = 0;
    car.roadRoll = 0;
    return;
  }
  const inFlatPitBoxZone =
    (car.pitState === 'servicing') ||
    ((car.pitState === 'entering' || car.pitState === 'exiting' || car.towState === 'pit_towing') &&
      car.pitS > 22 && car.pitS < track.pitLength - 22);
  if (inFlatPitBoxZone) {
    car.y = 0.045;
    car.pitch = 0;
    car.roadRoll = 0;
    return;
  }

  const q = preQuery || queryTrackSurface(track, car.x, car.z, car.trackIndex);
  car.trackIndex = q.index;

  // AI cars get crisp, exact slope-aligned elevation with zero extra surface lookups -> 85% less physics CPU!
  if (!car.isPlayer) {
    const s = q.sample;
    const slopeAlong = (s.slope || 0) * (Math.sin(car.heading) * (s.tx || 0) + Math.cos(car.heading) * (s.tz || 0));
    car.pitch = Math.max(-0.42, Math.min(0.42, -Math.atan(slopeAlong)));
    car.roadRoll = 0;
    car.y = q.surfaceY + Math.abs(Math.sin(car.pitch)) * 1.35;
    return;
  }

  // Player car: exact 4-wheel fast zero-alloc ribbon grounding!
  const drift = car.driftVisualAngle || 0;
  const effH = car.heading + drift;
  const fwdX = Math.sin(effH);
  const fwdZ = Math.cos(effH);
  const leftX = Math.cos(effH);
  const leftZ = -Math.sin(effH);
  const br = q.onBranch ? q.branch : null;

  const yC = q.surfaceY;
  const yFL = getFastSurfaceY(track, car.x + leftX * 1.06 + fwdX * 1.32, car.z + leftZ * 1.06 + fwdZ * 1.32, q.index, br);
  const yFR = getFastSurfaceY(track, car.x - leftX * 1.06 + fwdX * 1.32, car.z - leftZ * 1.06 + fwdZ * 1.32, q.index, br);
  const yRL = getFastSurfaceY(track, car.x + leftX * 1.12 - fwdX * 1.28, car.z + leftZ * 1.12 - fwdZ * 1.28, q.index, br);
  const yRR = getFastSurfaceY(track, car.x - leftX * 1.12 - fwdX * 1.28, car.z - leftZ * 1.12 - fwdZ * 1.28, q.index, br);

  const yFront = (yFL + yFR) * 0.5;
  const yRear = (yRL + yRR) * 0.5;
  const yLeft = (yFL + yRL) * 0.5;
  const yRight = (yFR + yRR) * 0.5;

  const exactPitch = Math.max(-0.42, Math.min(0.42, -Math.atan2(yFront - yRear, 2.60)));
  const exactRoll = Math.max(-0.22, Math.min(0.22, Math.atan2(yLeft - yRight, 2.18)));
  car.pitch = exactPitch;
  car.roadRoll = exactRoll;

  const sinP = Math.sin(exactPitch);
  const cosP = Math.cos(exactPitch);
  const sinD = Math.sin(drift);
  const cosD = Math.cos(drift);
  const sinR = Math.sin(exactRoll);
  const cosR = Math.cos(exactRoll);

  const reqY = (yGround, lx, ly, lz) => {
    const x1 = lx * cosR - ly * sinR;
    const y1 = lx * sinR + ly * cosR;
    const z2 = -x1 * sinD + lz * cosD;
    const dy = y1 * cosP - z2 * sinP;
    return yGround - dy;
  };

  car.y = Math.max(
    reqY(yC, 0, 0.00, 0.00),
    reqY(yFL, 1.06, 0.00, 1.32),
    reqY(yFR, -1.06, 0.00, 1.32),
    reqY(yRL, 1.12, 0.00, -1.28),
    reqY(yRR, -1.12, 0.00, -1.28)
  );
}

/**
 * F1 Recovery Tow Truck sequence:
 * 1. 'stopping'   -> stalled car coasts smoothly to a halt on track
 * 2. 'arriving'   -> recovery tow truck rolls smoothly right in front of the nose & hooks up
 * 3. 'towing'     -> tows car briskly along track spline to pit entry (flashing amber lights!)
 * 4. 'pit_towing' -> pulls down F1 pit lane straight into this car's own Team Pit Box & hands off to Pit Crew!
 */
function stepTowSequence(car, track, raceTime, dt, totalLaps, upg = null) {
  car.inLimpMode = true;
  car.curbRumble = 0;
  car.slipAmount = 0;
  car.driftIntensity = 0;
  car.driftVisualAngle = 0;
  car.isDrifting = false;
  car.tireDrainNorm = 0;
  car.fuelDrainNorm = 0;
  car.throttleInput = 0;
  car.brakeInput = 0;

  const box = track.pitBoxes[car.pitSlot] || track.pitBoxes[0];
  const hitchGap = 5.4;

  if (car.towState === 'stopping') {
    car.towTimer += dt;
    // Gently brake stalled car to a standstill
    const decel = Math.max(0, 1 - dt * 4.5);
    car.vx *= decel;
    car.vz *= decel;
    car.speed *= decel;
    car.x += car.vx * dt;
    car.z += car.vz * dt;

    const q = queryTrackSurface(track, car.x, car.z, car.trackIndex, 34, false);
    car.trackIndex = q.index;
    snapCarToTrackSurface(car, track, q);

    if (car.towTimer >= 0.72 || Math.abs(car.speed) < 0.8) {
      car.vx = 0;
      car.vz = 0;
      car.speed = 0;
      car.towState = 'arriving';
      car.towTimer = 0;
      car.towS = (q.sample.s + hitchGap) % track.totalLength;
      // Spawn tow truck ~18 units ahead-outside so it visibly rolls right up to the car's nose!
      const spawnPt = sampleTrackAtS(track, q.sample.s + 22);
      car.towX = spawnPt.x + spawnPt.nx * 3.2;
      car.towZ = spawnPt.z + spawnPt.nz * 3.2;
      car.towY = getExactSurfaceY(track, car.towX, car.towZ, q.index);
      car.towHeading = Math.atan2(spawnPt.tx, spawnPt.tz);
      car.prevTowX = car.towX;
      car.prevTowY = car.towY;
      car.prevTowZ = car.towZ;
      car.prevTowHeading = car.towHeading;
    }
  } else if (car.towState === 'arriving') {
    car.towTimer += dt;
    const q = queryTrackSurface(track, car.x, car.z, car.trackIndex, 34, false);
    car.trackIndex = q.index;
    const trackFwd = sampleTrackAtS(track, q.sample.s);
    const goalPt = sampleTrackAtS(track, q.sample.s + hitchGap);
    const goalHeading = Math.atan2(goalPt.tx, goalPt.tz);

    // Smoothly roll tow truck right in front of the stalled car
    const ease = Math.min(1, dt * 5.2);
    car.towX += (goalPt.x - car.towX) * ease;
    car.towZ += (goalPt.z - car.towZ) * ease;
    car.towY = getExactSurfaceY(track, car.towX, car.towZ, q.index);
    car.towHeading = wrapAngle(car.towHeading + wrapAngle(goalHeading - car.towHeading) * ease);

    // Align stalled car smoothly toward track direction & hitch point
    const carGoalHeading = Math.atan2(trackFwd.tx, trackFwd.tz);
    car.heading = wrapAngle(car.heading + wrapAngle(carGoalHeading - car.heading) * Math.min(1, dt * 4.5));
    car.x += (trackFwd.x - car.x) * Math.min(1, dt * 3.5);
    car.z += (trackFwd.z - car.z) * Math.min(1, dt * 3.5);
    snapCarToTrackSurface(car, track);

    if (car.towTimer >= 1.15) {
      car.towState = 'towing';
      car.towTimer = 0;
      car.towS = (q.sample.s + hitchGap) % track.totalLength;
      car.towEvent = 'hooked';
    }
  } else if (car.towState === 'towing') {
    // Brisk, steady recovery towing speed along the track spline toward pit entry!
    const towPtNow = sampleTrackAtS(track, car.towS);
    const cornerFactor = Math.abs(towPtNow.curvature) > 0.015 ? 0.76 : 1.0;
    const targetTowSpeed = 35 * cornerFactor;
    car.speed += (targetTowSpeed - car.speed) * Math.min(1, dt * 4.5);
    car.towS = (car.towS + car.speed * dt) % track.totalLength;

    const truckPt = sampleTrackAtS(track, car.towS);
    const carS = (car.towS - hitchGap + track.totalLength) % track.totalLength;
    const carPt = sampleTrackAtS(track, carS);

    // Gently shift toward the pit entry lane as the tow truck & car approach pitEntryU
    const u = car.towS / track.totalLength;
    const distToPitEntry = ((track.pitEntryU - u) + 1) % 1;
    let pitShift = 0;
    if (distToPitEntry < 0.08) {
      pitShift = -(track.halfWidth + 0.5) * (1 - distToPitEntry / 0.08);
    } else if (distToPitEntry > 0.96) {
      pitShift = -(track.halfWidth + 0.5);
    }

    car.towX += (truckPt.x + truckPt.nx * pitShift - car.towX) * Math.min(1, dt * 12);
    car.towZ += (truckPt.z + truckPt.nz * pitShift - car.towZ) * Math.min(1, dt * 12);
    car.towY = getExactSurfaceY(track, car.towX, car.towZ, car.trackIndex);
    const truckHead = Math.atan2(truckPt.tx, truckPt.tz);
    car.towHeading = wrapAngle(car.towHeading + wrapAngle(truckHead - car.towHeading) * Math.min(1, dt * 10));

    car.x += (carPt.x + carPt.nx * pitShift - car.x) * Math.min(1, dt * 12);
    car.z += (carPt.z + carPt.nz * pitShift - car.z) * Math.min(1, dt * 12);
    const towLinkHead = Math.atan2(car.towX - car.x, car.towZ - car.z);
    car.heading = wrapAngle(car.heading + wrapAngle(towLinkHead - car.heading) * Math.min(1, dt * 10));
    snapCarToTrackSurface(car, track);
    car.vx = Math.sin(car.heading) * car.speed;
    car.vz = Math.cos(car.heading) * car.speed;

    // Transition seamlessly into the F1 Pit Lane once the car itself reaches the pit entry mouth!
    const distCarToPitStart = Math.hypot(car.x - track.pitSamples[0].x, car.z - track.pitSamples[0].z);
    if (distCarToPitStart < 9.5 && (distToPitEntry < 0.04 || distToPitEntry > 0.96)) {
      car.towState = 'pit_towing';
      car.pitS = 0;
    }
  } else if (car.towState === 'pit_towing') {
    const distToBox = box.pitS - car.pitS;
    const pullInDist = 15;
    const targetSpeed = distToBox < pullInDist ? Math.max(6, (distToBox / pullInDist) * 24) : 24;
    car.speed += (targetSpeed - car.speed) * Math.min(1, dt * 5.5);
    car.pitS += car.speed * dt;

    // Tow truck runs just ahead of the car along pit lane & pulls into the team bay
    const truckPitS = Math.min(track.pitLength, car.pitS + hitchGap);
    const truckPt = samplePitAtS(track, truckPitS);
    const carPt = samplePitAtS(track, Math.min(car.pitS, box.pitS));

    let carBlend = 0;
    if (distToBox < pullInDist) {
      const t = Math.max(0, Math.min(1, 1 - distToBox / pullInDist));
      carBlend = t * t * (3 - 2 * t);
    }
    const truckDistToBox = box.pitS - truckPitS;
    let truckBlend = 0;
    if (truckDistToBox < pullInDist) {
      const t = Math.max(0, Math.min(1, 1 - Math.max(0, truckDistToBox) / pullInDist));
      truckBlend = t * t * (3 - 2 * t) * 0.75;
    }

    const goalTowX = truckPt.x + (box.boxX - box.fastX) * truckBlend;
    const goalTowZ = truckPt.z + (box.boxZ - box.fastZ) * truckBlend;
    car.towX += (goalTowX - car.towX) * Math.min(1, dt * 11);
    car.towY = 0.045;
    car.towZ += (goalTowZ - car.towZ) * Math.min(1, dt * 11);
    const th = Math.atan2(truckPt.tx, truckPt.tz);
    car.towHeading = wrapAngle(car.towHeading + wrapAngle(th - car.towHeading) * Math.min(1, dt * 10));

    const goalCarX = carPt.x + (box.boxX - box.fastX) * carBlend;
    const goalCarZ = carPt.z + (box.boxZ - box.fastZ) * carBlend;
    car.x += (goalCarX - car.x) * Math.min(1, dt * 11);
    car.z += (goalCarZ - car.z) * Math.min(1, dt * 11);
    const ch = Math.atan2(car.towX - car.x, car.towZ - car.z);
    car.heading = wrapAngle(car.heading + wrapAngle(ch - car.heading) * Math.min(1, dt * 10));
    snapCarToTrackSurface(car, track);
    car.towY = Math.max(0.045, getExactSurfaceY(track, car.towX, car.towZ, car.trackIndex));
    car.vx = Math.sin(car.heading) * car.speed;
    car.vz = Math.cos(car.heading) * car.speed;

    // Delivered cleanly to Team Pit Box -> detach tow truck & hand off to F1 Pit Crew!
    if (car.pitS >= box.pitS - 0.6) {
      const pitCalc = computeDynamicPitDuration(car, upg);
      car.pitDuration = pitCalc.total;
      car.pitBreakdown = pitCalc;
      car.towState = 'none';
      car.towEvent = 'delivered';
      car.pitState = 'servicing';
      car.pitTimer = 0;
      car.pitStartTire = car.tireHealth;
      car.pitStartFuel = 0;
      car.speed = 0;
      car.vx = 0;
      car.vz = 0;
      car.pitEvent = 'service_start';
    }
  }

  const q = queryTrackSurface(track, car.x, car.z, car.trackIndex, 34, false);
  car.trackIndex = q.index;
  updateLapProgress(car, track, q.sample, raceTime, totalLaps, true);
}

/**
 * Unified F1 Pit-Stop Duration (1:1 identical baseline stand time for Player & AI!):
 * - Base stand time matches PHYSICS.pitStopDuration (2.35s) scaled identically by Pit-Crew level
 * - Plus identical repair penalty for heavy wing/body damage (> 8%)
 */
export function computeDynamicPitDuration(car, upg = null) {
  const crewScale = upg ? Math.max(0.45, upg.pitDuration / PHYSICS.pitStopDuration) : 1.0;
  const tireLoss = Math.max(0, Math.min(1, (100 - (car.tireHealth ?? 100)) / 100));
  const fuelLoss = Math.max(0, Math.min(1, (100 - (car.fuel ?? 100)) / 100));
  const dmg = Math.max(0, Math.min(1, car.damage || 0));

  const tBase = PHYSICS.pitStopDuration * crewScale;
  const tDamage = dmg > 0.08 ? (0.35 + dmg * 0.95) * crewScale : 0;
  const total = Math.round(Math.max(1.0, tBase + tDamage) * 100) / 100;

  return {
    total,
    tBase,
    tTire: tBase * 0.65,
    tFuel: tBase * 0.35,
    tDamage,
    tireLossPct: Math.round(tireLoss * 100),
    fuelLossPct: Math.round(fuelLoss * 100),
    damagePct: Math.round(dmg * 100),
    isClean: dmg <= 0.08
  };
}

/**
 * Real Formula 1 pit lane sequence:
 * Fast lane -> diagonal pull-in to THIS car's own team pit box -> jack-up & crew service -> pull-out to fast lane -> exit
 */
function stepPitSequence(car, track, raceTime, dt, totalLaps, upg = null) {
  car.surface = 'pit';
  car.curbRumble = 0;
  car.slipAmount = 0;
  car.driftIntensity = 0;
  car.driftVisualAngle = 0;
  car.isDrifting = false;
  car.driftCharge = 0;
  car.driftBoostTimer = 0;
  car.slipstreamCharge = 0;
  car.slipstreamBoostTimer = 0;
  car.tireDrainNorm = 0;
  car.fuelDrainNorm = 0;

  const pitSpeed = upg ? upg.pitSpeedLimit : PHYSICS.pitSpeedLimit;
  if (car.pitState === 'entering') {
    const preview = computeDynamicPitDuration(car, upg);
    car.pitDuration = preview.total;
    car.pitBreakdown = preview;
  }
  const pitDuration = car.pitDuration || PHYSICS.pitStopDuration;

  const box = track.pitBoxes[car.pitSlot] || track.pitBoxes[0];
  const pullInDist = 20;  // Smooth cinematic diagonal turn-in from fast lane to team pit bay
  const pullOutDist = 18; // Smooth diagonal merge back onto pit fast lane

  if (car.pitState === 'entering') {
    car.pitLift = 0;
    car.pitWheelPull = 0;
    car.pitPhase = 'idle';
    const distToBox = Math.max(0, box.pitS - car.pitS);

    // Progressive F1 Pit Limiter deceleration: smooth braking into the pit speed limit & gentle stop on the marks!
    let targetSpeed = pitSpeed;
    if (distToBox < pullInDist) {
      const stopT = distToBox / pullInDist;
      targetSpeed = Math.max(2.6, pitSpeed * Math.pow(stopT, 0.72));
    }
    const prevSpd = car.speed;
    const brakeLerp = distToBox < pullInDist ? 5.6 : 3.8;
    car.speed += (targetSpeed - car.speed) * Math.min(1, dt * brakeLerp);
    const brakeDip = Math.max(0, Math.min(0.032, (prevSpd - car.speed) * 0.04));
    car.accelPitch += (brakeDip - car.accelPitch) * Math.min(1, dt * 8);
    car.bodyRoll += (0 - car.bodyRoll) * Math.min(1, dt * 8);
    car.smoothSteer += (0 - car.smoothSteer) * Math.min(1, dt * 6);
    car.steerAngle += (0 - car.steerAngle) * Math.min(1, dt * 8);
    car.pitS += car.speed * dt;

    const pt = samplePitAtS(track, Math.min(car.pitS, box.pitS));
    const ptAhead = samplePitAtS(track, Math.min(car.pitS + 5.0, box.pitS));

    // Smoothly decay initial entry offset over adaptive decay distance -> ZERO teleport or sideways jerk!
    const decayDist = car.pitEntryDecayDist || 26;
    const entryTraveled = Math.max(0, car.pitS - (car.pitEntryStartS || 0));
    const entryT = Math.min(1, entryTraveled / decayDist);
    const entryRemain = 1 - entryT * entryT * (3 - 2 * entryT);

    // Smoothly blend lateral position from fast lane (0) into this team's pit bay
    let pullBlend = 0;
    let pullBlendAhead = 0;
    if (distToBox < pullInDist) {
      const t = Math.max(0, Math.min(1, 1 - distToBox / pullInDist));
      pullBlend = t * t * (3 - 2 * t);
    }
    const distAhead = Math.max(0, box.pitS - Math.min(car.pitS + 5.0, box.pitS));
    if (distAhead < pullInDist) {
      const ta = Math.max(0, Math.min(1, 1 - distAhead / pullInDist));
      pullBlendAhead = ta * ta * (3 - 2 * ta);
    }

    const bayDx = box.boxX - box.fastX;
    const bayDz = box.boxZ - box.fastZ;
    car.x = pt.x + bayDx * pullBlend + (car.pitEntryOffX || 0) * entryRemain;
    car.z = pt.z + bayDz * pullBlend + (car.pitEntryOffZ || 0) * entryRemain;

    // Analytic curve tangent heading -> silky smooth nose alignment (zero position-delta twitch!)
    const entryAheadT = Math.min(1, (entryTraveled + 5.0) / decayDist);
    const entryAheadRemain = 1 - entryAheadT * entryAheadT * (3 - 2 * entryAheadT);
    const aheadX = ptAhead.x + bayDx * pullBlendAhead + (car.pitEntryOffX || 0) * entryAheadRemain;
    const aheadZ = ptAhead.z + bayDz * pullBlendAhead + (car.pitEntryOffZ || 0) * entryAheadRemain;
    const tx = aheadX - car.x;
    const tz = aheadZ - car.z;
    const targetHeading = Math.hypot(tx, tz) > 0.25 ? Math.atan2(tx, tz) : Math.atan2(box.tx, box.tz);
    car.heading = wrapAngle(car.heading + wrapAngle(targetHeading - car.heading) * Math.min(1, dt * 8.5));
    car.vx = Math.sin(car.heading) * car.speed;
    car.vz = Math.cos(car.heading) * car.speed;

    if (car.pitS >= box.pitS - 0.35) {
      const pitCalc = computeDynamicPitDuration(car, upg);
      car.pitDuration = pitCalc.total;
      car.pitBreakdown = pitCalc;
      car.pitState = 'servicing';
      car.pitTimer = 0;
      car.pitStartTire = car.tireHealth;
      car.pitStartFuel = car.fuel;
      car.speed = 0;
      car.vx = 0;
      car.vz = 0;
      car.pitEvent = 'service_start';
    }
  } else if (car.pitState === 'servicing') {
    car.pitTimer += dt;
    // Gently settle onto exact pit box mark without teleporting/snapping
    const settle = Math.min(1, dt * 14);
    car.x += (box.boxX - car.x) * settle;
    car.z += (box.boxZ - car.z) * settle;
    const boxHead = Math.atan2(box.tx, box.tz);
    car.heading = wrapAngle(car.heading + wrapAngle(boxHead - car.heading) * settle);
    car.bodyRoll += (0 - car.bodyRoll) * Math.min(1, dt * 12);

    const progress = Math.min(1, car.pitTimer / pitDuration);
    car.tireHealth = car.pitStartTire + (100 - car.pitStartTire) * progress;
    car.fuel = car.pitStartFuel + (100 - car.pitStartFuel) * progress;
    car.inLimpMode = false;

    // Authentic 5-phase F1 Pit Stop Choreography!
    // 0.00..0.16: Front & Rear Jacks lift car
    // 0.16..0.44: Gunners unbolt + old tires slide off axles
    // 0.44..0.68: Fresh tires mounted onto axles
    // 0.68..0.80: Gunners bolt tight
    // 0.80..1.00: Jacks drop car onto tarmac with crisp suspension settle -> GREEN LIGHT GO!
    if (progress < 0.16) {
      car.pitPhase = 'jack_up';
      const t = progress / 0.16;
      car.pitLift = t * t * (3 - 2 * t);
      car.pitWheelPull = 0;
      // Front lifts a fraction before rear -> realistic quick-jack pitch!
      car.accelPitch = -0.025 * car.pitLift;
    } else if (progress < 0.44) {
      car.pitPhase = 'wheels_off';
      car.pitLift = 1;
      const t = Math.max(0, Math.min(1, (progress - 0.22) / 0.22));
      car.pitWheelPull = t * t * (3 - 2 * t);
      car.accelPitch = 0;
    } else if (progress < 0.68) {
      car.pitPhase = 'wheels_on';
      car.pitLift = 1;
      const t = Math.max(0, Math.min(1, (progress - 0.48) / 0.20));
      car.pitWheelPull = 1 - (t * t * (3 - 2 * t));
      car.accelPitch = 0;
    } else if (progress < 0.80) {
      car.pitPhase = 'bolt';
      car.pitLift = 1;
      car.pitWheelPull = 0;
      car.accelPitch = 0;
    } else {
      car.pitPhase = 'drop_go';
      const t = Math.min(1, (progress - 0.80) / 0.11);
      // Fast drop with subtle suspension settle (clamped >= 0 so tires NEVER sink into tarmac!)
      if (t < 1) {
        car.pitLift = 1 - t * t;
        car.accelPitch = 0.015 * t;
      } else {
        const bounceT = Math.min(1, (progress - 0.91) / 0.09);
        car.pitLift = 0;
        car.accelPitch = -0.018 * Math.sin(bounceT * Math.PI);
      }
      car.pitWheelPull = 0;
    }

    if (car.pitTimer >= pitDuration) {
      car.tireHealth = 100;
      car.fuel = 100;
      car.tiresRuined = false;
      car.inLimpMode = false;
      if ((car.damage || 0) > 0.08) {
        car.repairedDamage = true;
      }
      car.damage = 0;
      if (car.nextPitCompound && TIRE_COMPOUNDS[car.nextPitCompound]) {
        car.tireCompound = car.nextPitCompound;
      }
      car.nextPitCompound = null;
      car.pitLift = 0;
      car.pitWheelPull = 0;
      car.pitPhase = 'idle';
      car.pitCount += 1;
      car.hasPittedThisLap = true;
      car.pitRequested = false;
      car.autoPitGuiding = false;
      car.aiWantsPit = false;
      if (!car.isPlayer) {
        // Fresh staggered critical tire threshold for the next stint!
        car.aiPitTireThresh = Math.max(19, Math.min(35, 21 + ((car.gridIndex * 3 + car.pitCount * 2) % 7) * 2.1 + (Math.random() - 0.5) * 3.5));
      }
      car.pitState = 'exiting';
      car.pitS = box.pitS;
      car.pitEvent = 'service_done';
    }
  } else if (car.pitState === 'exiting') {
    car.pitLift = 0;
    car.pitWheelPull = 0;
    car.pitPhase = 'idle';
    // Smoothly accelerate out of box -> pit limiter -> fast seamless merge onto main straight!
    const exitFrac = car.pitS / Math.max(1, track.pitLength);
    const mergeRamp = Math.max(0, Math.min(1, (exitFrac - 0.72) / 0.28));
    const mergeBoost = pitSpeed + 1.5 + mergeRamp * mergeRamp * Math.max(16, 42 - pitSpeed);
    const prevSpd = car.speed;
    car.speed += (mergeBoost - car.speed) * Math.min(1, dt * 4.8);
    // Subtle rear squat on pit-box launch!
    const launchSquat = Math.max(-0.030, Math.min(0, -(car.speed - prevSpd) * 0.045));
    car.accelPitch += (launchSquat - car.accelPitch) * Math.min(1, dt * 8);
    car.bodyRoll += (0 - car.bodyRoll) * Math.min(1, dt * 8);
    car.smoothSteer = 0;
    car.steerAngle += (0 - car.steerAngle) * Math.min(1, dt * 10);
    car.smoothThrottle += (0.88 - car.smoothThrottle) * Math.min(1, dt * 5);
    car.pitS += car.speed * dt;

    const pt = samplePitAtS(track, Math.min(car.pitS, track.pitLength));
    const ptAhead = samplePitAtS(track, Math.min(car.pitS + 5.5, track.pitLength));
    const outDist = Math.max(0, car.pitS - box.pitS);
    let blend = 0;
    let blendAhead = 0;
    if (outDist < pullOutDist) {
      const t = Math.max(0, Math.min(1, 1 - outDist / pullOutDist));
      blend = t * t * (3 - 2 * t);
    }
    const outDistAhead = outDist + 5.5;
    if (outDistAhead < pullOutDist) {
      const ta = Math.max(0, Math.min(1, 1 - outDistAhead / pullOutDist));
      blendAhead = ta * ta * (3 - 2 * ta);
    }

    const bayDx = box.boxX - box.fastX;
    const bayDz = box.boxZ - box.fastZ;
    car.x = pt.x + bayDx * blend;
    car.z = pt.z + bayDz * blend;

    const aheadX = ptAhead.x + bayDx * blendAhead;
    const aheadZ = ptAhead.z + bayDz * blendAhead;
    const tx = aheadX - car.x;
    const tz = aheadZ - car.z;
    const targetHeading = Math.hypot(tx, tz) > 0.25 ? Math.atan2(tx, tz) : Math.atan2(pt.tx, pt.tz);
    car.heading = wrapAngle(car.heading + wrapAngle(targetHeading - car.heading) * Math.min(1, dt * 8.5));
    car.vx = Math.sin(car.heading) * car.speed;
    car.vz = Math.cos(car.heading) * car.speed;

    if (car.pitS >= track.pitLength - 0.6) {
      car.pitState = 'none';
      car.pitEvent = 'exit';
    }
  }

  snapCarToTrackSurface(car, track);
  const q = queryTrackSurface(track, car.x, car.z, car.trackIndex, 34, false);
  car.trackIndex = q.index;
  updateLapProgress(car, track, q.sample, raceTime, totalLaps, false);
}

function updateLapProgress(car, track, sample, raceTime, totalLaps, isTowed = false) {
  const u = sample.u;
  car.trackS = sample.s;

  if (car.nextCheckpoint < track.checkpoints.length) {
    const cpU = track.checkpoints[car.nextCheckpoint];
    if (u >= cpU && u < cpU + 0.22) {
      car.nextCheckpoint++;
      if (car.nextCheckpoint >= track.checkpoints.length) {
        car.passedAllCheckpoints = true;
      }
    }
  }

  if (car.prevU > 0.82 && u < 0.18 && car.passedAllCheckpoints) {
    const lapTime = raceTime - car.lapStartTime;
    // Don't record a towed lap or a Qualifying flying lead-in (lap 0) as a timed lap!
    if (car.lap >= 1 && !isTowed && lapTime > 5) {
      car.lastLapTime = lapTime;
      if (lapTime < car.bestLapTime) {
        car.bestLapTime = lapTime;
      }
    }
    car.lapStartTime = raceTime;
    car.nextCheckpoint = 0;
    car.passedAllCheckpoints = false;
    car.hasPittedThisLap = false;

    if (!car.finished) {
      if (car.lap >= totalLaps) {
        if (!isTowed) {
          car.finished = true;
          car.finishTime = raceTime;
        }
      } else {
        car.lap += 1;
      }
    }
  }

  car.prevU = u;
  if (!car.finished) {
    car.currentLapTime = Math.max(0, raceTime - car.lapStartTime);
  }

  let effectiveU = u;
  if (car.lap === 1 && car.nextCheckpoint === 0 && u > 0.75) {
    effectiveU = u - 1;
  } else if (car.passedAllCheckpoints && u < 0.15) {
    effectiveU = 1 + u;
  }

  if (car.finished) {
    car.totalProgress = (totalLaps + 2) * track.totalLength - car.finishTime * 10;
  } else {
    car.totalProgress = (car.lap - 1 + effectiveU) * track.totalLength;
  }
}

/**
 * Exact solid circle-vs-circle and circle-vs-OBB collisions against every physical obstacle
 * (pit wall, bollards, start towers, tire stacks, concrete barriers, garages, trees, buildings, rocks)
 */
function resolveObstacleCollisions(car, track, fwdX, fwdZ, guideForward = false) {
  const carR = PHYSICS.carRadius;
  let anyHit = false;
  const grid = track.obstacleGrid;

  // 2 quick separation passes guarantee solid, zero-clipping contact even in corners & pillar clusters!
  for (let pass = 0; pass < 2; pass++) {
    let passHit = false;
    let listCount = 2;
    let gridBucket = null;
    if (grid) {
      const cx = Math.floor(car.x / OBSTACLE_GRID_CELL);
      const cz = Math.floor(car.z / OBSTACLE_GRID_CELL);
      gridBucket = grid.get(((cx + 512) << 12) | ((cz + 512) & 0xfff));
      if (!gridBucket || gridBucket.length === 0) break;
      listCount = 1;
    }

    for (let l = 0; l < listCount; l++) {
      const list = grid ? gridBucket : (l === 0 ? track.obstacles : track.sceneryObstacles);
      if (!list || list.length === 0) continue;

      for (let i = 0; i < list.length; i++) {
        const ob = list[i];
        let nx = 0, nz = 0, pen = 0;

        if (ob.type === 'circle') {
          const dx = car.x - ob.x;
          const dz = car.z - ob.z;
          const sumR = carR + ob.r;
          if (Math.abs(dx) >= sumR || Math.abs(dz) >= sumR) continue;
          const d2 = dx * dx + dz * dz;
          if (d2 >= sumR * sumR) continue;
          const dist = Math.sqrt(d2) || 0.001;
          nx = dx / dist;
          nz = dz / dist;
          pen = sumR - dist;
        } else {
          const maxReach = Math.max(ob.hx, ob.hz) + carR + 2;
          const dx = car.x - ob.x;
          const dz = car.z - ob.z;
          if (Math.abs(dx) >= maxReach || Math.abs(dz) >= maxReach) continue;

          let lx = dx;
          let lz = dz;
          let cosY = 1;
          let sinY = 0;
          if (ob.rotY) {
            cosY = Math.cos(ob.rotY);
            sinY = Math.sin(ob.rotY);
            lx = dx * cosY - dz * sinY;
            lz = dx * sinY + dz * cosY;
          }

          const cx = Math.max(-ob.hx, Math.min(ob.hx, lx));
          const cz = Math.max(-ob.hz, Math.min(ob.hz, lz));
          const ex = lx - cx;
          const ez = lz - cz;
          const d2 = ex * ex + ez * ez;
          if (d2 >= carR * carR) continue;

          let lnx = 0, lnz = 0;
          if (d2 > 1e-6) {
            const dist = Math.sqrt(d2);
            lnx = ex / dist;
            lnz = ez / dist;
            pen = carR - dist;
          } else {
            const px = ob.hx - Math.abs(lx);
            const pz = ob.hz - Math.abs(lz);
            if (px < pz) {
              lnx = lx >= 0 ? 1 : -1;
              pen = px + carR;
            } else {
              lnz = lz >= 0 ? 1 : -1;
              pen = pz + carR;
            }
          }

          if (ob.rotY) {
            nx = lnx * cosY + lnz * sinY;
            nz = -lnx * sinY + lnz * cosY;
          } else {
            nx = lnx;
            nz = lnz;
          }
        }

        if (pen > 0) {
          anyHit = true;
          passHit = true;
          const extraClear = car.isPlayer && guideForward ? 0.05 : 0.015;
          car.x += nx * (pen + extraClear);
          car.z += nz * (pen + extraClear);

          const vn = car.vx * nx + car.vz * nz;
          if (vn < 0) {
            const impact = Math.min(1, Math.abs(vn) / 26);
            if (impact > 0.14) {
              car.wallImpact = Math.max(car.wallImpact, impact);
            }

            if (car.isPlayer && guideForward && car.speed >= -1.5) {
              // Clean glance-off & gentle anti-stick deflection so player never gets wedged on pit walls / tire stacks!
              const cFwdX = Math.sin(car.heading);
              const cFwdZ = Math.cos(car.heading);
              let oTx = -nz;
              let oTz = nx;
              const samp = track.samples[car.trackIndex];
              const refX = samp ? samp.tx : cFwdX;
              const refZ = samp ? samp.tz : cFwdZ;
              if (oTx * refX + oTz * refZ < 0) {
                oTx = -oTx;
                oTz = -oTz;
              }
              const speedBefore = Math.hypot(car.vx, car.vz);
              const pushOut = Math.min(4.2, 1.3 + Math.abs(vn) * 0.18);
              const vt = car.vx * oTx + car.vz * oTz;
              const scrub = ob.kind === 'tire' ? 0.90 : 0.88;
              const newVt = Math.max(vt * scrub, speedBefore * scrub * 0.72, 6.5);
              car.vx = oTx * newVt + nx * pushOut;
              car.vz = oTz * newVt + nz * pushOut;

              const noseDotN = cFwdX * nx + cFwdZ * nz;
              if (noseDotN < 0.05) {
                const guideH = Math.atan2(oTx + nx * 0.18, oTz + nz * 0.18);
                const hErr = wrapAngle(guideH - car.heading);
                const deflect = Math.min(0.36, 0.12 + Math.abs(vn) * 0.010);
                car.heading = wrapAngle(car.heading + hErr * deflect);
                if (car.yawRate * hErr < 0) car.yawRate *= 0.25;
              }
              car.speed = car.vx * Math.sin(car.heading) + car.vz * Math.cos(car.heading);
            } else {
              const bounce = ob.kind === 'tire' ? 0.10 : 0.06;
              car.vx -= (1 + bounce) * vn * nx;
              car.vz -= (1 + bounce) * vn * nz;

              const scrub = ob.kind === 'tire' ? 0.88 : 0.84;
              car.vx *= scrub;
              car.vz *= scrub;
              car.speed = car.vx * fwdX + car.vz * fwdZ;
            }
          }
        }
      }
    }
    if (!passHit) break;
  }
  return anyHit;
}

/**
 * Exact 2-circle F1 chassis capsule collision matching our 3D F1 car geometry:
 * - Outer wheel-to-wheel width = 2.76u -> sphereR = 1.40 (minDist = 2.80u -> ZERO tire clipping!)
 * - Front wing to rear wing length = 4.90u -> axleOff = 1.08 (4.96u total -> ZERO wing clipping!)
 */
export function resolveCarCollisions(cars, track = null) {
  const sphereR = 1.40;
  const minDist = sphereR * 2;
  const minDistSq = minDist * minDist;
  const axleOff = 1.08;
  const broadSq = 30; // Quick center-to-center broadphase reject (> 5.5u)
  const touched = track ? new Set() : null;

  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      if (a.pitState !== 'none' || a.towState !== 'none') continue;
      const aFx = Math.sin(a.heading) * axleOff;
      const aFz = Math.cos(a.heading) * axleOff;

      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j];
        if (b.pitState !== 'none' || b.towState !== 'none') continue;

        const cdx = b.x - a.x;
        const cdz = b.z - a.z;
        if (cdx * cdx + cdz * cdz > broadSq) continue;

        const bFx = Math.sin(b.heading) * axleOff;
        const bFz = Math.cos(b.heading) * axleOff;

        let bestPen = 0;
        let bestNx = 0;
        let bestNz = 0;

        for (let sa = -1; sa <= 1; sa += 2) {
          const ax = a.x + aFx * sa;
          const az = a.z + aFz * sa;
          for (let sb = -1; sb <= 1; sb += 2) {
            const bx = b.x + bFx * sb;
            const bz = b.z + bFz * sb;
            const dx = bx - ax;
            const dz = bz - az;
            const d2 = dx * dx + dz * dz;
            if (d2 >= minDistSq || d2 < 1e-6) continue;
            const dist = Math.sqrt(d2);
            const pen = minDist - dist;
            if (pen > bestPen) {
              bestPen = pen;
              bestNx = dx / dist;
              bestNz = dz / dist;
            }
          }
        }

        if (bestPen <= 0) continue;

        // Crisp full separation across 3 passes -> ZERO visual car-on-car overlapping!
        const sep = bestPen * 0.52;
        a.x -= bestNx * sep;
        a.z -= bestNz * sep;
        b.x += bestNx * sep;
        b.z += bestNz * sep;
        if (touched) {
          touched.add(a);
          touched.add(b);
        }

        if (pass === 0) {
          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const relNormal = rvx * bestNx + rvz * bestNz;

          if (relNormal < 0) {
            const restitution = 0.14;
            const jImp = -(1 + restitution) * relNormal * 0.5;
            a.vx -= jImp * bestNx;
            a.vz -= jImp * bestNz;
            b.vx += jImp * bestNx;
            b.vz += jImp * bestNz;

            a.vx *= 0.98;
            a.vz *= 0.98;
            b.vx *= 0.98;
            b.vz *= 0.98;

            a.speed = a.vx * Math.sin(a.heading) + a.vz * Math.cos(a.heading);
            b.speed = b.vx * Math.sin(b.heading) + b.vz * Math.cos(b.heading);

            const impact = Math.min(1, Math.abs(relNormal) / 24);
            if (impact > 0.16) {
              if (impact > a.carImpact) a.carImpact = impact;
              if (impact > b.carImpact) b.carImpact = impact;
              if (impact > 0.34) {
                const dmg = (impact - 0.30) * 0.22;
                a.damage = Math.min(1, (a.damage || 0) + dmg);
                b.damage = Math.min(1, (b.damage || 0) + dmg);
              }
            }
          }
        }
      }
    }
  }

  // Re-ground any car pushed laterally/uphill by a collision so it NEVER dips into slopes or curbs!
  if (touched && touched.size > 0) {
    for (const car of touched) {
      snapCarToTrackSurface(car, track);
    }
  }
}
