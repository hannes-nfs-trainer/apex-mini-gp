// Modular 3D spline track engine + 10 World-Famous Circuits with real 8-bay F1 pit lanes & elevation

const SAMPLE_COUNT = 640;
const PIT_SAMPLE_COUNT = 128;
const BRANCH_SAMPLE_COUNT = 96;

function sampleClosedSpline(points, count, minTurnRadius = 15) {
  const n = points.length;
  const raw = [];
  const subPerSeg = 28;
  const totalRaw = n * subPerSeg;

  for (let i = 0; i < totalRaw; i++) {
    const f = (i / totalRaw) * n;
    const i1 = Math.floor(f) % n;
    const u = f - Math.floor(f);
    const p0 = points[(i1 - 1 + n) % n];
    const p1 = points[i1];
    const p2 = points[(i1 + 1) % n];
    const p3 = points[(i1 + 2) % n];

    const u2 = u * u;
    const u3 = u2 * u;

    const x =
      0.5 *
      (2 * p1[0] +
        (-p0[0] + p2[0]) * u +
        (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u2 +
        (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * u3);
    const z =
      0.5 *
      (2 * p1[1] +
        (-p0[1] + p2[1]) * u +
        (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 +
        (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3);
    const y0 = p0[2] || 0, y1 = p1[2] || 0, y2 = p2[2] || 0, y3 = p3[2] || 0;
    const y =
      0.5 *
      (2 * y1 +
        (-y0 + y2) * u +
        (2 * y0 - 5 * y1 + 4 * y2 - y3) * u2 +
        (-y0 + 3 * y1 - 3 * y2 + y3) * u3);
    raw.push({ x, y, z, s: 0 });
  }

  let totalLen = 0;
  for (let i = 1; i <= totalRaw; i++) {
    const a = raw[i - 1];
    const b = raw[i % totalRaw];
    totalLen += Math.hypot(b.x - a.x, b.z - a.z);
    if (i < totalRaw) b.s = totalLen;
  }

  const samples = [];
  let rIdx = 0;
  for (let i = 0; i < count; i++) {
    const targetS = (i / count) * totalLen;
    while (rIdx < totalRaw - 1 && raw[rIdx + 1].s < targetS) {
      rIdx++;
    }
    const a = raw[rIdx];
    const b = raw[(rIdx + 1) % totalRaw];
    const segLen = (rIdx + 1 < totalRaw ? b.s : totalLen) - a.s;
    const frac = segLen > 1e-6 ? (targetS - a.s) / segLen : 0;
    samples.push({
      x: a.x + (b.x - a.x) * frac,
      y: a.y + (b.y - a.y) * frac,
      z: a.z + (b.z - a.z) * frac,
      s: targetS,
      u: i / count,
      tx: 1,
      tz: 0,
      nx: 0,
      nz: 1,
      slope: 0,
      curvature: 0
    });
  }

  // Smooth elevation slightly (2 circular passes) for silky hill crest transitions
  for (let pass = 0; pass < 2; pass++) {
    const ys = samples.map((s) => s.y);
    for (let i = 0; i < count; i++) {
      samples[i].y =
        ys[(i - 2 + count) % count] * 0.15 +
        ys[(i - 1 + count) % count] * 0.22 +
        ys[i] * 0.26 +
        ys[(i + 1) % count] * 0.22 +
        ys[(i + 2) % count] * 0.15;
    }
  }

  // Enforce smooth minimum turn radius so tight hairpins NEVER pinch curbs or fold inner barriers!
  const maxAllowedK = 1 / Math.max(12, minTurnRadius);
  for (let pass = 0; pass < 95; pass++) {
    let anySharp = false;
    const nxArr = new Float64Array(count);
    const nzArr = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      nxArr[i] = samples[i].x;
      nzArr[i] = samples[i].z;
    }
    for (let i = 0; i < count; i++) {
      const prev = samples[(i - 2 + count) % count];
      const curr = samples[i];
      const next = samples[(i + 2) % count];
      const ax = curr.x - prev.x, az = curr.z - prev.z;
      const bx = next.x - curr.x, bz = next.z - curr.z;
      const la = Math.hypot(ax, az) || 1;
      const lb = Math.hypot(bx, bz) || 1;
      const cross = Math.abs(ax * bz - az * bx);
      const chord = Math.hypot(next.x - prev.x, next.z - prev.z) || 1;
      // Menger curvature of (prev, curr, next)
      const kEst = (2 * cross) / (la * lb * chord);
      if (kEst > maxAllowedK) {
        anySharp = true;
        const p1 = samples[(i - 1 + count) % count];
        const n1 = samples[(i + 1) % count];
        nxArr[i] = curr.x * 0.55 + (p1.x + n1.x) * 0.225;
        nzArr[i] = curr.z * 0.55 + (p1.z + n1.z) * 0.225;
      }
    }
    if (!anySharp) break;
    for (let i = 0; i < count; i++) {
      samples[i].x = nxArr[i];
      samples[i].z = nzArr[i];
    }
  }

  // Recompute arc-length s, unit tangents, normals, slopes & curvatures after fairing
  let newLen = 0;
  samples[0].s = 0;
  for (let i = 1; i < count; i++) {
    newLen += Math.hypot(samples[i].x - samples[i - 1].x, samples[i].z - samples[i - 1].z);
    samples[i].s = newLen;
  }
  totalLen = newLen + Math.hypot(samples[0].x - samples[count - 1].x, samples[0].z - samples[count - 1].z);
  for (let i = 0; i < count; i++) {
    samples[i].u = samples[i].s / totalLen;
  }

  for (let i = 0; i < count; i++) {
    const prev = samples[(i - 1 + count) % count];
    const next = samples[(i + 1) % count];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    samples[i].tx = dx / len;
    samples[i].tz = dz / len;
    samples[i].nx = -samples[i].tz;
    samples[i].nz = samples[i].tx;
    samples[i].slope = (next.y - prev.y) / len;
  }

  const ds = totalLen / count;
  for (let i = 0; i < count; i++) {
    const prev = samples[(i - 3 + count) % count];
    const next = samples[(i + 3) % count];
    const dtx = next.tx - prev.tx;
    const dtz = next.tz - prev.tz;
    samples[i].curvature = (dtx * samples[i].nx + dtz * samples[i].nz) / (6 * ds);
  }

  // Smooth curvature & compute folding-free curvature profile for clean ribbons/barriers
  smoothCurvatureArray(samples, true, 6);

  return { samples, totalLength: totalLen };
}

function smoothCurvatureArray(samples, closed, passes = 6) {
  const n = samples.length;
  let bufA = new Float64Array(n);
  let bufB = new Float64Array(n);
  for (let i = 0; i < n; i++) bufA[i] = samples[i].curvature || 0;
  for (let p = 0; p < passes; p++) {
    for (let i = 0; i < n; i++) {
      const iM1 = closed ? (i - 1 + n) % n : Math.max(0, i - 1);
      const iP1 = closed ? (i + 1) % n : Math.min(n - 1, i + 1);
      bufB[i] = bufA[iM1] * 0.25 + bufA[i] * 0.5 + bufA[iP1] * 0.25;
    }
    const tmp = bufA; bufA = bufB; bufB = tmp;
  }
  for (let i = 0; i < n; i++) samples[i].smoothCurvature = bufA[i];
}

/**
 * Computes smooth, UNIFORM, self-intersection-free barrier offsets on both sides (+n and -n)
 * so EVERY corner (inside & outside) keeps the same consistent distance from the road edge!
 * Used identically by both physics (queryTrackSurface) and 3D barrier renderer (1:1 alignment).
 */
function attachBarrierOffsets(
  samples,
  closed,
  baseHalfWidth,
  curbWidth,
  baseCornerGap,
  minCornerGap = 1.8,
  pitGuard = null,
  enableCornerFlare = true
) {
  const n = samples.length;
  for (const side of [-1, 1]) {
    let halfRaw = new Float64Array(n);
    let halfTmp = new Float64Array(n);
    let raw = new Float64Array(n);
    let tmp = new Float64Array(n);

    // 1) Smooth Outer-Corner Asphalt Widening (+up to 2.6m extra asphalt on corner outsides for clean drifting!)
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const k = s.smoothCurvature ?? s.curvature ?? 0;
      let flare = 0;
      if (enableCornerFlare && side * k < -0.006) {
        // Outside of curve -> smoothly widen asphalt + drift space!
        flare = Math.min(2.6, (Math.abs(k) - 0.006) * 76);
      }
      // Never flare north side across the Pit Lane straight!
      if (pitGuard && side === -1 && Math.abs(s.z - pitGuard.z) < 30 && s.x > pitGuard.minX - 20 && s.x < pitGuard.maxX + 20) {
        flare = 0;
      }
      halfRaw[i] = baseHalfWidth + flare;
    }

    // Clamp outer-corner asphalt flare against non-adjacent parallel track legs so widened corners NEVER overlap!
    if (closed && enableCornerFlare) {
      for (let i = 0; i < n; i++) {
        const s = samples[i];
        if (halfRaw[i] <= baseHalfWidth + 0.01) continue;
        const maxProbe = halfRaw[i] + baseHalfWidth + curbWidth * 2 + baseCornerGap * 2 + 4.0;
        const maxProbe2 = maxProbe * maxProbe;
        for (let j = 0; j < n; j += 2) {
          const dj = Math.min(Math.abs(j - i), n - Math.abs(j - i));
          if (dj < 22) continue;
          const dx = samples[j].x - s.x;
          const dz = samples[j].z - s.z;
          const d2 = dx * dx + dz * dz;
          if (d2 >= maxProbe2) continue;
          const latToJ = (dx * s.nx + dz * s.nz) * side;
          if (latToJ > 0) {
            const safeHalf = Math.sqrt(d2) * 0.5 - curbWidth - minCornerGap - 1.6;
            if (safeHalf < halfRaw[i]) halfRaw[i] = Math.max(baseHalfWidth, safeHalf);
          }
        }
      }
      for (let p = 0; p < 8; p++) {
        for (let i = 0; i < n; i++) {
          const iM1 = (i - 1 + n) % n;
          const iP1 = (i + 1) % n;
          halfTmp[i] = halfRaw[iM1] * 0.25 + halfRaw[i] * 0.5 + halfRaw[iP1] * 0.25;
        }
        const swap = halfRaw; halfRaw = halfTmp; halfTmp = swap;
      }
    }

    // 2) 1:1 Physics-Synced, Zero-Fold Barrier Offsets outside the widened asphalt & curbs!
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const localHalf = halfRaw[i];
      const kRaw = s.curvature || 0;
      const kSm = s.smoothCurvature || 0;
      // Take the tighter of raw & smoothed curvature on the INSIDE of corners
      const kEff = side * kRaw > side * kSm ? kRaw : kSm;
      const outerDriftExtra = enableCornerFlare && side * kSm < -0.008 ? Math.min(1.1, (Math.abs(kSm) - 0.008) * 34) : 0;
      let off = localHalf + curbWidth + baseCornerGap + outerDriftExtra;
      const minWallOff = localHalf + curbWidth + minCornerGap;

      if (kEff * side > 0.002) {
        // 0.70 / |k| strictly prevents any 3D barrier fold -> 100% 1:1 match between visual wall & physics wall!
        const safeInner = 0.70 / Math.abs(kEff);
        off = Math.min(off, safeInner);
      }
      // Prevent barrier from ever crossing a non-adjacent parallel leg of a tight hairpin!
      if (closed && off > minWallOff) {
        const maxProbe = off + minWallOff + 2.0;
        const maxProbe2 = maxProbe * maxProbe;
        for (let j = 0; j < n; j += 2) {
          const dj = Math.min(Math.abs(j - i), n - Math.abs(j - i));
          if (dj < 22) continue;
          const dx = samples[j].x - s.x;
          const dz = samples[j].z - s.z;
          const d2 = dx * dx + dz * dz;
          if (d2 >= maxProbe2) continue;
          const latToJ = (dx * s.nx + dz * s.nz) * side;
          if (latToJ > 0) {
            const safeMid = Math.sqrt(d2) * 0.5 - 1.3;
            if (safeMid < off) off = safeMid;
          }
        }
      }
      raw[i] = Math.max(minWallOff, off);
    }

    // Gentle smoothing passes ensure silky transitions without pulling uniform corners inward
    for (let p = 0; p < 6; p++) {
      for (let i = 0; i < n; i++) {
        const iM1 = closed ? (i - 1 + n) % n : Math.max(0, i - 1);
        const iP1 = closed ? (i + 1) % n : Math.min(n - 1, i + 1);
        tmp[i] = raw[iM1] * 0.25 + raw[i] * 0.5 + raw[iP1] * 0.25;
      }
      const swap = raw; raw = tmp; tmp = swap;
    }

    for (let i = 0; i < n; i++) {
      if (side > 0) {
        samples[i].halfPos = halfRaw[i];
        samples[i].wallOffPos = raw[i];
      } else {
        samples[i].halfNeg = halfRaw[i];
        samples[i].wallOffNeg = raw[i];
      }
    }
  }
}

function sampleOpenSpline(points, count) {
  const n = points.length;
  const raw = [];
  const sub = 20;
  for (let seg = 0; seg < n - 1; seg++) {
    const p0 = points[Math.max(0, seg - 1)];
    const p1 = points[seg];
    const p2 = points[seg + 1];
    const p3 = points[Math.min(n - 1, seg + 2)];
    for (let j = 0; j < sub; j++) {
      const u = j / sub;
      const u2 = u * u;
      const u3 = u2 * u;
      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * u +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * u3);
      const z =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * u +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3);
      raw.push({ x, z, s: 0 });
    }
  }
  raw.push({ x: points[n - 1][0], z: points[n - 1][1], s: 0 });

  let totalLen = 0;
  for (let i = 1; i < raw.length; i++) {
    totalLen += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z);
    raw[i].s = totalLen;
  }

  const samples = [];
  let rIdx = 0;
  for (let i = 0; i < count; i++) {
    const targetS = (i / (count - 1)) * totalLen;
    while (rIdx < raw.length - 2 && raw[rIdx + 1].s < targetS) {
      rIdx++;
    }
    const a = raw[rIdx];
    const b = raw[rIdx + 1];
    const segLen = b.s - a.s;
    const frac = segLen > 1e-6 ? (targetS - a.s) / segLen : 0;
    samples.push({
      x: a.x + (b.x - a.x) * frac,
      y: 0,
      z: a.z + (b.z - a.z) * frac,
      s: targetS,
      u: i / (count - 1),
      tx: 1,
      tz: 0,
      nx: 0,
      nz: 1
    });
  }

  for (let i = 0; i < count; i++) {
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(count - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    samples[i].tx = dx / len;
    samples[i].tz = dz / len;
    samples[i].nx = -samples[i].tz;
    samples[i].nz = samples[i].tx;
  }

  return { samples, totalLength: totalLen };
}

function sampleOpenSpline3D(points, count) {
  const n = points.length;
  const raw = [];
  const sub = 22;
  for (let seg = 0; seg < n - 1; seg++) {
    const p0 = points[Math.max(0, seg - 1)];
    const p1 = points[seg];
    const p2 = points[seg + 1];
    const p3 = points[Math.min(n - 1, seg + 2)];
    for (let j = 0; j < sub; j++) {
      const u = j / sub;
      const u2 = u * u;
      const u3 = u2 * u;
      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * u +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * u3);
      const z =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * u +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3);
      const y0 = p0[2] || 0, y1 = p1[2] || 0, y2 = p2[2] || 0, y3 = p3[2] || 0;
      const y =
        0.5 *
        (2 * y1 +
          (-y0 + y2) * u +
          (2 * y0 - 5 * y1 + 4 * y2 - y3) * u2 +
          (-y0 + 3 * y1 - 3 * y2 + y3) * u3);
      raw.push({ x, y, z, s: 0 });
    }
  }
  const last = points[n - 1];
  raw.push({ x: last[0], y: last[2] || 0, z: last[1], s: 0 });

  let totalLen = 0;
  for (let i = 1; i < raw.length; i++) {
    totalLen += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z);
    raw[i].s = totalLen;
  }

  const samples = [];
  let rIdx = 0;
  for (let i = 0; i < count; i++) {
    const targetS = (i / (count - 1)) * totalLen;
    while (rIdx < raw.length - 2 && raw[rIdx + 1].s < targetS) {
      rIdx++;
    }
    const a = raw[rIdx];
    const b = raw[rIdx + 1];
    const segLen = b.s - a.s;
    const frac = segLen > 1e-6 ? (targetS - a.s) / segLen : 0;
    samples.push({
      x: a.x + (b.x - a.x) * frac,
      y: a.y + (b.y - a.y) * frac,
      z: a.z + (b.z - a.z) * frac,
      s: targetS,
      u: i / (count - 1),
      tx: 1,
      tz: 0,
      nx: 0,
      nz: 1,
      slope: 0,
      curvature: 0,
      mainU: 0,
      distToMain: 0
    });
  }

  // Smooth elevation interior slightly while locking exact endpoints to main track!
  for (let pass = 0; pass < 2; pass++) {
    const ys = samples.map((s) => s.y);
    for (let i = 2; i < count - 2; i++) {
      samples[i].y = ys[i - 2] * 0.14 + ys[i - 1] * 0.22 + ys[i] * 0.28 + ys[i + 1] * 0.22 + ys[i + 2] * 0.14;
    }
  }

  for (let i = 0; i < count; i++) {
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(count - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    samples[i].tx = dx / len;
    samples[i].tz = dz / len;
    samples[i].nx = -samples[i].tz;
    samples[i].nz = samples[i].tx;
    samples[i].slope = (next.y - prev.y) / len;
  }

  const ds = totalLen / Math.max(1, count - 1);
  for (let i = 0; i < count; i++) {
    const prev = samples[Math.max(0, i - 2)];
    const next = samples[Math.min(count - 1, i + 2)];
    const span = Math.max(1, Math.min(count - 1, i + 2) - Math.max(0, i - 2));
    const dtx = next.tx - prev.tx;
    const dtz = next.tz - prev.tz;
    samples[i].curvature = (dtx * samples[i].nx + dtz * samples[i].nz) / (span * ds);
  }

  smoothCurvatureArray(samples, false, 6);

  return { samples, totalLength: totalLen };
}

function alignStartIndex(samples, totalLength, startX, startZ) {
  let bestIdx = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const dx = samples[i].x - startX;
    const dz = samples[i].z - startZ;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestIdx = i;
    }
  }
  const rotated = [];
  const n = samples.length;
  for (let i = 0; i < n; i++) {
    const src = samples[(bestIdx + i) % n];
    rotated.push({
      ...src,
      s: (i / n) * totalLength,
      u: i / n
    });
  }
  return rotated;
}

function buildPitBoxes(pitSamples) {
  const boxes = [];
  const startU = 0.22;
  const endU = 0.78;
  const pullInOffset = -4.0;

  for (let slot = 0; slot < 8; slot++) {
    const u = startU + (slot / 7) * (endU - startU);
    const idx = Math.round(u * (pitSamples.length - 1));
    const p = pitSamples[idx];
    boxes.push({
      slot,
      u,
      pitS: p.s,
      fastX: p.x,
      fastZ: p.z,
      boxX: p.x + p.nx * pullInOffset,
      boxZ: p.z + p.nz * pullInOffset,
      garageX: p.x + p.nx * (pullInOffset - 6.6),
      garageZ: p.z + p.nz * (pullInOffset - 6.6),
      tx: p.tx,
      tz: p.tz,
      nx: p.nx,
      nz: p.nz
    });
  }
  return boxes;
}

/**
 * Helper to generate standard parallel F1 pit-lane control points north of a horizontal straight at z = straightZ
 * Supports any centerX so both clockwise (top-straight) and counter-clockwise (bottom-straight) circuits align 1:1!
 */
function makeStraightPitPoints(straightZ, halfWidth, spanX = 152, centerX = 0) {
  const pitZ = straightZ - (halfWidth + 14.5);
  const edgeZ = straightZ - (halfWidth - 3.8);
  const rampZ = straightZ - (halfWidth + 2.0);
  return [
    [centerX - spanX - 6, edgeZ],
    [centerX - spanX + 16, rampZ],
    [centerX - spanX + 38, pitZ + 2.5],
    [centerX - spanX + 66, pitZ],
    [centerX - 12, pitZ],
    [centerX + spanX - 96, pitZ],
    [centerX + spanX - 48, pitZ + 2.5],
    [centerX + spanX - 24, rampZ],
    [centerX + spanX, edgeZ]
  ];
}

