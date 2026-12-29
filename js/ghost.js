// Lightweight Ghost-Car Lap Recorder, 3D Pose Interpolator & localStorage Persistence (Time Trial)

const GHOST_STORAGE_KEY = 'apex_mini_gp_ghosts_v1';
const SAMPLE_INTERVAL = 0.10; // 10 Hz quantized telemetry (~400 pts for 40s lap -> tiny localStorage footprint!)
const MAX_STORED_TRACKS = 8;

function loadAllGhosts() {
  try {
    const raw = localStorage.getItem(GHOST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveAllGhosts(map) {
  try {
    // Keep only the most recently updated tracks to respect Safari localStorage quota
    const entries = Object.entries(map);
    if (entries.length > MAX_STORED_TRACKS) {
      entries.sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));
      map = Object.fromEntries(entries.slice(0, MAX_STORED_TRACKS));
    }
    localStorage.setItem(GHOST_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore private-mode or quota errors gracefully
  }
}

export function loadGhostLap(trackId) {
  const all = loadAllGhosts();
  const entry = all[trackId];
  if (!entry || !Array.isArray(entry.frames) || entry.frames.length < 4) return null;
  return entry;
}

export function saveGhostLap(trackId, lapTime, frames) {
  if (!Number.isFinite(lapTime) || !Array.isArray(frames) || frames.length < 4) return;
  const all = loadAllGhosts();
  const existing = all[trackId];
  if (existing && Number.isFinite(existing.lapTime) && existing.lapTime <= lapTime) {
    return;
  }
  all[trackId] = {
    lapTime: Number(lapTime.toFixed(3)),
    updatedAt: Date.now(),
    frames
  };
  saveAllGhosts(all);
}

/**
 * Records a player's current lap into compact rounded tuples [t, x, y, z, heading, pitch]
 */
export class GhostRecorder {
  constructor() {
    this.frames = [];
    this.nextSampleTime = 0;
  }

  reset() {
    this.frames = [];
    this.nextSampleTime = 0;
  }

  record(lapTime, car) {
    if (lapTime < this.nextSampleTime && this.frames.length > 0) return;
    if (this.frames.length > 1500) return; // Safety cap (~150s max lap)
    this.nextSampleTime = lapTime + SAMPLE_INTERVAL;
    this.frames.push([
      Math.round(lapTime * 100) / 100,
      Math.round(car.x * 10) / 10,
      Math.round((car.y || 0) * 100) / 100,
      Math.round(car.z * 10) / 10,
      Math.round(car.heading * 1000) / 1000,
      Math.round((car.pitch || 0) * 1000) / 1000
    ]);
  }

  finishLap(trackId, lapTime) {
    const captured = this.frames;
    this.reset();
    if (captured.length >= 6 && Number.isFinite(lapTime) && lapTime > 5) {
      saveGhostLap(trackId, lapTime, captured);
      return captured;
    }
    return null;
  }
}

/**
 * Evaluates smooth interpolated 3D ghost pose at any lapTime (returns null if no ghost exists)
 */
export function sampleGhostPose(ghostData, lapTime) {
  if (!ghostData || !ghostData.frames || ghostData.frames.length < 2) return null;
  const frames = ghostData.frames;
  const totalT = ghostData.lapTime || frames[frames.length - 1][0] || 1;
  const t = ((lapTime % totalT) + totalT) % totalT;

  // Binary search for bracketing frames
  let lo = 0;
  let hi = frames.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid][0] <= t) lo = mid;
    else hi = mid;
  }

  const a = frames[lo];
  const b = frames[hi];
  const dt = b[0] - a[0];
  const f = dt > 1e-4 ? Math.max(0, Math.min(1, (t - a[0]) / dt)) : 0;

  let dh = b[4] - a[4];
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;

  return {
    x: a[1] + (b[1] - a[1]) * f,
    y: a[2] + (b[2] - a[2]) * f,
    z: a[3] + (b[3] - a[3]) * f,
    heading: a[4] + dh * f,
    pitch: a[5] + (b[5] - a[5]) * f
  };
}
