// Championship & Single-Race manager, scoring, starting grid order & persistence

import {
  DRIVERS,
  POINTS_TABLE,
  FASTEST_LAP_BONUS,
  RIVAL_BEAT_BONUS,
  PRIZE_MONEY_TABLE,
  PRIZE_FASTEST_LAP,
  PRIZE_CHAMPIONSHIP_PODIUM
} from './config.js';
import { TRACK_DEFS } from './tracks.js';

export const MINI_TOUR_TRACKS = ['spa', 'monaco', 'interlagos', 'nurburgring_gp'];

export class ChampionshipManager {
  constructor() {
    this.mode = 'single'; // 'single' | 'championship'
    this.tourType = 'world'; // 'world' (10 GP) | 'mini' (4 GP)
    this.trackOrder = TRACK_DEFS.map((t) => t.id);
    this.raceIndex = 0;
    this.qualifyingGrid = null;
    this.standings = new Map();
    this.resetStandings();
  }

  resetStandings() {
    this.standings.clear();
    for (const d of DRIVERS) {
      this.standings.set(d.id, {
        driver: d,
        points: 0,
        wins: 0,
        bestFinish: 99
      });
    }
  }

  startChampionship(tourType = 'world') {
    this.mode = 'championship';
    this.tourType = tourType === 'mini' ? 'mini' : 'world';
    this.trackOrder =
      this.tourType === 'mini'
        ? [...MINI_TOUR_TRACKS]
        : TRACK_DEFS.map((t) => t.id);
    this.raceIndex = 0;
    this.qualifyingGrid = null;
    this.resetStandings();
    return this.getCurrentTrackId();
  }

  startSingleRace(trackId) {
    this.mode = 'single';
    this.trackOrder = [trackId];
    this.raceIndex = 0;
    this.qualifyingGrid = null;
    this.resetStandings();
    return trackId;
  }

  setQualifyingGrid(driverOrder) {
    this.qualifyingGrid = Array.isArray(driverOrder) && driverOrder.length === DRIVERS.length ? [...driverOrder] : null;
  }

  clearQualifyingGrid() {
    this.qualifyingGrid = null;
  }

  /**
   * Returns the Rival Driver ID (driver immediately ahead of the player in Championship standings,
   * or the rival starting right in front of the player in Race 1 / Single Race).
   */
  getRivalDriverId(gridOrder = null) {
    if (this.mode === 'championship' && this.raceIndex > 0) {
      const sorted = this.getSortedStandings();
      const pIdx = sorted.findIndex((s) => s.driver.isPlayer);
      if (pIdx > 0) return sorted[pIdx - 1].driver.id;
      if (sorted.length > 1) return sorted[1].driver.id; // Player leads -> P2 is Rival!
    }
    const order = gridOrder || this.getGridOrder();
    const pIdx = order.findIndex((d) => d.isPlayer);
    if (pIdx > 0) return order[pIdx - 1].id;
    return order.find((d) => !d.isPlayer)?.id || null;
  }

  getCurrentTrackId() {
    return this.trackOrder[this.raceIndex] || this.trackOrder[0];
  }

  hasNextRace() {
    return this.mode === 'championship' && this.raceIndex < this.trackOrder.length - 1;
  }

  advanceToNextRace() {
    if (this.hasNextRace()) {
      this.raceIndex++;
      this.qualifyingGrid = null;
      return this.getCurrentTrackId();
    }
    return null;
  }

  /**
   * If 1-Lap Qualifying was completed, use Qualifying grid!
   * Otherwise: Race 1 / Single Race -> P5; Championship Race 2+ -> Standings order.
   */
  getGridOrder() {
    if (this.qualifyingGrid) {
      return [...this.qualifyingGrid];
    }
    if (this.mode === 'championship' && this.raceIndex > 0) {
      return this.getSortedStandings().map((entry) => entry.driver);
    }
    const aiDrivers = DRIVERS.filter((d) => !d.isPlayer);
    const player = DRIVERS.find((d) => d.isPlayer);
    return [
      aiDrivers[0],
      aiDrivers[1],
      aiDrivers[2],
      aiDrivers[3],
      player,
      aiDrivers[4],
      aiDrivers[5],
      aiDrivers[6]
    ];
  }

