// Core configuration, driver roster, race options, physics/wear curve & persistence

export const FIXED_DT = 1 / 60;

export const RACE_LENGTH_OPTIONS = [
  { laps: 5, label: '5 Runden', desc: 'Sprint (~2 Min)' },
  { laps: 8, label: '8 Runden', desc: 'Taktik-GP (~3,5 Min)' },
  { laps: 10, label: '10 Runden', desc: 'Grand Prix (~4–5 Min)' },
  { laps: 15, label: '15 Runden', desc: 'Ausdauer (~7 Min)' }
];

export const DIFFICULTY_PRESETS = {
  auto:   { label: 'Auto',   adaptive: true,  paceMul: 0.99, cornerMul: 0.96, brakeSkill: 0.94, slipMul: 0.84, driftSkill: 0.40, mistakeMul: 1.55 },
  easy:   { label: 'Leicht', adaptive: false, paceMul: 0.95, cornerMul: 0.92, brakeSkill: 0.88, slipMul: 0.72, driftSkill: 0.0,  mistakeMul: 1.35 },
  medium: { label: 'Mittel', adaptive: false, paceMul: 1.04, cornerMul: 1.03, brakeSkill: 1.00, slipMul: 0.90, driftSkill: 0.60, mistakeMul: 0.65 },
  pro:    { label: 'Profi',  adaptive: false, paceMul: 1.13, cornerMul: 1.16, brakeSkill: 1.10, slipMul: 1.02, driftSkill: 1.0,  mistakeMul: 0.15 }
};

export const HANDLING_MODES = {
  grip: { label: 'Grip (Standard)', desc: 'Präzise Linie · Drift per Taste/Button' },
  drift: { label: 'Drift-Modus', desc: 'Leichtes Power-Sliden & Kurven-Boost' }
};

export const POINTS_TABLE = [10, 8, 6, 5, 4, 3, 2, 1];
export const FASTEST_LAP_BONUS = 1;
export const RIVAL_BEAT_BONUS = 2;

export const TIRE_COMPOUNDS = {
  soft: {
    id: 'soft',
    label: 'Weich',
    short: 'S',
    emoji: '🔴',
    color: '#ef4444',
    gripMul: 1.09,
    wetGripMul: 0.56,
    wearMul: 1.32,
    dryHeatMul: 1.0,
    desc: 'Max. Grip · ~2–3 Runden'
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    short: 'M',
    emoji: '🟡',
    color: '#facc15',
    gripMul: 1.02,
    wetGripMul: 0.55,
    wearMul: 0.90,
    dryHeatMul: 1.0,
    desc: 'Ausgewogen · ~3,5–4,5 Runden'
  },
  hard: {
    id: 'hard',
    label: 'Hart',
    short: 'H',
    emoji: '⚪',
    color: '#f8fafc',
    gripMul: 0.95,
    wetGripMul: 0.54,
    wearMul: 0.60,
    dryHeatMul: 1.0,
    desc: 'Sehr haltbar · ~5+ Runden'
  },
  wet: {
    id: 'wet',
    label: 'Regen',
    short: 'W',
    emoji: '🔵',
    color: '#38bdf8',
    gripMul: 0.91,
    wetGripMul: 1.04,
    wearMul: 0.86,
    dryHeatMul: 1.88,
    desc: 'Optimal bei Regen · überhitzt trocken'
  }
};

export const PRIZE_MONEY_TABLE = [1000, 750, 550, 400, 300, 220, 150, 100];
export const PRIZE_FASTEST_LAP = 150;
export const PRIZE_CHAMPIONSHIP_PODIUM = [1500, 900, 500];

