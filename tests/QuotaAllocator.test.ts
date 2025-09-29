import { describe, it, expect, beforeEach } from "vitest";
import { principalCV, stringAsciiCV, uintCV, buffCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 300;
const ERR_INVALID_VESSEL = 301;
const ERR_INVALID_SPECIES = 302;
const ERR_INVALID_AMOUNT = 303;
const ERR_INVALID_TIMESTAMP = 304;
const ERR_INVALID_HASH = 305;
const ERR_INVALID_REGION = 306;
const ERR_LOG_ALREADY_EXISTS = 307;
const ERR_NO_LOG = 308;
const ERR_SEASON_NOT_ACTIVE = 309;
const ERR_INVALID_ORACLE = 310;
const ERR_LOG_LOCKED = 311;
const ERR_INVALID_UPDATE_PARAM = 312;
const ERR_MAX_LOGS_EXCEEDED = 313;

interface CatchLog {
  vesselId: string;
  species: string;
  amount: number;
  timestamp: number;
  dataHash: Uint8Array;
  region: string;
  verified: boolean;
  lockedUntil: number;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class CatchLoggerMock {
  state: {
    admin: string;
    sensorOracleContract: string;
    complianceVerifierContract: string;
    maxLogsPerVessel: number;
    logLockPeriod: number;
    activeSeasonStart: number;
    activeSeasonEnd: number;
    nextLogId: number;
    catchLogs: Map<number, CatchLog>;
    vesselLogIds: Map<string, number[]>;
    vesselTotalCatches: Map<string, number>;
    regionTotalCatches: Map<string, number>;
  } = {
    admin: "ST1ADMIN",
    sensorOracleContract: "SP000000000000000000002Q6VF78",
    complianceVerifierContract: "SP000000000000000000002Q6VF78",
    maxLogsPerVessel: 1000,
    logLockPeriod: 144,
    activeSeasonStart: 0,
    activeSeasonEnd: 0,
    nextLogId: 0,
    catchLogs: new Map(),
    vesselLogIds: new Map(),
    vesselTotalCatches: new Map(),
    regionTotalCatches: new Map(),
  };
  blockHeight: number = 100;
  caller: string = "ST1VESSEL";
  complianceChecks: Array<{ vessel: string; species: string; region: string }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      admin: "ST1ADMIN",
      sensorOracleContract: "SP000000000000000000002Q6VF78",
      complianceVerifierContract: "SP000000000000000000002Q6VF78",
      maxLogsPerVessel: 1000,
      logLockPeriod: 144,
      activeSeasonStart: 0,
      activeSeasonEnd: 0,
      nextLogId: 0,
      catchLogs: new Map(),
      vesselLogIds: new Map(),
      vesselTotalCatches: new Map(),
      regionTotalCatches: new Map(),
    };
    this.blockHeight = 100;
    this.caller = "ST1VESSEL";
    this.complianceChecks = [];
  }

  private makeVesselSpeciesKey(vessel: string, species: string): string {
    return `${vessel}-${species}`;
  }

  private makeRegionSpeciesKey(region: string, species: string): string {
    return `${region}-${species}`;
  }

  getCatchLog(logId: number): CatchLog | null {
    return this.state.catchLogs.get(logId) || null;
  }

  getVesselLogs(vessel: string): number[] | null {
    return this.state.vesselLogIds.get(vessel) || null;
  }

  getVesselTotalCatch(vessel: string, species: string): number {
    return this.state.vesselTotalCatches.get(this.makeVesselSpeciesKey(vessel, species)) || 0;
  }

  getRegionTotalCatch(region: string, species: string): number {
    return this.state.regionTotalCatches.get(this.makeRegionSpeciesKey(region, species)) || 0;
  }

  setAdmin(newAdmin: string): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    this.state.admin = newAdmin;
    return { ok: true, value: true };
  }

  setSensorOracle(contract: string): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    this.state.sensorOracleContract = contract;
    return { ok: true, value: true };
  }

  setComplianceVerifier(contract: string): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    this.state.complianceVerifierContract = contract;
    return { ok: true, value: true };
  }

  setMaxLogsPerVessel(max: number): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    if (max <= 0) return { ok: false, value: ERR_INVALID_UPDATE_PARAM };
    this.state.maxLogsPerVessel = max;
    return { ok: true, value: true };
  }

  setLogLockPeriod(period: number): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    if (period <= 0) return { ok: false, value: ERR_INVALID_UPDATE_PARAM };
    this.state.logLockPeriod = period;
    return { ok: true, value: true };
  }

  setActiveSeason(start: number, end: number): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    if (start >= end) return { ok: false, value: ERR_INVALID_TIMESTAMP };
    this.state.activeSeasonStart = start;
    this.state.activeSeasonEnd = end;
    return { ok: true, value: true };
  }

  submitCatchLog(species: string, amount: number, timestamp: number, dataHash: Uint8Array, region: string): Result<number> {
    if (this.caller !== "ST1VESSEL") return { ok: false, value: ERR_INVALID_VESSEL };
    if (species.length === 0) return { ok: false, value: ERR_INVALID_SPECIES };
    if (amount <= 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (timestamp < this.state.activeSeasonStart || timestamp > this.state.activeSeasonEnd) return { ok: false, value: ERR_SEASON_NOT_ACTIVE };
    if (dataHash.length !== 32) return { ok: false, value: ERR_INVALID_HASH };
    if (region.length === 0) return { ok: false, value: ERR_INVALID_REGION };
    let logs = this.state.vesselLogIds.get(this.caller) || [];
    if (logs.length >= this.state.maxLogsPerVessel) return { ok: false, value: ERR_MAX_LOGS_EXCEEDED };
    const logId = this.state.nextLogId;
    const log: CatchLog = {
      vesselId: this.caller,
      species,
      amount,
      timestamp,
      dataHash,
      region,
      verified: false,
      lockedUntil: this.blockHeight + this.state.logLockPeriod,
    };
    this.state.catchLogs.set(logId, log);
    logs = [...logs, logId];
    this.state.vesselLogIds.set(this.caller, logs);
    this.state.nextLogId++;
    return { ok: true, value: logId };
  }

  verifyCatchLog(logId: number): Result<boolean> {
    if (this.caller !== this.state.sensorOracleContract) return { ok: false, value: ERR_INVALID_ORACLE };
    const log = this.state.catchLogs.get(logId);
    if (!log) return { ok: false, value: ERR_NO_LOG };
    if (log.verified) return { ok: false, value: ERR_LOG_ALREADY_EXISTS };
    if (this.blockHeight < log.lockedUntil) return { ok: false, value: ERR_LOG_LOCKED };
    log.verified = true;
    this.state.catchLogs.set(logId, log);
    const vesselKey = this.makeVesselSpeciesKey(log.vesselId, log.species);
    const regionKey = this.makeRegionSpeciesKey(log.region, log.species);
    const vesselTotal = (this.state.vesselTotalCatches.get(vesselKey) || 0) + log.amount;
    const regionTotal = (this.state.regionTotalCatches.get(regionKey) || 0) + log.amount;
    this.state.vesselTotalCatches.set(vesselKey, vesselTotal);
    this.state.regionTotalCatches.set(regionKey, regionTotal);
    this.complianceChecks.push({ vessel: log.vesselId, species: log.species, region: log.region });
    return { ok: true, value: true };
  }
}