// ============================================================================
// ALL 24 FORMULA 1 2025 CALENDAR CIRCUITS + ADVENTURE, EIFEL & MULTI-ROUTE TRACKS (38 TOTAL)
// ============================================================================
export const TRACK_DEFS = [
  // 1. STILFSER JOCH / ZWEI-GIPFEL ALPENPASS (Italien – Gipfel-Schleife, Schluchtbrücke, Felstunnel & Serpentinen!)
  {
    id: 'stelvio',
    flag: '🇮🇹',
    country: 'Italien',
    name: 'Stilfser Joch (Alpenpass)',
    shortName: 'STELVIO',
    tag: '2 Gipfel · Schluchtbrücke · Felstunnel · Serpentinen',
    elevBadge: '🏔️ ↕ 480m',
    accentColor: '#38bdf8',
    theme: 'classic',
    isMountainPass: true,
    alpineGorge: { centerX: 2, halfSpanX: 62, centerZ: -62, halfSpanZ: 34, floorY: -12 },
    alpineBridge: { minX: -72, maxX: 74, z: -62, floorY: -12 },
    alpineTunnel: { minX: -268, maxX: -206, minZ: -56, maxZ: 44 },
    alpinePeaks: [
      { x: 158, z: -68, baseY: 34, peakH: 48, r: 28 },  // Ost-Gipfel ("Stilfser Horn") mitten in der Gipfel-Schleife!
      { x: -156, z: -66, baseY: 32, peakH: 44, r: 26 }  // West-Gipfel ("Ortlergipfel") am anderen Brückenende!
    ],
    sampleCount: 920,
    halfWidth: 7.2,
    curbWidth: 1.2,
    runoffWidth: 6.4,
    wallOffset: 12.6,
    offroadSurface: 'grass',
    offroadDrag: 0.54,
    offroadGrip: 0.52,
    startPoint: [0, 136],
    controlPoints: [
      // Tal-Gerade & F1-Boxengasse (y = 0m)
      [-132, 136, 0],
      [-44, 136, 0],
      [44, 136, 0],
      [132, 136, 0],
      // Kurvige Ost-Bergauffahrt mit alpinen S-Schikanen (0m -> +40m!)
      [196, 128, 4],
      [242, 92, 13],
      [212, 46, 22],
      [252, 0, 31],
      [234, -52, 40],
      // BERG 1: EINMAL UM DIE GIPFELSPITZE ("Stilfser Horn", +48m!)
      [186, -112, 48],
      [118, -104, 46],
      [84, -62, 44],
      // HOCHALPEN-SCHLUCHTBRÜCKE ZU BERG 2 (+45m über -12m Gletscherschlucht!)
      [38, -62, 44.6],
      [-4, -62, 45.0],
      [-48, -62, 44.6],
      [-86, -62, 44],
      // BERG 2: UM DEN WEST-GIPFEL ("Ortlergipfel", +44m -> +32m!)
      [-124, -106, 42],
      [-194, -102, 38],
      [-236, -54, 32],
      // ALPEN-FELSTUNNEL (Lawinengalerie an der Westwand, +32m -> +19m!)
      [-244, -4, 26],
      [-224, 42, 19],
      // KURVIGE SERPENTINEN-TALFAHRT (Blick hinauf zur Brücke & hinab zu den unteren Kehren!)
      [-152, 20, 16],
      [-70, 2, 14],
      [16, 16, 12],
      [104, 6, 10],
      [144, 36, 7],
      [94, 64, 5],
      [8, 56, 3],
      [-86, 66, 1.5],
      [-172, 82, 0.8],
      [-194, 120, 0.2]
    ],
    pitControlPoints: makeStraightPitPoints(136, 7.2, 114, 0),
    pitHalfWidth: 3.3,
    pitApronWidth: 5.8,
    env: {
      skyColor: 0x62a8e5,
      fogColor: 0x9ac6ec,
      groundColor: 0x3e873e,
      asphaltColor: '#363c46',
      curbA: '#ef4444',
      curbB: '#f8fafc',
      runoffColor: 0x475569,
      gravelColor: 0x94a3b8,
      wallColorA: 0xf1f5f9,
      wallColorB: 0xef4444
    }
  },

  // 2. VULKAN-KALDERA GP (Island – 3,1 km Kraterrand, Lava-Schlucht, Magma-Esses & 1 Abzweigung!)
  {
    id: 'volcano_caldera',
    flag: '🌋',
    country: 'Island',
    name: 'Vulkan-Kaldera GP',
    shortName: 'VULKAN',
    tag: '2,95 km · Kraterrand, Magma-Sturzflug, Obsidian-Esses & Krater-Brücke',
    elevBadge: '🌋 ↕ 360m',
    accentColor: '#f97316',
    theme: 'volcano',
    sampleCount: 960,
    halfWidth: 8.2,
    curbWidth: 1.3,
    runoffWidth: 7.2,
    wallOffset: 15.2,
    offroadSurface: 'gravel',
    offroadDrag: 0.56,
    offroadGrip: 0.52,
    startPoint: [0, 260],
    controlPoints: [
      // Südliche Basalt-Startgerade (y = 0m, Boxengasse im Norden bei z = 236)
      [-150, 260, 0],
      [-45, 260, 0],
      [60, 260, 0],
      [170, 260, 0],
      // Ost-Krateraufstieg (0m -> +22m)
      [285, 248, 5],
      [370, 192, 14],
      [390, 102, 22],
      // Obsidian-Wechselkurven Ost (+22m -> +34m)
      [295, 42, 26],
      [228, -22, 29],
      [328, -92, 34],
      // Nord-Kalderarand Panorama (+36m -> +28m)
      [378, -190, 36],
      [290, -288, 35],
      [155, -305, 32],
      [38, -246, 28],
      // Steiler Sturzflug ins dampfende Magma-Becken (+28m -> +4m -> +22m!)
      [-24, -142, 12],
      [-104, -95, 4],
      [-166, -195, 11],
      [-238, -295, 22],
      // Westliche Basalt-Esses & Doppel-Kehre (+26m -> +6m)
      [-368, -264, 26],
      [-418, -154, 22],
      [-334, -64, 16],
      [-412, 32, 11],
      [-352, 128, 7],
      // Schneller Rückschwung & Ziel-Schikane (+7m -> 0m)
      [-238, 134, 4],
      [-282, 218, 1.5],
      [-246, 258, 0.2]
    ],
    branches: [
      {
        id: 'lava_bridge',
        label: '🔥 KRATER-SERPENTINEN',
        color: '#94a3b8',
        halfWidth: 6.1,
        curbWidth: 0.95,
        wallOffset: 9.2,
        startU: 0.41,
        endU: 0.63,
        side: 1,
        midPoints: [
          [66, -342, 31],
          [-20, -296, 29.5],
          [-110, -350, 28],
          [-194, -324, 26]
        ]
      }
    ],
    pitControlPoints: makeStraightPitPoints(260, 8.2, 122, 0),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x1c1218,
      fogColor: 0x3b1d1a,
      groundColor: 0x262226,
      asphaltColor: '#25262c',
      curbA: '#f97316',
      curbB: '#1e1b22',
      runoffColor: 0x3b2f2f,
      gravelColor: 0x573b2f,
      wallColorA: 0xf97316,
      wallColorB: 0x27272a
    }
  },

  // 3. GLETSCHER-RING ARKTIS (Norwegen – 3,0 km Mega-Drift-Bowl, Eistunnel, Polarlicht & 4-Fach-Fjord-Kehren!)
  {
    id: 'arctic_glacier',
    flag: '❄️',
    country: 'Norwegen',
    name: 'Gletscher-Ring (Arktis)',
    shortName: 'ARKTIS',
    tag: '3,15 km · 200° Gletscher-Bowl, Eistunnel, Polarlicht & Fjord-Kehren',
    elevBadge: '❄️ ↕ 380m',
    accentColor: '#38bdf8',
    theme: 'arctic',
    tunnelRange: [0.43, 0.57],
    sampleCount: 940,
    halfWidth: 8.6,
    curbWidth: 1.3,
    runoffWidth: 7.4,
    wallOffset: 15.6,
    offroadSurface: 'gravel',
    offroadDrag: 0.58,
    offroadGrip: 0.50,
    startPoint: [0, 265],
    controlPoints: [
      // Fjord-Startgerade (y = 0m)
      [-160, 265, 0],
      [-50, 265, 0],
      [60, 265, 0],
      [175, 265, 0],
      // Riesige 200° Gletscher-Drift-Bowl (perfekt für lange 4-Rad-Drifts! 0m -> +19m)
      [318, 250, 4],
      [418, 174, 10],
      [426, 52, 16],
      [348, -48, 19],
      // Schnelle Nord-Eisrampe zum Gletscher-Plateau (+19m -> +38m!)
      [264, -138, 26],
      [334, -248, 34],
      [224, -315, 38],
      [84, -295, 37],
      // Leuchtender Kristall-Eistunnel im Nord-Gletscher (+37m -> +22m)
      [-56, -285, 33],
      [-196, -290, 27],
      [-326, -254, 22],
      // 4-Fach-Fjord-Serpentinen-Treppe (steile Abfahrt +22m -> +2m!)
      [-418, -162, 19],
      [-326, -92, 16],
      [-164, -112, 13],
      [-112, -32, 10],
      [-262, -6, 7],
      [-398, 42, 5],
      [-378, 132, 3],
      [-228, 126, 1.5],
      // Finale Fjord-Kurve zurück auf Start/Ziel
      [-298, 210, 0.6],
      [-258, 263, 0.1]
    ],
    pitControlPoints: makeStraightPitPoints(265, 8.6, 124, 0),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x0b1f3a,
      fogColor: 0x1e3a5f,
      groundColor: 0xdbeafe,
      asphaltColor: '#2d3b4e',
      curbA: '#38bdf8',
      curbB: '#f8fafc',
      runoffColor: 0x93c5fd,
      gravelColor: 0xbfdbfe,
      wallColorA: 0xe0f2fe,
      wallColorB: 0x0284c7
    }
  },

  // 4. APEX HYPER-SPEEDWAY & INFIELD (USA – 3,2 km Nacht-Super-Oval + Technisches Stadion-Labyrinth + 1 Abzweigung!)
  {
    id: 'hyper_speedway',
    flag: '🏟️',
    country: 'USA',
    name: 'Apex Hyper-Speedway',
    shortName: 'SPEEDWAY',
    tag: '3,5 km · Vollgas-Steilkurven + Technisches Stadion-Infield (Nacht)',
    elevBadge: '🌙 ↕ 160m',
    accentColor: '#eab308',
    theme: 'night',
    harborSouth: true,
    sampleCount: 960,
    halfWidth: 9.0,
    curbWidth: 1.3,
    runoffWidth: 6.5,
    wallOffset: 15.0,
    offroadSurface: 'curb',
    offroadDrag: 0.80,
    offroadGrip: 0.76,
    startPoint: [0, 270],
    controlPoints: [
      // Mega-Vollgas-Startgerade (DRS & Windschatten pur!)
      [-210, 270, 0],
      [-70, 270, 0],
      [80, 270, 0],
      [225, 270, 0],
      // Ost-Steilkurve (300+ km/h High-Speed Banking, 0m -> +16m!)
      [378, 244, 5],
      [458, 134, 13],
      [458, -12, 16],
      [386, -148, 15],
      // Nord-Gegengerade (Highspeed-Anbremszone ins Infield!)
      [260, -256, 14],
      [90, -295, 12],
      [-95, -295, 12],
      // Technisches Stadion-Infield-Labyrinth (+12m -> 0m: Haarnadeln & Schikanen!)
      [-212, -224, 7],
      [-115, -146, 2],
      [26, -166, 0.5],
      [168, -134, 0],
      [246, -52, 0],
      [158, 30, 0],
      [24, -22, 0],
      [-102, 38, 0],
      [-228, -12, 0],
      // West-Steilkurve zurück aufs Mega-Oval!
      [-358, -94, 6],
      [-448, 16, 10],
      [-432, 156, 6],
      [-336, 256, 1.5]
    ],
    branches: [
      {
        id: 'infield_cut',
        label: '⚡ STADION-SCHIKANE',
        color: '#94a3b8',
        halfWidth: 6.1,
        curbWidth: 0.95,
        wallOffset: 9.2,
        startU: 0.50,
        endU: 0.66,
        side: 1,
        midPoints: [
          [92, -142, 0],
          [154, -110, 0],
          [82, -88, 0],
          [116, -48, 0]
        ]
      }
    ],
    pitControlPoints: makeStraightPitPoints(270, 9.0, 148, 0),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x050914,
      fogColor: 0x0c1428,
      groundColor: 0x162033,
      asphaltColor: '#242c3b',
      curbA: '#facc15',
      curbB: '#f8fafc',
      runoffColor: 0x1e293b,
      gravelColor: 0x334155,
      wallColorA: 0xeab308,
      wallColorB: 0x1e293b
    }
  },

  // 5. MOUNT FUJI TOUGE (Japan – 3,35 km, 24 Rhythmus-Driftkurven ohne Pause, 400m Bergpass!)
  {
    id: 'mt_fuji_touge',
    flag: '🇯🇵',
    country: 'Japan',
    name: 'Mount Fuji Touge',
    shortName: 'FUJI TOUGE',
    tag: '3,05 km · 24 Non-Stop Drift-Kurven, Kirschblüten-Pass & Steilabfahrt',
    elevBadge: '🌸 ↕ 400m',
    accentColor: '#f472b6',
    theme: 'sakura',
    sampleCount: 1000,
    halfWidth: 8.0,
    curbWidth: 1.25,
    runoffWidth: 6.8,
    wallOffset: 14.8,
    offroadSurface: 'grass',
    offroadDrag: 0.56,
    offroadGrip: 0.52,
    startPoint: [0, 268],
    controlPoints: [
      // Kirschblüten-Talgerade (y = 0m)
      [-150, 268, 0],
      [-45, 268, 0],
      [60, 268, 0],
      [168, 268, 0],
      // Ost-Touge Serpentinen (Kurve an Kurve bergauf 0m -> +23m!)
      [288, 248, 3],
      [378, 192, 8],
      [294, 126, 13],
      [408, 62, 18],
      [398, -28, 23],
      // Obere Sakura-Kamm-Esses (+23m -> +40m Gipfel!)
      [280, -68, 27],
      [358, -158, 32],
      [266, -248, 36],
      [146, -206, 38],
      [56, -298, 40],
      // Fuji-Gipfelkamm & Blinde Kuppenabfahrt (+40m -> +24m)
      [-76, -306, 39],
      [-166, -226, 34],
      [-288, -276, 29],
      [-398, -210, 24],
      // West-Touge Kehren-Kette (+24m -> +2,5m: pures Drift-Flow!)
      [-326, -118, 19],
      [-428, -44, 15],
      [-314, 28, 11],
      [-422, 108, 7],
      [-338, 148, 4],
      [-216, 132, 2.5],
      [-208, 182, 1.8],
      // Tal-Schlusskurve zurück auf Start/Ziel
      [-296, 228, 1.0],
      [-252, 266, 0.2]
    ],
    pitControlPoints: makeStraightPitPoints(268, 8.0, 120, 0),
    pitHalfWidth: 3.3,
    pitApronWidth: 5.8,
    env: {
      skyColor: 0x8ec5fc,
      fogColor: 0xd4e2fa,
      groundColor: 0x4f994a,
      asphaltColor: '#373d47',
      curbA: '#ec4899',
      curbB: '#ffffff',
      runoffColor: 0x448540,
      gravelColor: 0xd4c7b0,
      wallColorA: 0xfdf2f8,
      wallColorB: 0xec4899
    }
  },

  // 6. SKYLINE HAFEN-VIADUKT (VAE – 3,1 km Nacht-Stadtkurs, Hochbrücke, Langer Neon-Tunnel & 1 Viadukt-Route!)
  {
    id: 'dubai_skybridge',
    flag: '🇦🇪',
    country: 'VAE',
    name: 'Skyline Hafen-Viadukt',
    shortName: 'SKYLINE',
    tag: '2,6 km · Hochbrücke, Langer Hafen-Tunnel, 90°-Schikanen & Sky-Cut',
    elevBadge: '🌙 ↕ 240m',
    accentColor: '#22d3ee',
    theme: 'night',
    harborSouth: true,
    tunnelRange: [0.46, 0.62],
    sampleCount: 940,
    halfWidth: 8.2,
    curbWidth: 1.25,
    runoffWidth: 6.2,
    wallOffset: 13.8,
    offroadSurface: 'curb',
    offroadDrag: 0.82,
    offroadGrip: 0.78,
    startPoint: [0, 245],
    controlPoints: [
      // Flutlicht-Hafenpromenade (Start/Ziel)
      [-190, 245, 0],
      [-60, 245, 0],
      [70, 245, 0],
      [205, 245, 0],
      // Ost-Wolkenkratzer 90°-Schikanen & Viadukt-Auffahrt (0m -> +24m!)
      [338, 238, 2],
      [388, 166, 8],
      [304, 104, 14],
      [398, 22, 20],
      [378, -88, 24],
      // Hochgelegenes Skyline-Viadukt (+24m Panorama über der Bucht!)
      [276, -188, 24],
      [146, -268, 22],
      [10, -282, 19],
      // Langer beleuchteter Neon-Hafentunnel (+19m -> +4m)
      [-136, -266, 14],
      [-278, -236, 8],
      [-378, -158, 4],
      // Marina Doppel-Haarnadel-Plaza & West-Pier (+4m -> 0m)
      [-398, -52, 2],
      [-284, -18, 1],
      [-254, 68, 0.5],
      [-378, 104, 0],
      [-398, 188, 0],
      [-312, 242, 0]
    ],
    branches: [
      {
        id: 'sky_express',
        label: '🌃 HAFEN-SCHIKANE',
        color: '#94a3b8',
        halfWidth: 6.1,
        curbWidth: 0.95,
        wallOffset: 9.2,
        startU: 0.25,
        endU: 0.46,
        side: -1,
        midPoints: [
          [320, -64, 22],
          [268, -134, 21.5],
          [184, -158, 21],
          [128, -238, 20.5]
        ]
      }
    ],
    pitControlPoints: makeStraightPitPoints(245, 8.2, 138, 0),
    pitHalfWidth: 3.3,
    pitApronWidth: 5.8,
    env: {
      skyColor: 0x050b18,
      fogColor: 0x0b162e,
      groundColor: 0x162033,
      asphaltColor: '#252e3f',
      curbA: '#06b6d4',
      curbB: '#f8fafc',
      runoffColor: 0x1e293b,
      gravelColor: 0x334155,
      wallColorA: 0x22d3ee,
      wallColorB: 0x1e293b
    }
  },

  // 7. RED ROCK CANYON RAID (USA – 3,45 km Ausdauer-Wüstenkurs, 360m Schlucht-Drop, Oasen-Kessel & 2 Routen!)
  {
    id: 'grand_canyon_mega',
    flag: '🏜️',
    country: 'USA',
    name: 'Red Rock Canyon Raid',
    shortName: 'CANYON RAID',
    tag: '3,0 km · Hoch-Plateau, Korkenzieher-Schlucht & Mesa-Grat-Route',
    elevBadge: '🏜️ ↕ 360m',
    accentColor: '#ea580c',
    theme: 'dune',
    sampleCount: 1020,
    halfWidth: 8.8,
    curbWidth: 1.35,
    runoffWidth: 8.0,
    wallOffset: 16.5,
    offroadSurface: 'sand',
    offroadDrag: 0.56,
    offroadGrip: 0.50,
    startPoint: [0, 268],
    controlPoints: [
      // Wüstental-Startgerade (y = 0m)
      [-168, 268, 0],
      [-50, 268, 0],
      [68, 268, 0],
      [188, 268, 0],
      // Ost-Aufstieg aufs Red-Rock-Plateau (0m -> +30m!)
      [328, 250, 6],
      [428, 168, 16],
      [418, 52, 25],
      [326, -28, 30],
      // Hochplateau-Schwünge (+30m -> +22m)
      [408, -138, 30],
      [338, -258, 28],
      [206, -306, 26],
      [74, -264, 22],
      // Dramatischer Korkenzieher-Sturz in die tiefe Oasen-Schlucht (+22m -> -6m!!)
      [18, -162, 10],
      [-68, -106, -4],
      [-158, -164, -6],
      [-228, -276, 6],
      // West-Canyon-Schlange & Sandstein-Kehren (+16m -> 0m)
      [-364, -282, 16],
      [-448, -184, 18],
      [-370, -72, 12],
      [-448, 34, 8],
      [-378, 134, 4],
      [-246, 138, 2],
      [-304, 228, 0.8],
      [-260, 266, 0.1]
    ],
    branches: [
      {
        id: 'mesa_ridge',
        label: '🏜️ MESA-SERPENTINEN',
        color: '#94a3b8',
        halfWidth: 6.2,
        curbWidth: 1.0,
        wallOffset: 9.6,
        startU: 0.39,
        endU: 0.61,
        side: 1,
        midPoints: [
          [82, -346, 25],
          [-12, -290, 23],
          [-108, -358, 20],
          [-202, -324, 15.5]
        ]
      }
    ],
    pitControlPoints: makeStraightPitPoints(268, 8.8, 128, 0),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0xe6a15c,
      fogColor: 0xf0be86,
      groundColor: 0xdca55c,
      asphaltColor: '#36322f',
      curbA: '#ea580c',
      curbB: '#fff7ed',
      runoffColor: 0xc28a49,
      gravelColor: 0xe3b874,
      wallColorA: 0xfef3c7,
      wallColorB: 0xc2410c
    }
  },

  // F1 2025 #01: ALBERT PARK (MELBOURNE) (Australien)
  {
    id: 'melbourne',
    flag: '🇦🇺',
    country: 'Australien',
    name: 'Albert Park (Melbourne)',
    shortName: 'MELBOURNE',
    tag: 'Original 14 Kurven · See-Parkkurs, Highspeed-Schikanen & Lakeside-Flow',
    elevBadge: '↕ 3m',
    accentColor: '#22c55e',
    theme: 'park',
    sampleCount: 880,
    halfWidth: 8.0,
    curbWidth: 1.35,
    runoffWidth: 9.5,
    wallOffset: 15.5,
    offroadSurface: 'grass',
    offroadDrag: 0.58,
    offroadGrip: 0.54,
    startPoint: [-52, -198],
    controlPoints: [
      [-227, -198, 0], [-147, -198, 0], [-68, -198, 0], [12, -198, 0],
      [91, -198, 0], [113, -162, 0], [160, -150, 0], [230, -149, 0],
      [299, -139, 0.2], [343, -123, 0.4], [347, -94, 0.6], [338, -63, 0.8],
      [379, -20, 1.1], [392, 12, 1.2], [377, 77, 1.2], [352, 137, 1.2],
      [334, 159, 1.3], [293, 176, 1.3], [249, 198, 1.4], [200, 188, 1.5],
      [143, 150, 1.6], [123, 111, 1.7], [101, 59, 1.8], [61, 7, 1.8],
      [11, -24, 1.8], [-50, -32, 1.7], [-107, -26, 1.5], [-143, 6, 1.4],
      [-202, 15, 1.2], [-263, 15, 1], [-323, -13, 0.9], [-379, -45, 0.8],
      [-392, -71, 0.8], [-366, -132, 0.5], [-343, -154, 0.4], [-287, -140, 0.1],
      [-259, -146, 0], [-250, -177, 0]
    ],
    pitControlPoints: makeStraightPitPoints(-198, 8.0, 116, -68),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x73c2f5,
      fogColor: 0xa4d7f7,
      groundColor: 0x3f8f45,
      asphaltColor: '#353b44',
      curbA: '#eab308',
      curbB: '#16a34a',
      runoffColor: 0x2e7d32,
      gravelColor: 0xd4c29a,
      wallColorA: 0x16a34a,
      wallColorB: 0xfacc15
    }
  },

  // F1 2025 #02: SHANGHAI CIRCUIT (China)
  {
    id: 'shanghai',
    flag: '🇨🇳',
    country: 'China',
    name: 'Shanghai Circuit',
    shortName: 'SHANGHAI',
    tag: 'Original 16 Kurven · Schneckenkurve T1–T3, 1,2 km Gegengerade & T14-Kehre',
    elevBadge: '↕ 8m',
    accentColor: '#ef4444',
    theme: 'classic',
    sampleCount: 900,
    halfWidth: 8.6,
    curbWidth: 1.4,
    runoffWidth: 11.0,
    wallOffset: 18.0,
    offroadSurface: 'grass',
    offroadDrag: 0.56,
    offroadGrip: 0.52,
    startPoint: [40, -133],
    controlPoints: [
      [-151, -133, 0], [-64, -133, 0], [24, -133, 0], [111, -133, 0],
      [199, -133, 0], [226, -120, 0], [224, -86, 0], [190, -77, 0.1],
      [161, -62, 0.4], [167, -29, 0.9], [198, -8, 1.6], [219, 48, 2.4],
      [228, 80, 2.4], [204, 103, 2.4], [175, 87, 2.5], [169, 46, 2.6],
      [137, 9, 2.8], [108, -15, 3], [62, 3, 3.1], [19, 38, 3.3],
      [-15, 29, 3.4], [-39, -3, 3.4], [-70, 8, 3.4], [-68, 46, 3.4],
      [-40, 118, 3.3], [-19, 166, 3.1], [14, 183, 3.1], [19, 215, 3],
      [-14, 230, 2.9], [-57, 205, 2.9], [-86, 134, 2.8], [-113, 63, 2.7],
      [-138, -2, 2.3], [-167, -80, 1.7], [-192, -107, 1.5], [-209, -163, 1.3],
      [-228, -198, 1.2], [-217, -230, 1.1], [-184, -229, 0.9], [-168, -190, 0.4]
    ],
    pitControlPoints: makeStraightPitPoints(-133, 8.6, 114, 24),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x7bb4dc,
      fogColor: 0xa5cbe6,
      groundColor: 0x468841,
      asphaltColor: '#373c45',
      curbA: '#dc2626',
      curbB: '#f8fafc',
      runoffColor: 0x475569,
      gravelColor: 0xc9b998,
      wallColorA: 0xdc2626,
      wallColorB: 0xfef08a
    }
  },

  // F1 2025 #03: SUZUKA CIRCUIT (Japan)
  {
    id: 'suzuka',
    flag: '🇯🇵',
    country: 'Japan',
    name: 'Suzuka Circuit',
    shortName: 'SUZUKA',
    tag: 'Original 18 Kurven · S-Kurven, Degner, Haarnadel, Spoon & 130R',
    elevBadge: '↕ 40m',
    accentColor: '#f472b6',
    theme: 'sakura',
    sampleCount: 920,
    halfWidth: 8.2,
    curbWidth: 1.35,
    runoffWidth: 10.5,
    wallOffset: 17.5,
    offroadSurface: 'grass',
    offroadDrag: 0.56,
    offroadGrip: 0.52,
    startPoint: [225, -196],
    controlPoints: [
      [47, -196, 0], [128, -196, 0], [209, -196, 0], [290, -196, 0],
      [371, -196, 0], [403, -167, -2.5], [394, -136, -2.3], [349, -134, -1.2],
      [298, -134, 0.9], [265, -109, 2.5], [216, -124, 3.5], [177, -111, 3.8],
      [142, -90, 5], [106, -115, 6.9], [77, -143, 8.8], [36, -129, 10.5],
      [7, -89, 11.5], [8, -29, 10.8], [7, 26, 8.7], [-22, 71, 6.4],
      [-69, 83, 4.8], [-117, 86, 4.5], [-161, 128, 3.6], [-221, 166, 1.9],
      [-278, 186, 1], [-336, 192, 1.4], [-386, 196, 2.7], [-403, 170, 3.8],
      [-381, 133, 5.4], [-334, 138, 7], [-284, 140, 8.2], [-223, 114, 8.4],
      [-181, 83, 7.6], [-166, 52, 6.8], [-178, 21, 6], [-160, -4, 5.1],
      [-130, 5, 4.3], [-110, 29, 3.6], [-65, 37, 3.1], [-43, 18, 3],
      [-38, -18, 2.6], [-41, -85, 0.9], [-28, -124, -0.1], [-1, -165, -0.5]
    ],
    pitControlPoints: makeStraightPitPoints(-196, 8.2, 116, 209),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x8cc8f2,
      fogColor: 0xb7dcf6,
      groundColor: 0x4f9446,
      asphaltColor: '#373c44',
      curbA: '#e11d48',
      curbB: '#ffffff',
      runoffColor: 0xc2b28f,
      gravelColor: 0xd1c2a0,
      wallColorA: 0xe11d48,
      wallColorB: 0xffffff
    }
  },

  // F1 2025 #04: SAKHIR (BAHRAIN GP) (Bahrain)
  {
    id: 'bahrain',
    flag: '🇧🇭',
    country: 'Bahrain',
    name: 'Sakhir (Bahrain GP)',
    shortName: 'SAKHIR',
    tag: 'Original 15 Kurven · Wüsten-Geraden, T9/T10 Bergab-Anbremsen & Windschatten',
    elevBadge: '↕ 18m',
    accentColor: '#f59e0b',
    theme: 'dune',
    sampleCount: 880,
    halfWidth: 8.6,
    curbWidth: 1.45,
    runoffWidth: 12.0,
    wallOffset: 19.0,
    offroadSurface: 'sand',
    offroadDrag: 0.54,
    offroadGrip: 0.48,
    startPoint: [14, -148],
    controlPoints: [
      [-215, -148, 0], [-108, -148, 0], [-2, -148, 0], [105, -148, 0],
      [212, -148, 0], [231, -118, 0], [225, -88, 0], [228, -43, 0.7],
      [215, 36, 3.2], [203, 107, 4.8], [194, 142, 4.8], [163, 148, 4.7],
      [139, 122, 4.4], [92, 87, 3.9], [74, 63, 3.6], [67, 29, 3.4],
      [35, 12, 3.2], [28, -18, 3.2], [54, -37, 3.1], [91, -27, 2.7],
      [125, -23, 2.3], [143, -48, 1.9], [127, -76, 1.5], [96, -75, 1.3],
      [42, -86, 1.3], [-18, -76, 2.5], [-80, -71, 4.5], [-113, -61, 5.5],
      [-115, -26, 6.1], [-75, 6, 6], [-35, 32, 4.7], [-31, 75, 3.2],
      [-55, 122, 2], [-89, 123, 1.8], [-119, 77, 1.9], [-160, 9, 2.3],
      [-201, -60, 2.6], [-231, -111, 1.9]
    ],
    pitControlPoints: makeStraightPitPoints(-148, 8.6, 130, -2),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0xf4c37e,
      fogColor: 0xf3cf96,
      groundColor: 0xe3ba77,
      asphaltColor: '#373a40',
      curbA: '#dc2626',
      curbB: '#ffffff',
      runoffColor: 0xd7a860,
      gravelColor: 0xd9a75f,
      wallColorA: 0xdc2626,
      wallColorB: 0xffffff
    }
  },

  // F1 2025 #05: JEDDAH CORNICHE (Saudi-Arabien)
  {
    id: 'jeddah',
    flag: '🇸🇦',
    country: 'Saudi-Arabien',
    name: 'Jeddah Corniche',
    shortName: 'JEDDAH',
    tag: 'Original 27 Kurven · Ultraschneller Nacht-Stadtkurs, Steilkurve T13 & Vollgas-Esses',
    elevBadge: '🌙 ↕ 8m',
    accentColor: '#10b981',
    theme: 'night',
    sampleCount: 960,
    halfWidth: 7.4,
    curbWidth: 1.2,
    runoffWidth: 4.0,
    wallOffset: 12.5,
    offroadSurface: 'curb',
    offroadDrag: 0.8,
    offroadGrip: 0.76,
    startPoint: [-211, -41],
    controlPoints: [
      [-377, -41, 0], [-302, -41, 0], [-227, -41, 0], [-152, -41, 0],
      [-77, -41, 0], [-56, -48, 0], [-30, -35, 0], [-10, -18, 0],
      [53, -7, 0], [88, -18, 0], [122, -17, 0], [162, 14, 0],
      [204, 10, 0.2], [242, 15, 0.3], [259, 51, 0.5], [279, 96, 0.8],
      [319, 140, 1.1], [372, 178, 1.5], [431, 196, 1.7], [469, 202, 1.8],
      [487, 174, 1.8], [468, 143, 1.8], [427, 145, 1.9], [374, 128, 2.1],
      [341, 95, 2.3], [308, 58, 2.6], [297, 7, 2.8], [258, -30, 3],
      [204, -38, 3], [170, -36, 3], [123, -67, 2.8], [72, -60, 2.7],
      [23, -56, 2.4], [-8, -77, 2.3], [-54, -103, 2], [-86, -104, 1.9],
      [-128, -106, 1.7], [-173, -112, 1.5], [-214, -164, 1.4], [-264, -195, 1.4],
      [-334, -202, 1.1], [-396, -190, 0.7], [-447, -153, 0.3], [-487, -107, 0],
      [-486, -74, 0], [-440, -58, 0]
    ],
    pitControlPoints: makeStraightPitPoints(-41, 7.4, 114, -227),
    pitHalfWidth: 3.3,
    pitApronWidth: 5.8,
    env: {
      skyColor: 0x06101f,
      fogColor: 0x0c1e36,
      groundColor: 0x172234,
      asphaltColor: '#252d3c',
      curbA: '#10b981',
      curbB: '#f8fafc',
      runoffColor: 0x1e293b,
      gravelColor: 0x334155,
      wallColorA: 0x10b981,
      wallColorB: 0xf8fafc
    }
  },

  // F1 2025 #06: MIAMI AUTODROME (USA)
  {
    id: 'miami',
    flag: '🇺🇸',
    country: 'USA',
    name: 'Miami Autodrome',
    shortName: 'MIAMI',
    tag: 'Original 19 Kurven · Hard-Rock-Stadion, Autobahn-Schikane & Lange Gegengerade',
    elevBadge: '↕ 10m',
    accentColor: '#06b6d4',
    theme: 'harbor',
    sampleCount: 900,
    halfWidth: 7.8,
    curbWidth: 1.25,
    runoffWidth: 6.0,
    wallOffset: 13.5,
    offroadSurface: 'curb',
    offroadDrag: 0.78,
    offroadGrip: 0.74,
    startPoint: [1, 5],
    controlPoints: [
      [-180, 5, 0], [-98, 5, 0], [-15, 5, 0], [67, 5, 0],
      [150, 5, 0], [164, 53, 0], [122, 80, 0], [43, 85, 0],
      [-49, 92, 0.1], [-125, 102, 0.4], [-177, 108, 0.7], [-228, 133, 1],
      [-266, 152, 1.2], [-256, 187, 1.3], [-212, 179, 1.5], [-149, 151, 1.6],
      [-76, 140, 1.7], [15, 132, 2], [101, 126, 2.4], [169, 112, 2.8],
      [207, 65, 3.2], [248, 5, 3.5], [256, -32, 3.7], [273, -55, 3.7],
      [256, -89, 3.8], [253, -127, 3.8], [274, -157, 3.5], [252, -187, 2.8],
      [213, -166, 1.9], [162, -132, 0.9], [90, -112, 0.6], [-1, -93, 0.7],
      [-95, -74, 1], [-147, -62, 1.1], [-193, -41, 1.2], [-235, 2, 1.2],
      [-274, 29, 1], [-268, 64, 0.6], [-229, 63, 0.2], [-205, 39, 0]
    ],
    pitControlPoints: makeStraightPitPoints(5, 7.8, 114, -15),
    pitHalfWidth: 3.3,
    pitApronWidth: 5.8,
    env: {
      skyColor: 0x5bb8f5,
      fogColor: 0x9ad8fa,
      groundColor: 0x4a8f58,
      asphaltColor: '#313844',
      curbA: '#06b6d4',
      curbB: '#f472b6',
      runoffColor: 0x0ea5e9,
      gravelColor: 0xcbd5e1,
      wallColorA: 0x06b6d4,
      wallColorB: 0xf472b6
    }
  },

  // F1 2025 #07: IMOLA (EMILIA-ROMAGNA) (Italien)
  {
    id: 'imola',
    flag: '🇮🇹',
    country: 'Italien',
    name: 'Imola (Emilia-Romagna)',
    shortName: 'IMOLA',
    tag: 'Original 19 Kurven · Tamburello, Tosa, Acque Minerali, Variante Alta & Rivazza',
    elevBadge: '↕ 30m',
    accentColor: '#16a34a',
    theme: 'classic',
    sampleCount: 880,
    halfWidth: 7.8,
    curbWidth: 1.35,
    runoffWidth: 10.0,
    wallOffset: 16.5,
    offroadSurface: 'grass',
    offroadDrag: 0.56,
    offroadGrip: 0.52,
    startPoint: [-129, 149],
    controlPoints: [
      [-287, 149, 0], [-214, 149, 0], [-141, 149, 0], [-68, 149, 0],
      [5, 149, 0], [81, 164, 0], [152, 164, 0], [227, 155, 0.2],
      [263, 138, 0.7], [288, 110, 1.3], [324, 76, 2.2], [354, 1, 3.3],
      [378, -63, 3.6], [376, -101, 4.2], [408, -133, 5.4], [433, -155, 6.5],
      [424, -186, 7.7], [390, -189, 8.8], [336, -178, 10.2], [267, -177, 10.4],
      [214, -183, 9.2], [186, -145, 7.4], [187, -87, 4.8], [197, -31, 2.7],
      [174, 0, 2], [138, -2, 1.8], [58, 0, 3.9], [-22, 1, 7.5],
      [-71, -3, 9.1], [-118, -4, 9.6], [-197, 11, 8.1], [-268, 26, 5.2],
      [-319, 59, 2.8], [-372, 112, 1.2], [-419, 136, 1.1], [-433, 166, 0.8],
      [-411, 189, 0.5], [-354, 173, 0.1]
    ],
    pitControlPoints: makeStraightPitPoints(149, 7.8, 114, -145),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x74b8ec,
      fogColor: 0x9ecdf0,
      groundColor: 0x428b3e,
      asphaltColor: '#363b44',
      curbA: '#16a34a',
      curbB: '#dc2626',
      runoffColor: 0x4b5563,
      gravelColor: 0xd1be97,
      wallColorA: 0x16a34a,
      wallColorB: 0xf8fafc
    }
  },

  // 4. CIRCUIT DE MONACO (Fürstentum Monaco – 19 Kurven, Original 42m Casino-Berg, Fairmont-Haarnadel & Tunnel!)
  {
    id: 'monaco',
    flag: '🇲🇨',
    country: 'Monaco',
    name: 'Circuit de Monaco',
    shortName: 'MONACO',
    tag: 'Original 19 Kurven · Beau Rivage, Casino, Fairmont-Kehre & Tunnel',
    elevBadge: '↕ 42m',
    accentColor: '#38bdf8',
    theme: 'harbor',
    harborSouth: true,
    tunnelRange: [0.47, 0.61],
    sampleCount: 840,
    halfWidth: 6.8,
    curbWidth: 1.15,
    runoffWidth: 1.5,
    wallOffset: 9.0,
    offroadSurface: 'curb',
    offroadDrag: 0.82,
    offroadGrip: 0.78,
    startPoint: [-13, -248],
    controlPoints: [
      // Start/Finish Boulevard Albert 1er (Antony Noghès exit -> Grid -> T1 Sainte Devote!)
      [-173, -248, 0],
      [-83, -248, 0],
      [6, -248, 0],
      [95, -248, 0],
      // T1 Sainte Devote -> Steep Beau Rivage uphill climb!
      [137, -209, 1.5],
      [118, -114, 6.2],
      [99, -20, 11.4],
      // T3 Massenet -> T4 Casino Square (highest summit +15.6m = real +42m!)
      [109, 40, 14.8],
      [180, 23, 15.6],
      // Straight -> T5 Mirabeau Haute (steep plunge!)
      [254, 78, 12.8],
      [240, 125, 10.2],
      // T6 Grand Hotel / Fairmont Hairpin (legendary slowest 180° hairpin!)
      [161, 118, 7.4],
      [132, 130, 5.8],
      [147, 164, 4.4],
      // T7 Mirabeau Bas -> T8 Portier (onto seafront!)
      [204, 193, 3.0],
      [188, 248, 1.6],
      // T9 MONACO TUNNEL (fast sweeping right at Mediterranean sea level!)
      [83, 236, 0.9],
      [8, 168, 0.4],
      [1, 68, 0.1],
      // T10-T11 Nouvelle Chicane (hard braking harbor chicane!)
      [4, -16, 0],
      [28, -47, 0],
      [9, -87, 0],
      // Harbor Boulevard -> T12 Tabac
      [13, -171, 0],
      [-32, -171, 0],
      // T13-T16 Swimming Pool (Piscine) S-Chicanes!
      [-94, -152, 0],
      [-145, -162, 0],
      [-181, -116, 0],
      // T18 La Rascasse (tight right hairpin!) -> T19 Antony Noghès!
      [-243, -120, 0],
      [-254, -180, 0],
      [-224, -236, 0]
    ],
    pitControlPoints: makeStraightPitPoints(-248, 6.8, 128, -39),
    pitHalfWidth: 3.3,
    pitApronWidth: 5.8,
    env: {
      skyColor: 0x5aa3d8,
      fogColor: 0x84b9de,
      groundColor: 0x67707d,
      asphaltColor: '#2c3037',
      curbA: '#ef4444',
      curbB: '#ffffff',
      runoffColor: 0x4b5563,
      gravelColor: 0x9ca3af,
      wallColorA: 0xef4444,
      wallColorB: 0xf1f5f9
    }
  },

  // F1 2025 #09: BARCELONA-CATALUNYA (Spanien)
  {
    id: 'barcelona',
    flag: '🇪🇸',
    country: 'Spanien',
    name: 'Barcelona-Catalunya',
    shortName: 'BARCELONA',
    tag: 'Original 14 Kurven · Lange T3-Rechts, Campsa, La Caixa & Vollgas-Zielkurven',
    elevBadge: '↕ 30m',
    accentColor: '#ef4444',
    theme: 'california',
    sampleCount: 860,
    halfWidth: 8.4,
    curbWidth: 1.4,
    runoffWidth: 11.0,
    wallOffset: 17.5,
    offroadSurface: 'sand',
    offroadDrag: 0.56,
    offroadGrip: 0.5,
    startPoint: [-10, -84],
    controlPoints: [
      [-250, -84, 0], [-138, -84, 0], [-26, -84, 0], [86, -84, 0],
      [199, -84, 0], [216, -57, -1.2], [253, -25, -0.6], [283, 5, 0.9],
      [281, 45, 2.6], [246, 76, 4.3], [185, 84, 4.7], [118, 84, 3.9],
      [94, 67, 3.3], [99, 38, 2.7], [141, 23, 1.9], [170, 28, 1.6],
      [194, 10, 1.5], [189, -19, 1.8], [165, -34, 2.4], [113, -36, 4.4],
      [74, -30, 6.1], [58, 1, 7.7], [18, 58, 9.6], [-12, 75, 9.8],
      [-64, 52, 9], [-127, 15, 6.6], [-160, -12, 5.1], [-187, -27, 4.2],
      [-211, -10, 3.5], [-206, 20, 3.2], [-196, 49, 3.2], [-218, 70, 3],
      [-248, 59, 2.8], [-274, 44, 2.4], [-283, -2, 1.9], [-281, -58, 1.5]
    ],
    pitControlPoints: makeStraightPitPoints(-84, 8.4, 128, -26),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x7cc2f2,
      fogColor: 0xbddbf0,
      groundColor: 0x9e9d58,
      asphaltColor: '#393d45',
      curbA: '#dc2626',
      curbB: '#facc15',
      runoffColor: 0x64748b,
      gravelColor: 0xd4be8d,
      wallColorA: 0xdc2626,
      wallColorB: 0xfacc15
    }
  },

  // F1 2025 #10: MONTREAL (GILLES VILLENEUVE) (Kanada)
  {
    id: 'montreal',
    flag: '🇨🇦',
    country: 'Kanada',
    name: 'Montreal (Gilles Villeneuve)',
    shortName: 'MONTREAL',
    tag: 'Original 14 Kurven · Stop-&-Go-Schikanen, Epingle-Kehre & Wall of Champions',
    elevBadge: '↕ 11m',
    accentColor: '#ef4444',
    theme: 'eifel',
    sampleCount: 860,
    halfWidth: 7.6,
    curbWidth: 1.3,
    runoffWidth: 6.5,
    wallOffset: 14.0,
    offroadSurface: 'grass',
    offroadDrag: 0.58,
    offroadGrip: 0.54,
    startPoint: [196, -89],
    controlPoints: [
      [38, -89, 0], [111, -89, 0], [184, -89, 0], [257, -89, 0],
      [330, -89, 0], [382, -74, 0], [417, -76, 0], [438, -53, 0],
      [427, -23, 0], [384, 14, 0.4], [345, 32, 0.8], [315, 28, 1.2],
      [250, 52, 2], [198, 76, 2.4], [129, 71, 2.5], [75, 64, 2.6],
      [54, 83, 2.7], [20, 107, 2.8], [-48, 102, 3.1], [-119, 86, 3.3],
      [-187, 59, 3.5], [-227, 33, 3.6], [-239, 2, 3.6], [-301, -31, 3.4],
      [-348, -48, 3.1], [-377, -50, 2.9], [-410, -44, 2.6], [-438, -60, 2.3],
      [-437, -92, 2], [-406, -103, 1.8], [-361, -98, 1.5], [-309, -101, 1.4],
      [-237, -107, 1.3], [-157, -106, 0.8], [-78, -106, 0.2], [1, -105, 0]
    ],
    pitControlPoints: makeStraightPitPoints(-89, 7.6, 114, 180),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x75b6e8,
      fogColor: 0xa0cde8,
      groundColor: 0x357a3c,
      asphaltColor: '#343942',
      curbA: '#dc2626',
      curbB: '#ffffff',
      runoffColor: 0x475569,
      gravelColor: 0xc8b99a,
      wallColorA: 0xdc2626,
      wallColorB: 0xffffff
    }
  },

  // F1 2025 #11: RED BULL RING (Österreich)
  {
    id: 'redbullring',
    flag: '🇦🇹',
    country: 'Österreich',
    name: 'Red Bull Ring',
    shortName: 'SPIELBERG',
    tag: 'Original 10 Kurven · Steilanstieg zur Remus-Kehre, Schlossgold & Rindt-Kurven',
    elevBadge: '↕ 65m',
    accentColor: '#ef4444',
    theme: 'classic',
    sampleCount: 840,
    halfWidth: 8.6,
    curbWidth: 1.4,
    runoffWidth: 11.5,
    wallOffset: 18.0,
    offroadSurface: 'grass',
    offroadDrag: 0.56,
    offroadGrip: 0.52,
    startPoint: [-23, -188],
    controlPoints: [
      [-210, -188, 0], [-124, -188, 0], [-39, -188, 0], [47, -188, 0],
      [132, -188, 0], [157, -125, 1.5], [182, -49, 6.1], [198, 24, 9.4],
      [216, 92, 10.9], [242, 136, 13.7], [253, 167, 16], [227, 188, 18.2],
      [192, 176, 20.2], [121, 147, 21.4], [45, 118, 18.8], [-29, 95, 14.9],
      [-62, 87, 13.6], [-73, 57, 12.7], [-47, 34, 12.5], [11, 34, 11.8],
      [87, 61, 9.4], [132, 64, 7.8], [151, 34, 6.7], [134, -35, 5.5],
      [104, -58, 5.5], [54, -41, 5.1], [-6, -30, 4.3], [-86, -46, 3.1],
      [-168, -62, 2.5], [-234, -77, 2], [-253, -115, 1.3], [-251, -168, 0.4]
    ],
    pitControlPoints: makeStraightPitPoints(-188, 8.6, 114, -39),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x6cb5ec,
      fogColor: 0x94c9f0,
      groundColor: 0x3d8a39,
      asphaltColor: '#373b44',
      curbA: '#ef4444',
      curbB: '#ffffff',
      runoffColor: 0xdc2626,
      gravelColor: 0xcab998,
      wallColorA: 0xef4444,
      wallColorB: 0xffffff
    }
  },

  // F1 2025 #12: SILVERSTONE GP (Großbritannien)
  {
    id: 'silverstone',
    flag: '🇬🇧',
    country: 'Großbritannien',
    name: 'Silverstone GP',
    shortName: 'SILVERSTONE',
    tag: 'Original 18 Kurven · Copse, Maggotts-Becketts, Hangar Straight & Stowe',
    elevBadge: '↕ 10m',
    accentColor: '#2563eb',
    theme: 'park',
    sampleCount: 920,
    halfWidth: 8.6,
    curbWidth: 1.45,
    runoffWidth: 12.0,
    wallOffset: 19.0,
    offroadSurface: 'grass',
    offroadDrag: 0.58,
    offroadGrip: 0.54,
    startPoint: [72, -266],
    controlPoints: [
      [-103, -266, 0], [-23, -266, 0], [56, -266, 0], [136, -266, 0],
      [215, -266, 0], [245, -241, 0], [255, -166, 0], [253, -96, 0],
      [264, -48, 0], [257, 3, 0.2], [252, 39, 0.4], [211, 64, 0.7],
      [145, 105, 1.3], [72, 152, 1.9], [-2, 198, 2.4], [-71, 238, 2.5],
      [-116, 266, 2.6], [-150, 258, 2.6], [-180, 202, 2.8], [-208, 164, 3],
      [-243, 157, 3.2], [-264, 127, 3.3], [-230, 77, 3.5], [-171, 13, 3.8],
      [-132, -10, 3.8], [-60, -1, 3.7], [16, -14, 3.5], [98, -37, 3],
      [138, -36, 2.7], [164, -3, 2.5], [200, -10, 2.3], [212, -53, 2],
      [182, -77, 1.8], [111, -110, 1.6], [32, -145, 1.5], [-42, -178, 1.1],
      [-67, -187, 0.9], [-103, -210, 0.6], [-132, -186, 0.3], [-166, -178, 0.2],
      [-183, -207, 0], [-157, -244, 0]
    ],
    pitControlPoints: makeStraightPitPoints(-266, 8.6, 114, 56),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x89bce0,
      fogColor: 0xadd0e8,
      groundColor: 0x4a8742,
      asphaltColor: '#3b4048',
      curbA: '#111827',
      curbB: '#ffffff',
      runoffColor: 0x6b7280,
      gravelColor: 0xcab998,
      wallColorA: 0x2563eb,
      wallColorB: 0xffffff
    }
  },

  // 8. SPA-FRANCORCHAMPS (Belgien – 19 Kurven, Original 102m Ardennen-Höhenprofil!)
  {
    id: 'spa',
    flag: '🇧🇪',
    country: 'Belgien',
    name: 'Spa-Francorchamps',
    shortName: 'SPA',
    tag: 'Original 19 Kurven · Eau Rouge, Pouhon & Stavelot-Tal',
    elevBadge: '↕ 102m',
    accentColor: '#e52521',
    theme: 'classic',
    sampleCount: 880,
    halfWidth: 8.4,
    curbWidth: 1.4,
    runoffWidth: 11.0,
    wallOffset: 20.0,
    offroadSurface: 'grass',
    offroadDrag: 0.56,
    offroadGrip: 0.52,
    startPoint: [222, 151],
    controlPoints: [
      // Start/Finish Straight (Bus Stop exit -> Grid -> T1 La Source!)
      [70, 151, 0],
      [154, 151, 0],
      [238, 151, 0],
      [322, 151, 0],
      // T1 La Source hairpin -> steep plunge into Eau Rouge valley (-5.6m)!
      [336, 200, -1.6],
      [252, 242, -5.0],
      [161, 256, -5.6],
      // T2-T3-T4 Eau Rouge / Raidillon steep uphill surge (+24m climb!)
      [105, 256, 2.2],
      [63, 284, 12.2],
      [14, 249, 18.6],
      // Kemmel Straight climbing to Les Combes summit (+22.5m!)
      [-70, 242, 20.4],
      [-175, 214, 21.8],
      [-273, 178, 22.5],
      // T5-T6-T7 Les Combes / Malmedy right-left-right
      [-287, 129, 21.0],
      [-329, 108, 19.2],
      // Downhill plunge to T8 Bruxelles (Rivage) hairpin
      [-336, -17, 11.5],
      [-308, -53, 9.8],
      [-273, -17, 8.8],
      // T9 No-Name -> T10-T11 Pouhon double-apex downhill left!
      [-259, 45, 7.0],
      [-189, 81, 4.4],
      [-126, 95, 2.6],
      [-105, 18, 0.4],
      // Downhill chute -> T12-T13 Campus / Fagnes chicane
      [-182, -115, -3.6],
      [-147, -164, -5.4],
      // T14 Stavelot (lowest valley point -8.0m -> 30.5m game vertical drop!)
      [-182, -255, -7.8],
      [-112, -284, -8.0],
      // T15-T16-T17 Blanchimont sweeping high-speed uphill return!
      [-70, -185, -5.6],
      [-70, -53, -3.4],
      [-35, 46, -1.8],
      [21, 88, -0.5],
      // T18-T19 Bus Stop Chicane -> Start/Finish!
      [28, 137, 0]
    ],
    pitControlPoints: makeStraightPitPoints(151, 8.4, 122, 196),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x7cb6e6,
      fogColor: 0x9cc8ea,
      groundColor: 0x438a3b,
      asphaltColor: '#393e47',
      curbA: '#e52521',
      curbB: '#f5f7fa',
      runoffColor: 0x2a69b8,
      gravelColor: 0xcbb994,
      wallColorA: 0xe52521,
      wallColorB: 0xf8fafc
    }
  },

  // F1 2025 #14: HUNGARORING (Ungarn)
  {
    id: 'hungaroring',
    flag: '🇭🇺',
    country: 'Ungarn',
    name: 'Hungaroring',
    shortName: 'HUNGARORING',
    tag: 'Original 14 Kurven · Technischer Kessel, Mansell-Kurve & Kurven-Achterbahn',
    elevBadge: '↕ 36m',
    accentColor: '#22c55e',
    theme: 'classic',
    sampleCount: 880,
    halfWidth: 8.0,
    curbWidth: 1.35,
    runoffWidth: 10.5,
    wallOffset: 17.0,
    offroadSurface: 'grass',
    offroadDrag: 0.56,
    offroadGrip: 0.52,
    startPoint: [34, -215],
    controlPoints: [
      [-161, -215, 0], [-71, -215, 0], [18, -215, 0], [108, -215, 0],
      [198, -215, 0], [192, -176, -1.5], [163, -166, -1.6], [115, -158, -2.7],
      [69, -159, -4.4], [38, -151, -5.4], [30, -123, -6.2], [52, -102, -6.5],
      [76, -82, -6.2], [91, -15, -3], [106, 56, 1.9], [110, 106, 4.1],
      [140, 140, 4.5], [177, 170, 4.8], [177, 200, 5.2], [142, 215, 5.7],
      [78, 209, 6.6], [51, 195, 6.9], [22, 164, 7.2], [-15, 143, 7.1],
      [-53, 159, 6.7], [-82, 152, 6.2], [-112, 102, 4.9], [-154, 77, 3.8],
      [-194, 57, 3], [-198, 8, 2.5], [-195, -59, 2.1], [-194, -91, 1.4],
      [-171, -110, 0.5], [-140, -103, -0.4], [-113, -118, -1.1], [-112, -147, -1.6],
      [-140, -162, -1.8], [-165, -176, -1.5]
    ],
    pitControlPoints: makeStraightPitPoints(-215, 8.0, 120, 18),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x7bc2ee,
      fogColor: 0xaad6f2,
      groundColor: 0x528d40,
      asphaltColor: '#383d46',
      curbA: '#dc2626',
      curbB: '#16a34a',
      runoffColor: 0x64748b,
      gravelColor: 0xd3c19b,
      wallColorA: 0x16a34a,
      wallColorB: 0xf8fafc
    }
  },

  // F1 2025 #15: CIRCUIT ZANDVOORT (Niederlande)
  {
    id: 'zandvoort',
    flag: '🇳🇱',
    country: 'Niederlande',
    name: 'Circuit Zandvoort',
    shortName: 'ZANDVOORT',
    tag: 'Original 14 Kurven · Tarzanbocht, Steilkurve Hugenholtz, Dünen & Luyendykbocht',
    elevBadge: '↕ 15m',
    accentColor: '#f97316',
    theme: 'dune',
    sampleCount: 880,
    halfWidth: 7.8,
    curbWidth: 1.3,
    runoffWidth: 10.0,
    wallOffset: 16.5,
    offroadSurface: 'sand',
    offroadDrag: 0.54,
    offroadGrip: 0.48,
    startPoint: [42, -186],
    controlPoints: [
      [-133, -186, 0], [-53, -186, 0], [26, -186, 0], [106, -186, 0],
      [185, -186, 0], [179, -146, 0], [137, -139, 0], [85, -137, 0.2],
      [42, -138, 0.8], [23, -113, 1.4], [38, -86, 2.1], [60, -65, 2.8],
      [78, -28, 3.3], [103, 13, 3.5], [128, 42, 4], [155, 101, 5.4],
      [165, 153, 6.7], [141, 185, 7.3], [94, 186, 7.5], [42, 176, 6.9],
      [7, 168, 6.1], [-8, 121, 4.9], [8, 95, 4.2], [39, 98, 3.6],
      [63, 122, 3.1], [93, 114, 3], [98, 84, 3.1], [70, 49, 3.3],
      [39, 2, 3.8], [22, -33, 4.3], [-7, -62, 4.7], [-29, -96, 5],
      [-59, -107, 5.2], [-80, -91, 5.2], [-133, -58, 4.5], [-163, -63, 3.8],
      [-185, -113, 2.3], [-177, -158, 1.6]
    ],
    pitControlPoints: makeStraightPitPoints(-186, 7.8, 118, 26),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x82c0eb,
      fogColor: 0xb4d7ee,
      groundColor: 0xd8b878,
      asphaltColor: '#353a42',
      curbA: '#f97316',
      curbB: '#ffffff',
      runoffColor: 0xc9a868,
      gravelColor: 0xe2c788,
      wallColorA: 0xf97316,
      wallColorB: 0xffffff
    }
  },

  // F1 2025 #16: AUTODROMO MONZA (Italien)
  {
    id: 'monza',
    flag: '🇮🇹',
    country: 'Italien',
    name: 'Autodromo Monza',
    shortName: 'MONZA',
    tag: 'Original 11 Kurven · Tempel der Geschwindigkeit, Lesmo, Ascari & Parabolica',
    elevBadge: '↕ 13m',
    accentColor: '#dc2626',
    theme: 'park',
    sampleCount: 900,
    halfWidth: 8.8,
    curbWidth: 1.4,
    runoffWidth: 11.5,
    wallOffset: 18.5,
    offroadSurface: 'gravel',
    offroadDrag: 0.54,
    offroadGrip: 0.5,
    startPoint: [-115, -223],
    controlPoints: [
      [-365, -223, 0], [-248, -223, 0], [-131, -223, 0], [-14, -223, 0],
      [104, -223, 0], [123, -210, 0], [154, -217, 0], [206, -223, 0],
      [258, -220, 0.1], [301, -202, 0.3], [334, -166, 0.8], [355, -120, 1.4],
      [366, -62, 2.3], [376, 0, 3], [383, 42, 3.5], [400, 58, 3.6],
      [419, 108, 3.8], [443, 163, 3.9], [444, 190, 3.9], [422, 208, 4],
      [361, 219, 4.2], [326, 223, 4.4], [298, 192, 4.6], [264, 140, 4.7],
      [230, 93, 4.8], [189, 51, 4.7], [145, 9, 4.4], [99, -35, 4],
      [54, -79, 3.5], [32, -91, 3.3], [-1, -91, 3], [-27, -109, 2.8],
      [-77, -115, 2.5], [-139, -116, 2.3], [-202, -117, 2.2], [-265, -118, 2],
      [-328, -120, 1.6], [-391, -121, 1.2], [-428, -125, 0.9], [-444, -148, 0.8],
      [-435, -182, 0.6], [-404, -208, 0.5]
    ],
    pitControlPoints: makeStraightPitPoints(-223, 8.8, 140, -131),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x7bc2f0,
      fogColor: 0xa2d2f2,
      groundColor: 0x4c8f3c,
      asphaltColor: '#363b43',
      curbA: '#16a34a',
      curbB: '#ffffff',
      runoffColor: 0x9ca3af,
      gravelColor: 0xd4c19a,
      wallColorA: 0xdc2626,
      wallColorB: 0xffffff
    }
  },

  // F1 2025 #17: BAKU CITY CIRCUIT (Aserbaidschan)
  {
    id: 'baku',
    flag: '🇦🇿',
    country: 'Aserbaidschan',
    name: 'Baku City Circuit',
    shortName: 'BAKU',
    tag: 'Original 20 Kurven · 2,2 km Vollgas-Gerade, Altstadt-Burgpassage & 90°-Kurven',
    elevBadge: '↕ 15m',
    accentColor: '#38bdf8',
    theme: 'harbor',
    sampleCount: 940,
    halfWidth: 7.4,
    curbWidth: 1.2,
    runoffWidth: 3.0,
    wallOffset: 12.2,
    offroadSurface: 'curb',
    offroadDrag: 0.82,
    offroadGrip: 0.78,
    startPoint: [212, -9],
    controlPoints: [
      [-44, -9, 0], [76, -9, 0], [196, -9, 0], [315, -9, 0],
      [435, -9, 0], [439, -62, 0], [439, -115, 0], [425, -137, 0.1],
      [377, -142, 0.3], [310, -145, 0.9], [245, -144, 1.4], [178, -143, 1.9],
      [129, -142, 2.1], [105, -130, 2.2], [99, -97, 2.2], [81, -76, 2.4],
      [54, -74, 2.8], [7, -54, 3.8], [-50, -54, 5.1], [-81, -34, 6],
      [-110, -18, 6.7], [-146, -5, 7.3], [-172, -10, 7.5], [-184, -35, 7.6],
      [-185, -60, 7.6], [-205, -82, 7.4], [-223, -105, 7.2], [-275, -107, 6.7],
      [-337, -102, 6.1], [-370, -87, 5.8], [-409, -40, 5.7], [-431, 15, 4.9],
      [-439, 51, 4.1], [-409, 94, 3], [-374, 135, 2], [-348, 145, 1.7],
      [-309, 118, 1.5], [-263, 94, 1.2], [-211, 76, 0.7], [-187, 52, 0.3],
      [-146, 42, 0], [-92, 26, 0]
    ],
    pitControlPoints: makeStraightPitPoints(-9, 7.4, 124, 196),
    pitHalfWidth: 3.3,
    pitApronWidth: 5.8,
    env: {
      skyColor: 0x66aee2,
      fogColor: 0x96c7ea,
      groundColor: 0x6b7280,
      asphaltColor: '#2f3540',
      curbA: '#0ea5e9',
      curbB: '#f8fafc',
      runoffColor: 0x475569,
      gravelColor: 0x94a3b8,
      wallColorA: 0x0ea5e9,
      wallColorB: 0xf8fafc
    }
  },

  // F1 2025 #18: MARINA BAY NIGHT (Singapur)
  {
    id: 'singapore',
    flag: '🇸🇬',
    country: 'Singapur',
    name: 'Marina Bay Night',
    shortName: 'SINGAPUR',
    tag: 'Original 19 Kurven · Flutlicht-Nachtrennen, Anderson-Brücke & Vollgas-Sektor 3',
    elevBadge: '🌙 ↕ 5m',
    accentColor: '#a855f7',
    theme: 'night',
    sampleCount: 900,
    halfWidth: 7.4,
    curbWidth: 1.2,
    runoffWidth: 2.4,
    wallOffset: 12.0,
    offroadSurface: 'curb',
    offroadDrag: 0.82,
    offroadGrip: 0.78,
    startPoint: [30, 282],
    controlPoints: [
      [-144, 282, 0], [-65, 282, 0], [14, 282, 0], [93, 282, 0],
      [172, 282, 0], [193, 247, 0], [179, 218, 0], [133, 217, 0],
      [66, 217, 0], [11, 215, 0.1], [-8, 190, 0.3], [10, 124, 0.7],
      [32, 54, 1.1], [80, 5, 1.5], [136, -42, 1.8], [149, -72, 1.8],
      [118, -97, 1.8], [95, -119, 1.8], [108, -149, 1.8], [132, -166, 1.9],
      [128, -198, 1.9], [95, -216, 1.9], [23, -252, 2], [-35, -282, 2.1],
      [-81, -271, 2.1], [-118, -254, 2.2], [-156, -246, 2.2], [-186, -228, 2.2],
      [-193, -196, 2.2], [-162, -179, 2.2], [-117, -169, 2.1], [-37, -150, 1.8],
      [6, -141, 1.7], [25, -114, 1.5], [3, -87, 1.4], [-48, -56, 1.2],
      [-74, 3, 1], [-97, 83, 1], [-117, 135, 0.8], [-140, 141, 0.6],
      [-162, 182, 0.3], [-176, 245, 0]
    ],
    pitControlPoints: makeStraightPitPoints(282, 7.4, 114, 14),
    pitHalfWidth: 3.3,
    pitApronWidth: 5.8,
    env: {
      skyColor: 0x091024,
      fogColor: 0x0f1a36,
      groundColor: 0x1e2638,
      asphaltColor: '#252b38',
      curbA: '#f43f5e',
      curbB: '#38bdf8',
      runoffColor: 0x1e293b,
      gravelColor: 0x334155,
      wallColorA: 0x38bdf8,
      wallColorB: 0xf8fafc
    }
  },

  // F1 2025 #19: AUSTIN (COTA) (USA)
  {
    id: 'austin',
    flag: '🇺🇸',
    country: 'USA',
    name: 'Austin (COTA)',
    shortName: 'AUSTIN',
    tag: 'Original 20 Kurven · Steiler T1-Anstieg, Highspeed-Esses & Triple-Apex-Rechts',
    elevBadge: '↕ 41m',
    accentColor: '#ef4444',
    theme: 'california',
    sampleCount: 920,
    halfWidth: 8.4,
    curbWidth: 1.4,
    runoffWidth: 11.0,
    wallOffset: 18.0,
    offroadSurface: 'sand',
    offroadDrag: 0.56,
    offroadGrip: 0.5,
    startPoint: [-53, 296],
    controlPoints: [
      [-236, 296, 0], [-152, 296, 0], [-69, 296, 0], [15, 296, 0],
      [98, 296, 0], [91, 253, 8.3], [63, 229, 13.1], [38, 213, 14.5],
      [47, 165, 13.8], [61, 115, 11.7], [59, 76, 9.7], [65, 43, 8.1],
      [53, 2, 6.6], [76, -29, 6], [123, -42, 5.6], [136, -78, 4.7],
      [151, -106, 3.7], [182, -114, 2.7], [223, -160, 1.2], [230, -217, 1],
      [236, -255, 0.7], [230, -287, 0.4], [200, -296, 0], [179, -269, -0.4],
      [158, -234, -0.7], [111, -173, -0.4], [61, -118, 1.8], [6, -64, 4.8],
      [-30, -34, 6.1], [-62, -21, 6.5], [-66, 10, 6.5], [-39, 31, 6.3],
      [-33, 63, 6], [-60, 82, 5.6], [-81, 105, 5.2], [-69, 136, 4.8],
      [-37, 147, 4.4], [-26, 177, 4.3], [-57, 204, 4.2], [-107, 204, 3.7],
      [-167, 190, 2.6], [-199, 214, 1.9], [-224, 249, 1.5]
    ],
    pitControlPoints: makeStraightPitPoints(296, 8.4, 114, -69),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x78bff0,
      fogColor: 0xbddaf0,
      groundColor: 0xb49a62,
      asphaltColor: '#383c44',
      curbA: '#dc2626',
      curbB: '#ffffff',
      runoffColor: 0x1d4ed8,
      gravelColor: 0xd1b988,
      wallColorA: 0x1d4ed8,
      wallColorB: 0xdc2626
    }
  },

  // F1 2025 #20: MEXICO CITY GP (Mexiko)
  {
    id: 'mexico',
    flag: '🇲🇽',
    country: 'Mexiko',
    name: 'Mexico City GP',
    shortName: 'MEXIKO',
    tag: 'Original 17 Kurven · 1,2 km Startgerade, Esses, Foro-Sol-Stadion & Peraltada',
    elevBadge: '↕ 3m',
    accentColor: '#16a34a',
    theme: 'park',
    sampleCount: 880,
    halfWidth: 8.2,
    curbWidth: 1.35,
    runoffWidth: 9.5,
    wallOffset: 16.5,
    offroadSurface: 'grass',
    offroadDrag: 0.56,
    offroadGrip: 0.52,
    startPoint: [20, -197],
    controlPoints: [
      [-300, -197, 0], [-148, -197, 0], [4, -197, 0], [156, -197, 0],
      [308, -197, 0], [314, -168, 0], [327, -148, 0], [338, -121, 0],
      [328, -71, 0], [304, -15, 0.1], [280, 42, 0.2], [256, 94, 0.4],
      [246, 119, 0.5], [244, 147, 0.6], [248, 177, 0.7], [229, 197, 0.8],
      [202, 196, 0.9], [186, 174, 0.9], [188, 145, 1], [196, 99, 1.1],
      [189, 69, 1.2], [157, 50, 1.2], [136, 23, 1.2], [106, 10, 1.2],
      [52, 9, 1.2], [29, -6, 1.1], [10, -34, 1.1], [-44, -55, 1],
      [-93, -62, 0.9], [-156, -63, 0.8], [-217, -63, 0.7], [-243, -71, 0.7],
      [-254, -97, 0.6], [-265, -123, 0.6], [-291, -131, 0.6], [-320, -131, 0.6],
      [-338, -152, 0.6], [-334, -179, 0.5]
    ],
    pitControlPoints: makeStraightPitPoints(-197, 8.2, 128, 4),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x78bef0,
      fogColor: 0xaad6f5,
      groundColor: 0x468d43,
      asphaltColor: '#363b43',
      curbA: '#16a34a',
      curbB: '#dc2626',
      runoffColor: 0x4b5563,
      gravelColor: 0xd1bf9b,
      wallColorA: 0x16a34a,
      wallColorB: 0xdc2626
    }
  },

  // 5. INTERLAGOS – BRAZILIAN GP (Brasilien – 15 Kurven, Original 43m Kessel, Senna-S & Subida dos Boxes!)
  {
    id: 'interlagos',
    flag: '🇧🇷',
    country: 'Brasilien',
    name: 'Interlagos GP',
    shortName: 'INTERLAGOS',
    tag: 'Original 15 Kurven · Senna-S, Descida do Lago & Vollgas-Steigung',
    elevBadge: '↕ 43m',
    accentColor: '#22c55e',
    theme: 'brazil',
    sampleCount: 820,
    halfWidth: 8.4,
    curbWidth: 1.4,
    runoffWidth: 10.5,
    wallOffset: 17.5,
    offroadSurface: 'grass',
    offroadDrag: 0.56,
    offroadGrip: 0.52,
    startPoint: [-1, 188],
    controlPoints: [
      // Subida dos Boxes / Start-Finish Straight -> T1 Senna-S!
      [-196, 188, 0],
      [-84, 188, 0],
      [28, 188, 0],
      [141, 188, 0],
      // T1-T2 Senna-S (plunging downhill left-right!)
      [181, 154, -3.8],
      [171, 111, -7.0],
      // T3 Curva do Sol (sweeping left)
      [246, 47, -10.2],
      [272, -35, -11.2],
      // Reta Oposta (long back straight!)
      [176, -118, -9.2],
      [64, -188, -8.2],
      // T4-T5 Descida do Lago (fast double-left to lowest lake basin -13.5m!)
      [-12, -166, -11.8],
      [-47, -94, -13.5],
      // Straight -> T6-T7 Ferradura (fast climbing right)
      [22, 6, -10.2],
      [34, 96, -7.4],
      // T8 Laranjinha -> T9 Pinheirinho (wide, folding-free authentic hairpin!)
      [-36, 128, -6.2],
      [-82, 92, -7.8],
      [-46, 42, -8.6],
      [-62, 6, -9.4],
      // T10 Bico de Pato (slow right hairpin!)
      [-154, 44, -10.6],
      [-192, 6, -11.4],
      // T11 Mergulho -> T12 Junção (crucial uphill exit!)
      [-104, -56, -11.8],
      [-112, -110, -12.6],
      [-172, -118, -12.8],
      // T13-T14-T15 Arquibancadas / curved full-throttle uphill climb to Start/Finish!
      [-244, -31, -10.0],
      [-272, 79, -5.8],
      [-245, 151, -2.2]
    ],
    pitControlPoints: makeStraightPitPoints(188, 8.4, 156, -27),
    pitHalfWidth: 3.5,
    pitApronWidth: 6.2,
    env: {
      skyColor: 0x6ec3f0,
      fogColor: 0x99d4f2,
      groundColor: 0x3b8f3e,
      asphaltColor: '#363b42',
      curbA: '#16a34a',
      curbB: '#facc15',
      runoffColor: 0x2563eb,
      gravelColor: 0xd1be97,
      wallColorA: 0x16a34a,
      wallColorB: 0xfacc15
    }
  },

  // F1 2025 #22: LAS VEGAS STRIP (USA)
  {
    id: 'las_vegas',
    flag: '🇺🇸',
    country: 'USA',
    name: 'Las Vegas Strip',
    shortName: 'LAS VEGAS',
    tag: 'Original 17 Kurven · Neon-Nachtrennen, Sphere-Kurven & 1,9 km Las-Vegas-Strip',
    elevBadge: '🌙 ↕ 2m',
    accentColor: '#ec4899',
    theme: 'night',
    sampleCount: 920,
    halfWidth: 8.0,
    curbWidth: 1.25,
    runoffWidth: 3.5,
    wallOffset: 13.5,
    offroadSurface: 'curb',
    offroadDrag: 0.8,
    offroadGrip: 0.76,
    startPoint: [-39, 272],
    controlPoints: [
      [-222, 272, 0], [-139, 272, 0], [-55, 272, 0], [28, 272, 0],
      [112, 272, 0], [92, 225, 0], [66, 205, 0], [24, 199, 0],
      [18, 166, 0], [51, 151, 0], [102, 136, 0], [163, 86, 0],
      [228, 26, 0], [265, -1, 0], [302, 25, 0.1], [344, 55, 0.1],
      [381, 40, 0.2], [407, 7, 0.2], [410, -27, 0.3], [371, -67, 0.4],
      [333, -122, 0.5], [350, -185, 0.6], [355, -238, 0.6], [328, -272, 0.7],
      [256, -257, 0.7], [178, -237, 0.8], [106, -205, 0.8], [33, -189, 0.8],
      [-50, -169, 0.7], [-133, -146, 0.6], [-201, -127, 0.5], [-262, -84, 0.3],
      [-331, -27, 0.2], [-396, 29, 0.1], [-410, 55, 0], [-395, 100, 0],
      [-336, 166, 0], [-277, 232, 0]
    ],
    pitControlPoints: makeStraightPitPoints(272, 8.0, 114, -55),
    pitHalfWidth: 3.3,
    pitApronWidth: 5.8,
    env: {
      skyColor: 0x080716,
      fogColor: 0x150d2b,
      groundColor: 0x1b182e,
      asphaltColor: '#242736',
      curbA: '#ec4899',
      curbB: '#38bdf8',
      runoffColor: 0x1e293b,
      gravelColor: 0x334155,
      wallColorA: 0xec4899,
      wallColorB: 0xf8fafc
    }
  },

  // F1 2025 #23: LOSAIL (KATAR GP) (Katar)
  {
    id: 'losail',
    flag: '🇶🇦',
    country: 'Katar',
    name: 'Losail (Katar GP)',
    shortName: 'LOSAIL',
    tag: 'Original 16 Kurven · Wüsten-Flutlichtrennen, Highspeed-Flow & Dreifach-Rechts',
    elevBadge: '🌙 ↕ 12m',
    accentColor: '#e11d48',
    theme: 'night',
    sampleCount: 880,
    halfWidth: 8.6,
    curbWidth: 1.4,
    runoffWidth: 11.0,
    wallOffset: 18.0,
    offroadSurface: 'curb',
    offroadDrag: 0.74,
    offroadGrip: 0.7,
    startPoint: [-1, -176],
    controlPoints: [
      [-233, -176, 0], [-125, -176, 0], [-17, -176, 0], [91, -176, 0],
      [199, -176, 0], [207, -139, 0], [168, -109, 0], [142, -83, 0.1],
      [154, -54, 0.3], [205, -25, 0.8], [230, 34, 1.6], [254, 105, 2.5],
      [250, 136, 2.8], [216, 152, 3], [186, 142, 3.2], [177, 109, 3.2],
      [157, 85, 3.2], [127, 93, 3.3], [122, 123, 3.3], [114, 166, 3.4],
      [85, 176, 3.5], [61, 147, 3.6], [27, 103, 3.7], [20, 68, 3.8],
      [27, 23, 3.9], [2, 4, 4], [-44, 24, 4], [-82, 70, 3.9],
      [-112, 142, 3.5], [-137, 174, 3.1], [-192, 176, 2.7], [-224, 142, 2.3],
      [-241, 99, 2], [-206, 50, 1.8], [-170, 5, 1.7], [-185, -38, 1.4],
      [-229, -103, 0.7], [-254, -146, 0.3]
    ],
    pitControlPoints: makeStraightPitPoints(-176, 8.6, 130, -17),
    pitHalfWidth: 3.3,
    pitApronWidth: 5.8,
    env: {
      skyColor: 0x0b0e1c,
      fogColor: 0x19172b,
      groundColor: 0x3b312a,
      asphaltColor: '#2b303c',
      curbA: '#be123c',
      curbB: '#f8fafc',
      runoffColor: 0x334155,
      gravelColor: 0x645544,
      wallColorA: 0xbe123c,
      wallColorB: 0xfef08a
    }
  },

  // F1 2025 #24: YAS MARINA (ABU DHABI) (VAE)
  {
    id: 'yas_marina',
    flag: '🇦🇪',
    country: 'VAE',
    name: 'Yas Marina (Abu Dhabi)',
    shortName: 'YAS MARINA',
    tag: 'Original 16 Kurven · Nacht-Finale, T5-Haarnadel, Marsa-Steilkurve & Hotel-Sektor',
    elevBadge: '🌙 ↕ 11m',
    accentColor: '#06b6d4',
    theme: 'night',
    sampleCount: 900,
    halfWidth: 8.0,
    curbWidth: 1.3,
    runoffWidth: 8.0,
    wallOffset: 15.0,
    offroadSurface: 'curb',
    offroadDrag: 0.78,
    offroadGrip: 0.74,
    startPoint: [36, 26],
    controlPoints: [
      [-147, 26, 0], [-64, 26, 0], [20, 26, 0], [103, 26, 0],
      [187, 26, 0], [197, -18, 0], [186, -55, 0], [148, -69, 0],
      [95, -90, 0.7], [89, -122, 1.4], [123, -173, 2.9], [126, -249, 4.1],
      [111, -280, 4.2], [74, -270, 3.9], [23, -215, 2.7], [-38, -154, 1.3],
      [-99, -93, 1], [-147, -43, 1], [-175, -11, 0.9], [-197, 36, 0.9],
      [-188, 78, 0.8], [-157, 132, 0.7], [-119, 162, 0.7], [-57, 195, 0.6],
      [-6, 235, 0.5], [50, 253, 0.5], [124, 269, 0.5], [161, 280, 0.6],
      [183, 256, 0.7], [166, 227, 0.8], [116, 220, 0.9], [53, 204, 1.1],
      [15, 192, 1.2], [9, 159, 1.3], [36, 134, 1.4], [31, 101, 1.4],
      [-6, 97, 1.4], [-64, 100, 0.9], [-116, 97, 0.4], [-134, 78, 0.1]
    ],
    pitControlPoints: makeStraightPitPoints(26, 8.0, 114, 20),
    pitHalfWidth: 3.3,
    pitApronWidth: 5.8,
    env: {
      skyColor: 0x071024,
      fogColor: 0x0f1f3d,
      groundColor: 0x1a263b,
      asphaltColor: '#263042',
      curbA: '#06b6d4',
      curbB: '#f8fafc',
      runoffColor: 0x0284c7,
      gravelColor: 0x334155,
      wallColorA: 0x06b6d4,
      wallColorB: 0xf8fafc
    }
  },

  // 2. NÜRBURGRING GP-STRECKE (Deutschland – 16 Kurven, Original 56m Gefälle zur Dunlop-Kehre!)
  {
    id: 'nurburgring_gp',
    flag: '🇩🇪',
    country: 'Deutschland',
    name: 'Nürburgring GP',
    shortName: 'NÜRBURGRING',
    tag: 'Eifel 16 Kurven · Mercedes-Arena, Dunlop-Kehre & Schumacher-S',
    elevBadge: '↕ 56m',
    accentColor: '#dc2626',
    theme: 'eifel',
    sampleCount: 840,
    halfWidth: 8.4,
    curbWidth: 1.4,
    runoffWidth: 11.0,
    wallOffset: 20.0,
    offroadSurface: 'grass',
    offroadDrag: 0.56,
    offroadGrip: 0.52,
    startPoint: [-139, -38],
    controlPoints: [
      // Start/Finish Straight (Coca-Cola exit -> Grid -> T1 Castrol-S!)
      [-324, -38, 0],
      [-218, -38, 0],
      [-112, -38, 0],
      [-7, -38, 0],
      // T1 Castrol-S (sharp right) -> T2-T3-T4-T5 Mercedes-Arena stadium loop!
      [-12, 6, -2.2],
      [-39, 48, -4.0],
      [40, 99, -5.8],
      [64, 70, -6.8],
      [34, 29, -7.8],
      [66, -9, -8.8],
      // T6 RTL-Kurve -> T7 Ford-Kurve (steep downhill plunge!)
      [157, -78, -11.5],
      [119, -159, -14.2],
      // Steep descent into T8 Dunlop-Kehre (deepest valley -18.5m = real 56m drop!)
      [257, -148, -17.0],
      [358, -143, -18.5],
      [367, -87, -18.0],
      // T9-T10 Michael-Schumacher-S (blistering fast uphill esses!)
      [240, -81, -13.0],
      [227, -27, -8.8],
      // T11 Kumho-Kurve -> T12 Bit-Kurve (climbing onto back straight!)
      [136, 42, -4.8],
      [187, 126, -1.8],
      [154, 155, -0.4],
      // Long climbing back straight -> T13 Hatzenbach-Bogen (+1.6m crest!)
      [5, 159, 1.4],
      [-118, 103, 1.6],
      // T14-T15 Veedol-Schikane (NGK-Schikane!)
      [-229, 42, 0.8],
      [-276, 59, 0.4],
      // T16 Coca-Cola-Kurve back onto Start/Finish!
      [-364, 0, 0],
      [-367, -35, 0]
    ],
    pitControlPoints: makeStraightPitPoints(-38, 8.4, 148, -165),
    pitHalfWidth: 3.5,
    pitApronWidth: 6.2,
    env: {
      skyColor: 0x73b0df,
      fogColor: 0x9ac3e3,
      groundColor: 0x2f6d34,
      asphaltColor: '#343942',
      curbA: '#dc2626',
      curbB: '#f8fafc',
      runoffColor: 0x4b5563,
      gravelColor: 0xc9b998,
      wallColorA: 0xdc2626,
      wallColorB: 0xf8fafc
    }
  },

  // 3. NÜRBURGRING NORDSCHLEIFE 24H (Grüne Hölle + GP-Schleife – Original 300m Eifel-Höhenprofil!)
  {
    id: 'nordschleife',
    flag: '🇩🇪',
    country: 'Deutschland',
    name: 'Nordschleife 24h',
    shortName: 'GRÜNE HÖLLE',
    tag: 'Grüne Hölle · Flugplatz, Fuchsröhre, Bergwerk, Karussell & Hohe Acht',
    elevBadge: '↕ 300m',
    accentColor: '#16a34a',
    theme: 'eifel',
    sampleCount: 960,
    halfWidth: 8.2,
    curbWidth: 1.35,
    runoffWidth: 9.5,
    wallOffset: 17.5,
    offroadSurface: 'grass',
    offroadDrag: 0.56,
    offroadGrip: 0.50,
    startPoint: [219, -101],
    controlPoints: [
      // Start/Finish Straight (Tiergarten/Hohenrain -> GP Start straight!)
      [63, -101, 0],
      [150, -101, 0],
      [237, -101, 0],
      [323, -101, 0],
      // GP-Schleife (AMG-Arena -> Goodyear-Kehre -> Michael-Schumacher-S -> Hatzenbach!)
      [436, -99, -4.2],
      [438, -39, -4.5],
      [303, -9, -2.0],
      [157, -20, 0.4],
      // Hatzenbach -> Hocheichen -> Quiddelbacher Höhe -> Flugplatz crest (+7.0m!)
      [141, 105, 2.5],
      [70, 153, 7.0],
      // Schwedenkreuz -> Aremberg -> Fuchsröhre steep plunge (-11.0m)!
      [32, 223, 3.5],
      [-53, 197, -4.8],
      [-138, 170, -11.0],
      // Adenauer Forst -> Metzgesfeld -> Kallenhard -> Wehrseifen -> Ex-Mühle -> Bergwerk (-15.0m lowest!)
      [-149, 229, -8.5],
      [-222, 230, -11.5],
      [-285, 186, -13.6],
      [-342, 135, -15.0],
      // Massive Eifel climb: Kesselchen -> Klostertal -> Caracciola-Karussell -> Hohe Acht (+21.0m peak!)
      [-333, 29, -6.5],
      [-327, -51, 2.5],
      [-351, -93, 11.2],
      [-438, -80, 17.0],
      [-433, -146, 21.0],
      // Wippermann -> Eschbach -> Brünnchen -> Pflanzgarten -> Stefan-Bellof-S -> Schwalbenschwanz!
      [-382, -202, 16.5],
      [-302, -209, 12.0],
      [-233, -230, 8.2],
      [-198, -174, 6.0],
      [-143, -197, 2.8],
      // Legendary flat-out Döttinger Höhe straight -> Antoniusbuche -> Tiergarten -> Hohenrain!
      [-59, -157, 1.5],
      [11, -118, 0.5]
    ],
    pitControlPoints: makeStraightPitPoints(-101, 8.2, 124, 193),
    pitHalfWidth: 3.4,
    pitApronWidth: 6.0,
    env: {
      skyColor: 0x6ea8d6,
      fogColor: 0x94bddc,
      groundColor: 0x265e2d,
      asphaltColor: '#31363f',
      curbA: '#dc2626',
      curbB: '#f8fafc',
      runoffColor: 0x3b6e3c,
      gravelColor: 0xc2b290,
      wallColorA: 0x16a34a,
      wallColorB: 0xf8fafc
    }
  },

  // 9. LAGUNA SECA (USA - Kalifornien & legendärer Corkscrew-Sturz!)
  {
    id: 'laguna',
    flag: '🇺🇸',
    country: 'USA',
    name: 'Laguna Seca',
    shortName: 'LAGUNA SECA',
    tag: 'Kalifornien · Steiler Anstieg & Corkscrew-Absturz!',
    elevBadge: '↕ 20m',
    accentColor: '#eab308',
    theme: 'california',
    halfWidth: 8.4,
    curbWidth: 1.35,
    runoffWidth: 11.0,
    wallOffset: 20.0,
    offroadSurface: 'sand',
    offroadDrag: 0.56,
    offroadGrip: 0.50,
    startPoint: [36, 106],
    controlPoints: [
      [-148, 106, 0],
      [-48, 106, 0],
      [50, 106, 0],
      [150, 106, 0],
      // Andretti Hairpin -> Fast Rahal uphill climb toward the Corkscrew (+18.5m!)
      [216, 98, 1.5],
      [246, 54, 5.5],
      [212, 12, 9.2],
      [234, -46, 14.5],
      [184, -104, 18.6],
      // THE CORKSCREW! Crest at +18.6m -> Plunging left-right drop down to +3.5m!
      [112, -118, 18.5],
      [62, -92, 11.5],
      [20, -114, 5.2],
      [-48, -110, 2.5],
      // Rainey Curve -> Flowing valley return to Start/Finish
      [-126, -104, 0.5],
      [-196, -72, -1.2],
      [-228, -12, -1.5],
      [-216, 56, -0.8],
      [-186, 100, 0]
    ],
    pitControlPoints: makeStraightPitPoints(106, 8.4, 148),
    pitHalfWidth: 3.5,
    pitApronWidth: 6.2,
    env: {
      skyColor: 0x8ac9f5,
      fogColor: 0xd4dec8,
      groundColor: 0xbfa368,
      asphaltColor: '#3b3e45',
      curbA: '#dc2626',
      curbB: '#ffffff',
      runoffColor: 0xb6955a,
      gravelColor: 0xd2ba87,
      wallColorA: 0xdc2626,
      wallColorB: 0xffffff
    }
  },

  // 2. TOKYO DRIFT PARKHAUS (Japan – 4 Parkdecks, Spiralrampen, Neon & Express-Rampe!)
  {
    id: 'tokyo_garage',
    flag: '🇯🇵',
    country: 'Japan',
    name: 'Tokyo Drift Parkhaus',
    shortName: 'PARKHAUS',
    tag: '4 Parkdecks · Spiralrampen, Beton-Drifts & Express-Cut',
    elevBadge: '🅿️ ↕ 25m',
    accentColor: '#facc15',
    theme: 'garage',
    halfWidth: 7.8,
    curbWidth: 1.15,
    runoffWidth: 2.0,
    wallOffset: 10.0,
    offroadSurface: 'curb',
    offroadDrag: 0.84,
    offroadGrip: 0.80,
    startPoint: [34, 106],
    controlPoints: [
      // DECK 1 (Erdgeschoss, y = 0m) – Main Parking Deck & Underground Tuner Pit Lane
      [-146, 106, 0],
      [-46, 106, 0],
      [48, 106, 0],
      [146, 106, 0],
      // SPIRAL RAMP 1 -> DECK 2 (+9m)
      [196, 100, 1.2],
      [230, 68, 5.2],
      [226, 18, 9.0],
      // DECK 2 – Enge Beton-Haarnadel & Switchback-Rampe hoch zu Deck 3 (+16m)
      [168, 10, 9.6],
      [108, 14, 10.4],
      [96, -28, 12.8],
      [158, -50, 15.5],
      [218, -70, 18.4],
      // SPIRAL RAMP 2 -> ROOFTOP DECK 4 (+25m Shibuya Dach-Arena!)
      [206, -120, 22.8],
      [126, -142, 25.0],
      [28, -144, 25.2],
      [-72, -142, 23.6],
      [-160, -126, 20.0],
      // WEST SPIRAL ABFAHRT – Steile Drift-Switchbacks zurück auf Deck 1!
      [-224, -92, 16.0],
      [-236, -34, 11.4],
      [-182, -14, 8.4],
      [-226, 38, 3.8],
      [-208, 90, 0.8],
      [-178, 105, 0]
    ],
    branches: [
      {
        id: 'spiral_express',
        label: '🌀 SPIRAL-RAMPE',
        color: '#94a3b8',
        halfWidth: 6.0,
        curbWidth: 0.95,
        wallOffset: 8.8,
        startU: 0.45,
        endU: 0.68,
        side: -1,
        midPoints: [
          [32, -104, 21.8],
          [-44, -68, 17.5],
          [-134, -92, 14.8],
          [-194, -56, 13.0]
        ]
      }
    ],
    pitControlPoints: makeStraightPitPoints(106, 7.8, 144),
    pitHalfWidth: 3.3,
    pitApronWidth: 5.8,
    env: {
      skyColor: 0x090e1c,
      fogColor: 0x111a30,
      groundColor: 0x1e2534,
      asphaltColor: '#434b57',
      curbA: '#facc15',
      curbB: '#18181b',
      runoffColor: 0x2c3442,
      gravelColor: 0x3b4454,
      wallColorA: 0xfacc15,
      wallColorB: 0x18181b
    }
  },

  // 3. ALPEN-PASS SPLIT GP (Schweiz – 2 taktische Abzweigungen!)
  {
    id: 'alps_split',
    flag: '🇨🇭',
    country: 'Schweiz',
    name: 'Alpen-Pass Split',
    shortName: 'ALPEN SPLIT',
    tag: '2 Abzweigungen · Berg-Abkürzung & See-Gabelung',
    elevBadge: '↕ 24m',
    accentColor: '#38bdf8',
    theme: 'classic',
    halfWidth: 8.8,
    curbWidth: 1.4,
    runoffWidth: 11.0,
    wallOffset: 20.5,
    offroadSurface: 'grass',
    offroadDrag: 0.56,
    offroadGrip: 0.52,
    startPoint: [36, 112],
    controlPoints: [
      [-154, 112, 0],
      [-52, 112, 0],
      [52, 112, 0],
      [158, 112, 0],
      // Wide sweeping East Alpine Climb
      [234, 102, 2.5],
      [272, 42, 11.5],
      [266, -34, 18.5],
      [212, -108, 22.0],
      // Outer North Alpine Ridge (fast & wide!)
      [126, -142, 23.0],
      [26, -144, 19.5],
      [-74, -138, 14.5],
      [-168, -124, 9.0],
      // Wide West Lakeside Sweep
      [-248, -82, 2.2],
      [-274, -10, -1.5],
      [-258, 62, -0.8],
      [-214, 106, 0]
    ],
    branches: [
      {
        id: 'gipfel_pass',
        label: '⛰️ GIPFEL-CUT',
        color: '#94a3b8',
        halfWidth: 6.3,
        curbWidth: 1.15,
        wallOffset: 11.5,
        startU: 0.20,
        endU: 0.50,
        side: -1,
        midPoints: [
          [210, -24, 15.8],
          [122, -62, 16.5],
          [32, -90, 17.2]
        ]
      },
      {
        id: 'ufer_route',
        label: '🌊 UFER-CUT',
        color: '#94a3b8',
        halfWidth: 6.5,
        curbWidth: 1.15,
        wallOffset: 11.8,
        startU: 0.56,
        endU: 0.80,
        side: -1,
        midPoints: [
          [-168, -76, 6.0],
          [-192, -12, 2.2],
          [-202, 46, 0.5]
        ]
      }
    ],
    pitControlPoints: makeStraightPitPoints(112, 8.8, 154),
    pitHalfWidth: 3.5,
    pitApronWidth: 6.2,
    env: {
      skyColor: 0x70b8ee,
      fogColor: 0x98ccf2,
      groundColor: 0x438a3b,
      asphaltColor: '#383d46',
      curbA: '#e52521',
      curbB: '#ffffff',
      runoffColor: 0x2a69b8,
      gravelColor: 0xcbb994,
      wallColorA: 0xe52521,
      wallColorB: 0xf8fafc
    }
  },

  // 3. NEO-TOKYO SPLIT NIGHT (Japan – Flutlicht-Stadtkurs mit 2 Abzweigungen!)
  {
    id: 'tokyo_split',
    flag: '🇯🇵',
    country: 'Japan',
    name: 'Neo-Tokyo Split',
    shortName: 'NEO-TOKYO',
    tag: '2 Abzweigungen · Enge Stadt-Abkürzungen bei Nacht',
    elevBadge: '🌙 NACHT',
    accentColor: '#c084fc',
    theme: 'night',
    halfWidth: 7.8,
    curbWidth: 1.2,
    runoffWidth: 1.8,
    wallOffset: 10.2,
    offroadSurface: 'curb',
    offroadDrag: 0.82,
    offroadGrip: 0.78,
    startPoint: [36, 104],
    controlPoints: [
      [-148, 104, 0],
      [-48, 104, 0],
      [50, 104, 0],
      [148, 104, 0],
      // East Neon Expressway
      [212, 98, 0.8],
      [234, 52, 2.0],
      [234, -26, 2.4],
      [204, -88, 1.8],
      // Outer Bayfront Boulevard
      [124, -118, 1.2],
      [24, -122, 1.0],
      [-76, -118, 1.4],
      [-168, -104, 2.0],
      // West Stadium Highway Loop
      [-228, -64, 2.0],
      [-236, 4, 1.4],
      [-224, 68, 0.6],
      [-192, 100, 0]
    ],
    branches: [
      {
        id: 'shibuya_cut',
        label: '🌃 EXPRESS-CUT',
        color: '#94a3b8',
        halfWidth: 5.9,
        curbWidth: 1.05,
        wallOffset: 8.6,
        startU: 0.20,
        endU: 0.50,
        side: -1,
        midPoints: [
          [182, -18, 2.0],
          [108, -48, 1.6],
          [28, -76, 1.4]
        ]
      },
      {
        id: 'bay_bypass',
        label: '⚡ BAY-CUT',
        color: '#94a3b8',
        halfWidth: 6.0,
        curbWidth: 1.05,
        wallOffset: 8.8,
        startU: 0.56,
        endU: 0.80,
        side: -1,
        midPoints: [
          [-154, -64, 1.8],
          [-174, -8, 1.4],
          [-180, 44, 0.8]
        ]
      }
    ],
    pitControlPoints: makeStraightPitPoints(104, 7.8, 148),
    pitHalfWidth: 3.3,
    pitApronWidth: 5.8,
    env: {
      skyColor: 0x080f24,
      fogColor: 0x101c3a,
      groundColor: 0x1c2436,
      asphaltColor: '#252b38',
      curbA: '#ec4899',
      curbB: '#38bdf8',
      runoffColor: 0x1e293b,
      gravelColor: 0x334155,
      wallColorA: 0x38bdf8,
      wallColorB: 0xf8fafc
    }
  },

  // 4. CANYON CROSSROADS (USA – Wüsten-Canyon mit 2 taktischen Splits!)
  {
    id: 'canyon_split',
    flag: '🇺🇸',
    country: 'USA',
    name: 'Canyon Crossroads',
    shortName: 'CANYON SPLIT',
    tag: '2 Abzweigungen · Mesa-Schlucht & Dünen-Loop',
    elevBadge: '↕ 22m',
    accentColor: '#f59e0b',
    theme: 'dune',
    halfWidth: 9.6,
    curbWidth: 1.45,
    runoffWidth: 13.0,
    wallOffset: 23.0,
    offroadSurface: 'sand',
    offroadDrag: 0.54,
    offroadGrip: 0.48,
    startPoint: [40, 114],
    controlPoints: [
      [-160, 114, 0],
      [-54, 114, 0],
      [54, 114, 0],
      [162, 114, 0],
      // Sweeping Red-Rock Mesa Rim
      [244, 104, 3.0],
      [284, 44, 11.2],
      [276, -38, 17.5],
      [220, -110, 19.2],
      [130, -138, 15.8],
      [28, -138, 9.5],
      [-78, -136, 3.5],
      [-178, -120, 1.5],
      // Wide Western Canyon Bank
      [-258, -76, 6.2],
      [-284, -4, 10.0],
      [-264, 68, 4.8],
      [-216, 108, 0.8]
    ],
    branches: [
      {
        id: 'mesa_canyon',
        label: '🏜️ MESA-PASS',
        color: '#94a3b8',
        halfWidth: 6.5,
        curbWidth: 1.2,
        wallOffset: 12.2,
        startU: 0.20,
        endU: 0.50,
        side: -1,
        midPoints: [
          [218, -24, 14.0],
          [128, -60, 11.2],
          [32, -88, 7.8]
        ]
      },
      {
        id: 'dune_bypass',
        label: '⚡ DÜNEN-CUT',
        color: '#94a3b8',
        halfWidth: 6.7,
        curbWidth: 1.2,
        wallOffset: 12.5,
        startU: 0.56,
        endU: 0.80,
        side: -1,
        midPoints: [
          [-174, -76, 3.0],
          [-198, -10, 5.2],
          [-208, 48, 3.5]
        ]
      }
    ],
    pitControlPoints: makeStraightPitPoints(114, 9.6, 160),
    pitHalfWidth: 3.6,
    pitApronWidth: 6.4,
    env: {
      skyColor: 0xf4c37e,
      fogColor: 0xf3cf96,
      groundColor: 0xe3ba77,
      asphaltColor: '#373a40',
      curbA: '#ff7a18',
      curbB: '#ffffff',
      runoffColor: 0xd7a860,
      gravelColor: 0xd9a75f,
      wallColorA: 0xff7a18,
      wallColorB: 0xffffff
    }
  }
];

