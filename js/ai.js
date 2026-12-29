// Advanced F1 AI: physics-based late braking, outside-apex-outside racing line,
// slipstream hunting, side-by-side awareness, defensive positioning & smart pit strategy

import { PHYSICS, DIFFICULTY_PRESETS, TIRE_COMPOUNDS, getPlayerUpgradeStats } from './config.js';
import { sampleTrackAtS, sampleBranchAtS, queryTrackSurface } from './tracks.js';

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Cache smoothed racing-line lateral offsets per track (computed once, O(1) lookup at 60 FPS!)
const racingLineCache = new Map();

function getRacingLineOffset(track, s) {
  let line = racingLineCache.get(track.id);
  if (!line) {
    const n = track.sampleCount;
    const raw = new Float32Array(n);
    const isStreet = track.theme === 'harbor' || track.theme === 'night' || track.theme === 'garage';
    const maxLat = track.halfWidth * (isStreet ? 0.56 : 0.68);

    // Step 1: Set apex on inside of bends, outside on entry/exit
    for (let i = 0; i < n; i++) {
      const curHere = track.samples[i].curvature;
      const curAhead = track.samples[(i + 14) % n].curvature;
      const curFar = track.samples[(i + 26) % n].curvature;
      const curBehind = track.samples[(i - 12 + n) % n].curvature;

      let target = 0;
      if (Math.abs(curHere) > 0.0055) {
        // Inside apex (curvature > 0 turns right -> +n is inside; curvature < 0 turns left -> -n is inside)
        const apexSign = curHere > 0 ? 1 : -1;
        const strength = Math.min(1, Math.abs(curHere) / 0.022);
        target = apexSign * maxLat * (0.55 + 0.45 * strength);
      } else if (Math.abs(curAhead) > 0.007) {
        // Swing gently to the outside before corner entry to open up the radius!
        const outSign = curAhead > 0 ? -1 : 1;
        target = outSign * maxLat * 0.62;
      } else if (Math.abs(curBehind) > 0.007) {
        // Track out smoothly toward outside curb on corner exit!
        const outSign = curBehind > 0 ? -1 : 1;
        target = outSign * maxLat * 0.52;
      } else if (Math.abs(curFar) > 0.009) {
        const outSign = curFar > 0 ? -1 : 1;
        target = outSign * maxLat * 0.35;
      }
      raw[i] = target;
    }

    // Step 2: 3-pass Gaussian-like circular smoothing for fluid, natural F1 lines
    let bufA = raw;
    let bufB = new Float32Array(n);
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < n; i++) {
        bufB[i] =
          bufA[(i - 2 + n) % n] * 0.15 +
          bufA[(i - 1 + n) % n] * 0.22 +
          bufA[i] * 0.26 +
          bufA[(i + 1) % n] * 0.22 +
          bufA[(i + 2) % n] * 0.15;
      }
      const tmp = bufA;
      bufA = bufB;
      bufB = tmp;
    }
    line = bufA;
    racingLineCache.set(track.id, line);
  }

  const len = track.totalLength;
  const wrapped = ((s % len) + len) % len;
  const f = (wrapped / len) * track.sampleCount;
  const i0 = Math.floor(f) % track.sampleCount;
  const i1 = (i0 + 1) % track.sampleCount;
  const frac = f - Math.floor(f);
  return line[i0] + (line[i1] - line[i0]) * frac;
}

/**
 * Compute optimal corner apex speed & physics braking-curve target speed
 * -> Bots stay flat-out on straights, brake late right into the apex, and accelerate hard out!
 */