export const UPGRADE_DEFS = {
  engine: {
    key: 'engine',
    icon: '🏎️',
    name: 'Power Unit & Turbo',
    desc: 'Mehr Endgeschwindigkeit & stärkerer Durchzug aus jeder Kurve',
    maxLevel: 5,
    costs: [450, 850, 1350, 2000, 2900],
    speedBonusPerLvl: 0.022,  // up to +11% top speed
    accelBonusPerLvl: 0.036,  // up to +18% acceleration
    effectText: (lvl) => (lvl === 0 ? 'Serien-Antrieb' : `+${Math.round(lvl * 2.2)}% Top-Speed · +${Math.round(lvl * 3.6)}% Antritt`)
  },
  brakes: {
    key: 'brakes',
    icon: '🛑',
    name: 'Karbon-Bremsen',
    desc: 'Später anbremsen & schärferes Trail-Braking in den Scheitelpunkt',
    maxLevel: 5,
    costs: [350, 700, 1150, 1750, 2500],
    brakeBonusPerLvl: 0.044,  // up to +22% braking force
    trailBonusPerLvl: 0.045,  // up to +22.5% stronger trail-braking turn-in
    effectText: (lvl) => (lvl === 0 ? 'Standard-Bremsen' : `+${Math.round(lvl * 4.4)}% Bremskraft · schärferes Einlenken`)
  },
  aero: {
    key: 'aero',
    icon: '🪽',
    name: 'Aero-Paket',
    desc: 'Mehr Kurven-Abtrieb & längerer Drift-/Windschatten-Boost',
    maxLevel: 5,
    costs: [400, 800, 1300, 1900, 2700],
    gripBonusPerLvl: 0.028,   // up to +14% aero grip
    boostBonusPerLvl: 0.045,  // up to +22.5% longer boost duration
    effectText: (lvl) => (lvl === 0 ? 'Basis-Flügel' : `+${Math.round(lvl * 2.8)}% Kurven-Grip · +${Math.round(lvl * 4.5)}% Boost-Dauer`)
  },
  tires: {
    key: 'tires',
    icon: '🛞',
    name: 'Reifen-Mischung',
    desc: 'Weniger Reifenabrieb & mehr Grip – deutlich längere Stints',
    maxLevel: 5,
    costs: [400, 750, 1200, 1800, 2600],
    wearReductionPerLvl: 0.11, // up to -55% tire wear (2.2x stint life!)
    gripBonusPerLvl: 0.022,
    effectText: (lvl) => (lvl === 0 ? 'Standard-Reifen' : `-${lvl * 11}% Abrieb · +${Math.round(lvl * 2.2)}% Grip`)
  },
  fuel: {
    key: 'fuel',
    icon: '⛽',
    name: 'Großer Renntank',
    desc: 'Mehr Reichweite pro Tankfüllung – seltener an die Box',
    maxLevel: 5,
    costs: [400, 750, 1200, 1800, 2600],
    burnReductionPerLvl: 0.11, // up to -55% fuel burn (2.2x range!)
    effectText: (lvl) => (lvl === 0 ? 'Standard-Tank' : `-${lvl * 11}% Verbrauch (${Math.round(100 / (1 - lvl * 0.11))}% Reichweite)`)
  },
  pitstop: {
    key: 'pitstop',
    icon: '🔧',
    name: 'F1-Boxencrew',
    desc: 'Blitzschneller Reifenwechsel & höheres Tempo in der Boxengasse',
    maxLevel: 5,
    costs: [350, 650, 1100, 1650, 2400],
    timeReductionPerLvl: 0.25, // 2.35s -> 1.10s at Lv 5!
    speedBonusPerLvl: 1.4,
    effectText: (lvl) => {
      const secs = Math.max(1.0, 2.35 - lvl * 0.25).toFixed(2);
      return lvl === 0 ? `${secs}s Stopp (Standard)` : `${secs}s Stopp · +${Math.round(lvl * 1.4 * 5.2)} km/h Pit-Tempo`;
    }
  }
};

export const DEFAULT_SETUP = {
  downforce: 0,   // -5 (Low-Drag Top-Speed) .. +5 (High-Downforce Kurven-Grip)
  gearRatio: 0,   // -5 (Kurz: Beschleunigung) .. +5 (Lang: Endgeschwindigkeit)
  brakeBias: 0,   // -5 (Heck: Agiles Eindrehen) .. +5 (Front: Maximale Stabilität)
  suspension: 0   // -5 (Weich: Leichtes Driften) .. +5 (Straff: Direktes Einlenken)
};

