import fileSaver from "file-saver";
import { formatTimestampForFilename } from "./timezone.ts";
import type {
  ServiceRule,
  DrugRule,
  MachineServiceRule,
  WarningCategory,
} from "./xml3-duration.ts";
import type { TelegramConfig } from "./telegram.ts";
import type { Tt12UnitData } from "./tt12-library.ts";
import type { Icd9ServiceMapping } from "./icd9-cm-services-data.ts";
import type { CorrectionItem } from "./correction-plan.ts";

const saveAs =
  typeof fileSaver === "function"
    ? fileSaver
    : (fileSaver as unknown as { saveAs: typeof fileSaver }).saveAs || fileSaver;

export type ColumnWidths = Record<string, number>;

export type TabColumnState = {
  widths: Record<string, number>;
  visible: Record<string, boolean>;
};

export type AllTabsColumnConfig = Record<string, TabColumnState>;

export type BackupSectionKey =
  "library" | "tt12" | "icd9" | "correctionPlan" | "auditConfig" | "telegram";

export const ALL_BACKUP_SECTIONS: BackupSectionKey[] = [
  "library",
  "tt12",
  "icd9",
  "correctionPlan",
  "auditConfig",
  "telegram",
];

export type BackupAuditConfig = {
  groupCodes?: string[];
  onlyWarnings?: boolean;
  checkTimeOverlap?: boolean;
  checkMaBenhKtForDoiTuong?: boolean;
  onlyPtttIcd9?: boolean;
  minBedOverlapMinutes?: number;
  warningColors?: Record<WarningCategory, string>;
  theme?: string;
  font?: string;
  reportFacilityName?: string;
  columnWidths?: ColumnWidths;
  columnsConfig?: AllTabsColumnConfig;
};

export type FullAppConfig = {
  version: string;
  createdAt: string;
  type: "nsn_xmlcheck_full_config" | "nsn_xmlcheck_library" | "nsn_xmlcheck_partial";
  includedSections?: BackupSectionKey[];
  serviceRules?: ServiceRule[];
  drugRules?: DrugRule[];
  machineRules?: MachineServiceRule[];
  tt12Catalogs?: Record<string, Tt12UnitData>;
  tt12UnitOrder?: string[];
  tt12PriorityUnit?: string;
  tt12ExcludedDepts?: string[];
  icd9Services?: Icd9ServiceMapping[];
  correctionPlan?: CorrectionItem[];
  groupCodes?: string[];
  telegramConfig?: TelegramConfig;
  columnWidths?: ColumnWidths;
  columnsConfig?: AllTabsColumnConfig;
  onlyWarnings?: boolean;
  auditConfig?: BackupAuditConfig;
};

export type FullBackupInput = {
  serviceRules: ServiceRule[];
  drugRules?: DrugRule[];
  machineRules?: MachineServiceRule[];
  tt12Catalogs?: Record<string, Tt12UnitData>;
  tt12UnitOrder?: string[];
  tt12PriorityUnit?: string;
  tt12ExcludedDepts?: string[];
  icd9Services?: Icd9ServiceMapping[];
  correctionPlan?: CorrectionItem[];
  groupCodes: string[];
  telegramConfig?: TelegramConfig;
  columnWidths?: ColumnWidths;
  columnsConfig?: AllTabsColumnConfig;
  onlyWarnings?: boolean;
  auditConfig?: BackupAuditConfig;
};

export function createLibraryBackupContent(
  serviceRules: ServiceRule[],
  drugRules: DrugRule[] = [],
  machineRules: MachineServiceRule[] = [],
): string {
  const payload = {
    version: "2.30.0",
    type: "nsn_xmlcheck_library" as const,
    includedSections: ["library"] as BackupSectionKey[],
    createdAt: new Date().toISOString(),
    serviceItemCount: serviceRules.length,
    drugItemCount: drugRules.length,
    machineItemCount: machineRules.length,
    totalItemCount: serviceRules.length + drugRules.length + machineRules.length,
    serviceRules,
    drugRules,
    machineRules,
  };
  return JSON.stringify(payload, null, 2);
}