function computeOptimalTargetSpeed(car, track, profile, diff, pitStopsEnabled, wetness = 0, adaptPace = 1.0, adaptCorner = 1.0) {
  const maxStraight =
    PHYSICS.maxSpeed *
    profile.pace *
    diff.paceMul *
    adaptPace *
    car.aiMistakeFactor *
    (1 - (car.damage || 0) * PHYSICS.maxDamageSpeedLoss);
  const comp = TIRE_COMPOUNDS[car.tireCompound] || TIRE_COMPOUNDS.soft;
  const compGrip = comp.gripMul * (1 - wetness) + comp.wetGripMul * wetness;
  const tireGripFactor =
    (pitStopsEnabled && car.tireHealth < 25
      ? 0.84 + 0.14 * (car.tireHealth / 25)
      : pitStopsEnabled
      ? 0.96 + 0.04 * Math.min(1, (car.tireHealth - 25) / 75)
      : 1.0) * compGrip;

  // Natural human-like cornering speed (varies slightly per corner via aiCornerPaceMul so bots aren't robotic!)
  const cornerImperf = car.aiCornerPaceMul ?? 1.0;
  const isStreet = track.theme === 'harbor' || track.theme === 'night' || track.theme === 'garage';
  const cornerGripK = (isStreet ? 0.90 : 1.14) * profile.cornerSkill * diff.cornerMul * adaptCorner * cornerImperf * tireGripFactor;
  const brakeDecel = 46 * diff.brakeSkill * tireGripFactor;

  let allowedSpeed = maxStraight;

  // Scan ahead from 6u to 78u using true kinematics: v_now <= sqrt(v_corner^2 + 2 * a_brake * dist)
  for (let dist = 6; dist <= 78; dist += 6) {
    const pt = sampleTrackAtS(track, car.trackS + dist);
    const absK = Math.abs(pt.curvature);
    if (absK < 0.0045) continue;

    const vCorner = Math.min(maxStraight, Math.max(22, Math.sqrt(cornerGripK / absK) * 5.60));
    const effectiveDist = Math.max(0, dist - 2.5);
    const vBraking = Math.sqrt(vCorner * vCorner + 2 * brakeDecel * effectiveDist);
    if (vBraking < allowedSpeed) {
      allowedSpeed = vBraking;
    }
  }

  return allowedSpeed;
}

/**
 * Optimal corner speed along a branching route ("Abzweigung"), seamlessly looking past the merge!
 */
function computeBranchTargetSpeed(car, track, branch, branchS, profile, diff, pitStopsEnabled, wetness = 0, adaptPace = 1.0, adaptCorner = 1.0) {
  const maxStraight =
    PHYSICS.maxSpeed *
    profile.pace *
    diff.paceMul *
    adaptPace *
    car.aiMistakeFactor *
    (1 - (car.damage || 0) * PHYSICS.maxDamageSpeedLoss);
  const comp = TIRE_COMPOUNDS[car.tireCompound] || TIRE_COMPOUNDS.soft;
  const compGrip = comp.gripMul * (1 - wetness) + comp.wetGripMul * wetness;
  const tireGripFactor =
    (pitStopsEnabled && car.tireHealth < 25
      ? 0.84 + 0.14 * (car.tireHealth / 25)
      : pitStopsEnabled
      ? 0.96 + 0.04 * Math.min(1, (car.tireHealth - 25) / 75)
      : 1.0) * compGrip;

  const cornerImperf = car.aiCornerPaceMul ?? 1.0;
  const isNarrow = branch.halfWidth < 6.4;
  const cornerGripK = (isNarrow ? 0.86 : 1.00) * profile.cornerSkill * diff.cornerMul * adaptCorner * cornerImperf * tireGripFactor;
  const brakeDecel = 46 * diff.brakeSkill * tireGripFactor;

  let allowedSpeed = maxStraight;
  for (let dist = 6; dist <= 72; dist += 6) {
    const sProbe = branchS + dist;
    let absK;
    if (sProbe <= branch.totalLength) {
      absK = Math.abs(sampleBranchAtS(branch, sProbe).curvature);
    } else {
      const rem = sProbe - branch.totalLength;
      absK = Math.abs(sampleTrackAtS(track, branch.endU * track.totalLength + rem).curvature);
    }
    if (absK < 0.0045) continue;
    const vCorner = Math.min(maxStraight, Math.max(21, Math.sqrt(cornerGripK / absK) * 5.45));
    const effectiveDist = Math.max(0, dist - 2.5);
    const vBraking = Math.sqrt(vCorner * vCorner + 2 * brakeDecel * effectiveDist);
    if (vBraking < allowedSpeed) allowedSpeed = vBraking;
  }
  return allowedSpeed;
}

