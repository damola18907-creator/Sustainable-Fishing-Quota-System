import { describe, it, expect, beforeEach } from "vitest";
import { ClarityValue, principalCV, stringAsciiCV, uintCV } from "@stacks/transactions";

const ERR_NO_QUOTA = 100;
const ERR_EXCEEDED_QUOTA = 101;
const ERR_INVALID_CATCH = 102;
const ERR_NOT_AUTHORIZED = 103;
const ERR_INVALID_VESSEL = 104;
const ERR_INVALID_SPECIES = 105;
const ERR_INVALID_TIMESTAMP = 106;
const ERR_COMPLIANCE_ALREADY_SET = 107;
const ERR_INVALID_QUOTA_ADJUST = 108;
const ERR_NO_PENDING_CATCH = 109;
const ERR_INVALID_PENALTY = 110;
const ERR_INVALID_REWARD = 111;
const ERR_QUOTA_EXPIRED = 112;
const ERR_INVALID_REGION = 113;
const ERR_MAX_VIOLATIONS_EXCEEDED = 114;
const ERR_INVALID_AGGREGATION = 115;
const ERR_NO_ACTIVE_SEASON = 116;
const ERR_INVALID_ORACLE = 117;
const ERR_COMPLIANCE_LOCKED = 118;
const ERR_INVALID_UPDATE_PARAM = 119;

interface ComplianceStatus {
  remainingQuota: number;
  totalCatch: number;
  lastChecked: number;
  violationCount: number;
  isCompliant: boolean;
  lockedUntil: number;
  region: string;
}

interface PendingCatch {
  amount: number;
  species: string;
  timestamp: number;
  verified: boolean;
}