export function createFullConfigBackupContent(
  config: FullBackupInput,
  sections?: BackupSectionKey[],
): string {
  const activeSections =
    sections && sections.length > 0 ? sections : ([...ALL_BACKUP_SECTIONS] as BackupSectionKey[]);
  const has = (k: BackupSectionKey) => activeSections.includes(k);
  const isFull = activeSections.length === ALL_BACKUP_SECTIONS.length;

  const payload: FullAppConfig = {
    version: "2.30.0",
    type: isFull ? "nsn_xmlcheck_full_config" : "nsn_xmlcheck_partial",
    includedSections: activeSections,
    createdAt: new Date().toISOString(),
  };

  if (has("library")) {
    payload.serviceRules = config.serviceRules;
    payload.drugRules = config.drugRules ?? [];
    payload.machineRules = config.machineRules ?? [];
  }

  if (has("tt12")) {
    if (config.tt12Catalogs) payload.tt12Catalogs = config.tt12Catalogs;
    if (config.tt12UnitOrder) payload.tt12UnitOrder = config.tt12UnitOrder;
    if (config.tt12PriorityUnit) payload.tt12PriorityUnit = config.tt12PriorityUnit;
    if (config.tt12ExcludedDepts) payload.tt12ExcludedDepts = config.tt12ExcludedDepts;
  }

  if (has("icd9") && config.icd9Services) {
    payload.icd9Services = config.icd9Services;
  }

  if (has("correctionPlan") && config.correctionPlan) {
    payload.correctionPlan = config.correctionPlan;
  }

  if (has("auditConfig")) {
    payload.groupCodes = config.groupCodes;
    payload.columnWidths = config.columnWidths;
    payload.columnsConfig = config.columnsConfig;
    payload.onlyWarnings = config.onlyWarnings;
    payload.auditConfig = {
      groupCodes: config.groupCodes,
      onlyWarnings: config.onlyWarnings,
      columnWidths: config.columnWidths,
      columnsConfig: config.columnsConfig,
      ...config.auditConfig,
    };
  }

  if (has("telegram") && config.telegramConfig) {
    payload.telegramConfig = config.telegramConfig;
  }

  return JSON.stringify(payload, null, 2);
}

export function exportLibraryBackup(
  serviceRules: ServiceRule[],
  drugRules: DrugRule[] = [],
  machineRules: MachineServiceRule[] = [],
): void {
  const json = createLibraryBackupContent(serviceRules, drugRules, machineRules);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const filename = `${formatTimestampForFilename()}_backup_thu_vien_dvkt_thuoc_mamay.json`;
  saveAs(blob, filename);
}

export function exportFullConfigBackup(
  config: FullBackupInput,
  sections?: BackupSectionKey[],
): void {
  const json = createFullConfigBackupContent(config, sections);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const suffix =
    !sections || sections.length === ALL_BACKUP_SECTIONS.length
      ? "backup_toan_bo_ung_dung"
      : `backup_tuy_chon_${sections.join("_")}`;
  const filename = `${formatTimestampForFilename()}_${suffix}.json`;
  saveAs(blob, filename);
}

export type ParsedBackupResult = {
  type: "library" | "full" | "partial";
  availableSections: BackupSectionKey[];
  serviceRules: ServiceRule[];
  drugRules: DrugRule[];
  machineRules?: MachineServiceRule[];
  tt12Catalogs?: Record<string, Tt12UnitData>;
  tt12UnitOrder?: string[];
  tt12PriorityUnit?: string;
  tt12ExcludedDepts?: string[];
  icd9Services?: Icd9ServiceMapping[];
  correctionPlan?: CorrectionItem[];
  groupCodes?: string[];
  telegramConfig?: TelegramConfig;
  columnWidths?: ColumnWidths;
  columnsConfig?: AllTabsColumnConfig;
  onlyWarnings?: boolean;
  auditConfig?: BackupAuditConfig;
  createdAt?: string;
  itemCount: number;
};