const builtTrackCache = new Map();

export function buildTrack(trackId) {
  if (builtTrackCache.has(trackId)) {
    return builtTrackCache.get(trackId);
  }
  const def = TRACK_DEFS.find((t) => t.id === trackId) || TRACK_DEFS[0];

  // Widen all roads gently (+1.6u halfWidth = +3.2u total width) for cleaner side-by-side racing & drifting!
  const widthBoost = 1.6;
  const halfWidth = def.halfWidth + widthBoost;
  const isTightWallTheme =
    def.theme === 'harbor' || def.theme === 'night' || def.theme === 'garage' || !!def.isMountainPass;
  // Uniform, generous barrier clearance past outer curb (plus outer-corner asphalt flare for sweeping drifts!)
  const uniformCornerGap = isTightWallTheme ? 2.9 : 4.1;
  const wallOffset = halfWidth + def.curbWidth + uniformCornerGap;
  const runoffWidth = Math.max(def.runoffWidth || 6.0, uniformCornerGap + 3.2);

  // Ensure spline minimum turn radius comfortably supports the uniform barrier offset without pinching corners!
  const minTurnRadius = Math.max(halfWidth + def.curbWidth + 7.5, wallOffset + 5.6);
  const sampleCount = def.sampleCount || SAMPLE_COUNT;
  const { samples: rawSamples, totalLength } = sampleClosedSpline(def.controlPoints, sampleCount, minTurnRadius);
  const samples = alignStartIndex(rawSamples, totalLength, def.startPoint[0], def.startPoint[1]);

  // Shift pit control points outward by the exact road widening so Pit Lane & Pit Wall stay 1:1 aligned!
  const shiftedPitPts = def.pitControlPoints.map(([px, pz]) => [px, pz - widthBoost]);
  const pit = sampleOpenSpline(shiftedPitPts, PIT_SAMPLE_COUNT);
  const pitBoxes = buildPitBoxes(pit.samples);

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  let hasElevation = false;
  for (const p of samples) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
    if (Math.abs(p.y || 0) > 0.05) hasElevation = true;
  }
  // Include pit complex & team garages inside track bounds so water/ridges NEVER clip garages on CW circuits!
  for (const b of pitBoxes) {
    if (b.garageX - 10 < minX) minX = b.garageX - 10;
    if (b.garageX + 10 > maxX) maxX = b.garageX + 10;
    if (b.garageZ - 6 < minZ) minZ = b.garageZ - 6;
    if (b.fastZ + 6 > maxZ) maxZ = b.fastZ + 6;
  }

  const pitStartPt = pit.samples[0];
  const pitEndPt = pit.samples[pit.samples.length - 1];
  const pitEntrySampleIdx = findNearestSampleIndex(samples, pitStartPt.x, pitStartPt.z);
  const pitExitSampleIdx = findNearestSampleIndex(samples, pitEndPt.x, pitEndPt.z);

  const checkpoints = [0.16, 0.33, 0.50, 0.67, 0.84];

  const track = {
    ...def,
    halfWidth,
    wallOffset,
    runoffWidth,
    pitControlPoints: shiftedPitPts,
    hasElevation,
    samples,
    sampleCount: samples.length,
    totalLength,
    pitSamples: pit.samples,
    pitLength: pit.totalLength,
    pitBoxes,
    pitEntrySampleIdx,
    pitExitSampleIdx,
    pitEntryU: samples[pitEntrySampleIdx].u,
    pitExitU: samples[pitExitSampleIdx].u,
    pitCenterPoint: pit.samples[Math.floor(pit.samples.length * 0.5)],
    checkpoints,
    branches: [],
    bounds: { minX, maxX, minZ, maxZ, width: maxX - minX, height: maxZ - minZ },
    sceneryBounds: {},
    barriers: [],
    obstacles: [],
    sceneryObstacles: []
  };

  // Attach smooth, widened outer-corner asphalt & 1:1 physics-synced non-folding barrier offsets!
  const pitGuard = {
    minX: pit.samples[0].x,
    maxX: pit.samples[pit.samples.length - 1].x,
    z: track.pitCenterPoint.z
  };
  attachBarrierOffsets(track.samples, true, track.halfWidth, track.curbWidth, uniformCornerGap, 2.0, pitGuard, true);

  if (Array.isArray(def.branches) && def.branches.length > 0) {
    track.branches = buildTrackBranches(track, def.branches);
    for (const br of track.branches) {
      const brGap = Math.max(2.0, br.wallOffset - (br.halfWidth + br.curbWidth));
      attachBarrierOffsets(br.samples, false, br.halfWidth, br.curbWidth, brGap, 1.8, null, false);
      for (const p of br.samples) {
        if (p.x < track.bounds.minX) track.bounds.minX = p.x;
        if (p.x > track.bounds.maxX) track.bounds.maxX = p.x;
        if (p.z < track.bounds.minZ) track.bounds.minZ = p.z;
        if (p.z > track.bounds.maxZ) track.bounds.maxZ = p.z;
        if (Math.abs(p.y || 0) > 0.05) track.hasElevation = true;
      }
    }
    track.bounds.width = track.bounds.maxX - track.bounds.minX;
    track.bounds.height = track.bounds.maxZ - track.bounds.minZ;
  }

  // Dynamic biome scenery anchors computed strictly outside track & pit bounds -> ZERO water/lake/quay road clips!
  track.sceneryBounds = {
    waterNorthZ: track.bounds.minZ - 18,
    waterSouthZ: track.bounds.maxZ + 20,
    waterEastX: track.bounds.maxX + 24,
    westRidgeX: track.bounds.minX - 24,
    oasisX: -75,
    oasisZ: track.bounds.minZ - 48,
    lakeX: track.bounds.minX - 72,
    lakeZ: -18
  };

  populateTrackObstacles(track);
  buildObstacleGrid(track);
  builtTrackCache.set(trackId, track);
  return track;
}

