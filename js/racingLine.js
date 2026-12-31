// Shared Ideal Racing Line, Kinematic Braking Curve & Corner Apex Analysis Engine
// Used by:
// - renderer.js (Dynamic Green/Yellow/Red Racing Line on 3D track surface, 1 draw call)
// - physics.js  (Apex-Hit Exit Boost reward & Late-Braking Understeer detection)
// - ai.js       (Outside-Apex-Outside racing line pathing)

import { PHYSICS } from './config.js';

const racingLineCache = new Map();

/**
 * Compute & cache the smoothed outside-apex-outside racing line, kinematic braking speed profile,
 * and corner apex markers for a given built track. Runs once per track load; O(1) at 60 FPS.
 */
export function getTrackRacingLine(track) {
  if (!track) return null;
  let data = racingLineCache.get(track.id);
  if (data) return data;

  const n = track.sampleCount;
  const ds = track.totalLength / n;
  const isStreet = track.theme === 'harbor' || track.theme === 'night' || track.theme === 'garage';
  const maxLat = track.halfWidth * (isStreet ? 0.56 : 0.68);

  // 1) Smoothed Outside -> Inside Apex -> Outside lateral offsets
  const rawOff = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const curHere = track.samples[i].curvature;
    const curAhead = track.samples[(i + 14) % n].curvature;
    const curFar = track.samples[(i + 26) % n].curvature;
    const curBehind = track.samples[(i - 12 + n) % n].curvature;

    let target = 0;
    if (Math.abs(curHere) > 0.0055) {
      // Curvature > 0 turns right -> +n is inside; curvature < 0 turns left -> -n is inside
      const apexSign = curHere > 0 ? 1 : -1;
      const strength = Math.min(1, Math.abs(curHere) / 0.022);
      target = apexSign * maxLat * (0.55 + 0.45 * strength);
    } else if (Math.abs(curAhead) > 0.007) {
      const outSign = curAhead > 0 ? -1 : 1;
      target = outSign * maxLat * 0.62;
    } else if (Math.abs(curBehind) > 0.007) {
      const outSign = curBehind > 0 ? -1 : 1;
      target = outSign * maxLat * 0.52;
    } else if (Math.abs(curFar) > 0.009) {
      const outSign = curFar > 0 ? -1 : 1;
      target = outSign * maxLat * 0.35;
    }
    rawOff[i] = target;
  }

  // 4-pass circular smoothing for fluid, natural F1 racing geometry
  let bufA = rawOff;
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
  const offset = bufA;

  // 2) Smoothed local curvature magnitude & ideal cornering speed profile
  const absCurv = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const k0 = Math.abs(track.samples[(i - 2 + n) % n].curvature);
    const k1 = Math.abs(track.samples[(i - 1 + n) % n].curvature);
    const k2 = Math.abs(track.samples[i].curvature);
    const k3 = Math.abs(track.samples[(i + 1) % n].curvature);
    const k4 = Math.abs(track.samples[(i + 2) % n].curvature);
    absCurv[i] = k0 * 0.12 + k1 * 0.22 + k2 * 0.32 + k3 * 0.22 + k4 * 0.12;
  }

  const maxSpeed = PHYSICS.maxSpeed;
  const latBudget = isStreet ? 24.5 : 29.0;
  const idealSpeed = new Float32Array(n);
  const apexSeverity = new Float32Array(n);
  const apexSign = new Int8Array(n);

  for (let i = 0; i < n; i++) {
    const k = absCurv[i];
    const signedK = track.samples[i].curvature;
    apexSign[i] = Math.abs(signedK) > 0.006 ? (signedK > 0 ? 1 : -1) : 0;

    if (k < 0.0055) {
      idealSpeed[i] = maxSpeed * 1.12;
      apexSeverity[i] = 0;
    } else {
      // Account for downhill slopes demanding slightly lower cornering speed
      const slope = track.samples[i].slope || 0;
      const slopeMul = slope < -0.04 ? 1 - Math.min(0.16, Math.abs(slope) * 0.9) : 1.0;
      const vCorner = Math.sqrt((latBudget * slopeMul) / k);
      idealSpeed[i] = Math.max(17.0, Math.min(maxSpeed * 1.10, vCorner));
      apexSeverity[i] = Math.max(0, Math.min(1, (k - 0.0075) / 0.022));
    }
  }

  // 3) Backwards kinematic braking envelope over 2 closed-loop sweeps:
  //    v_brake[i] = min(idealSpeed[i], sqrt(v_brake[i+1]^2 + 2 * a_brake * ds))
  //    Produces realistic Green -> Yellow -> Red braking zones ahead of every corner!
  const brakingSpeed = new Float32Array(idealSpeed);
  const refBrakeDecel = 33.5; // Realistic comfortable player F1 braking curve
  for (let sweep = 0; sweep < 2; sweep++) {
    for (let step = n - 1; step >= 0; step--) {
      const nextIdx = (step + 1) % n;
      const vNext = brakingSpeed[nextIdx];
      const vAllowed = Math.sqrt(vNext * vNext + 2 * refBrakeDecel * ds);
      if (vAllowed < brakingSpeed[step]) {
        brakingSpeed[step] = vAllowed;
      }
    }
  }

  // 4) Detect true corner apex peaks (local curvature maxima > 0.011) & paint smooth apex proximity bell curves
  const apexProximity = new Float32Array(n);
  const peakWindow = Math.max(4, Math.round(14 / Math.max(0.5, ds)));
  const bellSpan = Math.max(5, Math.round(16 / Math.max(0.5, ds)));

  for (let i = 0; i < n; i++) {
    const k = absCurv[i];
    if (k < 0.0105) continue;
    let isPeak = true;
    for (let d = -peakWindow; d <= peakWindow; d++) {
      if (d === 0) continue;
      if (absCurv[(i + d + n) % n] > k) {
        isPeak = false;
        break;
      }
    }
    if (!isPeak) continue;

    // Smooth cosine bell centered at the geometric apex
    const strength = Math.min(1, (k - 0.009) / 0.016);
    for (let d = -bellSpan; d <= bellSpan; d++) {
      const idx = (i + d + n) % n;
      const t = Math.abs(d) / bellSpan;
      const val = (0.5 + 0.5 * Math.cos(t * Math.PI)) * strength;
      if (val > apexProximity[idx]) {
        apexProximity[idx] = val;
      }
    }
  }

  data = {
    trackId: track.id,
    sampleCount: n,
    ds,
    offset,
    idealSpeed,
    brakingSpeed,
    apexSeverity,
    apexProximity,
    apexSign
  };
  racingLineCache.set(track.id, data);
  return data;
}