interface AggregatedCompliance {
  totalQuota: number;
  totalCatch: number;
  compliantVessels: number;
  violatedVessels: number;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

type VesselKey = { vesselId: string; species: string };
type CatchKey = { vesselId: string; catchId: number };

class ComplianceVerifierMock {
  state: {
    admin: string;
    quotaAllocatorContract: string;
    catchLoggerContract: string;
    penaltyEnforcerContract: string;
    maxViolations: number;
    complianceLockPeriod: number;
    activeSeasonStart: number;
    activeSeasonEnd: number;
    oraclePrincipal: string | null;
    complianceStatus: Map<string, ComplianceStatus>;
    pendingCatches: Map<string, PendingCatch>;
    aggregatedCompliance: Map<string, AggregatedCompliance>;
  } = {
    admin: "ST1ADMIN",
    quotaAllocatorContract: "SP000000000000000000002Q6VF78",
    catchLoggerContract: "SP000000000000000000002Q6VF78",
    penaltyEnforcerContract: "SP000000000000000000002Q6VF78",
    maxViolations: 3,
    complianceLockPeriod: 144,
    activeSeasonStart: 0,
    activeSeasonEnd: 0,
    oraclePrincipal: null,
    complianceStatus: new Map(),
    pendingCatches: new Map(),
    aggregatedCompliance: new Map(),
  };
  blockHeight: number = 100;
  caller: string = "ST1VESSEL";
  mockedQuotas: Map<string, number> = new Map();
  mockedCatches: Map<string, number> = new Map();
  penalized: Array<{ vessel: string; species: string; violation: number }> = [];
  rewarded: Array<{ vessel: string; species: string }> = [];
  loggedCatches: Array<{ vessel: string; amount: number; species: string; timestamp: number }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      admin: "ST1ADMIN",
      quotaAllocatorContract: "SP000000000000000000002Q6VF78",
      catchLoggerContract: "SP000000000000000000002Q6VF78",
      penaltyEnforcerContract: "SP000000000000000000002Q6VF78",
      maxViolations: 3,
      complianceLockPeriod: 144,
      activeSeasonStart: 0,
      activeSeasonEnd: 0,
      oraclePrincipal: null,
      complianceStatus: new Map(),
      pendingCatches: new Map(),
      aggregatedCompliance: new Map(),
    };
    this.blockHeight = 100;
    this.caller = "ST1VESSEL";
    this.mockedQuotas = new Map();
    this.mockedCatches = new Map();
    this.penalized = [];
    this.rewarded = [];
    this.loggedCatches = [];
  }

  private makeVesselKey(vessel: string, species: string): string {
    return `${vessel}-${species}`;
  }

  private makeCatchKey(vessel: string, catchId: number): string {
    return `${vessel}-${catchId}`;
  }

  getComplianceStatus(vessel: string, species: string): ComplianceStatus | null {
    return this.state.complianceStatus.get(this.makeVesselKey(vessel, species)) || null;
  }

  getPendingCatch(vessel: string, catchId: number): PendingCatch | null {
    return this.state.pendingCatches.get(this.makeCatchKey(vessel, catchId)) || null;
  }

  getAggregatedCompliance(region: string): AggregatedCompliance | null {
    return this.state.aggregatedCompliance.get(region) || null;
  }

  getQuota(vessel: string, species: string): Result<number> {
    const key = this.makeVesselKey(vessel, species);
    if (this.mockedQuotas.has(key)) {
      return { ok: true, value: this.mockedQuotas.get(key)! };
    }
    return { ok: false, value: ERR_NO_QUOTA };
  }

  getTotalCatch(vessel: string, species: string): Result<number> {
    const key = this.makeVesselKey(vessel, species);
    if (this.mockedCatches.has(key)) {
      return { ok: true, value: this.mockedCatches.get(key)! };
    }
    return { ok: false, value: ERR_INVALID_CATCH };
  }

  setAdmin(newAdmin: string): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    this.state.admin = newAdmin;
    return { ok: true, value: true };
  }

  setQuotaAllocator(contract: string): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    this.state.quotaAllocatorContract = contract;
    return { ok: true, value: true };
  }

  setCatchLogger(contract: string): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    this.state.catchLoggerContract = contract;
    return { ok: true, value: true };
  }

  setPenaltyEnforcer(contract: string): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    this.state.penaltyEnforcerContract = contract;
    return { ok: true, value: true };
  }

  setMaxViolations(newMax: number): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    if (newMax <= 0) return { ok: false, value: ERR_INVALID_UPDATE_PARAM };
    this.state.maxViolations = newMax;
    return { ok: true, value: true };
  }

  setComplianceLockPeriod(period: number): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    if (period <= 0) return { ok: false, value: ERR_INVALID_UPDATE_PARAM };
    this.state.complianceLockPeriod = period;
    return { ok: true, value: true };
  }

  setActiveSeason(start: number, end: number): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    if (start >= end) return { ok: false, value: ERR_INVALID_TIMESTAMP };
    this.state.activeSeasonStart = start;
    this.state.activeSeasonEnd = end;
    return { ok: true, value: true };
  }

  setOracle(oracle: string): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: false };
    this.state.oraclePrincipal = oracle;
    return { ok: true, value: true };
  }

  submitPendingCatch(catchId: number, amount: number, species: string, timestamp: number, region: string): Result<boolean> {
    if (this.caller !== "ST1VESSEL") return { ok: false, value: ERR_INVALID_VESSEL };
    if (amount <= 0) return { ok: false, value: ERR_INVALID_CATCH };
    if (species.length === 0) return { ok: false, value: ERR_INVALID_SPECIES };
    if (timestamp < this.state.activeSeasonStart || timestamp > this.state.activeSeasonEnd) return { ok: false, value: ERR_INVALID_TIMESTAMP };
    if (region.length === 0) return { ok: false, value: ERR_INVALID_REGION };
    const key = this.makeCatchKey(this.caller, catchId);
    if (this.state.pendingCatches.has(key)) return { ok: false, value: ERR_COMPLIANCE_ALREADY_SET };
    this.state.pendingCatches.set(key, { amount, species, timestamp, verified: false });
    return { ok: true, value: true };
  }

  verifyPendingCatch(vessel: string, catchId: number): Result<boolean> {
    if (this.state.oraclePrincipal !== this.caller) return { ok: false, value: ERR_INVALID_ORACLE };
    const key = this.makeCatchKey(vessel, catchId);
    const pending = this.state.pendingCatches.get(key);
    if (!pending) return { ok: false, value: ERR_NO_PENDING_CATCH };
    if (pending.verified) return { ok: false, value: ERR_COMPLIANCE_ALREADY_SET };
    pending.verified = true;
    this.state.pendingCatches.set(key, pending);
    this.loggedCatches.push({ vessel, amount: pending.amount, species: pending.species, timestamp: pending.timestamp });
    const catchKey = this.makeVesselKey(vessel, pending.species);
    const currentCatch = this.mockedCatches.get(catchKey) || 0;
    this.mockedCatches.set(catchKey, currentCatch + pending.amount);
    return { ok: true, value: true };
  }

  checkAndUpdateCompliance(vessel: string, species: string, region: string): Result<boolean> {
    if (region.length === 0) return { ok: false, value: ERR_INVALID_REGION };
    const quotaResult = this.getQuota(vessel, species);
    if (!quotaResult.ok) return quotaResult;
    const quota = quotaResult.value;
    const catchResult = this.getTotalCatch(vessel, species);
    if (!catchResult.ok) return catchResult;
    const totalCatch = catchResult.value;
    const key = this.makeVesselKey(vessel, species);
    const status = this.state.complianceStatus.get(key);
    if (status && this.blockHeight < status.lockedUntil) return { ok: false, value: ERR_COMPLIANCE_LOCKED };
    const isCompliant = totalCatch <= quota;
    const violationCount = status ? (isCompliant ? status.violationCount : status.violationCount + 1) : (isCompliant ? 0 : 1);
    if (violationCount >= this.state.maxViolations) return { ok: false, value: ERR_MAX_VIOLATIONS_EXCEEDED };
    const newStatus: ComplianceStatus = {
      remainingQuota: isCompliant ? quota - totalCatch : 0,
      totalCatch,
      lastChecked: this.blockHeight,
      violationCount,
      isCompliant,
      lockedUntil: this.blockHeight + this.state.complianceLockPeriod,
      region,
    };
    this.state.complianceStatus.set(key, newStatus);
    let agg = this.state.aggregatedCompliance.get(region) || { totalQuota: 0, totalCatch: 0, compliantVessels: 0, violatedVessels: 0 };
    agg = {
      totalQuota: agg.totalQuota + quota,
      totalCatch: agg.totalCatch + totalCatch,
      compliantVessels: isCompliant ? agg.compliantVessels + 1 : agg.compliantVessels,
      violatedVessels: isCompliant ? agg.violatedVessels : agg.violatedVessels + 1,
    };
    this.state.aggregatedCompliance.set(region, agg);
    if (isCompliant) {
      this.rewarded.push({ vessel, species });
    } else {
      this.penalized.push({ vessel, species, violation: violationCount });
    }
    return { ok: true, value: isCompliant };
  }
}