/**
 * Builds smooth 3D alternate routes ("Abzweigungen") anchored tangentially to the main track at startU -> endU
 */
function buildTrackBranches(track, branchDefs) {
  const built = [];
  for (const bdRaw of branchDefs) {
    // Keep alternate shortcut roads noticeably narrower & more technical than the wide main GP line
    const brHalfWidth = bdRaw.halfWidth + 0.35;
    const brCurb = bdRaw.curbWidth || 1.0;
    const bd = {
      ...bdRaw,
      halfWidth: brHalfWidth,
      curbWidth: brCurb,
      wallOffset: brHalfWidth + brCurb + 2.2
    };
    const startS = bd.startU * track.totalLength;
    const endS = bd.endU * track.totalLength;
    const sStart = sampleTrackAtS(track, startS);
    const sEnd = sampleTrackAtS(track, endS);
    const sLeadInRef = sampleTrackAtS(track, startS + 20);
    const sLeadOutRef = sampleTrackAtS(track, endS - 20);
    const side = bd.side || -1;

    // Tangential peel-off & merge-in guide points using the EXACT sloped main-track height 20u ahead/behind!
    const leadIn = [
      sStart.x + sStart.tx * 20 + sStart.nx * side * (track.halfWidth * 0.45),
      sStart.z + sStart.tz * 20 + sStart.nz * side * (track.halfWidth * 0.45),
      sLeadInRef.y
    ];
    const leadOut = [
      sEnd.x - sEnd.tx * 20 + sEnd.nx * side * (track.halfWidth * 0.45),
      sEnd.z - sEnd.tz * 20 + sEnd.nz * side * (track.halfWidth * 0.45),
      sLeadOutRef.y
    ];

    const ctrlPts = [
      [sStart.x, sStart.z, sStart.y],
      leadIn,
      ...bd.midPoints,
      leadOut,
      [sEnd.x, sEnd.z, sEnd.y]
    ];

    const { samples, totalLength } = sampleOpenSpline3D(ctrlPts, BRANCH_SAMPLE_COUNT);
    const mainSpanU = ((bd.endU - bd.startU) + 1) % 1;
    const mainSpanLen = mainSpanU * track.totalLength;

    // Coplanar Y-junction lock: weld branch centerline AND left/right ribbon edges directly onto the
    // exact sloped main-road elevation wherever the two roads overlap -> ZERO step, ZERO lip, ZERO drop!
    const fullLockDist = track.halfWidth + bd.halfWidth + 0.8;
    const blendOutDist = fullLockDist + 16.0;
    const edgeFullLock = track.halfWidth + track.curbWidth + 0.6;
    const edgeBlendOut = edgeFullLock + 12.0;

    const matchMainYAt = (px, pz, fallbackY, fullR, blendR) => {
      const mIdx = findNearestSampleIndex(track.samples, px, pz, -1);
      const ms = track.samples[mIdx];
      const dx = px - ms.x;
      const dz = pz - ms.z;
      const along = dx * ms.tx + dz * ms.tz;
      const mExact = sampleTrackAtS(track, ms.s + along);
      const dist = Math.hypot(px - mExact.x, pz - mExact.z);
      if (dist >= blendR) return { y: fallbackY, dist };
      const t = Math.max(0, Math.min(1, (dist - fullR) / (blendR - fullR)));
      const w = 1 - t * t * (3 - 2 * t);
      return { y: fallbackY * (1 - w) + mExact.y * w, dist };
    };

    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      p.mainU = (bd.startU + p.u * mainSpanU) % 1;
      const cMatch = matchMainYAt(p.x, p.z, p.y, fullLockDist, blendOutDist);
      p.distToMain = cMatch.dist;
      p.y = cMatch.y;

      const lx = p.x - p.nx * bd.halfWidth;
      const lz = p.z - p.nz * bd.halfWidth;
      const rx = p.x + p.nx * bd.halfWidth;
      const rz = p.z + p.nz * bd.halfWidth;
      p.yLeft = matchMainYAt(lx, lz, p.y, edgeFullLock, edgeBlendOut).y;
      p.yRight = matchMainYAt(rx, rz, p.y, edgeFullLock, edgeBlendOut).y;
    }

    // Recompute smooth branch slopes after Y-junction elevation welding
    const segStep = totalLength / Math.max(1, samples.length - 1);
    for (let i = 0; i < samples.length; i++) {
      const prev = samples[Math.max(0, i - 1)];
      const next = samples[Math.min(samples.length - 1, i + 1)];
      const span = Math.max(1, Math.min(samples.length - 1, i + 1) - Math.max(0, i - 1)) * segStep;
      samples[i].slope = (next.y - prev.y) / span;
    }

    // Find the clean divider island nose well clear of both roads so entering a shortcut NEVER snags!
    let forkNoseSample = null;
    for (let i = 4; i < samples.length * 0.45; i++) {
      if (samples[i].distToMain >= track.halfWidth + bd.halfWidth + 5.8) {
        forkNoseSample = samples[i];
        break;
      }
    }

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const padAABB = bd.wallOffset + 8;

    built.push({
      ...bd,
      samples,
      totalLength,
      mainSpanLen,
      lengthDelta: totalLength - mainSpanLen,
      forkPoint: sStart,
      mergePoint: sEnd,
      forkNoseSample,
      aabbMinX: minX - padAABB,
      aabbMaxX: maxX + padAABB,
      aabbMinZ: minZ - padAABB,
      aabbMaxZ: maxZ + padAABB
    });
  }
  return built;
}