export function parseBackupJson(content: string): ParsedBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error("File không đúng định dạng JSON.");
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("Cấu trúc file backup không hợp lệ.");
  }

  const record = parsed as Record<string, unknown>;

  // Parse Service Rules
  let rawServiceRules: unknown[] = [];
  if (Array.isArray(parsed)) {
    rawServiceRules = parsed;
  } else if (Array.isArray(record.serviceRules)) {
    rawServiceRules = record.serviceRules;
  } else if (Array.isArray(record.rules)) {
    rawServiceRules = record.rules;
  }

  const validServiceRules: ServiceRule[] = rawServiceRules
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) &&
        typeof (item as Record<string, unknown>).MA_DICH_VU === "string" &&
        ((item as Record<string, unknown>).MA_DICH_VU as string).trim().length > 0 &&
        ((item as Record<string, unknown>).maxMinutes === null ||
          (typeof (item as Record<string, unknown>).maxMinutes === "number" &&
            Number.isFinite((item as Record<string, unknown>).maxMinutes as number) &&
            ((item as Record<string, unknown>).maxMinutes as number) >= 0)),
    )
    .map((item) => ({
      MA_DICH_VU: String(item.MA_DICH_VU).trim(),
      TEN_DICH_VU: typeof item.TEN_DICH_VU === "string" ? item.TEN_DICH_VU.trim() : "",
      minMinutes:
        item.minMinutes === undefined || item.minMinutes === null
          ? undefined
          : typeof item.minMinutes === "number" &&
              Number.isFinite(item.minMinutes) &&
              item.minMinutes >= 0
            ? Number(item.minMinutes)
            : undefined,
      maxMinutes: item.maxMinutes === null ? null : Number(item.maxMinutes),
    }));

  // Parse Drug Rules
  const rawDrugRules: unknown[] = Array.isArray(record.drugRules) ? record.drugRules : [];
  const validDrugRules: DrugRule[] = rawDrugRules
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) &&
        typeof (item as Record<string, unknown>).MA_THUOC === "string" &&
        ((item as Record<string, unknown>).MA_THUOC as string).trim().length > 0,
    )
    .map((item) => ({
      MA_THUOC: String(item.MA_THUOC).trim(),
      TEN_THUOC: typeof item.TEN_THUOC === "string" ? item.TEN_THUOC.trim() : "",
      excluded: Boolean(item.excluded ?? true),
    }));

  // Parse Machine Rules
  const rawMachineRules: unknown[] = Array.isArray(record.machineRules) ? record.machineRules : [];
  const validMachineRules: MachineServiceRule[] = rawMachineRules
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) &&
        typeof (item as Record<string, unknown>).code === "string" &&
        ((item as Record<string, unknown>).code as string).trim().length > 0,
    )
    .map((item) => ({
      code: String(item.code).trim(),
      name: typeof item.name === "string" ? item.name.trim() : "",
      originalName: typeof item.originalName === "string" ? item.originalName.trim() : undefined,
    }));

  // Parse TT12 Catalogs & Metadata
  const tt12Catalogs =
    record.tt12Catalogs && typeof record.tt12Catalogs === "object"
      ? (record.tt12Catalogs as Record<string, Tt12UnitData>)
      : undefined;
  const tt12UnitOrder = Array.isArray(record.tt12UnitOrder)
    ? record.tt12UnitOrder.map(String)
    : undefined;
  const tt12PriorityUnit =
    typeof record.tt12PriorityUnit === "string" ? record.tt12PriorityUnit.trim() : undefined;
  const tt12ExcludedDepts = Array.isArray(record.tt12ExcludedDepts)
    ? record.tt12ExcludedDepts.map(String)
    : undefined;

  // Parse ICD-9-CM Services
  const icd9Services = Array.isArray(record.icd9Services)
    ? (record.icd9Services as Icd9ServiceMapping[])
    : undefined;

  // Parse Correction Plan
  const correctionPlan = Array.isArray(record.correctionPlan)
    ? (record.correctionPlan as CorrectionItem[])
    : undefined;

  // Parse Audit Config
  const rawAudit =
    record.auditConfig && typeof record.auditConfig === "object"
      ? (record.auditConfig as BackupAuditConfig)
      : undefined;
  const groupCodes = Array.isArray(record.groupCodes)
    ? record.groupCodes.map(String)
    : rawAudit?.groupCodes;
  const columnWidths =
    record.columnWidths && typeof record.columnWidths === "object"
      ? (record.columnWidths as ColumnWidths)
      : rawAudit?.columnWidths;
  const columnsConfig =
    record.columnsConfig && typeof record.columnsConfig === "object"
      ? (record.columnsConfig as AllTabsColumnConfig)
      : rawAudit?.columnsConfig;
  const onlyWarnings =
    typeof record.onlyWarnings === "boolean" ? record.onlyWarnings : rawAudit?.onlyWarnings;

  const rawTg = record.telegramConfig as Record<string, unknown> | undefined;
  const telegramConfig: TelegramConfig | undefined =
    rawTg && typeof rawTg === "object"
      ? {
          botToken: String(rawTg.botToken || ""),
          chatId: String(rawTg.chatId || ""),
          apiHost: typeof rawTg.apiHost === "string" ? rawTg.apiHost : undefined,
          enabled: Boolean(rawTg.enabled),
          autoSendOnAnalysis: Boolean(rawTg.autoSendOnAnalysis),
        }
      : undefined;

  const availableSections: BackupSectionKey[] = [];
  if (
    Array.isArray(record.serviceRules) ||
    Array.isArray(record.rules) ||
    Array.isArray(record.drugRules) ||
    Array.isArray(record.machineRules) ||
    Array.isArray(parsed)
  ) {
    availableSections.push("library");
  }
  if (tt12Catalogs || tt12UnitOrder || tt12PriorityUnit || tt12ExcludedDepts) {
    availableSections.push("tt12");
  }
  if (icd9Services) {
    availableSections.push("icd9");
  }
  if (correctionPlan) {
    availableSections.push("correctionPlan");
  }
  if (
    rawAudit ||
    groupCodes ||
    columnsConfig ||
    columnWidths ||
    typeof onlyWarnings === "boolean"
  ) {
    availableSections.push("auditConfig");
  }
  if (telegramConfig) {
    availableSections.push("telegram");
  }

  const tt12Count = tt12Catalogs ? Object.keys(tt12Catalogs).length : 0;
  const itemCount =
    validServiceRules.length +
    validDrugRules.length +
    validMachineRules.length +
    tt12Count +
    (icd9Services?.length || 0) +
    (correctionPlan?.length || 0);

  const isLibraryOnly =
    record.type === "nsn_xmlcheck_library" ||
    (availableSections.length === 1 && availableSections[0] === "library");

  return {
    type: isLibraryOnly ? "library" : record.type === "nsn_xmlcheck_partial" ? "partial" : "full",
    availableSections,
    serviceRules: validServiceRules,
    drugRules: validDrugRules,
    machineRules: validMachineRules.length > 0 ? validMachineRules : undefined,
    tt12Catalogs,
    tt12UnitOrder,
    tt12PriorityUnit,
    tt12ExcludedDepts,
    icd9Services,
    correctionPlan,
    groupCodes,
    telegramConfig,
    columnWidths,
    columnsConfig,
    onlyWarnings,
    auditConfig: rawAudit,
    createdAt: typeof record.createdAt === "string" ? record.createdAt : undefined,
    itemCount,
  };
}