describe("CatchLogger", () => {
  let contract: CatchLoggerMock;

  beforeEach(() => {
    contract = new CatchLoggerMock();
    contract.reset();
  });

  it("submits catch log successfully", () => {
    contract.state.activeSeasonStart = 50;
    contract.state.activeSeasonEnd = 150;
    contract.caller = "ST1VESSEL";
    const dataHash = new Uint8Array(32).fill(0);
    const result = contract.submitCatchLog("salmon", 100, 100, dataHash, "north-sea");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
    const log = contract.getCatchLog(0);
    expect(log?.vesselId).toBe("ST1VESSEL");
    expect(log?.species).toBe("salmon");
    expect(log?.amount).toBe(100);
    expect(log?.timestamp).toBe(100);
    expect(log?.dataHash).toEqual(dataHash);
    expect(log?.region).toBe("north-sea");
    expect(log?.verified).toBe(false);
    expect(log?.lockedUntil).toBe(244);
    const logs = contract.getVesselLogs("ST1VESSEL");
    expect(logs).toEqual([0]);
  });

  it("rejects submit catch log with invalid amount", () => {
    contract.state.activeSeasonStart = 50;
    contract.state.activeSeasonEnd = 150;
    const dataHash = new Uint8Array(32).fill(0);
    const result = contract.submitCatchLog("salmon", 0, 100, dataHash, "north-sea");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_AMOUNT);
  });

  it("verifies catch log successfully", () => {
    contract.state.activeSeasonStart = 50;
    contract.state.activeSeasonEnd = 150;
    contract.caller = "ST1VESSEL";
    const dataHash = new Uint8Array(32).fill(0);
    contract.submitCatchLog("salmon", 100, 100, dataHash, "north-sea");
    contract.blockHeight = 300;
    contract.caller = "SP000000000000000000002Q6VF78";
    const result = contract.verifyCatchLog(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const log = contract.getCatchLog(0);
    expect(log?.verified).toBe(true);
    expect(contract.getVesselTotalCatch("ST1VESSEL", "salmon")).toBe(100);
    expect(contract.getRegionTotalCatch("north-sea", "salmon")).toBe(100);
    expect(contract.complianceChecks).toEqual([{ vessel: "ST1VESSEL", species: "salmon", region: "north-sea" }]);
  });

  it("rejects verify catch log by invalid oracle", () => {
    contract.submitCatchLog("salmon", 100, 100, new Uint8Array(32).fill(0), "north-sea");
    contract.caller = "ST2FAKE";
    const result = contract.verifyCatchLog(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_ORACLE);
  });

  it("sets active season successfully", () => {
    contract.caller = "ST1ADMIN";
    const result = contract.setActiveSeason(50, 150);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.activeSeasonStart).toBe(50);
    expect(contract.state.activeSeasonEnd).toBe(150);
  });

  it("rejects set active season by non-admin", () => {
    contract.caller = "ST2FAKE";
    const result = contract.setActiveSeason(50, 150);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});