export function sampleBranchAtS(branch, s) {
  const clamped = Math.max(0, Math.min(branch.totalLength, s));
  const count = branch.samples.length;
  const f = (clamped / branch.totalLength) * (count - 1);
  const i0 = Math.min(count - 2, Math.floor(f));
  const i1 = i0 + 1;
  const frac = f - i0;
  const a = branch.samples[i0];
  const b = branch.samples[i1];
  const tx = a.tx + (b.tx - a.tx) * frac;
  const tz = a.tz + (b.tz - a.tz) * frac;
  const tLen = Math.hypot(tx, tz) || 1;
  const utx = tx / tLen;
  const utz = tz / tLen;
  return {
    x: a.x + (b.x - a.x) * frac,
    y: a.y + (b.y - a.y) * frac,
    z: a.z + (b.z - a.z) * frac,
    tx: utx,
    tz: utz,
    nx: -utz,
    nz: utx,
    slope: a.slope + (b.slope - a.slope) * frac,
    curvature: a.curvature + (b.curvature - a.curvature) * frac,
    s: clamped,
    u: clamped / branch.totalLength,
    mainU: a.mainU + (b.mainU - a.mainU) * frac
  };
}

export function queryBranch(branch, x, z) {
  let bestIdx = 0;
  let bestD2 = Infinity;
  const pts = branch.samples;
  for (let i = 0; i < pts.length; i++) {
    const dx = x - pts[i].x;
    const dz = z - pts[i].z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestIdx = i;
    }
  }
  const s0 = pts[bestIdx];
  const dx = x - s0.x;
  const dz = z - s0.z;
  const lateral = dx * s0.nx + dz * s0.nz;
  return {
    branch,
    index: bestIdx,
    sample: s0,
    lateral,
    absLat: Math.abs(lateral),
    dist: Math.sqrt(bestD2)
  };
}