export const SETUP_PRESETS = {
  speed:    { label: '🏁 Highspeed', desc: 'Monza & Bahrain', setup: { downforce: -4, gearRatio: 4, brakeBias: 2, suspension: 1 } },
  balanced: { label: '⚖️ Allround',  desc: 'Spa & Silverstone', setup: { downforce: 0, gearRatio: 0, brakeBias: 0, suspension: 0 } },
  corner:   { label: '🌀 Kurven-Grip', desc: 'Monaco & Suzuka', setup: { downforce: 4, gearRatio: -4, brakeBias: -2, suspension: 3 } }
};

export const DEFAULT_CUSTOM = {
  name: 'DU (APEX)',
  short: 'DU',
  number: 1,
  color: '#e52521',
  accent: '#ffffff',
  helmet: '#ffd43b',
  tireRing: '#ef4444'
};

export const CAR_COLOR_PRESETS = [
  { hex: '#e52521', name: 'Apex Rot' },
  { hex: '#dc2626', name: 'Scuderia' },
  { hex: '#ff7a18', name: 'Papaya' },
  { hex: '#1d6fe8', name: 'Cobalt' },
  { hex: '#00a19b', name: 'Petronas' },
  { hex: '#15803d', name: 'British Green' },
  { hex: '#f5c518', name: 'Solaris Gelb' },
  { hex: '#ec4899', name: 'Rosa Corsa' },
  { hex: '#cbd5e1', name: 'Silberpfeil' },
  { hex: '#1e2430', name: 'Stealth Carbon' }
];

export const ACCENT_COLOR_PRESETS = [
  '#ffffff', '#facc15', '#38bdf8', '#ef4444', '#22c55e', '#f97316', '#a855f7', '#111827'
];

export const HELMET_COLOR_PRESETS = [
  '#ffd43b', '#ffffff', '#ef4444', '#38bdf8', '#22c55e', '#f472b6', '#f97316', '#a855f7'
];

export const TIRE_RING_PRESETS = [
  { hex: '#ef4444', label: 'Soft' },
  { hex: '#facc15', label: 'Medium' },
  { hex: '#f8fafc', label: 'Hard' },
  { hex: '#22c55e', label: 'Inter' },
  { hex: '#3b82f6', label: 'Wet' },
  { hex: '#c084fc', label: 'Hyper' }
];

function clampInt(v, min, max, fallback = 0) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