export function computeAIControls(car, track, allCars, dt, options) {
  const { totalLaps, pitStopsEnabled, difficulty, raceTime = 99 } = options;
  const diff = DIFFICULTY_PRESETS[difficulty] || DIFFICULTY_PRESETS.auto;
  const profile = car.driver.ai || {
    pace: 0.95,
    cornerSkill: 0.94,
    aggro: 0.65,
    mistakeRate: 0.025,
    pitStintBias: 0
  };

  if (car.finished) {
    return followTarget(car, track, 0, 24, false, false);
  }

  // Adaptive "Auto" Difficulty Mode:
  // Smoothly adapts AI pace & cornering precision to the player so ONE mistake never ends your race,
  // while keeping wheel-to-wheel battles exciting & authentic!
  let adaptPace = 1.0;
  let adaptCorner = 1.0;
  let playerCar = null;
  for (let i = 0; i < allCars.length; i++) {
    if (allCars[i].isPlayer) {
      playerCar = allCars[i];
      break;
    }
  }
  if (diff.adaptive && playerCar && !playerCar.finished && raceTime > 3.2) {
    // Freeze adaptation during pit stops / tow so pit strategy stays 100% fair and rewarded!
    const playerInPit = playerCar.pitState !== 'none' || (playerCar.towState && playerCar.towState !== 'none');
    let targetPaceAdapt = car.aiAdaptPace ?? 1.0;
    let targetCornerAdapt = car.aiAdaptCorner ?? 1.0;

    if (!playerInPit && car.pitState === 'none') {
      // Mildly respect player's Garage upgrades so upgrades still feel meaningfully faster!
      const upg = options.upgrades ? getPlayerUpgradeStats(options.upgrades, options.setup) : null;
      const upgBase = upg ? 1 + (upg.topSpeedMul - 1) * 0.42 : 1.0;

      const gap = car.totalProgress - playerCar.totalProgress; // + = AI ahead of player (~45u ≈ 1 sec)
      if (gap > 18) {
        // AI pulled ahead (e.g. player made a corner mistake): smoothly ease pace up to -19% so you can fight back!
        const aheadNorm = Math.min(1, (gap - 18) / 240);
        targetPaceAdapt = upgBase * (1.0 - aheadNorm * 0.19);
        targetCornerAdapt = 1.0 - aheadNorm * 0.16;
      } else if (gap < -42) {
        // Player pulled well ahead: gently push up to +6.5% so leads stay tense without unfair rocket cheats!
        const behindNorm = Math.min(1, (-gap - 42) / 200);
        targetPaceAdapt = upgBase * (1.0 + behindNorm * 0.065);
        targetCornerAdapt = 1.0 + behindNorm * 0.055;
      } else {
        // Wheel-to-wheel battle zone (-42u .. +18u): balanced, exciting racing!
        targetPaceAdapt = upgBase * 0.99;
        targetCornerAdapt = 0.98;
      }
    }

    const smooth = 1 - Math.exp(-1.15 * dt);
    car.aiAdaptPace = (car.aiAdaptPace ?? 1.0) + (targetPaceAdapt - (car.aiAdaptPace ?? 1.0)) * smooth;
    car.aiAdaptCorner = (car.aiAdaptCorner ?? 1.0) + (targetCornerAdapt - (car.aiAdaptCorner ?? 1.0)) * smooth;
    adaptPace = Math.max(0.78, Math.min(1.10, car.aiAdaptPace));
    adaptCorner = Math.max(0.80, Math.min(1.08, car.aiAdaptCorner));
  } else {
    car.aiAdaptPace = 1.0;
    car.aiAdaptCorner = 1.0;
  }

  // Natural F1 launch reaction (0.04s..0.22s) so grid launches cleanly without clumping
  if (raceTime < (car.aiLaunchDelay || 0)) {
    return { throttle: 0.25, brake: 0, steer: 0, drift: false, wantPit: false };
  }

  // Stuck / obstacle recovery guard (clean reverse & rejoin toward track centerline)
  if (Math.abs(car.speed) < 2.2 && car.pitState === 'none') {
    car.aiStuckTimer = (car.aiStuckTimer || 0) + dt;
    if (car.aiStuckTimer > 0.45) {
      const q = queryTrackSurface(track, car.x, car.z, car.trackIndex);
      const steerToCenter = q.lateral > 0 ? -1 : 1;
      if (car.aiStuckTimer < 1.05) {
        return { throttle: 0, brake: 0.9, steer: -steerToCenter, drift: false, wantPit: false };
      }
      if (car.aiStuckTimer < 1.55) {
        return { throttle: 0.85, brake: 0, steer: steerToCenter, drift: false, wantPit: false };
      }
      car.aiStuckTimer = 0;
    }
  } else {
    car.aiStuckTimer = 0;
  }

  // Smart multi-stop pit strategy + dynamic weather tire-compound reaction!
  const weather = options.weather || { wetness: 0, state: 'dry' };
  const wetness = Math.max(0, Math.min(1, weather.wetness || 0));
  const rainIncomingOrActive = weather.state === 'rain' || (weather.state === 'warning' && wetness > 0.08);
  const isDryNow = weather.state === 'dry' && wetness < 0.15;

  if (pitStopsEnabled && !car.hasPittedThisLap) {
    const lapsLeft = totalLaps - car.lap;
    const estFuelPerLap = 30;
    const fuelNeededToFinish = (lapsLeft + 0.40) * estFuelPerLap;
    const needWetSwitch = rainIncomingOrActive && car.tireCompound !== 'wet' && lapsLeft >= 1;
    const needDrySwitch = isDryNow && car.tireCompound === 'wet' && lapsLeft >= 2;
    const needDamageRepair = (car.damage || 0) > 0.55 && lapsLeft >= 2;
    const canNurseToFinish = !needWetSwitch && lapsLeft <= 1 && car.fuel > fuelNeededToFinish * 0.85 && car.tireHealth > 16;

    if (needWetSwitch || needDrySwitch || needDamageRepair) {
      car.aiWantsPit = true;
      car.nextPitCompound = rainIncomingOrActive ? 'wet' : (lapsLeft >= 4 ? 'hard' : 'soft');
    } else if (!canNurseToFinish) {
      const fuelThresh = 36 + profile.pitStintBias * 14;
      const tireThresh = 30 + profile.pitStintBias * 12;
      const undercutReady = car.aiStuckBehind && car.fuel < 50 && lapsLeft >= 2;
      if ((lapsLeft >= 1 && (car.fuel < fuelThresh || car.tireHealth < tireThresh || undercutReady)) || (lapsLeft === 0 && car.fuel < 18)) {
        car.aiWantsPit = true;
        car.nextPitCompound = rainIncomingOrActive ? 'wet' : (lapsLeft >= 4 ? 'hard' : 'soft');
      }
    } else {
      car.aiWantsPit = false;
    }
  } else {
    car.aiWantsPit = false;
  }

  // Base optimal racing line offset at current track position
  const lookAheadForLine = Math.max(12, Math.min(24, 10 + car.speed * 0.24));
  const idealLine = getRacingLineOffset(track, car.trackS + lookAheadForLine);
  const isStreet = track.theme === 'harbor' || track.theme === 'night' || track.theme === 'garage';
  const maxLane = track.halfWidth * (isStreet ? 0.64 : 0.76);

  // Live spatial awareness: cars ahead, alongside, and right behind!
  const fwdX = Math.sin(car.heading);
  const fwdZ = Math.cos(car.heading);
  const rightX = -Math.cos(car.heading);
  const rightZ = Math.sin(car.heading);

  let carAhead = null;
  let carAheadDist = 30;
  let carAheadSide = 0;
  let leftBlocked = false;
  let rightBlocked = false;
  let closestLeftSide = -99;
  let closestRightSide = 99;
  let attackerBehind = false;

  for (let i = 0; i < allCars.length; i++) {
    const other = allCars[i];
    if (other === car || other.pitState !== 'none' || other.towState !== 'none') continue;
    const dx = other.x - car.x;
    const dz = other.z - car.z;
    const ahead = dx * fwdX + dz * fwdZ;
    const side = dx * rightX + dz * rightZ;

    // Strict wheel-to-wheel awareness (6.2u longitudinal bubble, 4.6u lateral bubble!)
    if (ahead > -6.2 && ahead < 6.4 && Math.abs(side) < 4.6) {
      if (side < 0) {
        leftBlocked = true;
        if (side > closestLeftSide) closestLeftSide = side;
      } else {
        rightBlocked = true;
        if (side < closestRightSide) closestRightSide = side;
      }
    }

    // Closest car directly ahead within slipstream / overtaking range
    if (ahead > 2.2 && ahead < carAheadDist && Math.abs(side) < 4.4) {
      carAheadDist = ahead;
      carAhead = other;
      carAheadSide = side;
    }

    // Check if rival is attacking right behind us
    if (ahead < -2.5 && ahead > -14 && Math.abs(side) < 3.6 && other.speed > car.speed - 2) {
      attackerBehind = true;
    }
  }

  // Track current lateral position for intelligent lane decisions
  const curQ = queryTrackSurface(track, car.x, car.z, car.trackIndex);
  const curLat = curQ.lateral;

  // Countdown pass-commitment timer (prevents twitchy left-right zig-zagging!)
  car.aiPassCommitTimer = Math.max(0, (car.aiPassCommitTimer || 0) - dt);
  if (car.aiPassCommitTimer <= 0) car.aiPassSide = 0;

  // CLEAN STARTING-GRID LAUNCH DISCIPLINE (first 2.45s of the race):
  // Hold your own starting lane cleanly off the line instead of all 7 bots swerving into each other!
  const inStartLaunch = raceTime < 2.45;

  // Immediate emergency avoidance if a stalled/slower car is right in front of us!
  if (carAhead && carAheadDist < 14 && Math.abs(carAheadSide) < 3.2 && car.speed > carAhead.speed + 2.0) {
    if (!car.aiPassSide) {
      let side = curLat >= 0 ? -1 : 1;
      if ((side < 0 && leftBlocked) || (side > 0 && rightBlocked)) side = -side;
      car.aiPassSide = side;
      car.aiPassCommitTimer = 1.4;
    }
    const avoidLane = Math.max(-maxLane, Math.min(maxLane, curLat + car.aiPassSide * 4.2));
    car.aiTargetLane = avoidLane;
    if (inStartLaunch) car.aiGridLane = avoidLane; // Stay in your new clean passing lane off the line!
  }

  // Periodic tactical racecraft + realistic human-like corner imperfections (NO robotic perfection!)
  car.aiDecisionTimer -= dt;
  if (car.aiDecisionTimer <= 0) {
    car.aiDecisionTimer = 0.24 + Math.random() * 0.14;

    const upcomingPt = sampleTrackAtS(track, car.trackS + 32);
    const upcomingTight = Math.abs(upcomingPt.curvature) > 0.015;
    const isStraight = Math.abs(upcomingPt.curvature) < 0.0065;

    // Subtle per-corner human pace & line variation (prevents AI driving every single bend like a laser!)
    if (diff.mistakeMul >= 0.5) {
      const jitterSpan = diff.adaptive ? 0.095 : 0.065 * diff.mistakeMul;
      car.aiCornerPaceMul = 1.0 - Math.random() * jitterSpan;
      car.aiCornerLineErr = upcomingTight ? (Math.random() - 0.5) * (diff.adaptive ? 2.4 : 1.5) : 0;
    } else {
      car.aiCornerPaceMul = 1.0;
      car.aiCornerLineErr = 0;
    }

    // Authentic corner mistakes (small lock-up / running wide at apex — even more likely when YOU pressure them into a bend!)
    const pressureBoost = attackerBehind && upcomingTight ? 2.6 : upcomingTight ? 1.7 : 0.75;
    const baseMistakeProb = Math.max(0.014, profile.mistakeRate) * diff.mistakeMul * pressureBoost * 0.85;
    if (!inStartLaunch && car.aiMistakeTimer <= 0 && Math.random() < baseMistakeProb) {
      car.aiMistakeTimer = (diff.adaptive ? 0.95 : 0.65) + Math.random() * 0.75;
      car.aiMistakeFactor = (diff.adaptive ? 0.84 : 0.89) + Math.random() * 0.06;
      // Push slightly wide toward the OUTSIDE of the upcoming corner (creates real overtaking gaps!)
      const outSign = upcomingPt.curvature > 0 ? -1 : upcomingPt.curvature < 0 ? 1 : (Math.random() < 0.5 ? -1 : 1);
      car.aiWideErr = outSign * (1.8 + Math.random() * 1.9);
    }

    let desiredLane = inStartLaunch ? car.aiGridLane : (idealLine + (car.aiCornerLineErr || 0) + (car.aiWideErr || 0));
    car.aiStuckBehind = false;

    if (carAhead) {
      const fasterThanAhead = car.speed >= carAhead.speed + 2.5 || (carAheadDist < 11 && car.speed >= carAhead.speed - 0.5);
      if (inStartLaunch) {
        if (carAheadDist < 14 && Math.abs(carAheadSide) < 3.0 && car.speed > carAhead.speed + 2.0) {
          let passSide = car.aiPassSide || (curLat >= 0 ? -1 : 1);
          if ((passSide < 0 && leftBlocked) || (passSide > 0 && rightBlocked)) passSide = -passSide;
          car.aiPassSide = passSide;
          car.aiPassCommitTimer = 1.4;
          desiredLane = curLat + passSide * 4.2;
          car.aiGridLane = Math.max(-maxLane, Math.min(maxLane, desiredLane));
        }
      } else if (carAheadDist > 12 && isStraight && !car.inLimpMode && car.aiPassCommitTimer <= 0) {
        const aheadQ = queryTrackSurface(track, carAhead.x, carAhead.z, carAhead.trackIndex);
        desiredLane = aheadQ.lateral;
      } else if (fasterThanAhead) {
        let passSide = car.aiPassSide;
        if (!passSide) {
          const nextInsideSign = upcomingPt.curvature > 0 ? 1 : upcomingPt.curvature < 0 ? -1 : 0;
          passSide = carAheadSide >= 0 ? -1 : 1;
          if (nextInsideSign !== 0 && Math.abs(carAheadSide) < 1.2) {
            passSide = nextInsideSign;
          }
          const candidateLat = curLat + passSide * 4.2;
          if (Math.abs(candidateLat) > maxLane) passSide = -passSide;
          if ((passSide < 0 && leftBlocked) || (passSide > 0 && rightBlocked)) passSide = -passSide;
          car.aiPassSide = passSide;
          car.aiPassCommitTimer = 1.25;
        }
        desiredLane = curLat + passSide * 4.2;
        if (carAheadDist < 10) car.aiStuckBehind = true;
      }
    } else if (!inStartLaunch && attackerBehind && profile.aggro > 0.72 && Math.abs(upcomingPt.curvature) > 0.008) {
      const insideSign = upcomingPt.curvature > 0 ? 1 : -1;
      desiredLane = insideSign * maxLane * 0.50;
    }

    car.aiTargetLane = Math.max(-maxLane, Math.min(maxLane, desiredLane));
  }

  // EVERY-FRAME side-by-side anti-squeeze guard: NEVER steer into a car alongside us!
  if (leftBlocked) {
    const pushAway = Math.max(0.8, 3.8 + closestLeftSide); // Stronger push if <3.8u gap!
    if (car.aiTargetLane < curLat + pushAway * 0.5) {
      car.aiTargetLane = Math.min(maxLane, curLat + pushAway);
    }
  }
  if (rightBlocked) {
    const pushAway = Math.max(0.8, 3.8 - closestRightSide);
    if (car.aiTargetLane > curLat - pushAway * 0.5) {
      car.aiTargetLane = Math.max(-maxLane, curLat - pushAway);
    }
  }

  if (car.aiMistakeTimer > 0) {
    car.aiMistakeTimer -= dt;
    if (car.aiMistakeTimer <= 0) {
      car.aiMistakeFactor = 1.0;
      car.aiWideErr = 0;
    }
  }

  // Pit entry override ONLY once cleanly onto the straight approaching pit mouth
  const u = car.trackS / track.totalLength;
  const distToPitEntry = ((track.pitEntryU - u) + 1) % 1;
  const approachingPit = car.aiWantsPit && (distToPitEntry < 0.08 || distToPitEntry > 0.98);
  const steeringIntoPit = car.aiWantsPit && (distToPitEntry < 0.042 || distToPitEntry > 0.985);

  // Dynamic Multi-Route ("Abzweigungen") AI Decision & Navigation!
  // On each lap, bots split naturally between Main Route and Alternate Branches (or dive into a branch to undercut traffic!)
  if (track.branches && track.branches.length > 0 && !steeringIntoPit) {
    if (car.aiBranchPlanLap !== car.lap || !car.aiBranchPlan) {
      car.aiBranchPlanLap = car.lap;
      car.aiBranchPlan = {};
      for (const br of track.branches) {
        const branchProb = 0.36 + (profile.aggro - 0.6) * 0.55;
        car.aiBranchPlan[br.id] = Math.random() < Math.max(0.25, Math.min(0.75, branchProb));
      }
    }

    let chosenBranch = null;
    let branchS = 0;

    if (curQ.onBranch && curQ.branch && curQ.branchQuery) {
      // Already committed inside a branch -> stay smoothly on it until clean merge!
      if (curQ.branchQuery.sample.s < curQ.branch.totalLength - 10) {
        chosenBranch = curQ.branch;
        branchS = curQ.branchQuery.sample.s;
      }
    } else {
      // Check if approaching a fork mouth we want to take (or spontaneous traffic undercut!)
      for (const br of track.branches) {
        const distToFork = ((br.startU - u) + 1) % 1;
        if (distToFork < 0.048) {
          if (!car.aiBranchPlan[br.id] && carAhead && carAheadDist < 13 && profile.aggro > 0.72) {
            car.aiBranchPlan[br.id] = true;
          }
          if (car.aiBranchPlan[br.id]) {
            chosenBranch = br;
            branchS = 0;
            break;
          }
        }
      }
    }

    if (chosenBranch) {
      const brTargetSpeed = computeBranchTargetSpeed(car, track, chosenBranch, branchS, profile, diff, pitStopsEnabled, wetness, adaptPace, adaptCorner);
      let finalSpeed = brTargetSpeed;
      if (carAhead && carAheadDist < 9.0 && Math.abs(carAheadSide) < 2.5 && car.speed > carAhead.speed + 2.5) {
        finalSpeed = Math.min(finalSpeed, Math.max(6, carAhead.speed + 1.2));
      }
      const brLook = Math.max(10, Math.min(22, 8.5 + car.speed * 0.24));
      const nextS = branchS + brLook;
      const goalPt =
        nextS <= chosenBranch.totalLength
          ? sampleBranchAtS(chosenBranch, nextS)
          : sampleTrackAtS(track, chosenBranch.endU * track.totalLength + (nextS - chosenBranch.totalLength));
      // Keep clean safe lane inside the narrower branch shortcut!
      const brLane = Math.max(-chosenBranch.halfWidth * 0.42, Math.min(chosenBranch.halfWidth * 0.42, car.aiLaneOffset * 0.45));
      return steerTowardPoint(car, goalPt.x + goalPt.nx * brLane, goalPt.z + goalPt.nz * brLane, finalSpeed, false, false);
    }
  }

  if (approachingPit && !steeringIntoPit) {
    car.aiTargetLane = -(track.halfWidth * 0.72);
  } else if (steeringIntoPit) {
    car.aiTargetLane = -(track.halfWidth + 2.4);
  }

  // Smooth, realistic lateral lane changes (no jerky snake-swerving!)
  const laneBlendSpeed = inStartLaunch ? 2.4 : (leftBlocked || rightBlocked ? 3.8 : 2.8);
  car.aiLaneOffset += (car.aiTargetLane - car.aiLaneOffset) * Math.min(1, dt * laneBlendSpeed);

  // Compute true physics-based optimal speed (flat out on straights, late braking into corners, adaptive & rain-aware!)
  let targetSpeed = computeOptimalTargetSpeed(car, track, profile, diff, pitStopsEnabled, wetness, adaptPace, adaptCorner);

  // Prevent rear-ending a slower or slow-launching car directly in front!
  if (carAhead && carAheadDist < 9.2 && Math.abs(carAheadSide) < 2.5 && car.speed > carAhead.speed + 2.5) {
    targetSpeed = Math.min(targetSpeed, Math.max(6, carAhead.speed + 1.2));
  }

  if (steeringIntoPit) {
    targetSpeed = Math.min(targetSpeed, PHYSICS.pitSpeedLimit + 5);
  }

  // Skilled bots (Mittel / Profi) execute ONE clean apex drift per tight corner to fire a real Drift Exit Boost!
  car.aiDriftCooldown = Math.max(0, (car.aiDriftCooldown || 0) - dt);
  if (car.driftBoostTimer > 0.1) {
    car.aiDriftCooldown = 2.0;
  }
  const curCurve = Math.abs(curQ.sample.curvature || 0);
  const aheadCurve = Math.abs(sampleTrackAtS(track, car.trackS + 14).curvature || 0);
  const targetCharge = diff.driftSkill > 0.85 ? 0.70 : 0.34;
  const wantCornerDrift =
    !steeringIntoPit &&
    car.aiDriftCooldown <= 0 &&
    (diff.driftSkill || 0) > 0.2 &&
    track.theme !== 'harbor' &&
    track.theme !== 'night' &&
    track.theme !== 'garage' &&
    car.tireHealth > 36 &&
    car.speed > 26 &&
    curCurve > 0.015 &&
    aheadCurve > 0.011 &&
    car.driftCharge < targetCharge;

  const wantDrsBoost =
    !steeringIntoPit &&
    (car.drsCharge || 0) >= 0.72 &&
    curCurve < 0.006 &&
    aheadCurve < 0.006 &&
    car.speed > 28 &&
    diff.paceMul >= 1.0;

  return followTarget(car, track, car.aiLaneOffset, targetSpeed, steeringIntoPit, wantCornerDrift, wantDrsBoost);
}