function isNearTrackSamples(track, x, z, minClearance) {
  const c2 = minClearance * minClearance;
  for (let i = 0; i < track.samples.length; i += 4) {
    const s = track.samples[i];
    const dx = x - s.x;
    const dz = z - s.z;
    if (dx * dx + dz * dz < c2) return true;
  }
  return false;
}

function populateTrackObstacles(track) {
  const obs = track.obstacles;

  // 1. Solid Concrete Pit Wall separating main straight & F1 pit lane
  const wallStart = track.pitSamples[20];
  const wallEnd = track.pitSamples[track.pitSamples.length - 21];
  const wallLen = Math.hypot(wallEnd.x - wallStart.x, wallEnd.z - wallStart.z);
  const wallMidX = (wallStart.x + wallEnd.x) * 0.5;
  const wallMidZ = (wallStart.z + wallEnd.z) * 0.5 + track.pitHalfWidth + 0.95;
  track.pitWallSpec = { x: wallMidX, z: wallMidZ, len: wallLen, thickness: 0.9 };
  obs.push({
    type: 'box',
    kind: 'pitwall',
    x: wallMidX,
    z: wallMidZ,
    hx: wallLen * 0.5,
    hz: 0.68,
    rotY: 0
  });

  // Solid F1 Pit-Entry & Pit-Exit Bollards capping the ends of the Pit Wall
  obs.push({ type: 'circle', kind: 'bollard', x: wallStart.x, z: wallMidZ, r: 0.78 });
  obs.push({ type: 'circle', kind: 'bollard', x: wallEnd.x, z: wallMidZ, r: 0.78 });

  // Solid Branch Fork Divider Island Bollards (so cars NEVER drive through the glowing fork splitter marker!)
  if (track.branches && track.branches.length > 0) {
    for (const br of track.branches) {
      if (!br.forkNoseSample) continue;
      const ns = br.forkNoseSample;
      const noseSide = -(br.side || -1);
      const nx = ns.x + ns.nx * noseSide * (br.halfWidth + br.curbWidth + 2.4);
      const nz = ns.z + ns.nz * noseSide * (br.halfWidth + br.curbWidth + 2.4);
      obs.push({ type: 'circle', kind: 'bollard', x: nx, z: nz, r: 0.80 });
    }
  }

  // 2. 8 Solid Team Pit Garages (north wall of pit complex)
  for (const box of track.pitBoxes) {
    obs.push({
      type: 'box',
      kind: 'garage',
      x: box.garageX,
      z: box.garageZ,
      hx: 7.6,
      hz: 3.2,
      rotY: 0
    });
  }

  // 3. Solid Start/Finish North Tower & South Bollard
  const s0 = track.samples[0];
  const towerOffset = track.halfWidth + track.curbWidth + 2.4;
  obs.push({
    type: 'circle',
    kind: 'tower',
    x: s0.x - s0.nx * towerOffset,
    z: s0.z - s0.nz * towerOffset,
    r: 0.85
  });
  obs.push({
    type: 'circle',
    kind: 'bollard',
    x: s0.x + s0.nx * towerOffset,
    z: s0.z + s0.nz * towerOffset,
    r: 0.75
  });

  // 4. Continuous Trackside Guardrail reference points
  const n = track.samples.length;
  const step = 4;
  const pitMinX = track.pitSamples[0].x - 18;
  const pitMaxX = track.pitSamples[track.pitSamples.length - 1].x + 18;
  for (let i = 0; i < n; i += step) {
    const s = track.samples[i];
    for (const side of [-1, 1]) {
      const dist = track.wallOffset + 0.55;
      const bx = s.x + s.nx * side * dist;
      const bz = s.z + s.nz * side * dist;
      if (side === -1 && Math.abs(bz - track.pitCenterPoint.z) < 25 && bx > pitMinX && bx < pitMaxX) {
        continue;
      }
      if (isNearTrackSamples(track, bx, bz, track.halfWidth + 2.5)) continue;
      const rotY = Math.atan2(s.tx, s.tz);
      const alt = ((i / step) | 0) % 2 === 0;
      track.barriers.push({ x: bx, y: s.y, z: bz, rotY, slope: s.slope || 0, alt });
    }
  }
}