  finalizeRace(cars, track, raceTime, totalLaps, saveData, difficulty = 'medium', rivalDriverId = null) {
    const sorted = [...cars].sort((a, b) => b.totalProgress - a.totalProgress);

    const totalRaceDist = totalLaps * track.totalLength;
    const rows = sorted.map((car, idx) => {
      let effectiveTime = car.finishTime;
      if (!car.finished) {
        const covered = Math.max(10, car.totalProgress);
        const avgSpeed = Math.max(24, covered / Math.max(1, raceTime));
        const rem = Math.max(0, totalRaceDist - covered);
        effectiveTime = raceTime + rem / avgSpeed;
      }
      return {
        pos: idx + 1,
        car,
        driver: car.driver,
        finishTime: effectiveTime,
        bestLap: car.bestLapTime,
        pitCount: car.pitCount,
        racePoints: POINTS_TABLE[idx] || 0,
        hasFastestLap: false,
        totalPoints: 0
      };
    });

    for (let i = 1; i < rows.length; i++) {
      if (rows[i].finishTime <= rows[i - 1].finishTime) {
        rows[i].finishTime = rows[i - 1].finishTime + 0.14;
      }
    }

    // Fastest lap across all 8 drivers (+1 bonus point)
    let flRow = null;
    for (const r of rows) {
      if (Number.isFinite(r.bestLap) && (!flRow || r.bestLap < flRow.bestLap)) {
        flRow = r;
      }
    }
    if (flRow) {
      flRow.hasFastestLap = true;
      flRow.racePoints += FASTEST_LAP_BONUS;
    }

    // Rival System (+2 bonus points when player finishes ahead of their designated Rival!)
    const playerRowPre = rows.find((r) => r.driver.isPlayer);
    const rivalRow = rivalDriverId ? rows.find((r) => r.driver.id === rivalDriverId) : null;
    const beatRival = !!(playerRowPre && rivalRow && playerRowPre.pos < rivalRow.pos);
    if (beatRival) {
      playerRowPre.racePoints += RIVAL_BEAT_BONUS;
      playerRowPre.beatRival = true;
    }
    if (rivalRow) {
      rivalRow.isRival = true;
    }

    for (const r of rows) {
      const st = this.standings.get(r.driver.id);
      if (st) {
        st.points += r.racePoints;
        if (r.pos === 1) st.wins += 1;
        if (r.pos < st.bestFinish) st.bestFinish = r.pos;
        r.totalPoints = st.points;
      }
    }

    // Track best lap persistence (player)
    const playerRow = rows.find((r) => r.driver.isPlayer);
    let isNewTrackRecord = false;
    if (playerRow && Number.isFinite(playerRow.bestLap)) {
      const prevBest = saveData.bestLaps[track.id];
      if (!prevBest || playerRow.bestLap < prevBest) {
        saveData.bestLaps[track.id] = playerRow.bestLap;
        isNewTrackRecord = true;
      }
    }

    // Calculate & credit prize money for player placement, fastest lap, length & difficulty!
    let earnedMoney = 0;
    let basePrize = 0;
    let flPrize = 0;
    let champBonus = 0;

    if (playerRow) {
      const lapsMul = totalLaps >= 15 ? 2.0 : totalLaps >= 10 ? 1.5 : 1.0;
      const diffMul = difficulty === 'pro' ? 1.35 : difficulty === 'easy' ? 0.9 : 1.0;
      basePrize = Math.round((PRIZE_MONEY_TABLE[playerRow.pos - 1] || 100) * lapsMul * diffMul);
      flPrize = playerRow.hasFastestLap ? PRIZE_FASTEST_LAP : 0;
      earnedMoney = basePrize + flPrize;
    }

    // Award championship trophy & podium cash bonus after final race (2x bonus for full 10-GP World Tour!)
    let awardedTrophy = null;
    const isChampionshipOver = this.mode === 'championship' && !this.hasNextRace();
    const sortedStandings = this.getSortedStandings();
    if (isChampionshipOver) {
      const tourBonusMul = this.trackOrder.length >= 8 ? 2 : 1;
      const playerRank = sortedStandings.findIndex((s) => s.driver.isPlayer) + 1;
      if (playerRank === 1) {
        saveData.trophies.gold += 1;
        awardedTrophy = 'gold';
        champBonus = PRIZE_CHAMPIONSHIP_PODIUM[0] * tourBonusMul;
      } else if (playerRank === 2) {
        saveData.trophies.silver += 1;
        awardedTrophy = 'silver';
        champBonus = PRIZE_CHAMPIONSHIP_PODIUM[1] * tourBonusMul;
      } else if (playerRank === 3) {
        saveData.trophies.bronze += 1;
        awardedTrophy = 'bronze';
        champBonus = PRIZE_CHAMPIONSHIP_PODIUM[2] * tourBonusMul;
      }
      earnedMoney += champBonus;
    }

    saveData.money = (saveData.money || 0) + earnedMoney;

    return {
      rows,
      fastestLapRow: flRow,
      winnerTime: rows[0]?.finishTime || 0,
      isNewTrackRecord,
      isChampionship: this.mode === 'championship',
      raceNumber: this.raceIndex + 1,
      totalRaces: this.trackOrder.length,
      totalLaps,
      hasNextRace: this.hasNextRace(),
      isChampionshipOver,
      standings: sortedStandings,
      awardedTrophy,
      earnedMoney,
      basePrize,
      flPrize,
      champBonus,
      totalMoney: saveData.money,
      rivalDriverId,
      rivalName: rivalRow?.driver?.name || null,
      beatRival,
      rivalBonus: beatRival ? RIVAL_BEAT_BONUS : 0
    };
  }

  getSortedStandings() {
    return Array.from(this.standings.values()).sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return a.bestFinish - b.bestFinish;
    });
  }
}