export function getPlayerUpgradeStats(upgrades = {}, setup = {}) {
  const eLvl = clampInt(upgrades.engine, 0, 5, 0);
  const bLvl = clampInt(upgrades.brakes, 0, 5, 0);
  const aLvl = clampInt(upgrades.aero, 0, 5, 0);
  const tLvl = clampInt(upgrades.tires, 0, 5, 0);
  const fLvl = clampInt(upgrades.fuel, 0, 5, 0);
  const pLvl = clampInt(upgrades.pitstop, 0, 5, 0);

  // Normalized balance sliders (-1 .. +1)
  const df = clampInt(setup.downforce, -5, 5, 0) / 5;
  const gear = clampInt(setup.gearRatio, -5, 5, 0) / 5;
  const bias = clampInt(setup.brakeBias, -5, 5, 0) / 5;
  const susp = clampInt(setup.suspension, -5, 5, 0) / 5;

  // Meaningful F1 Setup Trade-offs + Upgrade Scaling!
  const topSpeedMul = (1 + eLvl * UPGRADE_DEFS.engine.speedBonusPerLvl) * (1 - df * 0.055 + gear * 0.048);
  const accelMul = (1 + eLvl * UPGRADE_DEFS.engine.accelBonusPerLvl) * (1 - gear * 0.095 + df * 0.02);
  const brakeMul = (1 + bLvl * UPGRADE_DEFS.brakes.brakeBonusPerLvl) * (1 + Math.max(0, bias) * 0.07 + Math.max(0, df) * 0.05);
  // Negative brake bias (rearward) rotates sharper into corners; positive bias stabilizes straight-line braking
  const trailBrakeSteerMul = (1 + bLvl * UPGRADE_DEFS.brakes.trailBonusPerLvl) * (1 - bias * 0.22);
  const trailBrakeGripMul = (1 + bLvl * UPGRADE_DEFS.brakes.trailBonusPerLvl * 0.6) * (1 + bias * 0.14);
  const tireGripMul = (1 + tLvl * UPGRADE_DEFS.tires.gripBonusPerLvl + aLvl * UPGRADE_DEFS.aero.gripBonusPerLvl) * (1 + df * 0.14 + susp * 0.05);
  const steerMul = 1 + df * 0.06 + susp * 0.09;
  const driftSlipMul = 1 - susp * 0.16; // Softer suspension = easier, smoother drifting; stiffer = sharper precision
  const boostDurMul = 1 + aLvl * UPGRADE_DEFS.aero.boostBonusPerLvl;

  return {
    topSpeedMul,
    accelMul,
    brakeMul,
    trailBrakeSteerMul,
    trailBrakeGripMul,
    tireGripMul,
    steerMul,
    driftSlipMul,
    boostDurMul,
    tireWearMul: (1 - tLvl * UPGRADE_DEFS.tires.wearReductionPerLvl) * (1 + Math.max(0, df) * 0.04),
    fuelBurnMul: (1 - fLvl * UPGRADE_DEFS.fuel.burnReductionPerLvl) * (1 + Math.max(0, df) * 0.03),
    pitDuration: Math.max(1.0, PHYSICS.pitStopDuration - pLvl * UPGRADE_DEFS.pitstop.timeReductionPerLvl),
    pitSpeedLimit: PHYSICS.pitSpeedLimit + pLvl * UPGRADE_DEFS.pitstop.speedBonusPerLvl
  };
}

export function computeCarDisplayRatings(upgrades = {}, setup = {}) {
  const s = getPlayerUpgradeStats(upgrades, setup);
  const clampPct = (v) => Math.max(15, Math.min(100, Math.round(v)));
  return {
    speed:     clampPct(56 + (s.topSpeedMul - 1) * 260),
    accel:     clampPct(54 + (s.accelMul - 1) * 195),
    grip:      clampPct(54 + (s.tireGripMul - 1) * 145 + (s.steerMul - 1) * 80),
    braking:   clampPct(54 + (s.brakeMul - 1) * 155),
    endurance: clampPct(46 + (1 - s.tireWearMul) * 52 + (1 - s.fuelBurnMul) * 52)
  };
}

export function applyCustomToPlayerDriver(saveData) {
  const player = DRIVERS.find((d) => d.isPlayer);
  if (!player) return null;
  const c = { ...DEFAULT_CUSTOM, ...(saveData?.custom || {}) };
  const cleanName = String(c.name || DEFAULT_CUSTOM.name).trim().slice(0, 14) || DEFAULT_CUSTOM.name;
  const rawShort = cleanName.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 3) || 'DU';
  player.name = cleanName;
  player.short = rawShort;
  player.number = clampInt(c.number, 1, 99, 1);
  player.color = c.color || DEFAULT_CUSTOM.color;
  player.accent = c.accent || DEFAULT_CUSTOM.accent;
  player.helmet = c.helmet || DEFAULT_CUSTOM.helmet;
  player.tireRing = c.tireRing || DEFAULT_CUSTOM.tireRing;
  return player;
}

export function formatMoney(amount) {
  return `$${Math.max(0, Math.round(amount || 0)).toLocaleString('de-DE')}`;
}