/**
 * Continuous 3D landscape heightfield matching track elevation smoothly + sightline-capped southern foreground!
 */
export function getTerrainHeight(track, x, z) {
  // Multi-deck Tokyo Drift Parking Garage sits on a flat urban foundation (zero terrain cutting through ramps!)
  if (track.theme === 'garage') return -1.6;

  const samples = track.samples;
  const n = samples.length;
  const flatRadius = track.wallOffset + 3.5;
  let bestIdx = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < n; i += 4) {
    const dx = x - samples[i].x;
    const dz = z - samples[i].z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestIdx = i;
    }
  }
  for (let off = -4; off <= 4; off++) {
    const idx = (bestIdx + off + n) % n;
    const dx = x - samples[idx].x;
    const dz = z - samples[idx].z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestIdx = idx;
    }
  }
  let distTrack = Math.sqrt(bestD2);
  let trackY = samples[bestIdx].y;

  // Also conform terrain smoothly to every branching route ("Abzweigung")!
  if (track.branches && track.branches.length > 0) {
    for (const br of track.branches) {
      let brD2 = Infinity;
      let brY = trackY;
      for (let i = 0; i < br.samples.length; i += 2) {
        const bp = br.samples[i];
        const dx = x - bp.x;
        const dz = z - bp.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < brD2) {
          brD2 = d2;
          brY = bp.y;
        }
      }
      const brDist = Math.sqrt(brD2);
      if (brDist < distTrack) {
        distTrack = brDist;
        trackY = brY;
      }
    }
  }

  const pitZ = track.pitCenterPoint.z - 3;
  const pitMinX = track.pitSamples[0].x - 10;
  const pitMaxX = track.pitSamples[track.pitSamples.length - 1].x + 10;
  const cxPit = Math.max(pitMinX, Math.min(pitMaxX, x));
  const distPit = Math.hypot(x - cxPit, z - pitZ);

  let hill =
    Math.sin(x * 0.011 + z * 0.008) * 5.2 +
    Math.cos(x * 0.019 - z * 0.014) * 3.4 +
    Math.sin(x * 0.005) * Math.cos(z * 0.006) * 6.0;

  const th = track.theme;
  const sb = track.sceneryBounds || {};
  const northRidgeZ = track.bounds.minZ - 14;
  const southFlatZ = track.bounds.maxZ + 16;
  if (th === 'classic' || th === 'eifel' || th === 'sakura' || th === 'brazil') {
    if (z < northRidgeZ) hill += Math.min(38, (northRidgeZ - z) * 0.24);
    if (z > southFlatZ) hill = Math.min(hill, -1.5);
  } else if (th === 'park') {
    hill *= 0.45;
    if (z < northRidgeZ - 5) hill += Math.min(18, (northRidgeZ - 5 - z) * 0.12);
    if (z > southFlatZ) hill = Math.min(hill, -1.0);
  } else if (th === 'california') {
    if (z < northRidgeZ + 4) hill += Math.min(36, (northRidgeZ + 4 - z) * 0.24);
    if (z > southFlatZ) hill = Math.min(hill, -1.4);
  } else if (th === 'harbor' || th === 'night') {
    const wNorth = sb.waterNorthZ ?? -116;
    const wSouth = sb.waterSouthZ ?? 240;
    const wEast = sb.waterEastX ?? 240;
    const wWest = sb.westRidgeX ?? -220;
    if (track.harborSouth) {
      if (z > wSouth || x > wEast) hill = -3.8;
      else if (z < northRidgeZ) hill += Math.min(24, (northRidgeZ - z) * 0.18);
      else hill *= 0.35;
    } else {
      if (z < wNorth || x > wEast) hill = -3.8;
      else if (x < wWest) hill += Math.min(18, (wWest - x) * 0.12);
      else hill *= 0.35;
    }
  } else if (th === 'garage') {
    // Stepped flat urban concrete foundation beneath the parking structure (zero obstructing hills!)
    hill = -1.6;
  } else if (th === 'volcano') {
    // Sunken glowing magma caldera floor in the center-north + jagged obsidian volcanic rim outside!
    const calX = -85;
    const calZ = -175;
    const calDist = Math.hypot(x - calX, z - calZ);
    if (calDist < 72) {
      hill = -8.5 + (calDist / 72) * 5.0;
    } else if (z < northRidgeZ - 4) {
      hill += Math.min(44, (northRidgeZ - 4 - z) * 0.28);
    }
    if (z > southFlatZ + 6) hill = Math.min(hill, -1.8);
  } else if (th === 'arctic') {
    // Frozen turquoise glacier basin + towering polar ice cliffs to the north!
    const iceX = 40;
    const iceZ = northRidgeZ - 55;
    const iceDist = Math.hypot(x - iceX, z - iceZ);
    if (iceDist < 68) {
      hill = -5.8 + (iceDist / 68) * 3.0;
    } else if (z < northRidgeZ) {
      hill += Math.min(42, (northRidgeZ - z) * 0.27);
    }
    if (z > southFlatZ + 6) hill = Math.min(hill, -1.5);
  } else if (th === 'dune') {
    const ox = sb.oasisX ?? -75;
    const oz = sb.oasisZ ?? -168;
    const oasisDist = Math.hypot(x - ox, z - oz);
    if (oasisDist < 52) {
      hill = -5.5 + (oasisDist / 52) * 3.0;
    } else if (z < northRidgeZ - 6) {
      hill += Math.min(30, (northRidgeZ - 6 - z) * 0.19);
    }
    if (z > southFlatZ + 8) hill = Math.min(hill, -1.2);
  }

  const blendWidth = 42;
  let y;
  if (distTrack <= flatRadius) {
    y = trackY - 0.52;
  } else {
    const t = Math.min(1, (distTrack - flatRadius) / blendWidth);
    const smooth = t * t * (3 - 2 * t);
    y = (trackY - 0.52) * (1 - smooth) + hill * smooth;
  }

  if (distPit < 34) {
    const pt = Math.max(0, Math.min(1, (distPit - 15) / 19));
    const ps = pt * pt * (3 - 2 * pt);
    y = -0.52 * (1 - ps) + y * ps;
  }

  // Deep dramatic V-shaped Glacial Gorge carved straight underneath the High Alpine Arch Bridge!
  if (track.alpineGorge) {
    const g = track.alpineGorge;
    const gx = Math.abs(x - g.centerX) / g.halfSpanX;
    const gz = Math.abs(z - g.centerZ) / g.halfSpanZ;
    if (gx < 1.15 && gz < 1.15) {
      const fx = 1 - Math.min(1, Math.max(0, (gx - 0.15) / 1.0));
      const fz = 1 - Math.min(1, Math.max(0, (gz - 0.15) / 1.0));
      const sx = fx * fx * (3 - 2 * fx);
      const sz = fz * fz * (3 - 2 * fz);
      const carve = sx * sz;
      y = y * (1 - carve) + g.floorY * carve;
    }
  }

  // Dramatic extra alpine rise on the Two-Peak Pass northern skyline
  if (track.isMountainPass && z < northRidgeZ + 8) {
    y += Math.min(44, (northRidgeZ + 8 - z) * 0.34);
  }

  // Strict 3D camera sightline cap: southern foreground NEVER rises in front of main track OR any branch!
  for (let i = 0; i < n; i += 8) {
    const s = samples[i];
    const dz = z - s.z;
    if (dz > 4 && dz < 75 && Math.abs(x - s.x) < 28) {
      const maxSafeY = s.y - 0.65 + dz * 0.22;
      if (y > maxSafeY) y = maxSafeY;
    }
  }
  if (track.branches && track.branches.length > 0) {
    for (const br of track.branches) {
      for (let i = 0; i < br.samples.length; i += 4) {
        const s = br.samples[i];
        const dz = z - s.z;
        if (dz > 4 && dz < 75 && Math.abs(x - s.x) < 24) {
          const maxSafeY = s.y - 0.65 + dz * 0.22;
          if (y > maxSafeY) y = maxSafeY;
        }
      }
    }
  }

  return y;
}

