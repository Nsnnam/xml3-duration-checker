import { useMemo, useState, useRef, useEffect } from "react";
import {
  exportWarningList,
  exportXml3Report,
  createXml3ReportWorkbook,
  exportDuplicateMachineComparisonExcel,
  exportBedSharingComparisonExcel,
  exportSamePatientBedComparisonExcel,
} from "../lib/export.ts";
import {
  exportLibraryTemplate,
  exportLibraryToExcel,
  importLibraryFromExcel,
} from "../lib/library-excel.ts";
import { APP_META } from "../lib/meta.ts";
import {
  formatTimestampForFilename,
  formatXmlDateTime,
  formatXmlDate,
  removeVietnameseTones,
  matchesTextFilter,
} from "../lib/timezone.ts";
import {
  DEFAULT_GROUP_CODES,
  DURATION_LIMIT_MINUTES,
  GROUP_OPTIONS,
  analyzeXml3Files,
  isWarning,
  isValidMaMay,
  isMandatoryMachineService,
  isDurationCheckApplicableGroup,
  DEFAULT_MANDATORY_MACHINE_SERVICES,
  getXml3RecordCategory,
  getRecordStatusLabel,
  getValidationWarningCategory,
  WARNING_CATEGORY_CONFIG,
  loadWarningColors,
  saveWarningColors,
  parseXmlDateTime,
  type BatchAnalysis,
  type Xml3Record,
  type ServiceRule,
  type DrugRule,
  type MachineServiceRule,
  type ValidationWarning,
  type WarningCategory,
} from "../lib/xml3-duration.ts";

function calcDiffMinutes(startRaw?: string, endRaw?: string): number | null {
  if (!startRaw || !endRaw) return null;
  const start = parseXmlDateTime(startRaw);
  const end = parseXmlDateTime(endRaw);
  if (!start || !end) return null;
  return Math.round((end.getTime() - start.getTime()) / 60000);
}
import { WarningColorModal } from "../lib/warning-color-modal.tsx";
import { Tt12LibraryView } from "../lib/tt12-library-view.tsx";
import { Icd9LibraryView } from "../lib/icd9-library-view.tsx";
import {
  loadTelegramConfig,
  saveTelegramConfig,
  testTelegramConnection,
  sendTelegramDocument,
  TELEGRAM_CONFIG_KEY,
  type TelegramConfig,
} from "../lib/telegram.ts";
import {
  exportLibraryBackup,
  exportFullConfigBackup,
  parseBackupJson,
  createLibraryBackupContent,
  createFullConfigBackupContent,
  ALL_BACKUP_SECTIONS,
  type BackupSectionKey,
  type TabColumnState,
  type AllTabsColumnConfig,
  type ParsedBackupResult,
} from "../lib/backup.ts";
import {
  initTt12CatalogsFromDb,
  loadTt12Catalogs,
  saveTt12CatalogsAsync,
  loadTt12UnitOrder,
  saveTt12UnitOrder,
  loadTt12PriorityUnit,
  saveTt12PriorityUnit,
  loadExcludedDepts,
  saveExcludedDepts,
  DEFAULT_TT12_PRIORITY_UNIT,
  DEFAULT_EXCLUDED_DEPTS,
} from "../lib/tt12-library.ts";
import { DEFAULT_TT12_CATALOGS } from "../lib/tt12-default-data.ts";
import {
  loadIcd9Services,
  saveIcd9Services,
  resetIcd9Services,
} from "../lib/icd9-cm-services-data.ts";
import { PatientHoverCard, type HoverCardData } from "../lib/patient-hover-card.tsx";
import { PatientDossierView } from "../lib/patient-dossier-view.tsx";
import { ThemeFontModal } from "../lib/theme-font-modal.tsx";
import {
  loadSavedTheme,
  saveTheme,
  loadSavedFont,
  saveFont,
  applyThemeAndFont,
  type ThemeId,
  type FontId,
} from "../lib/theme-manager.ts";
import {
  type CorrectionItem,
  loadCorrectionPlan,
  saveCorrectionPlan,
  generateAutoCorrectionPlan,
  exportCorrectionPlanJson,
  exportCorrectionPlanExcel,
  addMinutesToXmlDateTime,
  toHisDateString,
} from "../lib/correction-plan.ts";
import {
  DirectEditModal,
  CorrectionPlanModal,
  type CustomRowContext,
} from "../lib/direct-edit-modal.tsx";
import { ReportExportModal } from "../lib/report-export-modal.tsx";
import coffeeQr from "../assets/coffee-qr.jpg";

type View = "checker" | "dossier" | "library" | "settings" | "guide" | "about" | "support";
type AlertTab = string;
const SERVICE_RULES_KEY = "nsn-xmlcheck-service-rules";
const DRUG_RULES_KEY = "nsn-xmlcheck-drug-rules";
const MANDATORY_MACHINE_KEY = "nsn-xmlcheck-mandatory-machine-services";
const COLUMNS_CONFIG_KEY = "nsn-xmlcheck-columns-config-v2";

type ColumnDef = {
  key: string;
  label: string;
  defaultWidth: number;
  isCompact?: boolean;
  isWide?: boolean;
};

const DEFAULT_GENERIC_COLUMNS: ColumnDef[] = [
  { key: "action", label: "Thao tác", defaultWidth: 95 },
  { key: "detailIndex", label: "Chi tiết thứ", defaultWidth: 95 },
  { key: "maLk", label: "MA_LK", defaultWidth: 130 },
  { key: "hoTen", label: "Họ và tên", defaultWidth: 170 },
  { key: "maBn", label: "MA_BN", defaultWidth: 120 },
  { key: "maDichVu", label: "Mã trường / DV", defaultWidth: 130 },
  { key: "tenDichVu", label: "Tên thông tin / DV", defaultWidth: 200 },
  { key: "message", label: "Nội dung cảnh báo", defaultWidth: 420 },
];

const TAB_COLUMNS: Record<string, ColumnDef[]> = {
  XML3: [
    { key: "status", label: "Trạng thái", defaultWidth: 85 },
    { key: "maLk", label: "MA_LK", defaultWidth: 125 },
    { key: "hoTen", label: "Họ và tên", defaultWidth: 155 },
    { key: "maBn", label: "MA_BN", defaultWidth: 110 },
    { key: "duration", label: "Số phút", defaultWidth: 75 },
    { key: "overLimit", label: "Vượt ngưỡng", defaultWidth: 90 },
    { key: "detail", label: "Chi tiết (thu gọn)", defaultWidth: 230, isCompact: true },
    { key: "service", label: "Dịch vụ / Vật tư (mở rộng)", defaultWidth: 380, isWide: true },
    { key: "group", label: "Mã nhóm", defaultWidth: 75 },
    { key: "ttThau", label: "TT_THAU", defaultWidth: 100 },
    { key: "maMay", label: "Mã máy", defaultWidth: 140 },
    { key: "khoa", label: "Khoa", defaultWidth: 75 },
    { key: "maGiuong", label: "Mã giường", defaultWidth: 95 },
    { key: "maGiuongTrung", label: "Mã giường trùng", defaultWidth: 190 },
    { key: "ngayYl", label: "NGAY_YL", defaultWidth: 130 },
    { key: "ngayThYl", label: "NGAY_TH_YL", defaultWidth: 130 },
    { key: "ngayKq", label: "NGAY_KQ", defaultWidth: 130 },
    { key: "fileName", label: "File", defaultWidth: 120 },
    { key: "stt", label: "STT", defaultWidth: 60 },
  ],
  XML1: [
    { key: "action", label: "Thao tác", defaultWidth: 95 },
    { key: "detailIndex", label: "Chi tiết thứ", defaultWidth: 95 },
    { key: "maLk", label: "MA_LK", defaultWidth: 130 },
    { key: "hoTen", label: "Họ và tên", defaultWidth: 170 },
    { key: "maBn", label: "MA_BN", defaultWidth: 120 },
    { key: "maDichVu", label: "Mã trường / DV", defaultWidth: 130 },
    { key: "tenDichVu", label: "Tên thông tin / DV", defaultWidth: 200 },
    { key: "message", label: "Nội dung cảnh báo", defaultWidth: 420 },
  ],
  XML2: [
    { key: "action", label: "Thao tác", defaultWidth: 115 },
    { key: "detailIndex", label: "Chi tiết thứ", defaultWidth: 95 },
    { key: "maLk", label: "MA_LK", defaultWidth: 130 },
    { key: "hoTen", label: "Họ và tên", defaultWidth: 170 },
    { key: "maBn", label: "MA_BN", defaultWidth: 120 },
    { key: "maThuoc", label: "Mã thuốc", defaultWidth: 130 },
    { key: "tenThuoc", label: "Tên thuốc", defaultWidth: 220 },
    { key: "message", label: "Nội dung cảnh báo", defaultWidth: 380 },
  ],
  XML4: [
    { key: "action", label: "Thao tác", defaultWidth: 95 },
    { key: "detailIndex", label: "Chi tiết thứ", defaultWidth: 95 },
    { key: "maLk", label: "MA_LK", defaultWidth: 130 },
    { key: "hoTen", label: "Họ và tên", defaultWidth: 170 },
    { key: "maBn", label: "MA_BN", defaultWidth: 120 },
    { key: "maDichVu", label: "Mã dịch vụ", defaultWidth: 130 },
    { key: "tenDichVu", label: "Tên dịch vụ", defaultWidth: 220 },
    { key: "message", label: "Nội dung cảnh báo", defaultWidth: 400 },
  ],
  XML7: [
    { key: "action", label: "Thao tác", defaultWidth: 95 },
    { key: "detailIndex", label: "Chi tiết thứ", defaultWidth: 95 },
    { key: "maLk", label: "MA_LK", defaultWidth: 130 },
    { key: "hoTen", label: "Họ và tên", defaultWidth: 170 },
    { key: "maBn", label: "MA_BN", defaultWidth: 120 },
    { key: "maDichVu", label: "Mã trường / Chỉ tiêu", defaultWidth: 140 },
    { key: "tenDichVu", label: "Tên thông tin / Giấy ra viện", defaultWidth: 220 },
    { key: "message", label: "Nội dung cảnh báo & Gợi ý sửa", defaultWidth: 420 },
  ],
};

function getTabColumns(tab: string): ColumnDef[] {
  return TAB_COLUMNS[tab] || DEFAULT_GENERIC_COLUMNS;
}

function getDefaultTabState(tab: AlertTab): TabColumnState {
  const widths: Record<string, number> = {};
  const visible: Record<string, boolean> = {};
  for (const col of getTabColumns(tab)) {
    widths[col.key] = col.defaultWidth;
    visible[col.key] = true;
  }
  return { widths, visible };
}

function getDefaultColumnsConfig(): AllTabsColumnConfig {
  return {
    XML1: getDefaultTabState("XML1"),
    XML2: getDefaultTabState("XML2"),
    XML3: getDefaultTabState("XML3"),
    XML4: getDefaultTabState("XML4"),
  };
}

function loadColumnsConfig(): AllTabsColumnConfig {
  const defaults = getDefaultColumnsConfig();
  try {
    const saved = localStorage.getItem(COLUMNS_CONFIG_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === "object") {
        for (const [tab, cfg] of Object.entries(parsed)) {
          const tabCfg = cfg as TabColumnState;
          if (tabCfg && typeof tabCfg === "object") {
            const defState = defaults[tab] || getDefaultTabState(tab);
            defaults[tab] = {
              widths: { ...defState.widths, ...(tabCfg.widths || {}) },
              visible: { ...defState.visible, ...(tabCfg.visible || {}) },
            };
            // Luôn đảm bảo cột action hiển thị mặc định nếu config cũ chưa có
            if (tabCfg.visible?.action === undefined && defState.visible.action !== undefined) {
              defaults[tab].visible.action = true;
            }
          }
        }
      }
    }
  } catch {
    /* ignore */
  }
  return defaults;
}

function loadServiceRules(): ServiceRule[] {
  try {
    const value = JSON.parse(localStorage.getItem(SERVICE_RULES_KEY) ?? "[]");
    return Array.isArray(value)
      ? value.filter(
          (rule): rule is ServiceRule =>
            typeof rule?.MA_DICH_VU === "string" &&
            typeof rule?.TEN_DICH_VU === "string" &&
            (rule.maxMinutes === null ||
              (typeof rule.maxMinutes === "number" &&
                Number.isFinite(rule.maxMinutes) &&
                rule.maxMinutes >= 0)),
        )
      : [];
  } catch {
    return [];
  }
}

function loadDrugRules(): DrugRule[] {
  try {
    const value = JSON.parse(localStorage.getItem(DRUG_RULES_KEY) ?? "[]");
    return Array.isArray(value)
      ? value.filter(
          (rule): rule is DrugRule =>
            typeof rule?.MA_THUOC === "string" && rule.MA_THUOC.trim().length > 0,
        )
      : [];
  } catch {
    return [];
  }
}

function loadMandatoryMachineRules(): MachineServiceRule[] {
  try {
    const saved = localStorage.getItem(MANDATORY_MACHINE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.filter(
          (rule): rule is MachineServiceRule =>
            typeof rule?.code === "string" && rule.code.trim().length > 0,
        );
      }
    }
  } catch {
    /* ignore */
  }
  return [...DEFAULT_MANDATORY_MACHINE_SERVICES];
}

type SummaryFocus =
  | "files"
  | "xml3"
  | "rows"
  | "warnings"
  | "order"
  | "equal"
  | "multipleBeds"
  | "bed"
  | "ttThau"
  | "maMay"
  | "dupMachine"
  | "timeOverlap"
  | "z000"
  | "missing"
  | "invalid"
  | "negative"
  | "xml1"
  | "xml2"
  | "xml4";

const CHECK_TIME_OVERLAP_STORAGE_KEY = "nsn-xmlcheck-check-time-overlap-v2";
const CHECK_MA_BENH_KT_STORAGE_KEY = "nsn-xmlcheck-check-ma-benh-kt-doi-tuong";
const ONLY_PTTT_ICD9_STORAGE_KEY = "nsn-xmlcheck-only-pttt-icd9";
const MIN_BED_OVERLAP_MINUTES_STORAGE_KEY = "nsn-xmlcheck-min-bed-overlap-minutes";

export function HomePage() {
  const [view, setView] = useState<View>("checker");
  const [files, setFiles] = useState<File[]>([]);
  const [analysis, setAnalysis] = useState<BatchAnalysis | null>(null);
  const [busy, setBusy] = useState(false);
  const [onlyWarnings, setOnlyWarnings] = useState(true);
  const [groupCodes, setGroupCodes] = useState<string[]>([...DEFAULT_GROUP_CODES]);
  const [checkTimeOverlap, setCheckTimeOverlap] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(CHECK_TIME_OVERLAP_STORAGE_KEY);
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });
  const [checkMaBenhKtForDoiTuong, setCheckMaBenhKtForDoiTuong] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(CHECK_MA_BENH_KT_STORAGE_KEY);
      return saved !== null ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });
  const [onlyPtttIcd9, setOnlyPtttIcd9] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(ONLY_PTTT_ICD9_STORAGE_KEY);
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });
  const [minBedOverlapMinutes, setMinBedOverlapMinutes] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(MIN_BED_OVERLAP_MINUTES_STORAGE_KEY);
      if (saved !== null) {
        const parsed = Number(JSON.parse(saved));
        if (Number.isFinite(parsed) && parsed >= 0) return parsed;
      }
      return 60;
    } catch {
      return 60;
    }
  });
  const [patientQuery, setPatientQuery] = useState("");
  const [alertTab, setAlertTab] = useState<AlertTab>("XML3");
  const [summaryFocus, setSummaryFocus] = useState<SummaryFocus>("warnings");
  const [notice, setNotice] = useState("");
  const [serviceRules, setServiceRules] = useState<ServiceRule[]>(loadServiceRules);
  const [drugRules, setDrugRules] = useState<DrugRule[]>(loadDrugRules);
  const [machineRules, setMachineRules] = useState<MachineServiceRule[]>(loadMandatoryMachineRules);
  const [telegramConfig, setTelegramConfig] = useState<TelegramConfig>(loadTelegramConfig);
  const [columnsConfig, setColumnsConfig] = useState<AllTabsColumnConfig>(loadColumnsConfig);
  const [showColumnModal, setShowColumnModal] = useState(false);
  const [theme, setTheme] = useState<ThemeId>(loadSavedTheme);
  const [font, setFont] = useState<FontId>(loadSavedFont);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [detailModalData, setDetailModalData] = useState<HoverCardData | null>(null);
  const [selectedDossierMaLk, setSelectedDossierMaLk] = useState<string | null>(null);
  const [warningCategoryFilter, setWarningCategoryFilter] = useState<WarningCategory>("all");
  const [warningColors, setWarningColors] =
    useState<Record<WarningCategory, string>>(loadWarningColors);
  const [showColorModal, setShowColorModal] = useState(false);
  const [correctionPlan, setCorrectionPlan] = useState<CorrectionItem[]>(loadCorrectionPlan);
  const [directEditTarget, setDirectEditTarget] = useState<{
    record?: Xml3Record;
    warning?: ValidationWarning;
    source: string;
    customRow?: CustomRowContext;
    initialField?: string;
  } | null>(null);
  const [showCorrectionPlanModal, setShowCorrectionPlanModal] = useState(false);
  const [showReportExportModal, setShowReportExportModal] = useState(false);

  useEffect(() => {
    void initTt12CatalogsFromDb();
  }, []);

  const handleSaveCorrectionItem = (item: CorrectionItem) => {
    const extraItems: CorrectionItem[] = [];
    if (item.field === "MA_DOITUONG_KCB") {
      const dossier = analysis?.dossiers?.find((d) => d.maLk === item.maLk);
      if (item.tab === "XML1") {
        // Đồng bộ sang XML14 nếu hồ sơ có bảng XML14
        const xml14Table = dossier?.tables?.XML14 || dossier?.tables?.["XML14"];
        if (xml14Table && xml14Table.rows && xml14Table.rows.length > 0) {
          xml14Table.rows.forEach((row14, idx) => {
            const rowStt = String(row14.STT || idx + 1);
            extraItems.push({
              id: `plan_xml14_doituong_${item.maLk}_${rowStt}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              maLk: item.maLk,
              maBa: item.maBa,
              hoTen: item.hoTen,
              ngayVao: item.ngayVao,
              ngayRa: item.ngayRa,
              tuNgay: item.tuNgay,
              denNgay: item.denNgay,
              tab: "XML14",
              stt: rowStt,
              maDichVu: "MA_DOITUONG_KCB",
              tenDichVu: "Mã đối tượng KCB (Giấy hẹn khám XML14)",
              field: "MA_DOITUONG_KCB",
              oldValue: (row14.MA_DOITUONG_KCB || item.oldValue || "").trim(),
              newValue: item.newValue,
              lyDo: `${item.lyDo || "Điều chỉnh MA_DOITUONG_KCB"} (Đồng bộ XML14 theo XML1)`,
              createdAt: new Date().toISOString(),
            });
          });
        }
      } else if (item.tab === "XML14") {
        // Đồng bộ sang XML1
        extraItems.push({
          id: `plan_xml1_doituong_${item.maLk}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          maLk: item.maLk,
          maBa: item.maBa,
          hoTen: item.hoTen,
          ngayVao: item.ngayVao,
          ngayRa: item.ngayRa,
          tuNgay: item.tuNgay,
          denNgay: item.denNgay,
          tab: "XML1",
          stt: "1",
          maDichVu: "MA_DOITUONG_KCB",
          tenDichVu: "Mã đối tượng KCB",
          field: "MA_DOITUONG_KCB",
          oldValue: (dossier?.patient?.MA_DOITUONG_KCB || item.oldValue || "").trim(),
          newValue: item.newValue,
          lyDo: `${item.lyDo || "Điều chỉnh MA_DOITUONG_KCB"} (Đồng bộ XML1 theo XML14)`,
          createdAt: new Date().toISOString(),
        });
      }
    }

    setCorrectionPlan((prev) => {
      const allToSave = [item, ...extraItems];
      const saveKeys = new Set(allToSave.map((x) => `${x.maLk}_${x.tab}_${x.stt}_${x.field}`));
      const filtered = prev.filter((x) => !saveKeys.has(`${x.maLk}_${x.tab}_${x.stt}_${x.field}`));
      const next = [...allToSave, ...filtered];
      saveCorrectionPlan(next);
      return next;
    });

    if (extraItems.length > 0) {
      setNotice(
        `✓ Đã thêm vào kế hoạch sửa: ${item.tab}.${item.field} của BN ${item.hoTen} (Đã tự động đồng bộ cả ${extraItems.map((e) => e.tab).join(", ")})!`,
      );
    } else {
      setNotice(`Đã thêm vào kế hoạch sửa: ${item.tab}.${item.field} của BN ${item.hoTen}`);
    }
  };

  const getCorrectionPlanItemKey = (x: CorrectionItem) => {
    const thKey = x.tab === "XML3" ? `_${(x.ngayThYl || "").trim()}` : "";
    return `${x.maLk}_${x.tab}_${String(x.stt).trim()}${thKey}_${x.field}`;
  };

  const handleSaveCorrectionItems = (items: CorrectionItem[], successMessage?: string) => {
    if (items.length === 0) return;
    setCorrectionPlan((prev) => {
      const map = new Map<string, CorrectionItem>();
      for (const x of prev) {
        map.set(getCorrectionPlanItemKey(x), x);
      }
      for (const x of items) {
        map.set(getCorrectionPlanItemKey(x), x);
      }
      const next = Array.from(map.values());
      saveCorrectionPlan(next);
      return next;
    });
    if (successMessage) {
      setNotice(successMessage);
    }
  };

  const handleRemoveCorrectionItem = (id: string) => {
    setCorrectionPlan((prev) => {
      const next = prev.filter((x) => x.id !== id);
      saveCorrectionPlan(next);
      return next;
    });
  };

  const handleRemoveCorrectionItems = (ids: string[]) => {
    const idSet = new Set(ids);
    setCorrectionPlan((prev) => {
      const next = prev.filter((x) => !idSet.has(x.id));
      saveCorrectionPlan(next);
      return next;
    });
    setNotice(`Đã xóa ${ids.length} mục khỏi kế hoạch sửa.`);
  };

  const handleResetRecordCorrection = (
    maLk: string,
    tab: string,
    stt: string,
    maDichVu?: string,
    ngayThYl?: string,
  ) => {
    const sttStr = String(stt).trim();
    const dvuStr = maDichVu?.trim();
    const thStr = ngayThYl?.trim() || "";
    const isDoiTuong = dvuStr === "MA_DOITUONG_KCB";
    setCorrectionPlan((prev) => {
      const next = prev.filter((x) => {
        const matchMaLk = x.maLk === maLk;
        if (isDoiTuong && matchMaLk && x.field === "MA_DOITUONG_KCB") {
          return false; // Khôi phục cả XML1 và XML14 đối với trường MA_DOITUONG_KCB
        }
        const matchTab = x.tab === tab;
        if (!matchMaLk || !matchTab) return true;
        const matchStt = sttStr !== "" && String(x.stt).trim() === sttStr;
        const xThStr = (x.ngayThYl || "").trim();
        if (tab === "XML3" && thStr && xThStr) {
          return !(matchStt && xThStr === thStr);
        }
        if (matchStt) return false;
        const matchService = Boolean(dvuStr && x.maDichVu && x.maDichVu.trim() === dvuStr);
        if (tab === "XML3") {
          return !(matchService && thStr !== "" && xThStr === thStr);
        }
        return !matchService;
      });
      saveCorrectionPlan(next);
      return next;
    });
    setNotice(
      isDoiTuong
        ? `✓ Đã khôi phục MA_DOITUONG_KCB (Đồng bộ cả XML1 & XML14) về dữ liệu ban đầu!`
        : `✓ Đã khôi phục dòng ${tab} (STT ${stt}${thStr ? ` · TH gốc ${thStr}` : ""}) về dữ liệu ban đầu!`,
    );
  };

  const handleResetMultipleRecords = (keys: { maLk: string; tab: string; stt: string }[]) => {
    const keySet = new Set(keys.map((k) => `${k.maLk}_${k.tab}_${String(k.stt).trim()}`));
    setCorrectionPlan((prev) => {
      const next = prev.filter((x) => !keySet.has(`${x.maLk}_${x.tab}_${String(x.stt).trim()}`));
      saveCorrectionPlan(next);
      return next;
    });
    setNotice(`✓ Đã khôi phục ${keys.length} dòng về dữ liệu ban đầu!`);
  };

  const handleClearAllCorrections = () => {
    if (confirm("Bạn có chắc chắn muốn xóa toàn bộ kế hoạch chỉnh sửa?")) {
      setCorrectionPlan([]);
      saveCorrectionPlan([]);
      setNotice("Đã xóa toàn bộ kế hoạch chỉnh sửa.");
    }
  };

  const handleAutoGeneratePlan = () => {
    if (!analysis) {
      setNotice("Vui lòng nạp và phân tích file XML trước!");
      return;
    }
    const autoItems = generateAutoCorrectionPlan(analysis);
    if (autoItems.length === 0) {
      setNotice("Không tìm thấy mục nào cần tự động đề xuất!");
      return;
    }
    setCorrectionPlan((prev) => {
      const existingKeys = new Set(prev.map((x) => `${x.maLk}_${x.tab}_${x.stt}_${x.field}`));
      const newOnly = autoItems.filter(
        (x) => !existingKeys.has(`${x.maLk}_${x.tab}_${x.stt}_${x.field}`),
      );
      const next = [...prev, ...newOnly];
      saveCorrectionPlan(next);
      return next;
    });
    setNotice(`Đã tự động đề xuất ${autoItems.length} mục vào kế hoạch chỉnh sửa!`);
    setShowCorrectionPlanModal(true);
  };

  const handleExportCorrectionPlanJson = () => {
    if (correctionPlan.length === 0) return;
    exportCorrectionPlanJson(correctionPlan);
    setNotice(`Đã xuất file JSON kế hoạch chỉnh sửa (${correctionPlan.length} mục) cho Extension!`);
  };

  const handleExportCorrectionPlanExcel = async () => {
    if (correctionPlan.length === 0) return;
    await exportCorrectionPlanExcel(correctionPlan);
    setNotice(`Đã xuất file Excel kế hoạch chỉnh sửa (${correctionPlan.length} mục)!`);
  };

  useEffect(() => {
    applyThemeAndFont(theme, font);
  }, [theme, font]);

  const handleOpenDossier = (maLk: string) => {
    setSelectedDossierMaLk(maLk);
    setView("dossier");
    setDetailModalData(null);
  };

  async function handleExportDuplicateMachine() {
    if (!analysis || !analysis.records.length) {
      setNotice("Chưa có kết quả phân tích để xuất đối chiếu.");
      return;
    }
    const hasDups = analysis.records.some((r) => r.hasDuplicateMachineWarning);
    if (!hasDups) {
      setNotice("Không có bản ghi nào bị trùng thời gian trên mã máy để xuất đối chiếu.");
      return;
    }
    try {
      setNotice("Đang tạo file Excel đối chiếu trùng mã máy...");
      await exportDuplicateMachineComparisonExcel(analysis.records, analysis.patients);
      setNotice("✅ Đã xuất file Excel đối chiếu trùng mã máy thành công!");
    } catch (error) {
      setNotice(
        `❌ Lỗi xuất file đối chiếu: ${error instanceof Error ? error.message : "Không xác định"}`,
      );
    }
  }

  async function handleExportBedSharing() {
    if (!analysis || !analysis.records.length) {
      setNotice("Chưa có kết quả phân tích để xuất đối chiếu giường ghép.");
      return;
    }
    const hasBeds = analysis.records.some((r) => r.hasBedWarning);
    if (!hasBeds) {
      setNotice("Không có bản ghi nào có cảnh báo tiền giường/giường ghép để xuất đối chiếu.");
      return;
    }
    try {
      setNotice("Đang tạo file Excel đối chiếu giường nằm ghép (KT251)...");
      await exportBedSharingComparisonExcel(analysis.records, analysis.patients);
      setNotice("✅ Đã xuất file Excel đối chiếu giường nằm ghép KT251 thành công!");
    } catch (error) {
      setNotice(
        `❌ Lỗi xuất file đối chiếu giường ghép: ${error instanceof Error ? error.message : "Không xác định"}`,
      );
    }
  }

  async function handleExportSamePatientBed() {
    if (!analysis || !analysis.records.length) {
      setNotice("Chưa có kết quả phân tích để xuất đối chiếu Ngày giường > 1.");
      return;
    }
    const hasSamePatBeds = analysis.records.some(
      (r) => r.hasBedWarning && r.bedWarningType === "multiple-beds",
    );
    if (!hasSamePatBeds) {
      setNotice("Không có ca nào có cảnh báo Ngày giường > 1 (cùng BN) để xuất đối chiếu.");
      return;
    }
    try {
      setNotice("Đang tạo file Excel đối chiếu Ngày giường > 1 (cùng BN)...");
      await exportSamePatientBedComparisonExcel(analysis.records, analysis.patients);
      setNotice("✅ Đã xuất file Excel đối chiếu Ngày giường > 1 (cùng BN) thành công!");
    } catch (error) {
      setNotice(
        `❌ Lỗi xuất file đối chiếu Ngày giường > 1: ${error instanceof Error ? error.message : "Không xác định"}`,
      );
    }
  }

  // Lưu columnsConfig vào localStorage khi thay đổi
  const saveColsConfig = (next: AllTabsColumnConfig) => {
    setColumnsConfig(next);
    localStorage.setItem(COLUMNS_CONFIG_KEY, JSON.stringify(next));
  };

  const updateColumnWidth = (tab: AlertTab, columnKey: string, width: number) => {
    setColumnsConfig((prev) => {
      const currentTab = prev[tab] || getDefaultTabState(tab);
      const nextTab: TabColumnState = {
        ...currentTab,
        widths: { ...currentTab.widths, [columnKey]: Math.max(45, width) },
      };
      const next: AllTabsColumnConfig = { ...prev, [tab]: nextTab };
      localStorage.setItem(COLUMNS_CONFIG_KEY, JSON.stringify(next));
      return next;
    });
  };

  const toggleColumnVisibility = (tab: AlertTab, columnKey: string) => {
    setColumnsConfig((prev) => {
      const currentTab = prev[tab] || getDefaultTabState(tab);
      const nextTab: TabColumnState = {
        ...currentTab,
        visible: { ...currentTab.visible, [columnKey]: !currentTab.visible[columnKey] },
      };
      const next: AllTabsColumnConfig = { ...prev, [tab]: nextTab };
      localStorage.setItem(COLUMNS_CONFIG_KEY, JSON.stringify(next));
      return next;
    });
  };

  const setAllTabColumnsVisibility = (tab: AlertTab, isVisible: boolean) => {
    setColumnsConfig((prev) => {
      const currentTab = prev[tab] || getDefaultTabState(tab);
      const nextVisible: Record<string, boolean> = {};
      for (const col of getTabColumns(tab)) {
        nextVisible[col.key] = isVisible;
      }
      const nextTab: TabColumnState = { ...currentTab, visible: nextVisible };
      const next: AllTabsColumnConfig = { ...prev, [tab]: nextTab };
      localStorage.setItem(COLUMNS_CONFIG_KEY, JSON.stringify(next));
      return next;
    });
  };

  const resetTabColumns = (tab: AlertTab) => {
    setColumnsConfig((prev) => {
      const next: AllTabsColumnConfig = { ...prev, [tab]: getDefaultTabState(tab) };
      localStorage.setItem(COLUMNS_CONFIG_KEY, JSON.stringify(next));
      return next;
    });
    setNotice(`Đã khôi phục cấu hình cột tab ${tab} về mặc định.`);
  };

  const resetAllColumns = () => {
    const defaults = getDefaultColumnsConfig();
    saveColsConfig(defaults);
    setNotice("Đã khôi phục cấu hình cột của tất cả các tab về mặc định.");
  };

  const filteredRecords = useMemo(
    () =>
      analysis
        ? analysis.records.filter((record) => {
            const isMandatoryDurationWarning =
              DEFAULT_GROUP_CODES.includes(
                record.MA_NHOM.trim() as (typeof DEFAULT_GROUP_CODES)[number],
              ) && record.status === "warning";
            const matchesGroup =
              isMandatoryDurationWarning ||
              groupCodes.includes(record.MA_NHOM.trim()) ||
              record.hasOrderWarning ||
              record.hasEqualWarning ||
              record.hasBedWarning ||
              record.hasTtThauWarning ||
              record.hasMaMayWarning ||
              record.hasDuplicateMachineWarning ||
              Boolean(record.hasTimeOverlapWarning) ||
              Boolean(record.hasIcd9Warning) ||
              Boolean(record.hasZ000Warning);
            const query = patientQuery.trim();
            const matchesPatient =
              !query ||
              [
                record.MA_BN,
                record.HO_TEN,
                record.MA_LK,
                record.TEN_DICH_VU,
                record.MA_DICH_VU,
                record.detail,
                record.MA_MAY,
                record.MA_KHOA,
                record.MA_GIUONG,
                record.fileName,
              ].some((val) => matchesTextFilter(val, query));
            return matchesGroup && matchesPatient;
          })
        : [],
    [analysis, groupCodes, patientQuery],
  );

  const filteredWarnings = useMemo(
    () => filteredRecords.filter((record) => isWarning(record)),
    [filteredRecords],
  );

  const records = useMemo(() => {
    let source = onlyWarnings ? filteredWarnings : filteredRecords;
    if (summaryFocus === "order") source = source.filter((record) => record.hasOrderWarning);
    else if (summaryFocus === "equal") source = source.filter((record) => record.hasEqualWarning);
    else if (summaryFocus === "multipleBeds")
      source = source.filter(
        (record) => record.hasBedWarning && record.bedWarningType === "multiple-beds",
      );
    else if (summaryFocus === "bed")
      source = source.filter(
        (record) => record.hasBedWarning && record.bedWarningType !== "multiple-beds",
      );
    else if (summaryFocus === "ttThau") source = source.filter((record) => record.hasTtThauWarning);
    else if (summaryFocus === "maMay") source = source.filter((record) => record.hasMaMayWarning);
    else if (summaryFocus === "dupMachine")
      source = source.filter((record) => record.hasDuplicateMachineWarning);
    else if (summaryFocus === "timeOverlap")
      source = source.filter((record) => record.hasTimeOverlapWarning);
    else if (summaryFocus === "z000") source = source.filter((record) => record.hasZ000Warning);
    else if (summaryFocus === "missing")
      source = source.filter((record) => record.status === "missing");
    else if (summaryFocus === "invalid")
      source = source.filter((record) => record.status === "invalid");
    else if (summaryFocus === "negative")
      source = source.filter((record) => record.status === "negative");

    if (warningCategoryFilter !== "all") {
      source = source.filter((record) => {
        if (warningCategoryFilter === "overMax") {
          const maxL = record.serviceRule?.maxMinutes ?? DURATION_LIMIT_MINUTES;
          const isDurApplicable = isDurationCheckApplicableGroup(record.MA_NHOM, groupCodes);
          return (
            isDurApplicable &&
            ((record.durationMinutes !== null && record.durationMinutes > maxL) ||
              record.detail.includes("so với ngưỡng tối đa") ||
              record.detail.includes("Vượt ngưỡng thời gian") ||
              record.detail.includes("vượt ngưỡng thời gian"))
          );
        }
        if (warningCategoryFilter === "underMin") {
          const minL = record.serviceRule?.minMinutes ?? 1;
          const isDurApplicable = isDurationCheckApplicableGroup(record.MA_NHOM, groupCodes);
          return (
            record.status === "negative" ||
            record.status === "missing" ||
            record.status === "invalid" ||
            (isDurApplicable && record.durationMinutes !== null && record.durationMinutes < minL) ||
            record.detail.includes("nhỏ hơn thời gian tối thiểu") ||
            record.detail.includes("Thời lượng 0 phút") ||
            record.detail.includes("Thiếu thời gian") ||
            record.detail.includes("thiếu thời gian") ||
            record.detail.includes("Thời gian âm") ||
            record.detail.includes("không hợp lệ") ||
            record.detail.includes("NGAY_KQ sớm hơn NGAY_TH_YL")
          );
        }
        if (warningCategoryFilter === "timeOverlap") {
          return Boolean(record.hasTimeOverlapWarning);
        }
        if (warningCategoryFilter === "dupMachine") {
          return Boolean(record.hasDuplicateMachineWarning);
        }
        if (warningCategoryFilter === "equal") {
          return Boolean(record.hasEqualWarning);
        }
        if (warningCategoryFilter === "order") {
          return Boolean(record.hasOrderWarning);
        }
        if (warningCategoryFilter === "icd9") {
          return Boolean(record.hasIcd9Warning);
        }
        return getXml3RecordCategory(record) === warningCategoryFilter;
      });
    }

    return source;
  }, [
    filteredRecords,
    filteredWarnings,
    onlyWarnings,
    summaryFocus,
    warningCategoryFilter,
    groupCodes,
  ]);

  function focusSummary(focus: SummaryFocus) {
    setSummaryFocus(focus);
    if (focus === "xml1") setAlertTab("XML1");
    else if (focus === "xml2") setAlertTab("XML2");
    else if (focus === "xml4") setAlertTab("XML4");
    else if (focus === "z000") {
      if (analysis?.z000Warnings && analysis.z000Warnings.length > 0) {
        setAlertTab(analysis.z000Warnings[0].source);
      } else {
        setAlertTab("XML3");
      }
      setWarningCategoryFilter("z000");
    } else {
      setAlertTab("XML3");
      if (focus === "order" || focus === "equal") setWarningCategoryFilter("order");
      else if (focus === "multipleBeds") setWarningCategoryFilter("multipleBeds");
      else if (focus === "bed") setWarningCategoryFilter("bed");
      else if (focus === "ttThau") setWarningCategoryFilter("ttThau");
      else if (focus === "maMay") setWarningCategoryFilter("maMay");
      else if (focus === "dupMachine") setWarningCategoryFilter("dupMachine");
      else if (focus === "timeOverlap") setWarningCategoryFilter("timeOverlap");
      else if (focus === "missing" || focus === "invalid" || focus === "negative")
        setWarningCategoryFilter("underMin");
      else if (focus === "warnings") setWarningCategoryFilter("all");
    }
    requestAnimationFrame(() =>
      document
        .getElementById("alert-detail")
        ?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  }

  const xmlWarnings = useMemo(() => {
    const map: Record<string, ValidationWarning[]> = {
      XML1: analysis?.xml1Warnings ?? [],
      XML2: analysis?.xml2Warnings ?? [],
      XML3: analysis?.xml3Warnings ?? [],
      XML4: analysis?.xml4Warnings ?? [],
      XML7: analysis?.xml7Warnings ?? [],
      XML14: analysis?.xml14Warnings ?? [],
    };
    if (analysis?.allValidationWarnings) {
      for (const w of analysis.allValidationWarnings) {
        if (!map[w.source]) {
          map[w.source] = [];
        }
        if (
          w.source !== "XML1" &&
          w.source !== "XML2" &&
          w.source !== "XML3" &&
          w.source !== "XML4" &&
          w.source !== "XML7"
        ) {
          map[w.source].push(w);
        }
      }
    }
    return map;
  }, [analysis]);

  const availableAlertTabs = useMemo(() => {
    const base = ["XML1", "XML2", "XML3", "XML4"];
    const extra = Object.keys(xmlWarnings).filter(
      (t) => !base.includes(t) && (xmlWarnings[t]?.length ?? 0) > 0,
    );
    extra.sort((a, b) => {
      const numA = parseInt(a.replace(/\D/g, ""), 10) || 99;
      const numB = parseInt(b.replace(/\D/g, ""), 10) || 99;
      return numA - numB;
    });
    return [...base, ...extra];
  }, [xmlWarnings]);

  async function runAnalysis() {
    if (!files.length) {
      setNotice("Hãy chọn ít nhất một file XML trước khi phân tích.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const nextAnalysis = await analyzeXml3Files(
        files,
        serviceRules,
        drugRules,
        machineRules,
        undefined,
        {
          checkTimeOverlap,
          groupCodes,
          checkMaBenhKtForDoiTuong,
          onlyPtttIcd9,
          minSamePatientBedOverlapMinutes: minBedOverlapMinutes,
        },
      );
      setSummaryFocus("warnings");
      setAlertTab("XML3");
      setAnalysis(nextAnalysis);

      // Tự động gửi báo cáo Telegram nếu bật cấu hình
      if (
        telegramConfig.enabled &&
        telegramConfig.autoSendOnAnalysis &&
        telegramConfig.botToken &&
        telegramConfig.chatId
      ) {
        handleSendTelegramReport(nextAnalysis);
      }
    } finally {
      setBusy(false);
    }
  }

  async function reanalyzeWithRules(
    nextServiceRules: ServiceRule[],
    nextDrugRules: DrugRule[] = drugRules,
    nextMachineRules: MachineServiceRule[] = machineRules,
  ) {
    if (!files.length) return;
    setBusy(true);
    try {
      setSummaryFocus("warnings");
      setAnalysis(
        await analyzeXml3Files(
          files,
          nextServiceRules,
          nextDrugRules,
          nextMachineRules,
          undefined,
          {
            checkTimeOverlap,
            groupCodes,
            checkMaBenhKtForDoiTuong,
            onlyPtttIcd9,
            minSamePatientBedOverlapMinutes: minBedOverlapMinutes,
          },
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckTimeOverlapChange(nextChecked: boolean) {
    setCheckTimeOverlap(nextChecked);
    try {
      localStorage.setItem(CHECK_TIME_OVERLAP_STORAGE_KEY, JSON.stringify(nextChecked));
    } catch {
      // ignore
    }
    if (files.length > 0) {
      setBusy(true);
      try {
        setAnalysis(
          await analyzeXml3Files(files, serviceRules, drugRules, machineRules, undefined, {
            checkTimeOverlap: nextChecked,
            groupCodes,
            checkMaBenhKtForDoiTuong,
            onlyPtttIcd9,
            minSamePatientBedOverlapMinutes: minBedOverlapMinutes,
          }),
        );
      } finally {
        setBusy(false);
      }
    }
  }

  async function handleCheckMaBenhKtChange(nextChecked: boolean) {
    setCheckMaBenhKtForDoiTuong(nextChecked);
    try {
      localStorage.setItem(CHECK_MA_BENH_KT_STORAGE_KEY, JSON.stringify(nextChecked));
    } catch {
      // ignore
    }
    if (files.length > 0) {
      setBusy(true);
      try {
        setAnalysis(
          await analyzeXml3Files(files, serviceRules, drugRules, machineRules, undefined, {
            checkTimeOverlap,
            groupCodes,
            checkMaBenhKtForDoiTuong: nextChecked,
            onlyPtttIcd9,
            minSamePatientBedOverlapMinutes: minBedOverlapMinutes,
          }),
        );
      } finally {
        setBusy(false);
      }
    }
  }

  async function handleOnlyPtttIcd9Change(nextChecked: boolean) {
    setOnlyPtttIcd9(nextChecked);
    try {
      localStorage.setItem(ONLY_PTTT_ICD9_STORAGE_KEY, JSON.stringify(nextChecked));
    } catch {
      // ignore
    }
    if (files.length > 0) {
      setBusy(true);
      try {
        setAnalysis(
          await analyzeXml3Files(files, serviceRules, drugRules, machineRules, undefined, {
            checkTimeOverlap,
            groupCodes,
            checkMaBenhKtForDoiTuong,
            onlyPtttIcd9: nextChecked,
            minSamePatientBedOverlapMinutes: minBedOverlapMinutes,
          }),
        );
      } finally {
        setBusy(false);
      }
    }
  }

  async function handleMinBedOverlapMinutesChange(nextMins: number) {
    const safeMins = Math.max(0, Math.round(Number(nextMins) || 0));
    setMinBedOverlapMinutes(safeMins);
    try {
      localStorage.setItem(MIN_BED_OVERLAP_MINUTES_STORAGE_KEY, JSON.stringify(safeMins));
    } catch {
      // ignore
    }
    if (files.length > 0) {
      setBusy(true);
      try {
        setAnalysis(
          await analyzeXml3Files(files, serviceRules, drugRules, machineRules, undefined, {
            checkTimeOverlap,
            groupCodes,
            checkMaBenhKtForDoiTuong,
            onlyPtttIcd9,
            minSamePatientBedOverlapMinutes: safeMins,
          }),
        );
      } finally {
        setBusy(false);
      }
    }
  }

  async function handleGroupCodesChange(nextGroupCodes: string[]) {
    setGroupCodes(nextGroupCodes);
    if (files.length > 0) {
      setBusy(true);
      try {
        setAnalysis(
          await analyzeXml3Files(files, serviceRules, drugRules, machineRules, undefined, {
            checkTimeOverlap,
            groupCodes: nextGroupCodes,
            checkMaBenhKtForDoiTuong,
            onlyPtttIcd9,
            minSamePatientBedOverlapMinutes: minBedOverlapMinutes,
          }),
        );
      } finally {
        setBusy(false);
      }
    }
  }

  // Cập nhật Thư viện Dịch vụ kỹ thuật
  async function updateServiceRule(
    record: Xml3Record,
    maxMinutes: number | null,
    minMinutes: number | null = 1,
  ) {
    const code = record.MA_DICH_VU.trim();
    if (!code) {
      setNotice("Dòng này chưa có MA_DICH_VU nên không thể lưu vào thư viện.");
      return;
    }
    const rule: ServiceRule = {
      MA_DICH_VU: code,
      TEN_DICH_VU: record.TEN_DICH_VU || record.TEN_VAT_TU || "",
      minMinutes: minMinutes !== null ? minMinutes : undefined,
      maxMinutes,
    };
    const nextRules = [...serviceRules.filter((item) => item.MA_DICH_VU !== code), rule];
    setServiceRules(nextRules);
    localStorage.setItem(SERVICE_RULES_KEY, JSON.stringify(nextRules));
    await reanalyzeWithRules(nextRules, drugRules, machineRules);
    setNotice(`Đã cập nhật thư viện cho dịch vụ ${code} và phân tích lại toàn bộ cảnh báo.`);
  }

  async function removeServiceRule(code: string) {
    const nextRules = serviceRules.filter((rule) => rule.MA_DICH_VU !== code);
    setServiceRules(nextRules);
    localStorage.setItem(SERVICE_RULES_KEY, JSON.stringify(nextRules));
    await reanalyzeWithRules(nextRules, drugRules, machineRules);
    setNotice(`Đã xóa dịch vụ ${code} khỏi thư viện.`);
  }

  async function handleSaveAllServiceRules(newRules: ServiceRule[]) {
    setServiceRules(newRules);
    localStorage.setItem(SERVICE_RULES_KEY, JSON.stringify(newRules));
    await reanalyzeWithRules(newRules, drugRules, machineRules);
  }

  // Cập nhật Thư viện Thuốc loại trừ XML2
  async function handleAddExcludedDrug(code: string, name: string) {
    const cleanCode = code.trim();
    if (!cleanCode) return;
    const rule: DrugRule = {
      MA_THUOC: cleanCode,
      TEN_THUOC: name.trim(),
      excluded: true,
    };
    const nextDrugRules = [
      ...drugRules.filter((r) => r.MA_THUOC.toUpperCase() !== cleanCode.toUpperCase()),
      rule,
    ];
    setDrugRules(nextDrugRules);
    localStorage.setItem(DRUG_RULES_KEY, JSON.stringify(nextDrugRules));
    await reanalyzeWithRules(serviceRules, nextDrugRules, machineRules);
    setNotice(`Đã thêm thuốc ${cleanCode} vào danh mục loại trừ XML2 và phân tích lại.`);
  }

  async function handleRemoveDrugRule(code: string) {
    const nextDrugRules = drugRules.filter((r) => r.MA_THUOC.toUpperCase() !== code.toUpperCase());
    setDrugRules(nextDrugRules);
    localStorage.setItem(DRUG_RULES_KEY, JSON.stringify(nextDrugRules));
    await reanalyzeWithRules(serviceRules, nextDrugRules, machineRules);
    setNotice(`Đã xóa thuốc ${code} khỏi danh mục loại trừ XML2.`);
  }

  async function handleSaveAllDrugRules(newDrugRules: DrugRule[]) {
    setDrugRules(newDrugRules);
    localStorage.setItem(DRUG_RULES_KEY, JSON.stringify(newDrugRules));
    await reanalyzeWithRules(serviceRules, newDrugRules, machineRules);
  }

  // Cập nhật Thư viện DVKT bắt buộc mã máy
  async function handleSaveMachineRules(newRules: MachineServiceRule[]) {
    setMachineRules(newRules);
    localStorage.setItem(MANDATORY_MACHINE_KEY, JSON.stringify(newRules));
    await reanalyzeWithRules(serviceRules, drugRules, newRules);
  }

  async function handleResetMachineRules() {
    setMachineRules([...DEFAULT_MANDATORY_MACHINE_SERVICES]);
    localStorage.removeItem(MANDATORY_MACHINE_KEY);
    await reanalyzeWithRules(serviceRules, drugRules, DEFAULT_MANDATORY_MACHINE_SERVICES);
    setNotice(
      `Đã khôi phục danh mục bắt buộc mã máy về ${DEFAULT_MANDATORY_MACHINE_SERVICES.length.toLocaleString("vi-VN")} dịch vụ gốc.`,
    );
  }

  async function handleAddMachineRule(code: string, name: string) {
    const cleanCode = code.trim();
    if (!cleanCode) return;
    const exists = machineRules.some(
      (r) => r.code.trim().toUpperCase() === cleanCode.toUpperCase(),
    );
    if (exists) {
      setNotice(`Dịch vụ ${cleanCode} đã tồn tại trong danh mục bắt buộc mã máy.`);
      return;
    }
    const nextRules: MachineServiceRule[] = [
      { code: cleanCode, name: name.trim() },
      ...machineRules,
    ];
    await handleSaveMachineRules(nextRules);
    setNotice(`Đã thêm dịch vụ [${cleanCode}] vào danh mục bắt buộc mã máy.`);
  }

  async function handleRemoveMachineRule(code: string) {
    const cleanCode = code.trim().toUpperCase();
    const nextRules = machineRules.filter((r) => r.code.trim().toUpperCase() !== cleanCode);
    await handleSaveMachineRules(nextRules);
    setNotice(`Đã xóa dịch vụ ${code} khỏi danh mục bắt buộc mã máy.`);
  }

  // Nhập dữ liệu thư viện từ file Excel
  async function handleImportExcel(file: File, mode: "merge" | "overwrite") {
    setBusy(true);
    try {
      const {
        serviceRules: importedServices,
        drugRules: importedDrugs,
        machineRules: importedMachines,
      } = await importLibraryFromExcel(file);
      let nextServices = serviceRules;
      let nextDrugs = drugRules;
      let nextMachines = machineRules;

      if (mode === "overwrite") {
        nextServices = importedServices;
        nextDrugs = importedDrugs;
        if (importedMachines && importedMachines.length > 0) {
          nextMachines = importedMachines;
        }
      } else {
        // Merge: cập nhật hoặc thêm mới
        const serviceMap = new Map(serviceRules.map((r) => [r.MA_DICH_VU.trim(), r]));
        for (const s of importedServices) {
          serviceMap.set(s.MA_DICH_VU.trim(), s);
        }
        nextServices = Array.from(serviceMap.values());

        const drugMap = new Map(drugRules.map((r) => [r.MA_THUOC.trim().toUpperCase(), r]));
        for (const d of importedDrugs) {
          drugMap.set(d.MA_THUOC.trim().toUpperCase(), d);
        }
        nextDrugs = Array.from(drugMap.values());

        if (importedMachines && importedMachines.length > 0) {
          const machineMap = new Map(machineRules.map((m) => [m.code.trim().toUpperCase(), m]));
          for (const m of importedMachines) {
            machineMap.set(m.code.trim().toUpperCase(), m);
          }
          nextMachines = Array.from(machineMap.values());
        }
      }

      setServiceRules(nextServices);
      localStorage.setItem(SERVICE_RULES_KEY, JSON.stringify(nextServices));
      setDrugRules(nextDrugs);
      localStorage.setItem(DRUG_RULES_KEY, JSON.stringify(nextDrugs));
      if (importedMachines && importedMachines.length > 0) {
        setMachineRules(nextMachines);
        localStorage.setItem(MANDATORY_MACHINE_KEY, JSON.stringify(nextMachines));
      }

      await reanalyzeWithRules(nextServices, nextDrugs, nextMachines);
      setNotice(
        `✅ Đã nạp thành công ${importedServices.length} DVKT, ${importedDrugs.length} mã thuốc, ${importedMachines?.length || 0} DVKT bắt buộc mã máy từ file Excel (${
          mode === "merge" ? "chế độ Gộp" : "chế độ Ghi đè"
        }).`,
      );
    } catch (err) {
      setNotice(
        `❌ Lỗi khi đọc file Excel: ${err instanceof Error ? err.message : "Định dạng không hợp lệ"}`,
      );
    } finally {
      setBusy(false);
    }
  }

  function addFiles(list: FileList | null) {
    const incoming = Array.from(list ?? []).filter((file) => {
      const name = file.name.toLowerCase();
      return name.endsWith(".xml") || name.endsWith(".xlsx") || name.endsWith(".xls");
    });
    setFiles((current) => [
      ...current,
      ...incoming.filter((file) => !current.some((old) => old.name === file.name)),
    ]);
    setNotice(incoming.length ? "" : "Chỉ nhận file có phần mở rộng .xml, .xlsx, .xls.");
  }

  function clearAll() {
    setFiles([]);
    setAnalysis(null);
    setNotice("");
  }

  async function handleSendTelegramReport(targetAnalysis = analysis) {
    if (!targetAnalysis) {
      setNotice("Chưa có kết quả phân tích để gửi qua Telegram.");
      return;
    }
    if (!telegramConfig.botToken || !telegramConfig.chatId) {
      setNotice("Chưa cấu hình Bot Token hoặc Chat ID trong tab Cấu hình & Backup.");
      return;
    }

    setNotice("Đang tạo file Excel và gửi qua Telegram...");
    try {
      const workbook = await createXml3ReportWorkbook(targetAnalysis);
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const filename = `${formatTimestampForFilename()}_XML3_duration.xlsx`;
      const caption =
        `📊 <b>BÁO CÁO PHÂN TÍCH XML3 — NSN_XMLCHECK</b>\n\n` +
        `• Số file đã nạp: <b>${targetAnalysis.files.length}</b>\n` +
        `• FILEHOSO XML3: <b>${targetAnalysis.tableFiles}</b>\n` +
        `• Tổng dòng XML3: <b>${targetAnalysis.records.length.toLocaleString("vi-VN")}</b>\n` +
        `• Cảnh báo thời lượng & mốc: <b>${targetAnalysis.warnings.length.toLocaleString("vi-VN")}</b>\n` +
        `• Cảnh báo XML1: <b>${targetAnalysis.xml1Warnings.length}</b>\n` +
        `• Cảnh báo XML2 (Thiếu TT_THAU): <b>${targetAnalysis.xml2Warnings.length}</b>\n` +
        `• Cảnh báo XML3 (Thiếu TT_THAU): <b>${targetAnalysis.ttThauWarnings}</b>\n` +
        `• Cảnh báo XML3 (Mã máy MA_MAY): <b>${targetAnalysis.maMayWarnings}</b>\n` +
        `• Cảnh báo XML3 (Trùng mã máy): <b>${targetAnalysis.duplicateMachineWarnings ?? targetAnalysis.records.filter((r) => r.hasDuplicateMachineWarning).length}</b>\n` +
        `• Cảnh báo XML4 (Thiếu KET_LUAN): <b>${targetAnalysis.xml4Warnings.length}</b>\n` +
        `• Cảnh báo mã bệnh Z00.0 / Z30.1: <b>${targetAnalysis.z000Warnings ? targetAnalysis.z000Warnings.length : 0}</b>\n` +
        `• Thời gian: <b>${new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</b>`;

      const result = await sendTelegramDocument(
        telegramConfig.botToken,
        telegramConfig.chatId,
        caption,
        blob,
        filename,
        telegramConfig.apiHost,
      );

      if (result.ok) {
        setNotice("✅ Đã gửi báo cáo Excel thành công qua Telegram!");
      } else {
        setNotice(`❌ Không gửi được báo cáo qua Telegram: ${result.description}`);
      }
    } catch (error) {
      setNotice(
        `❌ Lỗi khi gửi Telegram: ${error instanceof Error ? error.message : "Không xác định"}`,
      );
    }
  }

  function buildFullBackupInput() {
    return {
      serviceRules,
      drugRules,
      machineRules,
      tt12Catalogs: loadTt12Catalogs(),
      tt12UnitOrder: loadTt12UnitOrder(),
      tt12PriorityUnit: loadTt12PriorityUnit(),
      tt12ExcludedDepts: loadExcludedDepts(),
      icd9Services: loadIcd9Services(),
      correctionPlan,
      groupCodes,
      telegramConfig,
      columnsConfig,
      onlyWarnings,
      auditConfig: {
        groupCodes,
        onlyWarnings,
        checkTimeOverlap,
        checkMaBenhKtForDoiTuong,
        onlyPtttIcd9,
        minBedOverlapMinutes,
        warningColors,
        theme,
        font,
        columnsConfig,
      },
    };
  }

  async function handleSendTelegramBackup(
    type: "library" | "full" | "partial",
    sections?: BackupSectionKey[],
  ) {
    if (!telegramConfig.botToken || !telegramConfig.chatId) {
      setNotice("Chưa cấu hình Bot Token hoặc Chat ID trong tab Cấu hình & Backup.");
      return;
    }

    setNotice("Đang gửi file backup qua Telegram...");
    try {
      let json = "";
      let filename = "";
      let caption = "";

      if (type === "library") {
        json = createLibraryBackupContent(serviceRules, drugRules, machineRules);
        filename = `${formatTimestampForFilename()}_backup_thu_vien_dvkt_thuoc_mamay.json`;
        caption = `💾 <b>BACKUP THƯ VIỆN DỊCH VỤ, THUỐC & MÃ MÁY — NSN_XMLCHECK</b>\n• Số quy tắc DVKT: <b>${serviceRules.length}</b>\n• Số thuốc loại trừ XML2: <b>${drugRules.length}</b>\n• DVKT bắt buộc mã máy: <b>${machineRules.length.toLocaleString("vi-VN")}</b>\n• Thời gian: <b>${new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</b>`;
      } else {
        const input = buildFullBackupInput();
        const activeSecs = sections && sections.length > 0 ? sections : ALL_BACKUP_SECTIONS;
        json = createFullConfigBackupContent(input, activeSecs);
        const tt12Count = Object.keys(input.tt12Catalogs || {}).length;
        filename = `${formatTimestampForFilename()}_${
          activeSecs.length === ALL_BACKUP_SECTIONS.length
            ? "backup_toan_bo_ung_dung"
            : `backup_tuy_chon_${activeSecs.join("_")}`
        }.json`;
        caption =
          `⚙️ <b>BACKUP ${activeSecs.length === ALL_BACKUP_SECTIONS.length ? "TOÀN BỘ ỨNG DỤNG" : "TÙY CHỌN TỪNG PHẦN"} — NSN_XMLCHECK</b>\n` +
          `• Các phần đã sao lưu: <b>${activeSecs.join(", ")}</b>\n` +
          `• Quy tắc DVKT: <b>${serviceRules.length}</b> · Thuốc loại trừ: <b>${drugRules.length}</b> · Mã máy: <b>${machineRules.length.toLocaleString("vi-VN")}</b>\n` +
          `• Đơn vị TT12: <b>${tt12Count} CSKCB</b> · ICD-9-CM: <b>${(input.icd9Services || []).length.toLocaleString("vi-VN")}</b> · Kế hoạch sửa: <b>${correctionPlan.length}</b>\n` +
          `• Thời gian: <b>${new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</b>`;
      }

      const blob = new Blob([json], { type: "application/json;charset=utf-8" });
      const result = await sendTelegramDocument(
        telegramConfig.botToken,
        telegramConfig.chatId,
        caption,
        blob,
        filename,
        telegramConfig.apiHost,
      );

      if (result.ok) {
        setNotice("✅ Đã gửi file backup thành công qua Telegram!");
      } else {
        setNotice(`❌ Không gửi được file backup qua Telegram: ${result.description}`);
      }
    } catch (error) {
      setNotice(
        `❌ Lỗi khi gửi Telegram: ${error instanceof Error ? error.message : "Không xác định"}`,
      );
    }
  }

  const currentTabCols = columnsConfig[alertTab] || getDefaultTabState(alertTab);

  return (
    <div
      style={{
        backgroundColor: "var(--app-bg, #f8fafc)",
        color: "var(--app-text, #0f172a)",
      }}
      className="min-h-screen transition-colors duration-200"
    >
      <header
        style={{
          background: "var(--app-header-bg, linear-gradient(135deg, #0f766e, #059669))",
          color: "var(--app-header-text, #ffffff)",
        }}
        className="border-b shadow-sm"
      >
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-4 md:px-8">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl">🩺</span>
              <h1 className="text-lg font-black tracking-tight">{APP_META.title}</h1>
              <span className="rounded-full bg-emerald-400 text-slate-900 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-black shadow-xs tracking-wide">
                v{APP_META.version}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-teal-100">{APP_META.description}</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowThemeModal(true)}
              className="rounded-xl border border-white/30 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 transition flex items-center gap-1.5 shadow-sm"
              title="Kho giao diện & Tùy chỉnh font chữ"
            >
              <span>🎨 Giao diện & Font</span>
            </button>
            <nav className="flex rounded-xl bg-teal-900/40 p-1">
              {(
                [
                  { id: "checker", label: "Kiểm tra XML", icon: "🔍" },
                  {
                    id: "dossier",
                    label: `Hồ sơ BN (${analysis?.dossiers.length || 0})`,
                    icon: "📂",
                  },
                  { id: "library", label: "Thư viện quy tắc", icon: "📚" },
                  { id: "settings", label: "Cấu hình & Backup", icon: "⚙️" },
                  { id: "guide", label: "Hướng dẫn", icon: "📖" },
                  { id: "about", label: "Tác giả & Donate", icon: "☕" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  onClick={() => setView(item.id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    view === item.id
                      ? "bg-white text-teal-900 shadow-sm"
                      : "text-teal-100 hover:text-white"
                  }`}
                >
                  <span>{item.icon}</span>
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              ))}
            </nav>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-6 md:px-8 space-y-6">
        {notice && (
          <div className="flex items-center justify-between rounded-2xl bg-teal-50 border border-teal-200 px-4 py-3 text-xs font-bold text-teal-900 animate-in fade-in">
            <span>{notice}</span>
            <button
              onClick={() => setNotice("")}
              className="text-teal-600 hover:text-teal-800 ml-2"
            >
              ✕
            </button>
          </div>
        )}

        {view === "checker" && (
          <CheckerView
            files={files}
            analysis={analysis}
            records={records}
            filteredRecords={filteredRecords}
            filteredWarnings={filteredWarnings}
            groupCodes={groupCodes}
            patientQuery={patientQuery}
            alertTab={alertTab}
            availableAlertTabs={availableAlertTabs}
            xmlWarnings={xmlWarnings}
            onlyWarnings={onlyWarnings}
            busy={busy}
            currentTabCols={currentTabCols}
            onUpdateColumnWidth={(colKey, width) => updateColumnWidth(alertTab, colKey, width)}
            onOpenColumnModal={() => setShowColumnModal(true)}
            onAddFiles={addFiles}
            onRemoveFile={(name) =>
              setFiles((current) => current.filter((file) => file.name !== name))
            }
            onClear={clearAll}
            onAnalyze={runAnalysis}
            onGroupCodesChange={handleGroupCodesChange}
            checkTimeOverlap={checkTimeOverlap}
            onCheckTimeOverlapChange={handleCheckTimeOverlapChange}
            checkMaBenhKtForDoiTuong={checkMaBenhKtForDoiTuong}
            onCheckMaBenhKtChange={handleCheckMaBenhKtChange}
            onlyPtttIcd9={onlyPtttIcd9}
            onOnlyPtttIcd9Change={handleOnlyPtttIcd9Change}
            minBedOverlapMinutes={minBedOverlapMinutes}
            onMinBedOverlapMinutesChange={handleMinBedOverlapMinutesChange}
            onPatientQueryChange={setPatientQuery}
            onAlertTabChange={setAlertTab}
            onSummaryFocus={focusSummary}
            onExportWarnings={(source, warnings) => exportWarningList(source, warnings)}
            onAddServiceRule={updateServiceRule}
            onAddExcludedDrug={handleAddExcludedDrug}
            onToggleWarnings={setOnlyWarnings}
            onExport={() => analysis && exportXml3Report(analysis, filteredRecords)}
            onSendTelegramReport={() => handleSendTelegramReport()}
            hasTelegramConfig={Boolean(telegramConfig.botToken && telegramConfig.chatId)}
            onOpenLibrary={() => setView("library")}
            onOpenSettings={() => setView("settings")}
            warningCategoryFilter={warningCategoryFilter}
            onWarningCategoryFilterChange={setWarningCategoryFilter}
            onOpenDetail={setDetailModalData}
            onOpenDossier={handleOpenDossier}
            warningColors={warningColors}
            onOpenColorModal={() => setShowColorModal(true)}
            onExportDuplicateMachine={handleExportDuplicateMachine}
            onExportSamePatientBed={handleExportSamePatientBed}
            onExportBedSharingComparison={handleExportBedSharing}
            onOpenReportExportModal={() => setShowReportExportModal(true)}
            onOpenDirectEdit={(target) => setDirectEditTarget(target)}
            correctionPlan={correctionPlan}
            onOpenCorrectionPlanModal={() => setShowCorrectionPlanModal(true)}
            onAutoGeneratePlan={handleAutoGeneratePlan}
            onSaveCorrectionItems={handleSaveCorrectionItems}
            onResetCorrection={handleResetRecordCorrection}
            onResetRecords={handleResetMultipleRecords}
          />
        )}

        {view === "dossier" && (
          <PatientDossierView
            dossiers={analysis?.dossiers || []}
            selectedMaLk={selectedDossierMaLk}
            onSelectPatient={setSelectedDossierMaLk}
            onBackToChecker={() => setView("checker")}
            onOpenDirectEdit={(target) => setDirectEditTarget(target)}
            correctionPlan={correctionPlan}
            onResetCorrection={handleResetRecordCorrection}
          />
        )}

        {view === "library" && (
          <LibraryView
            serviceRules={serviceRules}
            drugRules={drugRules}
            machineRules={machineRules}
            onSaveServiceRules={handleSaveAllServiceRules}
            onAddServiceRule={async (rule) => {
              const next = [...serviceRules.filter((r) => r.MA_DICH_VU !== rule.MA_DICH_VU), rule];
              await handleSaveAllServiceRules(next);
              setNotice(`Đã thêm dịch vụ ${rule.MA_DICH_VU} vào thư viện.`);
            }}
            onRemoveServiceRule={removeServiceRule}
            onSaveDrugRules={handleSaveAllDrugRules}
            onAddDrugRule={handleAddExcludedDrug}
            onRemoveDrugRule={handleRemoveDrugRule}
            onSaveMachineRules={handleSaveMachineRules}
            onResetMachineRules={handleResetMachineRules}
            onAddMachineRule={handleAddMachineRule}
            onRemoveMachineRule={handleRemoveMachineRule}
            onExportBackup={() => exportLibraryBackup(serviceRules, drugRules, machineRules)}
            onSendTelegramBackup={() => handleSendTelegramBackup("library")}
            hasTelegramConfig={Boolean(telegramConfig.botToken && telegramConfig.chatId)}
            onExportTemplate={exportLibraryTemplate}
            onExportToExcel={() => exportLibraryToExcel(serviceRules, drugRules, machineRules)}
            onImportExcel={handleImportExcel}
            onOpenColorModal={() => setShowColorModal(true)}
            onRefreshXmlAudit={() => reanalyzeWithRules(serviceRules, drugRules, machineRules)}
          />
        )}

        {view === "settings" && (
          <SettingsBackupView
            telegramConfig={telegramConfig}
            columnsConfig={columnsConfig}
            backupStats={{
              serviceCount: serviceRules.length,
              drugCount: drugRules.length,
              machineCount: machineRules.length,
              tt12UnitCount: Object.keys(loadTt12Catalogs()).length,
              icd9Count: loadIcd9Services().length,
              planCount: correctionPlan.length,
            }}
            onOpenColorModal={() => setShowColorModal(true)}
            onSaveTelegramConfig={(cfg) => {
              setTelegramConfig(cfg);
              saveTelegramConfig(cfg);
              setNotice("Đã lưu cấu hình Telegram.");
            }}
            onTestTelegram={async (token, chatId, apiHost) => {
              const res = await testTelegramConnection(token, chatId, apiHost);
              if (res.ok) {
                setNotice("✅ Kiểm tra kết nối Telegram thành công! Bot đã gửi tin nhắn thử.");
              } else {
                setNotice(`❌ Lỗi kết nối Telegram: ${res.description}`);
              }
              return res;
            }}
            onResetColumnsForTab={resetTabColumns}
            onResetAllColumns={resetAllColumns}
            onExportLibraryBackup={() => exportLibraryBackup(serviceRules, drugRules, machineRules)}
            onExportFullBackup={(sections) =>
              exportFullConfigBackup(buildFullBackupInput(), sections)
            }
            onSendTelegramBackup={handleSendTelegramBackup}
            onSendTelegramReport={() => handleSendTelegramReport()}
            hasAnalysis={Boolean(analysis)}
            onRestoreBackup={async (parsed, selectedSections, restoreMode = "overwrite") => {
              const sections =
                selectedSections && selectedSections.length > 0
                  ? selectedSections
                  : parsed.availableSections;
              const restoredLabels: string[] = [];

              if (sections.includes("library")) {
                if (restoreMode === "merge") {
                  const sMap = new Map(serviceRules.map((x) => [x.MA_DICH_VU, x]));
                  parsed.serviceRules.forEach((x) => sMap.set(x.MA_DICH_VU, x));
                  handleSaveAllServiceRules(Array.from(sMap.values()));

                  const dMap = new Map(drugRules.map((x) => [x.MA_THUOC, x]));
                  (parsed.drugRules || []).forEach((x) => dMap.set(x.MA_THUOC, x));
                  handleSaveAllDrugRules(Array.from(dMap.values()));

                  if (parsed.machineRules) {
                    const mMap = new Map(machineRules.map((x) => [x.code, x]));
                    parsed.machineRules.forEach((x) => mMap.set(x.code, x));
                    handleSaveMachineRules(Array.from(mMap.values()));
                  }
                } else {
                  handleSaveAllServiceRules(parsed.serviceRules);
                  handleSaveAllDrugRules(parsed.drugRules || []);
                  if (parsed.machineRules) {
                    handleSaveMachineRules(parsed.machineRules);
                  }
                }
                restoredLabels.push(
                  `Thư viện (${parsed.serviceRules.length} DV, ${parsed.drugRules?.length || 0} thuốc, ${parsed.machineRules?.length || 0} mã máy)`,
                );
              }

              if (sections.includes("tt12")) {
                if (parsed.tt12Catalogs) {
                  if (restoreMode === "merge") {
                    const current = loadTt12Catalogs();
                    const merged = { ...current, ...parsed.tt12Catalogs };
                    await saveTt12CatalogsAsync(merged);
                  } else {
                    await saveTt12CatalogsAsync(parsed.tt12Catalogs);
                  }
                }
                if (parsed.tt12UnitOrder) saveTt12UnitOrder(parsed.tt12UnitOrder);
                if (parsed.tt12PriorityUnit) saveTt12PriorityUnit(parsed.tt12PriorityUnit);
                if (parsed.tt12ExcludedDepts) saveExcludedDepts(parsed.tt12ExcludedDepts);
                restoredLabels.push(
                  `Danh mục 6 bảng TT12 (${Object.keys(parsed.tt12Catalogs || {}).length} CSKCB)`,
                );
              }

              if (sections.includes("icd9") && parsed.icd9Services) {
                if (restoreMode === "merge") {
                  const map = new Map(loadIcd9Services().map((x) => [x.maDichVu, x]));
                  parsed.icd9Services.forEach((x) => map.set(x.maDichVu, x));
                  saveIcd9Services(Array.from(map.values()));
                } else {
                  saveIcd9Services(parsed.icd9Services);
                }
                restoredLabels.push(`ICD-9-CM (${parsed.icd9Services.length} mã)`);
              }

              if (sections.includes("correctionPlan") && parsed.correctionPlan) {
                if (restoreMode === "merge") {
                  handleSaveCorrectionItems(parsed.correctionPlan);
                } else {
                  setCorrectionPlan(parsed.correctionPlan);
                  saveCorrectionPlan(parsed.correctionPlan);
                }
                restoredLabels.push(`Kế hoạch sửa (${parsed.correctionPlan.length} mục)`);
              }

              if (sections.includes("auditConfig")) {
                const ac = parsed.auditConfig;
                const nextGroups = parsed.groupCodes || ac?.groupCodes;
                if (nextGroups) setGroupCodes(nextGroups);
                const nextCols = parsed.columnsConfig || ac?.columnsConfig;
                if (nextCols) saveColsConfig(nextCols);
                const nextOnlyWarn =
                  typeof parsed.onlyWarnings === "boolean" ? parsed.onlyWarnings : ac?.onlyWarnings;
                if (typeof nextOnlyWarn === "boolean") setOnlyWarnings(nextOnlyWarn);
                if (typeof ac?.checkTimeOverlap === "boolean") {
                  setCheckTimeOverlap(ac.checkTimeOverlap);
                  localStorage.setItem(
                    CHECK_TIME_OVERLAP_STORAGE_KEY,
                    JSON.stringify(ac.checkTimeOverlap),
                  );
                }
                if (typeof ac?.checkMaBenhKtForDoiTuong === "boolean") {
                  setCheckMaBenhKtForDoiTuong(ac.checkMaBenhKtForDoiTuong);
                  localStorage.setItem(
                    CHECK_MA_BENH_KT_STORAGE_KEY,
                    JSON.stringify(ac.checkMaBenhKtForDoiTuong),
                  );
                }
                if (typeof ac?.onlyPtttIcd9 === "boolean") {
                  setOnlyPtttIcd9(ac.onlyPtttIcd9);
                  localStorage.setItem(ONLY_PTTT_ICD9_STORAGE_KEY, JSON.stringify(ac.onlyPtttIcd9));
                }
                if (typeof ac?.minBedOverlapMinutes === "number") {
                  setMinBedOverlapMinutes(ac.minBedOverlapMinutes);
                  localStorage.setItem(
                    MIN_BED_OVERLAP_MINUTES_STORAGE_KEY,
                    JSON.stringify(ac.minBedOverlapMinutes),
                  );
                }
                if (ac?.warningColors) {
                  setWarningColors(ac.warningColors);
                  saveWarningColors(ac.warningColors);
                }
                if (ac?.theme || ac?.font) {
                  const t = (ac.theme as ThemeId) || theme;
                  const f = (ac.font as FontId) || font;
                  setTheme(t);
                  setFont(f);
                  saveTheme(t);
                  saveFont(f);
                  applyThemeAndFont(t, f);
                }
                restoredLabels.push("Cấu hình kiểm tra & Giao diện/Cột");
              }

              if (sections.includes("telegram") && parsed.telegramConfig) {
                setTelegramConfig(parsed.telegramConfig);
                saveTelegramConfig(parsed.telegramConfig);
                restoredLabels.push("Telegram Bot");
              }

              setNotice(
                `✅ Đã khôi phục (${restoreMode === "merge" ? "Gộp" : "Ghi đè"}): ${restoredLabels.join(", ")}!`,
              );
            }}
            onResetAllDefaults={async () => {
              if (
                window.confirm(
                  "Bạn có chắc chắn muốn đặt lại toàn bộ cài đặt, kế hoạch và danh mục về mặc định?",
                )
              ) {
                localStorage.removeItem(SERVICE_RULES_KEY);
                localStorage.removeItem(DRUG_RULES_KEY);
                localStorage.removeItem(MANDATORY_MACHINE_KEY);
                localStorage.removeItem(TELEGRAM_CONFIG_KEY);
                localStorage.removeItem(COLUMNS_CONFIG_KEY);
                localStorage.removeItem(CHECK_TIME_OVERLAP_STORAGE_KEY);
                localStorage.removeItem(CHECK_MA_BENH_KT_STORAGE_KEY);
                localStorage.removeItem(ONLY_PTTT_ICD9_STORAGE_KEY);
                localStorage.removeItem(MIN_BED_OVERLAP_MINUTES_STORAGE_KEY);
                await saveTt12CatalogsAsync(DEFAULT_TT12_CATALOGS);
                saveTt12PriorityUnit(DEFAULT_TT12_PRIORITY_UNIT);
                saveTt12UnitOrder([DEFAULT_TT12_PRIORITY_UNIT, "26066"]);
                saveExcludedDepts([...DEFAULT_EXCLUDED_DEPTS]);
                resetIcd9Services();
                setServiceRules([]);
                setDrugRules([]);
                setMachineRules([...DEFAULT_MANDATORY_MACHINE_SERVICES]);
                setGroupCodes([...DEFAULT_GROUP_CODES]);
                setCheckTimeOverlap(true);
                setCheckMaBenhKtForDoiTuong(false);
                setOnlyPtttIcd9(true);
                setMinBedOverlapMinutes(60);
                setTelegramConfig({ ...loadTelegramConfig() });
                setColumnsConfig(getDefaultColumnsConfig());
                setCorrectionPlan([]);
                saveCorrectionPlan([]);
                setNotice("Đã đặt lại toàn bộ cài đặt và danh mục về mặc định.");
              }
            }}
          />
        )}

        {view === "guide" && <GuideView />}
        {view === "about" && <AboutView />}
        {view === "support" && <SupportView />}
      </main>

      {/* Modal Tùy chỉnh cột */}
      {showColumnModal && (
        <ColumnCustomizerModal
          activeTab={alertTab}
          tabColumns={getTabColumns(alertTab)}
          tabState={currentTabCols}
          onToggleColumn={(key) => toggleColumnVisibility(alertTab, key)}
          onSetAll={(val) => setAllTabColumnsVisibility(alertTab, val)}
          onResetTab={() => resetTabColumns(alertTab)}
          onClose={() => setShowColumnModal(false)}
        />
      )}

      {/* Modal chi tiết bệnh nhân (khi click nút Xem) */}
      {detailModalData && (
        <PatientHoverCard
          hoverData={{
            ...detailModalData,
            patient:
              analysis?.patients?.get(detailModalData.maLk) ||
              analysis?.dossierMap?.get(detailModalData.maLk)?.patient ||
              detailModalData.patient,
          }}
          onClose={() => setDetailModalData(null)}
          onOpenDossier={handleOpenDossier}
        />
      )}

      {/* Modal Kho Giao diện & Font chữ */}
      {showThemeModal && (
        <ThemeFontModal
          isOpen={showThemeModal}
          onClose={() => setShowThemeModal(false)}
          currentTheme={theme}
          currentFont={font}
          onSelectTheme={(nextTheme) => {
            setTheme(nextTheme);
            saveTheme(nextTheme);
          }}
          onSelectFont={(nextFont) => {
            setFont(nextFont);
            saveFont(nextFont);
          }}
        />
      )}

      {/* Modal Tùy chỉnh màu sắc cảnh báo */}
      {showColorModal && (
        <WarningColorModal
          isOpen={showColorModal}
          onClose={() => setShowColorModal(false)}
          currentColors={warningColors}
          onSaveColors={(newColors) => {
            setWarningColors(newColors);
            setNotice("Đã cập nhật bảng màu sắc cảnh báo!");
          }}
        />
      )}

      {/* Modal Sửa trực tiếp dòng cảnh báo */}
      {directEditTarget && (
        <DirectEditModal
          isOpen={Boolean(directEditTarget)}
          onClose={() => setDirectEditTarget(null)}
          record={directEditTarget.record}
          warning={directEditTarget.warning}
          source={directEditTarget.source}
          customRow={directEditTarget.customRow}
          initialField={directEditTarget.initialField}
          correctionPlan={correctionPlan}
          onSaveCorrection={handleSaveCorrectionItem}
          onResetCorrection={handleResetRecordCorrection}
        />
      )}

      {/* Modal Kế hoạch chỉnh sửa tự động XML130 */}
      {showCorrectionPlanModal && (
        <CorrectionPlanModal
          isOpen={showCorrectionPlanModal}
          onClose={() => setShowCorrectionPlanModal(false)}
          items={correctionPlan}
          onRemoveItem={handleRemoveCorrectionItem}
          onRemoveItems={handleRemoveCorrectionItems}
          onClearAll={handleClearAllCorrections}
          onAutoGenerate={handleAutoGeneratePlan}
          onExportJson={handleExportCorrectionPlanJson}
          onExportExcel={handleExportCorrectionPlanExcel}
        />
      )}

      {showReportExportModal && (
        <ReportExportModal
          isOpen={showReportExportModal}
          onClose={() => setShowReportExportModal(false)}
          records={analysis?.records || []}
          patients={analysis?.patients}
          onExportExcel={handleExportBedSharing}
        />
      )}

      <footer className="border-t border-slate-200 bg-white px-4 py-4 text-center text-xs text-slate-500">
        v{APP_META.version} · {APP_META.author} ·{" "}
        <button className="text-teal-700 underline" onClick={() => setView("support")}>
          Mời cà phê
        </button>
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// COLUMN FILTER & SORT HELPERS
// ---------------------------------------------------------------------------

function matchesNumberFilter(value: number | null | undefined, filterStr: string): boolean {
  const trimmed = filterStr.trim();
  if (!trimmed) return true;
  if (value === null || value === undefined) return false;

  if (trimmed.startsWith(">=")) {
    const threshold = parseFloat(trimmed.slice(2));
    return !isNaN(threshold) && value >= threshold;
  }
  if (trimmed.startsWith("<=")) {
    const threshold = parseFloat(trimmed.slice(2));
    return !isNaN(threshold) && value <= threshold;
  }
  if (trimmed.startsWith(">")) {
    const threshold = parseFloat(trimmed.slice(1));
    return !isNaN(threshold) && value > threshold;
  }
  if (trimmed.startsWith("<")) {
    const threshold = parseFloat(trimmed.slice(1));
    return !isNaN(threshold) && value < threshold;
  }
  if (trimmed.startsWith("=")) {
    const threshold = parseFloat(trimmed.slice(1));
    return !isNaN(threshold) && value === threshold;
  }

  const num = parseFloat(trimmed);
  if (!isNaN(num) && value === num) return true;
  return String(value).includes(trimmed);
}

// ---------------------------------------------------------------------------
// CHECKER VIEW
// ---------------------------------------------------------------------------
function CheckerView({
  files,
  analysis,
  records,
  filteredRecords,
  filteredWarnings,
  groupCodes,
  patientQuery,
  alertTab,
  availableAlertTabs,
  xmlWarnings,
  onlyWarnings,
  busy,
  currentTabCols,
  onUpdateColumnWidth,
  onOpenColumnModal,
  onAddFiles,
  onRemoveFile,
  onClear,
  onAnalyze,
  onGroupCodesChange,
  checkTimeOverlap,
  onCheckTimeOverlapChange,
  checkMaBenhKtForDoiTuong,
  onCheckMaBenhKtChange,
  onlyPtttIcd9,
  onOnlyPtttIcd9Change,
  minBedOverlapMinutes = 60,
  onMinBedOverlapMinutesChange,
  onPatientQueryChange,
  onAlertTabChange,
  onSummaryFocus,
  onExportWarnings,
  onAddServiceRule,
  onAddExcludedDrug,
  onToggleWarnings,
  onExport,
  onSendTelegramReport,
  hasTelegramConfig,
  onOpenLibrary,
  onOpenSettings,
  warningCategoryFilter,
  onWarningCategoryFilterChange,
  onOpenDetail,
  onOpenDossier,
  warningColors,
  onOpenColorModal,
  onExportDuplicateMachine,
  onExportSamePatientBed,
  onExportBedSharingComparison,
  onOpenReportExportModal,
  onOpenDirectEdit,
  correctionPlan,
  onOpenCorrectionPlanModal,
  onAutoGeneratePlan,
  onSaveCorrectionItems,
  onResetCorrection,
  onResetRecords,
}: {
  files: File[];
  analysis: BatchAnalysis | null;
  records: Xml3Record[];
  filteredRecords: Xml3Record[];
  filteredWarnings: Xml3Record[];
  groupCodes: string[];
  patientQuery: string;
  alertTab: AlertTab;
  availableAlertTabs: string[];
  xmlWarnings: Record<string, ValidationWarning[]>;
  onlyWarnings: boolean;
  busy: boolean;
  currentTabCols: TabColumnState;
  onUpdateColumnWidth: (key: string, width: number) => void;
  onOpenColumnModal: () => void;
  onAddFiles: (files: FileList | null) => void;
  onRemoveFile: (name: string) => void;
  onClear: () => void;
  onAnalyze: () => void;
  onGroupCodesChange: (value: string[]) => void;
  checkTimeOverlap: boolean;
  onCheckTimeOverlapChange: (checked: boolean) => void;
  checkMaBenhKtForDoiTuong?: boolean;
  onCheckMaBenhKtChange: (checked: boolean) => void;
  onlyPtttIcd9?: boolean;
  onOnlyPtttIcd9Change?: (checked: boolean) => void;
  minBedOverlapMinutes?: number;
  onMinBedOverlapMinutesChange?: (mins: number) => void;
  onPatientQueryChange: (value: string) => void;
  onAlertTabChange: (value: AlertTab) => void;
  onSummaryFocus: (value: SummaryFocus) => void;
  onExportWarnings: (source: AlertTab, warnings: ValidationWarning[]) => void;
  onAddServiceRule: (
    record: Xml3Record,
    maxMinutes: number | null,
    minMinutes?: number | null,
  ) => void;
  onAddExcludedDrug: (code: string, name: string) => void;
  onToggleWarnings: (value: boolean) => void;
  onExport: () => void;
  onSendTelegramReport: () => void;
  hasTelegramConfig: boolean;
  onOpenLibrary: () => void;
  onOpenSettings: () => void;
  warningCategoryFilter: WarningCategory;
  onWarningCategoryFilterChange: (cat: WarningCategory) => void;
  onOpenDetail: (data: HoverCardData) => void;
  onOpenDossier: (maLk: string) => void;
  warningColors: Record<WarningCategory, string>;
  onOpenColorModal: () => void;
  onExportDuplicateMachine: () => void;
  onExportSamePatientBed?: () => void;
  onExportBedSharingComparison?: () => void;
  onOpenReportExportModal?: () => void;
  onOpenDirectEdit: (target: {
    record?: Xml3Record;
    warning?: ValidationWarning;
    source: string;
  }) => void;
  correctionPlan: CorrectionItem[];
  onOpenCorrectionPlanModal: () => void;
  onAutoGeneratePlan: () => void;
  onSaveCorrectionItems: (items: CorrectionItem[], msg?: string) => void;
  onResetCorrection?: (maLk: string, tab: string, stt: string, maDichVu?: string) => void;
  onResetRecords?: (keys: { maLk: string; tab: string; stt: string }[]) => void;
}) {
  const categoryCounts = useMemo(() => {
    const list = onlyWarnings ? filteredWarnings : filteredRecords;
    const counts: Record<WarningCategory, number> = {
      all: list.length,
      overMax: 0,
      underMin: 0,
      dupMachine: 0,
      timeOverlap: 0,
      maMay: 0,
      ttThau: 0,
      order: 0,
      equal: 0,
      z000: 0,
      multipleBeds: 0,
      bed: 0,
      ketLuan: 0,
      cccd: 0,
      doiTuongKcb: 0,
      icd9: 0,
    };
    for (const r of list) {
      const isDurApplicable = isDurationCheckApplicableGroup(r.MA_NHOM, groupCodes);
      const minL = r.serviceRule?.minMinutes ?? 1;
      const maxL = r.serviceRule?.maxMinutes ?? DURATION_LIMIT_MINUTES;

      const isOverMax =
        isDurApplicable &&
        ((r.durationMinutes !== null && r.durationMinutes > maxL) ||
          r.detail.includes("so với ngưỡng tối đa") ||
          r.detail.includes("Vượt ngưỡng thời gian") ||
          r.detail.includes("vượt ngưỡng thời gian"));

      const isUnderMin =
        r.status === "negative" ||
        r.status === "missing" ||
        r.status === "invalid" ||
        (isDurApplicable && r.durationMinutes !== null && r.durationMinutes < minL) ||
        r.detail.includes("nhỏ hơn thời gian tối thiểu") ||
        r.detail.includes("Thời lượng 0 phút") ||
        r.detail.includes("Thiếu thời gian") ||
        r.detail.includes("thiếu thời gian") ||
        r.detail.includes("Thời gian âm") ||
        r.detail.includes("không hợp lệ") ||
        r.detail.includes("NGAY_KQ sớm hơn NGAY_TH_YL");

      if (isOverMax) counts.overMax = (counts.overMax || 0) + 1;
      if (isUnderMin) counts.underMin = (counts.underMin || 0) + 1;

      const cat = getXml3RecordCategory(r);
      if (cat !== "all" && cat !== "overMax" && cat !== "underMin") {
        counts[cat] = (counts[cat] || 0) + 1;
      }
      if (r.hasTimeOverlapWarning && cat !== "timeOverlap") {
        counts.timeOverlap = (counts.timeOverlap || 0) + 1;
      }
      if (r.hasDuplicateMachineWarning && cat !== "dupMachine") {
        counts.dupMachine = (counts.dupMachine || 0) + 1;
      }
      if (r.hasEqualWarning && cat !== "equal") {
        counts.equal = (counts.equal || 0) + 1;
      }
      if (r.hasOrderWarning && cat !== "order") {
        counts.order = (counts.order || 0) + 1;
      }
      if (r.hasIcd9Warning && cat !== "icd9") {
        counts.icd9 = (counts.icd9 || 0) + 1;
      }
    }
    if (analysis?.z000Warnings) {
      counts.z000 = Math.max(counts.z000, analysis.z000Warnings.length);
    }
    if (analysis?.xml4Warnings) {
      counts.ketLuan = analysis.xml4Warnings.length;
    }
    if (analysis?.xml1Warnings) {
      const cccdCount = analysis.xml1Warnings.filter(
        (w) => w.message.includes("CCCD") || w.message.includes("12 ký tự"),
      ).length;
      counts.cccd = cccdCount;
      const doiTuongCount = analysis.xml1Warnings.filter(
        (w) =>
          w.MA_DICH_VU === "MA_DOITUONG_KCB" ||
          w.message.includes("MA_DOITUONG_KCB") ||
          w.message.includes("mã đối tượng") ||
          w.message.includes("1.16") ||
          w.message.includes("1.15") ||
          w.message.includes("1.7") ||
          w.message.includes("Phụ lục II") ||
          w.message.includes("sơ sinh"),
      ).length;
      counts.doiTuongKcb = doiTuongCount;
      const icd9Xml1Count = analysis.xml1Warnings.filter(
        (w) =>
          w.MA_DICH_VU === "MA_PTTT_QT" ||
          w.message.includes("MA_PTTT_QT") ||
          w.message.includes("ICD-9") ||
          w.message.includes("ICD9"),
      ).length;
      counts.icd9 = (counts.icd9 || 0) + icd9Xml1Count;
    }
    return counts;
  }, [onlyWarnings, filteredWarnings, filteredRecords, analysis, groupCodes]);

  const totalBedRefusal = useMemo(() => {
    const list = onlyWarnings ? filteredWarnings : filteredRecords;
    return list
      .filter((r) => r.hasBedWarning && r.potentialBedRefusal)
      .reduce((sum, r) => sum + (r.potentialBedRefusal ?? 0), 0);
  }, [onlyWarnings, filteredWarnings, filteredRecords]);

  const [showMetricsGrid, setShowMetricsGrid] = useState(false);

  const [showColumnFilter, setShowColumnFilter] = useState(() => {
    try {
      return localStorage.getItem("nsn_show_col_filter_xml3") === "true";
    } catch {
      return false;
    }
  });

  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [sortConfig, setSortConfig] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);

  const activeFilterCount = useMemo(() => {
    return Object.values(columnFilters).filter((v) => v && v.trim() !== "").length;
  }, [columnFilters]);

  const plannedSet = useMemo(() => {
    const set = new Set<string>();
    for (const x of correctionPlan) {
      if (x.tab === "XML3") {
        set.add(`${x.maLk}_XML3_${String(x.stt).trim()}_${(x.ngayThYl || "").trim()}`);
      } else {
        set.add(`${x.maLk}_${x.tab}_${String(x.stt).trim()}`);
      }
    }
    return set;
  }, [correctionPlan]);

  const [selectedXml3Keys, setSelectedXml3Keys] = useState<Set<string>>(new Set());
  const [lastSelectedXml3Index, setLastSelectedXml3Index] = useState<number | null>(null);
  const [batchDurationMins, setBatchDurationMins] = useState<number>(30);
  const [batchRewindMins, setBatchRewindMins] = useState<number>(10);

  const handleToggleSelectAllXml3 = () => {
    if (selectedXml3Keys.size >= displayRecords.length && displayRecords.length > 0) {
      setSelectedXml3Keys(new Set());
      setLastSelectedXml3Index(null);
    } else {
      const next = new Set<string>();
      for (const r of displayRecords) {
        next.add(`${r.fileName}-${r.MA_LK}-${r.STT}`);
      }
      setSelectedXml3Keys(next);
      setLastSelectedXml3Index(null);
    }
  };

  const handleToggleSelectXml3Row = (
    key: string,
    index: number,
    event?: React.MouseEvent<HTMLElement> | React.ChangeEvent<HTMLInputElement>,
  ) => {
    const isShift = event && "shiftKey" in event && Boolean((event as React.MouseEvent).shiftKey);

    if (isShift && lastSelectedXml3Index !== null && lastSelectedXml3Index !== index) {
      const start = Math.min(lastSelectedXml3Index, index);
      const end = Math.max(lastSelectedXml3Index, index);
      setSelectedXml3Keys((prev) => {
        const next = new Set(prev);
        for (let i = start; i <= end; i++) {
          const r = displayRecords[i];
          if (r) {
            next.add(`${r.fileName}-${r.MA_LK}-${r.STT}`);
          }
        }
        return next;
      });
    } else {
      setSelectedXml3Keys((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
      setLastSelectedXml3Index(index);
    }
  };

  const handleBatchXml3Duration = (mins: number) => {
    if (selectedXml3Keys.size === 0) return;
    const targetRecords = displayRecords.filter((r) =>
      selectedXml3Keys.has(`${r.fileName}-${r.MA_LK}-${r.STT}`),
    );
    const newItems: CorrectionItem[] = [];

    for (const r of targetRecords) {
      if (!r.NGAY_TH_YL) continue;
      const newKq = addMinutesToXmlDateTime(r.NGAY_TH_YL, mins);
      const dossier = analysis?.dossiers?.find((d) => d.maLk === r.MA_LK);
      const ngayVao = dossier?.patient?.NGAY_VAO || r.NGAY_YL || "";
      const ngayRa = dossier?.patient?.NGAY_RA || r.NGAY_KQ || "";
      const tuNgay = toHisDateString(ngayVao) || toHisDateString(r.NGAY_YL);
      const denNgay = toHisDateString(ngayRa) || toHisDateString(r.NGAY_KQ);

      newItems.push({
        id: `plan_xml3_${r.MA_LK}_${r.STT}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        maLk: r.MA_LK,
        maBa: r.MA_BN || dossier?.patient?.MA_BN || "",
        hoTen: r.HO_TEN || dossier?.patient?.HO_TEN || "",
        ngayVao,
        ngayRa,
        tuNgay,
        denNgay,
        tab: "XML3",
        stt: r.STT,
        maDichVu: r.MA_DICH_VU,
        tenDichVu: r.TEN_DICH_VU,
        ngayThYl: r.NGAY_TH_YL,
        ngayYl: r.NGAY_YL,
        field: "NGAY_KQ",
        oldValue: r.NGAY_KQ,
        newValue: newKq,
        lyDo: `Rút ngắn thời lượng kỹ thuật xuống ${mins} phút (NGAY_TH_YL + ${mins}p)`,
        createdAt: new Date().toISOString(),
      });
    }

    if (newItems.length > 0) {
      onSaveCorrectionItems(
        newItems,
        `✓ Đã thêm ${newItems.length} dịch vụ vào Kế hoạch sửa với thời lượng ${mins} phút!`,
      );
      setSelectedXml3Keys(new Set());
    }
  };

  const handleBatchApplyRuleDuration = (safeMargin = 0) => {
    if (selectedXml3Keys.size === 0) return;
    const targetRecords = displayRecords.filter((r) =>
      selectedXml3Keys.has(`${r.fileName}-${r.MA_LK}-${r.STT}`),
    );
    const newItems: CorrectionItem[] = [];

    for (const r of targetRecords) {
      if (!r.NGAY_TH_YL) continue;
      // Áp dụng theo cấu hình quy tắc của từng dịch vụ (serviceRule)
      // Nếu có quy tắc riêng thì lấy maxMinutes, nếu chưa cấu hình thì lấy 30p làm chuẩn an toàn
      const maxMinutes = r.serviceRule?.maxMinutes ?? 70;
      const targetMins = Math.max(1, maxMinutes - safeMargin);
      const newKq = addMinutesToXmlDateTime(r.NGAY_TH_YL, targetMins);

      const dossier = analysis?.dossiers?.find((d) => d.maLk === r.MA_LK);
      const ngayVao = dossier?.patient?.NGAY_VAO || r.NGAY_YL || "";
      const ngayRa = dossier?.patient?.NGAY_RA || r.NGAY_KQ || "";
      const tuNgay = toHisDateString(ngayVao) || toHisDateString(r.NGAY_YL);
      const denNgay = toHisDateString(ngayRa) || toHisDateString(r.NGAY_KQ);

      newItems.push({
        id: `plan_xml3_rule_${r.MA_LK}_${r.STT}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        maLk: r.MA_LK,
        maBa: r.MA_BN || dossier?.patient?.MA_BN || "",
        hoTen: r.HO_TEN || dossier?.patient?.HO_TEN || "",
        ngayVao,
        ngayRa,
        tuNgay,
        denNgay,
        tab: "XML3",
        stt: r.STT,
        maDichVu: r.MA_DICH_VU,
        tenDichVu: r.TEN_DICH_VU,
        ngayThYl: r.NGAY_TH_YL,
        ngayYl: r.NGAY_YL,
        field: "NGAY_KQ",
        oldValue: r.NGAY_KQ,
        newValue: newKq,
        lyDo:
          safeMargin > 0
            ? `Áp dụng theo cấu hình quy tắc dịch vụ: dưới ngưỡng ${safeMargin}p (${targetMins} phút / max: ${maxMinutes}p)`
            : `Áp dụng theo ngưỡng cấu hình quy tắc dịch vụ (${targetMins} phút)`,
        createdAt: new Date().toISOString(),
      });
    }

    if (newItems.length > 0) {
      onSaveCorrectionItems(
        newItems,
        `✓ Đã áp dụng cấu hình quy tắc cho ${newItems.length} dịch vụ XML3!`,
      );
      setSelectedXml3Keys(new Set());
    }
  };

  const handleBatchRewindThYl = (offsetMins = 10) => {
    if (selectedXml3Keys.size === 0) return;
    const targetRecords = displayRecords.filter((r) =>
      selectedXml3Keys.has(`${r.fileName}-${r.MA_LK}-${r.STT}`),
    );
    const newItems: CorrectionItem[] = [];

    for (const r of targetRecords) {
      const base = r.NGAY_KQ || r.NGAY_TH_YL;
      if (!base) continue;
      const newThYl = addMinutesToXmlDateTime(base, -offsetMins);

      const dossier = analysis?.dossiers?.find((d) => d.maLk === r.MA_LK);
      const ngayVao = dossier?.patient?.NGAY_VAO || r.NGAY_YL || "";
      const ngayRa = dossier?.patient?.NGAY_RA || r.NGAY_KQ || "";
      const tuNgay = toHisDateString(ngayVao) || toHisDateString(r.NGAY_YL);
      const denNgay = toHisDateString(ngayRa) || toHisDateString(r.NGAY_KQ);

      newItems.push({
        id: `plan_xml3_th_${r.MA_LK}_${r.STT}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        maLk: r.MA_LK,
        maBa: r.MA_BN || dossier?.patient?.MA_BN || "",
        hoTen: r.HO_TEN || dossier?.patient?.HO_TEN || "",
        ngayVao,
        ngayRa,
        tuNgay,
        denNgay,
        tab: "XML3",
        stt: r.STT,
        maDichVu: r.MA_DICH_VU,
        tenDichVu: r.TEN_DICH_VU,
        ngayThYl: r.NGAY_TH_YL,
        ngayYl: r.NGAY_YL,
        field: "NGAY_TH_YL",
        oldValue: r.NGAY_TH_YL,
        newValue: newThYl,
        lyDo: `Trừ lùi giờ thực hiện y lệnh ${offsetMins} phút so với giờ trả kết quả để tránh trùng giờ (0 phút)`,
        createdAt: new Date().toISOString(),
      });
    }

    if (newItems.length > 0) {
      onSaveCorrectionItems(
        newItems,
        `✓ Đã trừ lùi giờ thực hiện cho ${newItems.length} dịch vụ (-${offsetMins} phút)!`,
      );
      setSelectedXml3Keys(new Set());
    }
  };

  const handleBatchSyncExamTime = () => {
    if (selectedXml3Keys.size === 0) return;
    const targetRecords = displayRecords.filter((r) =>
      selectedXml3Keys.has(`${r.fileName}-${r.MA_LK}-${r.STT}`),
    );
    const newItems: CorrectionItem[] = [];

    for (const r of targetRecords) {
      if (!r.NGAY_TH_YL) continue;
      const dossier = analysis?.dossiers?.find((d) => d.maLk === r.MA_LK);
      const ngayVao = dossier?.patient?.NGAY_VAO || r.NGAY_YL || "";
      const ngayRa = dossier?.patient?.NGAY_RA || r.NGAY_KQ || "";
      const tuNgay = toHisDateString(ngayVao) || toHisDateString(r.NGAY_YL);
      const denNgay = toHisDateString(ngayRa) || toHisDateString(r.NGAY_KQ);

      newItems.push({
        id: `plan_xml3_exam_${r.MA_LK}_${r.STT}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        maLk: r.MA_LK,
        maBa: r.MA_BN || dossier?.patient?.MA_BN || "",
        hoTen: r.HO_TEN || dossier?.patient?.HO_TEN || "",
        ngayVao,
        ngayRa,
        tuNgay,
        denNgay,
        tab: "XML3",
        stt: r.STT,
        maDichVu: r.MA_DICH_VU,
        tenDichVu: r.TEN_DICH_VU,
        ngayThYl: r.NGAY_TH_YL,
        ngayYl: r.NGAY_YL,
        field: "NGAY_YL",
        oldValue: r.NGAY_YL,
        newValue: r.NGAY_TH_YL,
        lyDo: "Đồng bộ thời gian y lệnh bằng thời gian thực hiện y lệnh (công khám)",
        createdAt: new Date().toISOString(),
      });
    }

    if (newItems.length > 0) {
      onSaveCorrectionItems(
        newItems,
        `✓ Đã thêm ${newItems.length} mục đồng bộ thời gian công khám vào Kế hoạch sửa!`,
      );
      setSelectedXml3Keys(new Set());
    }
  };

  const handleBatchAdjustBedRatio = (targetRatio: number) => {
    if (selectedXml3Keys.size === 0) return;
    const targetRecords = displayRecords.filter((r) =>
      selectedXml3Keys.has(`${r.fileName}-${r.MA_LK}-${r.STT}`),
    );
    const newItems: CorrectionItem[] = [];

    for (const r of targetRecords) {
      const dossier = analysis?.dossiers?.find((d) => d.maLk === r.MA_LK);
      const ngayVao = dossier?.patient?.NGAY_VAO || r.NGAY_YL || "";
      const ngayRa = dossier?.patient?.NGAY_RA || r.NGAY_KQ || "";
      const tuNgay = toHisDateString(ngayVao) || toHisDateString(r.NGAY_YL);
      const denNgay = toHisDateString(ngayRa) || toHisDateString(r.NGAY_KQ);

      newItems.push({
        id: `plan_xml3_bed_${r.MA_LK}_${r.STT}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        maLk: r.MA_LK,
        maBa: r.MA_BN || dossier?.patient?.MA_BN || "",
        hoTen: r.HO_TEN || dossier?.patient?.HO_TEN || "",
        ngayVao,
        ngayRa,
        tuNgay,
        denNgay,
        tab: "XML3",
        stt: r.STT,
        maDichVu: r.MA_DICH_VU,
        tenDichVu: r.TEN_DICH_VU || r.TEN_VAT_TU,
        ngayThYl: r.NGAY_TH_YL,
        ngayYl: r.NGAY_YL,
        field: "TYLE_TT",
        oldValue: r.TYLE_TT !== undefined ? String(r.TYLE_TT) : "100",
        newValue: String(targetRatio),
        lyDo: `Điều chỉnh tỷ lệ thanh toán ngày giường về ${targetRatio}% theo Thông tư 39/2024/TT-BYT (KT251)`,
        createdAt: new Date().toISOString(),
      });
    }

    if (newItems.length > 0) {
      onSaveCorrectionItems(
        newItems,
        `✓ Đã thêm ${newItems.length} mục điều chỉnh tỷ lệ thanh toán giường về ${targetRatio}% vào Kế hoạch sửa!`,
      );
      setSelectedXml3Keys(new Set());
    }
  };

  const handleBatchFixIcd9Xml3 = () => {
    if (!onSaveCorrectionItems) return;
    const targetRecords = (
      selectedXml3Keys.size > 0
        ? displayRecords.filter((r) => selectedXml3Keys.has(`${r.fileName}-${r.MA_LK}-${r.STT}`))
        : displayRecords
    ).filter((r) => r.hasIcd9Warning && r.suggestedIcd9);

    if (targetRecords.length === 0) return;

    const newItems: CorrectionItem[] = [];
    for (const r of targetRecords) {
      const dossier = analysis?.dossiers?.find((d) => d.maLk === r.MA_LK);
      const ngayVao = dossier?.patient?.NGAY_VAO || r.NGAY_YL || "";
      const ngayRa = dossier?.patient?.NGAY_RA || r.NGAY_KQ || "";
      const tuNgay = toHisDateString(ngayVao) || toHisDateString(r.NGAY_YL);
      const denNgay = toHisDateString(ngayRa) || toHisDateString(r.NGAY_KQ);

      newItems.push({
        id: `plan_xml3_icd9_${r.MA_LK}_${r.STT}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        maLk: r.MA_LK,
        maBa: r.MA_BN || dossier?.patient?.MA_BN || "",
        hoTen: r.HO_TEN || dossier?.patient?.HO_TEN || "",
        ngayVao,
        ngayRa,
        tuNgay,
        denNgay,
        tab: "XML3",
        stt: r.STT,
        maDichVu: r.MA_DICH_VU,
        tenDichVu: r.TEN_DICH_VU || r.TEN_VAT_TU,
        ngayThYl: r.NGAY_TH_YL,
        ngayYl: r.NGAY_YL,
        field: "MA_PTTT_QT",
        oldValue: r.MA_PTTT_QT || "",
        newValue: r.suggestedIcd9!,
        lyDo:
          r.icd9WarningMessage || "Gán mã PTTT QT (ICD-9-CM Volume 3) theo Quyết định 1184/QĐ-BYT",
        createdAt: new Date().toISOString(),
      });
    }

    if (newItems.length > 0) {
      onSaveCorrectionItems(
        newItems,
        `✓ Đã thêm ${newItems.length} dịch vụ kỹ thuật cần bổ sung mã ICD-9-CM vào Kế hoạch sửa!`,
      );
      setSelectedXml3Keys(new Set());
    }
  };

  const handleBatchResetXml3 = () => {
    if (selectedXml3Keys.size === 0) return;
    const targetRecords = displayRecords.filter((r) =>
      selectedXml3Keys.has(`${r.fileName}-${r.MA_LK}-${r.STT}`),
    );
    if (
      !confirm(
        `Bạn có chắc chắn muốn khôi phục ${targetRecords.length} dòng XML3 đã chọn về dữ liệu ban đầu khi chưa sửa?`,
      )
    ) {
      return;
    }
    if (onResetRecords) {
      onResetRecords(targetRecords.map((r) => ({ maLk: r.MA_LK, tab: "XML3", stt: r.STT })));
    } else if (onResetCorrection) {
      for (const r of targetRecords) {
        onResetCorrection(r.MA_LK, "XML3", r.STT, r.MA_DICH_VU);
      }
    }
    setSelectedXml3Keys(new Set());
  };

  const handleSort = (key: string) => {
    setSortConfig((prev) => {
      if (!prev || prev.key !== key) return { key, dir: "asc" };
      if (prev.dir === "asc") return { key, dir: "desc" };
      return null;
    });
  };

  const handleFilterChange = (key: string, val: string) => {
    setColumnFilters((prev) => ({
      ...prev,
      [key]: val,
    }));
  };

  const handleClearColumnFilters = () => {
    setColumnFilters({});
  };

  const handleToggleColumnFilter = () => {
    setShowColumnFilter((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("nsn_show_col_filter_xml3", String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const displayRecords = useMemo(() => {
    let list = records;

    const hasFilter = Object.keys(columnFilters).some(
      (k) => (columnFilters[k] || "").trim() !== "",
    );
    if (hasFilter) {
      list = list.filter((r) => {
        for (const [key, val] of Object.entries(columnFilters)) {
          const query = (val || "").trim();
          if (!query) continue;

          switch (key) {
            case "status": {
              const label = getRecordStatusLabel(r);
              if (!matchesTextFilter(label, query) && !matchesTextFilter(r.status, query)) {
                return false;
              }
              break;
            }
            case "maLk":
              if (!matchesTextFilter(r.MA_LK, query)) return false;
              break;
            case "hoTen":
              if (!matchesTextFilter(r.HO_TEN, query)) return false;
              break;
            case "maBn":
              if (!matchesTextFilter(r.MA_BN, query)) return false;
              break;
            case "duration":
              if (!matchesNumberFilter(r.durationMinutes, query)) return false;
              break;
            case "overLimit": {
              const limit = r.serviceRule?.maxMinutes ?? 70;
              const over =
                r.durationMinutes !== null && r.durationMinutes > limit
                  ? r.durationMinutes - limit
                  : 0;
              if (!matchesNumberFilter(over, query) && !matchesTextFilter(String(over), query))
                return false;
              break;
            }
            case "detail": {
              const text = `${r.detail} ${r.orderIssues?.join(" ") || ""}`;
              if (!matchesTextFilter(text, query)) return false;
              break;
            }
            case "service": {
              const text = `${r.MA_DICH_VU} ${r.TEN_DICH_VU} ${r.MA_VAT_TU} ${r.TEN_VAT_TU}`;
              if (!matchesTextFilter(text, query)) return false;
              break;
            }
            case "group":
              if (!matchesTextFilter(r.MA_NHOM, query)) return false;
              break;
            case "ttThau":
              if (!matchesTextFilter(r.TT_THAU, query)) return false;
              break;
            case "maMay":
              if (!matchesTextFilter(r.MA_MAY, query)) return false;
              break;
            case "khoa":
              if (!matchesTextFilter(r.MA_KHOA, query)) return false;
              break;
            case "maGiuong":
              if (!matchesTextFilter(r.MA_GIUONG, query)) return false;
              break;
            case "maGiuongTrung":
              if (!matchesTextFilter(r.MA_GIUONG_TRUNG, query)) return false;
              break;
            case "ngayYl":
              if (
                !matchesTextFilter(r.NGAY_YL, query) &&
                !matchesTextFilter(formatXmlDateTime(r.NGAY_YL), query)
              )
                return false;
              break;
            case "ngayThYl":
              if (
                !matchesTextFilter(r.NGAY_TH_YL, query) &&
                !matchesTextFilter(formatXmlDateTime(r.NGAY_TH_YL), query)
              )
                return false;
              break;
            case "ngayKq":
              if (
                !matchesTextFilter(r.NGAY_KQ, query) &&
                !matchesTextFilter(formatXmlDateTime(r.NGAY_KQ), query)
              )
                return false;
              break;
            case "fileName":
              if (!matchesTextFilter(r.fileName, query)) return false;
              break;
            case "stt":
              if (!matchesTextFilter(r.STT, query)) return false;
              break;
            default:
              break;
          }
        }
        return true;
      });
    }

    if (sortConfig) {
      const { key, dir } = sortConfig;
      const factor = dir === "asc" ? 1 : -1;
      list = [...list].sort((a, b) => {
        switch (key) {
          case "status":
            return factor * getRecordStatusLabel(a).localeCompare(getRecordStatusLabel(b), "vi");
          case "maLk":
            return factor * (a.MA_LK || "").localeCompare(b.MA_LK || "", "vi");
          case "hoTen":
            return factor * (a.HO_TEN || "").localeCompare(b.HO_TEN || "", "vi");
          case "maBn":
            return factor * (a.MA_BN || "").localeCompare(b.MA_BN || "", "vi");
          case "duration": {
            const valA = a.durationMinutes ?? (dir === "asc" ? 999999 : -999999);
            const valB = b.durationMinutes ?? (dir === "asc" ? 999999 : -999999);
            return factor * (valA - valB);
          }
          case "overLimit": {
            const limitA = a.serviceRule?.maxMinutes ?? 70;
            const overA =
              a.durationMinutes !== null && a.durationMinutes > limitA
                ? a.durationMinutes - limitA
                : 0;
            const limitB = b.serviceRule?.maxMinutes ?? 70;
            const overB =
              b.durationMinutes !== null && b.durationMinutes > limitB
                ? b.durationMinutes - limitB
                : 0;
            return factor * (overA - overB);
          }
          case "detail":
            return factor * (a.detail || "").localeCompare(b.detail || "", "vi");
          case "service": {
            const textA = a.TEN_DICH_VU || a.MA_DICH_VU || "";
            const textB = b.TEN_DICH_VU || b.MA_DICH_VU || "";
            return factor * textA.localeCompare(textB, "vi");
          }
          case "group":
            return factor * (a.MA_NHOM || "").localeCompare(b.MA_NHOM || "", "vi");
          case "ttThau":
            return factor * (a.TT_THAU || "").localeCompare(b.TT_THAU || "", "vi");
          case "maMay":
            return factor * (a.MA_MAY || "").localeCompare(b.MA_MAY || "", "vi");
          case "khoa":
            return factor * (a.MA_KHOA || "").localeCompare(b.MA_KHOA || "", "vi");
          case "maGiuong":
            return factor * (a.MA_GIUONG || "").localeCompare(b.MA_GIUONG || "", "vi");
          case "maGiuongTrung":
            return factor * (a.MA_GIUONG_TRUNG || "").localeCompare(b.MA_GIUONG_TRUNG || "", "vi");
          case "ngayYl":
            return factor * (a.NGAY_YL || "").localeCompare(b.NGAY_YL || "");
          case "ngayThYl":
            return factor * (a.NGAY_TH_YL || "").localeCompare(b.NGAY_TH_YL || "");
          case "ngayKq":
            return factor * (a.NGAY_KQ || "").localeCompare(b.NGAY_KQ || "");
          case "fileName":
            return factor * (a.fileName || "").localeCompare(b.fileName || "");
          case "stt": {
            const numA = parseInt(a.STT, 10) || 0;
            const numB = parseInt(b.STT, 10) || 0;
            return factor * (numA - numB);
          }
          default:
            return 0;
        }
      });
    }

    return list;
  }, [records, columnFilters, sortConfig]);

  const xml3Icd9List = useMemo(() => {
    return displayRecords.filter((r) => r.hasIcd9Warning && r.suggestedIcd9);
  }, [displayRecords]);

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <details open={!analysis} className="group space-y-4">
          <summary className="cursor-pointer list-none rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-teal-800 shadow-sm flex items-center justify-between">
            <span>
              Cấu hình import, mã nhóm và quy tắc kiểm tra
              <span className="ml-2 text-xs font-normal text-slate-500">(bấm để mở/thu gọn)</span>
            </span>
            <span className="text-xs text-teal-700 font-semibold group-open:rotate-180 transition-transform">
              ▼
            </span>
          </summary>
          <div className="rounded-3xl border border-teal-100 bg-white p-6 shadow-sm md:p-8">
            <div className="mb-4 flex items-start gap-4">
              <div className="grid h-12 w-12 shrink-0 place-content-center rounded-2xl bg-teal-50 text-2xl">
                📤
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-bold text-slate-900">Nạp file XML chứa 15 bảng</h2>
                <p className="mt-1 text-xs md:text-sm text-slate-500 leading-relaxed">
                  Công cụ giải mã nội dung <b>NOIDUNGFILE</b> theo Base64, lấy riêng <b>XML3</b>{" "}
                  (CHI_TIET_DVKT), kiểm tra thời gian (tối thiểu & tối đa), thông tin thầu{" "}
                  <b>XML2</b> (cột 15 TT_THAU) và <b>XML3</b> (MA_NHOM 10/11 bắt buộc có TT_THAU).
                </p>
              </div>
            </div>
            <label className="flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-teal-200 bg-teal-50/50 px-4 text-center transition hover:border-teal-500 hover:bg-teal-50">
              <span className="text-3xl">＋</span>
              <span className="mt-2 text-sm font-semibold text-teal-800">
                Chọn hoặc thêm file XML hoặc Excel XML3 (.xlsx, .xls)
              </span>
              <span className="mt-1 text-xs text-slate-500">
                Hỗ trợ XML1–XML15 Base64 và file Excel xuất XML3 · Xử lý hoàn toàn offline trên
                trình duyệt
              </span>
              <input
                type="file"
                accept=".xml,.xlsx,.xls"
                multiple
                className="hidden"
                onChange={(event) => {
                  onAddFiles(event.target.files);
                  event.currentTarget.value = "";
                }}
              />
            </label>

            {files.length > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-3.5 py-2 text-xs">
                <div className="flex items-center gap-2 text-teal-900 font-medium">
                  <span>
                    📁 Đã chọn <strong>{files.length}</strong> file
                  </span>
                  <span className="hidden sm:inline text-teal-700">
                    (
                    {files
                      .map((f) => f.name)
                      .slice(0, 2)
                      .join(", ")}
                    {files.length > 2 ? ` và ${files.length - 2} file khác` : ""})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onClear}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition shadow-2xs shrink-0"
                  title="Xóa nhanh toàn bộ file đã chọn để import lại từ đầu"
                >
                  <span>🗑️ Xóa tất cả file để nạp lại</span>
                </button>
              </div>
            )}
            <details className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <summary className="cursor-pointer list-none text-xs font-bold uppercase tracking-wide text-slate-500 flex items-center justify-between">
                <span>
                  Mã nhóm áp dụng cảnh báo thời lượng (MA_NHOM · cột 6)
                  <span className="ml-2 normal-case font-normal text-teal-700">
                    · bấm để mở danh sách 18 nhóm
                  </span>
                </span>
                <span className="text-xs text-slate-400">▼</span>
              </summary>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {GROUP_OPTIONS.map((option) => (
                  <label
                    key={option.code}
                    className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm transition hover:border-teal-300 hover:bg-teal-50"
                  >
                    <input
                      type="checkbox"
                      checked={groupCodes.includes(option.code)}
                      onChange={(event) =>
                        onGroupCodesChange(
                          event.target.checked
                            ? [...groupCodes, option.code]
                            : groupCodes.filter((code) => code !== option.code),
                        )
                      }
                      className="mt-0.5 accent-teal-700"
                    />
                    <span>
                      <b className="text-teal-800">Nhóm {option.code}</b>
                      <span className="block text-xs leading-5 text-slate-500">{option.title}</span>
                    </span>
                  </label>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Nhóm 2, 3, 8, 18 luôn được kiểm tra thời lượng; bộ chọn này dùng để mở rộng thêm các
                nhóm khác trong bảng/báo cáo. Nhóm 10 và 11 bắt buộc có TT_THAU.
              </p>
            </details>

            {/* Tùy chọn kiểm tra nâng cao (Thu gọn mặc định để gọn gàng giao diện) */}
            <details className="mt-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 group shadow-2xs">
              <summary className="cursor-pointer list-none text-xs font-bold text-slate-700 flex items-center justify-between select-none">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm">⚙️</span>
                  <span className="font-bold text-slate-800">
                    Tùy chọn kiểm tra nâng cao (Trùng khoảng thời gian & Mã bệnh kèm theo 1.16 /
                    1.7)
                  </span>
                  <span className="text-[11px] font-normal text-slate-500">
                    · bấm để mở/thu gọn
                  </span>
                </div>
                <span className="text-xs text-slate-400 group-open:rotate-180 transition-transform">
                  ▼
                </span>
              </summary>
              <div className="mt-3 space-y-3 pt-3 border-t border-slate-200/70">
                {/* Tùy chọn kiểm tra trùng khoảng thời gian (Interval Overlap) */}
                <div className="rounded-2xl border border-amber-300 bg-amber-50/80 p-3.5 shadow-2xs transition hover:bg-amber-50">
                  <label className="flex cursor-pointer items-start gap-3 select-none">
                    <input
                      type="checkbox"
                      checked={checkTimeOverlap}
                      onChange={(e) => onCheckTimeOverlapChange(e.target.checked)}
                      className="mt-1 h-4 w-4 rounded accent-amber-600 focus:ring-amber-500 cursor-pointer"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                          <span>⏱️</span>
                          <span>
                            Rà soát trùng trong khoảng thời gian (Interval Overlap) giữa các nhóm
                            DVKT & trên cùng mã máy
                          </span>
                        </span>
                        <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-black text-amber-900 border border-amber-400 shadow-2xs">
                          MẶC ĐỊNH BẬT
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                        Kiểm tra các dịch vụ của <b>cùng một người bệnh</b> có khoảng thời gian thực
                        hiện giao nhau (giao giữa [NGAY_TH_YL, NGAY_KQ] &gt; 0 phút giữa các nhóm kỹ
                        thuật hoặc cùng nhóm), đồng thời phát hiện các dịch vụ thực hiện trên{" "}
                        <b>cùng mã máy</b> có khoảng thời gian chồng lấn lên nhau (thay vì chỉ so
                        khớp cùng phút bắt đầu).
                      </p>
                    </div>
                  </label>
                </div>

                {/* Tùy chọn kiểm tra MA_BENH_KT cho đối tượng KCB 1.16 & 1.7 */}
                <div className="rounded-2xl border border-blue-300 bg-blue-50/80 p-3.5 shadow-2xs transition hover:bg-blue-50">
                  <label className="flex cursor-pointer items-start gap-3 select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(checkMaBenhKtForDoiTuong)}
                      onChange={(e) => onCheckMaBenhKtChange?.(e.target.checked)}
                      className="mt-1 h-4 w-4 rounded accent-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                          <span>🏷️</span>
                          <span>
                            Kiểm tra mã bệnh kèm theo (MA_BENH_KT) cho đối tượng KCB (1.16 & 1.7)
                          </span>
                        </span>
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700 border border-slate-300">
                          MẶC ĐỊNH TẮT (CHỈ CĂN CỨ MA_BENH_CHINH)
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                        Cảnh báo mã đối tượng <b>1.16</b> (bệnh Phụ lục II TT 01/2025/TT-BYT) và{" "}
                        <b>1.7</b> (trẻ sơ sinh) sẽ chỉ căn cứ trên cột <b>MA_BENH_CHINH</b> của
                        XML1. Tích chọn ô này nếu muốn mở rộng kiểm tra cả các mã bệnh kèm theo
                        (MA_BENH_KT / MA_BENHKEMTHEO).
                      </p>
                    </div>
                  </label>
                </div>

                {/* Tùy chọn chỉ rà soát & gán ICD-9-CM cho nhóm Phẫu thuật (8) & Thủ thuật (18) */}
                <div className="rounded-2xl border border-emerald-300 bg-emerald-50/80 p-3.5 shadow-2xs transition hover:bg-emerald-50">
                  <label className="flex cursor-pointer items-start gap-3 select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(onlyPtttIcd9)}
                      onChange={(e) => onOnlyPtttIcd9Change?.(e.target.checked)}
                      className="mt-1 h-4 w-4 rounded accent-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                          <span>🩺</span>
                          <span>
                            Chỉ rà soát & gán ICD-9-CM (MA_PTTT_QT) cho nhóm Phẫu thuật (8) & Thủ
                            thuật (18)
                          </span>
                        </span>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-300">
                          MẶC ĐỊNH BẬT
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                        Theo hướng dẫn của Bộ Y tế (QĐ 4440/QĐ-BYT & QĐ 130), cột <b>MA_PTTT_QT</b>{" "}
                        chỉ ghi trong trường hợp người bệnh có thực hiện phẫu thuật, thủ thuật. Khi
                        bật, hệ thống chỉ kiểm tra cảnh báo và tổng hợp ICD-9-CM từ các dịch vụ
                        thuộc nhóm <b>8 (Phẫu thuật)</b> và <b>18 (Thủ thuật)</b> trong XML3 và
                        XML1, bỏ qua các nhóm khác (CĐHA, Xét nghiệm...).
                      </p>
                    </div>
                  </label>
                </div>

                {/* Ngưỡng giao thoa thời gian tối thiểu cho Ngày giường > 1 (cùng BN) */}
                <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5 shadow-2xs transition hover:bg-rose-50">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex-1 min-w-[260px]">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                          <span>🛏️</span>
                          <span>
                            Ngưỡng thời gian giao thoa tối thiểu cảnh báo Ngày giường &gt; 1 (cùng
                            BN)
                          </span>
                        </span>
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 border border-rose-300">
                          MẶC ĐỊNH 60 PHÚT
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                        Đối với ngày giường của <b>cùng một bệnh nhân</b>, nếu thời gian giao thoa
                        giữa 2 dòng ngày giường <b>nhỏ hơn số phút này</b> (mặc định &lt; 60 phút)
                        thì hệ thống sẽ <b>không cảnh báo Ngày giường &gt; 1</b>.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={1440}
                        step={5}
                        value={minBedOverlapMinutes}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10);
                          if (!Number.isNaN(val) && val >= 0) {
                            onMinBedOverlapMinutesChange?.(val);
                          }
                        }}
                        className="w-20 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-center font-mono text-xs font-bold text-rose-900 focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-300"
                      />
                      <span className="text-xs font-bold text-slate-600">phút</span>
                    </div>
                  </div>
                </div>
              </div>
            </details>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
              <span className="text-slate-600 font-medium">
                ⚙️ Thư viện dịch vụ kỹ thuật & danh mục thuốc loại trừ XML2 được quản lý tại tab Thư
                viện riêng.
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onOpenLibrary}
                  className="rounded-lg bg-teal-700 px-3 py-1.5 font-bold text-white hover:bg-teal-800 shadow-sm"
                >
                  Mở Thư viện DV & Thuốc
                </button>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cấu hình & Backup
                </button>
              </div>
            </div>

            {files.length > 0 && (
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                    Danh sách file đã chọn ({files.length}):
                  </div>
                  <button
                    type="button"
                    onClick={onClear}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition"
                    title="Xóa tất cả file"
                  >
                    🗑️ Xóa tất cả file
                  </button>
                </div>
                <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                  {files.map((file) => (
                    <div
                      key={file.name}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm"
                    >
                      <span className="min-w-0 truncate font-mono text-xs text-slate-800">
                        {file.name}
                      </span>
                      <button
                        className="shrink-0 text-xs font-semibold text-rose-600 hover:underline"
                        onClick={() => onRemoveFile(file.name)}
                      >
                        Gỡ
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    className="rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 flex items-center gap-2"
                    disabled={busy}
                    onClick={onAnalyze}
                  >
                    {busy ? "Đang phân tích XML..." : "🚀 Bắt đầu Phân tích XML"}
                  </button>
                  <button
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                    onClick={onClear}
                  >
                    Xóa tất cả file
                  </button>
                </div>
              </div>
            )}
          </div>
        </details>
      </section>

      {analysis && (
        <>
          {/* Thanh tóm tắt nạp file siêu gọn & nút bật/tắt thẻ chi tiết */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-100 bg-white/90 px-4 py-2.5 shadow-xs">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-teal-50 px-2.5 py-1 text-teal-900 border border-teal-200/70">
                <span>📁</span>
                <span>File đã nạp:</span>
                <b className="font-mono font-black">{analysis.files.length}</b>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-teal-50 px-2.5 py-1 text-teal-900 border border-teal-200/70">
                <span>📄</span>
                <span>Hồ sơ XML3:</span>
                <b className="font-mono font-black">
                  {analysis.tableFiles.toLocaleString("vi-VN")}
                </b>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-teal-50 px-2.5 py-1 text-teal-900 border border-teal-200/70">
                <span>📊</span>
                <span>Dòng theo bộ lọc:</span>
                <b className="font-mono font-black">
                  {filteredRecords.length.toLocaleString("vi-VN")}
                </b>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowMetricsGrid((prev) => !prev)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 transition shadow-xs flex items-center gap-1.5 cursor-pointer"
              title="Nhấn để ẩn hoặc hiển thị lưới 16 thẻ thống kê chi tiết phía trên"
            >
              <span>{showMetricsGrid ? "▲ Ẩn thẻ thống kê" : "▼ Hiện thẻ thống kê chi tiết"}</span>
            </button>
          </div>

          {/* Lưới thẻ Metric chi tiết (Ẩn mặc định để tối ưu không gian & tránh trùng thông tin) */}
          {showMetricsGrid && (
            <section className="grid grid-cols-2 gap-2.5 md:grid-cols-4 xl:grid-cols-7 animate-in fade-in duration-150">
              <Metric
                label="File đã nạp"
                value={analysis.files.length}
                onClick={() => onSummaryFocus("files")}
              />
              <Metric
                label="FILEHOSO XML3"
                value={analysis.tableFiles}
                tone="teal"
                onClick={() => onSummaryFocus("xml3")}
              />
              <Metric
                label="Dòng theo bộ lọc"
                value={filteredRecords.length}
                tone="teal"
                onClick={() => onSummaryFocus("rows")}
              />
              <Metric
                label="Cảnh báo XML3"
                value={filteredWarnings.length}
                tone="rose"
                onClick={() => onSummaryFocus("warnings")}
              />
              <Metric
                label="XML1 · Bệnh nhân"
                value={analysis.xml1Warnings.length}
                tone="amber"
                onClick={() => onSummaryFocus("xml1")}
              />
              <Metric
                label="XML2 · TT_THAU"
                value={analysis.xml2Warnings.length}
                tone="rose"
                onClick={() => onSummaryFocus("xml2")}
              />
              <Metric
                label="XML3 · TT_THAU"
                value={analysis.ttThauWarnings}
                tone="rose"
                onClick={() => onSummaryFocus("ttThau")}
              />
              <Metric
                label="XML3 · MÃ_MÁY"
                value={filteredRecords.filter((record) => record.hasMaMayWarning).length}
                tone="rose"
                onClick={() => onSummaryFocus("maMay")}
              />
              <Metric
                label="Trùng máy XML3"
                value={filteredRecords.filter((record) => record.hasDuplicateMachineWarning).length}
                tone="rose"
                onClick={() => onSummaryFocus("dupMachine")}
              />
              <Metric
                label="Trùng khoảng TG"
                value={filteredRecords.filter((record) => record.hasTimeOverlapWarning).length}
                tone="amber"
                onClick={() => onSummaryFocus("timeOverlap")}
              />
              <Metric
                label="XML4 · KET_LUAN"
                value={analysis.xml4Warnings.length}
                tone="amber"
                onClick={() => onSummaryFocus("xml4")}
              />
              <Metric
                label="Mã ICD (Z00.0/Z30.1)"
                value={analysis.z000Warnings ? analysis.z000Warnings.length : 0}
                tone="rose"
                onClick={() => onSummaryFocus("z000")}
              />
              <Metric
                label="Sai thứ tự"
                value={filteredRecords.filter((record) => record.hasOrderWarning).length}
                tone="rose"
                onClick={() => onSummaryFocus("order")}
              />
              <Metric
                label="Trùng mốc"
                value={filteredRecords.filter((record) => record.hasEqualWarning).length}
                tone="rose"
                onClick={() => onSummaryFocus("equal")}
              />
              <Metric
                label="Ngày giường > 1"
                value={
                  filteredRecords.filter(
                    (record) => record.hasBedWarning && record.bedWarningType === "multiple-beds",
                  ).length
                }
                tone="rose"
                onClick={() => onSummaryFocus("multipleBeds")}
              />
              <Metric
                label="Giường ghép (KT251)"
                value={
                  filteredRecords.filter(
                    (record) => record.hasBedWarning && record.bedWarningType !== "multiple-beds",
                  ).length
                }
                tone="rose"
                onClick={() => onSummaryFocus("bed")}
              />
              <Metric
                label="Thiếu thời gian"
                value={filteredRecords.filter((record) => record.status === "missing").length}
                tone="amber"
                onClick={() => onSummaryFocus("missing")}
              />
              <Metric
                label="Thời gian lỗi"
                value={filteredRecords.filter((record) => record.status === "invalid").length}
                tone="amber"
                onClick={() => onSummaryFocus("invalid")}
              />
              <Metric
                label="Thời gian âm"
                value={filteredRecords.filter((record) => record.status === "negative").length}
                tone="slate"
                onClick={() => onSummaryFocus("negative")}
              />
            </section>
          )}

          <section
            id="alert-detail"
            className="overflow-hidden rounded-3xl border border-rose-100 bg-white shadow-sm"
          >
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-rose-50 to-white px-5 py-4 md:flex-row md:items-center md:px-6">
              <div>
                <h2 className="font-bold text-rose-900">Chi tiết cảnh báo & Dữ liệu XML</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Hỗ trợ kéo thả chỉnh độ rộng cột và tùy chỉnh ẩn/hiện cột trên tất cả các tab cảnh
                  báo.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex min-w-[240px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600 focus-within:border-teal-500 focus-within:ring-1 focus-within:ring-teal-200">
                  <span className="font-bold text-teal-700">Tìm kiếm:</span>
                  <input
                    value={patientQuery}
                    onChange={(event) => onPatientQueryChange(event.target.value)}
                    className="min-w-0 flex-1 bg-transparent font-semibold text-slate-800 outline-none placeholder:text-slate-400"
                    placeholder="Mã BN, họ tên, MA_LK, dịch vụ, chi tiết..."
                  />
                  {patientQuery && (
                    <button
                      type="button"
                      onClick={() => onPatientQueryChange("")}
                      className="text-slate-400 hover:text-rose-600 text-xs font-bold cursor-pointer"
                      title="Xóa tìm kiếm"
                    >
                      ✕
                    </button>
                  )}
                </label>
                {alertTab === "XML3" && (
                  <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyWarnings}
                      onChange={(event) => onToggleWarnings(event.target.checked)}
                      className="accent-teal-700"
                    />{" "}
                    Chỉ cảnh báo
                  </label>
                )}
                {alertTab === "XML3" && onExportDuplicateMachine && (
                  <button
                    type="button"
                    onClick={onExportDuplicateMachine}
                    disabled={!categoryCounts.dupMachine}
                    className="rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100 disabled:opacity-40 disabled:cursor-not-allowed shadow-sm flex items-center gap-1.5"
                    title="Xuất riêng file Excel đối chiếu chi tiết các dịch vụ trùng thời gian trên cùng mã máy"
                  >
                    <span>📑 Xuất đối chiếu trùng máy</span>
                    {categoryCounts.dupMachine > 0 && (
                      <span className="rounded-full bg-indigo-600 px-1.5 py-0.2 text-[10px] font-black text-white">
                        {categoryCounts.dupMachine}
                      </span>
                    )}
                  </button>
                )}
                {alertTab === "XML3" && onExportSamePatientBed && (
                  <button
                    type="button"
                    onClick={onExportSamePatientBed}
                    disabled={!categoryCounts.multipleBeds}
                    className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-100 disabled:opacity-40 disabled:cursor-not-allowed shadow-sm flex items-center gap-1.5"
                    title="Xuất riêng file Excel đối chiếu chi tiết các ca kê trùng nhiều giường hoặc số lượng > 1 trong ngày của cùng một bệnh nhân (DTsheet45)"
                  >
                    <span>🛌 Xuất Ngày giường &gt; 1 (cùng BN)</span>
                    {categoryCounts.multipleBeds > 0 && (
                      <span className="rounded-full bg-amber-700 px-1.5 py-0.2 text-[10px] font-black text-white">
                        {categoryCounts.multipleBeds}
                      </span>
                    )}
                  </button>
                )}
                {alertTab === "XML3" && onExportBedSharingComparison && (
                  <button
                    type="button"
                    onClick={onExportBedSharingComparison}
                    disabled={!categoryCounts.bed}
                    className="rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1.5 text-xs font-bold text-stone-900 hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed shadow-sm flex items-center gap-1.5"
                    title="Xuất riêng file Excel đối chiếu chi tiết giường nằm ghép chuẩn mẫu KT251 BHXH"
                  >
                    <span>🛏️ Xuất đối chiếu giường ghép (KT251)</span>
                    {categoryCounts.bed > 0 && (
                      <span className="rounded-full bg-stone-700 px-1.5 py-0.2 text-[10px] font-black text-white">
                        {categoryCounts.bed}
                      </span>
                    )}
                  </button>
                )}
                {onOpenReportExportModal && (
                  <button
                    type="button"
                    onClick={onOpenReportExportModal}
                    className="rounded-lg border border-purple-300 bg-purple-50 px-2.5 py-1.5 text-xs font-bold text-purple-900 hover:bg-purple-100 shadow-sm flex items-center gap-1.5"
                    title="Xuất Báo cáo chuyên đề & Infographics tương tác (HTML/Markdown/PowerPoint)"
                  >
                    <span>📊 Báo cáo &amp; Infographics</span>
                    {categoryCounts.bed > 0 && (
                      <span className="rounded-full bg-purple-600 px-1.5 py-0.2 text-[10px] font-black text-white">
                        {categoryCounts.bed}
                      </span>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenCorrectionPlanModal}
                  className="rounded-lg border border-teal-600 bg-teal-600 text-white px-2.5 py-1.5 text-xs font-bold hover:bg-teal-700 shadow-sm flex items-center gap-1.5"
                  title="Xem và quản lý toàn bộ các mục đã lên kế hoạch chỉnh sửa XML130"
                >
                  <span>📋 Kế hoạch sửa</span>
                  <span className="rounded-full bg-white px-1.5 py-0.2 text-[10px] font-black text-teal-800">
                    {correctionPlan.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenColumnModal}
                  className="rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100 shadow-sm flex items-center gap-1"
                  title="Tùy chỉnh ẩn/hiện các cột của bảng này"
                >
                  <span>⚙️ Tùy chỉnh cột ({alertTab})</span>
                </button>
                {alertTab === "XML3" && (
                  <button
                    type="button"
                    onClick={handleToggleColumnFilter}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold shadow-sm flex items-center gap-1.5 transition ${
                      showColumnFilter
                        ? "border-teal-600 bg-teal-700 text-white hover:bg-teal-800"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                    title="Bật/tắt thanh tìm kiếm và lọc trực tiếp ngay dưới tiêu đề từng cột"
                  >
                    <span>🔍 Bộ lọc cột</span>
                    {activeFilterCount > 0 && (
                      <span className="rounded-full bg-amber-400 px-1.5 py-0.2 text-[10px] font-black text-slate-900">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>
                )}
                {alertTab === "XML3" && activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearColumnFilters}
                    className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 shadow-sm flex items-center gap-1"
                    title="Xóa tất cả bộ lọc ở từng cột"
                  >
                    <span>✕ Xóa lọc ({activeFilterCount})</span>
                  </button>
                )}
                {alertTab === "XML3" && sortConfig && (
                  <button
                    type="button"
                    onClick={() => setSortConfig(null)}
                    className="rounded-lg border border-teal-300 bg-teal-50 px-2 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100 shadow-sm flex items-center gap-1"
                    title="Hủy sắp xếp cột"
                  >
                    <span>
                      ↕ Hủy xếp ({sortConfig.key} {sortConfig.dir === "asc" ? "▲" : "▼"})
                    </span>
                  </button>
                )}
                <button
                  disabled={
                    alertTab === "XML3"
                      ? !analysis.records.length
                      : !(xmlWarnings[alertTab] && xmlWarnings[alertTab].length)
                  }
                  onClick={
                    alertTab === "XML3"
                      ? onExport
                      : () => onExportWarnings(alertTab, xmlWarnings[alertTab] || [])
                  }
                  className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40 shadow-sm"
                >
                  📥 Xuất {alertTab} XLSX
                </button>
                {hasTelegramConfig && (
                  <button
                    onClick={onSendTelegramReport}
                    className="rounded-lg bg-[#229ED9] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1e8ec3] shadow-sm flex items-center gap-1.5"
                    title="Gửi báo cáo Excel kèm tóm tắt qua Telegram"
                  >
                    <span>✈️ Gửi Telegram</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex gap-2 overflow-x-auto border-b border-slate-100 px-5 pt-3 md:px-6">
              {availableAlertTabs.map((tab) => (
                <button
                  key={tab}
                  onClick={() => onAlertTabChange(tab)}
                  className={`whitespace-nowrap rounded-t-xl border-b-2 px-4 py-2.5 text-xs font-black transition ${
                    alertTab === tab
                      ? "border-teal-700 text-teal-800 bg-teal-50/60"
                      : "border-transparent text-slate-400 hover:text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {tab} · {(xmlWarnings[tab]?.length ?? 0).toLocaleString("vi-VN")} cảnh báo
                </button>
              ))}
            </div>

            {/* Thanh Filter Chips phân loại cảnh báo theo màu sắc */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/50 px-5 py-2.5 md:px-6">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1 flex items-center gap-1">
                  <span>🏷️</span> Phân loại lỗi:
                </span>
                {(
                  [
                    "all",
                    "overMax",
                    "underMin",
                    "dupMachine",
                    "timeOverlap",
                    "maMay",
                    "ttThau",
                    "order",
                    "equal",
                    "z000",
                    "multipleBeds",
                    "bed",
                    "ketLuan",
                    "cccd",
                    "doiTuongKcb",
                    "icd9",
                  ] as WarningCategory[]
                ).map((catKey) => {
                  const cfg = WARNING_CATEGORY_CONFIG[catKey];
                  const count = categoryCounts[catKey] ?? 0;
                  const isActive = warningCategoryFilter === catKey;
                  const customColor = warningColors?.[catKey] || cfg.defaultColor;
                  return (
                    <button
                      key={catKey}
                      type="button"
                      onClick={() => {
                        if (catKey === "cccd" || catKey === "doiTuongKcb") {
                          onAlertTabChange("XML1");
                        } else if (catKey === "ketLuan") {
                          onAlertTabChange("XML4");
                        } else if (catKey === "icd9") {
                          if (alertTab !== "XML1" && alertTab !== "XML3") {
                            onAlertTabChange("XML3");
                          }
                        } else if (catKey === "z000") {
                          if (analysis?.z000Warnings && analysis.z000Warnings.length > 0) {
                            onAlertTabChange(analysis.z000Warnings[0].source);
                          } else {
                            onAlertTabChange("XML1");
                          }
                        } else if (catKey !== "all" && alertTab !== "XML3") {
                          onAlertTabChange("XML3");
                        }
                        onWarningCategoryFilterChange(
                          isActive && catKey !== "all" ? "all" : catKey,
                        );
                      }}
                      style={
                        isActive && catKey !== "all"
                          ? {
                              backgroundColor: customColor,
                              borderColor: customColor,
                              color: "#ffffff",
                            }
                          : undefined
                      }
                      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition shadow-xs ${
                        isActive
                          ? catKey === "all"
                            ? "bg-slate-800 text-white border-slate-800 shadow-sm"
                            : ""
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {catKey !== "all" && !isActive && (
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full shrink-0 border border-black/10"
                          style={{ backgroundColor: customColor }}
                        />
                      )}
                      <span>{cfg.icon}</span>
                      <span>{cfg.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${
                          isActive ? "bg-white/25 text-white" : "bg-black/5 text-slate-700"
                        }`}
                      >
                        {count.toLocaleString("vi-VN")}
                      </span>
                      {catKey === "bed" && totalBedRefusal > 0 && (
                        <span
                          className={`rounded-full px-1.5 py-0.2 text-[9px] font-black ${
                            isActive
                              ? "bg-amber-300 text-amber-950"
                              : "bg-rose-100 text-rose-800 border border-rose-300"
                          }`}
                          title={`Tổng tiền có nguy cơ xuất toán BHYT do giường nằm ghép: ${totalBedRefusal.toLocaleString("vi-VN")} VNĐ`}
                        >
                          {(totalBedRefusal / 1000000).toFixed(1)}tr đ
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {alertTab === "XML3" ? (
              records.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-slate-500">
                  Không có dòng phù hợp với bộ lọc hiện tại.
                </div>
              ) : displayRecords.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-slate-500">
                  <span>Không có dòng phù hợp với bộ lọc cột hiện tại.</span>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={handleClearColumnFilters}
                      className="ml-2 font-bold text-teal-700 underline hover:text-teal-800"
                    >
                      Xóa bộ lọc cột ({activeFilterCount})
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Thanh công cụ Thao tác hàng loạt (Bulk Action Toolbar) cho XML3 - Đóng băng ở đỉnh khi cuộn */}
                  {selectedXml3Keys.size > 0 && (
                    <div className="sticky top-0 z-30 mb-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-teal-500 bg-teal-50/98 p-3 shadow-md backdrop-blur-xs animate-in fade-in duration-150">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-700 text-white text-xs font-black shadow-xs">
                          ✓
                        </span>
                        <div>
                          <div className="text-xs font-black text-teal-950">
                            Đã chọn{" "}
                            <span className="text-teal-700 underline font-black">
                              {selectedXml3Keys.size}
                            </span>{" "}
                            dịch vụ XML3
                          </div>
                          <div className="text-[11px] text-teal-700">
                            Áp dụng hiệu chỉnh đồng thời và lưu vào Kế hoạch sửa BHYT
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {/* Rút ngắn thời lượng theo phút */}
                        <div className="flex items-center gap-1.5 rounded-xl bg-white border border-teal-200 px-2.5 py-1.5 shadow-2xs">
                          <span className="text-[11px] font-bold text-slate-700">
                            ⏱️ Giảm thời lượng:
                          </span>
                          {[8, 10, 15, 20, 30, 45, 60].map((mins) => (
                            <button
                              key={mins}
                              type="button"
                              onClick={() => handleBatchXml3Duration(mins)}
                              className={`rounded-lg px-2 py-1 text-[11px] font-bold transition shadow-xs ${
                                batchDurationMins === mins
                                  ? "bg-teal-700 text-white"
                                  : mins <= 10
                                    ? "bg-emerald-50 text-emerald-900 hover:bg-emerald-100 border border-emerald-300"
                                    : "bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200"
                              }`}
                              title={
                                mins <= 10
                                  ? `Rút ngắn theo chuẩn nhanh/điện tim ${mins} phút (NGAY_KQ = NGAY_TH_YL + ${mins}p)`
                                  : `Rút ngắn thời lượng xuống ${mins} phút (NGAY_KQ = NGAY_TH_YL + ${mins}p)`
                              }
                            >
                              {mins <= 10 ? `⭐ ${mins}p` : `${mins}p`}
                            </button>
                          ))}
                          <div className="flex items-center gap-1 border-l border-slate-200 pl-1.5">
                            <input
                              type="number"
                              min={1}
                              max={70}
                              value={batchDurationMins}
                              onChange={(e) =>
                                setBatchDurationMins(Math.max(1, parseInt(e.target.value) || 1))
                              }
                              className="w-12 rounded border border-slate-300 px-1 py-0.5 text-center text-[11px] font-bold text-teal-900"
                              title="Nhập số phút tùy ý"
                            />
                            <span className="text-[10px] text-slate-500 font-semibold">phút</span>
                            <button
                              type="button"
                              onClick={() => handleBatchXml3Duration(batchDurationMins)}
                              className="rounded-lg bg-teal-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-teal-800 shadow-xs flex items-center gap-1"
                            >
                              <span>⚡</span> Áp dụng
                            </button>
                          </div>
                        </div>

                        {/* Nút áp dụng cấu hình quy tắc từng dịch vụ */}
                        <button
                          type="button"
                          onClick={() => handleBatchApplyRuleDuration(0)}
                          className="rounded-xl border border-emerald-400 bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-950 hover:bg-emerald-100 shadow-xs flex items-center gap-1"
                          title="Tự động áp dụng theo ngưỡng tối đa (maxMinutes) trong cấu hình quy tắc của từng dịch vụ đang chọn"
                        >
                          <span>🎯</span> Theo cấu hình quy tắc từng DV
                        </button>

                        {/* Khối trừ lùi giờ thực hiện theo số phút tùy chọn (lấy giờ kết thúc để trừ) */}
                        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50/90 px-2 py-1 shadow-xs">
                          <span className="text-[11px] font-bold text-amber-950 flex items-center gap-1">
                            <span>⏱️</span> Trừ lùi giờ TH (từ giờ KQ):
                          </span>
                          {[8, 10, 15, 20].map((mins) => (
                            <button
                              key={mins}
                              type="button"
                              onClick={() => {
                                setBatchRewindMins(mins);
                                handleBatchRewindThYl(mins);
                              }}
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold transition shadow-2xs cursor-pointer ${
                                batchRewindMins === mins
                                  ? "bg-amber-600 text-white"
                                  : "bg-white text-amber-950 border border-amber-300 hover:bg-amber-100"
                              }`}
                              title={`Trừ lùi giờ thực hiện -${mins} phút so với giờ kết quả`}
                            >
                              -{mins}p
                            </button>
                          ))}
                          <div className="flex items-center gap-1 border-l border-amber-300/80 pl-1.5">
                            <input
                              type="number"
                              min={1}
                              max={180}
                              value={batchRewindMins}
                              onChange={(e) =>
                                setBatchRewindMins(Math.max(1, parseInt(e.target.value) || 1))
                              }
                              className="w-12 rounded border border-amber-300 bg-white px-1 py-0.5 text-center text-[11px] font-bold text-amber-950"
                              title="Nhập số phút tùy ý để trừ lùi so với giờ kết quả"
                            />
                            <span className="text-[10px] text-amber-800 font-semibold">phút</span>
                            <button
                              type="button"
                              onClick={() => handleBatchRewindThYl(batchRewindMins)}
                              className="rounded-lg bg-amber-700 hover:bg-amber-800 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs flex items-center gap-1 cursor-pointer"
                              title={`Áp dụng trừ lùi giờ thực hiện -${batchRewindMins} phút tính từ giờ kết quả`}
                            >
                              <span>⚡</span> Trừ lùi TH
                            </button>
                          </div>
                        </div>

                        {/* Nút đồng bộ công khám */}
                        <button
                          type="button"
                          onClick={handleBatchSyncExamTime}
                          className="rounded-xl border border-sky-300 bg-sky-50 px-3 py-1.5 text-[11px] font-bold text-sky-900 hover:bg-sky-100 shadow-xs flex items-center gap-1"
                          title="Đặt NGAY_YL = NGAY_TH_YL cho các dịch vụ công khám (nhóm 13)"
                        >
                          <span>🩺</span> Đồng bộ YL = TH_YL (Công khám)
                        </button>

                        {/* Nút giảm tỷ lệ giường về 50% (ghép 2) */}
                        <button
                          type="button"
                          onClick={() => handleBatchAdjustBedRatio(50)}
                          className="rounded-xl border border-amber-400 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-950 hover:bg-amber-100 shadow-xs flex items-center gap-1 cursor-pointer"
                          title="Điều chỉnh tỷ lệ thanh toán TYLE_TT về 50% cho các dòng đã chọn theo quy định giường ghép 2 người (TT 39/2024/TT-BYT)"
                        >
                          <span>🛏️</span> Giảm tỷ lệ về 50% (Ghép 2)
                        </button>

                        {/* Nút giảm tỷ lệ giường về 33% (ghép 3+) */}
                        <button
                          type="button"
                          onClick={() => handleBatchAdjustBedRatio(33)}
                          className="rounded-xl border border-amber-400 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-950 hover:bg-amber-100 shadow-xs flex items-center gap-1 cursor-pointer"
                          title="Điều chỉnh tỷ lệ thanh toán TYLE_TT về 33% cho các dòng đã chọn theo quy định giường ghép từ 3 người trở lên (TT 39/2024/TT-BYT)"
                        >
                          <span>🛏️</span> Giảm tỷ lệ về 33% (Ghép 3+)
                        </button>

                        {/* Nút gán mã ICD-9-CM hàng loạt */}
                        <button
                          type="button"
                          onClick={handleBatchFixIcd9Xml3}
                          className="rounded-xl border border-emerald-400 bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-950 hover:bg-emerald-100 shadow-xs flex items-center gap-1 cursor-pointer"
                          title="Gán mã ICD-9-CM Volume 3 theo QĐ 1184/QĐ-BYT cho các dịch vụ kỹ thuật đã chọn có gợi ý"
                        >
                          <span>🩺</span> Gán mã ICD-9-CM
                        </button>

                        {/* Nút khôi phục hàng loạt về ban đầu */}
                        <button
                          type="button"
                          onClick={handleBatchResetXml3}
                          className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-800 hover:bg-rose-100 shadow-xs flex items-center gap-1 cursor-pointer"
                          title="Hủy kế hoạch sửa cho các dòng XML3 đã chọn, khôi phục về dữ liệu ban đầu khi chưa sửa"
                        >
                          <span>↺</span> Khôi phục ban đầu ({selectedXml3Keys.size})
                        </button>

                        {/* Nút mở Kế hoạch sửa */}
                        <button
                          type="button"
                          onClick={onOpenCorrectionPlanModal}
                          className="rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-[11px] font-bold text-indigo-900 hover:bg-indigo-100 shadow-xs flex items-center gap-1"
                          title="Xem danh sách kế hoạch đã lưu"
                        >
                          <span>📋</span> Kế hoạch ({correctionPlan.length})
                        </button>

                        {/* Nút bỏ chọn */}
                        <button
                          type="button"
                          onClick={() => setSelectedXml3Keys(new Set())}
                          className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 shadow-xs"
                        >
                          ✕ Bỏ chọn
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Banner sửa nhanh cho ICD-9 XML3 khi có cảnh báo ICD-9 */}
                  {xml3Icd9List.length > 0 &&
                    (warningCategoryFilter === "icd9" || warningCategoryFilter === "all") && (
                      <div className="sticky top-0 z-30 mb-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-emerald-500 bg-emerald-50/98 p-3 shadow-md backdrop-blur-xs animate-in fade-in duration-150">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-700 text-white text-xs font-black shadow-xs">
                            🩺
                          </span>
                          <div>
                            <div className="text-xs font-black text-emerald-950">
                              Phát hiện{" "}
                              <span className="text-emerald-700 underline font-black">
                                {xml3Icd9List.length}
                              </span>{" "}
                              dịch vụ kỹ thuật thuộc danh mục ánh xạ ICD-9-CM (QĐ 1184/QĐ-BYT) chưa
                              có MA_PTTT_QT
                            </div>
                            <div className="text-[11px] text-emerald-700">
                              Căn cứ Quyết định 1184/QĐ-BYT (25/04/2026) & QĐ 130: Tự động gán mã
                              ICD-9-CM Volume 3 tương ứng vào Kế hoạch sửa
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleBatchFixIcd9Xml3}
                            className="rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 text-xs font-bold shadow-md flex items-center gap-1.5 transition cursor-pointer"
                            title="Tự động gán mã ICD-9-CM tương ứng cho tất cả các dịch vụ kỹ thuật đang hiển thị vào Kế hoạch sửa"
                          >
                            <span>⚡</span> Gán ICD-9 tất cả ({xml3Icd9List.length} DV)
                          </button>

                          {onOpenCorrectionPlanModal && (
                            <button
                              type="button"
                              onClick={onOpenCorrectionPlanModal}
                              className="rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-[11px] font-bold text-emerald-900 hover:bg-emerald-50 shadow-xs flex items-center gap-1 cursor-pointer"
                            >
                              <span>📋</span> Kế hoạch ({correctionPlan.length})
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                  {/* Bảng dữ liệu XML3 với thanh tiêu đề đóng băng (freeze header) khi cuộn */}
                  <div className="relative overflow-x-auto overflow-y-auto max-h-[calc(100vh-250px)] min-h-[380px] rounded-2xl border border-slate-200/90 bg-white shadow-xs">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-100 text-[11px] uppercase tracking-wide text-slate-700 sticky top-0 z-20 select-none shadow-xs border-b border-slate-200">
                        <tr>
                          {/* Cột Checkbox chọn tất cả */}
                          <th className="w-10 min-w-[40px] px-2 py-2 text-center border-r border-slate-200 bg-slate-100">
                            <input
                              type="checkbox"
                              checked={
                                displayRecords.length > 0 &&
                                selectedXml3Keys.size === displayRecords.length
                              }
                              onChange={handleToggleSelectAllXml3}
                              className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer"
                              title="Chọn tất cả các dòng đang hiển thị"
                            />
                          </th>
                          {TAB_COLUMNS.XML3.filter(
                            (col) => currentTabCols.visible[col.key] !== false,
                          ).map((col) => (
                            <ResizableTh
                              key={col.key}
                              width={currentTabCols.widths[col.key] || col.defaultWidth}
                              onResize={(w) => onUpdateColumnWidth(col.key, w)}
                              isCompact={col.isCompact}
                              isWide={col.isWide}
                              sortDir={sortConfig?.key === col.key ? sortConfig.dir : null}
                              onSort={() => handleSort(col.key)}
                              hasFilter={Boolean(columnFilters[col.key]?.trim())}
                            >
                              {col.label}
                            </ResizableTh>
                          ))}
                        </tr>
                        {showColumnFilter && (
                          <tr className="bg-slate-50 border-t border-slate-200 text-slate-700 font-normal normal-case">
                            <th className="w-10 min-w-[40px] p-1 border-r border-slate-200 bg-slate-50 text-center text-slate-400 text-[10px]">
                              —
                            </th>
                            {TAB_COLUMNS.XML3.filter(
                              (col) => currentTabCols.visible[col.key] !== false,
                            ).map((col) => {
                              const filterVal = columnFilters[col.key] || "";
                              const colWidthStyle = {
                                width: `${currentTabCols.widths[col.key] || col.defaultWidth}px`,
                                minWidth: `${currentTabCols.widths[col.key] || col.defaultWidth}px`,
                                maxWidth: `${currentTabCols.widths[col.key] || col.defaultWidth}px`,
                              };
                              return (
                                <th
                                  key={`filter-${col.key}`}
                                  style={colWidthStyle}
                                  className="p-1 border-r border-slate-200 last:border-r-0 bg-slate-50/95"
                                >
                                  {col.key === "status" ? (
                                    <select
                                      value={filterVal}
                                      onChange={(e) => handleFilterChange(col.key, e.target.value)}
                                      className="w-full rounded border border-slate-300 bg-white px-1 py-1 text-[11px] font-medium text-slate-700 focus:border-teal-500 focus:outline-none"
                                    >
                                      <option value="">Tất cả</option>
                                      <option value="ĐẠT">ĐẠT</option>
                                      <option value="VƯỢT MAX">VƯỢT MAX</option>
                                      <option value="DƯỚI MIN">DƯỚI MIN</option>
                                      <option value="THỜI LƯỢNG 0">THỜI LƯỢNG 0</option>
                                      <option value="TRÙNG MÁY">TRÙNG MÁY</option>
                                      <option value="TRÙNG KHOẢNG">TRÙNG KHOẢNG</option>
                                      <option value="MÃ MÁY">MÃ MÁY</option>
                                      <option value="TT_THAU">TT_THAU</option>
                                      <option value="SAI THỨ TỰ">SAI THỨ TỰ</option>
                                      <option value="TRÙNG MỐC">TRÙNG MỐC</option>
                                      <option value="GIƯỜNG">GIƯỜNG (Tất cả)</option>
                                      <option value="GHÉP 2 NGƯỜI">GHÉP 2 NGƯỜI</option>
                                      <option value="GHÉP 3+ NGƯỜI">GHÉP 3+ NGƯỜI</option>
                                      <option value="GỐI ĐẦU">GỐI ĐẦU NHIỀU NGÀY</option>
                                      <option value="NGÀY GIƯỜNG > 1">NGÀY GIƯỜNG &gt; 1</option>
                                      <option value="TRÙNG PHÚT">TRÙNG PHÚT GIÁP RANH</option>
                                      <option value="THIẾU MÃ GIƯỜNG">THIẾU MÃ GIƯỜNG</option>
                                      <option value="VƯỢT GIỜ RA">VƯỢT GIỜ RA VIỆN</option>
                                      <option value="Z00.0">Z00.0</option>
                                      <option value="Z30.1">Z30.1</option>
                                      <option value="THIẾU">THIẾU / LỖI</option>
                                    </select>
                                  ) : col.key === "detail" ? (
                                    <div className="space-y-1">
                                      <select
                                        value={
                                          [
                                            "",
                                            "so với ngưỡng tối đa",
                                            "nhỏ hơn thời gian tối thiểu",
                                            "Thời lượng 0 phút",
                                            "Thiếu thời gian",
                                            "Thời gian âm",
                                            "trên cùng mã máy",
                                            "Trùng khoảng thời gian",
                                            "không tồn tại trong Bảng 6",
                                            "bắt buộc phải có MA_MAY",
                                            "TT_THAU không được để trống",
                                            "Kiểm tra thứ tự",
                                            "Kiểm tra trùng mốc",
                                            "gối đầu liên tiếp",
                                            "ghép",
                                            "vượt quá 1 ngày",
                                            "Thiếu mã giường",
                                            "VƯỢT GIỜ RA",
                                            "Z00.0",
                                            "Z30.1",
                                          ].includes(filterVal)
                                            ? filterVal
                                            : ""
                                        }
                                        onChange={(e) =>
                                          handleFilterChange(col.key, e.target.value)
                                        }
                                        className="w-full rounded border border-slate-300 bg-white px-1 py-0.5 text-[10px] font-medium text-slate-700 focus:border-teal-500 focus:outline-none"
                                        title="Chọn nhanh mẫu lỗi chi tiết"
                                      >
                                        <option value="">-- Mẫu lỗi chi tiết --</option>
                                        <option value="so với ngưỡng tối đa">
                                          Vượt thời lượng tối đa
                                        </option>
                                        <option value="nhỏ hơn thời gian tối thiểu">
                                          Nhỏ hơn thời gian tối thiểu
                                        </option>
                                        <option value="Thời lượng 0 phút">Thời lượng 0 phút</option>
                                        <option value="Thiếu thời gian">
                                          Thiếu NGAY_TH_YL hoặc KQ
                                        </option>
                                        <option value="Thời gian âm">
                                          Thời gian âm (KQ &lt; TH_YL)
                                        </option>
                                        <option value="trên cùng mã máy">Trùng cùng mã máy</option>
                                        <option value="Trùng khoảng thời gian">
                                          Trùng khoảng thời gian
                                        </option>
                                        <option value="không tồn tại trong Bảng 6">
                                          Mã máy ngoài Bảng 6 TT12
                                        </option>
                                        <option value="bắt buộc phải có MA_MAY">
                                          Thiếu mã máy bắt buộc
                                        </option>
                                        <option value="TT_THAU không được để trống">
                                          Thiếu TT_THAU (nhóm 10/11)
                                        </option>
                                        <option value="Kiểm tra thứ tự">
                                          Sai thứ tự thời gian
                                        </option>
                                        <option value="Kiểm tra trùng mốc">
                                          Trùng mốc thời gian
                                        </option>
                                        <option value="gối đầu liên tiếp">
                                          Giường gối đầu liên tiếp
                                        </option>
                                        <option value="ghép">Giường ghép phòng/giường</option>
                                        <option value="vượt quá 1 ngày">
                                          Ngày giường &gt; 1 ngày
                                        </option>
                                        <option value="Thiếu mã giường">Thiếu mã giường</option>
                                        <option value="VƯỢT GIỜ RA">Vượt giờ ra viện</option>
                                        <option value="Z00.0">Mã bệnh Z00.0</option>
                                        <option value="Z30.1">Mã bệnh Z30.1</option>
                                      </select>
                                      <div className="relative flex items-center">
                                        <input
                                          type="text"
                                          value={filterVal}
                                          onChange={(e) =>
                                            handleFilterChange(col.key, e.target.value)
                                          }
                                          placeholder="Hoặc gõ từ khóa..."
                                          className="w-full rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none"
                                        />
                                        {filterVal && (
                                          <button
                                            type="button"
                                            onClick={() => handleFilterChange(col.key, "")}
                                            className="absolute right-1 text-slate-400 hover:text-rose-600 text-[10px] font-bold"
                                            title="Xóa ô lọc này"
                                          >
                                            ✕
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  ) : col.key === "group" ? (
                                    <select
                                      value={filterVal}
                                      onChange={(e) => handleFilterChange(col.key, e.target.value)}
                                      className="w-full rounded border border-slate-300 bg-white px-1 py-1 text-[11px] font-medium text-slate-700 focus:border-teal-500 focus:outline-none"
                                    >
                                      <option value="">Tất cả nhóm</option>
                                      <option value="1">01 - Khám bệnh</option>
                                      <option value="2">02 - PTTT</option>
                                      <option value="3">03 - CĐHA, TDCN</option>
                                      <option value="4">04 - Thuốc</option>
                                      <option value="7">07 - Máu & chế phẩm</option>
                                      <option value="8">08 - Xét nghiệm</option>
                                      <option value="10">10 - VTYT</option>
                                      <option value="11">11 - VTYT thay thế</option>
                                      <option value="12">12 - Vận chuyển</option>
                                      <option value="14">14 - Giường ngoại trú</option>
                                      <option value="15">15 - Giường nội trú</option>
                                      <option value="16">16 - Giường lưu</option>
                                      <option value="17">17 - Thuốc K/ĐB</option>
                                      <option value="18">18 - DVKT khác</option>
                                    </select>
                                  ) : col.key === "ttThau" ? (
                                    <select
                                      value={filterVal}
                                      onChange={(e) => handleFilterChange(col.key, e.target.value)}
                                      className="w-full rounded border border-slate-300 bg-white px-1 py-1 text-[11px] font-medium text-slate-700 focus:border-teal-500 focus:outline-none"
                                    >
                                      <option value="">Tất cả</option>
                                      <option value="trống">Trống / Chưa có thầu</option>
                                      <option value="QĐ">Có thông tin thầu</option>
                                    </select>
                                  ) : (
                                    <div className="relative flex items-center">
                                      <input
                                        type="text"
                                        value={filterVal}
                                        onChange={(e) =>
                                          handleFilterChange(col.key, e.target.value)
                                        }
                                        placeholder={
                                          col.key === "duration"
                                            ? "vd >70"
                                            : col.key === "overLimit"
                                              ? "vd >0"
                                              : col.key === "maMay"
                                                ? "Tìm/trống"
                                                : "Lọc..."
                                        }
                                        className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none"
                                      />
                                      {filterVal && (
                                        <button
                                          type="button"
                                          onClick={() => handleFilterChange(col.key, "")}
                                          className="absolute right-1 text-slate-400 hover:text-rose-600 text-[10px] font-bold"
                                          title="Xóa ô lọc này"
                                        >
                                          ✕
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </th>
                              );
                            })}
                          </tr>
                        )}
                      </thead>
                      <tbody>
                        {displayRecords.map((record, index) => {
                          const recordKey = `${record.fileName}-${record.MA_LK}-${record.STT}`;
                          return (
                            <WarningRow
                              key={`${recordKey}-${index}`}
                              record={record}
                              tabCols={currentTabCols}
                              onAddServiceRule={onAddServiceRule}
                              onOpenDetail={onOpenDetail}
                              onOpenDossier={onOpenDossier}
                              warningColors={warningColors}
                              onOpenDirectEdit={onOpenDirectEdit}
                              isPlanned={
                                plannedSet.has(
                                  `${record.MA_LK}_XML3_${String(record.STT).trim()}_${(record.NGAY_TH_YL || "").trim()}`,
                                ) ||
                                plannedSet.has(`${record.MA_LK}_XML3_${String(record.STT).trim()}_`)
                              }
                              isSelected={selectedXml3Keys.has(recordKey)}
                              onToggleSelect={(e) => handleToggleSelectXml3Row(recordKey, index, e)}
                              correctionPlan={correctionPlan}
                              onResetCorrection={onResetCorrection}
                              groupCodes={groupCodes}
                              onSaveCorrectionItems={onSaveCorrectionItems}
                              analysis={analysis}
                            />
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )
            ) : (
              <ValidationTable
                source={alertTab}
                warnings={
                  warningCategoryFilter === "all"
                    ? xmlWarnings[alertTab] || []
                    : (xmlWarnings[alertTab] || []).filter(
                        (w) => getValidationWarningCategory(w) === warningCategoryFilter,
                      )
                }
                tabCols={currentTabCols}
                patientQuery={patientQuery}
                onUpdateColumnWidth={onUpdateColumnWidth}
                onExport={() => onExportWarnings(alertTab, xmlWarnings[alertTab] || [])}
                onAddExcludedDrug={onAddExcludedDrug}
                onOpenDetail={onOpenDetail}
                onOpenDossier={onOpenDossier}
                warningColors={warningColors}
                onOpenDirectEdit={onOpenDirectEdit}
                plannedSet={plannedSet}
                onSaveCorrectionItems={onSaveCorrectionItems}
                analysis={analysis}
                onOpenCorrectionPlanModal={onOpenCorrectionPlanModal}
                correctionPlanCount={correctionPlan.length}
                onResetCorrection={onResetCorrection}
              />
            )}
          </section>

          {analysis.errors.length > 0 && (
            <details className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
              <summary className="cursor-pointer text-sm font-bold text-slate-700">
                Nhật ký xử lý ({analysis.errors.length} dòng)
              </summary>
              <pre className="mt-3 max-h-60 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-950 p-4 text-xs leading-5 text-slate-200">
                {analysis.errors.join("\n")}
              </pre>
            </details>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// RESIZABLE TH
// ---------------------------------------------------------------------------
function ResizableTh({
  children,
  width,
  onResize,
  isCompact = false,
  isWide = false,
  sortDir,
  onSort,
  hasFilter = false,
}: {
  children: React.ReactNode;
  width?: number;
  onResize: (width: number) => void;
  isCompact?: boolean;
  isWide?: boolean;
  sortDir?: "asc" | "desc" | null;
  onSort?: () => void;
  hasFilter?: boolean;
}) {
  const startXRef = useRef(0);
  const startWidthRef = useRef(0);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    startXRef.current = e.clientX;
    startWidthRef.current = width || 100;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const diff = moveEvent.clientX - startXRef.current;
      onResize(Math.max(40, startWidthRef.current + diff));
    };

    const handleMouseUp = () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  };

  return (
    <th
      style={{
        width: width ? `${width}px` : undefined,
        minWidth: width ? `${width}px` : undefined,
        maxWidth: width ? `${width}px` : undefined,
      }}
      onClick={() => {
        if (onSort) onSort();
      }}
      className={`group/th relative px-3 py-2.5 font-bold border-r border-slate-200 bg-slate-100 last:border-r-0 select-none transition-colors ${
        onSort ? "cursor-pointer hover:bg-slate-200/80" : ""
      } ${sortDir ? "bg-teal-50/90 text-teal-900 border-b-2 border-b-teal-600" : ""} ${
        isCompact ? "bg-amber-50/70 text-amber-900" : isWide ? "bg-teal-50/70 text-teal-900" : ""
      }`}
      title={onSort ? "Bấm để sắp xếp theo cột này" : undefined}
    >
      <div className="flex items-center justify-between gap-1 pr-2">
        <span className="truncate">{children}</span>
        <div className="flex items-center gap-1 shrink-0">
          {hasFilter && (
            <span className="text-[10px] text-teal-700 font-black" title="Cột này đang có bộ lọc">
              🔍
            </span>
          )}
          {onSort && (
            <span
              className={`text-[11px] transition-opacity ${
                sortDir
                  ? "opacity-100 font-black text-teal-700"
                  : "opacity-30 group-hover/th:opacity-80 text-slate-400"
              }`}
            >
              {sortDir === "asc" ? "▲" : sortDir === "desc" ? "▼" : "↕"}
            </span>
          )}
        </div>
      </div>
      <div
        onMouseDown={handleMouseDown}
        onClick={(e) => e.stopPropagation()}
        className="absolute top-0 right-0 h-full w-2 cursor-col-resize hover:bg-teal-500/50 select-none z-10"
        title="Kéo thả để chỉnh độ rộng cột"
      />
    </th>
  );
}

// ---------------------------------------------------------------------------
// WARNING ROW (XML3)
// ---------------------------------------------------------------------------
function WarningRow({
  record,
  tabCols,
  onAddServiceRule,
  onOpenDetail,
  onOpenDossier,
  warningColors,
  onOpenDirectEdit,
  isPlanned: isPlannedProp = false,
  isSelected = false,
  onToggleSelect,
  correctionPlan,
  onResetCorrection,
  groupCodes,
  onSaveCorrectionItems,
  analysis,
}: {
  record: Xml3Record;
  tabCols: TabColumnState;
  onAddServiceRule: (
    record: Xml3Record,
    maxMinutes: number | null,
    minMinutes?: number | null,
  ) => void;
  onOpenDetail?: (data: HoverCardData) => void;
  onOpenDossier?: (maLk: string) => void;
  warningColors?: Record<WarningCategory, string>;
  onOpenDirectEdit?: (target: {
    record?: Xml3Record;
    warning?: ValidationWarning;
    source: string;
  }) => void;
  isPlanned?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (e: React.MouseEvent<HTMLElement> | React.ChangeEvent<HTMLInputElement>) => void;
  correctionPlan?: CorrectionItem[];
  onResetCorrection?: (
    maLk: string,
    tab: string,
    stt: string,
    maDichVu?: string,
    ngayThYl?: string,
  ) => void;
  groupCodes?: string[];
  onSaveCorrectionItems?: (items: CorrectionItem[], msg?: string) => void;
  analysis?: BatchAnalysis | null;
}) {
  const cat = getXml3RecordCategory(record);
  const catMeta = WARNING_CATEGORY_CONFIG[cat];
  const customColor = warningColors?.[cat] || catMeta.defaultColor;

  // Lấy các mục đã lập kế hoạch sửa cho dòng này (đối chiếu chính xác cả STT và NGAY_TH_YL gốc)
  const plannedItems = useMemo(() => {
    if (!correctionPlan || correctionPlan.length === 0) return [];
    const recStt = String(record.STT || "").trim();
    const recDv = (record.MA_DICH_VU || "").trim();
    const recTh = (record.NGAY_TH_YL || "").trim();

    return correctionPlan.filter((x) => {
      if (x.maLk !== record.MA_LK || x.tab !== "XML3") return false;
      const xStt = String(x.stt || "").trim();
      const xDv = (x.maDichVu || "").trim();
      const xTh = (x.ngayThYl || "").trim();

      const matchStt = recStt !== "" && xStt === recStt;
      const matchService = recDv !== "" && xDv === recDv;
      const matchThYl = recTh !== "" && xTh === recTh;

      if (xTh && recTh) {
        return matchThYl && (matchStt || matchService);
      }
      if (recStt && xStt) {
        return matchStt && (!xDv || !recDv || matchService);
      }
      return false;
    });
  }, [correctionPlan, record]);

  const plannedKq = plannedItems.find((x) => x.field === "NGAY_KQ");
  const plannedTh = plannedItems.find((x) => x.field === "NGAY_TH_YL");
  const isPlanned = plannedItems.length > 0 || isPlannedProp;

  const effectiveTh = plannedTh ? plannedTh.newValue : record.NGAY_TH_YL;
  const effectiveKq = plannedKq ? plannedKq.newValue : record.NGAY_KQ;
  const newDuration = calcDiffMinutes(effectiveTh, effectiveKq);

  const rowHasWarning = isWarning(record);

  const label = getRecordStatusLabel(record);

  const isVisible = (key: string) => tabCols.visible[key] !== false;
  const colWidth = (key: string, def: number) => ({
    width: `${tabCols.widths[key] || def}px`,
    minWidth: `${tabCols.widths[key] || def}px`,
    maxWidth: `${tabCols.widths[key] || def}px`,
  });

  return (
    <tr
      onClick={(e) => {
        if (e.shiftKey || e.ctrlKey || e.metaKey) {
          onToggleSelect?.(e);
        }
      }}
      className={`border-t border-slate-200/70 align-top transition-colors select-text ${
        isSelected
          ? "bg-teal-50 hover:bg-teal-100/80"
          : isPlanned
            ? "bg-emerald-50/80 hover:bg-emerald-100/80 border-l-4 border-l-emerald-500 font-medium shadow-2xs"
            : rowHasWarning
              ? "bg-rose-50/60 hover:bg-rose-100/60"
              : "hover:bg-slate-50/80"
      }`}
    >
      {/* Ô checkbox chọn dòng */}
      <td className="w-10 min-w-[40px] px-2 py-2.5 text-center">
        <input
          type="checkbox"
          checked={isSelected}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect?.(e);
          }}
          onChange={() => {}}
          className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer"
        />
      </td>
      {isVisible("status") && (
        <td style={colWidth("status", 85)} className="px-3 py-2.5 text-center">
          {record.hasBedWarning && record.bedAuditAction === "rejected" ? (
            <div>
              <span className="inline-block rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-tight bg-rose-700 text-white shadow-2xs">
                {label}
              </span>
              {record.potentialBedRefusal ? (
                <div
                  className="mt-1 rounded bg-rose-100 px-1 py-0.5 text-[9.5px] font-mono font-black text-rose-800 border border-rose-300"
                  title="Ước tính số tiền BHYT từ chối thanh toán do trùng giường"
                >
                  -{(record.potentialBedRefusal / 1000).toFixed(0)}k đ
                </div>
              ) : null}
            </div>
          ) : record.hasBedWarning &&
            record.bedWarningType === "multiple-beds" &&
            record.isRetainedBed ? (
            <div>
              <span className="inline-block rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-tight bg-emerald-600 text-white shadow-2xs border border-emerald-700">
                NGÀY GIƯỜNG &gt; 1
              </span>
              <div className="mt-0.5 text-[9px] font-bold text-emerald-700">Giữ lại (0đ)</div>
            </div>
          ) : record.hasBedWarning && record.isRetainedBed ? (
            <div>
              <span className="inline-block rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-tight bg-emerald-600 text-white shadow-2xs border border-emerald-700">
                GIỮ LẠI (0đ)
              </span>
              <div className="mt-0.5 text-[9px] font-bold text-emerald-700">Thanh toán</div>
            </div>
          ) : record.hasBedWarning && record.bedWarningType === "bed-exceeds-discharge" ? (
            <div>
              <span className="inline-block rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-tight bg-amber-500 text-white shadow-2xs">
                VƯỢT GIỜ RA
              </span>
              <div className="mt-0.5 text-[9px] font-semibold text-amber-700">Chỉ cảnh báo</div>
            </div>
          ) : record.hasBedWarning && record.bedWarningType === "minute-duplicate" ? (
            <div>
              <span className="inline-block rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-tight bg-indigo-600 text-white shadow-2xs">
                TRÙNG PHÚT
              </span>
              <div className="mt-0.5 text-[9px] font-semibold text-indigo-700">0đ xuất toán</div>
            </div>
          ) : (
            <span
              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-tight ${
                rowHasWarning ? "" : "bg-slate-100 text-slate-600"
              }`}
              style={
                rowHasWarning
                  ? {
                      backgroundColor: customColor,
                      color: "#ffffff",
                    }
                  : undefined
              }
            >
              {label}
            </span>
          )}
          {onOpenDetail && (
            <button
              type="button"
              onClick={() =>
                onOpenDetail({
                  maLk: record.MA_LK,
                  patient: record.patient,
                  record,
                  warningMessage: record.detail,
                  source: "XML3",
                })
              }
              className="mt-1.5 inline-flex items-center justify-center gap-1 rounded-md border border-slate-300 dark:border-slate-600 bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-200 transition shadow-xs w-full"
              title="Xem thông tin hành chính, mốc thời gian & chi tiết cảnh báo"
            >
              <span>👁️</span> Xem
            </button>
          )}
          {onOpenDirectEdit && (
            <div className="mt-1 flex items-center gap-1 w-full">
              <button
                type="button"
                onClick={() => onOpenDirectEdit({ record, source: "XML3" })}
                className={`flex-1 inline-flex items-center justify-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold transition shadow-xs ${
                  isPlanned
                    ? "border-emerald-600 bg-emerald-100 text-emerald-900 hover:bg-emerald-200"
                    : "border-teal-600 bg-teal-50 text-teal-800 hover:bg-teal-100"
                }`}
                title={
                  isPlanned
                    ? "Dòng này đã có trong kế hoạch sửa (bấm để xem lại hoặc sửa thêm)"
                    : "Mở hộp thoại sửa trực tiếp dòng XML3 này"
                }
              >
                {isPlanned ? (
                  <span className="flex items-center gap-1 text-emerald-800 font-bold">
                    <span className="font-black text-emerald-700">✓</span> Đã sửa
                  </span>
                ) : (
                  <span className="flex items-center gap-1">
                    <span>✏️</span> Sửa
                  </span>
                )}
              </button>
              {isPlanned && onResetCorrection && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (
                      confirm(
                        `Khôi phục dòng XML3 (STT ${record.STT}) của BN ${record.HO_TEN || record.MA_LK} về dữ liệu ban đầu khi chưa sửa?`,
                      )
                    ) {
                      onResetCorrection(
                        record.MA_LK,
                        "XML3",
                        record.STT,
                        record.MA_DICH_VU,
                        record.NGAY_TH_YL,
                      );
                    }
                  }}
                  className="rounded-md border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 px-1.5 py-0.5 text-[10px] font-bold shadow-xs transition cursor-pointer"
                  title="Khôi phục dòng này về dữ liệu XML ban đầu (hủy khỏi kế hoạch sửa)"
                >
                  ↺
                </button>
              )}
            </div>
          )}
        </td>
      )}
      {isVisible("maLk") && (
        <td
          style={colWidth("maLk", 125)}
          className="px-3 py-2.5 font-mono font-bold text-teal-800 break-all"
        >
          <div className="flex items-center gap-1.5">
            {onOpenDossier && record.MA_LK && (
              <button
                type="button"
                onClick={() => onOpenDossier(record.MA_LK)}
                title="Mở hồ sơ & xem XML 15 bảng của bệnh nhân này"
                className="rounded p-0.5 text-slate-400 hover:text-teal-700 hover:bg-teal-50 transition"
              >
                📂
              </button>
            )}
            <span>{record.MA_LK || "(trống)"}</span>
          </div>
        </td>
      )}
      {isVisible("hoTen") && (
        <td style={colWidth("hoTen", 155)} className="px-3 py-2.5">
          <div className="flex items-center justify-between gap-1">
            <span className="font-semibold text-slate-800 break-words leading-tight">
              {record.HO_TEN || "Chưa có họ tên"}
            </span>
            {!isVisible("status") && onOpenDetail && (
              <button
                type="button"
                onClick={() =>
                  onOpenDetail({
                    maLk: record.MA_LK,
                    patient: record.patient,
                    record,
                    warningMessage: record.detail,
                    source: "XML3",
                  })
                }
                className="inline-flex items-center gap-0.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-200 shadow-xs"
                title="Xem chi tiết bệnh nhân"
              >
                👁️ Xem
              </button>
            )}
          </div>
        </td>
      )}
      {isVisible("maBn") && (
        <td style={colWidth("maBn", 110)} className="px-3 py-2.5 font-mono font-bold break-all">
          {record.MA_BN || "(chưa nối)"}
        </td>
      )}
      {isVisible("duration") && (
        <td
          style={colWidth("duration", 75)}
          className="px-3 py-2.5 text-right font-black text-slate-800"
        >
          {isPlanned && newDuration !== null ? (
            <div className="flex flex-col items-end">
              <span className="line-through text-slate-400 text-[10px] font-normal">
                {record.durationMinutes !== null ? `${record.durationMinutes}p` : "—"}
              </span>
              <span className="font-bold text-emerald-800 bg-emerald-100/90 px-1 py-0.5 rounded text-xs">
                {newDuration} ph ✓
              </span>
            </div>
          ) : record.durationMinutes === null ? (
            "—"
          ) : (
            record.durationMinutes.toLocaleString("vi-VN")
          )}
        </td>
      )}
      {isVisible("overLimit") && (
        <td
          style={colWidth("overLimit", 90)}
          className="px-3 py-2.5 text-right font-bold text-rose-700"
        >
          {isPlanned && newDuration !== null
            ? (() => {
                const maxM = record.serviceRule?.maxMinutes ?? DURATION_LIMIT_MINUTES;
                if (newDuration > 0 && newDuration <= maxM) {
                  return (
                    <span className="inline-flex items-center gap-0.5 font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded text-[10px]">
                      <span>✓</span> Đạt chuẩn
                    </span>
                  );
                }
                const diff = newDuration - maxM;
                return (
                  <span className="text-rose-600 font-bold text-[11px]">
                    +{diff > 0 ? diff : 0} ph
                  </span>
                );
              })()
            : record.durationMinutes !== null &&
                isDurationCheckApplicableGroup(record.MA_NHOM, groupCodes) &&
                record.durationMinutes > (record.serviceRule?.maxMinutes ?? DURATION_LIMIT_MINUTES)
              ? `+${(record.durationMinutes - (record.serviceRule?.maxMinutes ?? DURATION_LIMIT_MINUTES)).toLocaleString("vi-VN")} ph`
              : "—"}
        </td>
      )}
      {isVisible("detail") && (
        <td style={colWidth("detail", 230)} className="px-3 py-2.5 text-slate-600">
          <div className="text-xs leading-relaxed break-words">
            {(() => {
              const parts = (record.detail || "").split(" · ").filter(Boolean);
              if (parts.length <= 1) return record.detail;

              const priorityParts: string[] = [];
              const overlapParts: string[] = [];
              const otherParts: string[] = [];
              for (const p of parts) {
                if (
                  p.includes("Vượt") ||
                  p.includes("vượt") ||
                  p.includes("Thiếu") ||
                  p.includes("thiếu") ||
                  p.includes("Thời lượng 0") ||
                  p.includes("Thời gian âm") ||
                  p.includes("nhỏ hơn") ||
                  p.includes("thời gian tối thiểu") ||
                  p.includes("không hợp lệ")
                ) {
                  priorityParts.push(p);
                } else if (
                  p.includes("Trùng khoảng thời gian thực hiện") ||
                  p.includes("trùng khoảng thời gian")
                ) {
                  overlapParts.push(p);
                } else {
                  otherParts.push(p);
                }
              }

              if (priorityParts.length === 0 && overlapParts.length === 0) return record.detail;

              return (
                <div className="space-y-1">
                  {priorityParts.map((msg, idx) => (
                    <div
                      key={`prio-${idx}`}
                      className="font-bold text-rose-700 bg-rose-50/90 px-1.5 py-0.5 rounded border border-rose-200/80 leading-snug"
                    >
                      {msg}
                    </div>
                  ))}
                  {overlapParts.map((msg, idx) => (
                    <div
                      key={`ov-${idx}`}
                      className="font-semibold text-amber-800 bg-amber-50/90 px-1.5 py-0.5 rounded border border-amber-200/80 leading-snug"
                    >
                      {msg}
                    </div>
                  ))}
                  {otherParts.map((msg, idx) => (
                    <div key={`other-${idx}`} className="text-slate-600 text-[11px] leading-snug">
                      {msg}
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
          {record.MA_DICH_VU && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              <button
                type="button"
                className="rounded border border-rose-200 bg-white px-1.5 py-0.5 text-[9px] font-bold text-rose-700 hover:bg-rose-50"
                onClick={() => onAddServiceRule(record, null)}
                title="Loại trừ dịch vụ này khỏi cảnh báo thời lượng"
              >
                Loại trừ
              </button>
              <button
                type="button"
                className="rounded border border-teal-200 bg-white px-1.5 py-0.5 text-[9px] font-bold text-teal-700 hover:bg-teal-50"
                onClick={() => {
                  const maxVal = window.prompt(
                    `Ngưỡng thời gian TỐI ĐA cho [${record.MA_DICH_VU}] (phút):`,
                    String(record.serviceRule?.maxMinutes ?? DURATION_LIMIT_MINUTES),
                  );
                  if (maxVal === null) return;
                  const maxMinutes = Number(maxVal);

                  const minVal = window.prompt(
                    `Thời gian TỐI THIỂU cho [${record.MA_DICH_VU}] (phút, mặc định > 0):`,
                    String(record.serviceRule?.minMinutes ?? 1),
                  );
                  if (minVal === null) return;
                  const minMinutes = Number(minVal);

                  if (
                    Number.isFinite(maxMinutes) &&
                    maxMinutes >= 0 &&
                    Number.isFinite(minMinutes) &&
                    minMinutes >= 0
                  ) {
                    onAddServiceRule(record, maxMinutes, minMinutes);
                  }
                }}
                title="Đặt ngưỡng số phút tối thiểu và tối đa riêng"
              >
                Đặt ngưỡng
              </button>
              {onOpenDirectEdit && (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    className={`rounded border px-1.5 py-0.5 text-[9px] font-bold transition ${
                      isPlanned
                        ? "border-emerald-400 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                        : "border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100"
                    }`}
                    onClick={() => onOpenDirectEdit({ record, source: "XML3" })}
                    title="Sửa trực tiếp các trường NGAY_KQ, NGAY_TH_YL, MA_MAY..."
                  >
                    {isPlanned ? (
                      <span className="flex items-center gap-1 text-emerald-700 font-bold">
                        <span className="font-black">✓</span> Đã sửa
                      </span>
                    ) : (
                      <span className="flex items-center gap-1">
                        <span>✏️</span> Sửa dòng
                      </span>
                    )}
                  </button>
                  {isPlanned && onResetCorrection && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (
                          confirm(
                            `Khôi phục dòng XML3 (STT ${record.STT}) của BN ${record.HO_TEN || record.MA_LK} về dữ liệu ban đầu khi chưa sửa?`,
                          )
                        ) {
                          onResetCorrection(
                            record.MA_LK,
                            "XML3",
                            record.STT,
                            record.MA_DICH_VU,
                            record.NGAY_TH_YL,
                          );
                        }
                      }}
                      className="rounded border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 px-1 py-0.5 text-[9px] font-bold shadow-xs transition cursor-pointer"
                      title="Khôi phục dòng này về dữ liệu XML ban đầu (hủy khỏi kế hoạch sửa)"
                    >
                      ↺
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </td>
      )}
      {isVisible("service") && (
        <td style={colWidth("service", 380)} className="px-3 py-2.5">
          <div className="font-semibold text-slate-900 leading-snug break-words">
            {record.TEN_DICH_VU || record.TEN_VAT_TU || "(chưa có tên)"}
          </div>
          <div className="mt-1 font-mono text-[10px] text-slate-500">
            DV: <span className="text-teal-700 font-bold">{record.MA_DICH_VU || "—"}</span>
            {record.MA_VAT_TU && ` · VT: ${record.MA_VAT_TU}`}
          </div>
          {record.hasIcd9Warning && record.suggestedIcd9 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50/90 p-1.5">
              <span className="text-[10px] font-bold text-emerald-950 flex items-center gap-1">
                <span>🩺 Gợi ý ICD-9:</span>
                <span className="rounded bg-emerald-700 px-1.5 py-0.2 font-mono font-black text-white text-[10px]">
                  {record.suggestedIcd9}
                </span>
              </span>
              {onSaveCorrectionItems && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const dossier = analysis?.dossiers?.find((d) => d.maLk === record.MA_LK);
                    const ngayVao = dossier?.patient?.NGAY_VAO || record.NGAY_YL || "";
                    const ngayRa = dossier?.patient?.NGAY_RA || record.NGAY_KQ || "";
                    const tuNgay = toHisDateString(ngayVao) || toHisDateString(record.NGAY_YL);
                    const denNgay = toHisDateString(ngayRa) || toHisDateString(record.NGAY_KQ);
                    onSaveCorrectionItems(
                      [
                        {
                          id: `plan_xml3_icd9_${record.MA_LK}_${record.STT}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                          maLk: record.MA_LK,
                          maBa: record.MA_BN || dossier?.patient?.MA_BN || "",
                          hoTen: record.HO_TEN || dossier?.patient?.HO_TEN || "",
                          ngayVao,
                          ngayRa,
                          tuNgay,
                          denNgay,
                          tab: "XML3",
                          stt: record.STT,
                          maDichVu: record.MA_DICH_VU,
                          tenDichVu: record.TEN_DICH_VU || record.TEN_VAT_TU,
                          ngayThYl: record.NGAY_TH_YL,
                          ngayYl: record.NGAY_YL,
                          field: "MA_PTTT_QT",
                          oldValue: record.MA_PTTT_QT || "",
                          newValue: record.suggestedIcd9!,
                          lyDo:
                            record.icd9WarningMessage ||
                            "Gán mã PTTT QT (ICD-9-CM Volume 3) theo Quyết định 1184/QĐ-BYT",
                          createdAt: new Date().toISOString(),
                        },
                      ],
                      `✓ Đã gán mã ICD-9-CM [${record.suggestedIcd9}] cho DV [${record.MA_DICH_VU}]!`,
                    );
                  }}
                  className="rounded bg-emerald-700 hover:bg-emerald-800 text-white px-2 py-0.5 text-[10px] font-bold shadow-xs transition cursor-pointer"
                  title="Gán mã ICD-9-CM này vào Kế hoạch sửa"
                >
                  <span>⚡</span> Gán {record.suggestedIcd9}
                </button>
              )}
            </div>
          )}
        </td>
      )}
      {isVisible("group") && (
        <td style={colWidth("group", 75)} className="px-3 py-2.5 font-mono text-center font-bold">
          {record.MA_NHOM || "—"}
        </td>
      )}
      {isVisible("ttThau") && (
        <td style={colWidth("ttThau", 100)} className="px-3 py-2.5 font-mono text-xs">
          {record.TT_THAU ? (
            <span className="text-slate-800 break-all">{record.TT_THAU}</span>
          ) : (
            <span className="text-rose-600 font-semibold italic">(trống)</span>
          )}
        </td>
      )}
      {isVisible("maMay") && (
        <td style={colWidth("maMay", 140)} className="px-3 py-2.5 font-mono text-xs">
          {record.MA_MAY ? (
            <span
              className={
                record.hasMaMayWarning
                  ? "text-rose-600 font-bold bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 break-all"
                  : "text-slate-800 break-all"
              }
            >
              {record.MA_MAY}
            </span>
          ) : record.hasMaMayWarning ? (
            <span className="text-rose-600 font-semibold italic bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
              (trống)
            </span>
          ) : (
            <span className="text-slate-400">—</span>
          )}
        </td>
      )}
      {isVisible("khoa") && (
        <td style={colWidth("khoa", 75)} className="px-3 py-2.5 font-mono text-slate-700">
          {record.MA_KHOA || "—"}
        </td>
      )}
      {isVisible("maGiuong") && (
        <td
          style={colWidth("maGiuong", 95)}
          className="px-3 py-2.5 font-mono text-center font-bold text-slate-800"
        >
          {record.MA_GIUONG ? (
            <span
              className={
                record.hasBedWarning
                  ? "text-purple-900 font-black bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200"
                  : ""
              }
            >
              {record.MA_GIUONG}
            </span>
          ) : record.MA_NHOM === "14" || record.MA_NHOM === "15" ? (
            <span className="text-rose-600 font-semibold italic bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
              (thiếu)
            </span>
          ) : (
            "—"
          )}
        </td>
      )}
      {isVisible("maGiuongTrung") && (
        <td style={colWidth("maGiuongTrung", 190)} className="px-3 py-2.5 text-xs">
          {record.MA_GIUONG_TRUNG ? (
            <div className="font-mono text-[11px] leading-tight">
              <span
                className={`font-bold px-1.5 py-0.5 rounded border inline-block break-words ${
                  record.bedAuditAction === "rejected"
                    ? "text-rose-900 bg-rose-50 border-rose-300"
                    : record.isRetainedBed
                      ? "text-emerald-900 bg-emerald-50 border-emerald-300"
                      : record.bedWarningType === "bed-exceeds-discharge"
                        ? "text-amber-900 bg-amber-50 border-amber-300"
                        : "text-purple-900 bg-purple-50 border-purple-200"
                }`}
                title={record.detail}
              >
                🛏️ {record.MA_GIUONG_TRUNG}
              </span>
            </div>
          ) : (
            <span className="text-slate-400">—</span>
          )}
        </td>
      )}
      {isVisible("ngayYl") && (
        <td
          style={colWidth("ngayYl", 130)}
          className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px]"
        >
          {formatXmlDateTime(record.NGAY_YL) || record.NGAY_YL || "—"}
        </td>
      )}
      {isVisible("ngayThYl") && (
        <td
          style={colWidth("ngayThYl", 130)}
          className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px]"
        >
          {plannedTh ? (
            <div className="flex flex-col">
              <span className="line-through text-slate-400 text-[10px]">
                {formatXmlDateTime(record.NGAY_TH_YL) || record.NGAY_TH_YL || "—"}
              </span>
              <span className="font-bold text-emerald-700 text-[11px]">
                ✓ {formatXmlDateTime(plannedTh.newValue) || plannedTh.newValue}
              </span>
            </div>
          ) : (
            formatXmlDateTime(record.NGAY_TH_YL) || record.NGAY_TH_YL || "—"
          )}
        </td>
      )}
      {isVisible("ngayKq") && (
        <td
          style={colWidth("ngayKq", 130)}
          className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px]"
        >
          {plannedKq ? (
            <div className="flex flex-col">
              <span className="line-through text-slate-400 text-[10px]">
                {formatXmlDateTime(record.NGAY_KQ) || record.NGAY_KQ || "—"}
              </span>
              <span className="font-bold text-emerald-700 text-[11px]">
                ✓ {formatXmlDateTime(plannedKq.newValue) || plannedKq.newValue}
              </span>
            </div>
          ) : (
            formatXmlDateTime(record.NGAY_KQ) || record.NGAY_KQ || "—"
          )}
        </td>
      )}
      {isVisible("fileName") && (
        <td style={colWidth("fileName", 120)} className="px-3 py-2.5">
          <div className="truncate font-mono text-[10px] text-slate-500" title={record.fileName}>
            {record.fileName}
          </div>
        </td>
      )}
      {isVisible("stt") && (
        <td
          style={colWidth("stt", 60)}
          className="px-3 py-2.5 font-mono text-slate-500 text-center"
        >
          {record.STT || "—"}
        </td>
      )}
    </tr>
  );
}

// ---------------------------------------------------------------------------
// VALIDATION TABLE (XML1, XML2, XML4)
// ---------------------------------------------------------------------------
function extractSuggestedDoiTuongKcb(warning: ValidationWarning): {
  code: string;
  reason: string;
} | null {
  if (
    warning.MA_DICH_VU !== "MA_DOITUONG_KCB" &&
    !warning.message.includes("MA_DOITUONG_KCB") &&
    !warning.message.includes("mã đối tượng") &&
    !warning.message.includes("đối tượng KCB")
  ) {
    return null;
  }
  // 1. Ưu tiên cao nhất: Lấy từ suggestedCode nếu warning đã được gán sẵn khi phân tích
  if (warning.suggestedCode) {
    return {
      code: warning.suggestedCode,
      reason:
        warning.suggestedReason ||
        `Điều chỉnh sang mã ${warning.suggestedCode} theo Quyết định 3276/QĐ-BYT`,
    };
  }

  // 2. Trích xuất chính xác mã đích từ cụm "Gợi ý: ... mã X.X"
  const match =
    warning.message.match(/Gợi ý:.*?mã\s+([0-9.]+)/i) ||
    warning.message.match(/gợi ý.*?sang mã\s+([0-9.]+)/i) ||
    warning.message.match(/gợi ý.*?về mã\s+([0-9.]+)/i);
  if (match) {
    const suggestedCode = match[1].trim();
    let reason = `Điều chỉnh sang mã ${suggestedCode} theo Quyết định 3276/QĐ-BYT`;
    if (suggestedCode === "1.16") {
      reason =
        "Điều chỉnh sang mã 1.16 theo QĐ 3276/QĐ-BYT (bệnh thuộc Phụ lục II TT 01/2025/TT-BYT tại CSKCB cấp cơ bản)";
    } else if (suggestedCode === "1.15") {
      reason =
        "Điều chỉnh về mã 1.15 theo QĐ 3276/QĐ-BYT (mã bệnh chính không thuộc Phụ lục II TT 01/2025/TT-BYT)";
    } else if (suggestedCode === "1.7") {
      reason =
        "Điều chỉnh sang mã 1.7 theo QĐ 3276/QĐ-BYT (Trẻ sơ sinh điều trị ngay sau khi sinh ra)";
    }
    return { code: suggestedCode, reason };
  }

  // 3. Fallback theo ngữ cảnh cụ thể nếu không có cụm "Gợi ý":
  // Nếu khai 1.16 mà bệnh chính không thuộc Phụ lục 2 -> gợi ý về 1.15
  if (
    warning.message.includes("PHẢI THUỘC Phụ lục 2") ||
    warning.message.includes("Mã đối tượng 1.16: Mã bệnh chính")
  ) {
    return {
      code: "1.15",
      reason:
        "Điều chỉnh về mã 1.15 theo QĐ 3276/QĐ-BYT (mã bệnh chính không thuộc Phụ lục II TT 01/2025/TT-BYT)",
    };
  }

  // Nếu có bệnh thuộc Phụ lục 2 nhưng đang khai 1.15/1.13/1.14 -> gợi ý sang 1.16
  if (
    warning.message.includes("thuộc Phụ lục II") ||
    warning.message.includes("Phụ lục II Thông tư 01/2025")
  ) {
    return {
      code: "1.16",
      reason:
        "Điều chỉnh sang mã 1.16 theo QĐ 3276/QĐ-BYT (bệnh thuộc Phụ lục II TT 01/2025/TT-BYT tại CSKCB cấp cơ bản)",
    };
  }

  // Nếu khai 1.7 nhưng không hợp lệ (ngày sinh không trùng ngày vào viện) -> gợi ý về 1.15
  if (
    warning.message.includes("1.7") &&
    (warning.message.includes("không hợp lệ") ||
      warning.message.includes("KHÔNG TRÙNG") ||
      warning.message.includes("không trùng"))
  ) {
    return {
      code: "1.15",
      reason: "Điều chỉnh về mã 1.15 theo QĐ 3276/QĐ-BYT (ngày sinh không trùng ngày vào viện)",
    };
  }

  // Nếu là trẻ sơ sinh trùng ngày vào viện -> gợi ý 1.7
  if (
    warning.message.includes("TRÙNG với ngày vào viện") ||
    warning.message.includes("trùng với ngày vào viện") ||
    ((warning.message.includes("Trẻ sơ sinh") || warning.message.includes("trẻ sơ sinh")) &&
      !warning.message.includes("KHÔNG TRÙNG"))
  ) {
    return {
      code: "1.7",
      reason:
        "Điều chỉnh sang mã 1.7 theo QĐ 3276/QĐ-BYT (Trẻ sơ sinh điều trị ngay sau khi sinh ra - có ngày sinh trùng ngày vào viện)",
    };
  }
  return null;
}

function ValidationTable({
  source,
  warnings,
  tabCols,
  patientQuery = "",
  onUpdateColumnWidth,
  onExport,
  onAddExcludedDrug,
  onOpenDetail,
  onOpenDossier,
  warningColors,
  onOpenDirectEdit,
  plannedSet,
  onSaveCorrectionItems,
  analysis,
  onOpenCorrectionPlanModal,
  correctionPlanCount = 0,
  onResetCorrection,
}: {
  source: AlertTab;
  warnings: ValidationWarning[];
  tabCols: TabColumnState;
  patientQuery?: string;
  onUpdateColumnWidth: (key: string, width: number) => void;
  onExport: () => void;
  onAddExcludedDrug: (code: string, name: string) => void;
  onOpenDetail?: (data: HoverCardData) => void;
  onOpenDossier?: (maLk: string) => void;
  warningColors?: Record<WarningCategory, string>;
  onOpenDirectEdit?: (target: {
    record?: Xml3Record;
    warning?: ValidationWarning;
    source: string;
  }) => void;
  plannedSet?: Set<string>;
  onSaveCorrectionItems?: (items: CorrectionItem[], msg?: string) => void;
  analysis?: BatchAnalysis;
  onOpenCorrectionPlanModal?: () => void;
  correctionPlanCount?: number;
  onResetCorrection?: (maLk: string, tab: string, stt: string, maDichVu?: string) => void;
}) {
  const isVisible = (key: string) => tabCols.visible[key] !== false;
  const colWidth = (key: string, def: number) => ({
    width: `${tabCols.widths[key] || def}px`,
    minWidth: `${tabCols.widths[key] || def}px`,
    maxWidth: `${tabCols.widths[key] || def}px`,
  });

  const columns = getTabColumns(source);

  const [showColumnFilter, setShowColumnFilter] = useState(false);
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [sortConfig, setSortConfig] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);
  const [selectedWarningIds, setSelectedWarningIds] = useState<Set<string>>(new Set());
  const [lastSelectedWarningIndex, setLastSelectedWarningIndex] = useState<number | null>(null);

  const activeFilterCount = useMemo(() => {
    return Object.values(columnFilters).filter((v) => v && v.trim() !== "").length;
  }, [columnFilters]);

  const handleSort = (key: string) => {
    if (key === "action") return;
    setSortConfig((prev) => {
      if (!prev || prev.key !== key) return { key, dir: "asc" };
      if (prev.dir === "asc") return { key, dir: "desc" };
      return null;
    });
  };

  const handleFilterChange = (key: string, val: string) => {
    setColumnFilters((prev) => ({
      ...prev,
      [key]: val,
    }));
  };

  const handleClearColumnFilters = () => {
    setColumnFilters({});
  };

  const handleToggleSelectAll = () => {
    if (selectedWarningIds.size >= displayWarnings.length && displayWarnings.length > 0) {
      setSelectedWarningIds(new Set());
      setLastSelectedWarningIndex(null);
    } else {
      const next = new Set<string>();
      displayWarnings.forEach((w, idx) => {
        next.add(`${w.MA_LK}_${w.detailIndex || idx + 1}`);
      });
      setSelectedWarningIds(next);
      setLastSelectedWarningIndex(null);
    }
  };

  const handleToggleSelectWarning = (
    key: string,
    index: number,
    event?: React.MouseEvent<HTMLElement> | React.ChangeEvent<HTMLInputElement>,
  ) => {
    const isShift = event && "shiftKey" in event && Boolean((event as React.MouseEvent).shiftKey);

    if (isShift && lastSelectedWarningIndex !== null && lastSelectedWarningIndex !== index) {
      const start = Math.min(lastSelectedWarningIndex, index);
      const end = Math.max(lastSelectedWarningIndex, index);
      setSelectedWarningIds((prev) => {
        const next = new Set(prev);
        for (let i = start; i <= end; i++) {
          const w = displayWarnings[i];
          if (w) {
            next.add(`${w.MA_LK}_${w.detailIndex || i + 1}`);
          }
        }
        return next;
      });
    } else {
      setSelectedWarningIds((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
      setLastSelectedWarningIndex(index);
    }
  };

  const handleBatchXml4CopyGiaTri = () => {
    if (selectedWarningIds.size === 0 || !onSaveCorrectionItems) return;
    const targetWarnings = displayWarnings.filter((w, idx) =>
      selectedWarningIds.has(`${w.MA_LK}_${w.detailIndex || idx + 1}`),
    );
    const newItems: CorrectionItem[] = [];

    for (const w of targetWarnings) {
      const dossier = analysis?.dossiers?.find((d) => d.maLk === w.MA_LK);
      const ngayVao = dossier?.patient?.NGAY_VAO || "";
      const ngayRa = dossier?.patient?.NGAY_RA || "";
      const tuNgay = toHisDateString(ngayVao);
      const denNgay = toHisDateString(ngayRa);
      const valStr = (w.giaTri || "").trim();
      const conclusion = valStr || "Trong giới hạn bình thường";

      newItems.push({
        id: `plan_xml4_${w.MA_LK}_${w.detailIndex || "1"}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        maLk: w.MA_LK,
        maBa: w.MA_BN || dossier?.patient?.MA_BN || "",
        hoTen: w.HO_TEN || dossier?.patient?.HO_TEN || "",
        ngayVao,
        ngayRa,
        tuNgay,
        denNgay,
        tab: "XML4",
        stt: String(w.detailIndex || "1"),
        maDichVu: w.MA_DICH_VU || "",
        tenDichVu: w.TEN_DICH_VU || "",
        field: "KET_LUAN",
        oldValue: "",
        newValue: conclusion,
        lyDo: valStr
          ? "Sao chép giá trị xét nghiệm GIA_TRI sang KET_LUAN"
          : "Bổ sung kết luận chẩn đoán CLS",
        createdAt: new Date().toISOString(),
      });
    }

    if (newItems.length > 0) {
      onSaveCorrectionItems(
        newItems,
        `✓ Đã sao chép và thêm ${newItems.length} kết luận XML4 vào Kế hoạch sửa!`,
      );
      setSelectedWarningIds(new Set());
    }
  };

  const handleQuickFixDoiTuongKcb = (w: ValidationWarning, targetCode: string, reason: string) => {
    if (!onSaveCorrectionItems) return;
    const dossier = analysis?.dossiers?.find((d) => d.maLk === w.MA_LK);
    const ngayVao = dossier?.patient?.NGAY_VAO || "";
    const ngayRa = dossier?.patient?.NGAY_RA || "";
    const tuNgay = toHisDateString(ngayVao);
    const denNgay = toHisDateString(ngayRa);
    const extractedCurrent =
      w.message.match(/đang khai MA_DOITUONG_KCB là '([^']+)'/i)?.[1] ||
      (w.message.includes("Mã đối tượng 1.16") ? "1.16" : undefined);
    const currentCode =
      dossier?.patient?.MA_DOITUONG_KCB ||
      extractedCurrent ||
      (targetCode === "1.15" ? "1.16" : "1.15");

    const items: CorrectionItem[] = [];

    // Luôn tạo item cho XML1
    items.push({
      id: `plan_xml1_doituong_${w.MA_LK}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      maLk: w.MA_LK,
      maBa: w.MA_BN || dossier?.patient?.MA_BN || "",
      hoTen: w.HO_TEN || dossier?.patient?.HO_TEN || "",
      ngayVao,
      ngayRa,
      tuNgay,
      denNgay,
      tab: "XML1",
      stt: "1",
      maDichVu: "MA_DOITUONG_KCB",
      tenDichVu: "Mã đối tượng KCB",
      field: "MA_DOITUONG_KCB",
      oldValue: currentCode,
      newValue: targetCode,
      lyDo: reason,
      createdAt: new Date().toISOString(),
    });

    // Nếu hồ sơ có bảng XML14 (Giấy hẹn khám lại), tự động tạo thêm mục sửa cho XML14
    const xml14Table = dossier?.tables?.XML14 || dossier?.tables?.["XML14"];
    if (xml14Table && xml14Table.rows && xml14Table.rows.length > 0) {
      xml14Table.rows.forEach((row14, idx) => {
        const rowStt = String(row14.STT || idx + 1);
        const oldVal14 = (row14.MA_DOITUONG_KCB || currentCode || "").trim();
        items.push({
          id: `plan_xml14_doituong_${w.MA_LK}_${rowStt}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          maLk: w.MA_LK,
          maBa: w.MA_BN || dossier?.patient?.MA_BN || "",
          hoTen: w.HO_TEN || dossier?.patient?.HO_TEN || "",
          ngayVao,
          ngayRa,
          tuNgay,
          denNgay,
          tab: "XML14",
          stt: rowStt,
          maDichVu: "MA_DOITUONG_KCB",
          tenDichVu: "Mã đối tượng KCB (Giấy hẹn khám XML14)",
          field: "MA_DOITUONG_KCB",
          oldValue: oldVal14,
          newValue: targetCode,
          lyDo: `${reason} (Đồng bộ XML14 theo XML1)`,
          createdAt: new Date().toISOString(),
        });
      });
    }

    const hasXml14 = items.some((it) => it.tab === "XML14");
    onSaveCorrectionItems(
      items,
      hasXml14
        ? `✓ Đã chuyển MA_DOITUONG_KCB của BN ${items[0].hoTen || w.MA_LK} sang mã ${targetCode} (Đồng bộ cả XML1 & XML14)!`
        : `✓ Đã chuyển MA_DOITUONG_KCB của BN ${items[0].hoTen || w.MA_LK} sang mã ${targetCode}!`,
    );
  };

  const handleBatchFixAllDoiTuongKcb = () => {
    if (!onSaveCorrectionItems) return;
    const targets = (
      selectedWarningIds.size > 0
        ? displayWarnings.filter((w, idx) =>
            selectedWarningIds.has(`${w.MA_LK}_${w.detailIndex || idx + 1}`),
          )
        : displayWarnings
    )
      .map((w) => {
        const suggestion = extractSuggestedDoiTuongKcb(w);
        return suggestion ? { warning: w, suggestion } : null;
      })
      .filter(Boolean) as {
      warning: ValidationWarning;
      suggestion: { code: string; reason: string };
    }[];

    if (targets.length === 0) return;

    const newItems: CorrectionItem[] = [];
    const processedKeys = new Set<string>();

    for (const { warning: w, suggestion } of targets) {
      if (processedKeys.has(w.MA_LK)) continue;
      processedKeys.add(w.MA_LK);

      const dossier = analysis?.dossiers?.find((d) => d.maLk === w.MA_LK);
      const ngayVao = dossier?.patient?.NGAY_VAO || "";
      const ngayRa = dossier?.patient?.NGAY_RA || "";
      const tuNgay = toHisDateString(ngayVao);
      const denNgay = toHisDateString(ngayRa);
      const extractedCurrent =
        w.message.match(/đang khai MA_DOITUONG_KCB là '([^']+)'/i)?.[1] ||
        (w.message.includes("Mã đối tượng 1.16") ? "1.16" : undefined);
      const currentCode =
        dossier?.patient?.MA_DOITUONG_KCB ||
        extractedCurrent ||
        (suggestion.code === "1.15" ? "1.16" : "1.15");

      // Item XML1
      newItems.push({
        id: `plan_xml1_doituong_${w.MA_LK}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        maLk: w.MA_LK,
        maBa: w.MA_BN || dossier?.patient?.MA_BN || "",
        hoTen: w.HO_TEN || dossier?.patient?.HO_TEN || "",
        ngayVao,
        ngayRa,
        tuNgay,
        denNgay,
        tab: "XML1",
        stt: "1",
        maDichVu: "MA_DOITUONG_KCB",
        tenDichVu: "Mã đối tượng KCB",
        field: "MA_DOITUONG_KCB",
        oldValue: currentCode,
        newValue: suggestion.code,
        lyDo: suggestion.reason,
        createdAt: new Date().toISOString(),
      });

      // Item XML14 nếu có
      const xml14Table = dossier?.tables?.XML14 || dossier?.tables?.["XML14"];
      if (xml14Table && xml14Table.rows && xml14Table.rows.length > 0) {
        xml14Table.rows.forEach((row14, idx) => {
          const rowStt = String(row14.STT || idx + 1);
          const oldVal14 = (row14.MA_DOITUONG_KCB || currentCode || "").trim();
          newItems.push({
            id: `plan_xml14_doituong_${w.MA_LK}_${rowStt}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            maLk: w.MA_LK,
            maBa: w.MA_BN || dossier?.patient?.MA_BN || "",
            hoTen: w.HO_TEN || dossier?.patient?.HO_TEN || "",
            ngayVao,
            ngayRa,
            tuNgay,
            denNgay,
            tab: "XML14",
            stt: rowStt,
            maDichVu: "MA_DOITUONG_KCB",
            tenDichVu: "Mã đối tượng KCB (Giấy hẹn khám XML14)",
            field: "MA_DOITUONG_KCB",
            oldValue: oldVal14,
            newValue: suggestion.code,
            lyDo: `${suggestion.reason} (Đồng bộ XML14 theo XML1)`,
            createdAt: new Date().toISOString(),
          });
        });
      }
    }

    if (newItems.length > 0) {
      onSaveCorrectionItems(
        newItems,
        `✓ Đã tự động điều chỉnh MA_DOITUONG_KCB cho ${processedKeys.size} hồ sơ theo gợi ý chuẩn (Đã đồng bộ XML1 & XML14 nếu có)!`,
      );
      setSelectedWarningIds(new Set());
    }
  };

  const handleQuickFixIcd9Xml1 = (w: ValidationWarning, targetCode: string, reason: string) => {
    if (!onSaveCorrectionItems) return;
    const dossier = analysis?.dossiers?.find((d) => d.maLk === w.MA_LK);
    const ngayVao = dossier?.patient?.NGAY_VAO || "";
    const ngayRa = dossier?.patient?.NGAY_RA || "";
    const tuNgay = toHisDateString(ngayVao);
    const denNgay = toHisDateString(ngayRa);
    const currentCode = dossier?.patient?.MA_PTTT_QT || "";

    const item: CorrectionItem = {
      id: `plan_xml1_icd9_${w.MA_LK}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      maLk: w.MA_LK,
      maBa: w.MA_BN || dossier?.patient?.MA_BN || "",
      hoTen: w.HO_TEN || dossier?.patient?.HO_TEN || "",
      ngayVao,
      ngayRa,
      tuNgay,
      denNgay,
      tab: "XML1",
      stt: String(w.detailIndex || "1"),
      maDichVu: "MA_PTTT_QT",
      tenDichVu: "Mã PTTT Quốc tế (ICD-9-CM)",
      field: "MA_PTTT_QT",
      oldValue: currentCode,
      newValue: targetCode,
      lyDo: reason,
      createdAt: new Date().toISOString(),
    };

    onSaveCorrectionItems(
      [item],
      `✓ Đã cập nhật MA_PTTT_QT của BN ${item.hoTen || w.MA_LK} thành [${targetCode}]!`,
    );
  };

  const handleBatchFixAllIcd9Xml1 = () => {
    if (!onSaveCorrectionItems || icd9SuggestionsList.length === 0) return;
    const targets =
      selectedWarningIds.size > 0
        ? icd9SuggestionsList.filter((x, idx) =>
            selectedWarningIds.has(`${x.warning.MA_LK}_${x.warning.detailIndex || idx + 1}`),
          )
        : icd9SuggestionsList;

    if (targets.length === 0) return;

    const newItems: CorrectionItem[] = [];
    for (const { warning: w, suggestedCode, suggestedReason } of targets) {
      const dossier = analysis?.dossiers?.find((d) => d.maLk === w.MA_LK);
      const ngayVao = dossier?.patient?.NGAY_VAO || "";
      const ngayRa = dossier?.patient?.NGAY_RA || "";
      const tuNgay = toHisDateString(ngayVao);
      const denNgay = toHisDateString(ngayRa);
      const currentCode = dossier?.patient?.MA_PTTT_QT || "";

      newItems.push({
        id: `plan_xml1_icd9_${w.MA_LK}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        maLk: w.MA_LK,
        maBa: w.MA_BN || dossier?.patient?.MA_BN || "",
        hoTen: w.HO_TEN || dossier?.patient?.HO_TEN || "",
        ngayVao,
        ngayRa,
        tuNgay,
        denNgay,
        tab: "XML1",
        stt: String(w.detailIndex || "1"),
        maDichVu: "MA_PTTT_QT",
        tenDichVu: "Mã PTTT Quốc tế (ICD-9-CM)",
        field: "MA_PTTT_QT",
        oldValue: currentCode,
        newValue: suggestedCode,
        lyDo: suggestedReason,
        createdAt: new Date().toISOString(),
      });
    }

    if (newItems.length > 0) {
      onSaveCorrectionItems(
        newItems,
        `✓ Đã tự động cập nhật MA_PTTT_QT cho ${newItems.length} hồ sơ XML1 vào Kế hoạch sửa!`,
      );
      setSelectedWarningIds(new Set());
    }
  };

  const displayWarnings = useMemo(() => {
    let list = warnings;

    if (patientQuery && patientQuery.trim()) {
      list = list.filter((w) =>
        [w.HO_TEN, w.MA_BN, w.MA_LK, w.MA_DICH_VU, w.TEN_DICH_VU, w.message].some((val) =>
          matchesTextFilter(val, patientQuery),
        ),
      );
    }

    const hasFilter = Object.keys(columnFilters).some(
      (k) => (columnFilters[k] || "").trim() !== "",
    );
    if (hasFilter) {
      list = list.filter((w) => {
        for (const [key, val] of Object.entries(columnFilters)) {
          const query = (val || "").trim();
          if (!query) continue;

          switch (key) {
            case "detailIndex":
              if (
                !matchesNumberFilter(w.detailIndex, query) &&
                !matchesTextFilter(String(w.detailIndex), query)
              )
                return false;
              break;
            case "maLk":
              if (!matchesTextFilter(w.MA_LK, query)) return false;
              break;
            case "hoTen":
              if (!matchesTextFilter(w.HO_TEN, query)) return false;
              break;
            case "maBn":
              if (!matchesTextFilter(w.MA_BN, query)) return false;
              break;
            case "maDichVu":
            case "maThuoc":
              if (!matchesTextFilter(w.MA_DICH_VU, query)) return false;
              break;
            case "tenDichVu":
            case "tenThuoc":
              if (!matchesTextFilter(w.TEN_DICH_VU, query)) return false;
              break;
            case "message":
              if (!matchesTextFilter(w.message, query)) return false;
              break;
            default:
              break;
          }
        }
        return true;
      });
    }

    if (sortConfig) {
      const { key, dir } = sortConfig;
      const factor = dir === "asc" ? 1 : -1;
      list = [...list].sort((a, b) => {
        switch (key) {
          case "detailIndex":
            return factor * ((a.detailIndex || 0) - (b.detailIndex || 0));
          case "maLk":
            return factor * (a.MA_LK || "").localeCompare(b.MA_LK || "", "vi");
          case "hoTen":
            return factor * (a.HO_TEN || "").localeCompare(b.HO_TEN || "", "vi");
          case "maBn":
            return factor * (a.MA_BN || "").localeCompare(b.MA_BN || "", "vi");
          case "maDichVu":
          case "maThuoc":
            return factor * (a.MA_DICH_VU || "").localeCompare(b.MA_DICH_VU || "", "vi");
          case "tenDichVu":
          case "tenThuoc":
            return factor * (a.TEN_DICH_VU || "").localeCompare(b.TEN_DICH_VU || "", "vi");
          case "message":
            return factor * (a.message || "").localeCompare(b.message || "", "vi");
          default:
            return 0;
        }
      });
    }

    return list;
  }, [warnings, columnFilters, sortConfig, patientQuery]);

  const doiTuongSuggestionsList = useMemo(() => {
    if (source !== "XML1" && source !== "XML14") return [];
    return displayWarnings
      .map((w) => {
        const s = extractSuggestedDoiTuongKcb(w);
        return s ? { warning: w, suggestion: s } : null;
      })
      .filter(Boolean) as {
      warning: ValidationWarning;
      suggestion: { code: string; reason: string };
    }[];
  }, [source, displayWarnings]);

  const icd9SuggestionsList = useMemo(() => {
    if (source !== "XML1") return [];
    return displayWarnings
      .map((w) => {
        if (
          (w.MA_DICH_VU === "MA_PTTT_QT" ||
            w.message.includes("MA_PTTT_QT") ||
            w.message.includes("ICD-9") ||
            w.message.includes("ICD9")) &&
          w.suggestedCode
        ) {
          return {
            warning: w,
            suggestedCode: w.suggestedCode,
            suggestedReason:
              w.suggestedReason || "Tổng hợp mã PTTT QT (ICD-9-CM) từ XML3 vào XML1 theo quy định",
          };
        }
        return null;
      })
      .filter(Boolean) as {
      warning: ValidationWarning;
      suggestedCode: string;
      suggestedReason: string;
    }[];
  }, [source, displayWarnings]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3 md:px-6 bg-slate-50/50">
        <p className="text-xs text-slate-600">
          <b>{displayWarnings.length.toLocaleString("vi-VN")}</b>
          {displayWarnings.length !== warnings.length && (
            <span className="text-slate-400"> / {warnings.length.toLocaleString("vi-VN")}</span>
          )}{" "}
          cảnh báo {source}; thông tin liên kết theo MA_LK, HO_TEN, MA_BN.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowColumnFilter((prev) => !prev)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold shadow-sm flex items-center gap-1.5 transition ${
              showColumnFilter
                ? "border-teal-600 bg-teal-700 text-white hover:bg-teal-800"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
            title="Bật/tắt thanh tìm kiếm và lọc trực tiếp ngay dưới tiêu đề từng cột"
          >
            <span>🔍 Bộ lọc cột</span>
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-amber-400 px-1.5 py-0.2 text-[10px] font-black text-slate-900">
                {activeFilterCount}
              </span>
            )}
          </button>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={handleClearColumnFilters}
              className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 shadow-sm flex items-center gap-1"
              title="Xóa tất cả bộ lọc ở từng cột"
            >
              <span>✕ Xóa lọc ({activeFilterCount})</span>
            </button>
          )}
          {sortConfig && (
            <button
              type="button"
              onClick={() => setSortConfig(null)}
              className="rounded-lg border border-teal-300 bg-teal-50 px-2 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100 shadow-sm flex items-center gap-1"
              title="Hủy sắp xếp cột"
            >
              <span>
                ↕ Hủy xếp ({sortConfig.key} {sortConfig.dir === "asc" ? "▲" : "▼"})
              </span>
            </button>
          )}
          <button
            disabled={!warnings.length}
            onClick={onExport}
            className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40 shadow-sm"
          >
            Xuất {source} XLSX
          </button>
        </div>
      </div>
      {warnings.length === 0 ? (
        <div className="px-6 py-12 text-center text-sm text-slate-500">
          Không có cảnh báo {source}.
        </div>
      ) : displayWarnings.length === 0 ? (
        <div className="px-6 py-12 text-center text-sm text-slate-500">
          <span>Không có cảnh báo phù hợp với bộ lọc cột hiện tại.</span>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={handleClearColumnFilters}
              className="ml-2 font-bold text-teal-700 underline hover:text-teal-800"
            >
              Xóa bộ lọc cột ({activeFilterCount})
            </button>
          )}
        </div>
      ) : (
        <div className="p-3 space-y-3">
          {/* Thanh thao tác hàng loạt cho XML4 - Đóng băng đầu trang */}
          {source === "XML4" && selectedWarningIds.size > 0 && (
            <div className="sticky top-0 z-30 mb-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-indigo-500 bg-indigo-50/95 p-3 shadow-md backdrop-blur-xs animate-in fade-in duration-150">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-700 text-white text-xs font-black shadow-xs">
                  ✓
                </span>
                <div>
                  <div className="text-xs font-black text-indigo-950">
                    Đã chọn{" "}
                    <span className="text-indigo-700 underline font-black">
                      {selectedWarningIds.size}
                    </span>{" "}
                    cảnh báo XML4
                  </div>
                  <div className="text-[11px] text-indigo-700">
                    Sao chép hàng loạt giá trị trường GIA_TRI vào KET_LUAN theo bệnh án tương ứng
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleBatchXml4CopyGiaTri}
                  className="rounded-xl bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-800 shadow-md flex items-center gap-1.5 transition"
                  title="Tự động sao chép giá trị từ cột GIA_TRI của từng bệnh án vào ô KET_LUAN tương ứng"
                >
                  <span>📋</span> Sao chép GIA_TRI sang KET_LUAN hàng loạt (
                  {selectedWarningIds.size})
                </button>

                {onOpenCorrectionPlanModal && (
                  <button
                    type="button"
                    onClick={onOpenCorrectionPlanModal}
                    className="rounded-xl border border-indigo-300 bg-white px-3 py-1.5 text-[11px] font-bold text-indigo-900 hover:bg-indigo-50 shadow-xs flex items-center gap-1"
                  >
                    <span>📋</span> Kế hoạch ({correctionPlanCount})
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedWarningIds(new Set())}
                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 shadow-xs"
                >
                  ✕ Bỏ chọn
                </button>
              </div>
            </div>
          )}

          {/* Thanh thao tác nhanh cho MA_DOITUONG_KCB XML1 & XML14 - Đóng băng đầu trang */}
          {(source === "XML1" || source === "XML14") && doiTuongSuggestionsList.length > 0 && (
            <div className="sticky top-0 z-30 mb-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-teal-500 bg-teal-50/95 p-3 shadow-md backdrop-blur-xs animate-in fade-in duration-150">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-700 text-white text-xs font-black shadow-xs">
                  💡
                </span>
                <div>
                  <div className="text-xs font-black text-teal-950">
                    Phát hiện{" "}
                    <span className="text-teal-700 underline font-black">
                      {doiTuongSuggestionsList.length}
                    </span>{" "}
                    hồ sơ có gợi ý điều chỉnh MA_DOITUONG_KCB theo QĐ 3276 & TT 01/2025
                  </div>
                  <div className="text-[11px] text-teal-700">
                    Điều chỉnh sang mã 1.16 (bệnh Phụ lục II tại cơ sở cấp cơ bản), mã 1.15 (tự đến
                    cấp cơ bản) hoặc mã 1.7 (trẻ sơ sinh điều trị sau sinh) để bảo đảm đúng đối
                    tượng KCB theo quy định
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleBatchFixAllDoiTuongKcb}
                  className="rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 text-xs font-bold shadow-md flex items-center gap-1.5 transition cursor-pointer"
                  title="Tự động áp dụng tất cả các gợi ý điều chỉnh mã đối tượng KCB vào kế hoạch sửa"
                >
                  <span>⚡</span> Sửa nhanh tất cả theo gợi ý ({doiTuongSuggestionsList.length} ca)
                </button>

                {onOpenCorrectionPlanModal && (
                  <button
                    type="button"
                    onClick={onOpenCorrectionPlanModal}
                    className="rounded-xl border border-teal-300 bg-white px-3 py-1.5 text-[11px] font-bold text-teal-900 hover:bg-teal-50 shadow-xs flex items-center gap-1 cursor-pointer"
                  >
                    <span>📋</span> Kế hoạch ({correctionPlanCount})
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Thanh thao tác nhanh cho MA_PTTT_QT (ICD-9-CM) XML1 - Đóng băng đầu trang */}
          {source === "XML1" && icd9SuggestionsList.length > 0 && (
            <div className="sticky top-0 z-30 mb-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-emerald-500 bg-emerald-50/95 p-3 shadow-md backdrop-blur-xs animate-in fade-in duration-150">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-700 text-white text-xs font-black shadow-xs">
                  🩺
                </span>
                <div>
                  <div className="text-xs font-black text-emerald-950">
                    Phát hiện{" "}
                    <span className="text-emerald-700 underline font-black">
                      {icd9SuggestionsList.length}
                    </span>{" "}
                    hồ sơ có mã PTTT QT (ICD-9-CM) từ XML3 cần tổng hợp vào XML1
                  </div>
                  <div className="text-[11px] text-emerald-700">
                    Quy chuẩn QĐ 130 / QĐ 3176: XML1 phải tổng hợp đầy đủ chuỗi các mã ICD-9-CM của
                    các dịch vụ kỹ thuật đã thực hiện trong XML3 (phân cách bằng dấu chấm phẩy)
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleBatchFixAllIcd9Xml1}
                  className="rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 text-xs font-bold shadow-md flex items-center gap-1.5 transition cursor-pointer"
                  title="Tự động áp dụng tất cả các chuỗi mã ICD-9-CM tổng hợp vào XML1 trong kế hoạch sửa"
                >
                  <span>⚡</span> Tổng hợp & Cập nhật tất cả ({icd9SuggestionsList.length} ca)
                </button>

                {onOpenCorrectionPlanModal && (
                  <button
                    type="button"
                    onClick={onOpenCorrectionPlanModal}
                    className="rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-[11px] font-bold text-emerald-900 hover:bg-emerald-50 shadow-xs flex items-center gap-1 cursor-pointer"
                  >
                    <span>📋</span> Kế hoạch ({correctionPlanCount})
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Bảng dữ liệu cảnh báo với thanh tiêu đề đóng băng (freeze header) khi cuộn */}
          <div className="relative overflow-x-auto overflow-y-auto max-h-[calc(100vh-250px)] min-h-[380px] rounded-2xl border border-slate-200/90 bg-white shadow-xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 text-[11px] uppercase tracking-wide text-slate-700 select-none sticky top-0 z-20 shadow-xs border-b border-slate-200">
                <tr>
                  {/* Cột Checkbox chọn tất cả */}
                  <th className="w-10 min-w-[40px] px-2 py-2 text-center border-r border-slate-200 bg-slate-100">
                    <input
                      type="checkbox"
                      checked={
                        displayWarnings.length > 0 &&
                        selectedWarningIds.size === displayWarnings.length
                      }
                      onChange={handleToggleSelectAll}
                      className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer"
                      title="Chọn tất cả các cảnh báo đang hiển thị"
                    />
                  </th>
                  {columns
                    .filter((col) => isVisible(col.key))
                    .map((col) => (
                      <ResizableTh
                        key={col.key}
                        width={tabCols.widths[col.key] || col.defaultWidth}
                        onResize={(w) => onUpdateColumnWidth(col.key, w)}
                        sortDir={sortConfig?.key === col.key ? sortConfig.dir : null}
                        onSort={col.key !== "action" ? () => handleSort(col.key) : undefined}
                        hasFilter={Boolean(columnFilters[col.key]?.trim())}
                      >
                        {col.label}
                      </ResizableTh>
                    ))}
                </tr>
                {showColumnFilter && (
                  <tr className="bg-slate-50 border-t border-slate-200 text-slate-700 font-normal normal-case">
                    <th className="w-10 min-w-[40px] p-1 border-r border-slate-200 bg-slate-50 text-center text-slate-400 text-[10px]">
                      —
                    </th>
                    {columns
                      .filter((col) => isVisible(col.key))
                      .map((col) => {
                        if (col.key === "action") {
                          return (
                            <th
                              key={`filter-${col.key}`}
                              style={colWidth(col.key, source === "XML2" ? 115 : 95)}
                              className="p-1 border-r border-slate-200 bg-slate-50 text-center text-slate-400 text-[10px]"
                            >
                              —
                            </th>
                          );
                        }
                        const filterVal = columnFilters[col.key] || "";
                        return (
                          <th
                            key={`filter-${col.key}`}
                            style={colWidth(col.key, col.defaultWidth)}
                            className="p-1 border-r border-slate-200 last:border-r-0 bg-slate-50/95"
                          >
                            <div className="relative flex items-center">
                              <input
                                type="text"
                                value={filterVal}
                                onChange={(e) => handleFilterChange(col.key, e.target.value)}
                                placeholder="Lọc..."
                                className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none"
                              />
                              {filterVal && (
                                <button
                                  type="button"
                                  onClick={() => handleFilterChange(col.key, "")}
                                  className="absolute right-1 text-slate-400 hover:text-rose-600 text-[10px] font-bold"
                                  title="Xóa ô lọc này"
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                          </th>
                        );
                      })}
                  </tr>
                )}
              </thead>
              <tbody>
                {displayWarnings.map((warning, index) => {
                  const warningCat = getValidationWarningCategory(warning);
                  const warningCatMeta = WARNING_CATEGORY_CONFIG[warningCat];
                  const customColor = warningColors?.[warningCat] || warningCatMeta.defaultColor;
                  const isPlanned = plannedSet?.has(
                    `${warning.MA_LK}_${source}_${warning.detailIndex ?? 1}`,
                  );
                  const warnKey = `${warning.MA_LK}_${warning.detailIndex || index + 1}`;
                  const isSelected = selectedWarningIds.has(warnKey);
                  const dtSuggestion = extractSuggestedDoiTuongKcb(warning);
                  return (
                    <tr
                      key={`${source}-${warning.MA_LK}-${warning.detailIndex}-${index}`}
                      onClick={(e) => {
                        if (e.shiftKey || e.ctrlKey || e.metaKey) {
                          handleToggleSelectWarning(warnKey, index, e);
                        }
                      }}
                      className={`border-t border-slate-100 align-top transition-colors select-text ${
                        isSelected
                          ? "bg-indigo-50 hover:bg-indigo-100/80"
                          : isPlanned
                            ? "bg-emerald-50/70 hover:bg-emerald-100/80 border-l-4 border-l-emerald-500 shadow-2xs"
                            : "bg-rose-50/60 hover:bg-rose-100/60"
                      }`}
                    >
                      {/* Checkbox chọn cảnh báo */}
                      <td className="w-10 min-w-[40px] px-2 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleSelectWarning(warnKey, index, e);
                          }}
                          onChange={() => {}}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                      </td>
                      {isVisible("action") && (
                        <td
                          style={colWidth("action", source === "XML2" ? 115 : 95)}
                          className="px-3 py-3"
                        >
                          <div className="flex flex-col items-start gap-1.5">
                            {onOpenDetail && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenDetail({
                                    maLk: warning.MA_LK,
                                    patient: warning.patient,
                                    record: warning.record,
                                    warningMessage: warning.message,
                                    source,
                                  })
                                }
                                className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-300 dark:border-slate-600 bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 px-2 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition shadow-xs whitespace-nowrap"
                                title="Xem chi tiết bệnh nhân"
                              >
                                <span>👁️</span> Xem
                              </button>
                            )}
                            {onOpenDirectEdit && (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onOpenDirectEdit({ warning, source })}
                                  className={`inline-flex items-center justify-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold transition shadow-xs whitespace-nowrap ${
                                    isPlanned
                                      ? "border-emerald-600 bg-emerald-100 text-emerald-900 hover:bg-emerald-200"
                                      : "border-teal-600 bg-teal-50 text-teal-800 hover:bg-teal-100"
                                  }`}
                                  title={
                                    isPlanned
                                      ? "Mục này đã có trong kế hoạch sửa (bấm để xem lại hoặc sửa)"
                                      : "Mở hộp thoại sửa trực tiếp thông tin lỗi này"
                                  }
                                >
                                  <span>{isPlanned ? "✓" : "✏️"}</span>{" "}
                                  {isPlanned ? "Đã sửa" : "Sửa"}
                                </button>
                                {isPlanned && onResetCorrection && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (
                                        confirm(
                                          `Khôi phục dòng ${source} (STT ${warning.detailIndex || 1}) của BN ${warning.HO_TEN || warning.MA_LK} về dữ liệu ban đầu khi chưa sửa?`,
                                        )
                                      ) {
                                        onResetCorrection(
                                          warning.MA_LK,
                                          source,
                                          String(warning.detailIndex || "1"),
                                          warning.MA_DICH_VU,
                                        );
                                      }
                                    }}
                                    className="rounded-md border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 px-1.5 py-1 text-[11px] font-bold shadow-xs transition cursor-pointer"
                                    title="Khôi phục dòng này về dữ liệu ban đầu (hủy khỏi kế hoạch sửa)"
                                  >
                                    ↺
                                  </button>
                                )}
                              </div>
                            )}
                            {dtSuggestion && !isPlanned && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickFixDoiTuongKcb(
                                    warning,
                                    dtSuggestion.code,
                                    dtSuggestion.reason,
                                  )
                                }
                                className="inline-flex items-center justify-center gap-1 rounded-md bg-teal-700 hover:bg-teal-800 text-white px-2 py-1 text-[11px] font-bold transition shadow-xs whitespace-nowrap cursor-pointer"
                                title={`Sửa nhanh thành mã ${dtSuggestion.code}`}
                              >
                                <span>⚡</span> Đổi {dtSuggestion.code}
                              </button>
                            )}
                            {source === "XML1" &&
                              warning.MA_DICH_VU === "MA_PTTT_QT" &&
                              warning.suggestedCode &&
                              !isPlanned && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleQuickFixIcd9Xml1(
                                      warning,
                                      warning.suggestedCode!,
                                      warning.suggestedReason ||
                                        "Tổng hợp mã PTTT QT (ICD-9-CM) từ XML3 vào XML1 theo quy định",
                                    )
                                  }
                                  className="inline-flex items-center justify-center gap-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white px-2 py-1 text-[11px] font-bold transition shadow-xs whitespace-nowrap cursor-pointer"
                                  title={`Cập nhật mã PTTT QT [${warning.suggestedCode}] vào XML1`}
                                >
                                  <span>🩺</span> Thêm ICD-9
                                </button>
                              )}
                            {source === "XML2" && warning.MA_DICH_VU && (
                              <button
                                type="button"
                                onClick={() =>
                                  onAddExcludedDrug(warning.MA_DICH_VU, warning.TEN_DICH_VU)
                                }
                                className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-800 hover:bg-amber-100 shadow-sm whitespace-nowrap"
                                title="Thêm thuốc này vào danh mục loại trừ XML2"
                              >
                                🛡️ Loại trừ thuốc
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                      {isVisible("detailIndex") && (
                        <td
                          style={colWidth("detailIndex", 95)}
                          className="px-3 py-3 font-mono font-bold"
                        >
                          <div>{warning.detailIndex}</div>
                          {!isVisible("action") && onOpenDetail && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenDetail({
                                  maLk: warning.MA_LK,
                                  patient: warning.patient,
                                  record: warning.record,
                                  warningMessage: warning.message,
                                  source,
                                })
                              }
                              className="mt-1.5 inline-flex items-center justify-center gap-1 rounded-md border border-slate-300 dark:border-slate-600 bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-200 transition shadow-xs"
                              title="Xem chi tiết bệnh nhân"
                            >
                              <span>👁️</span> Xem
                            </button>
                          )}
                        </td>
                      )}
                      {isVisible("maLk") && (
                        <td
                          style={colWidth("maLk", 130)}
                          className="px-3 py-3 font-mono font-bold text-teal-800 break-all"
                        >
                          <div className="flex items-center gap-1.5">
                            {onOpenDossier && warning.MA_LK && (
                              <button
                                type="button"
                                onClick={() => onOpenDossier(warning.MA_LK)}
                                title="Mở hồ sơ & xem XML 15 bảng của bệnh nhân này"
                                className="rounded p-0.5 text-slate-400 hover:text-teal-700 hover:bg-teal-50 transition"
                              >
                                📂
                              </button>
                            )}
                            <span>{warning.MA_LK || "—"}</span>
                          </div>
                        </td>
                      )}
                      {isVisible("hoTen") && (
                        <td
                          style={colWidth("hoTen", 170)}
                          className="px-3 py-3 font-semibold text-slate-800 break-words"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span>{warning.HO_TEN || "Chưa có họ tên"}</span>
                            {!isVisible("action") && !isVisible("detailIndex") && onOpenDetail && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenDetail({
                                    maLk: warning.MA_LK,
                                    patient: warning.patient,
                                    record: warning.record,
                                    warningMessage: warning.message,
                                    source,
                                  })
                                }
                                className="inline-flex items-center gap-0.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-200 shadow-xs"
                                title="Xem chi tiết bệnh nhân"
                              >
                                👁️ Xem
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                      {isVisible("maBn") && (
                        <td
                          style={colWidth("maBn", 120)}
                          className="px-3 py-3 font-mono font-bold break-all"
                        >
                          {warning.MA_BN || "—"}
                        </td>
                      )}
                      {isVisible(source === "XML2" ? "maThuoc" : "maDichVu") && (
                        <td
                          style={colWidth(source === "XML2" ? "maThuoc" : "maDichVu", 130)}
                          className="px-3 py-3 font-mono"
                        >
                          {warning.MA_DICH_VU || "—"}
                        </td>
                      )}
                      {isVisible(source === "XML2" ? "tenThuoc" : "tenDichVu") && (
                        <td
                          style={colWidth(source === "XML2" ? "tenThuoc" : "tenDichVu", 220)}
                          className="px-3 py-3 font-medium text-slate-800 break-words"
                        >
                          {warning.TEN_DICH_VU || "—"}
                        </td>
                      )}
                      {isVisible("message") && (
                        <td
                          style={colWidth("message", 400)}
                          className="px-3 py-3 text-slate-700 font-semibold text-rose-800 break-words leading-relaxed"
                        >
                          <div className="mb-1 flex items-center gap-1.5">
                            <span
                              className="inline-block rounded px-1.5 py-0.5 text-[9px] font-black uppercase tracking-tight text-white"
                              style={{ backgroundColor: customColor }}
                            >
                              {warningCatMeta.badgeText}
                            </span>
                          </div>
                          <div>{warning.message}</div>
                          {dtSuggestion && (
                            <div className="mt-2 flex flex-wrap items-center gap-2 p-2 rounded-xl bg-teal-50/80 dark:bg-teal-900/40 border border-teal-200 dark:border-teal-700/60 text-slate-800 dark:text-slate-200">
                              <span className="text-[11px] font-bold text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                                <span>💡 Gợi ý điều chỉnh:</span>
                                <span className="px-2 py-0.5 rounded-md bg-teal-700 text-white font-mono font-black text-xs">
                                  Mã {dtSuggestion.code}
                                </span>
                              </span>
                              {!isPlanned ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleQuickFixDoiTuongKcb(
                                      warning,
                                      dtSuggestion.code,
                                      dtSuggestion.reason,
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold shadow-xs transition cursor-pointer"
                                  title={`Áp dụng ngay mã ${dtSuggestion.code} vào kế hoạch sửa`}
                                >
                                  <span>⚡</span> Áp dụng mã {dtSuggestion.code}
                                </button>
                              ) : (
                                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                                  <span>✓</span> Đã thêm vào kế hoạch sửa
                                </span>
                              )}
                            </div>
                          )}
                          {source === "XML1" &&
                            warning.MA_DICH_VU === "MA_PTTT_QT" &&
                            warning.suggestedCode && (
                              <div className="mt-2 flex flex-wrap items-center gap-2 p-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/60 text-slate-800 dark:text-slate-200">
                                <span className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                                  <span>🩺 Gợi ý chuỗi ICD-9-CM tổng hợp:</span>
                                  <span className="px-2 py-0.5 rounded-md bg-emerald-700 text-white font-mono font-black text-xs">
                                    {warning.suggestedCode}
                                  </span>
                                </span>
                                {!isPlanned ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleQuickFixIcd9Xml1(
                                        warning,
                                        warning.suggestedCode!,
                                        warning.suggestedReason ||
                                          "Tổng hợp mã PTTT QT (ICD-9-CM) từ XML3 vào XML1 theo quy định",
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold shadow-xs transition cursor-pointer"
                                    title="Cập nhật chuỗi mã ICD-9-CM này vào XML1 trong kế hoạch sửa"
                                  >
                                    <span>⚡</span> Cập nhật vào XML1
                                  </button>
                                ) : (
                                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                                    <span>✓</span> Đã thêm vào kế hoạch sửa
                                  </span>
                                )}
                              </div>
                            )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// COLUMN CUSTOMIZER MODAL
// ---------------------------------------------------------------------------
function ColumnCustomizerModal({
  activeTab,
  tabColumns,
  tabState,
  onToggleColumn,
  onSetAll,
  onResetTab,
  onClose,
}: {
  activeTab: AlertTab;
  tabColumns: ColumnDef[];
  tabState: TabColumnState;
  onToggleColumn: (key: string) => void;
  onSetAll: (isVisible: boolean) => void;
  onResetTab: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <span>⚙️</span> Tùy chỉnh cột hiển thị ·{" "}
              <span className="text-teal-700">{activeTab}</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Chọn các cột muốn hiển thị hoặc ẩn trong bảng {activeTab}.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl border border-slate-200 p-2 text-slate-400 hover:bg-slate-50 hover:text-slate-700"
          >
            ✕
          </button>
        </div>

        <div className="my-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3 text-xs">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onSetAll(true)}
              className="rounded-lg bg-teal-50 px-2.5 py-1 text-teal-800 font-bold hover:bg-teal-100"
            >
              ✓ Hiện tất cả
            </button>
            <button
              type="button"
              onClick={() => onSetAll(false)}
              className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-600 font-semibold hover:bg-slate-200"
            >
              Ẩn tất cả
            </button>
          </div>
          <button
            type="button"
            onClick={onResetTab}
            className="rounded-lg border border-slate-300 px-2.5 py-1 text-slate-600 font-semibold hover:bg-slate-50"
          >
            ↺ Đặt lại cột mặc định
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto pr-1 grid grid-cols-2 gap-2">
          {tabColumns.map((col) => {
            const checked = tabState.visible[col.key] !== false;
            return (
              <label
                key={col.key}
                className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 text-xs transition ${
                  checked
                    ? "border-teal-300 bg-teal-50/50 text-teal-950 font-bold"
                    : "border-slate-200 bg-slate-50 text-slate-400"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggleColumn(col.key)}
                  className="accent-teal-700 h-4 w-4"
                />
                <span className="truncate">{col.label}</span>
              </label>
            );
          })}
        </div>

        <div className="mt-5 pt-3 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-teal-700 px-5 py-2 text-xs font-bold text-white hover:bg-teal-800 shadow-sm"
          >
            Hoàn tất
          </button>
        </div>
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  tone = "blue",
  onClick,
}: {
  label: string;
  value: number;
  tone?: "blue" | "teal" | "rose" | "amber" | "slate";
  onClick?: () => void;
}) {
  const colors = {
    blue: "border-sky-200",
    teal: "border-teal-300",
    rose: "border-rose-400",
    amber: "border-amber-300",
    slate: "border-slate-300",
  };
  const content = (
    <>
      <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 truncate">
        {label}
      </div>
      <div className="mt-0.5 text-xl font-black text-slate-800">
        {value.toLocaleString("vi-VN")}
      </div>
    </>
  );
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-2xl border-t-4 ${colors[tone]} bg-white px-3 py-2.5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-teal-500`}
      title="Bấm để lọc chi tiết"
    >
      {content}
    </button>
  ) : (
    <div className={`rounded-2xl border-t-4 ${colors[tone]} bg-white px-3 py-2.5 shadow-sm`}>
      {content}
    </div>
  );
}

// ---------------------------------------------------------------------------
// LIBRARY VIEW (DEDICATED TAB: SERVICE RULES & DRUG RULES & MANDATORY MACHINE RULES)
// ---------------------------------------------------------------------------
function LibraryView({
  serviceRules,
  drugRules,
  machineRules,
  onSaveServiceRules,
  onAddServiceRule,
  onRemoveServiceRule,
  onSaveDrugRules,
  onAddDrugRule,
  onRemoveDrugRule,
  onSaveMachineRules,
  onResetMachineRules,
  onAddMachineRule,
  onRemoveMachineRule,
  onExportBackup,
  onSendTelegramBackup,
  hasTelegramConfig,
  onExportTemplate,
  onExportToExcel,
  onImportExcel,
  onOpenColorModal,
  onRefreshXmlAudit,
}: {
  serviceRules: ServiceRule[];
  drugRules: DrugRule[];
  machineRules: MachineServiceRule[];
  onSaveServiceRules: (rules: ServiceRule[]) => Promise<void>;
  onAddServiceRule: (rule: ServiceRule) => Promise<void>;
  onRemoveServiceRule: (code: string) => Promise<void>;
  onSaveDrugRules: (rules: DrugRule[]) => Promise<void>;
  onAddDrugRule: (code: string, name: string) => Promise<void>;
  onRemoveDrugRule: (code: string) => Promise<void>;
  onSaveMachineRules: (rules: MachineServiceRule[]) => Promise<void>;
  onResetMachineRules: () => Promise<void>;
  onAddMachineRule: (code: string, name: string) => Promise<void>;
  onRemoveMachineRule: (code: string) => Promise<void>;
  onExportBackup: () => void;
  onSendTelegramBackup: () => void;
  hasTelegramConfig: boolean;
  onExportTemplate: () => Promise<void>;
  onExportToExcel: () => Promise<void>;
  onImportExcel: (file: File, mode: "merge" | "overwrite") => Promise<void>;
  onOpenColorModal?: () => void;
  onRefreshXmlAudit?: () => void;
}) {
  const [subTab, setSubTab] = useState<"service" | "drug" | "machine" | "tt12" | "icd9">("service");

  // Service rule form state
  const [serviceSearch, setServiceSearch] = useState("");
  const [filterType, setFilterType] = useState<"all" | "excluded" | "custom">("all");
  const [newServiceCode, setNewServiceCode] = useState("");
  const [newServiceName, setNewServiceName] = useState("");
  const [newRuleType, setNewRuleType] = useState<"exclude" | "limit">("limit");
  const [newMinMinutes, setNewMinMinutes] = useState("1");
  const [newMaxMinutes, setNewMaxMinutes] = useState("70");

  // Service editing state
  const [editingServiceCode, setEditingServiceCode] = useState<string | null>(null);
  const [editServiceName, setEditServiceName] = useState("");
  const [editServiceType, setEditServiceType] = useState<"exclude" | "limit">("limit");
  const [editMinMinutes, setEditMinMinutes] = useState("1");
  const [editMaxMinutes, setEditMaxMinutes] = useState("70");

  // Service simulator state
  const [testCode, setTestCode] = useState("");
  const [testDuration, setTestDuration] = useState("80");
  const [testResult, setTestResult] = useState<{
    appliedMin: number;
    appliedMax: number | null;
    isExcluded: boolean;
    isWarning: boolean;
    isUnderMin: boolean;
    isOverMax: boolean;
    diffMinutes: number;
    message: string;
  } | null>(null);

  // Drug rule form state
  const [drugSearch, setDrugSearch] = useState("");
  const [newDrugCode, setNewDrugCode] = useState("");
  const [newDrugName, setNewDrugName] = useState("");
  const [editingDrugCode, setEditingDrugCode] = useState<string | null>(null);
  const [editDrugName, setEditDrugName] = useState("");

  // Drug simulator state
  const [testDrugCode, setTestDrugCode] = useState("");
  const [testDrugResult, setTestDrugResult] = useState<{
    isExcluded: boolean;
    message: string;
  } | null>(null);

  // Machine rule form state
  const [machineSearch, setMachineSearch] = useState("");
  const [newMachineCode, setNewMachineCode] = useState("");
  const [newMachineName, setNewMachineName] = useState("");
  const [editingMachineCode, setEditingMachineCode] = useState<string | null>(null);
  const [editMachineName, setEditMachineName] = useState("");
  const [machinePage, setMachinePage] = useState(1);
  const MACHINE_PAGE_SIZE = 50;

  // Machine simulator state
  const [testMachineServiceCode, setTestMachineServiceCode] = useState("01.0021.0001");
  const [testMaMayValue, setTestMaMayValue] = useState("HH.3[vaynganhang].SN12345");
  const [testMachineResult, setTestMachineResult] = useState<{
    isMandatory: boolean;
    hasWarning: boolean;
    warningMessage: string;
    details: string;
  } | null>(null);

  // Excel Import state
  const [importMode, setImportMode] = useState<"merge" | "overwrite">("merge");
  const excelInputRef = useRef<HTMLInputElement>(null);

  // Filtered lists
  const filteredServices = useMemo(() => {
    const q = serviceSearch.trim();
    return serviceRules.filter((r) => {
      const matchSearch =
        !q || matchesTextFilter(r.MA_DICH_VU, q) || matchesTextFilter(r.TEN_DICH_VU, q);
      const matchFilter =
        filterType === "all" ||
        (filterType === "excluded" && r.maxMinutes === null) ||
        (filterType === "custom" && typeof r.maxMinutes === "number");
      return matchSearch && matchFilter;
    });
  }, [serviceRules, serviceSearch, filterType]);

  const filteredDrugs = useMemo(() => {
    const q = drugSearch.trim();
    return drugRules.filter(
      (r) => !q || matchesTextFilter(r.MA_THUOC, q) || matchesTextFilter(r.TEN_THUOC, q),
    );
  }, [drugRules, drugSearch]);

  const filteredMachines = useMemo(() => {
    const q = machineSearch.trim();
    if (!q) return machineRules;
    return machineRules.filter((r) => matchesTextFilter(r.code, q) || matchesTextFilter(r.name, q));
  }, [machineRules, machineSearch]);

  const totalMachinePages = Math.max(1, Math.ceil(filteredMachines.length / MACHINE_PAGE_SIZE));
  const pagedMachines = useMemo(() => {
    const start = (machinePage - 1) * MACHINE_PAGE_SIZE;
    return filteredMachines.slice(start, start + MACHINE_PAGE_SIZE);
  }, [filteredMachines, machinePage]);

  const handleAddMachineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = newMachineCode.trim();
    if (!cleanCode) return;
    await onAddMachineRule(cleanCode, newMachineName.trim());
    setNewMachineCode("");
    setNewMachineName("");
  };

  const saveMachineEdit = async () => {
    if (!editingMachineCode) return;
    const updated = machineRules.map((r) => {
      if (r.code.toUpperCase() === editingMachineCode.toUpperCase()) {
        return {
          ...r,
          name: editMachineName.trim(),
        };
      }
      return r;
    });
    await onSaveMachineRules(updated);
    setEditingMachineCode(null);
  };

  const handleRunMachineTest = (e: React.FormEvent) => {
    e.preventDefault();
    const sCode = testMachineServiceCode.trim();
    const mCode = testMaMayValue.trim();

    const isMandatory = isMandatoryMachineService(sCode, machineRules);
    let hasWarning = false;
    let warningMessage = "";
    let details = "";

    if (isMandatory) {
      if (!mCode) {
        hasWarning = true;
        warningMessage = "CẢNH BÁO: Dịch vụ kỹ thuật bắt buộc gửi kèm mã máy nhưng cột MA_MAY rỗng";
        details = `Dịch vụ [${sCode}] nằm trong danh mục ${machineRules.length.toLocaleString("vi-VN")} DVKT bắt buộc phải có mã máy (cột 44 XML3). Cột MA_MAY không được để trống.`;
      } else if (!isValidMaMay(mCode)) {
        hasWarning = true;
        warningMessage = `CẢNH BÁO: Mã máy '${mCode}' sai định dạng chuẩn (yêu cầu XX.3[xxx].Z)`;
        details = `Mã máy phải tuân theo cấu trúc: [Mã nhóm 2-4 ký tự].[3[nguồn kinh phí]].[Serial hoặc mã quản lý]. Ví dụ đúng: HH.3[vaynganhang].SN123, SA.3[xahoihau].MAY01. Nếu ghi XX.2[...].Z hoặc XX.3.xxx.Z là sai.`;
      } else {
        warningMessage = "ĐẠT: Mã máy đúng cấu trúc chuẩn và dịch vụ đầy đủ thông tin";
        details = `Dịch vụ [${sCode}] bắt buộc mã máy; mã máy '${mCode}' hợp lệ theo nguyên tắc XX.3[xxx].Z.`;
      }
    } else {
      if (mCode && !isValidMaMay(mCode)) {
        hasWarning = true;
        warningMessage = `CẢNH BÁO: Mã máy '${mCode}' sai định dạng chuẩn (yêu cầu XX.3[xxx].Z)`;
        details = `Dịch vụ [${sCode}] không nằm trong danh mục bắt buộc, nhưng khi đã khai báo mã máy thì bắt buộc phải đúng nguyên tắc XX.3[xxx].Z.`;
      } else if (mCode) {
        warningMessage = "ĐẠT: Mã máy đúng cấu trúc chuẩn (Dịch vụ không bắt buộc)";
        details = `Dịch vụ [${sCode}] không bắt buộc nhưng mã máy '${mCode}' hợp lệ.`;
      } else {
        warningMessage = "ĐẠT: Dịch vụ không bắt buộc mã máy và không có cảnh báo";
        details = `Dịch vụ [${sCode}] không bắt buộc gửi kèm mã máy.`;
      }
    }

    setTestMachineResult({
      isMandatory,
      hasWarning,
      warningMessage,
      details,
    });
  };

  const excludedCount = useMemo(
    () => serviceRules.filter((r) => r.maxMinutes === null).length,
    [serviceRules],
  );
  const customLimitCount = useMemo(
    () => serviceRules.filter((r) => typeof r.maxMinutes === "number").length,
    [serviceRules],
  );

  const handleAddServiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = newServiceCode.trim();
    if (!cleanCode) return;

    const minMinutes = Math.max(0, Number(newMinMinutes) || 1);
    const rule: ServiceRule = {
      MA_DICH_VU: cleanCode,
      TEN_DICH_VU: newServiceName.trim(),
      minMinutes,
      maxMinutes: newRuleType === "exclude" ? null : Math.max(0, Number(newMaxMinutes) || 70),
    };
    await onAddServiceRule(rule);
    setNewServiceCode("");
    setNewServiceName("");
    setNewMinMinutes("1");
    setNewMaxMinutes("70");
  };

  const handleAddDrugSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = newDrugCode.trim();
    if (!cleanCode) return;
    await onAddDrugRule(cleanCode, newDrugName.trim());
    setNewDrugCode("");
    setNewDrugName("");
  };

  const saveServiceEdit = async () => {
    if (!editingServiceCode) return;
    const updated = serviceRules.map((r) => {
      if (r.MA_DICH_VU === editingServiceCode) {
        return {
          ...r,
          TEN_DICH_VU: editServiceName.trim(),
          minMinutes: Math.max(0, Number(editMinMinutes) || 1),
          maxMinutes:
            editServiceType === "exclude" ? null : Math.max(0, Number(editMaxMinutes) || 70),
        };
      }
      return r;
    });
    await onSaveServiceRules(updated);
    setEditingServiceCode(null);
  };

  const saveDrugEdit = async () => {
    if (!editingDrugCode) return;
    const updated = drugRules.map((r) => {
      if (r.MA_THUOC === editingDrugCode) {
        return {
          ...r,
          TEN_THUOC: editDrugName.trim(),
        };
      }
      return r;
    });
    await onSaveDrugRules(updated);
    setEditingDrugCode(null);
  };

  const handleRunServiceTest = (e: React.FormEvent) => {
    e.preventDefault();
    const code = testCode.trim();
    const duration = Number(testDuration) || 0;
    const matched = serviceRules.find((r) => r.MA_DICH_VU.toLowerCase() === code.toLowerCase());

    const minLimit =
      matched?.minMinutes !== undefined && matched?.minMinutes !== null ? matched.minMinutes : 1;
    const maxLimit =
      matched?.maxMinutes !== undefined ? matched.maxMinutes : DURATION_LIMIT_MINUTES;

    if (matched && matched.maxMinutes === null) {
      setTestResult({
        appliedMin: minLimit,
        appliedMax: null,
        isExcluded: true,
        isWarning: false,
        isUnderMin: false,
        isOverMax: false,
        diffMinutes: 0,
        message: `Dịch vụ [${matched.MA_DICH_VU}] được cấu hình LOẠI TRỪ khỏi cảnh báo thời lượng.`,
      });
      return;
    }

    if (duration < minLimit) {
      const under = minLimit - duration;
      setTestResult({
        appliedMin: minLimit,
        appliedMax: maxLimit,
        isExcluded: false,
        isWarning: true,
        isUnderMin: true,
        isOverMax: false,
        diffMinutes: under,
        message:
          minLimit === 1 && duration === 0
            ? `CẢNH BÁO: Thời lượng 0 phút (yêu cầu thời gian phải > 0 phút).`
            : `CẢNH BÁO: Thời lượng ${duration} phút nhỏ hơn thời gian tối thiểu quy định (${minLimit} phút).`,
      });
    } else if (maxLimit !== null && duration > maxLimit) {
      const over = duration - maxLimit;
      setTestResult({
        appliedMin: minLimit,
        appliedMax: maxLimit,
        isExcluded: false,
        isWarning: true,
        isUnderMin: false,
        isOverMax: true,
        diffMinutes: over,
        message: `CẢNH BÁO: Vượt ${over} phút so với ngưỡng tối đa ${maxLimit} phút.`,
      });
    } else {
      setTestResult({
        appliedMin: minLimit,
        appliedMax: maxLimit,
        isExcluded: false,
        isWarning: false,
        isUnderMin: false,
        isOverMax: false,
        diffMinutes: 0,
        message: `ĐẠT YÊU CẦU: Nằm trong khoảng thời gian hợp lệ (${minLimit > 1 ? `${minLimit}–` : "≤ "}${maxLimit} phút).`,
      });
    }
  };

  const handleRunDrugTest = (e: React.FormEvent) => {
    e.preventDefault();
    const code = testDrugCode.trim();
    const matched = drugRules.find((r) => r.MA_THUOC.toLowerCase() === code.toLowerCase());
    if (matched && matched.excluded) {
      setTestDrugResult({
        isExcluded: true,
        message: `Thuốc [${matched.MA_THUOC}] ${matched.TEN_THUOC ? `(${matched.TEN_THUOC})` : ""} ĐƯỢC LOẠI TRỪ khỏi cảnh báo thiếu TT_THAU XML2.`,
      });
    } else {
      setTestDrugResult({
        isExcluded: false,
        message: `Thuốc [${code}] CHƯA LOẠI TRỪ. Nếu thiếu TT_THAU trong XML2, hệ thống sẽ cảnh báo.`,
      });
    }
  };

  const handleExcelFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onImportExcel(file, importMode);
    e.target.value = "";
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-teal-100 bg-white p-6 shadow-sm md:p-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="text-xs font-black uppercase tracking-wider text-teal-700">
              Quản lý danh mục & quy tắc
            </div>
            <h2 className="mt-1 text-2xl font-black text-slate-900">
              Thư viện Quy tắc Nghiệp vụ XML (DVKT, Thuốc &amp; Mã máy)
            </h2>
            <p className="mt-1 text-sm text-slate-500 max-w-2xl">
              Cấu hình thời gian tối thiểu/tối đa cho DVKT, danh mục thuốc loại trừ TT_THAU, danh
              mục DVKT bắt buộc gửi kèm mã máy MA_MAY chuẩn XX.3[xxx].Z, hỗ trợ nhập/xuất file Excel
              mẫu.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onExportTemplate}
              className="rounded-xl border border-teal-600 bg-teal-50 px-3.5 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100 shadow-sm flex items-center gap-1.5"
              title="Tải về file Excel mẫu chuẩn để điền và nạp vào thư viện"
            >
              <span>📥 Tải Excel mẫu</span>
            </button>
            <button
              onClick={onExportToExcel}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-sm flex items-center gap-1.5"
              title="Xuất danh mục DVKT, thuốc và DVKT bắt buộc mã máy ra file Excel"
            >
              <span>📊 Xuất Excel Thư viện</span>
            </button>
            <label className="flex items-center gap-1 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-800 shadow-sm cursor-pointer">
              <span>📤 Nạp từ Excel</span>
              <input
                ref={excelInputRef}
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                onChange={handleExcelFileInput}
              />
            </label>
            <select
              value={importMode}
              onChange={(e) => setImportMode(e.target.value as "merge" | "overwrite")}
              className="rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none"
              title="Chế độ nạp khi import file Excel"
            >
              <option value="merge">Chế độ: Gộp (Merge)</option>
              <option value="overwrite">Chế độ: Ghi đè (Overwrite)</option>
            </select>
            {onOpenColorModal && (
              <button
                type="button"
                onClick={onOpenColorModal}
                className="rounded-xl border border-purple-300 bg-purple-50 px-3.5 py-2 text-xs font-bold text-purple-800 hover:bg-purple-100 shadow-sm flex items-center gap-1.5 transition"
                title="Tùy chỉnh màu sắc riêng cho từng loại cảnh báo & báo cáo"
              >
                <span>🎨 Đổi màu cảnh báo</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-6 flex gap-2 border-b border-slate-200 pb-3">
          <button
            onClick={() => setSubTab("service")}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              subTab === "service"
                ? "bg-teal-700 text-white shadow-sm"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            🩺 Dịch vụ kỹ thuật & VTYT ({serviceRules.length})
          </button>
          <button
            onClick={() => setSubTab("drug")}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              subTab === "drug"
                ? "bg-amber-600 text-white shadow-sm"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            💊 Thuốc loại trừ XML2 ({drugRules.length})
          </button>
          <button
            onClick={() => setSubTab("machine")}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              subTab === "machine"
                ? "bg-indigo-600 text-white shadow-sm"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            🔬 DVKT bắt buộc mã máy ({machineRules.length.toLocaleString("vi-VN")})
          </button>
          <button
            onClick={() => setSubTab("tt12")}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              subTab === "tt12"
                ? "bg-cyan-700 text-white shadow-sm"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            📋 Danh mục Thông tư 12 theo CSKCB (6 Bảng)
          </button>
          <button
            onClick={() => setSubTab("icd9")}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              subTab === "icd9"
                ? "bg-emerald-700 text-white shadow-sm"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <span>🩺</span>
            <span>Ánh xạ ICD-9-CM (8,067 DVKT)</span>
            <span
              className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${
                subTab === "icd9" ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-800"
              }`}
            >
              TT 21
            </span>
          </button>
        </div>

        {subTab === "service" && (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4">
              <div className="text-xs font-bold text-teal-800 uppercase">Tổng quy tắc DVKT</div>
              <div className="mt-1 text-2xl font-black text-teal-900">{serviceRules.length}</div>
              <div className="mt-1 text-xs text-slate-500">
                Mặc định thời gian tối thiểu &gt; 0 phút
              </div>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
              <div className="text-xs font-bold text-amber-800 uppercase">Loại trừ hoàn toàn</div>
              <div className="mt-1 text-2xl font-black text-amber-900">{excludedCount}</div>
              <div className="mt-1 text-xs text-slate-500">
                Không bao giờ tạo cảnh báo thời lượng
              </div>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4">
              <div className="text-xs font-bold text-sky-800 uppercase">Ngưỡng riêng</div>
              <div className="mt-1 text-2xl font-black text-sky-900">{customLimitCount}</div>
              <div className="mt-1 text-xs text-slate-500">
                Áp dụng thời gian tối thiểu &amp; tối đa riêng
              </div>
            </div>
          </div>
        )}

        {subTab === "drug" && (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
              <div className="text-xs font-bold text-amber-800 uppercase">
                Tổng mã thuốc loại trừ XML2
              </div>
              <div className="mt-1 text-2xl font-black text-amber-900">{drugRules.length}</div>
              <div className="mt-1 text-xs text-slate-500">
                Các thuốc này khi thiếu TT_THAU trong XML2 sẽ không bị cảnh báo
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 flex flex-col justify-center">
              <div className="text-xs font-bold text-slate-700">
                Loại trừ nhanh từ bảng cảnh báo
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Khi xem tab <b>XML2</b> trong phần kiểm tra, bạn có thể bấm nút{" "}
                <b>[🛡️ Loại trừ thuốc]</b> trên từng dòng để thêm thuốc vào danh mục này ngay lập
                tức.
              </div>
            </div>
          </div>
        )}

        {subTab === "machine" && (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4">
              <div className="text-xs font-bold text-indigo-800 uppercase">
                Tổng DVKT bắt buộc mã máy
              </div>
              <div className="mt-1 text-2xl font-black text-indigo-900">
                {machineRules.length.toLocaleString("vi-VN")}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Cột 3 MA_DICH_VU trong XML3 đối chiếu cột 44 MA_MAY
              </div>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4">
              <div className="text-xs font-bold text-rose-800 uppercase">
                Nguyên tắc chuẩn MA_MAY
              </div>
              <div className="mt-1 text-lg font-mono font-bold text-rose-900">XX.3[xxx].Z</div>
              <div className="mt-1 text-xs text-slate-500">
                XX (HH, VS, SH, SA...); 3[nguồn]; Z (serial/mã máy)
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 flex flex-col justify-center">
              <div className="text-xs font-bold text-slate-700">Khôi phục danh mục gốc</div>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-xs text-slate-500">3,471 DVKT ban đầu</span>
                <button
                  type="button"
                  onClick={onResetMachineRules}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 shadow-sm"
                  title="Khôi phục danh mục 3,471 DVKT bắt buộc mã máy ban đầu"
                >
                  Khôi phục mặc định
                </button>
              </div>
            </div>
          </div>
        )}

        {subTab === "tt12" && (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-cyan-200 bg-cyan-50/50 p-4">
              <div className="text-xs font-bold text-cyan-800 uppercase">
                Hệ thống 6 Bảng danh mục
              </div>
              <div className="mt-1 text-2xl font-black text-cyan-900">Thông tư 12/2024</div>
              <div className="mt-1 text-xs text-slate-500">
                Khoa phòng, Nhân lực CCHN, Thuốc, VTYT, DVKT, Thiết bị
              </div>
            </div>
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4">
              <div className="text-xs font-bold text-indigo-800 uppercase">
                Rà soát tự động theo CSKCB
              </div>
              <div className="mt-1 text-lg font-bold text-indigo-900">Tự nhận diện MA_CSKCB</div>
              <div className="mt-1 text-xs text-slate-500">
                Đối chiếu cột MA_MAY (XML3) với Bảng 6 và MA_KHOA (XML1) với Bảng 1
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 flex flex-col justify-center">
              <div className="text-xs font-bold text-slate-700">Đa cơ sở khám chữa bệnh</div>
              <div className="mt-1 text-xs text-slate-500">
                Thiết lập riêng cho từng đơn vị (26066, 26193...), phân cấp KCB và nạp/xuất Excel
                trực tiếp.
              </div>
            </div>
          </div>
        )}
      </div>

      {subTab === "service" && (
        <>
          {/* Grid 2 cột: Thêm mới DVKT & Simulator DVKT */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <span>➕</span> Thêm dịch vụ vào thư viện
              </h3>
              <form onSubmit={handleAddServiceSubmit} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Mã dịch vụ (MA_DICH_VU) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newServiceCode}
                    onChange={(e) => setNewServiceCode(e.target.value)}
                    placeholder="VD: 04.0123, C01.002..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Tên dịch vụ kỹ thuật / Vật tư
                  </label>
                  <input
                    type="text"
                    value={newServiceName}
                    onChange={(e) => setNewServiceName(e.target.value)}
                    placeholder="VD: Phẫu thuật nội soi ổ bụng, Chụp CT 128 dãy..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Thời gian tối thiểu (phút)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={newMinMinutes}
                      onChange={(e) => setNewMinMinutes(e.target.value)}
                      placeholder="Mặc định: 1 (> 0)"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-teal-500 focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-slate-400">
                      Mặc định là 1 (yêu cầu &gt; 0 phút)
                    </p>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Thời gian tối đa (phút)
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      disabled={newRuleType === "exclude"}
                      required={newRuleType !== "exclude"}
                      value={newMaxMinutes}
                      onChange={(e) => setNewMaxMinutes(e.target.value)}
                      placeholder="Mặc định: 70"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-teal-500 focus:outline-none disabled:bg-slate-100 disabled:opacity-50"
                    />
                    <p className="mt-1 text-[11px] text-slate-400">Mặc định chuẩn là 70 phút</p>
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Quy tắc thời lượng</label>
                  <div className="grid grid-cols-2 gap-2">
                    <label
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 ${
                        newRuleType === "limit"
                          ? "border-teal-500 bg-teal-50 text-teal-900 font-bold"
                          : "border-slate-200 bg-slate-50 text-slate-600"
                      }`}
                    >
                      <input
                        type="radio"
                        name="ruleType"
                        checked={newRuleType === "limit"}
                        onChange={() => setNewRuleType("limit")}
                        className="accent-teal-600"
                      />
                      <span>Kiểm tra thời gian (Min/Max)</span>
                    </label>
                    <label
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 ${
                        newRuleType === "exclude"
                          ? "border-amber-500 bg-amber-50 text-amber-900 font-bold"
                          : "border-slate-200 bg-slate-50 text-slate-600"
                      }`}
                    >
                      <input
                        type="radio"
                        name="ruleType"
                        checked={newRuleType === "exclude"}
                        onChange={() => setNewRuleType("exclude")}
                        className="accent-amber-600"
                      />
                      <span>Loại trừ hoàn toàn</span>
                    </label>
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-teal-700 py-2.5 text-xs font-bold text-white hover:bg-teal-800 shadow-sm"
                >
                  Lưu vào Thư viện
                </button>
              </form>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <span>🧪</span> Kiểm tra thử quy tắc DVKT (Simulator)
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Thử nghiệm nhanh xem một mã dịch vụ với thời lượng cụ thể có vi phạm thời gian tối
                thiểu hoặc tối đa không.
              </p>
              <form onSubmit={handleRunServiceTest} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Mã dịch vụ cần thử</label>
                  <input
                    type="text"
                    required
                    value={testCode}
                    onChange={(e) => setTestCode(e.target.value)}
                    placeholder="Nhập mã dịch vụ..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Thời gian thực tế (phút)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={testDuration}
                    onChange={(e) => setTestDuration(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-slate-800 py-2.5 text-xs font-bold text-white hover:bg-slate-900 shadow-sm"
                >
                  Kiểm tra kết quả
                </button>
              </form>

              {testResult && (
                <div
                  className={`mt-4 rounded-2xl border p-4 text-xs ${
                    testResult.isWarning
                      ? "border-rose-300 bg-rose-50 text-rose-950"
                      : testResult.isExcluded
                        ? "border-amber-300 bg-amber-50 text-amber-950"
                        : "border-teal-300 bg-teal-50 text-teal-950"
                  }`}
                >
                  <div className="font-bold text-sm mb-1 flex items-center gap-2">
                    <span>{testResult.isWarning ? "⚠️" : testResult.isExcluded ? "🛡️" : "✅"}</span>
                    <span>
                      {testResult.isWarning
                        ? testResult.isUnderMin
                          ? "CẢNH BÁO: DƯỚI THỜI GIAN TỐI THIỂU"
                          : "CẢNH BÁO: VƯỢT THỜI GIAN TỐI ĐA"
                        : testResult.isExcluded
                          ? "ĐƯỢC LOẠI TRỪ HOÀN TOÀN"
                          : "ĐẠT YÊU CẦU THỜI LƯỢNG"}
                    </span>
                  </div>
                  <p className="leading-relaxed">{testResult.message}</p>
                </div>
              )}
            </div>
          </div>

          {/* Bảng danh sách DVKT */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
              <h3 className="font-bold text-slate-900">
                Danh sách dịch vụ trong thư viện ({filteredServices.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  placeholder="Tìm theo mã hoặc tên..."
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs focus:border-teal-500 focus:outline-none min-w-[200px]"
                />
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value as "all" | "excluded" | "custom")}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-700 bg-white focus:outline-none"
                >
                  <option value="all">Tất cả quy tắc</option>
                  <option value="excluded">Chỉ loại trừ</option>
                  <option value="custom">Chỉ có ngưỡng riêng</option>
                </select>
              </div>
            </div>

            {filteredServices.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                Không có dịch vụ nào phù hợp với tìm kiếm.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-bold">STT</th>
                      <th className="px-4 py-3 font-bold">Mã dịch vụ</th>
                      <th className="px-4 py-3 font-bold">Tên dịch vụ</th>
                      <th className="px-4 py-3 font-bold">Thời gian tối thiểu</th>
                      <th className="px-4 py-3 font-bold">Thời gian tối đa</th>
                      <th className="px-4 py-3 font-bold text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredServices.map((rule, idx) => {
                      const isEditing = editingServiceCode === rule.MA_DICH_VU;
                      return (
                        <tr
                          key={rule.MA_DICH_VU}
                          className={`border-t border-slate-100 ${
                            isEditing ? "bg-teal-50/60" : "hover:bg-slate-50"
                          }`}
                        >
                          <td className="px-4 py-3 font-mono text-slate-400">{idx + 1}</td>
                          <td className="px-4 py-3 font-mono font-bold text-teal-800">
                            {rule.MA_DICH_VU}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-800">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editServiceName}
                                onChange={(e) => setEditServiceName(e.target.value)}
                                className="w-full rounded-lg border border-teal-400 bg-white px-2 py-1 text-xs"
                              />
                            ) : (
                              rule.TEN_DICH_VU || (
                                <span className="text-slate-400 italic">(chưa có tên)</span>
                              )
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono">
                            {isEditing ? (
                              <input
                                type="number"
                                min="0"
                                value={editMinMinutes}
                                onChange={(e) => setEditMinMinutes(e.target.value)}
                                className="w-20 rounded-lg border border-teal-400 bg-white px-2 py-1 text-xs font-mono"
                                placeholder="≥ 1"
                              />
                            ) : (
                              <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                                ≥ {rule.minMinutes ?? 1} phút
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {isEditing ? (
                              <div className="flex items-center gap-2">
                                <select
                                  value={editServiceType}
                                  onChange={(e) =>
                                    setEditServiceType(e.target.value as "exclude" | "limit")
                                  }
                                  className="rounded-lg border border-teal-400 bg-white px-2 py-1 text-xs"
                                >
                                  <option value="limit">Ngưỡng tối đa</option>
                                  <option value="exclude">Loại trừ</option>
                                </select>
                                {editServiceType === "limit" && (
                                  <input
                                    type="number"
                                    min="1"
                                    value={editMaxMinutes}
                                    onChange={(e) => setEditMaxMinutes(e.target.value)}
                                    className="w-20 rounded-lg border border-teal-400 bg-white px-2 py-1 text-xs font-mono"
                                  />
                                )}
                              </div>
                            ) : rule.maxMinutes === null ? (
                              <span className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                                🛡️ Loại trừ cảnh báo
                              </span>
                            ) : (
                              <span className="inline-block rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-bold text-teal-800 font-mono">
                                ≤ {rule.maxMinutes} phút
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {isEditing ? (
                              <div className="flex justify-end gap-1.5">
                                <button
                                  onClick={saveServiceEdit}
                                  className="rounded-lg bg-teal-700 px-3 py-1 text-xs font-bold text-white hover:bg-teal-800"
                                >
                                  Lưu
                                </button>
                                <button
                                  onClick={() => setEditingServiceCode(null)}
                                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                                >
                                  Hủy
                                </button>
                              </div>
                            ) : (
                              <div className="flex justify-end gap-1.5">
                                <button
                                  onClick={() => {
                                    setEditingServiceCode(rule.MA_DICH_VU);
                                    setEditServiceName(rule.TEN_DICH_VU);
                                    setEditMinMinutes(String(rule.minMinutes ?? 1));
                                    setEditServiceType(
                                      rule.maxMinutes === null ? "exclude" : "limit",
                                    );
                                    setEditMaxMinutes(
                                      rule.maxMinutes === null ? "70" : String(rule.maxMinutes),
                                    );
                                  }}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  Sửa
                                </button>
                                <button
                                  onClick={() => onRemoveServiceRule(rule.MA_DICH_VU)}
                                  className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                                >
                                  Xóa
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {subTab === "drug" && (
        <>
          {/* Grid 2 cột: Thêm mới Thuốc & Simulator Thuốc */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <span>💊</span> Thêm thuốc loại trừ XML2
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Các thuốc có mã trong danh mục này sẽ không bị báo lỗi thiếu TT_THAU ở XML2.
              </p>
              <form onSubmit={handleAddDrugSubmit} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Mã thuốc (MA_THUOC) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newDrugCode}
                    onChange={(e) => setNewDrugCode(e.target.value)}
                    placeholder="VD: 40.123, TH001..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Tên thuốc / Hoạt chất
                  </label>
                  <input
                    type="text"
                    value={newDrugName}
                    onChange={(e) => setNewDrugName(e.target.value)}
                    placeholder="VD: Paracetamol 500mg, Kháng sinh..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-amber-600 py-2.5 text-xs font-bold text-white hover:bg-amber-700 shadow-sm"
                >
                  Thêm vào Danh mục Loại trừ Thuốc
                </button>
              </form>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <span>🧪</span> Kiểm tra thử mã thuốc (Simulator)
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Nhập mã thuốc để xem thuốc này đã được loại trừ khỏi cảnh báo TT_THAU XML2 chưa.
              </p>
              <form onSubmit={handleRunDrugTest} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Mã thuốc cần thử</label>
                  <input
                    type="text"
                    required
                    value={testDrugCode}
                    onChange={(e) => setTestDrugCode(e.target.value)}
                    placeholder="Nhập mã thuốc..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-slate-800 py-2.5 text-xs font-bold text-white hover:bg-slate-900 shadow-sm"
                >
                  Kiểm tra trạng thái loại trừ
                </button>
              </form>

              {testDrugResult && (
                <div
                  className={`mt-4 rounded-2xl border p-4 text-xs ${
                    testDrugResult.isExcluded
                      ? "border-amber-300 bg-amber-50 text-amber-950"
                      : "border-slate-300 bg-slate-50 text-slate-900"
                  }`}
                >
                  <div className="font-bold text-sm mb-1 flex items-center gap-2">
                    <span>{testDrugResult.isExcluded ? "🛡️" : "ℹ️"}</span>
                    <span>
                      {testDrugResult.isExcluded ? "THUỐC ĐÃ ĐƯỢC LOẠI TRỪ" : "THUỐC CHƯA LOẠI TRỪ"}
                    </span>
                  </div>
                  <p className="leading-relaxed">{testDrugResult.message}</p>
                </div>
              )}
            </div>
          </div>

          {/* Bảng danh sách Thuốc loại trừ */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
              <h3 className="font-bold text-slate-900">
                Danh sách thuốc loại trừ XML2 ({filteredDrugs.length})
              </h3>
              <input
                type="text"
                value={drugSearch}
                onChange={(e) => setDrugSearch(e.target.value)}
                placeholder="Tìm theo mã thuốc hoặc tên..."
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs focus:border-teal-500 focus:outline-none min-w-[240px]"
              />
            </div>

            {filteredDrugs.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                {drugRules.length === 0
                  ? "Danh mục thuốc loại trừ hiện đang trống. Bạn có thể thêm thuốc ở form trên hoặc bấm [Loại trừ thuốc] trong tab XML2."
                  : "Không tìm thấy mã thuốc nào phù hợp."}
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-bold">STT</th>
                      <th className="px-4 py-3 font-bold">Mã thuốc (MA_THUOC)</th>
                      <th className="px-4 py-3 font-bold">Tên thuốc / Hoạt chất</th>
                      <th className="px-4 py-3 font-bold">Trạng thái XML2</th>
                      <th className="px-4 py-3 font-bold text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDrugs.map((rule, idx) => {
                      const isEditing = editingDrugCode === rule.MA_THUOC;
                      return (
                        <tr
                          key={rule.MA_THUOC}
                          className={`border-t border-slate-100 ${
                            isEditing ? "bg-amber-50/60" : "hover:bg-slate-50"
                          }`}
                        >
                          <td className="px-4 py-3 font-mono text-slate-400">{idx + 1}</td>
                          <td className="px-4 py-3 font-mono font-bold text-amber-900">
                            {rule.MA_THUOC}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-800">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editDrugName}
                                onChange={(e) => setEditDrugName(e.target.value)}
                                className="w-full rounded-lg border border-amber-400 bg-white px-2 py-1 text-xs"
                              />
                            ) : (
                              rule.TEN_THUOC || (
                                <span className="text-slate-400 italic">(chưa có tên)</span>
                              )
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                              🛡️ Loại trừ cảnh báo TT_THAU
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {isEditing ? (
                              <div className="flex justify-end gap-1.5">
                                <button
                                  onClick={saveDrugEdit}
                                  className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-bold text-white hover:bg-amber-700"
                                >
                                  Lưu
                                </button>
                                <button
                                  onClick={() => setEditingDrugCode(null)}
                                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                                >
                                  Hủy
                                </button>
                              </div>
                            ) : (
                              <div className="flex justify-end gap-1.5">
                                <button
                                  onClick={() => {
                                    setEditingDrugCode(rule.MA_THUOC);
                                    setEditDrugName(rule.TEN_THUOC);
                                  }}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  Sửa
                                </button>
                                <button
                                  onClick={() => onRemoveDrugRule(rule.MA_THUOC)}
                                  className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                                >
                                  Xóa
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {subTab === "machine" && (
        <>
          {/* Grid 2 cột: Thêm mới DVKT bắt buộc mã máy & Simulator kiểm tra mã máy */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <span>➕</span> Thêm DVKT bắt buộc gửi kèm mã máy
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Các dịch vụ trong danh mục này bắt buộc phải gửi kèm cột 44 <code>MA_MAY</code>{" "}
                trong XML3 theo cấu trúc chuẩn <code>XX.3[xxx].Z</code>.
              </p>
              <form onSubmit={handleAddMachineSubmit} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Mã DVKT (MA_DICH_VU) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newMachineCode}
                    onChange={(e) => setNewMachineCode(e.target.value)}
                    placeholder="VD: 01.0021.0001, 18.0034.0002..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Tên dịch vụ kỹ thuật
                  </label>
                  <input
                    type="text"
                    value={newMachineName}
                    onChange={(e) => setNewMachineName(e.target.value)}
                    placeholder="VD: Tổng phân tích tế bào máu, Chụp X-quang tim phổi thẳng..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-[11px] text-indigo-900">
                  <div className="font-bold mb-0.5">📌 Lưu ý quy tắc kiểm tra:</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                    <li>
                      Nếu cột MA_MAY bị rỗng/khoảng trắng: Báo cảnh báo bắt buộc gửi kèm mã máy.
                    </li>
                    <li>
                      Nếu cột MA_MAY có điền: Bắt buộc tuân thủ nguyên tắc <code>XX.3[xxx].Z</code>{" "}
                      (ví dụ: <code>HH.3[vaynganhang].SN123</code>).
                    </li>
                  </ul>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 shadow-sm"
                >
                  Thêm vào Danh mục Bắt buộc Mã máy
                </button>
              </form>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <span>🔬</span> Kiểm tra thử mã máy (Simulator)
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Kiểm tra đối chiếu mã DVKT và định dạng chuỗi mã máy theo nguyên tắc{" "}
                <code>XX.3[xxx].Z</code>.
              </p>
              <form onSubmit={handleRunMachineTest} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Mã DVKT cần thử (Cột 3 XML3)
                  </label>
                  <input
                    type="text"
                    required
                    value={testMachineServiceCode}
                    onChange={(e) => setTestMachineServiceCode(e.target.value)}
                    placeholder="VD: 01.0021.0001"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Giá trị MA_MAY (Cột 44 XML3)
                  </label>
                  <input
                    type="text"
                    value={testMaMayValue}
                    onChange={(e) => setTestMaMayValue(e.target.value)}
                    placeholder="VD: HH.3[vaynganhang].SN12345 (hoặc để trống để thử)"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Cấu trúc: <code>[Mã nhóm].[3[nguồn]].[Serial/Mã máy]</code> (ngăn cách bằng{" "}
                    <code>;</code> nếu nhiều máy).
                  </p>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-slate-800 py-2.5 text-xs font-bold text-white hover:bg-slate-900 shadow-sm"
                >
                  Chạy thử nghiệm kiểm tra
                </button>
              </form>

              {testMachineResult && (
                <div
                  className={`mt-4 rounded-2xl border p-4 text-xs ${
                    testMachineResult.hasWarning
                      ? "border-rose-300 bg-rose-50 text-rose-950"
                      : "border-emerald-300 bg-emerald-50 text-emerald-950"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="font-bold text-sm flex items-center gap-1.5">
                      <span>{testMachineResult.hasWarning ? "⚠️" : "✅"}</span>
                      <span>{testMachineResult.warningMessage}</span>
                    </span>
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        testMachineResult.isMandatory
                          ? "bg-indigo-100 text-indigo-800"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {testMachineResult.isMandatory ? "Bắt buộc mã máy" : "Không bắt buộc"}
                    </span>
                  </div>
                  <p className="leading-relaxed opacity-90">{testMachineResult.details}</p>
                </div>
              )}
            </div>
          </div>

          {/* Bảng danh sách DVKT bắt buộc mã máy */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-bold text-slate-900">
                  Danh mục DVKT bắt buộc gửi kèm mã máy (
                  {filteredMachines.length.toLocaleString("vi-VN")} dịch vụ)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {filteredMachines.length !== machineRules.length &&
                    `Đang lọc ${filteredMachines.length.toLocaleString("vi-VN")} / ${machineRules.length.toLocaleString("vi-VN")} dịch vụ • `}
                  Trang {machinePage} / {totalMachinePages} (50 dịch vụ / trang)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={machineSearch}
                  onChange={(e) => {
                    setMachineSearch(e.target.value);
                    setMachinePage(1);
                  }}
                  placeholder="Tìm mã DVKT hoặc tên dịch vụ..."
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none min-w-[240px]"
                />
                <button
                  type="button"
                  onClick={onResetMachineRules}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 shadow-sm"
                  title="Khôi phục danh mục 3,471 DVKT chuẩn ban đầu"
                >
                  Khôi phục gốc
                </button>
              </div>
            </div>

            {filteredMachines.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                {machineRules.length === 0
                  ? "Danh mục bắt buộc mã máy hiện đang trống. Bấm [Khôi phục gốc] để nạp lại 3,471 DVKT ban đầu."
                  : "Không tìm thấy DVKT nào khớp với từ khóa tìm kiếm."}
              </div>
            ) : (
              <>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-bold">STT</th>
                        <th className="px-4 py-3 font-bold">Mã DVKT (MA_DICH_VU)</th>
                        <th className="px-4 py-3 font-bold">Tên dịch vụ kỹ thuật</th>
                        <th className="px-4 py-3 font-bold">Quy tắc mã máy</th>
                        <th className="px-4 py-3 font-bold text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedMachines.map((rule, idx) => {
                        const isEditing = editingMachineCode === rule.code;
                        const absoluteIndex = (machinePage - 1) * MACHINE_PAGE_SIZE + idx + 1;
                        return (
                          <tr
                            key={rule.code}
                            className={`border-t border-slate-100 ${
                              isEditing ? "bg-indigo-50/60" : "hover:bg-slate-50"
                            }`}
                          >
                            <td className="px-4 py-3 font-mono text-slate-400">{absoluteIndex}</td>
                            <td className="px-4 py-3 font-mono font-bold text-indigo-900">
                              {rule.code}
                            </td>
                            <td className="px-4 py-3 font-semibold text-slate-800">
                              {isEditing ? (
                                <input
                                  type="text"
                                  value={editMachineName}
                                  onChange={(e) => setEditMachineName(e.target.value)}
                                  className="w-full rounded-lg border border-indigo-400 bg-white px-2 py-1 text-xs"
                                />
                              ) : (
                                rule.name || (
                                  <span className="text-slate-400 italic">(chưa có tên)</span>
                                )
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span className="inline-block rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800">
                                🔬 Bắt buộc MA_MAY chuẩn XX.3[xxx].Z
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              {isEditing ? (
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    onClick={saveMachineEdit}
                                    className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-bold text-white hover:bg-indigo-700"
                                  >
                                    Lưu
                                  </button>
                                  <button
                                    onClick={() => setEditingMachineCode(null)}
                                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                                  >
                                    Hủy
                                  </button>
                                </div>
                              ) : (
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    onClick={() => {
                                      setEditingMachineCode(rule.code);
                                      setEditMachineName(rule.name);
                                    }}
                                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                  >
                                    Sửa
                                  </button>
                                  <button
                                    onClick={() => onRemoveMachineRule(rule.code)}
                                    className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                                  >
                                    Xóa
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Phân trang */}
                {totalMachinePages > 1 && (
                  <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600">
                    <div>
                      Hiển thị <b>{(machinePage - 1) * MACHINE_PAGE_SIZE + 1}</b> -{" "}
                      <b>{Math.min(machinePage * MACHINE_PAGE_SIZE, filteredMachines.length)}</b>{" "}
                      trong tổng số <b>{filteredMachines.length.toLocaleString("vi-VN")}</b> DVKT
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={machinePage <= 1}
                        onClick={() => setMachinePage(1)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
                      >
                        Đầu
                      </button>
                      <button
                        type="button"
                        disabled={machinePage <= 1}
                        onClick={() => setMachinePage((p) => Math.max(1, p - 1))}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
                      >
                        Trước
                      </button>
                      <span className="px-2 font-bold text-slate-800">
                        {machinePage} / {totalMachinePages}
                      </span>
                      <button
                        type="button"
                        disabled={machinePage >= totalMachinePages}
                        onClick={() => setMachinePage((p) => Math.min(totalMachinePages, p + 1))}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
                      >
                        Sau
                      </button>
                      <button
                        type="button"
                        disabled={machinePage >= totalMachinePages}
                        onClick={() => setMachinePage(totalMachinePages)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
                      >
                        Cuối
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}

      {subTab === "tt12" && (
        <div className="mt-6">
          <Tt12LibraryView onRefreshXmlAudit={onRefreshXmlAudit} />
        </div>
      )}

      {subTab === "icd9" && (
        <div className="mt-6">
          <Icd9LibraryView onRefreshXmlAudit={onRefreshXmlAudit} />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// SETTINGS, TELEGRAM & BACKUP VIEW
// ---------------------------------------------------------------------------
function SettingsBackupView({
  telegramConfig,
  columnsConfig,
  backupStats,
  onSaveTelegramConfig,
  onTestTelegram,
  onResetColumnsForTab,
  onResetAllColumns,
  onExportLibraryBackup,
  onExportFullBackup,
  onSendTelegramBackup,
  onSendTelegramReport,
  hasAnalysis,
  onRestoreBackup,
  onResetAllDefaults,
  onOpenColorModal,
}: {
  telegramConfig: TelegramConfig;
  columnsConfig: AllTabsColumnConfig;
  backupStats?: {
    serviceCount: number;
    drugCount: number;
    machineCount: number;
    tt12UnitCount: number;
    icd9Count: number;
    planCount: number;
  };
  onSaveTelegramConfig: (cfg: TelegramConfig) => void;
  onTestTelegram: (
    token: string,
    chatId: string,
    apiHost?: string,
  ) => Promise<{ ok: boolean; description?: string }>;
  onResetColumnsForTab: (tab: AlertTab) => void;
  onResetAllColumns: () => void;
  onExportLibraryBackup: () => void;
  onExportFullBackup: (sections?: BackupSectionKey[]) => void;
  onSendTelegramBackup: (
    type: "library" | "full" | "partial",
    sections?: BackupSectionKey[],
  ) => void;
  onSendTelegramReport: () => void;
  hasAnalysis: boolean;
  onRestoreBackup: (
    parsed: ParsedBackupResult,
    selectedSections?: BackupSectionKey[],
    restoreMode?: "overwrite" | "merge",
  ) => void | Promise<void>;
  onResetAllDefaults: () => void;
  onOpenColorModal?: () => void;
}) {
  const [botToken, setBotToken] = useState(telegramConfig.botToken);
  const [chatId, setChatId] = useState(telegramConfig.chatId);
  const [apiHost, setApiHost] = useState(telegramConfig.apiHost || "https://api.telegram.org");
  const [enabled, setEnabled] = useState(telegramConfig.enabled);
  const [autoSend, setAutoSend] = useState(telegramConfig.autoSendOnAnalysis);
  const [isTesting, setIsTesting] = useState(false);
  const [restoreNotice, setRestoreNotice] = useState("");
  const [selectedBackupSections, setSelectedBackupSections] = useState<BackupSectionKey[]>([
    ...ALL_BACKUP_SECTIONS,
  ]);
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    parsed: ParsedBackupResult;
    selectedSections: BackupSectionKey[];
    restoreMode: "overwrite" | "merge";
  } | null>(null);

  const handleSaveTelegram = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveTelegramConfig({
      botToken: botToken.trim(),
      chatId: chatId.trim(),
      apiHost: apiHost.trim() || "https://api.telegram.org",
      enabled,
      autoSendOnAnalysis: autoSend,
    });
  };

  const handleTest = async () => {
    setIsTesting(true);
    try {
      await onTestTelegram(botToken, chatId, apiHost);
    } finally {
      setIsTesting(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      setPendingRestore({
        fileName: file.name,
        parsed,
        selectedSections: [...parsed.availableSections],
        restoreMode: "overwrite",
      });
      setRestoreNotice(
        `📂 Đã đọc file [${file.name}]. Vui lòng chọn các phần muốn khôi phục bên dưới rồi bấm "Xác nhận Khôi phục".`,
      );
    } catch (err) {
      setPendingRestore(null);
      setRestoreNotice(
        `❌ Lỗi khi đọc file backup: ${err instanceof Error ? err.message : "Định dạng không hợp lệ"}`,
      );
    }
    e.target.value = "";
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || pendingRestore.selectedSections.length === 0) return;
    await onRestoreBackup(
      pendingRestore.parsed,
      pendingRestore.selectedSections,
      pendingRestore.restoreMode,
    );
    setRestoreNotice(
      `✅ Đã khôi phục thành công ${pendingRestore.selectedSections.length} phần dữ liệu từ file [${pendingRestore.fileName}] (${pendingRestore.restoreMode === "merge" ? "Gộp" : "Ghi đè"}).`,
    );
    setPendingRestore(null);
  };

  const toggleBackupSection = (sec: BackupSectionKey) => {
    setSelectedBackupSections((prev) =>
      prev.includes(sec) ? prev.filter((x) => x !== sec) : [...prev, sec],
    );
  };

  const BACKUP_SECTION_META: {
    key: BackupSectionKey;
    label: string;
    desc: string;
  }[] = [
    {
      key: "library",
      label: "Thư viện DVKT, Thuốc & Mã máy",
      desc: backupStats
        ? `${backupStats.serviceCount} DVKT · ${backupStats.drugCount} thuốc loại trừ · ${backupStats.machineCount.toLocaleString("vi-VN")} mã máy`
        : "Quy tắc thời lượng DVKT, thuốc loại trừ XML2, DVKT bắt buộc mã máy",
    },
    {
      key: "tt12",
      label: "Danh mục 6 bảng Thông tư 12",
      desc: backupStats
        ? `${backupStats.tt12UnitCount} Cơ sở KCB (kèm thứ tự sắp xếp, đơn vị ưu tiên & khoa loại trừ)`
        : "Toàn bộ 6 bảng của các CSKCB, thứ tự sắp xếp & đơn vị ưu tiên",
    },
    {
      key: "icd9",
      label: "Danh mục ánh xạ ICD-9-CM (QĐ 1184)",
      desc: backupStats
        ? `${backupStats.icd9Count.toLocaleString("vi-VN")} DVKT ánh xạ ICD-9-CM`
        : "Danh mục chuyển đổi MA_PTTT_QT",
    },
    {
      key: "correctionPlan",
      label: "Kế hoạch chỉnh sửa tự động",
      desc: backupStats
        ? `${backupStats.planCount} mục chỉnh sửa đang lưu`
        : "Danh sách các mục đã chỉnh sửa chờ xuất sang Extension",
    },
    {
      key: "auditConfig",
      label: "Cấu hình kiểm tra, Màu sắc, Cột & Giao diện",
      desc: "Mã nhóm, trùng khoảng TG, ngưỡng ngày giường, màu cảnh báo, bảng cột, theme/font",
    },
    {
      key: "telegram",
      label: "Cấu hình Telegram Bot",
      desc: "Bot Token, Chat ID, API Host và tùy chọn tự động gửi",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-teal-100 bg-white p-6 shadow-sm md:p-8">
        <div className="text-xs font-black uppercase tracking-wider text-teal-700">
          Cài đặt & Tích hợp
        </div>
        <h2 className="mt-1 text-2xl font-black text-slate-900">
          Cấu hình Telegram, Tùy chỉnh cột & Sao lưu
        </h2>
        <p className="mt-1 text-sm text-slate-500 max-w-3xl">
          Tùy chỉnh kết nối gửi báo cáo trực tiếp về kênh Telegram của bạn, quản lý kích thước cột
          từng bảng và xuất/nhập file sao lưu toàn trang.
        </p>
      </div>

      {/* Cấu hình Telegram */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="grid h-10 w-10 place-content-center rounded-2xl bg-[#229ED9]/10 text-xl text-[#229ED9]">
            ✈️
          </div>
          <div>
            <h3 className="font-bold text-slate-900">Cấu hình Bot Telegram</h3>
            <p className="text-xs text-slate-500">
              Gửi trực tiếp báo cáo Excel và file backup về Telegram cá nhân hoặc Group giám định.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveTelegram} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Bot Token</label>
              <input
                type="text"
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                placeholder="VD: 123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-teal-500 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Lấy từ <b>@BotFather</b> trên Telegram
              </p>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Chat ID / Channel ID</label>
              <input
                type="text"
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="VD: 987654321 hoặc -100123456789..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-teal-500 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Lấy qua <b>@userinfobot</b> hoặc <b>@getidsbot</b>
              </p>
            </div>
            <div className="md:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">
                API Endpoint / Reverse Proxy Telegram (Tùy chọn)
              </label>
              <input
                type="text"
                value={apiHost}
                onChange={(e) => setApiHost(e.target.value)}
                placeholder="https://api.telegram.org"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-teal-500 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Mặc định: <b>https://api.telegram.org</b>. Nếu gặp lỗi <i>Failed to fetch</i> do
                mạng bệnh viện/nhà mạng VN chặn Telegram, bạn có thể bật VPN/WARP 1.1.1.1 hoặc nhập
                URL Cloudflare Worker / Reverse Proxy.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-2">
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="accent-teal-700 h-4 w-4"
              />
              <span>Bật tính năng gửi Telegram</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={autoSend}
                onChange={(e) => setAutoSend(e.target.checked)}
                className="accent-teal-700 h-4 w-4"
              />
              <span>Tự động gửi báo cáo Excel khi phân tích xong</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
            <button
              type="submit"
              className="rounded-xl bg-teal-700 px-5 py-2 text-xs font-bold text-white hover:bg-teal-800 shadow-sm"
            >
              Lưu cấu hình Telegram
            </button>
            <button
              type="button"
              disabled={isTesting || !botToken || !chatId}
              onClick={handleTest}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              {isTesting ? "Đang gửi thử..." : "🔔 Gửi tin nhắn kiểm tra kết nối"}
            </button>
            {hasAnalysis && (
              <button
                type="button"
                onClick={onSendTelegramReport}
                className="rounded-xl bg-[#229ED9] px-4 py-2 text-xs font-bold text-white hover:bg-[#1e8ec3] shadow-sm"
              >
                📊 Gửi Báo cáo Excel hiện tại
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Quản lý Cột các tab */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="grid h-10 w-10 place-content-center rounded-2xl bg-teal-50 text-xl text-teal-700">
            📐
          </div>
          <div>
            <h3 className="font-bold text-slate-900">
              Quản lý Cột hiển thị (XML1, XML2, XML3, XML4)
            </h3>
            <p className="text-xs text-slate-500">
              Khôi phục nhanh kích thước hoặc danh sách cột cho từng bảng hoặc toàn bộ ứng dụng.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {(["XML1", "XML2", "XML3", "XML4"] as AlertTab[]).map((tab) => {
            const visibleCount = TAB_COLUMNS[tab].filter(
              (c) => columnsConfig[tab]?.visible[c.key] !== false,
            ).length;
            return (
              <div
                key={tab}
                className="rounded-2xl border border-slate-100 bg-slate-50 p-4 flex flex-col justify-between"
              >
                <div>
                  <div className="font-bold text-slate-800 text-sm">{tab}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Hiển thị:{" "}
                    <b>
                      {visibleCount}/{TAB_COLUMNS[tab].length}
                    </b>{" "}
                    cột
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onResetColumnsForTab(tab)}
                  className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100 text-left text-[11px]"
                >
                  ↺ Đặt lại cột {tab}
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={onResetAllColumns}
            className="rounded-xl border border-teal-300 bg-teal-50 px-4 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100"
          >
            ↺ Đặt lại toàn bộ cột 4 tab về mặc định
          </button>
        </div>
      </div>

      {/* Tùy chỉnh màu sắc cảnh báo */}
      <div className="rounded-3xl border border-purple-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-content-center rounded-2xl bg-purple-100 text-xl text-purple-700">
              🎨
            </div>
            <div>
              <h3 className="font-bold text-slate-900">Màu sắc cảnh báo & Giao diện báo cáo</h3>
              <p className="text-xs text-slate-500">
                Tự do tùy chỉnh mã màu viền, màu nền và màu chữ cho từng loại lỗi XML3, XML1, XML2,
                XML4.
              </p>
            </div>
          </div>
          {onOpenColorModal && (
            <button
              type="button"
              onClick={onOpenColorModal}
              className="rounded-xl border border-purple-300 bg-purple-50 px-4 py-2.5 text-xs font-bold text-purple-800 hover:bg-purple-100 shadow-sm transition flex items-center gap-2"
            >
              <span>🎨 Mở bảng đổi màu cảnh báo</span>
            </button>
          )}
        </div>
      </div>

      {/* Sao lưu và Khôi phục */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Sao lưu */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-content-center rounded-2xl bg-amber-50 text-xl text-amber-700">
              💾
            </div>
            <div>
              <h3 className="font-bold text-slate-900">Tạo File Sao Lưu (Backup)</h3>
              <p className="text-xs text-slate-500">
                Xuất file JSON lưu trữ dự phòng hoặc chia sẻ cấu hình sang máy khác.
              </p>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-teal-950 text-xs">
                    Sao lưu Toàn bộ hoặc Tùy chọn từng phần
                  </div>
                  <div className="text-[11px] text-teal-800">
                    Chọn từng hạng mục dữ liệu muốn sao lưu ra file JSON
                  </div>
                </div>
                <div className="flex gap-2 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setSelectedBackupSections([...ALL_BACKUP_SECTIONS])}
                    className="text-teal-700 hover:underline cursor-pointer"
                  >
                    Chọn tất cả
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => setSelectedBackupSections([])}
                    className="text-slate-500 hover:underline cursor-pointer"
                  >
                    Bỏ chọn
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {BACKUP_SECTION_META.map((sec) => {
                  const checked = selectedBackupSections.includes(sec.key);
                  return (
                    <label
                      key={sec.key}
                      className={`flex items-start gap-2 rounded-xl border p-2.5 cursor-pointer transition text-xs ${
                        checked
                          ? "border-teal-500 bg-white shadow-2xs"
                          : "border-slate-200 bg-slate-50/80 opacity-75"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleBackupSection(sec.key)}
                        className="mt-0.5 h-3.5 w-3.5 rounded accent-teal-700 cursor-pointer"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 leading-tight">{sec.label}</div>
                        <div className="text-[10.5px] text-slate-500 mt-0.5 leading-snug">
                          {sec.desc}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={selectedBackupSections.length === 0}
                  onClick={() => onExportFullBackup(selectedBackupSections)}
                  className="rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-40 disabled:cursor-not-allowed shadow-sm cursor-pointer"
                >
                  💾 Tải JSON ({selectedBackupSections.length}/{ALL_BACKUP_SECTIONS.length} phần)
                </button>
                <button
                  type="button"
                  onClick={() => onExportFullBackup([...ALL_BACKUP_SECTIONS])}
                  className="rounded-lg border border-teal-700 bg-white px-3 py-2 text-xs font-bold text-teal-800 hover:bg-teal-50 cursor-pointer"
                >
                  📦 Backup Toàn Bộ (Tất cả)
                </button>
                {botToken && chatId && (
                  <button
                    type="button"
                    disabled={selectedBackupSections.length === 0}
                    onClick={() =>
                      onSendTelegramBackup(
                        selectedBackupSections.length === ALL_BACKUP_SECTIONS.length
                          ? "full"
                          : "partial",
                        selectedBackupSections,
                      )
                    }
                    className="rounded-lg bg-[#229ED9] px-3 py-2 text-xs font-bold text-white hover:bg-[#1e8ec3] disabled:opacity-40 cursor-pointer"
                    title="Gửi file backup đã chọn qua Telegram"
                  >
                    ✈️ Gửi Telegram
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="font-bold text-slate-800 text-xs">
                  Backup nhanh Thư viện (DVKT, Thuốc & Mã máy)
                </div>
                <div className="text-[11px] text-slate-500">
                  Chỉ xuất file JSON riêng cho quy tắc thời lượng DVKT, thuốc loại trừ & mã máy
                </div>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={onExportLibraryBackup}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 shadow-2xs cursor-pointer"
                >
                  Tải JSON
                </button>
                {botToken && chatId && (
                  <button
                    type="button"
                    onClick={() => onSendTelegramBackup("library")}
                    className="rounded-lg bg-[#229ED9] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#1e8ec3] cursor-pointer"
                    title="Gửi file backup thư viện qua Telegram"
                  >
                    Telegram
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Khôi phục */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-content-center rounded-2xl bg-teal-50 text-xl text-teal-700">
              📥
            </div>
            <div>
              <h3 className="font-bold text-slate-900">Khôi phục từ File (Restore)</h3>
              <p className="text-xs text-slate-500">
                Nạp file backup JSON toàn bộ hoặc từng phần; cho phép chọn phần khôi phục và chế độ
                Ghi đè / Gộp.
              </p>
            </div>
          </div>

          <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-center transition hover:border-teal-500 hover:bg-teal-50">
            <span className="text-2xl">📁</span>
            <span className="mt-1 text-xs font-bold text-teal-800">
              Bấm để chọn file backup (.json)
            </span>
            <span className="mt-0.5 text-[11px] text-slate-400">
              Hỗ trợ file backup toàn bộ, từng phần, thư viện cũ và cấu hình trang
            </span>
            <input type="file" accept=".json" className="hidden" onChange={handleFileUpload} />
          </label>

          {pendingRestore && (
            <div className="rounded-2xl border border-teal-300 bg-teal-50/60 p-4 space-y-3 text-xs animate-in fade-in">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-black text-teal-950">
                  📋 Xem trước file: <span className="font-mono">{pendingRestore.fileName}</span>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-bold">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="radio"
                      name="restore-mode"
                      checked={pendingRestore.restoreMode === "overwrite"}
                      onChange={() =>
                        setPendingRestore((prev) =>
                          prev ? { ...prev, restoreMode: "overwrite" } : null,
                        )
                      }
                    />
                    Ghi đè
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="radio"
                      name="restore-mode"
                      checked={pendingRestore.restoreMode === "merge"}
                      onChange={() =>
                        setPendingRestore((prev) =>
                          prev ? { ...prev, restoreMode: "merge" } : null,
                        )
                      }
                    />
                    Gộp (Merge)
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {pendingRestore.parsed.availableSections.map((sec) => {
                  const checked = pendingRestore.selectedSections.includes(sec);
                  const labelMap: Record<BackupSectionKey, string> = {
                    library: `Thư viện (${pendingRestore.parsed.serviceRules.length} DV, ${pendingRestore.parsed.drugRules.length} thuốc, ${pendingRestore.parsed.machineRules?.length || 0} mã máy)`,
                    tt12: `Danh mục 6 bảng TT12 (${Object.keys(pendingRestore.parsed.tt12Catalogs || {}).length} CSKCB)`,
                    icd9: `Danh mục ICD-9-CM (${pendingRestore.parsed.icd9Services?.length || 0} mã)`,
                    correctionPlan: `Kế hoạch sửa (${pendingRestore.parsed.correctionPlan?.length || 0} mục)`,
                    auditConfig: "Cấu hình kiểm tra, Màu sắc, Cột & Giao diện",
                    telegram: "Cấu hình Telegram Bot",
                  };
                  return (
                    <label
                      key={sec}
                      className={`flex items-center gap-2 rounded-xl border p-2 cursor-pointer ${
                        checked
                          ? "border-teal-500 bg-white font-bold"
                          : "border-slate-200 bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setPendingRestore((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  selectedSections: prev.selectedSections.includes(sec)
                                    ? prev.selectedSections.filter((x) => x !== sec)
                                    : [...prev.selectedSections, sec],
                                }
                              : null,
                          )
                        }
                        className="h-3.5 w-3.5 accent-teal-700"
                      />
                      <span className="text-[11px] text-slate-800">{labelMap[sec]}</span>
                    </label>
                  );
                })}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPendingRestore(null)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={pendingRestore.selectedSections.length === 0}
                  onClick={handleConfirmRestore}
                  className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-40 cursor-pointer"
                >
                  ✓ Xác nhận Khôi phục ({pendingRestore.selectedSections.length} phần)
                </button>
              </div>
            </div>
          )}

          {restoreNotice && (
            <div className="rounded-xl bg-slate-100 p-3 text-xs text-slate-800 font-medium">
              {restoreNotice}
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 flex justify-between items-center">
            <span className="text-[11px] text-slate-400">Cài đặt mặc định hệ thống</span>
            <button
              type="button"
              onClick={onResetAllDefaults}
              className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
            >
              Đặt lại tất cả về mặc định
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// GUIDE, ABOUT, SUPPORT VIEWS
// ---------------------------------------------------------------------------
function GuideView() {
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageTitle
        eyebrow="Hướng dẫn sử dụng"
        title="Kiểm tra thời gian XML3, Thông tin thầu TT_THAU & Import Excel thư viện"
        description="Quy trình kiểm tra chênh lệch thời gian NGAY_KQ - NGAY_TH_YL (tối thiểu & tối đa), TT_THAU trên XML2 và XML3, hỗ trợ nhập file Excel danh mục và tùy chỉnh cột."
      />
      <section className="grid gap-4 md:grid-cols-3">
        <GuideCard
          number="01"
          title="Chọn file XML"
          text="Chọn một hoặc nhiều file XML hồ sơ có các FILEHOSO (XML1, XML2, XML3, XML4) được mã hóa Base64."
        />
        <GuideCard
          number="02"
          title="Phân tích dữ liệu"
          text="Bấm Phân tích XML. Công cụ tự giải mã NOIDUNGFILE, liên kết thông tin bệnh nhân và kiểm tra toàn bộ quy tắc."
        />
        <GuideCard
          number="03"
          title="Tùy chỉnh & Báo cáo"
          text="Tùy biến cột hiển thị, thêm dịch vụ/thuốc loại trừ, kéo thả độ rộng cột và gửi báo cáo qua Telegram hoặc xuất Excel."
        />
      </section>
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="font-bold text-slate-900">Các trường và quy tắc chính</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-3">Trường</th>
                <th className="px-3 py-3">Bảng</th>
                <th className="px-3 py-3">Quy tắc kiểm tra</th>
              </tr>
            </thead>
            <tbody>
              {[
                [
                  "TT_THAU",
                  "XML2 (cột 15)",
                  "Bắt buộc không được để rỗng (trừ các mã thuốc được thêm vào danh mục loại trừ). Cảnh báo: 'XML2. Chi tiết thứ xxx: Thiếu thông tin TT_THAU'",
                ],
                [
                  "TT_THAU",
                  "XML3 (cột 19)",
                  "Khi MA_NHOM = 10 hoặc 11 (VTYT), bắt buộc không được để rỗng. Cảnh báo: 'XML3: TT_THAU không được để trống khi mã nhóm bằng 10 hoặc 11'",
                ],
                [
                  "MA_NHOM",
                  "XML3 (cột 6)",
                  "Mã nhóm dùng để lọc cảnh báo thời lượng; có đủ 18 mã. Nhóm 2, 3, 8, 18 mặc định kiểm tra thời lượng.",
                ],
                [
                  "NGAY_TH_YL, NGAY_KQ",
                  "XML3 (cột 38, 39)",
                  "Thời lượng = NGAY_KQ - NGAY_TH_YL. Cảnh báo khi <= 0 phút (hoặc dưới thời gian tối thiểu), hoặc > 70 phút (hoặc vượt thời gian tối đa).",
                ],
                [
                  "NGAY_YL, NGAY_TH_YL, NGAY_KQ",
                  "XML3",
                  "Kiểm tra trình tự logic (YL ≤ TH_YL ≤ KQ) và cảnh báo trùng mốc thời gian.",
                ],
                [
                  "SO_CCCD",
                  "XML1",
                  "Định dạng đủ 12 chữ số (cảnh báo khi trường CCCD có độ dài dưới 12 ký tự hoặc sai định dạng).",
                ],
                [
                  "MA_BENH, CHAN_DOAN_RV",
                  "XML1–XML15",
                  "Cảnh báo mã bệnh không được thanh toán BHYT: Z00.0 (khám sức khỏe) và Z30.1 (đặt dụng cụ tránh thai - KHHGĐ theo Khoản 10 Điều 23 Luật BHYT).",
                ],
                [
                  "MA_MAY, NGAY_TH_YL",
                  "XML3",
                  "Cảnh báo DVKT trùng thời gian thực hiện y lệnh cho một hoặc nhiều người bệnh trên cùng mã máy (cùng thời điểm NGAY_TH_YL).",
                ],
                ["KET_LUAN", "XML4", "Bắt buộc có KET_LUAN khi XML3 có MA_NHOM = 2 (CĐHA)."],
                [
                  "Trùng khoảng TG",
                  "XML3",
                  "Kiểm tra các DVKT của cùng người bệnh có khoảng thời gian thực hiện [NGAY_TH_YL, NGAY_KQ] giao nhau (> 0 phút).",
                ],
                [
                  "Ngày giường > 1",
                  "XML3 (Nhóm 14, 15)",
                  "Cảnh báo trùng ngày giường cùng người bệnh theo ngưỡng giao thoa cấu hình (mặc định 60 phút; giao thoa dưới ngưỡng sẽ không cảnh báo).",
                ],
                [
                  "MA_PTTT_QT (ICD-9)",
                  "XML1 & XML3",
                  "Rà soát và gợi ý mã ICD-9-CM Volume 3 (Quyết định 1184/QĐ-BYT ngày 25/04/2026). Mặc định chỉ áp dụng cho nhóm Phẫu thuật (8) & Thủ thuật (18).",
                ],
                [
                  "MA_DOITUONG_KCB",
                  "XML1 & XML14",
                  "Đối chiếu 1.15 / 1.16 (Phụ lục II TT 01/2025), 1.7 (NGAY_SINH trùng ngày NGAY_VAO) và đồng bộ chéo với XML14 (Giấy hẹn khám QĐ 3176).",
                ],
                [
                  "Kế hoạch sửa & NGAY_TH_YL gốc",
                  "XML3 & Extension",
                  "Đối chiếu chính xác từng lần thực hiện dịch vụ theo STT và NGAY_TH_YL gốc (trước chỉnh sửa) để không đánh dấu nhầm hay sửa nhầm các dòng cùng mã dịch vụ.",
                ],
              ].map(([field, position, role]) => (
                <tr key={`${field}-${position}`} className="border-t border-slate-100">
                  <td className="px-3 py-3 font-mono font-semibold text-teal-700">{field}</td>
                  <td className="px-3 py-3 font-medium text-slate-800">{position}</td>
                  <td className="px-3 py-3 text-slate-600">{role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function GuideCard({ number, title, text }: { number: string; title: string; text: string }) {
  return (
    <div className="rounded-3xl border border-teal-100 bg-white p-5 shadow-sm">
      <div className="text-3xl font-black text-teal-200">{number}</div>
      <h2 className="mt-3 font-bold text-slate-900">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-slate-500">{text}</p>
    </div>
  );
}

function PageTitle({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-6">
      <div className="text-xs font-black uppercase tracking-[0.18em] text-teal-700">{eyebrow}</div>
      <h2 className="mt-2 text-2xl font-black tracking-tight text-slate-900 md:text-3xl">
        {title}
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">{description}</p>
    </div>
  );
}

function AboutView() {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageTitle
        eyebrow="Thông tin ứng dụng"
        title={APP_META.name}
        description="Công cụ rà soát thời lượng dịch vụ kỹ thuật, vật tư y tế và thông tin thầu trong hồ sơ XML giám định BHYT."
      />
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-2">
          <Info label="Phiên bản" value={APP_META.version} />
          <Info label="Ngày phát hành" value={APP_META.date} />
          <Info label="Tác giả" value={APP_META.author} />
          <Info label="Múi giờ" value="Asia/Ho_Chi_Minh (GMT+7)" />
        </div>
        <div className="mt-6 border-t border-slate-100 pt-5 text-sm text-slate-600">
          Mã nguồn:{" "}
          <a
            className="font-semibold text-teal-700 underline"
            href={APP_META.github}
            target="_blank"
            rel="noreferrer"
          >
            {APP_META.github}
          </a>
        </div>
      </section>
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="font-bold text-slate-900">Lịch sử phiên bản</h2>
        <div className="mt-4 space-y-3">
          {APP_META.changelog.map((entry) => (
            <div key={entry.version} className="rounded-2xl bg-slate-50 p-4 text-sm">
              <div className="font-bold text-teal-700">
                v{entry.version} · {entry.date}
              </div>
              <ul className="mt-1.5 list-disc list-inside text-xs text-slate-600 space-y-1">
                {entry.changes.map((change, i) => (
                  <li key={i}>{change}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
      <div className="text-xs font-bold uppercase tracking-wide text-slate-400">{label}</div>
      <div className="mt-1 font-semibold text-slate-800">{value}</div>
    </div>
  );
}

function SupportView() {
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle eyebrow="Ủng hộ tác giả" title="Mời cà phê" description={APP_META.coffee.blurb} />
      <section className="flex flex-col items-center gap-6 rounded-3xl border border-teal-100 bg-white p-8 text-center shadow-sm sm:flex-row sm:text-left">
        <img
          src={coffeeQr}
          alt="QR VietQR ủng hộ Nguyễn Sơn Nam"
          className="h-52 w-52 rounded-2xl border border-slate-200 object-cover"
        />
        <div>
          <h2 className="text-lg font-bold text-slate-900">{APP_META.coffee.accountName}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Số tài khoản: <b>{APP_META.coffee.accountNumber}</b>
            <br />
            Ngân hàng: <b>{APP_META.coffee.bank}</b>
          </p>
          <p className="mt-4 text-xs text-slate-500">
            Quét mã VietQR để chuyển khoản nhanh. Cảm ơn bạn đã ủng hộ!
          </p>
        </div>
      </section>
    </div>
  );
}
