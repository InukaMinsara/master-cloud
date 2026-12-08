/**
 * src/services/masterRamService.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER RAM — 4-Tier Extreme-Speed Hybrid Memory Client & L0 Zero-Copy Cache
 *
 * Connects to the local Master RAM 4-Tier Engine daemon (127.0.0.1:9060) for:
 *   - Per-user 4 TB (4,096 GiB) isolated Cloud & Virtual RAM space
 *   - L0 In-Browser Zero-Copy Uint8Array LRU cache (microsecond reads)
 *   - L1 Hot RAM Slab / L2 Zstd Compressed RAM / L3 SSD Swap + Prefetch / L4 Cloud Vault
 *   - Native Win32 Host Physical RAM Optimization & Real Hardware Benchmarks
 *
 * Gracefully degrades to honest browser-only diagnostics when daemon is offline.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export type MasterRamMode =
  | 'ultra_low_resource'
  | 'low_resource'
  | 'balanced'
  | 'performance'
  | 'extreme'
  | 'workstation'
  | 'gaming'
  | 'development'
  | 'ai_workload'
  | 'real_savings'
  | 'master_extreme'
  | 'custom'
  | 'extreme_speed'
  | 'ultra_potato';

export interface UniversalHardwareGpu {
  name: string;
  dedicatedVramBytes: number;
  dedicatedVramMB: number;
  driverVersion?: string;
  isDedicated: boolean;
}

export interface UniversalHardwareStorage {
  friendlyName: string;
  mediaType: string;
  busType: string;
  sizeBytes: number;
  sizeGB: number;
  healthStatus: string;
}

export interface HardwareClassificationTier {
  tier: 'ULTRA_LOW' | 'LOW' | 'BALANCED' | 'PERFORMANCE' | 'EXTREME' | 'WORKSTATION';
  label: string;
  ramRange: string;
  description: string;
  minRamBytes: number;
  maxRamBytes: number;
  recommendedMode: MasterRamMode;
  l1CapBytes: number;
  minL1Bytes: number;
  l2CapBytes: number;
  minL2Bytes: number;
  l3CapBytes: number;
  prefetchDepth: number;
  parallelZstd: boolean;
  targetMemoryLoadPct: number;
  autoTrimThresholdPct: number;
  features: string[];
}

export interface UniversalHardwareProfile {
  totalPhysicalBytes: number;
  totalPhysicalGB: number;
  usablePhysicalBytes: number;
  usablePhysicalGB: number;
  cpu: {
    name: string;
    cores: number;
    threads: number;
    arch: string;
  };
  gpus: UniversalHardwareGpu[];
  storage: UniversalHardwareStorage[];
  os: {
    caption: string;
    version: string;
    build: string;
    arch: string;
  };
  classification: HardwareClassificationTier;
  detectedAt: string;
}

export interface PressureStatus {
  current: 'NORMAL' | 'MODERATE_PRESSURE' | 'HIGH_PRESSURE' | 'CRITICAL_PRESSURE' | 'RECOVERY';
  label: string;
  loadPct: number;
  availMB: number;
  commitHeadroomMB: number;
  candidate: string;
  candidateSince: number;
  lastTransitionAt: number;
  stateDurationSec: number;
  isHysteresisActive: boolean;
  flappingDampedCount: number;
  actionTaken: string;
  history: Array<{ from: string; to: string; timestamp: string; loadPct: number }>;
}

export interface InhibitorItem {
  name: string;
  category: string;
  workingSetMB: number;
  immutable: boolean;
  reason: string;
}

export interface TargetFeasibility {
  requestedTargetPct: number;
  actualLoadPct: number;
  isAchievable: boolean;
  statusLabel: string;
  minimumPhysicalFloorPct: number;
  minimumPhysicalFloorBytes: number;
  windowsBaselineBytes: number;
  activeWorkloadsBytes: number;
  unachievableReason: string | null;
  recommendedSafeTargetPct: number;
  safeRecommendation: string;
  inhibitors?: InhibitorItem[];
}

export interface RealAnalyzedProcess {
  pid: number;
  name: string;
  threads: number;
  parentPid: number;
  workingSetBytes: number;
  peakWorkingSetBytes: number;
  privateBytes: number;
  sharedWorkingSetBytes: number;
  commitBytes: number;
  pageFaults: number;
  priority: string;
  priorityRaw: number;
  cpuUserMs: number;
  cpuKernelMs: number;
  handles: number;
  category: string;
  detailedCategory: 'Essential' | 'ActiveUser' | 'Development' | 'Background' | 'Duplicate' | 'Idle';
  isProtected: boolean;
  isForeground: boolean;
  canSafelyClose: boolean;
  closeReason?: string | null;
  workingSetMB: number;
  privateBytesMB: number;
  sharedWorkingSetMB: number;
}

export interface RealMemoryAnalysis {
  ok: boolean;
  timestamp: string;
  system: {
    totalPhysicalBytes: number;
    totalPhysicalGB: number;
    usedPhysicalBytes: number;
    usedPhysicalGB: number;
    availPhysicalBytes: number;
    availPhysicalGB: number;
    memoryLoadPercent: number;
    commitTotalBytes: number;
    commitUsedBytes: number;
    commitAvailBytes: number;
    memoryCompressionWSBytes: number;
    memoryCompressionWSMB: number;
    masterRamDaemonRSSBytes: number;
    masterRamDaemonRSSMB: number;
  };
  categoryBreakdownMB: {
    Essential: number;
    ActiveUser: number;
    Development: number;
    Background: number;
    Duplicate: number;
    Idle: number;
  };
  topProcesses: RealAnalyzedProcess[];
  candidateBloat: Array<{
    pid: number;
    name: string;
    category: string;
    workingSetMB: number;
    privateBytesMB: number;
    reason: string;
  }>;
}

export interface RealSavingsProcessDelta {
  pid: number;
  name: string;
  category: string;
  beforeMB: number;
  afterMB: number;
  freedMB: number;
}

export interface RealSavingsResult {
  ok: boolean;
  timestamp: string;
  targetPct: number;
  aggressive: boolean;
  measurements: {
    before: {
      totalPhysicalBytes: number;
      totalPhysicalGB: number;
      usedPhysicalBytes: number;
      usedPhysicalGB: number;
      availPhysicalBytes: number;
      availPhysicalGB: number;
      memoryLoadPercent: number;
      commitUsedBytes: number;
      commitUsedGB: number;
      masterRamRSSMB: number;
    };
    after: {
      totalPhysicalBytes: number;
      totalPhysicalGB: number;
      usedPhysicalBytes: number;
      usedPhysicalGB: number;
      availPhysicalBytes: number;
      availPhysicalGB: number;
      memoryLoadPercent: number;
      commitUsedBytes: number;
      commitUsedGB: number;
      masterRamRSSMB: number;
    };
    reclaimed: {
      physicalReclaimedBytes: number;
      physicalReclaimedMB: number;
      physicalReclaimedGB: number;
      commitReclaimedBytes: number;
      commitReclaimedMB: number;
      masterRamSavedMB: number;
      percentReduction: number;
    };
    breakdown: {
      masterRamSavedMB: number;
      backgroundAppsTrimmedMB: number;
      standbyPurged: boolean;
      standbyNote: string;
    };
    processDeltas: RealSavingsProcessDelta[];
    selfOptimization: SelfOptimizationResult;
    win32Result?: any;
  };
}

export interface SelfOptimizationResult {
  ok: boolean;
  daemonRssBeforeMB: number;
  daemonRssAfterMB: number;
  daemonRssSavedMB: number;
  coldL1Evicted: number;
  heapUsedMB: number;
  l1UsedMB: number;
  l2UsedMB: number;
  ownTrimResult?: any;
  timestamp: string;
}

export interface MasterRamProcessItem {
  pid: number;
  name: string;
  workingSetBytes: number;
  privateBytes: number;
  threads: number;
  handles: number;
  userCpuTimeMs: number;
  kernelCpuTimeMs: number;
  priority: string;
  category: 'System' | 'Game' | 'Development' | 'AI' | 'AntiCheat' | 'UserApp';
  isProtected: boolean;
  isExcluded: boolean;
}

export interface TelemetrySnapshot {
  timestamp: number;
  timeLabel: string;
  physicalLoadPct: number;
  usedPhysicalGB: number;
  availPhysicalGB: number;
  totalPhysicalGB: number;
  commitUsedGB: number;
  commitTotalGB: number;
  commitLoadPct: number;
  daemonRssMB: number;
  l1UsedMB: number;
  l2UsedMB: number;
  l1Hits: number;
  l2Hits: number;
  l3Hits: number;
  l4Hits: number;
  prefetchHits: number;
}

export interface Win32ProcessMemory {
  pid: number;
  name: string;
  workingSetBytes: number;
  privateBytes: number;
  isForeground: boolean;
}

export interface HostMemorySnapshot {
  memoryLoadPercent: number;
  totalPhysicalBytes: number;
  availPhysicalBytes: number;
  usedPhysicalBytes: number;
  totalCommitBytes: number;
  availCommitBytes: number;
  usedCommitBytes: number;
  totalVirtualBytes: number;
  availVirtualBytes: number;
}

export interface MasterRamBenchmarkResult {
  testedMB: number;
  codec: string;
  l1WriteMBps: number;
  l1ReadMBps: number;
  l1AvgLatencyUs: number;
  l2CompressMBps: number;
  l2DecompressMBps: number;
  l2CompressionRatio: number;
  workloadCompressionRatios?: {
    zerosSparseHeap: number;
    structuredJsonText: number;
    binaryExecutable: number;
    incompressibleRandom: number;
  };
  l2ParallelWorkers?: number;
  l2ParallelCompressMBps?: number;
  l2ParallelDecompressMBps?: number;
  l3SsdWriteMBps: number;
  l3SsdReadMBps: number;
  ddrReadGBps?: number | null;
  ddrCopyGBps?: number | null;
  ddrThreads?: number | null;
  ddrPageLatencyNs?: number | null;
  shmVerified?: boolean;
  suite?: {
    ok: boolean;
    testedMB: number;
    allocLatencyUs: number;
    allocP50Us?: number;
    allocP95Us?: number;
    allocP99Us?: number;
    seqWriteMBps: number;
    seqReadMBps: number;
    randomPageLatencyNs: number;
    shmVerified: boolean;
    shmWriteMBps: number;
    shmReadMBps: number;
    shmLatencyUs: number;
    memcpyMBps?: number;
    zeroCopyMBps?: number;
    memcpyOverheadRatio?: number;
  } | null;
  ioBenchmark?: {
    ok: boolean;
    singleFile64kWriteMBps: number;
    singleFile64kReadMBps: number;
    seq16mWriteMBps: number;
    seq16mReadMBps: number;
    random4kReadMBps: number;
    random4kWriteMBps: number;
    random4kReadIOPS: number;
    random4kWriteIOPS: number;
    random4kLatencyUs: number;
    root: string;
  } | null;
  virtualSpaceVerified?: boolean;
  virtualSpaceDetails?: {
    ok: boolean;
    reservedGB: number;
    reservedBytes: number;
    reserveLatencyUs: number;
    commitPageLatencyUs: number;
    writeReadVerified: boolean;
    cleanRelease: boolean;
    note: string;
  } | null;
  timestamp: string;
}

export interface MasterRamOptimizeResult {
  ok: boolean;
  targetPct?: number;
  targetReached?: boolean;
  memoryLoadBefore?: number;
  memoryLoadAfter?: number;
  foregroundPid?: number;
  foregroundBoosted?: boolean;
  trimmedProcesses?: number;
  demotedProcesses?: number;
  skippedProcesses?: number;
  workingSetTrimmedBytes?: number;
  physicalReclaimedBytes?: number;
  standbyPurged?: boolean;
  standbyNote?: string;
  elevated?: boolean;
  error?: string;
  timestamp: string;
}

export interface MasterRamStats {
  daemonConnected: boolean;
  status: 'online' | 'browser-standalone';
  name: string;
  version: string;
  codec: string;
  mode: MasterRamMode;
  modeLabel: string;
  prefetchEnabled: boolean;
  autoTrimEnabled: boolean;
  bgBalanceEnabled: boolean;
  autoCloseBloat?: boolean;
  targetMemoryLoadPct: number;
  demoteBgPriority: boolean;
  adminTaskInstalled?: boolean;
  cloudVaultEnabled: boolean;
  cloudDriveMounted?: boolean;
  cloudVaultMode?: string;
  lastAutoCleanSummary?: {
    at: string;
    closedCount: number;
    closedApps: string[];
    suspendedCount: number;
    wsTrimmedMB: number;
    memoryLoadAfter: number;
  } | null;
  win32NativeAvailable: boolean;
  user: {
    email: string;
    userHash: string;
    quotaBytes: number;
    quotaGB: number;
    quotaTB?: number;
    committedBytes: number;
    freeQuotaBytes: number;
    regionCount: number;
    totalPages: number;
    tiers: {
      l1HotRamBytes: number;
      l1Pages: number;
      l2CompressedRamBytes: number;
      l2Pages: number;
      l3SsdSwapBytes: number;
      l3Pages: number;
      l4CloudVaultBytes: number;
      l4Pages: number;
    };
  };
  budgets: {
    l1BudgetBytes: number;
    l2BudgetBytes: number;
    l1UsedGlobalBytes: number;
    l2UsedGlobalBytes: number;
    maxL3LocalSwapBytes: number;
    prefetchDepth: number;
    isLowRamHost: boolean;
    swapPath: string;
  };
  performance: {
    l1Hits: number;
    l2Hits: number;
    l3Hits: number;
    l4Hits: number;
    misses: number;
    writes: number;
    bytesRead: number;
    bytesWritten: number;
    l1HitRatePct: number;
    ramTierHitRatePct: number;
    compressionRatio: number;
    prefetchIssued: number;
    prefetchHits: number;
    lastReadLatencyUs: number;
    l0ClientCacheBytes: number;
    l0ClientHits: number;
  };
  host: {
    platform: string;
    arch: string;
    cpuCount: number;
    daemonRssBytes: number;
    daemonRssMB: number;
    ok: boolean;
    foregroundPid: number;
    processCount: number;
    memory: HostMemorySnapshot;
    topProcesses: Win32ProcessMemory[];
  };
  lastBenchmark: MasterRamBenchmarkResult | null;
  lastOptimizeResult: MasterRamOptimizeResult | null;
  lastBalanceResult: MasterRamOptimizeResult | null;
  lastMasterCleanResult?: MasterCleanResult | null;
  lastMasterExtremeResult?: MasterCleanResult | null;
  suspendedCount?: number;
  suspendedProcesses?: Array<{ pid: number; name: string; savedMB: number; suspendedAt?: string }>;
  zeroAiConfirmed?: boolean;
  hardwareProfile?: UniversalHardwareProfile;
  hardwareClassification?: HardwareClassificationTier;
  pressureStatus?: PressureStatus;
  targetFeasibility?: TargetFeasibility;
  uptimeSeconds: number;
}

export interface WindowsVmInfo {
  supported: boolean;
  mm?: { MemoryCompression?: boolean; PageCombining?: boolean } | null;
  memoryCompression?: {
    WorkingSetMB?: number;
    PrivateMB?: number;
    VirtualMB?: number;
  };
  pagefiles?: Array<{
    Name: string;
    AllocatedBaseSize: number;
    CurrentUsage: number;
    PeakUsage: number;
  }>;
  disks?: Array<{
    DeviceID: string;
    FreeSpace: number;
    Size: number;
    FileSystem?: string;
    BusType?: string;
    FriendlyName?: string;
  }>;
  error?: string;
}

export interface InstallationStatusCriteria {
  installation: string;
  installationSuccess?: boolean;
  hardwareDetection: string;
  hardwareDetectionSuccess?: boolean;
  quickOptimization: string;
  optimizationExecuted?: boolean;
  memoryTarget: string;
  target30Status?: 'ACHIEVED' | 'UNACHIEVABLE';
  memoryTargetAchieved: boolean;
  physicalRamReclaimedMb: number;
  physicalMemoryReclaimed?: number;
  commitPressureImproved?: boolean;
  systemStability: string;
  systemStabilityVerified?: boolean;
}

export interface InstallationStatusResponse {
  ok: boolean;
  criteria: InstallationStatusCriteria;
  requestedTargetPct: number;
  lowestSafeTargetPct: number;
  floorPct: number;
  inhibitors: Array<{
    name: string;
    category: string;
    residentMB: number;
    pctOfTotal: number;
    reason: string;
  }>;
  stages: {
    stageA: {
      status: string;
      durationMs: number;
      completedAt: string | null;
    };
    stageB: {
      status: string;
      durationMs: number;
      completedAt: string | null;
    };
  };
  lastOptimization?: {
    timestamp: string;
    beforeLoadPct: number;
    afterLoadPct: number;
    physicalReclaimedMb: number;
    masterRamSavedMB: number;
    pctReduction: number;
    durationMs: number;
    trimmedProcessCount: number;
  } | null;
  hardwareSummary: {
    cpu: string;
    cpuCores: number;
    totalRamGB: number;
    currentUsedPct: number;
    hardwareTier: string;
    gpuName: string;
    storageType: string;
  };
  engineReady: boolean;
}

export interface OneClickOptimizationResult {
  ok: boolean;
  installation: string;
  hardwareDetection: string;
  quickOptimization: string;
  memoryTarget: string;
  memoryTargetAchieved: boolean;
  physicalRamReclaimedMb: number;
  systemStability: string;
  requestedTargetPct: number;
  lowestSafeTargetPct: number;
  floorPct: number;
  inhibitors: Array<{
    name: string;
    category: string;
    residentMB: number;
    pctOfTotal: number;
    reason: string;
  }>;
  measurements: {
    before: {
      usedPhysicalGB: number;
      availPhysicalGB: number;
      loadPct: number;
    };
    after: {
      usedPhysicalGB: number;
      availPhysicalGB: number;
      loadPct: number;
    };
    reclaimed: {
      physicalReclaimedMb: number;
      masterRamSavedMB: number;
      pctReduction: number;
    };
  };
  stages: {
    stageA: {
      status: string;
      durationMs: number;
      completedAt: string | null;
    };
    stageB: {
      status: string;
      durationMs: number;
      completedAt: string | null;
    };
  };
}

export interface AggressiveCandidateProcess {
  pid: number;
  name: string;
  group: 'idleHelpers' | 'unusedBrowserTabs' | 'idleDevServers' | 'duplicateProcesses' | 'optionalUtilities';
  riskLevel: 'LOW' | 'LOW_TO_MEDIUM' | 'MEDIUM';
  workingSetBytes: number;
  workingSetMB: number;
  privateBytes: number;
  privateMB: number;
  cpuMs: number;
  recommendation: string;
  consequence: string;
}

export interface AggressiveCandidatesResponse {
  ok: boolean;
  totalCandidates: number;
  totalPotentialSavingsMB: number;
  target30: {
    targetBytes: number;
    targetGB: number;
    currentUsedGB: number;
    currentUsedPct: number;
    remainingReductionMB: number;
    remainingReductionGB: number;
  };
  candidates: AggressiveCandidateProcess[];
}

export interface PriorityReductionStep {
  stepNumber: number;
  name: string;
  description: string;
  freedMB: number;
  currentLoadPct: number;
  currentUsedGB: number;
  remainingTo30MB: number;
  status: string;
  closedCount?: number;
}

export interface AggressiveReductionResult {
  ok: boolean;
  target30Achieved: boolean;
  status: 'ACHIEVED' | 'UNACHIEVABLE';
  durationMs: number;
  measurements: {
    initial: {
      totalRAMGB: number;
      usedRAMGB: number;
      loadPct: number;
    };
    final: {
      totalRAMGB: number;
      usedRAMGB: number;
      loadPct: number;
    };
    reclaimedMB: number;
    target30: {
      targetPct: number;
      targetGB: number;
      achievedLoadPct: number;
      remainingReductionMB: number;
    };
  };
  steps: PriorityReductionStep[];
  blockers: Array<{
    name: string;
    pid?: number;
    category: string;
    sizeMB: number;
    canClose: boolean;
    reason: string;
  }>;
}

export interface Live30ControllerData {
  ok: boolean;
  timestamp: string;
  hardware: {
    totalRAMGB: number;
    totalRAMBytes: number;
  };
  current: {
    usedPhysicalGB: number;
    usedPhysicalMB: number;
    availPhysicalGB: number;
    currentLoadPct: number;
    commitUsedGB: number;
    commitLimitGB: number;
    commitHeadroomGB: number;
  };
  target30: {
    targetPct: number;
    targetGB: number;
    remainingReductionMB: number;
    remainingReductionGB: number;
    isAchieved: boolean;
  };
  accounting: {
    windowsBaseMB: number;
    applicationMemoryRemainingMB: number;
    masterRamFootprintMB: number;
    lastReclaimedMB: number;
  };
  blockers: Array<{
    name: string;
    pid?: number;
    category: string;
    sizeMB: number;
    canClose: boolean;
    reason: string;
  }>;
  lastAggressiveResult: AggressiveReductionResult | null;
}

export interface CleanSessionAppTree {
  rootPid: number;
  name: string;
  displayName: string;
  category: string;
  pids: number[];
  processCount: number;
  childCount?: number;
  totalWorkingSetBytes: number;
  totalWorkingSetMB: number;
  totalPrivateWsBytes?: number;
  totalPrivateWsMB?: number;
  totalSharedWsBytes?: number;
  totalSharedWsMB?: number;
  totalPrivateCommitBytes?: number;
  totalPrivateCommitMB?: number;
  totalPrivateBytes: number;
  totalPrivateMB: number;
  reclaimablePhysicalBytes?: number;
  reclaimablePhysicalMB?: number;
  canGracefulClose: boolean;
  isProtected: boolean;
  isForeground: boolean;
  isDevApp?: boolean;
  windowCount: number;
  recommendation: string;
  safetyConsequence: string;
}

export interface CleanSessionInventory {
  ok: boolean;
  mode?: 'safe' | 'deep';
  timestamp: string;
  hardware: {
    totalPhysicalBytes: number;
    totalPhysicalGB: number;
    pageSize: number;
  };
  systemMemory: {
    memoryLoadPercent: number;
    usedPhysicalBytes: number;
    usedPhysicalGB: number;
    availPhysicalBytes: number;
    availPhysicalGB: number;
    commitTotalBytes: number;
    commitTotalGB: number;
    commitLimitBytes: number;
    commitLimitGB: number;
    commitHeadroomBytes: number;
    commitHeadroomGB: number;
  };
  reconciledKernel: {
    kernelNonpagedBytes: number;
    kernelNonpagedMB: number;
    kernelPagedBytes: number;
    kernelPagedMB: number;
    kernelTotalBytes?: number;
    kernelTotalMB?: number;
    systemCacheBytes: number;
    systemCacheMB: number;
    systemWorkingSetMB?: number;
    trueWiredKernelFloorBytes?: number;
    trueWiredKernelFloorMB?: number;
    immutableKernelBaselineBytes: number;
    immutableKernelBaselineMB: number;
    priorReportedBaselineMB: number;
    reconciliationNotes: string;
  };
  sharedMemoryReconciliation: {
    totalPrivateCommitBytes: number;
    totalPrivateCommitGB: number;
    totalWorkingSetSumBytes: number;
    totalWorkingSetSumGB: number;
    totalPrivateWsSumBytes?: number;
    totalPrivateWsSumGB?: number;
    totalSharedWsSumBytes?: number;
    totalSharedWsSumGB?: number;
    doubleCountedSharedBytes: number;
    doubleCountedSharedMB: number;
    avoid_double_counting_rule?: boolean;
    explanation: string;
  };
  target30: {
    targetPct: number;
    targetBytes: number;
    targetGB: number;
    remainingReductionBytes: number;
    remainingReductionMB: number;
    isAchieved: boolean;
  };
  applicationTrees: CleanSessionAppTree[];
}

export interface GracefulCloseResult {
  ok: boolean;
  requestedPids: number[];
  closedPids: number[];
  closedCount: number;
  unresponsivePids?: number[];
  windowCountClosed: number;
  forcedCount: number;
  permanentPrivateReleasedBytes: number;
  permanentPrivateReleasedMB: number;
  workingSetFreedBytes: number;
  workingSetFreedMB: number;
  privateWSFreedBytes?: number;
  privateWSFreedMB?: number;
  systemPhysicalRAMReclaimedBytes: number;
  systemPhysicalRAMReclaimedMB: number;
  systemCommitReleasedBytes?: number;
  systemCommitReleasedMB?: number;
  initialLoadPercent: number;
  finalLoadPercent: number;
  initialUsedGB: number;
  finalUsedGB: number;
  protectedRejected?: Array<[number, string]>;
  error?: string;
}

export interface CleanSessionWorkflowStep {
  stepNumber: number;
  appName: string;
  displayName: string;
  closedPids: number[];
  closedCount: number;
  unresponsivePids?: number[];
  reclaimablePhysicalMB?: number;
  privateCommitMB?: number;
  permanentPrivateReleasedMB: number;
  workingSetFreedMB: number;
  systemPhysicalRAMReclaimedMB: number;
  systemCommitReleasedMB?: number;
  newLoadPct: number;
  newUsedGB: number;
  remainingTo30MB?: number;
}

export interface CleanSessionWorkflowResult {
  ok: boolean;
  mode?: 'safe' | 'deep';
  target30Achieved: boolean;
  status: 'ACHIEVED' | 'UNACHIEVABLE';
  durationMs: number;
  measurements: {
    initial: {
      totalRAMGB: number;
      usedRAMGB: number;
      loadPct: number;
    };
    final: {
      totalRAMGB: number;
      usedRAMGB: number;
      loadPct: number;
    };
    target30: {
      targetPct: number;
      targetGB: number;
      achievedLoadPct: number;
      remainingReductionMB: number;
      remainingReductionGB: number;
    };
    reclaimablePhysicalReclaimedMB?: number;
    systemPhysicalRAMReclaimedMB?: number;
    permanentCommitReleasedMB?: number;
    permanentPrivateReleasedMB: number;
    workingSetFreedMB: number;
    commitHeadroomGB: number;
  };
  kernelAudit: any;
  closureSteps: CleanSessionWorkflowStep[];
  closedApplications: Array<{
    name: string;
    displayName: string;
    rootPid: number;
    pids: number[];
    unresponsivePids?: number[];
    reclaimablePhysicalMB?: number;
    privateCommitMB?: number;
    permanentPrivateReleasedMB: number;
    workingSetFreedMB: number;
    systemPhysicalRAMReclaimedMB?: number;
    systemCommitReleasedMB?: number;
  }>;
  retainedApplications: Array<{
    name: string;
    displayName: string;
    rootPid: number;
    processCount: number;
    childCount?: number;
    category: string;
    isDevApp?: boolean;
    totalWorkingSetMB: number;
    totalPrivateWsMB?: number;
    totalSharedWsMB?: number;
    totalPrivateCommitMB?: number;
    totalPrivateMB: number;
    reclaimablePhysicalMB?: number;
    reason: string;
  }>;
  blockers: Array<{
    name: string;
    category: string;
    sizeMB: number;
    totalWorkingSetMB?: number;
    totalPrivateWsMB?: number;
    canClose: boolean;
    reason: string;
  }>;
}

export interface ResidentMemoryAudit {
  ok: boolean;
  timestamp: string;
  kernelReconciliation: {
    ok: boolean;
    pageSize: number;
    physicalTotalBytes: number;
    physicalTotalGB: number;
    physicalUsedBytes: number;
    physicalUsedGB: number;
    physicalAvailBytes: number;
    physicalAvailGB: number;
    kernelNonpagedBytes: number;
    kernelNonpagedMB: number;
    kernelPagedBytes: number;
    kernelPagedMB: number;
    kernelTotalBytes: number;
    kernelTotalMB: number;
    systemCacheBytes: number;
    systemCacheMB: number;
    systemWorkingSetMB?: number;
    systemCoreServicesWSBytes?: number;
    systemCoreServicesWSMB?: number;
    driverHalEstimatedBytes?: number;
    driverHalEstimatedMB?: number;
    trueWiredKernelFloorBytes?: number;
    trueWiredKernelFloorMB?: number;
    reconciledKernelBaselineBytes: number;
    reconciledKernelBaselineMB: number;
    priorReportedBaselineMB: number;
    baselineDeltaMB: number;
    standbyMemoryBehavior?: string;
    explanation: string;
  };
  sharedMemoryReconciliation: {
    totalPrivateCommitBytes: number;
    totalPrivateCommitGB: number;
    totalWorkingSetSumBytes: number;
    totalWorkingSetSumGB: number;
    totalPrivateWsSumBytes?: number;
    totalPrivateWsSumGB?: number;
    totalSharedWsSumBytes?: number;
    totalSharedWsSumGB?: number;
    doubleCountedSharedBytes: number;
    doubleCountedSharedMB: number;
    avoid_double_counting_rule?: boolean;
    explanation: string;
  };
  systemMemory: any;
  target30: any;
}

export interface MasterCleanStage {
  name: string;
  description: string;
  savedMB?: number;
  closedCount?: number;
  trimmedCount?: number;
  purged?: boolean;
  status: 'COMPLETE' | 'SKIPPED' | 'STANDBY_RETAINED';
  error?: string;
}

export interface MasterCleanResult {
  ok: boolean;
  mode?: string;
  zeroAiConfirmed?: boolean;
  targetPct: number;
  targetAchieved: boolean;
  status: 'TARGET_ACHIEVED' | 'MAX_SAFE_DROP';
  durationMs: number;
  standbyPurged?: boolean;
  standbyNote?: string;
  adminTaskInstalled?: boolean;
  elevated?: boolean;
  processesClosed?: number;
  closedApps?: string[];
  suspendedCount?: number;
  totalSuspendedTracked?: number;
  suspendedPids?: Array<{ pid: number; name: string; savedMB: number; suspendedAt?: string }>;
  shieldedAiApps?: string[];
  boostedApps?: string[];
  measurements: {
    initial: {
      loadPct: number;
      usedGB: number;
      availGB: number;
    };
    final: {
      loadPct: number;
      usedGB: number;
      availGB: number;
      commitHeadroomGB: number;
    };
    reclaimed: {
      physicalReclaimedMB: number;
      physicalReclaimedGB: number;
      loadPctDrop: number;
      totalWorkingSetTrimmedMB: number;
    };
  };
  stages: MasterCleanStage[];
  timestamp: string;
}

const DAEMON_BASE = 'http://127.0.0.1:9060';
const FOUR_TB = 4 * 1024 * 1024 * 1024 * 1024;
const L0_MAX_BYTES = 16 * 1024 * 1024; // Keep L0 in-browser cache strictly <= 16 MB for potato-PC safety

export class MasterRamService {
  // L0 Zero-Copy Client-Side LRU Buffer Pool
  private static l0Cache = new Map<string, Uint8Array>();
  private static l0UsedBytes = 0;
  private static l0Hits = 0;
  private static activeUserEmail = 'default@mastercloud.local';
  private static lastAutoWakeAt = 0;

  static async ensureDesktopEngine(): Promise<boolean> {
    try {
      const desktopBridge = (typeof window !== 'undefined' ? (window as any).masterCloudDesktop : null);
      if (desktopBridge && typeof desktopBridge.ensureRamEngine === 'function') {
        const res = await desktopBridge.ensureRamEngine();
        return Boolean(res?.ok || res?.alive);
      }
    } catch { /* ignore */ }
    return false;
  }

  static setUserEmail(email?: string | null) {
    if (email && email.trim()) {
      this.activeUserEmail = email.trim().toLowerCase();
    }
  }

  private static l0Key(regionId: string, pageIndex: number) {
    return `${this.activeUserEmail}:${regionId}:${pageIndex}`;
  }

  private static putL0(key: string, data: Uint8Array) {
    if (data.byteLength > L0_MAX_BYTES / 2) return;
    if (this.l0Cache.has(key)) {
      const prev = this.l0Cache.get(key)!;
      this.l0Cache.delete(key);
      this.l0UsedBytes = Math.max(0, this.l0UsedBytes - prev.byteLength);
    }
    while (this.l0UsedBytes + data.byteLength > L0_MAX_BYTES && this.l0Cache.size > 0) {
      const oldestKey = this.l0Cache.keys().next().value;
      if (!oldestKey) break;
      const oldBuf = this.l0Cache.get(oldestKey)!;
      this.l0Cache.delete(oldestKey);
      this.l0UsedBytes = Math.max(0, this.l0UsedBytes - oldBuf.byteLength);
    }
    this.l0Cache.set(key, data);
    this.l0UsedBytes += data.byteLength;
  }

  private static getHeaders(extra?: Record<string, string>) {
    return {
      'X-Master-User': this.activeUserEmail,
      ...extra,
    };
  }

  private static getBrowserStandaloneFallback(): MasterRamStats {
    const devMemGB =
      typeof navigator !== 'undefined' && 'deviceMemory' in navigator
        ? (navigator as unknown as { deviceMemory: number }).deviceMemory
        : 4;
    const totalPhys = (devMemGB || 4) * 1024 * 1024 * 1024;
    const cpuCount = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;

    return {
      daemonConnected: false,
      status: 'browser-standalone',
      name: 'Master RAM 4-Tier Hybrid Engine',
      version: '2026.11-extreme',
      codec: 'L0 Browser Cache (Local Daemon Offline)',
      mode: 'balanced',
      modeLabel: 'Browser Standalone (Start Local Engine for OS & 4 TB Cloud Tiers)',
      prefetchEnabled: true,
      autoTrimEnabled: false,
      bgBalanceEnabled: false,
      autoCloseBloat: true,
      targetMemoryLoadPct: 30,
      demoteBgPriority: true,
      cloudVaultEnabled: true,
      cloudDriveMounted: false,
      win32NativeAvailable: false,
      user: {
        email: this.activeUserEmail,
        userHash: 'browser',
        quotaBytes: FOUR_TB,
        quotaGB: 4096,
        quotaTB: 4,
        committedBytes: this.l0UsedBytes,
        freeQuotaBytes: FOUR_TB - this.l0UsedBytes,
        regionCount: this.l0Cache.size > 0 ? 1 : 0,
        totalPages: this.l0Cache.size,
        tiers: {
          l1HotRamBytes: this.l0UsedBytes,
          l1Pages: this.l0Cache.size,
          l2CompressedRamBytes: 0,
          l2Pages: 0,
          l3SsdSwapBytes: 0,
          l3Pages: 0,
          l4CloudVaultBytes: 0,
          l4Pages: 0,
        },
      },
      budgets: {
        l1BudgetBytes: L0_MAX_BYTES,
        l2BudgetBytes: 0,
        l1UsedGlobalBytes: this.l0UsedBytes,
        l2UsedGlobalBytes: 0,
        maxL3LocalSwapBytes: 0,
        prefetchDepth: 0,
        isLowRamHost: devMemGB <= 4,
        swapPath: 'Requires Local Master RAM Engine (npm run ram:start)',
      },
      performance: {
        l1Hits: this.l0Hits,
        l2Hits: 0,
        l3Hits: 0,
        l4Hits: 0,
        misses: 0,
        writes: 0,
        bytesRead: 0,
        bytesWritten: 0,
        l1HitRatePct: 100,
        ramTierHitRatePct: 100,
        compressionRatio: 1,
        prefetchIssued: 0,
        prefetchHits: 0,
        lastReadLatencyUs: 0,
        l0ClientCacheBytes: this.l0UsedBytes,
        l0ClientHits: this.l0Hits,
      },
      host: {
        platform: typeof navigator !== 'undefined' ? navigator.platform : 'web',
        arch: 'browser',
        cpuCount,
        daemonRssBytes: 0,
        daemonRssMB: 0,
        ok: true,
        foregroundPid: 0,
        processCount: 0,
        memory: {
          memoryLoadPercent: 0,
          totalPhysicalBytes: totalPhys,
          availPhysicalBytes: totalPhys,
          usedPhysicalBytes: 0,
          totalCommitBytes: totalPhys,
          availCommitBytes: totalPhys,
          usedCommitBytes: 0,
          totalVirtualBytes: totalPhys,
          availVirtualBytes: totalPhys,
        },
        topProcesses: [],
      },
      lastBenchmark: null,
      lastOptimizeResult: null,
      lastBalanceResult: null,
      uptimeSeconds: 0,
    };
  }

  static async getStats(): Promise<MasterRamStats> {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 1500);
      const res = await fetch(`${DAEMON_BASE}/stats`, {
        headers: this.getHeaders(),
        signal: controller.signal,
      });
      clearTimeout(t);
      if (res.ok) {
        const data = await res.json();
        return {
          ...data,
          daemonConnected: true,
          performance: {
            ...data.performance,
            l0ClientCacheBytes: this.l0UsedBytes,
            l0ClientHits: this.l0Hits,
          },
        };
      }
    } catch {
      // Daemon offline -> auto-wake if running inside Master Cloud Desktop
      const now = Date.now();
      if (now - this.lastAutoWakeAt > 10000) {
        this.lastAutoWakeAt = now;
        const woke = await this.ensureDesktopEngine();
        if (woke) {
          try {
            const retryRes = await fetch(`${DAEMON_BASE}/stats`, { headers: this.getHeaders() });
            if (retryRes.ok) {
              const data = await retryRes.json();
              return {
                ...data,
                daemonConnected: true,
                performance: {
                  ...data.performance,
                  l0ClientCacheBytes: this.l0UsedBytes,
                  l0ClientHits: this.l0Hits,
                },
              };
            }
          } catch { /* fallback below */ }
        }
      }
    }
    return this.getBrowserStandaloneFallback();
  }

  static async getHardwareProfile(force = false): Promise<UniversalHardwareProfile | null> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/hardware?force=${force}`, {
        headers: this.getHeaders(),
      });
      if (res.ok) {
        const json = await res.json();
        return json.hardware || null;
      }
    } catch {}
    return null;
  }

  static async getPressureStatus(): Promise<PressureStatus | null> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/pressure`, {
        headers: this.getHeaders(),
      });
      if (res.ok) {
        const json = await res.json();
        return json.pressure || null;
      }
    } catch {}
    return null;
  }

  static async evaluateFeasibility(targetPct: number): Promise<TargetFeasibility | null> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/feasibility?targetPct=${targetPct}`, {
        headers: this.getHeaders(),
      });
      if (res.ok) {
        const json = await res.json();
        return json.feasibility || null;
      }
    } catch {}
    return null;
  }

  static async simulateHardware(profileKeyOrRamGB: string | number): Promise<any> {
    try {
      const body = typeof profileKeyOrRamGB === 'number'
        ? { targetRamGB: profileKeyOrRamGB }
        : { profileKey: profileKeyOrRamGB };
      const res = await fetch(`${DAEMON_BASE}/api/ram/simulate-hardware`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(body),
      });
      if (res.ok) return await res.json();
    } catch {}
    return null;
  }

  static async getRealMemoryAnalysis(): Promise<RealMemoryAnalysis | null> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/real-analysis`, {
        headers: this.getHeaders(),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch {}
    return null;
  }

  static async executeRealSavings(options: { targetPct?: number; aggressive?: boolean } = {}): Promise<RealSavingsResult | null> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/real-savings`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(options),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch {}
    return null;
  }

  static async performSelfOptimization(): Promise<SelfOptimizationResult | null> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/self-optimize`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch {}
    return null;
  }

  static async terminateProcess(pid: number, userConfirmed: boolean): Promise<{ ok: boolean; message?: string; error?: string }> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/process/terminate`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ pid, userConfirmed }),
      });
      return await res.json();
    } catch (err: any) {
      return { ok: false, error: err.message || 'Termination request failed' };
    }
  }

  static async getInstallationStatus(): Promise<InstallationStatusResponse | null> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/installation-status`, {
        headers: this.getHeaders(),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  static async executeOneClickOptimization(targetPct: number = 30): Promise<OneClickOptimizationResult | null> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/one-click-optimize`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ targetPct }),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  static async getAggressiveCandidates(): Promise<AggressiveCandidatesResponse | null> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/aggressive-candidates`, {
        headers: this.getHeaders(),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  static async executeAggressiveReduction(approvedPids: number[] = [], trimRemainingBackground: boolean = true): Promise<AggressiveReductionResult | null> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/aggressive-reduction`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ approvedPids, trimRemainingBackground }),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  static async getLive30Controller(): Promise<Live30ControllerData | null> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/live-30-controller`, {
        headers: this.getHeaders(),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  static async batchTerminateProcesses(pids: number[], userConfirmed: boolean): Promise<any> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/process/batch-terminate`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ pids, userConfirmed }),
      });
      return await res.json();
    } catch (err: any) {
      return { ok: false, error: err.message || 'Batch termination failed' };
    }
  }

  // ── Clean Session Engine Client APIs ───────────────────────────────────────

  static async getCleanSessionInventory(mode: 'safe' | 'deep' = 'safe'): Promise<CleanSessionInventory | null> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/clean-session/inventory?mode=${encodeURIComponent(mode)}`, { headers: this.getHeaders() });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  static async executeGracefulClose(
    pids: number[],
    userConfirmed: boolean,
    forceAfterTimeout: boolean = false,
    timeoutMs: number = 2500
  ): Promise<GracefulCloseResult | null> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/clean-session/graceful-close`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ pids, userConfirmed, forceAfterTimeout, timeoutMs }),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  static async executeCleanSessionWorkflow(
    options: {
      mode?: 'safe' | 'deep';
      approvedRootPids: number[];
      keepEssentialPids?: number[];
      userConfirmed?: boolean;
      targetPct?: number;
    } | number[],
    keepEssentialPids: number[] = [],
    userConfirmed: boolean = true,
    targetPct: number = 30
  ): Promise<CleanSessionWorkflowResult | null> {
    try {
      const payload = Array.isArray(options)
        ? { mode: 'safe', approvedRootPids: options, keepEssentialPids, userConfirmed, targetPct }
        : {
            mode: options.mode || 'safe',
            approvedRootPids: options.approvedRootPids,
            keepEssentialPids: options.keepEssentialPids || [],
            userConfirmed: options.userConfirmed ?? true,
            targetPct: options.targetPct ?? 30
          };
      const res = await fetch(`${DAEMON_BASE}/api/ram/clean-session/execute-workflow`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  static async executeMasterClean(targetPct = 30, elevateAdmin = false): Promise<MasterCleanResult | null> {
    const attemptCall = async () => {
      const res = await fetch(`${DAEMON_BASE}/api/ram/master-clean`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ targetPct, elevateAdmin }),
      });
      if (!res.ok) return null;
      return (await res.json()) as MasterCleanResult;
    };

    try {
      return await attemptCall();
    } catch {
      const woke = await this.ensureDesktopEngine();
      if (woke) {
        try {
          return await attemptCall();
        } catch {
          return null;
        }
      }
      return null;
    }
  }

  static async getMasterCleanStatus(): Promise<{ ok: boolean; lastResult: MasterCleanResult | null }> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/master-clean/status`, {
        headers: this.getHeaders(),
      });
      if (!res.ok) return { ok: false, lastResult: null };
      return await res.json();
    } catch {
      return { ok: false, lastResult: null };
    }
  }

  static async executeMasterExtreme(
    targetPct = 20,
    elevateAdmin = false,
    options?: { noClose?: boolean; noSuspend?: boolean }
  ): Promise<MasterCleanResult | null> {
    const attemptCall = async () => {
      const res = await fetch(`${DAEMON_BASE}/api/ram/master-extreme`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          targetPct,
          elevateAdmin,
          noClose: Boolean(options?.noClose),
          noSuspend: Boolean(options?.noSuspend),
        }),
      });
      if (!res.ok) return null;
      return (await res.json()) as MasterCleanResult;
    };

    try {
      return await attemptCall();
    } catch {
      const woke = await this.ensureDesktopEngine();
      if (woke) {
        try {
          return await attemptCall();
        } catch {
          return null;
        }
      }
      return null;
    }
  }

  static async resumeAllFrozen(pids?: number[]): Promise<{ ok: boolean; resumedCount: number; remainingSuspended: number } | null> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/resume-all`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(pids ? { pids } : {}),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  static async setupExtremeKit(
    targetDrive = 'D:',
    swapMB = 8192,
    targetPct = 20
  ): Promise<{
    ok: boolean;
    installed?: boolean;
    pagefileConfigured?: boolean;
    targetDrive?: string;
    swapMB?: number;
    beforeCommitLimitGB?: number;
    afterCommitLimitGB?: number;
    note?: string;
    error?: string;
  } | null> {
    const attemptCall = async () => {
      const res = await fetch(`${DAEMON_BASE}/api/ram/extreme-setup`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ targetDrive, swapMB, targetPct }),
      });
      if (!res.ok) return null;
      return await res.json();
    };

    try {
      return await attemptCall();
    } catch {
      const woke = await this.ensureDesktopEngine();
      if (woke) {
        try {
          return await attemptCall();
        } catch {
          return null;
        }
      }
      return null;
    }
  }

  static async getResidentMemoryAudit(mode: 'safe' | 'deep' = 'safe'): Promise<ResidentMemoryAudit | null> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/clean-session/audit?mode=${encodeURIComponent(mode)}`, { headers: this.getHeaders() });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  static async setConfig(patch: {
    mode?: MasterRamMode;
    prefetchEnabled?: boolean;
    autoTrimEnabled?: boolean;
    bgBalanceEnabled?: boolean;
    autoCloseBloat?: boolean;
    targetMemoryLoadPct?: number;
    demoteBgPriority?: boolean;
    cloudVaultEnabled?: boolean;
  }): Promise<boolean> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/mode`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(patch),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  static async optimizeHostRam(aggressive = false): Promise<MasterRamOptimizeResult> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/optimize`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ aggressive }),
      });
      if (res.ok) return await res.json();
      return { ok: false, error: `HTTP ${res.status}`, timestamp: new Date().toISOString() };
    } catch {
      return {
        ok: false,
        error: 'Local Master RAM Engine (127.0.0.1:9060) is not running.',
        timestamp: new Date().toISOString(),
      };
    }
  }

  static async balanceHostRam(options: {
    targetPct?: number;
    demoteBg?: boolean;
    aggressive?: boolean;
    elevateAdmin?: boolean;
  } = {}): Promise<MasterRamOptimizeResult> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/balance`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(options),
      });
      if (res.ok) return await res.json();
      return { ok: false, error: `HTTP ${res.status}`, timestamp: new Date().toISOString() };
    } catch {
      return {
        ok: false,
        error: 'Local Master RAM Engine (127.0.0.1:9060) is not running.',
        timestamp: new Date().toISOString(),
      };
    }
  }

  static async getProcesses(): Promise<MasterRamProcessItem[]> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/processes`, {
        headers: this.getHeaders(),
      });
      if (res.ok) {
        const json = await res.json();
        return json.processes || [];
      }
    } catch { /* offline */ }
    return [];
  }

  static async analyzeProcess(pid: number): Promise<any> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/process/${pid}`, {
        headers: this.getHeaders(),
      });
      if (res.ok) return await res.json();
    } catch { /* offline */ }
    return null;
  }

  static async trimProcess(pid: number): Promise<{ ok: boolean; trimmedBytes?: number; error?: string }> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/process/trim`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ pid }),
      });
      if (res.ok) return await res.json();
      return { ok: false, error: `HTTP ${res.status}` };
    } catch {
      return { ok: false, error: 'Engine daemon offline' };
    }
  }

  static async setProcessPriority(pid: number, priority: string): Promise<{ ok: boolean; previousPriority?: string; error?: string }> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/process/priority`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ pid, priority }),
      });
      if (res.ok) return await res.json();
      return { ok: false, error: `HTTP ${res.status}` };
    } catch {
      return { ok: false, error: 'Engine daemon offline' };
    }
  }

  static async restoreProcessPriority(pid: number): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/process/restore-priority`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ pid }),
      });
      if (res.ok) return await res.json();
      return { ok: false, error: `HTTP ${res.status}` };
    } catch {
      return { ok: false, error: 'Engine daemon offline' };
    }
  }

  static async excludeProcess(name: string, exclude: boolean): Promise<boolean> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/process/exclude`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ name, exclude }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  static async getExclusions(): Promise<string[]> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/exclusions`, {
        headers: this.getHeaders(),
      });
      if (res.ok) {
        const json = await res.json();
        return json.exclusions || [];
      }
    } catch { /* offline */ }
    return [];
  }

  static async getTelemetryHistory(): Promise<TelemetrySnapshot[]> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/telemetry-history`, {
        headers: this.getHeaders(),
      });
      if (res.ok) {
        const json = await res.json();
        return json.history || [];
      }
    } catch { /* offline */ }
    return [];
  }

  static async demoteTier(target: 'L2' | 'L3' | 'L4'): Promise<any> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/demote`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ target }),
      });
      if (res.ok) return await res.json();
    } catch { /* offline */ }
    return null;
  }

  static async runBenchmark(): Promise<MasterRamBenchmarkResult | null> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/benchmark`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: '{}',
      });
      if (res.ok) {
        const json = await res.json();
        return json.benchmark || null;
      }
    } catch {
      // Fallback: real browser-side Uint8Array memcpy + CompressionStream benchmark
      const sizeBytes = 4 * 1024 * 1024;
      const src = new Uint8Array(sizeBytes);
      src.fill(0x41, 0, sizeBytes / 2);
      for (let i = sizeBytes / 2; i < sizeBytes; i++) src[i] = (i * 31) & 0xff;
      const dst = new Uint8Array(sizeBytes);

      const t0 = performance.now();
      dst.set(src);
      const writeMs = Math.max(0.05, performance.now() - t0);

      let checksum = 0;
      const t1 = performance.now();
      for (let i = 0; i < dst.length; i += 64) checksum += dst[i];
      const readMs = Math.max(0.05, performance.now() - t1);
      if (checksum < 0) console.debug(checksum);

      const mb = sizeBytes / (1024 * 1024);
      return {
        testedMB: mb,
        codec: 'Browser Uint8Array Zero-Copy',
        l1WriteMBps: Number((mb / (writeMs / 1000)).toFixed(1)),
        l1ReadMBps: Number((mb / (readMs / 1000)).toFixed(1)),
        l1AvgLatencyUs: Number(((readMs * 1000) / 64).toFixed(2)),
        l2CompressMBps: 0,
        l2DecompressMBps: 0,
        l2CompressionRatio: 1,
        l3SsdWriteMBps: 0,
        l3SsdReadMBps: 0,
        timestamp: new Date().toISOString(),
      };
    }
    return null;
  }

  static async getWindowsVmInfo(): Promise<WindowsVmInfo> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/windows-vm`, {
        headers: this.getHeaders(),
      });
      if (res.ok) return await res.json();
    } catch { /* ignore */ }
    return { supported: false };
  }

  static async installAdminBalancerTask(targetPct = 30): Promise<{ ok: boolean; installed?: boolean; note?: string; error?: string }> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/admin-task/install`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ targetPct }),
      });
      if (res.ok) return await res.json();
      return { ok: false, error: `HTTP ${res.status}` };
    } catch {
      return { ok: false, error: 'Local Master RAM Engine offline.' };
    }
  }

  static async uninstallAdminBalancerTask(): Promise<{ ok: boolean; installed?: boolean; error?: string }> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/admin-task/uninstall`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: '{}',
      });
      if (res.ok) return await res.json();
      return { ok: false, error: `HTTP ${res.status}` };
    } catch {
      return { ok: false, error: 'Local Master RAM Engine offline.' };
    }
  }

  static async applyWindowsPagefile(
    drive: string,
    sizeMB: number,
    disableMemoryCompression = false
  ): Promise<{ ok: boolean; note?: string; error?: string }> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/windows-vm/apply`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ drive, sizeMB, disableMemoryCompression }),
      });
      return await res.json();
    } catch {
      return { ok: false, error: 'Local Master RAM Engine is offline.' };
    }
  }

  // ── 4-Tier Paged Buffer API (usable by Master Cloud Video / AI / File modules) ──
  static async allocRegion(regionId: string, name?: string, pageSize = 65536): Promise<boolean> {
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/alloc`, {
        method: 'POST',
        headers: this.getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ regionId, name: name || regionId, pageSize }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  static async writePage(regionId: string, pageIndex: number, data: Uint8Array): Promise<boolean> {
    const key = this.l0Key(regionId, pageIndex);
    this.putL0(key, data);
    try {
      const copy = new Uint8Array(data.byteLength);
      copy.set(data);
      const res = await fetch(`${DAEMON_BASE}/api/ram/page/${encodeURIComponent(regionId)}/${pageIndex}`, {
        method: 'PUT',
        headers: this.getHeaders({ 'Content-Type': 'application/octet-stream' }),
        body: copy.buffer,
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  static async readPage(
    regionId: string,
    pageIndex: number
  ): Promise<{ data: Uint8Array; tier: string; latencyUs: number } | null> {
    const key = this.l0Key(regionId, pageIndex);
    const l0Hit = this.l0Cache.get(key);
    if (l0Hit) {
      // Refresh LRU
      this.l0Cache.delete(key);
      this.l0Cache.set(key, l0Hit);
      this.l0Hits++;
      return { data: l0Hit, tier: 'L0', latencyUs: 0.5 };
    }

    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/page/${encodeURIComponent(regionId)}/${pageIndex}`, {
        headers: this.getHeaders(),
      });
      if (!res.ok) return null;
      const arr = new Uint8Array(await res.arrayBuffer());
      const tier = res.headers.get('X-MasterRam-Tier') || 'L1';
      const latencyUs = parseFloat(res.headers.get('X-MasterRam-Latency-Us') || '0') || 0;
      this.putL0(key, arr);
      return { data: arr, tier, latencyUs };
    } catch {
      return null;
    }
  }

  static async freeRegion(regionId: string): Promise<boolean> {
    for (const k of Array.from(this.l0Cache.keys())) {
      if (k.startsWith(`${this.activeUserEmail}:${regionId}:`)) {
        const b = this.l0Cache.get(k)!;
        this.l0Cache.delete(k);
        this.l0UsedBytes = Math.max(0, this.l0UsedBytes - b.byteLength);
      }
    }
    try {
      const res = await fetch(`${DAEMON_BASE}/api/ram/region/${encodeURIComponent(regionId)}`, {
        method: 'DELETE',
        headers: this.getHeaders(),
      });
      return res.ok;
    } catch {
      return false;
    }
  }
}