export const DRIVERS = [
  {
    id: 'player',
    pitSlot: 0,
    number: 1,
    name: 'DU (APEX)',
    short: 'DU',
    team: 'Apex Racing',
    color: '#e52521',
    accent: '#ffffff',
    helmet: '#ffd43b',
    tireRing: '#ef4444',
    isPlayer: true,
    ai: null
  },
  {
    id: 'rossi',
    pitSlot: 1,
    number: 16,
    name: 'L. Rossi',
    short: 'ROS',
    team: 'Cobalt GP',
    color: '#1d6fe8',
    accent: '#dbeafe',
    helmet: '#f8fafc',
    tireRing: '#3b82f6',
    isPlayer: false,
    ai: { pace: 1.018, cornerSkill: 1.02, aggro: 0.88, mistakeRate: 0.008, pitStintBias: 0 }
  },
  {
    id: 'tanaka',
    pitSlot: 2,
    number: 22,
    name: 'K. Tanaka',
    short: 'TAN',
    team: 'Solaris Racing',
    color: '#f5c518',
    accent: '#18181b',
    helmet: '#ef4444',
    tireRing: '#eab308',
    isPlayer: false,
    ai: { pace: 1.006, cornerSkill: 1.00, aggro: 0.82, mistakeRate: 0.011, pitStintBias: -0.30 }
  },
  {
    id: 'vance',
    pitSlot: 3,
    number: 4,
    name: 'M. Vance',
    short: 'VAN',
    team: 'Papaya GP',
    color: '#ff7a18',
    accent: '#111827',
    helmet: '#38bdf8',
    tireRing: '#f97316',
    isPlayer: false,
    ai: { pace: 0.998, cornerSkill: 0.99, aggro: 0.90, mistakeRate: 0.014, pitStintBias: 0.30 }
  },
  {
    id: 'moreau',
    pitSlot: 4,
    number: 31,
    name: 'S. Moreau',
    short: 'MOR',
    team: 'Rosa Corsa',
    color: '#f24ca0',
    accent: '#fdf2f8',
    helmet: '#fde047',
    tireRing: '#ec4899',
    isPlayer: false,
    ai: { pace: 0.988, cornerSkill: 0.98, aggro: 0.76, mistakeRate: 0.016, pitStintBias: 0.1 }
  },
  {
    id: 'lindqvist',
    pitSlot: 5,
    number: 63,
    name: 'N. Lindqvist',
    short: 'LIN',
    team: 'Silver Arrow',
    color: '#c4ceda',
    accent: '#06b6d4',
    helmet: '#10b981',
    tireRing: '#22d3ee',
    isPlayer: false,
    ai: { pace: 0.978, cornerSkill: 0.97, aggro: 0.72, mistakeRate: 0.018, pitStintBias: -0.22 }
  },
  {
    id: 'sato',
    pitSlot: 6,
    number: 77,
    name: 'E. Sato',
    short: 'SAT',
    team: 'Alba Motorsport',
    color: '#f4f6f9',
    accent: '#dc2626',
    helmet: '#f97316',
    tireRing: '#e2e8f0',
    isPlayer: false,
    ai: { pace: 0.968, cornerSkill: 0.96, aggro: 0.68, mistakeRate: 0.020, pitStintBias: 0.22 }
  },
  {
    id: 'oconnor',
    pitSlot: 7,
    number: 14,
    name: "T. O'Connor",
    short: 'OCO',
    team: 'Emerald F1',
    color: '#1eb963',
    accent: '#fef08a',
    helmet: '#f8fafc',
    tireRing: '#22c55e',
    isPlayer: false,
    ai: { pace: 0.958, cornerSkill: 0.95, aggro: 0.64, mistakeRate: 0.022, pitStintBias: -0.1 }
  }
];