/**
 * O(1) interpolated racing-line lateral offset at arc-length s (used by AI and renderer).
 */
export function getRacingLineOffset(track, s) {
  const data = getTrackRacingLine(track);
  if (!data) return 0;
  const len = track.totalLength;
  const wrapped = ((s % len) + len) % len;
  const f = (wrapped / len) * data.sampleCount;
  const i0 = Math.floor(f) % data.sampleCount;
  const i1 = (i0 + 1) % data.sampleCount;
  const frac = f - Math.floor(f);
  return data.offset[i0] + (data.offset[i1] - data.offset[i0]) * frac;
}

// Reusable scratch return object to guarantee zero GC allocations in 60 Hz physics loop
const _sampleScratch = {
  index: 0,
  offset: 0,
  idealSpeed: PHYSICS.maxSpeed,
  brakingSpeed: PHYSICS.maxSpeed,
  apexSeverity: 0,
  apexProximity: 0,
  apexSign: 0
};

/**
 * Zero-allocation O(1) lookup of racing-line target speed, apex proximity & lateral offset at s.
 */
export function sampleRacingLineAtS(track, s) {
  const data = getTrackRacingLine(track);
  if (!data) return _sampleScratch;
  const len = track.totalLength;
  const wrapped = ((s % len) + len) % len;
  const f = (wrapped / len) * data.sampleCount;
  const i0 = Math.floor(f) % data.sampleCount;
  const i1 = (i0 + 1) % data.sampleCount;
  const frac = f - Math.floor(f);

  _sampleScratch.index = i0;
  _sampleScratch.offset = data.offset[i0] + (data.offset[i1] - data.offset[i0]) * frac;
  _sampleScratch.idealSpeed = data.idealSpeed[i0] + (data.idealSpeed[i1] - data.idealSpeed[i0]) * frac;
  _sampleScratch.brakingSpeed = data.brakingSpeed[i0] + (data.brakingSpeed[i1] - data.brakingSpeed[i0]) * frac;
  _sampleScratch.apexSeverity = data.apexSeverity[i0] + (data.apexSeverity[i1] - data.apexSeverity[i0]) * frac;
  _sampleScratch.apexProximity = data.apexProximity[i0] + (data.apexProximity[i1] - data.apexProximity[i0]) * frac;
  _sampleScratch.apexSign = data.apexSign[i0];
  return _sampleScratch;
}