export function findNearestSampleIndex(samples, x, z, hintIndex = -1, window = 34) {
  const n = samples.length;
  let bestIdx = 0;
  let bestD2 = Infinity;

  if (hintIndex >= 0 && hintIndex < n) {
    for (let offset = -window; offset <= window; offset++) {
      const idx = (hintIndex + offset + n) % n;
      const dx = x - samples[idx].x;
      const dz = z - samples[idx].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = idx;
      }
    }
    if (bestD2 < 28 * 28) {
      return bestIdx;
    }
  }

  for (let i = 0; i < n; i++) {
    const dx = x - samples[i].x;
    const dz = z - samples[i].z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function sampleTrackAtS(track, s) {
  const len = track.totalLength;
  const wrapped = ((s % len) + len) % len;
  const f = (wrapped / len) * track.sampleCount;
  const i0 = Math.floor(f) % track.sampleCount;
  const i1 = (i0 + 1) % track.sampleCount;
  const frac = f - Math.floor(f);
  const a = track.samples[i0];
  const b = track.samples[i1];
  const tx = a.tx + (b.tx - a.tx) * frac;
  const tz = a.tz + (b.tz - a.tz) * frac;
  const tLen = Math.hypot(tx, tz) || 1;
  const utx = tx / tLen;
  const utz = tz / tLen;
  return {
    x: a.x + (b.x - a.x) * frac,
    y: a.y + (b.y - a.y) * frac,
    z: a.z + (b.z - a.z) * frac,
    tx: utx,
    tz: utz,
    nx: -utz,
    nz: utx,
    slope: a.slope + (b.slope - a.slope) * frac,
    curvature: a.curvature + (b.curvature - a.curvature) * frac,
    s: wrapped,
    u: wrapped / len
  };
}

export function samplePitAtS(track, pitS) {
  const clamped = Math.max(0, Math.min(track.pitLength, pitS));
  const count = track.pitSamples.length;
  const f = (clamped / track.pitLength) * (count - 1);
  const i0 = Math.min(count - 2, Math.floor(f));
  const i1 = i0 + 1;
  const frac = f - i0;
  const a = track.pitSamples[i0];
  const b = track.pitSamples[i1];
  const tx = a.tx + (b.tx - a.tx) * frac;
  const tz = a.tz + (b.tz - a.tz) * frac;
  const tLen = Math.hypot(tx, tz) || 1;
  return {
    x: a.x + (b.x - a.x) * frac,
    z: a.z + (b.z - a.z) * frac,
    tx: tx / tLen,
    tz: tz / tLen,
    nx: -(tz / tLen),
    nz: tx / tLen,
    s: clamped,
    u: clamped / track.pitLength
  };
}

export function queryPitLane(track, x, z) {
  let bestIdx = 0;
  let bestD2 = Infinity;
  const pts = track.pitSamples;
  for (let i = 0; i < pts.length; i++) {
    const dx = x - pts[i].x;
    const dz = z - pts[i].z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestIdx = i;
    }
  }
  const p = pts[bestIdx];
  return {
    dist: Math.sqrt(bestD2),
    sample: p,
    index: bestIdx
  };
}

/**
 * Zero-allocation exact 3D triangle height of a rendered quad-ribbon (identical vertices to createRibbonGeometry!)
 */
function sampleRibbonMeshY(samples, closed, centerIdx, leftOff, rightOff, yOff, x, z) {
  const n = samples.length;
  const segCount = closed ? n : n - 1;
  const leftIsFn = typeof leftOff === 'function';
  const rightIsFn = typeof rightOff === 'function';
  let bestY = -Infinity;

  for (let off = -3; off <= 2; off++) {
    let i = centerIdx + off;
    if (closed) {
      i = ((i % n) + n) % n;
    } else if (i < 0 || i >= segCount) {
      continue;
    }
    const iNext = (i + 1) % n;
    const s0 = samples[i];
    const s1 = samples[iNext];

    let lo0 = leftIsFn ? leftOff(s0) : leftOff;
    let ro0 = rightIsFn ? rightOff(s0) : rightOff;
    const k0 = s0.smoothCurvature ?? s0.curvature ?? 0;
    if (k0 > 0.002) {
      const m = 0.72 / k0;
      if (ro0 > m) ro0 = Math.max(lo0 + 0.25, m);
    } else if (k0 < -0.002) {
      const m = -0.72 / k0;
      if (lo0 < -m) lo0 = Math.min(ro0 - 0.25, -m);
    }

    let lo1 = leftIsFn ? leftOff(s1) : leftOff;
    let ro1 = rightIsFn ? rightOff(s1) : rightOff;
    const k1 = s1.smoothCurvature ?? s1.curvature ?? 0;
    if (k1 > 0.002) {
      const m = 0.72 / k1;
      if (ro1 > m) ro1 = Math.max(lo1 + 0.25, m);
    } else if (k1 < -0.002) {
      const m = -0.72 / k1;
      if (lo1 < -m) lo1 = Math.min(ro1 - 0.25, -m);
    }

    const e0L = (s0.yLeft ?? s0.y ?? 0) + yOff;
    const e0R = (s0.yRight ?? s0.y ?? 0) + yOff;
    const e1L = (s1.yLeft ?? s1.y ?? 0) + yOff;
    const e1R = (s1.yRight ?? s1.y ?? 0) + yOff;

    const ax = s0.x + s0.nx * lo0, az = s0.z + s0.nz * lo0;
    const bx = s0.x + s0.nx * ro0, bz = s0.z + s0.nz * ro0;
    const cx = s1.x + s1.nx * lo1, cz = s1.z + s1.nz * lo1;
    const dx = s1.x + s1.nx * ro1, dz = s1.z + s1.nz * ro1;

    // Triangle 1: (a, b, c)
    let d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (d > 1e-8 || d < -1e-8) {
      const invD = 1 / d;
      const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) * invD;
      if (l1 >= -0.002) {
        const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) * invD;
        if (l2 >= -0.002 && 1 - l1 - l2 >= -0.002) {
          const y = l1 * e0L + l2 * e0R + (1 - l1 - l2) * e1L;
          if (y > bestY) bestY = y;
        }
      }
    }
    // Triangle 2: (b, d, c)
    d = (dz - cz) * (bx - cx) + (cx - dx) * (bz - cz);
    if (d > 1e-8 || d < -1e-8) {
      const invD = 1 / d;
      const l1 = ((dz - cz) * (x - cx) + (cx - dx) * (z - cz)) * invD;
      if (l1 >= -0.002) {
        const l2 = ((cz - bz) * (x - cx) + (bx - cx) * (z - cz)) * invD;
        if (l2 >= -0.002 && 1 - l1 - l2 >= -0.002) {
          const y = l1 * e0R + l2 * e1R + (1 - l1 - l2) * e1L;
          if (y > bestY) bestY = y;
        }
      }
    }
  }

  return bestY > -1e8 ? bestY : null;
}

/**
 * Ultra-fast zero-allocation 3D ground height lookup for a wheel/corner point (x, z).
 * Avoids full queryTrackSurface + getTerrainHeight loops -> eliminates per-frame GC micro-stutters!
 */
export function getFastSurfaceY(track, x, z, hintIndex = -1, activeBranch = null) {
  if (!track.hasElevation) return 0.05;
  const idx = findNearestSampleIndex(track.samples, x, z, hintIndex, 8);
  const s0 = track.samples[idx];
  let bestY = -Infinity;

  const mainY = sampleRibbonMeshY(track.samples, true, idx, -track.halfWidth, track.halfWidth, 0.05, x, z);
  if (mainY !== null && mainY > bestY) bestY = mainY;

  if (activeBranch) {
    const bq = queryBranch(activeBranch, x, z);
    const brY = sampleRibbonMeshY(activeBranch.samples, false, bq.index, -activeBranch.halfWidth, activeBranch.halfWidth, 0.042, x, z);
    if (brY !== null && brY > bestY) bestY = brY;
  }

  if (bestY > -1e8) return bestY;

  // Smooth linear elevation interpolation right along track centerline slope (zero allocations!)
  const along = (x - s0.x) * s0.tx + (z - s0.z) * s0.tz;
  return (s0.y || 0) + (s0.slope || 0) * along + 0.025;
}

export const OBSTACLE_GRID_CELL = 28;

/**
 * Builds an O(1) integer-keyed spatial hash grid over all track & scenery obstacles
 * -> Slashes resolveObstacleCollisions from 7,600 checks/tick to ~16 checks/tick with ZERO allocations!
 */
export function buildObstacleGrid(track) {
  const grid = new Map();
  const cell = OBSTACLE_GRID_CELL;
  const pad = 2.6; // carRadius (1.48) + generous safety margin

  const insertList = (list) => {
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
      const ob = list[i];
      const reach = (ob.type === 'circle' ? ob.r : Math.hypot(ob.hx, ob.hz)) + pad;
      const minCx = Math.floor((ob.x - reach) / cell);
      const maxCx = Math.floor((ob.x + reach) / cell);
      const minCz = Math.floor((ob.z - reach) / cell);
      const maxCz = Math.floor((ob.z + reach) / cell);
      for (let cx = minCx; cx <= maxCx; cx++) {
        const xShift = (cx + 512) << 12;
        for (let cz = minCz; cz <= maxCz; cz++) {
          const key = xShift | ((cz + 512) & 0xfff);
          let bucket = grid.get(key);
          if (!bucket) {
            bucket = [];
            grid.set(key, bucket);
          }
          bucket.push(ob);
        }
      }
    }
  };

  insertList(track.obstacles);
  insertList(track.sceneryObstacles);
  track.obstacleGrid = grid;
}

export function queryTrackSurface(track, x, z, hintIndex = -1, fastWindow = 34, needSurfaceY = true) {
  const idx = findNearestSampleIndex(track.samples, x, z, hintIndex, fastWindow);
  const s0 = track.samples[idx];
  const dx = x - s0.x;
  const dz = z - s0.z;
  const lateral = dx * s0.nx + dz * s0.nz;
  const absLat = Math.abs(lateral);
  const along = dx * s0.tx + dz * s0.tz;
  const exactMainS = ((s0.s + along) % track.totalLength + track.totalLength) % track.totalLength;
  const exactMainPt = sampleTrackAtS(track, exactMainS);

  const localHalf = lateral >= 0 ? (s0.halfPos ?? track.halfWidth) : (s0.halfNeg ?? track.halfWidth);

  // Only perform exact 3D triangle ribbon height lookup when track has elevation AND caller needs surfaceY!
  let highestMainMeshY = -Infinity;
  let mainExactRoadY = exactMainPt.y + 0.05;
  let mainExactCurbY = exactMainPt.y + 0.025;
  if (needSurfaceY && track.hasElevation) {
    const roadLoFn = (s) => -(s.halfNeg ?? track.halfWidth);
    const roadRoFn = (s) => s.halfPos ?? track.halfWidth;
    const mainMeshAsphY =
      absLat <= localHalf + 0.8
        ? sampleRibbonMeshY(track.samples, true, idx, roadLoFn, roadRoFn, 0.05, x, z)
        : null;
    const mainMeshCurbY =
      mainMeshAsphY === null && absLat <= localHalf + track.curbWidth + 0.8
        ? Math.max(
            sampleRibbonMeshY(track.samples, true, idx, (s) => -((s.halfNeg ?? track.halfWidth) + track.curbWidth), (s) => -(s.halfNeg ?? track.halfWidth) + 0.15, 0.025, x, z) ?? -Infinity,
            sampleRibbonMeshY(track.samples, true, idx, (s) => (s.halfPos ?? track.halfWidth) - 0.15, (s) => (s.halfPos ?? track.halfWidth) + track.curbWidth, 0.025, x, z) ?? -Infinity
          )
        : -Infinity;
    highestMainMeshY = Math.max(mainMeshAsphY ?? -Infinity, mainMeshCurbY);
    if (mainMeshAsphY !== null) mainExactRoadY = mainMeshAsphY;
    if (mainMeshCurbY > -1e8) mainExactCurbY = mainMeshCurbY;
  }

  const pitInBox =
    x > track.pitSamples[0].x - 16 &&
    x < track.pitSamples[track.pitSamples.length - 1].x + 16 &&
    Math.abs(z - track.pitCenterPoint.z) < 28;
  const pitInfo = pitInBox ? queryPitLane(track, x, z) : (track._emptyPitInfo || (track._emptyPitInfo = { dist: 999, sample: track.pitSamples[0], index: 0 }));
  const onPitRoad = pitInBox && pitInfo.dist <= track.pitHalfWidth + track.pitApronWidth * 0.65;

  // CRITICAL: Pit corridor opening ONLY applies inside pitInBox (matching both X AND Z of Pit Lane!),
  // so distant corners sharing the same X range stay 100% sealed against their 3D guardrails!
  const inPitCorridor =
    pitInBox &&
    x > track.pitSamples[0].x - 14 &&
    x < track.pitSamples[track.pitSamples.length - 1].x + 14;
  const sideWallOff = lateral >= 0 ? (s0.wallOffPos ?? track.wallOffset) : (s0.wallOffNeg ?? track.wallOffset);
  // 1:1 flush contact against visual 3D barrier inner face at sideWallOff (car radius = 1.48u)
  const mainWallLimit =
    lateral < 0 && inPitCorridor
      ? Math.max(sideWallOff - 1.48, Math.abs(track.samples[0].z - (track.pitCenterPoint.z - 10)))
      : sideWallOff - 1.48;

  // Check if car is driving on one of this circuit's alternate branching routes (O(1) AABB fast-reject!)
  let activeBranch = null;
  let branchQuery = null;
  let inAnyBranchCorridor = false;
  let highestBranchMeshY = -Infinity;

  if (!onPitRoad && track.branches && track.branches.length > 0) {
    let bestBranchMargin = absLat - track.halfWidth;
    for (let bi = 0; bi < track.branches.length; bi++) {
      const br = track.branches[bi];
      if (x < br.aabbMinX || x > br.aabbMaxX || z < br.aabbMinZ || z > br.aabbMaxZ) continue;
      const bq = queryBranch(br, x, z);
      const bSideOff = bq.lateral >= 0 ? (bq.sample.wallOffPos ?? br.wallOffset) : (bq.sample.wallOffNeg ?? br.wallOffset);
      const bWallLim = bSideOff - 1.35;
      const withinEndCaps = bq.dist <= br.wallOffset + 2.5;
      if (withinEndCaps && bq.absLat <= bWallLim) {
        inAnyBranchCorridor = true;
      }
      if (needSurfaceY && track.hasElevation && withinEndCaps && bq.absLat <= br.halfWidth + br.curbWidth + 0.35) {
        const bmY = sampleRibbonMeshY(br.samples, false, bq.index, -br.halfWidth, br.halfWidth, 0.042, x, z);
        if (bmY !== null && bmY > highestBranchMeshY) highestBranchMeshY = bmY;
      }
      const bMargin = bq.absLat - br.halfWidth;
      if (withinEndCaps && bq.index >= 2 && bq.index <= br.samples.length - 3 && bMargin < bestBranchMargin) {
        bestBranchMargin = bMargin;
        activeBranch = br;
        branchQuery = bq;
      }
    }
  }

  const computeOffroadSurface = (sample, lat) => {
    if (track.theme === 'classic' || track.theme === 'eifel' || track.theme === 'park' || track.theme === 'sakura' || track.theme === 'brazil') {
      const isOutsideCorner = Math.abs(sample.curvature) > 0.011 && lat * sample.curvature < 0;
      return isOutsideCorner ? 'gravel' : 'grass';
    }
    if (track.theme === 'volcano' || track.theme === 'arctic') return 'gravel';
    if (track.theme === 'dune' || track.theme === 'california') return 'sand';
    return 'curb';
  };

  let surface = 'asphalt';
  let activeSample = exactMainPt;
  let activeLateral = lateral;
  let surfaceY = mainExactRoadY;
  let wallHit = false;
  let wallPenetration = 0;
  let wallNx = 0;
  let wallNz = 0;

  // Smooth continuous offroad height (inside barrier corridor, terrain is strictly below road edge -> skip expensive full-track getTerrainHeight scan!)
  const smoothOffroadBetweenMainAndBranch = (mainY, brY, dMainEdge, dBrEdge) => {
    const dm = Math.max(0.01, dMainEdge);
    const db = Math.max(0.01, dBrEdge);
    const wBr = dm / (dm + db);
    return mainY * (1 - wBr) + brY * wBr - 0.02;
  };

  if (onPitRoad) {
    surface = 'pit';
    surfaceY = absLat <= track.halfWidth ? Math.max(0.045, mainExactRoadY) : 0.045;
  } else if (activeBranch && branchQuery) {
    const bq = branchQuery;
    const bAlong = (x - bq.sample.x) * bq.sample.tx + (z - bq.sample.z) * bq.sample.tz;
    const exactBrPt = sampleBranchAtS(activeBranch, bq.sample.s + bAlong);
    const brMeshY = sampleRibbonMeshY(activeBranch.samples, false, bq.index, -activeBranch.halfWidth, activeBranch.halfWidth, 0.042, x, z);
    const brExactY = brMeshY !== null ? brMeshY : exactBrPt.y + 0.042;
    activeSample = {
      ...exactBrPt,
      u: exactBrPt.mainU,
      s: exactBrPt.mainU * track.totalLength
    };
    activeLateral = bq.lateral;

    if (bq.absLat <= activeBranch.halfWidth || absLat <= localHalf) {
      surface = 'asphalt';
      // At Y-junction mouths where both roads/curbs overlap, sit cleanly on the exact highest rendered mesh!
      surfaceY = Math.max(brExactY, highestMainMeshY, absLat <= localHalf + 0.4 ? mainExactRoadY : -Infinity);
    } else if (bq.absLat <= activeBranch.halfWidth + activeBranch.curbWidth) {
      surface = 'curb';
      surfaceY = Math.max(exactBrPt.y + 0.025, highestMainMeshY);
    } else {
      surface = computeOffroadSurface(exactBrPt, bq.lateral);
      const dMainEdge = absLat - (localHalf + track.curbWidth);
      const dBrEdge = bq.absLat - (activeBranch.halfWidth + activeBranch.curbWidth);
      const offY =
        absLat < mainWallLimit + 8
          ? smoothOffroadBetweenMainAndBranch(exactMainPt.y, exactBrPt.y, dMainEdge, dBrEdge)
          : exactBrPt.y - 0.02;
      surfaceY = Math.max(offY, highestMainMeshY);
    }

    // ONLY hit branch wall if car is outside BOTH branch corridor AND main corridor -> ZERO invisible walls at forks!
    const bSideOff = bq.lateral >= 0 ? (bq.sample.wallOffPos ?? activeBranch.wallOffset) : (bq.sample.wallOffNeg ?? activeBranch.wallOffset);
    const bWallLim = bSideOff - 1.48;
    if (bq.absLat > bWallLim && absLat > mainWallLimit) {
      wallHit = true;
      wallPenetration = bq.absLat - bWallLim;
      const sign = bq.lateral >= 0 ? -1 : 1;
      wallNx = bq.sample.nx * sign;
      wallNz = bq.sample.nz * sign;
    }
  } else {
    if (absLat <= localHalf) {
      surface = 'asphalt';
      surfaceY = Math.max(mainExactRoadY, highestBranchMeshY);
    } else if (absLat <= localHalf + track.curbWidth) {
      surface = 'curb';
      surfaceY = Math.max(mainExactCurbY, highestBranchMeshY);
    } else {
      surface = computeOffroadSurface(exactMainPt, lateral);
      let offY = exactMainPt.y - 0.02;
      // If standing on grass between main road & a nearby branch, smoothly blend their heights!
      if (track.branches && track.branches.length > 0) {
        const dMainEdge = absLat - (localHalf + track.curbWidth);
        for (const br of track.branches) {
          if (x < br.aabbMinX || x > br.aabbMaxX || z < br.aabbMinZ || z > br.aabbMaxZ) continue;
          const bq = queryBranch(br, x, z);
          if (bq.dist <= br.wallOffset + 8 && bq.index >= 2 && bq.index <= br.samples.length - 3) {
            const bAlong = (x - bq.sample.x) * bq.sample.tx + (z - bq.sample.z) * bq.sample.tz;
            const bPt = sampleBranchAtS(br, bq.sample.s + bAlong);
            const dBrEdge = bq.absLat - (br.halfWidth + br.curbWidth);
            offY = smoothOffroadBetweenMainAndBranch(exactMainPt.y, bPt.y, dMainEdge, dBrEdge);
            break;
          }
        }
      }
      surfaceY = Math.max(offY, highestBranchMeshY);
    }

    // ONLY hit main wall if NOT inside any branching road corridor -> seamless entry/exit at every Y-junction!
    if (absLat > mainWallLimit && !inAnyBranchCorridor) {
      wallHit = true;
      wallPenetration = absLat - mainWallLimit;
      const sign = lateral >= 0 ? -1 : 1;
      wallNx = s0.nx * sign;
      wallNz = s0.nz * sign;
    }
  }

  return {
    index: idx,
    sample: activeSample,
    mainSample: exactMainPt,
    lateral: activeLateral,
    surface,
    surfaceY,
    onPitRoad,
    pitInfo,
    onBranch: !!activeBranch,
    branch: activeBranch,
    branchQuery,
    wallHit,
    wallPenetration,
    wallNx,
    wallNz
  };
}

/**
 * Exact continuous 3D road/ground elevation right beneath a wheel or wing point (x, z)
 * -> Matches actual rendered 3D road triangles to 0.000m with ZERO lag sink!
 */
export function getExactSurfaceY(track, x, z, hintIndex = -1) {
  const q = queryTrackSurface(track, x, z, hintIndex, 10);
  return q.surfaceY;
}

export function getStartingGrid(track, count = 8) {
  const slots = [];
  const rowSpacing = 10.4;
  const staggerOffset = 3.8;
  const lateralOffset = Math.min(3.4, track.halfWidth * 0.45);

  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / 2);
    const isRight = i % 2 === 1;
    const backDist = 11 + row * rowSpacing + (isRight ? staggerOffset : 0);
    const pt = sampleTrackAtS(track, track.totalLength - backDist);
    const lat = isRight ? lateralOffset : -lateralOffset;
    slots.push({
      x: pt.x + pt.nx * lat,
      y: (pt.y || 0) + 0.05,
      z: pt.z + pt.nz * lat,
      heading: Math.atan2(pt.tx, pt.tz),
      lateral: lat,
      s: pt.s
    });
  }
  return slots;
}