export const PHYSICS = {
  maxSpeed: 58,            // World units/s (~300 km/h arcade display)
  displayKmhScale: 5.2,    // Converts world units/s to display km/h
  accel: 36,
  brakeDecel: 52,          // Smooth, authoritative carbon-ceramic F1 brakes (~9x stronger than coasting!)
  coastDecel: 2.0,         // Low rolling resistance -> car glides smoothly when lifting off!
  aeroDragDecel: 3.8,      // Smooth quadratic air resistance at top speed
  reverseMax: 12,
  steerRate: 3.15,         // AI steering authority (kept crisp for tight street hairpins)
  playerSteerRate: 1.92,   // Calm, planted F1 player steering base rate (smooth on straights, agile in hairpins!)
  trailBrakeSteerBonus: 0.22, // Weight transfer onto front wheels while braking -> crisp apex turn-in!
  trailBrakeGripBonus: 0.15,  // Extra front bite under trail-braking
  driftSteerBonus: 1.22,   // Flowing rotation when actively drifting
  baseGrip: 9.2,           // Silky, connected F1 lateral grip on fresh tires
  wornGripFactor: 0.44,    // Grip multiplier below 25% tires
  driftGripFactor: 0.36,   // Controlled, graceful rear slide in Drift Mode / Drift button

  // Rewarding Drift Boost (Tier 1 Mini & Tier 2 Super!)
  driftBoostTier1Speed: 1.14,
  driftBoostTier1Accel: 1.42,
  driftBoostTier1Dur: 1.15,
  driftBoostTier2Speed: 1.22,
  driftBoostTier2Accel: 1.62,
  driftBoostTier2Dur: 1.70,

  // Strong Slipstream + Slingshot Carryover + ERS-Boost (MGU-K Brake Regen!) + Apex Exit Reward + Launch Control!
  slipstreamDist: 40,
  slipstreamWidth: 4.8,
  slipstreamSpeedBoost: 1.14,
  slipstreamAccelBoost: 1.32,
  slipstreamSlingshotDur: 1.25,
  ersStartCharge: 0.40,    // Start each race with 40% ERS ready for tactical deployment
  ersBrakeRegenRate: 0.34, // Automatic MGU-K battery recharge under braking!
  ersDeployDrainRate: 0.38,// Smooth continuous battery deployment on straights (~2.6s from 100%)
  ersMinActivation: 0.18,  // Can fire ERS boost from 18% charge onward
  drsSpeedBoost: 1.18,     // ERS top-speed boost (+18%)
  drsAccelBoost: 1.48,     // ERS acceleration surge (+48%)
  drsDuration: 1.85,
  apexBoostDur: 1.15,      // Corner-exit traction surge when nailing the inside apex cleanly!
  apexBoostSpeed: 1.055,
  apexBoostAccel: 1.18,
  apexErsBonus: 0.07,
  tireCliffHealth: 30,     // Noticeable grip drop starting at 70% wear (<= 30% remaining tire health)
  launchBoostSpeed: 1.20,
  launchBoostAccel: 1.65,
  launchBoostDur: 1.65,
  maxDamageSpeedLoss: 0.10,

  slopeGravityAccel: 18.0, // Subtle uphill load & thrilling downhill push!
  carRadius: 1.48,
  pitSpeedLimit: 26,
  pitStopDuration: 2.35,   // Seconds for full crew tire change + refuel
  limpSpeedFactor: 0.42,   // Max speed at 0% fuel

  // Speed- & Drift-scaled consumption:
  // Full stint lasts ~3.3-4.2 laps depending on speed and how hard you drift!
  // -> 5 laps: 1 stop; 10 laps: 2 stops; 15 laps: 3-4 stops.
  tireWearIdle: 0.12,        // minimal baseline rolling wear
  tireWearSpeedMax: 0.92,    // scales non-linearly with (speed/maxSpeed)^1.7
  tireWearDriftMax: 2.85,    // strong extra tire wear when drifting / sliding!
  tireWearBrakeExtra: 0.85,  // extra %/s under hard braking
  tireWearOffroadExtra: 3.0, // extra %/s on grass/gravel/sand

  fuelBurnIdle: 0.08,        // tiny idle consumption
  fuelBurnSpeedMax: 1.85     // scales non-linearly with throttle * (0.25 + 0.75*(speed/maxSpeed)^1.65)
};

export const HUD_LAYOUT_KEYS = ['steer', 'brake', 'gas', 'boost', 'pit'];