function followTarget(car, track, laneOffset, targetSpeed, wantPit, allowDrift, wantBoost = false) {
  // Crisp speed-adaptive look-ahead for razor-sharp apex clipping
  const lookAhead = Math.max(10, Math.min(24, 9.0 + car.speed * 0.25));
  let targetX, targetZ;

  if (wantPit) {
    const p0 = track.pitSamples[4];
    const p1 = track.pitSamples[12];
    const d0 = Math.hypot(p0.x - car.x, p0.z - car.z);
    const goal = d0 > 14 ? p0 : p1;
    targetX = goal.x;
    targetZ = goal.z;
  } else {
    const pt = sampleTrackAtS(track, car.trackS + lookAhead);
    targetX = pt.x + pt.nx * laneOffset;
    targetZ = pt.z + pt.nz * laneOffset;
  }

  return steerTowardPoint(car, targetX, targetZ, targetSpeed, wantPit, allowDrift, wantBoost);
}

function steerTowardPoint(car, targetX, targetZ, targetSpeed, wantPit, allowDrift, wantBoost = false) {
  const desiredHeading = Math.atan2(targetX - car.x, targetZ - car.z);
  const angleErr = wrapAngle(desiredHeading - car.heading);

  const steer = Math.max(-1, Math.min(1, -angleErr * 2.85));

  let throttle = 1;
  let brake = 0;

  const overSpeed = car.speed - targetSpeed;
  if (overSpeed > 1.4) {
    throttle = 0;
    brake = Math.min(1, overSpeed / 8.5);
  } else if (overSpeed > 0.1) {
    throttle = Math.max(0.20, 1 - overSpeed / 1.8);
  }

  if (Math.abs(angleErr) > 0.92 && car.speed > 28) {
    throttle *= 0.45;
    brake = Math.max(brake, 0.35);
  }

  return { throttle, brake, steer, drift: allowDrift && Math.abs(steer) > 0.35, boost: wantBoost, wantPit };
}