describe("ComplianceVerifier", () => {
  let contract: ComplianceVerifierMock;

  beforeEach(() => {
    contract = new ComplianceVerifierMock();
    contract.reset();
  });

  it("submits pending catch successfully", () => {
    contract.state.activeSeasonStart = 50;
    contract.state.activeSeasonEnd = 150;
    const result = contract.submitPendingCatch(1, 100, "salmon", 100, "north-sea");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const pending = contract.getPendingCatch("ST1VESSEL", 1);
    expect(pending?.amount).toBe(100);
    expect(pending?.species).toBe("salmon");
    expect(pending?.timestamp).toBe(100);
    expect(pending?.verified).toBe(false);
  });

  it("rejects pending catch with invalid timestamp", () => {
    contract.state.activeSeasonStart = 50;
    contract.state.activeSeasonEnd = 150;
    const result = contract.submitPendingCatch(1, 100, "salmon", 200, "north-sea");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_TIMESTAMP);
  });

  it("verifies pending catch successfully", () => {
    contract.state.activeSeasonStart = 50;
    contract.state.activeSeasonEnd = 150;
    contract.submitPendingCatch(1, 100, "salmon", 100, "north-sea");
    contract.caller = "ST1ORACLE";
    contract.state.oraclePrincipal = "ST1ORACLE";
    const result = contract.verifyPendingCatch("ST1VESSEL", 1);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const pending = contract.getPendingCatch("ST1VESSEL", 1);
    expect(pending?.verified).toBe(true);
    expect(contract.loggedCatches[0]).toEqual({ vessel: "ST1VESSEL", amount: 100, species: "salmon", timestamp: 100 });
    expect(contract.mockedCatches.get("ST1VESSEL-salmon")).toBe(100);
  });

  it("rejects verify pending catch by non-oracle", () => {
    contract.submitPendingCatch(1, 100, "salmon", 100, "north-sea");
    contract.caller = "ST2FAKE";
    const result = contract.verifyPendingCatch("ST1VESSEL", 1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_ORACLE);
  });

  it("checks and updates compliance successfully when compliant", () => {
    contract.mockedQuotas.set("ST1VESSEL-salmon", 200);
    contract.mockedCatches.set("ST1VESSEL-salmon", 100);
    const result = contract.checkAndUpdateCompliance("ST1VESSEL", "salmon", "north-sea");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const status = contract.getComplianceStatus("ST1VESSEL", "salmon");
    expect(status?.remainingQuota).toBe(100);
    expect(status?.totalCatch).toBe(100);
    expect(status?.lastChecked).toBe(100);
    expect(status?.violationCount).toBe(0);
    expect(status?.isCompliant).toBe(true);
    expect(status?.lockedUntil).toBe(244);
    expect(status?.region).toBe("north-sea");
    const agg = contract.getAggregatedCompliance("north-sea");
    expect(agg?.totalQuota).toBe(200);
    expect(agg?.totalCatch).toBe(100);
    expect(agg?.compliantVessels).toBe(1);
    expect(agg?.violatedVessels).toBe(0);
    expect(contract.rewarded).toEqual([{ vessel: "ST1VESSEL", species: "salmon" }]);
    expect(contract.penalized).toHaveLength(0);
  });

  it("checks and updates compliance successfully when non-compliant", () => {
    contract.mockedQuotas.set("ST1VESSEL-salmon", 200);
    contract.mockedCatches.set("ST1VESSEL-salmon", 300);
    const result = contract.checkAndUpdateCompliance("ST1VESSEL", "salmon", "north-sea");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(false);
    const status = contract.getComplianceStatus("ST1VESSEL", "salmon");
    expect(status?.remainingQuota).toBe(0);
    expect(status?.totalCatch).toBe(300);
    expect(status?.lastChecked).toBe(100);
    expect(status?.violationCount).toBe(1);
    expect(status?.isCompliant).toBe(false);
    expect(status?.lockedUntil).toBe(244);
    expect(status?.region).toBe("north-sea");
    const agg = contract.getAggregatedCompliance("north-sea");
    expect(agg?.totalQuota).toBe(200);
    expect(agg?.totalCatch).toBe(300);
    expect(agg?.compliantVessels).toBe(0);
    expect(agg?.violatedVessels).toBe(1);
    expect(contract.penalized).toEqual([{ vessel: "ST1VESSEL", species: "salmon", violation: 1 }]);
    expect(contract.rewarded).toHaveLength(0);
  });

  it("rejects compliance check if locked", () => {
    contract.mockedQuotas.set("ST1VESSEL-salmon", 200);
    contract.mockedCatches.set("ST1VESSEL-salmon", 100);
    contract.checkAndUpdateCompliance("ST1VESSEL", "salmon", "north-sea");
    contract.blockHeight = 200;
    const result = contract.checkAndUpdateCompliance("ST1VESSEL", "salmon", "north-sea");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_COMPLIANCE_LOCKED);
  });

  it("rejects compliance check if max violations exceeded", () => {
    contract.mockedQuotas.set("ST1VESSEL-salmon", 200);
    contract.mockedCatches.set("ST1VESSEL-salmon", 300);
    contract.state.complianceStatus.set("ST1VESSEL-salmon", {
      remainingQuota: 0,
      totalCatch: 300,
      lastChecked: 100,
      violationCount: 3,
      isCompliant: false,
      lockedUntil: 0,
      region: "north-sea",
    });
    const result = contract.checkAndUpdateCompliance("ST1VESSEL", "salmon", "north-sea");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_VIOLATIONS_EXCEEDED);
  });

  it("sets active season successfully", () => {
    contract.caller = "ST1ADMIN";
    const result = contract.setActiveSeason(50, 150);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.activeSeasonStart).toBe(50);
    expect(contract.state.activeSeasonEnd).toBe(150);
  });

  it("rejects set active season with invalid timestamps", () => {
    contract.caller = "ST1ADMIN";
    const result = contract.setActiveSeason(150, 50);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_TIMESTAMP);
  });

  it("sets oracle successfully", () => {
    contract.caller = "ST1ADMIN";
    const result = contract.setOracle("ST1ORACLE");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.oraclePrincipal).toBe("ST1ORACLE");
  });

  it("rejects set oracle by non-admin", () => {
    contract.caller = "ST2FAKE";
    const result = contract.setOracle("ST1ORACLE");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});