export function sanitizeHudLayout(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  let validCount = 0;
  for (const key of HUD_LAYOUT_KEYS) {
    const pt = raw[key];
    if (pt && Number.isFinite(Number(pt.x)) && Number.isFinite(Number(pt.y))) {
      out[key] = {
        x: Math.round(Math.max(0.03, Math.min(0.97, Number(pt.x))) * 10000) / 10000,
        y: Math.round(Math.max(0.05, Math.min(0.95, Number(pt.y))) * 10000) / 10000
      };
      validCount++;
    }
  }
  return validCount > 0 ? out : null;
}

const STORAGE_KEY = 'apex_mini_gp_save_v2';

export function loadSaveData() {
  const defaults = {
    money: 0,
    upgrades: { engine: 0, brakes: 0, aero: 0, tires: 0, fuel: 0, pitstop: 0 },
    setup: { ...DEFAULT_SETUP },
    custom: { ...DEFAULT_CUSTOM },
    trophies: { gold: 0, silver: 0, bronze: 0 },
    bestLaps: {},
    settings: {
      totalLaps: 5,
      difficulty: 'auto', // 'auto' | 'easy' | 'medium' | 'pro'
      handlingMode: 'grip', // 'grip' | 'drift'
      startCompound: 'soft', // 'soft' | 'medium' | 'hard' | 'wet'
      dynamicWeather: true,
      qualifyingEnabled: false,
      pitStopsEnabled: true,
      autoGas: true,
      dynamicRacingLine: true,
      carHudRings: true,
      steerSensitivity: 100, // 40..130 (%) player steering multiplier on calm base
      touchButtonSize: 100,  // 70..145 (%) mobile touch control scale
      cameraDistance: 100,   // 55..135 (%) camera distance scale (smaller = closer/bigger car!)
      hudLayout: null,       // null (defaults) or { steer, brake, gas, boost, pit: { x: 0..1, y: 0..1 } }
      soundEnabled: true,
      masterVolume: 85,      // 0..100 (%)
      musicVolume: 100,      // 0..100 (%)
      engineVolume: 100,     // 0..100 (%)
      tiresVolume: 100,      // 0..100 (%)
      sfxVolume: 100         // 0..100 (%)
    }
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const mergedSettings = { ...defaults.settings, ...(parsed.settings || {}) };
    mergedSettings.steerSensitivity = clampInt(mergedSettings.steerSensitivity, 40, 130, 100);
    mergedSettings.touchButtonSize = clampInt(mergedSettings.touchButtonSize, 70, 145, 100);
    mergedSettings.cameraDistance = clampInt(mergedSettings.cameraDistance, 55, 135, 100);
    mergedSettings.hudLayout = sanitizeHudLayout(mergedSettings.hudLayout);
    mergedSettings.masterVolume = clampInt(mergedSettings.masterVolume, 0, 100, 85);
    mergedSettings.musicVolume = clampInt(mergedSettings.musicVolume, 0, 100, 100);
    mergedSettings.engineVolume = clampInt(mergedSettings.engineVolume, 0, 100, 100);
    mergedSettings.tiresVolume = clampInt(mergedSettings.tiresVolume, 0, 100, 100);
    mergedSettings.sfxVolume = clampInt(mergedSettings.sfxVolume, 0, 100, 100);
    return {
      money: Number.isFinite(parsed.money) ? Math.max(0, Math.round(parsed.money)) : 0,
      upgrades: { ...defaults.upgrades, ...(parsed.upgrades || {}) },
      setup: { ...defaults.setup, ...(parsed.setup || {}) },
      custom: { ...defaults.custom, ...(parsed.custom || {}) },
      trophies: { ...defaults.trophies, ...(parsed.trophies || {}) },
      bestLaps: { ...(parsed.bestLaps || {}) },
      settings: mergedSettings
    };
  } catch {
    return defaults;
  }
}

export function writeSaveData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.--';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const cs = Math.floor((seconds * 100) % 100);
  return `${mins}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}
