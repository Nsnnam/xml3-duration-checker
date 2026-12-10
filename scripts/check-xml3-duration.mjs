import assert from "node:assert/strict";
import {
  DEFAULT_GROUP_CODES,
  GROUP_OPTIONS,
  getChronologyIssues,
  withPatientInfo,
  minutesBetween,
  parseXmlDateTime,
  evaluateRecord,
  isWarning,
  readXml1Warnings,
  readXml2Warnings,
  readXml7Warnings,
  readXml14Warnings,
  ALL_XML_TABLE_KEYS,
  XML_TABLE_META,
  isDiseaseCodeField,
  hasZ000DiseaseCode,
  hasZ301DiseaseCode,
  formatZ000WarningMessage,
  formatZ301WarningMessage,
  findZ000WarningsInRows,
  isValidMaMayUnit,
  isValidMaMay,
  isMandatoryMachineService,
  DEFAULT_MANDATORY_MACHINE_SERVICES,
  formatDuplicateMachineWarningMessage,
  addDuplicateMachineWarnings,
  addTimeOverlapWarnings,
  formatTimeOverlapWarningMessage,
  getXml3RecordCategory,
  getRecordStatusLabel,
  getValidationWarningCategory,
  DEFAULT_WARNING_COLORS,
  WARNING_CATEGORY_CONFIG,
  loadWarningColors,
  saveWarningColors,
  resetWarningColors,
  addBedWarnings,
  findIcd9Mapping,
  auditXml1Icd9Warnings,
  isPtttGroup,
} from "../src/lib/xml3-duration.ts";
import { createDuplicateMachineWorkbook, createBedSharingWorkbook } from "../src/lib/export.ts";
import {
  formatXmlDateTime,
  formatXmlDate,
  removeVietnameseTones,
  matchesTextFilter,
} from "../src/lib/timezone.ts";
import {
  ALL_BACKUP_SECTIONS,
  parseBackupJson,
  createLibraryBackupContent,
  createFullConfigBackupContent,
} from "../src/lib/backup.ts";
import { addMinutesToXmlDateTime } from "../src/lib/correction-plan.ts";
import { checkPatientDiseasesTt01 } from "../src/lib/tt01-appendix2-diseases.ts";
import {
  auditXml3MaMayWithTt12,
  splitMaMayToMachines,
  getOrderedTt12Units,
  resolveUnitCatalogForAudit,
  DEFAULT_TT12_PRIORITY_UNIT,
} from "../src/lib/tt12-library.ts";

// 1. Kiểm tra tính phút và thứ tự thời gian
assert.equal(addMinutesToXmlDateTime("202611041207", 10), "202611041217");
assert.equal(addMinutesToXmlDateTime("202611041207", 8), "202611041215");
assert.equal(addMinutesToXmlDateTime("202611041356", -10), "202611041346");
assert.equal(addMinutesToXmlDateTime("202611041356", -8), "202611041348");
assert.equal(addMinutesToXmlDateTime("202611042355", 10), "202611050005");
assert.equal(addMinutesToXmlDateTime("20261104120730", 10), "20261104121730");
assert.equal(minutesBetween("202608280800", "202608280910"), 70);
assert.equal(minutesBetween("202608280800", "202608280911"), 71);
assert.equal(minutesBetween("202608282350", "202608290020"), 30);
assert.equal(minutesBetween("202608280900", "202608280859"), -1);
assert.equal(parseXmlDateTime("202613010900"), null);
assert.deepEqual(getChronologyIssues("202608280900", "202608280830", "202608280900"), [
  "NGAY_TH_YL sớm hơn NGAY_YL",
]);
assert.deepEqual(getChronologyIssues("202608280900", "202608280930", "202608280920"), [
  "NGAY_KQ sớm hơn NGAY_TH_YL",
]);
assert.deepEqual(getChronologyIssues("202608280900", "202608280930", "202608281100"), []);
assert.deepEqual(getChronologyIssues("202608280900", "202608280900", "202608280900"), [
  "NGAY_YL = NGAY_TH_YL = NGAY_KQ",
]);
assert.deepEqual(getChronologyIssues("202608280900", "202608280930", "202608280930"), [
  "NGAY_TH_YL = NGAY_KQ",
]);
assert.equal(formatXmlDateTime("202608280930"), "28/08/2026 09:30");
assert.deepEqual(DEFAULT_GROUP_CODES, ["2", "3", "8", "18"]);
assert.equal(GROUP_OPTIONS.length, 18);

// 2. Nối thông tin bệnh nhân
const linked = withPatientInfo(
  {
    fileName: "test.xml",
    table: "XML3",
    MA_LK: "LK-001",
    MA_BN: "",
    HO_TEN: "",
    STT: "1",
    MA_DICH_VU: "DV01",
    MA_VAT_TU: "",
    TEN_DICH_VU: "DV",
    TEN_VAT_TU: "",
    MA_NHOM: "2",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "",
    NGUOI_THUC_HIEN: "",
    MA_BENH: "",
    MA_BENH_YHCT: "",
    NGAY_YL: "",
    NGAY_TH_YL: "",
    NGAY_KQ: "",
    MA_MAY: "",
    MA_HIEU_SP: "",
    TT_THAU: "",
    durationMinutes: 0,
    hasOrderWarning: false,
    hasEqualWarning: false,
    hasBedWarning: false,
    hasTtThauWarning: false,
    orderIssues: [],
    status: "ok",
    detail: "",
  },
  new Map([["LK-001", { MA_LK: "LK-001", MA_BN: "BN-001", HO_TEN: "Nguyễn Văn A" }]]),
);
assert.equal(linked.MA_BN, "BN-001");
assert.equal(linked.HO_TEN, "Nguyễn Văn A");
assert.equal(linked.MA_LK, "LK-001");

// 3. Kiểm tra XML3 MA_NHOM = 10 hoặc 11 bắt buộc có TT_THAU
const xml3Group10NoThau = evaluateRecord(
  {
    MA_LK: "LK-001",
    STT: "1",
    MA_DICH_VU: "VT01",
    MA_VAT_TU: "VT01",
    TEN_DICH_VU: "Bông băng y tế",
    TEN_VAT_TU: "Bông băng y tế",
    MA_NHOM: "10",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "BS01",
    NGUOI_THUC_HIEN: "BS01",
    MA_BENH: "A00",
    MA_BENH_YHCT: "",
    NGAY_YL: "202608280800",
    NGAY_TH_YL: "202608280810",
    NGAY_KQ: "202608280830",
    MA_MAY: "",
    MA_HIEU_SP: "",
    TT_THAU: "",
  },
  "test.xml",
);
assert.equal(xml3Group10NoThau.hasTtThauWarning, true);
assert.equal(isWarning(xml3Group10NoThau), true);
assert.ok(
  xml3Group10NoThau.detail.includes(
    "XML3: TT_THAU không được để trống khi mã nhóm bằng 10 hoặc 11",
  ),
);

const xml3Group11NoThau = evaluateRecord(
  {
    MA_LK: "LK-001",
    STT: "2",
    MA_DICH_VU: "VT02",
    MA_VAT_TU: "VT02",
    TEN_DICH_VU: "Vật tư tỷ lệ",
    TEN_VAT_TU: "Vật tư tỷ lệ",
    MA_NHOM: "11",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "BS01",
    NGUOI_THUC_HIEN: "BS01",
    MA_BENH: "A00",
    MA_BENH_YHCT: "",
    NGAY_YL: "202608280800",
    NGAY_TH_YL: "202608280810",
    NGAY_KQ: "202608280830",
    MA_MAY: "",
    MA_HIEU_SP: "",
    TT_THAU: "",
  },
  "test.xml",
);
assert.equal(xml3Group11NoThau.hasTtThauWarning, true);
assert.equal(isWarning(xml3Group11NoThau), true);

const xml3Group10WithThau = evaluateRecord(
  {
    MA_LK: "LK-001",
    STT: "3",
    MA_DICH_VU: "VT01",
    MA_VAT_TU: "VT01",
    TEN_DICH_VU: "Bông băng y tế",
    TEN_VAT_TU: "Bông băng y tế",
    MA_NHOM: "10",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "BS01",
    NGUOI_THUC_HIEN: "BS01",
    MA_BENH: "A00",
    MA_BENH_YHCT: "",
    NGAY_YL: "202608280800",
    NGAY_TH_YL: "202608280810",
    NGAY_KQ: "202608280830",
    MA_MAY: "",
    MA_HIEU_SP: "",
    TT_THAU: "123/2026/QĐ-SYT",
  },
  "test.xml",
);
assert.equal(xml3Group10WithThau.hasTtThauWarning, false);
assert.equal(xml3Group10WithThau.status, "ok");

const xml3Group2NoThau = evaluateRecord(
  {
    MA_LK: "LK-001",
    STT: "4",
    MA_DICH_VU: "DV01",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Chụp X-quang",
    TEN_VAT_TU: "",
    MA_NHOM: "2",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "BS01",
    NGUOI_THUC_HIEN: "BS01",
    MA_BENH: "A00",
    MA_BENH_YHCT: "",
    NGAY_YL: "202608280800",
    NGAY_TH_YL: "202608280810",
    NGAY_KQ: "202608280830",
    MA_MAY: "",
    MA_HIEU_SP: "",
    TT_THAU: "",
  },
  "test.xml",
);
// Nhóm 2 không phải nhóm 10/11 nên không bị cảnh báo TT_THAU
assert.equal(xml3Group2NoThau.hasTtThauWarning, false);

// 3.1. Kiểm tra Thời gian tối thiểu (Min duration - mặc định > 0)
const xml3ZeroDuration = evaluateRecord(
  {
    MA_LK: "LK-001",
    STT: "5",
    MA_DICH_VU: "DV01",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Chụp X-quang",
    TEN_VAT_TU: "",
    MA_NHOM: "2",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "BS01",
    NGUOI_THUC_HIEN: "BS01",
    MA_BENH: "A00",
    MA_BENH_YHCT: "",
    NGAY_YL: "202608280800",
    NGAY_TH_YL: "202608280810",
    NGAY_KQ: "202608280810",
    MA_MAY: "",
    MA_HIEU_SP: "",
    TT_THAU: "",
  },
  "test.xml",
);
// Thời lượng = 0 phút (dưới mức tối thiểu > 0)
assert.equal(xml3ZeroDuration.durationMinutes, 0);
assert.equal(xml3ZeroDuration.status, "warning");
assert.ok(xml3ZeroDuration.detail.includes("Thời lượng 0 phút (yêu cầu thời gian > 0 phút)"));

// 3.2. Kiểm tra Thời gian tối thiểu có cấu hình riêng trong thư viện
const serviceRuleMap = new Map([
  [
    "04.01",
    {
      MA_DICH_VU: "04.01",
      TEN_DICH_VU: "Nội soi dạ dày",
      minMinutes: 15,
      maxMinutes: 90,
    },
  ],
]);

const xml3UnderMin = evaluateRecord(
  {
    MA_LK: "LK-001",
    STT: "6",
    MA_DICH_VU: "04.01",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Nội soi dạ dày",
    TEN_VAT_TU: "",
    MA_NHOM: "3",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "BS01",
    NGUOI_THUC_HIEN: "BS01",
    MA_BENH: "A00",
    MA_BENH_YHCT: "",
    NGAY_YL: "202608280800",
    NGAY_TH_YL: "202608280810",
    NGAY_KQ: "202608280820",
    MA_MAY: "",
    MA_HIEU_SP: "",
    TT_THAU: "",
  },
  "test.xml",
  serviceRuleMap,
);
// 10 phút < 15 phút tối thiểu
assert.equal(xml3UnderMin.durationMinutes, 10);
assert.equal(xml3UnderMin.status, "warning");
assert.ok(
  xml3UnderMin.detail.includes("Thời lượng 10 phút nhỏ hơn thời gian tối thiểu quy định (15 phút)"),
);

const xml3ValidRange = evaluateRecord(
  {
    MA_LK: "LK-001",
    STT: "7",
    MA_DICH_VU: "04.01",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Nội soi dạ dày",
    TEN_VAT_TU: "",
    MA_NHOM: "3",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "BS01",
    NGUOI_THUC_HIEN: "BS01",
    MA_BENH: "A00",
    MA_BENH_YHCT: "",
    NGAY_YL: "202608280800",
    NGAY_TH_YL: "202608280810",
    NGAY_KQ: "202608280840",
    MA_MAY: "",
    MA_HIEU_SP: "",
    TT_THAU: "",
  },
  "test.xml",
  serviceRuleMap,
);
// 30 phút nằm trong [15, 90]
assert.equal(xml3ValidRange.durationMinutes, 30);
assert.equal(xml3ValidRange.status, "ok");
assert.ok(xml3ValidRange.detail.includes("Trong ngưỡng thời gian (15–90 phút)"));

// 4. Kiểm tra XML2 và Loại trừ Thuốc
function createMockXml2Element(maLk, stt, maThuoc, tenThuoc, ttThau) {
  const map = new Map([
    ["MA_LK", maLk],
    ["STT", stt],
    ["MA_THUOC", maThuoc],
    ["TEN_THUOC", tenThuoc],
    ["TT_THAU", ttThau],
  ]);
  return {
    tagName: "CHI_TIET_THUOC",
    children: Array.from(map.entries()).map(([tag, text]) => ({
      tagName: tag,
      textContent: text,
    })),
    getElementsByTagName(tag) {
      const val = map.get(tag);
      return val !== undefined ? [{ textContent: val }] : [];
    },
  };
}

const mockDoc = {
  getElementsByTagName(tag) {
    if (tag === "CHI_TIET_THUOC") {
      return [
        createMockXml2Element("LK-001", "1", "TH01", "Paracetamol 500mg", ""),
        createMockXml2Element("LK-001", "2", "TH02", "Amoxicillin 500mg", "123/2026/QĐ"),
      ];
    }
    return [];
  },
};

// Chưa loại trừ -> TH01 thiếu TT_THAU sẽ cảnh báo
const xml2Warnings1 = readXml2Warnings(
  mockDoc,
  new Map([["LK-001", { MA_LK: "LK-001", MA_BN: "BN-001", HO_TEN: "Nguyễn Văn A" }]]),
  [],
);
assert.equal(xml2Warnings1.length, 1);
assert.equal(xml2Warnings1[0].source, "XML2");
assert.equal(xml2Warnings1[0].detailIndex, 1);
assert.equal(xml2Warnings1[0].message, "XML2. Chi tiết thứ 1: Thiếu thông tin TT_THAU");
assert.equal(xml2Warnings1[0].MA_DICH_VU, "TH01");
assert.equal(xml2Warnings1[0].TEN_DICH_VU, "Paracetamol 500mg");

// Đã thêm TH01 vào danh mục loại trừ -> không còn cảnh báo
const xml2Warnings2 = readXml2Warnings(
  mockDoc,
  new Map([["LK-001", { MA_LK: "LK-001", MA_BN: "BN-001", HO_TEN: "Nguyễn Văn A" }]]),
  [{ MA_THUOC: "TH01", TEN_THUOC: "Paracetamol 500mg", excluded: true }],
);
assert.equal(xml2Warnings2.length, 0);

// 5. Kiểm tra Backup / Restore JSON với Thư viện thuốc & Cấu hình cột
const sampleRules = [
  { MA_DICH_VU: "04.01", TEN_DICH_VU: "Nội soi", minMinutes: 1, maxMinutes: null },
  { MA_DICH_VU: "04.02", TEN_DICH_VU: "Phẫu thuật", minMinutes: 15, maxMinutes: 120 },
];
const sampleDrugRules = [{ MA_THUOC: "TH01", TEN_THUOC: "Paracetamol 500mg", excluded: true }];
const libJson = createLibraryBackupContent(sampleRules, sampleDrugRules);
const parsedLib = parseBackupJson(libJson);
assert.equal(parsedLib.type, "library");
assert.equal(parsedLib.serviceRules.length, 2);
assert.equal(parsedLib.drugRules.length, 1);
assert.equal(parsedLib.serviceRules[0].MA_DICH_VU, "04.01");
assert.equal(parsedLib.serviceRules[0].maxMinutes, null);
assert.equal(parsedLib.serviceRules[1].minMinutes, 15);
assert.equal(parsedLib.serviceRules[1].maxMinutes, 120);
assert.equal(parsedLib.drugRules[0].MA_THUOC, "TH01");
assert.equal(parsedLib.drugRules[0].excluded, true);

const fullConfigJson = createFullConfigBackupContent({
  serviceRules: sampleRules,
  drugRules: sampleDrugRules,
  groupCodes: ["2", "3", "8", "18", "10"],
  telegramConfig: {
    botToken: "123:ABC",
    chatId: "999",
    enabled: true,
    autoSendOnAnalysis: false,
  },
  columnsConfig: {
    XML1: { widths: { detailIndex: 100 }, visible: { detailIndex: true } },
  },
  onlyWarnings: true,
});
const parsedFull = parseBackupJson(fullConfigJson);
assert.equal(parsedFull.type, "full");
assert.equal(parsedFull.serviceRules.length, 2);
assert.equal(parsedFull.drugRules.length, 1);
assert.deepEqual(parsedFull.groupCodes, ["2", "3", "8", "18", "10"]);
assert.equal(parsedFull.telegramConfig?.botToken, "123:ABC");
assert.equal(parsedFull.columnsConfig?.XML1?.widths?.detailIndex, 100);

// 6. Kiểm tra định dạng ngày giờ Việt Nam (DD/MM/YYYY HH:mm)
assert.equal(formatXmlDateTime("202609062155"), "06/09/2026 21:55");
assert.equal(formatXmlDate("20260906"), "06/09/2026");

// 7. Kiểm tra Thư viện 15 bảng XML
assert.equal(ALL_XML_TABLE_KEYS.length, 15);
assert.equal(XML_TABLE_META.XML1.shortName, "Tổng hợp KCB");
assert.equal(XML_TABLE_META.XML15.shortName, "Giám định & Phản hồi");

// 8. Kiểm tra cảnh báo mã bệnh Z00.0 trên tất cả các bảng XML
assert.equal(isDiseaseCodeField("MA_BENH"), true);
assert.equal(isDiseaseCodeField("MA_BENH_CHINH"), true);
assert.equal(isDiseaseCodeField("MA_BENH_KT"), true);
assert.equal(isDiseaseCodeField("MA_BENHKEMTHEO"), true);
assert.equal(isDiseaseCodeField("MA_BENH_YHCT"), true);
assert.equal(isDiseaseCodeField("MA_BENH_PHU"), true);
assert.equal(isDiseaseCodeField("TEN_BENH"), false);
assert.equal(isDiseaseCodeField("TEN_BENH_YHCT"), false);

assert.equal(hasZ000DiseaseCode("Z00.0"), true);
assert.equal(hasZ000DiseaseCode("Z000"), true);
assert.equal(hasZ000DiseaseCode("z00.0"), true);
assert.equal(hasZ000DiseaseCode("I10;Z00.0"), true);
assert.equal(hasZ000DiseaseCode("Z00.0;E11"), true);
assert.equal(hasZ000DiseaseCode("I10; Z00.0 ;E11"), true);
assert.equal(hasZ000DiseaseCode("(Z00.0)"), true);
assert.equal(hasZ000DiseaseCode("Z00.0/K29"), true);
assert.equal(hasZ000DiseaseCode("Z00.01"), false);
assert.equal(hasZ000DiseaseCode("Z00.1"), false);
assert.equal(hasZ000DiseaseCode("Z00"), false);
assert.equal(hasZ000DiseaseCode(""), false);
assert.equal(hasZ000DiseaseCode(undefined), false);

assert.equal(
  formatZ000WarningMessage("XML1", 1),
  "XML 1. Chi tiết thứ 1: Mã bệnh  'Z00.0' là mã khám sức khỏe không được thanh toán BHYT.",
);
assert.equal(
  formatZ000WarningMessage("XML2", 3),
  "XML 2. Chi tiết thứ 3: Mã bệnh  'Z00.0' là mã khám sức khỏe không được thanh toán BHYT.",
);
assert.equal(
  formatZ000WarningMessage("XML3", 5),
  "XML 3. Chi tiết thứ 5: Mã bệnh  'Z00.0' là mã khám sức khỏe không được thanh toán BHYT.",
);
assert.equal(
  formatZ000WarningMessage("XML4", 2),
  "XML 4. Chi tiết thứ 2: Mã bệnh  'Z00.0' là mã khám sức khỏe không được thanh toán BHYT.",
);
assert.equal(
  formatZ000WarningMessage("XML5", 10),
  "XML 5. Chi tiết thứ 10: Mã bệnh  'Z00.0' là mã khám sức khỏe không được thanh toán BHYT.",
);

// Kiểm tra nhận diện mã bệnh Z30.1
assert.equal(hasZ301DiseaseCode("Z30.1"), true);
assert.equal(hasZ301DiseaseCode("Z301"), true);
assert.equal(hasZ301DiseaseCode("z30.1"), true);
assert.equal(hasZ301DiseaseCode("I10;Z30.1"), true);
assert.equal(hasZ301DiseaseCode("Z30.1;E11"), true);
assert.equal(hasZ301DiseaseCode("Z30.1: Đặt dụng cụ tránh thai"), true);
assert.equal(hasZ301DiseaseCode("Z30.1 - KHHGĐ"), true);
assert.equal(hasZ301DiseaseCode("(Z30.1)"), true);
assert.equal(hasZ301DiseaseCode("Z30.10"), false);
assert.equal(hasZ301DiseaseCode("Z30"), false);
assert.equal(hasZ301DiseaseCode(""), false);
assert.equal(hasZ301DiseaseCode(undefined), false);

assert.equal(
  formatZ301WarningMessage("XML1", 1),
  "XML 1. Chi tiết thứ 1: Mã bệnh 'Z30.1' (Đặt dụng cụ tránh thai) không được thanh toán BHYT theo Khoản 10 Điều 23 Luật BHYT (Kế hoạch hóa gia đình).",
);

// Kiểm tra XML3 evaluateRecord với mã bệnh Z00.0
const xml3WithZ000 = evaluateRecord(
  {
    MA_LK: "LK-001",
    STT: "1",
    MA_DICH_VU: "DV01",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Khám sức khỏe tổng quát",
    TEN_VAT_TU: "",
    MA_NHOM: "13",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "BS01",
    NGUOI_THUC_HIEN: "BS01",
    MA_BENH: "Z00.0",
    MA_BENH_YHCT: "",
    NGAY_YL: "202608280800",
    NGAY_TH_YL: "202608280810",
    NGAY_KQ: "202608280830",
    MA_MAY: "",
    MA_HIEU_SP: "",
    TT_THAU: "",
  },
  "test.xml",
);
assert.equal(xml3WithZ000.hasZ000Warning, true);
assert.equal(isWarning(xml3WithZ000), true);
assert.ok(
  xml3WithZ000.detail.includes(
    "XML 3. Chi tiết thứ 1: Mã bệnh  'Z00.0' là mã khám sức khỏe không được thanh toán BHYT.",
  ),
);

// Kiểm tra findZ000WarningsInRows trên các bảng bất kỳ (ví dụ XML5 và XML1)
const xml5Rows = [
  { STT: "1", MA_LK: "LK-005", MA_BENH: "Z00.0", TEN_BENH: "Khám định kỳ" },
  { STT: "2", MA_LK: "LK-005", MA_BENH: "I10", TEN_BENH: "Tăng huyết áp" },
];
const xml5Z000Warnings = findZ000WarningsInRows("XML5", xml5Rows);
assert.equal(xml5Z000Warnings.length, 1);
assert.equal(xml5Z000Warnings[0].source, "XML5");
assert.equal(xml5Z000Warnings[0].detailIndex, 1);
assert.equal(
  xml5Z000Warnings[0].message,
  "XML 5. Chi tiết thứ 1: Mã bệnh  'Z00.0' là mã khám sức khỏe không được thanh toán BHYT.",
);

const xml1Rows = [{ STT: "1", MA_LK: "LK-001", MA_BENH_CHINH: "I10", MA_BENH_KT: "Z00.0;E11" }];
const xml1Z000Warnings = findZ000WarningsInRows("XML1", xml1Rows);
assert.equal(xml1Z000Warnings.length, 1);
assert.equal(xml1Z000Warnings[0].source, "XML1");
assert.equal(xml1Z000Warnings[0].detailIndex, 1);
assert.equal(
  xml1Z000Warnings[0].message,
  "XML 1. Chi tiết thứ 1: Mã bệnh  'Z00.0' là mã khám sức khỏe không được thanh toán BHYT.",
);

// 15. Kiểm tra quy tắc MA_MAY và Danh mục DVKT bắt buộc mã máy
// 15.1 Kiểm tra định dạng MA_MAY đơn lẻ và chuỗi
assert.equal(isValidMaMayUnit("HH.3[vaynganhang].SN12345"), true);
assert.equal(isValidMaMayUnit("VS.3[xahoihau].MAY01"), true);
assert.equal(isValidMaMayUnit("SH.3[ngansach].123"), true);
assert.equal(isValidMaMayUnit("XQ.3[khac].SERIAL-001"), true);
assert.equal(isValidMaMayUnit("MRI.3[xahoihau].01"), true);
assert.equal(isValidMaMayUnit("PET.3[vay].999"), true);

// Định dạng sai: không có 3[...]
assert.equal(isValidMaMayUnit("XX.2[vaynganhang].SN123"), false);
assert.equal(isValidMaMayUnit("XX.3.vaynganhang.SN123"), false);
assert.equal(isValidMaMayUnit("SA.1.Z"), false);
assert.equal(isValidMaMayUnit(""), false);
assert.equal(isValidMaMayUnit("   "), false);
assert.equal(isValidMaMayUnit("H.3[vay].SN1"), false); // Prefix < 2 ký tự

// Chuỗi nhiều máy hoặc nhiều serial cách nhau bởi dấu chấm phẩy
assert.equal(isValidMaMay("HH.3[vaynganhang].SN12345"), true);
assert.equal(isValidMaMay("XQ.3[khac].SERIAL-001;HH.3[vaynganhang].SN999"), true);
assert.equal(isValidMaMay("SA.3[nguon].MAY1;MAY2;MAY3"), true);
assert.equal(isValidMaMay("SA.3[nguon].MAY1; ;MAY3"), false); // Thành phần rỗng
assert.equal(isValidMaMay("XX.2[nguon].MAY1;MAY2"), false); // Nhánh đầu sai cấu trúc

// 15.2 Kiểm tra danh mục 3,471 DVKT bắt buộc mã máy
assert.equal(DEFAULT_MANDATORY_MACHINE_SERVICES.length, 3471);
assert.equal(isMandatoryMachineService("01.0021.0001", DEFAULT_MANDATORY_MACHINE_SERVICES), true);
assert.equal(isMandatoryMachineService("18.0034.0001", DEFAULT_MANDATORY_MACHINE_SERVICES), true);
assert.equal(isMandatoryMachineService("1.0021.0001", DEFAULT_MANDATORY_MACHINE_SERVICES), true);
assert.equal(isMandatoryMachineService("UNKNOWN_CODE", DEFAULT_MANDATORY_MACHINE_SERVICES), false);

// 15.3 Kiểm tra evaluateRecord với DVKT bắt buộc mã máy
// Case A: Thuộc danh mục bắt buộc nhưng MA_MAY rỗng -> Cảnh báo
const mandatoryRecordEmptyMaMay = evaluateRecord(
  {
    MA_LK: "LK-001",
    STT: "1",
    MA_DICH_VU: "01.0021.0001",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Dịch vụ bắt buộc mã máy",
    TEN_VAT_TU: "",
    MA_NHOM: "2",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "BS01",
    NGUOI_THUC_HIEN: "BS01",
    MA_BENH: "A00",
    MA_BENH_YHCT: "",
    NGAY_YL: "202608280800",
    NGAY_TH_YL: "202608280810",
    NGAY_KQ: "202608280830",
    MA_MAY: "",
    MA_HIEU_SP: "",
    TT_THAU: "",
  },
  "test.xml",
);
assert.equal(mandatoryRecordEmptyMaMay.hasMaMayWarning, true);
assert.equal(isWarning(mandatoryRecordEmptyMaMay), true);
assert.ok(
  mandatoryRecordEmptyMaMay.detail.includes(
    "XML3: Dịch vụ kỹ thuật bắt buộc gửi kèm mã máy nhưng cột MA_MAY rỗng",
  ),
);

// Case B: Thuộc danh mục bắt buộc và MA_MAY sai chuẩn -> Cảnh báo sai chuẩn
const mandatoryRecordInvalidMaMay = evaluateRecord(
  {
    MA_LK: "LK-001",
    STT: "2",
    MA_DICH_VU: "01.0021.0001",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Dịch vụ bắt buộc mã máy",
    TEN_VAT_TU: "",
    MA_NHOM: "2",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "BS01",
    NGUOI_THUC_HIEN: "BS01",
    MA_BENH: "A00",
    MA_BENH_YHCT: "",
    NGAY_YL: "202608280800",
    NGAY_TH_YL: "202608280810",
    NGAY_KQ: "202608280830",
    MA_MAY: "SA.1.MAY01",
    MA_HIEU_SP: "",
    TT_THAU: "",
  },
  "test.xml",
);
assert.equal(mandatoryRecordInvalidMaMay.hasMaMayWarning, true);
assert.equal(isWarning(mandatoryRecordInvalidMaMay), true);
assert.ok(
  mandatoryRecordInvalidMaMay.detail.includes(
    "XML3: Mã máy 'SA.1.MAY01' sai định dạng chuẩn (yêu cầu XX.3[xxx].Z)",
  ),
);

// Case C: Thuộc danh mục bắt buộc và MA_MAY đúng chuẩn -> Hợp lệ
const mandatoryRecordValidMaMay = evaluateRecord(
  {
    MA_LK: "LK-001",
    STT: "3",
    MA_DICH_VU: "01.0021.0001",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Dịch vụ bắt buộc mã máy",
    TEN_VAT_TU: "",
    MA_NHOM: "2",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "BS01",
    NGUOI_THUC_HIEN: "BS01",
    MA_BENH: "A00",
    MA_BENH_YHCT: "",
    NGAY_YL: "202608280800",
    NGAY_TH_YL: "202608280810",
    NGAY_KQ: "202608280830",
    MA_MAY: "HH.3[vaynganhang].SN12345",
    MA_HIEU_SP: "",
    TT_THAU: "",
  },
  "test.xml",
);
assert.equal(mandatoryRecordValidMaMay.hasMaMayWarning, false);

// Case D: Không thuộc danh mục bắt buộc, MA_MAY rỗng -> Hợp lệ
const nonMandatoryRecordEmptyMaMay = evaluateRecord(
  {
    MA_LK: "LK-001",
    STT: "4",
    MA_DICH_VU: "NOT_MANDATORY",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Dịch vụ thông thường",
    TEN_VAT_TU: "",
    MA_NHOM: "2",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "BS01",
    NGUOI_THUC_HIEN: "BS01",
    MA_BENH: "A00",
    MA_BENH_YHCT: "",
    NGAY_YL: "202608280800",
    NGAY_TH_YL: "202608280810",
    NGAY_KQ: "202608280830",
    MA_MAY: "",
    MA_HIEU_SP: "",
    TT_THAU: "",
  },
  "test.xml",
);
assert.equal(nonMandatoryRecordEmptyMaMay.hasMaMayWarning, false);

// Case E: Không thuộc danh mục bắt buộc, nhưng điền MA_MAY sai cấu trúc -> Cảnh báo
const nonMandatoryRecordInvalidMaMay = evaluateRecord(
  {
    MA_LK: "LK-001",
    STT: "5",
    MA_DICH_VU: "NOT_MANDATORY",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Dịch vụ thông thường",
    TEN_VAT_TU: "",
    MA_NHOM: "2",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "BS01",
    NGUOI_THUC_HIEN: "BS01",
    MA_BENH: "A00",
    MA_BENH_YHCT: "",
    NGAY_YL: "202608280800",
    NGAY_TH_YL: "202608280810",
    NGAY_KQ: "202608280830",
    MA_MAY: "MAY-CU-KO-CHUAN",
    MA_HIEU_SP: "",
    TT_THAU: "",
  },
  "test.xml",
);
assert.equal(nonMandatoryRecordInvalidMaMay.hasMaMayWarning, true);
assert.equal(isWarning(nonMandatoryRecordInvalidMaMay), true);
assert.ok(
  nonMandatoryRecordInvalidMaMay.detail.includes(
    "XML3: Mã máy 'MAY-CU-KO-CHUAN' sai định dạng chuẩn (yêu cầu XX.3[xxx].Z)",
  ),
);

// 15.4 Kiểm tra Backup / Restore có machineRules
const backupWithMachine = createLibraryBackupContent(
  [],
  [],
  [{ code: "01.0021.0001", name: "Dịch vụ mẫu" }],
);
const parsedMachineBackup = parseBackupJson(backupWithMachine);
assert.equal(parsedMachineBackup.type, "library");
assert.equal(parsedMachineBackup.machineRules?.length, 1);
assert.equal(parsedMachineBackup.machineRules?.[0].code, "01.0021.0001");

// 16. Kiểm tra cảnh báo XML1: SO_CCCD dưới 12 ký tự hoặc sai định dạng
function createMockXml1Element(
  maLk,
  soCccd,
  maBn = "BN-001",
  hoTen = "Nguyễn Văn A",
  maBenh = "",
  chanDoanRv = "",
) {
  const map = new Map([
    ["MA_LK", maLk],
    ["MA_BN", maBn],
    ["HO_TEN", hoTen],
    ["SO_CCCD", soCccd],
    ["MA_BENH", maBenh],
    ["CHAN_DOAN_RV", chanDoanRv],
  ]);
  return {
    tagName: "TONG_HOP",
    children: Array.from(map.entries()).map(([tag, text]) => ({
      tagName: tag,
      textContent: text,
    })),
    getElementsByTagName(tag) {
      const val = map.get(tag);
      return val !== undefined ? [{ textContent: val }] : [];
    },
  };
}

function createMockXml1ElementWithCccdTag(maLk, cccd, maBn = "BN-002", hoTen = "Trần Thị B") {
  const map = new Map([
    ["MA_LK", maLk],
    ["MA_BN", maBn],
    ["HO_TEN", hoTen],
    ["CCCD", cccd],
  ]);
  return {
    tagName: "TONG_HOP",
    children: Array.from(map.entries()).map(([tag, text]) => ({
      tagName: tag,
      textContent: text,
    })),
    getElementsByTagName(tag) {
      const val = map.get(tag);
      return val !== undefined ? [{ textContent: val }] : [];
    },
  };
}

const mockXml1Doc = {
  getElementsByTagName(tag) {
    if (tag === "*") {
      return [
        createMockXml1Element("LK-001", "123456789"), // 9 ký tự (CMND cũ) -> Cảnh báo dưới 12 ký tự
        createMockXml1Element("LK-002", "12345678901"), // 11 ký tự -> Cảnh báo dưới 12 ký tự
        createMockXml1Element("LK-003", "001234567890"), // 12 ký tự chuẩn -> Hợp lệ, không cảnh báo
        createMockXml1Element("LK-004", ""), // Rỗng/null -> Bỏ qua, không cảnh báo
        createMockXml1Element("LK-005", "1234567890123"), // 13 ký tự -> Cảnh báo sai định dạng
        createMockXml1Element("LK-006", "01234567890A"), // 12 ký tự nhưng có chữ cái -> Cảnh báo sai định dạng
        createMockXml1ElementWithCccdTag("LK-007", "987654321"), // Thẻ <CCCD> 9 ký tự -> Cảnh báo dưới 12 ký tự
        createMockXml1Element("LK-008", "001234567890", "BN-008", "Nguyễn Thị C", "Z30.1"), // Z30.1 trong MA_BENH
        createMockXml1Element(
          "LK-009",
          "001234567890",
          "BN-009",
          "Trần Thị D",
          "I10",
          "Z30.1: Đặt dụng cụ tránh thai",
        ), // Z30.1 trong CHAN_DOAN_RV
        createMockXml1Element(
          "LK-010",
          "001234567890",
          "BN-010",
          "Phạm Văn E",
          "Z00.0",
          "Z30.1 - KHHGĐ",
        ), // Cả Z00.0 và Z30.1
      ];
    }
    return [];
  },
};

const xml1Warnings = readXml1Warnings(mockXml1Doc);
// LK-001 (CCCD), LK-002 (CCCD), LK-005 (CCCD), LK-006 (CCCD), LK-007 (CCCD), LK-008 (Z30.1), LK-009 (Z30.1), LK-010 (Z00.0 + Z30.1: 2 warnings) = 9 cảnh báo
assert.equal(xml1Warnings.length, 9);

// LK-001: 9 ký tự
const wLk001 = xml1Warnings.find((w) => w.MA_LK === "LK-001");
assert.ok(wLk001);
assert.equal(wLk001.MA_DICH_VU, "SO_CCCD");
assert.equal(wLk001.TEN_DICH_VU, "Số CCCD / Định danh");
assert.ok(wLk001.message.includes("dưới 12 ký tự"));
assert.ok(wLk001.message.includes("9 ký tự"));
assert.ok(wLk001.message.includes("123456789"));

// LK-002: 11 ký tự
const wLk002 = xml1Warnings.find((w) => w.MA_LK === "LK-002");
assert.ok(wLk002);
assert.ok(wLk002.message.includes("dưới 12 ký tự"));
assert.ok(wLk002.message.includes("11 ký tự"));

// LK-003: 12 ký tự hợp lệ -> Không có cảnh báo
assert.equal(
  xml1Warnings.some((w) => w.MA_LK === "LK-003"),
  false,
);

// LK-004: Rỗng -> Không có cảnh báo
assert.equal(
  xml1Warnings.some((w) => w.MA_LK === "LK-004"),
  false,
);

// LK-005: 13 ký tự -> Cảnh báo không đúng định dạng
const wLk005 = xml1Warnings.find((w) => w.MA_LK === "LK-005");
assert.ok(wLk005);
assert.ok(wLk005.message.includes("không đúng định dạng"));
assert.ok(wLk005.message.includes("1234567890123"));

// LK-006: 12 ký tự nhưng có chữ A -> Cảnh báo không đúng định dạng
const wLk006 = xml1Warnings.find((w) => w.MA_LK === "LK-006");
assert.ok(wLk006);
assert.ok(wLk006.message.includes("không đúng định dạng"));
assert.ok(wLk006.message.includes("01234567890A"));

// LK-007: Thẻ CCCD 9 ký tự -> Cảnh báo dưới 12 ký tự
const wLk007 = xml1Warnings.find((w) => w.MA_LK === "LK-007");
assert.ok(wLk007);
assert.ok(wLk007.message.includes("dưới 12 ký tự"));

// LK-008: Cảnh báo Z30.1 trong MA_BENH
const wLk008 = xml1Warnings.find((w) => w.MA_LK === "LK-008" && w.MA_DICH_VU === "Z30.1");
assert.ok(wLk008);
assert.ok(wLk008.message.includes("Z30.1"));
assert.ok(wLk008.message.includes("Khoản 10 Điều 23 Luật BHYT"));

// LK-009: Cảnh báo Z30.1 trong CHAN_DOAN_RV
const wLk009 = xml1Warnings.find((w) => w.MA_LK === "LK-009" && w.MA_DICH_VU === "Z30.1");
assert.ok(wLk009);
assert.ok(wLk009.message.includes("Z30.1"));

// LK-010: Có cả cảnh báo Z00.0 và Z30.1
const wLk010Z000 = xml1Warnings.find((w) => w.MA_LK === "LK-010" && w.MA_DICH_VU === "Z00.0");
const wLk010Z301 = xml1Warnings.find((w) => w.MA_LK === "LK-010" && w.MA_DICH_VU === "Z30.1");
assert.ok(wLk010Z000);
assert.ok(wLk010Z301);

// 12. Kiểm tra cảnh báo trùng thời gian trên cùng mã máy trong XML3
const dupMsg = formatDuplicateMachineWarningMessage("5", "XQ.3[may].01");
assert.ok(
  dupMsg.includes(
    "DVKT trùng thời gian thực hiện y lệnh cho một hoặc nhiều người bệnh trên cùng mã máy",
  ),
);
assert.ok(dupMsg.includes("XQ.3[may].01"));

const mockRecordsForMachine = [
  // BN 1 - DV 1: Máy M1 lúc 08:30
  {
    fileName: "file1.xml",
    table: "XML3",
    MA_LK: "LK-M1",
    MA_BN: "BN-01",
    HO_TEN: "Bệnh nhân 1",
    STT: "1",
    MA_DICH_VU: "DV01",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Chụp X-quang",
    TEN_VAT_TU: "",
    MA_NHOM: "2",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "",
    NGUOI_THUC_HIEN: "",
    MA_BENH: "",
    MA_BENH_YHCT: "",
    NGAY_YL: "202609010800",
    NGAY_TH_YL: "202609010830",
    NGAY_KQ: "202609010850",
    MA_MAY: "XQ.3[khoan].SN01",
    MA_HIEU_SP: "",
    TT_THAU: "",
    durationMinutes: 20,
    hasOrderWarning: false,
    hasEqualWarning: false,
    hasBedWarning: false,
    hasTtThauWarning: false,
    hasMaMayWarning: false,
    orderIssues: [],
    status: "ok",
    detail: "",
  },
  // BN 2 - DV 2: Cùng máy M1, cùng lúc 08:30 -> TRÙNG MÁY KHÁC BỆNH NHÂN
  {
    fileName: "file2.xml",
    table: "XML3",
    MA_LK: "LK-M2",
    MA_BN: "BN-02",
    HO_TEN: "Bệnh nhân 2",
    STT: "2",
    MA_DICH_VU: "DV02",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Chụp X-quang tim phổi",
    TEN_VAT_TU: "",
    MA_NHOM: "2",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "",
    NGUOI_THUC_HIEN: "",
    MA_BENH: "",
    MA_BENH_YHCT: "",
    NGAY_YL: "202609010800",
    NGAY_TH_YL: "202609010830",
    NGAY_KQ: "202609010850",
    MA_MAY: "XQ.3[khoan].SN01",
    MA_HIEU_SP: "",
    TT_THAU: "",
    durationMinutes: 20,
    hasOrderWarning: false,
    hasEqualWarning: false,
    hasBedWarning: false,
    hasTtThauWarning: false,
    hasMaMayWarning: false,
    orderIssues: [],
    status: "ok",
    detail: "",
  },
  // BN 3 - DV 3: Cùng máy M1 nhưng lúc 09:00 -> KHÔNG TRÙNG
  {
    fileName: "file3.xml",
    table: "XML3",
    MA_LK: "LK-M3",
    MA_BN: "BN-03",
    HO_TEN: "Bệnh nhân 3",
    STT: "3",
    MA_DICH_VU: "DV03",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Chụp X-quang khớp",
    TEN_VAT_TU: "",
    MA_NHOM: "2",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "",
    NGUOI_THUC_HIEN: "",
    MA_BENH: "",
    MA_BENH_YHCT: "",
    NGAY_YL: "202609010800",
    NGAY_TH_YL: "202609010900",
    NGAY_KQ: "202609010920",
    MA_MAY: "XQ.3[khoan].SN01",
    MA_HIEU_SP: "",
    TT_THAU: "",
    durationMinutes: 20,
    hasOrderWarning: false,
    hasEqualWarning: false,
    hasBedWarning: false,
    hasTtThauWarning: false,
    hasMaMayWarning: false,
    orderIssues: [],
    status: "ok",
    detail: "",
  },
  // BN 4 - DV 4 & DV 5: Cùng BN 4, 2 DV cùng máy M2 lúc 10:00 -> TRÙNG MÁY CÙNG BỆNH NHÂN
  {
    fileName: "file4.xml",
    table: "XML3",
    MA_LK: "LK-M4",
    MA_BN: "BN-04",
    HO_TEN: "Bệnh nhân 4",
    STT: "4",
    MA_DICH_VU: "DV04",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Siêu âm bụng",
    TEN_VAT_TU: "",
    MA_NHOM: "3",
    MA_KHOA: "K02",
    MA_GIUONG: "",
    MA_BAC_SI: "",
    NGUOI_THUC_HIEN: "",
    MA_BENH: "",
    MA_BENH_YHCT: "",
    NGAY_YL: "202609010930",
    NGAY_TH_YL: "202609011000",
    NGAY_KQ: "202609011015",
    MA_MAY: "SA.3[khoan].01;SA.3[khoan].02",
    MA_HIEU_SP: "",
    TT_THAU: "",
    durationMinutes: 15,
    hasOrderWarning: false,
    hasEqualWarning: false,
    hasBedWarning: false,
    hasTtThauWarning: false,
    hasMaMayWarning: false,
    orderIssues: [],
    status: "ok",
    detail: "",
  },
  {
    fileName: "file4.xml",
    table: "XML3",
    MA_LK: "LK-M4",
    MA_BN: "BN-04",
    HO_TEN: "Bệnh nhân 4",
    STT: "5",
    MA_DICH_VU: "DV05",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Siêu âm tuyến giáp",
    TEN_VAT_TU: "",
    MA_NHOM: "3",
    MA_KHOA: "K02",
    MA_GIUONG: "",
    MA_BAC_SI: "",
    NGUOI_THUC_HIEN: "",
    MA_BENH: "",
    MA_BENH_YHCT: "",
    NGAY_YL: "202609010930",
    NGAY_TH_YL: "202609011000",
    NGAY_KQ: "202609011015",
    MA_MAY: "SA.3[khoan].02",
    MA_HIEU_SP: "",
    TT_THAU: "",
    durationMinutes: 15,
    hasOrderWarning: false,
    hasEqualWarning: false,
    hasBedWarning: false,
    hasTtThauWarning: false,
    hasMaMayWarning: false,
    orderIssues: [],
    status: "ok",
    detail: "",
  },
  // BN 5 - DV 6: Không có mã máy -> Không cảnh báo
  {
    fileName: "file5.xml",
    table: "XML3",
    MA_LK: "LK-M5",
    MA_BN: "BN-05",
    HO_TEN: "Bệnh nhân 5",
    STT: "6",
    MA_DICH_VU: "DV06",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Khám bệnh",
    TEN_VAT_TU: "",
    MA_NHOM: "1",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "",
    NGUOI_THUC_HIEN: "",
    MA_BENH: "",
    MA_BENH_YHCT: "",
    NGAY_YL: "202609010800",
    NGAY_TH_YL: "202609010830",
    NGAY_KQ: "202609010840",
    MA_MAY: "",
    MA_HIEU_SP: "",
    TT_THAU: "",
    durationMinutes: 10,
    hasOrderWarning: false,
    hasEqualWarning: false,
    hasBedWarning: false,
    hasTtThauWarning: false,
    hasMaMayWarning: false,
    orderIssues: [],
    status: "ok",
    detail: "",
  },
];

const checkedMachines = addDuplicateMachineWarnings(mockRecordsForMachine);
assert.equal(checkedMachines[0].hasDuplicateMachineWarning, true);
assert.equal(checkedMachines[1].hasDuplicateMachineWarning, true);
assert.ok(
  checkedMachines[0].detail.includes(
    "DVKT trùng thời gian thực hiện y lệnh cho một hoặc nhiều người bệnh trên cùng mã máy",
  ),
);
assert.ok(
  checkedMachines[1].detail.includes(
    "DVKT trùng thời gian thực hiện y lệnh cho một hoặc nhiều người bệnh trên cùng mã máy",
  ),
);
assert.equal(checkedMachines[2].hasDuplicateMachineWarning, undefined); // 09:00 không trùng
assert.equal(checkedMachines[3].hasDuplicateMachineWarning, true); // Trùng SA.3[khoan].02
assert.equal(checkedMachines[4].hasDuplicateMachineWarning, true); // Trùng SA.3[khoan].02
assert.equal(checkedMachines[5].hasDuplicateMachineWarning, undefined); // Không có mã máy

// Test bỏ qua trùng máy khi MA_NHOM = "1"
const mockRecordsNhom1 = [
  {
    fileName: "file6.xml",
    table: "XML3",
    MA_LK: "LK-N1",
    MA_BN: "BN-N1",
    HO_TEN: "BN Nhóm 1 A",
    STT: "1",
    MA_DICH_VU: "DV_KB_1",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Khám chuyên khoa",
    TEN_VAT_TU: "",
    MA_NHOM: "1", // Nhóm 1
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "",
    NGUOI_THUC_HIEN: "",
    MA_BENH: "",
    MA_BENH_YHCT: "",
    NGAY_YL: "202609010800",
    NGAY_TH_YL: "202609010830",
    NGAY_KQ: "202609010845",
    MA_MAY: "MAY.01.SN99",
    MA_HIEU_SP: "",
    TT_THAU: "",
    durationMinutes: 15,
    hasOrderWarning: false,
    hasEqualWarning: false,
    hasBedWarning: false,
    hasTtThauWarning: false,
    hasMaMayWarning: false,
    orderIssues: [],
    status: "ok",
    detail: "",
  },
  {
    fileName: "file7.xml",
    table: "XML3",
    MA_LK: "LK-N2",
    MA_BN: "BN-N2",
    HO_TEN: "BN Nhóm 1 B",
    STT: "2",
    MA_DICH_VU: "DV_KB_2",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Khám nội",
    TEN_VAT_TU: "",
    MA_NHOM: "1", // Nhóm 1 cùng máy và cùng thời điểm
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "",
    NGUOI_THUC_HIEN: "",
    MA_BENH: "",
    MA_BENH_YHCT: "",
    NGAY_YL: "202609010800",
    NGAY_TH_YL: "202609010830",
    NGAY_KQ: "202609010845",
    MA_MAY: "MAY.01.SN99",
    MA_HIEU_SP: "",
    TT_THAU: "",
    durationMinutes: 15,
    hasOrderWarning: false,
    hasEqualWarning: false,
    hasBedWarning: false,
    hasTtThauWarning: false,
    hasMaMayWarning: false,
    orderIssues: [],
    status: "ok",
    detail: "",
  },
];
const checkedNhom1 = addDuplicateMachineWarnings(mockRecordsNhom1);
assert.equal(checkedNhom1[0].hasDuplicateMachineWarning, undefined);
assert.equal(checkedNhom1[1].hasDuplicateMachineWarning, undefined);

// Test loại trừ cảnh báo mã máy với MA_NHOM = "10" (Vật tư đi kèm DVKT)
const sampleMandatoryServiceCode = DEFAULT_MANDATORY_MACHINE_SERVICES[0].code;

// Case 1: MA_NHOM = "10", MA_DICH_VU bắt buộc mã máy nhưng để trống MA_MAY -> KHÔNG cảnh báo mã máy
const recGroup10EmptyMachine = evaluateRecord(
  {
    MA_LK: "LK-G10-1",
    STT: "1",
    MA_DICH_VU: sampleMandatoryServiceCode,
    MA_VAT_TU: "VT01",
    TEN_DICH_VU: "Kim luồn tĩnh mạch",
    TEN_VAT_TU: "Kim luồn tĩnh mạch",
    MA_NHOM: "10",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "BS01",
    NGUOI_THUC_HIEN: "BS01",
    MA_BENH: "I10",
    MA_BENH_YHCT: "",
    NGAY_YL: "202609010800",
    NGAY_TH_YL: "202609010810",
    NGAY_KQ: "202609010820",
    MA_MAY: "",
    MA_HIEU_SP: "",
    TT_THAU: "01/2026/Goi1",
  },
  "test.xml",
);
assert.equal(recGroup10EmptyMachine.hasMaMayWarning, false);
assert.ok(!recGroup10EmptyMachine.detail.includes("MA_MAY rỗng"));

// Case 2: MA_NHOM = "10", MA_MAY sai định dạng -> KHÔNG cảnh báo mã máy
const recGroup10InvalidMachine = evaluateRecord(
  {
    MA_LK: "LK-G10-2",
    STT: "2",
    MA_DICH_VU: "VT_KHAC",
    MA_VAT_TU: "VT02",
    TEN_DICH_VU: "Bông băng cồn gạc",
    TEN_VAT_TU: "Bông băng cồn gạc",
    MA_NHOM: "10",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "BS01",
    NGUOI_THUC_HIEN: "BS01",
    MA_BENH: "I10",
    MA_BENH_YHCT: "",
    NGAY_YL: "202609010800",
    NGAY_TH_YL: "202609010810",
    NGAY_KQ: "202609010820",
    MA_MAY: "MAY_KHONG_CHUAN_123",
    MA_HIEU_SP: "",
    TT_THAU: "01/2026/Goi1",
  },
  "test.xml",
);
assert.equal(recGroup10InvalidMachine.hasMaMayWarning, false);
assert.ok(!recGroup10InvalidMachine.detail.includes("sai định dạng chuẩn"));

// Case 3: So sánh với MA_NHOM = "2", dịch vụ bắt buộc rỗng MA_MAY -> PHẢI cảnh báo mã máy
const recGroup2EmptyMachine = evaluateRecord(
  {
    MA_LK: "LK-G2",
    STT: "3",
    MA_DICH_VU: sampleMandatoryServiceCode,
    MA_VAT_TU: "",
    TEN_DICH_VU: "Chụp X-quang",
    TEN_VAT_TU: "",
    MA_NHOM: "2",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "BS01",
    NGUOI_THUC_HIEN: "BS01",
    MA_BENH: "I10",
    MA_BENH_YHCT: "",
    NGAY_YL: "202609010800",
    NGAY_TH_YL: "202609010810",
    NGAY_KQ: "202609010820",
    MA_MAY: "",
    MA_HIEU_SP: "",
    TT_THAU: "",
  },
  "test.xml",
);
assert.equal(recGroup2EmptyMachine.hasMaMayWarning, true);
assert.ok(recGroup2EmptyMachine.detail.includes("MA_MAY rỗng"));

// Case 4: MA_NHOM = "10" cùng máy và cùng thời điểm TH_YL với bản ghi khác -> Không bị cảnh báo trùng máy
const mockRecordsNhom10Dups = [
  {
    fileName: "file8.xml",
    table: "XML3",
    MA_LK: "LK-N10-1",
    MA_BN: "BN-N10-1",
    HO_TEN: "BN Nhóm 10 A",
    STT: "1",
    MA_DICH_VU: "VT_01",
    MA_VAT_TU: "VT_01",
    TEN_DICH_VU: "Vật tư 1",
    TEN_VAT_TU: "Vật tư 1",
    MA_NHOM: "10",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "",
    NGUOI_THUC_HIEN: "",
    MA_BENH: "",
    MA_BENH_YHCT: "",
    NGAY_YL: "202609010800",
    NGAY_TH_YL: "202609010830",
    NGAY_KQ: "202609010845",
    MA_MAY: "XQ.3[KHOAN].SN01",
    MA_HIEU_SP: "",
    TT_THAU: "Goi1",
    durationMinutes: 15,
    hasOrderWarning: false,
    hasEqualWarning: false,
    hasBedWarning: false,
    hasTtThauWarning: false,
    hasMaMayWarning: false,
    orderIssues: [],
    status: "ok",
    detail: "",
  },
  {
    fileName: "file9.xml",
    table: "XML3",
    MA_LK: "LK-N10-2",
    MA_BN: "BN-N10-2",
    HO_TEN: "BN Nhóm 10 B",
    STT: "2",
    MA_DICH_VU: "VT_02",
    MA_VAT_TU: "VT_02",
    TEN_DICH_VU: "Vật tư 2",
    TEN_VAT_TU: "Vật tư 2",
    MA_NHOM: "10",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "",
    NGUOI_THUC_HIEN: "",
    MA_BENH: "",
    MA_BENH_YHCT: "",
    NGAY_YL: "202609010800",
    NGAY_TH_YL: "202609010830",
    NGAY_KQ: "202609010845",
    MA_MAY: "XQ.3[KHOAN].SN01",
    MA_HIEU_SP: "",
    TT_THAU: "Goi1",
    durationMinutes: 15,
    hasOrderWarning: false,
    hasEqualWarning: false,
    hasBedWarning: false,
    hasTtThauWarning: false,
    hasMaMayWarning: false,
    orderIssues: [],
    status: "ok",
    detail: "",
  },
];
const checkedNhom10 = addDuplicateMachineWarnings(mockRecordsNhom10Dups);
assert.equal(checkedNhom10[0].hasDuplicateMachineWarning, undefined);
assert.equal(checkedNhom10[1].hasDuplicateMachineWarning, undefined);

// Test DuplicateMachineInfo details
assert.ok(Array.isArray(checkedMachines[0].duplicateMachineInfo));
assert.equal(checkedMachines[0].duplicateMachineInfo.length, 1);
assert.equal(checkedMachines[0].duplicateMachineInfo[0].machineCode, "XQ.3[KHOAN].SN01");
assert.equal(checkedMachines[0].duplicateMachineInfo[0].isSamePatient, false);
assert.equal(checkedMachines[0].duplicateMachineInfo[0].peerMaLk, "LK-M2");

// Test categories
assert.equal(getXml3RecordCategory(checkedMachines[0]), "dupMachine");
assert.equal(
  getValidationWarningCategory({
    source: "XML3",
    detailIndex: "1",
    MA_LK: "LK-01",
    message: "DVKT trùng thời gian thực hiện y lệnh cho một hoặc nhiều người bệnh trên cùng mã máy",
  }),
  "dupMachine",
);
assert.equal(
  getValidationWarningCategory({
    source: "XML1",
    detailIndex: "1",
    MA_LK: "LK-01",
    message: "Số định danh / CCCD không hợp lệ (dưới 12 ký tự)",
  }),
  "cccd",
);
assert.equal(
  getValidationWarningCategory({
    source: "XML1",
    detailIndex: "1",
    MA_LK: "LK-01",
    message:
      "Sai mã đối tượng KCB: Bệnh nhân có mã bệnh [C50.1] thuộc Phụ lục II Thông tư 01/2025/TT-BYT nhưng đang khai MA_DOITUONG_KCB là '1.15'. Gợi ý: Điều chỉnh sang mã 1.16",
  }),
  "doiTuongKcb",
);
assert.equal(
  getValidationWarningCategory({
    source: "XML1",
    detailIndex: "1",
    MA_LK: "LK-01",
    message:
      "Trẻ sơ sinh điều trị ngay sau sinh: NGAY_VAO trùng hoặc cách NGAY_SINH trong vòng 28 ngày nhưng MA_DOITUONG_KCB đang khai là '1.1'. Gợi ý: Điều chỉnh sang mã đối tượng '1.7'",
  }),
  "doiTuongKcb",
);

// Test color config & load
assert.equal(Object.keys(DEFAULT_WARNING_COLORS).length, 16);
assert.equal(Object.keys(WARNING_CATEGORY_CONFIG).length, 16);
assert.equal(typeof DEFAULT_WARNING_COLORS.timeOverlap, "string");
assert.equal(typeof DEFAULT_WARNING_COLORS.doiTuongKcb, "string");
assert.equal(typeof DEFAULT_WARNING_COLORS.icd9, "string");
const colors = loadWarningColors();
assert.equal(typeof colors.dupMachine, "string");
assert.equal(typeof colors.overMax, "string");
assert.equal(colors.dupMachine, DEFAULT_WARNING_COLORS.dupMachine);

// Test createDuplicateMachineWorkbook
const mockPatients = new Map([
  [
    "LK-M1",
    {
      MA_LK: "LK-M1",
      MA_BN: "BN-01",
      HO_TEN: "Bệnh nhân 1",
      SO_CCCD: "001234567890",
      MA_THE_BHYT: "DN4010123456789",
    },
  ],
  [
    "LK-M2",
    {
      MA_LK: "LK-M2",
      MA_BN: "BN-02",
      HO_TEN: "Bệnh nhân 2",
      SO_CCCD: "001234567891",
      MA_THE_BHYT: "DN4010123456790",
    },
  ],
]);
const wb = await createDuplicateMachineWorkbook(checkedMachines, mockPatients);
assert.equal(wb.worksheets.length, 2);
assert.equal(wb.worksheets[0].name, "Tóm tắt");
assert.equal(wb.worksheets[1].name, "Đối chiếu trùng máy");
assert.ok(wb.worksheets[1].rowCount > 1);

// Test getRecordStatusLabel
assert.equal(getRecordStatusLabel(checkedMachines[0]), "TRÙNG MÁY");
assert.equal(
  getRecordStatusLabel({
    ...checkedMachines[0],
    hasDuplicateMachineWarning: false,
    hasZ000Warning: true,
    detail: "Phát hiện mã bệnh Z30.1",
  }),
  "Z30.1",
);
assert.equal(
  getRecordStatusLabel({
    ...checkedMachines[0],
    hasDuplicateMachineWarning: false,
    hasZ000Warning: true,
    detail: "Phát hiện mã bệnh Z00.0",
  }),
  "Z00.0",
);
assert.equal(
  getRecordStatusLabel({
    ...checkedMachines[0],
    hasDuplicateMachineWarning: false,
    durationMinutes: 85,
    status: "warning",
  }),
  "VƯỢT MAX",
);
assert.equal(
  getRecordStatusLabel({
    ...checkedMachines[0],
    hasDuplicateMachineWarning: false,
    durationMinutes: 6,
    serviceRule: { minMinutes: 8, maxMinutes: 60 },
    status: "warning",
  }),
  "DƯỚI MIN",
);
assert.equal(
  getRecordStatusLabel({
    ...checkedMachines[0],
    hasDuplicateMachineWarning: false,
    durationMinutes: 0,
    serviceRule: { minMinutes: 1, maxMinutes: 60 },
    status: "warning",
  }),
  "THỜI LƯỢNG 0",
);
assert.equal(
  getRecordStatusLabel({
    ...checkedMachines[0],
    MA_NHOM: "15",
    durationMinutes: 1440,
    hasDuplicateMachineWarning: false,
    status: "ok",
  }),
  "ĐẠT",
);
assert.equal(
  getXml3RecordCategory({
    ...checkedMachines[0],
    MA_NHOM: "15",
    durationMinutes: 1440,
    hasDuplicateMachineWarning: false,
    status: "ok",
    detail: "Thời gian: 1440 phút (Không áp dụng cảnh báo thời lượng DVKT)",
  }),
  "all",
);
assert.equal(
  getRecordStatusLabel({
    ...checkedMachines[0],
    hasDuplicateMachineWarning: false,
    status: "ok",
  }),
  "ĐẠT",
);

// Test quy tắc XML7: NGOAITRU_TUNGAY không được nhỏ hơn NGAY_RA
function createMockXml7Element(maLk, ngoaiTruTuNgay, ngayRa = "", stt = "1") {
  const map = new Map([
    ["STT", stt],
    ["MA_LK", maLk],
    ["NGOAITRU_TUNGAY", ngoaiTruTuNgay],
    ["NGAY_RA", ngayRa],
  ]);
  return {
    tagName: "CHI_TIEU_DU_LIEU_GIAY_RA_VIEN",
    children: Array.from(map.entries()).map(([tag, text]) => ({
      tagName: tag,
      textContent: text,
    })),
    getElementsByTagName(tag) {
      const val = map.get(tag);
      return val !== undefined ? [{ textContent: val }] : [];
    },
  };
}

const mockXml7Patients = new Map([
  [
    "LK-701",
    {
      MA_LK: "LK-701",
      MA_BN: "BN-701",
      HO_TEN: "Nguyễn Văn Ra Viện",
      NGAY_VAO: "202611010800",
      NGAY_RA: "202611041600",
    },
  ],
  [
    "LK-702",
    {
      MA_LK: "LK-702",
      MA_BN: "BN-702",
      HO_TEN: "Trần Thị Ngoại Trú Đạt",
      NGAY_VAO: "202611010800",
      NGAY_RA: "202611041600",
    },
  ],
  [
    "LK-703",
    {
      MA_LK: "LK-703",
      MA_BN: "BN-703",
      HO_TEN: "Lê Văn Hưởng Ngoại Trú Sớm",
      NGAY_VAO: "202611010800",
      NGAY_RA: "202611041600",
    },
  ],
]);

const mockXml7Doc = {
  getElementsByTagName(tag) {
    if (tag === "CHI_TIEU_DU_LIEU_GIAY_RA_VIEN") {
      return [
        createMockXml7Element("LK-701", "20261102", "202611041600", "1"), // 02/11 < 04/11 -> Lỗi
        createMockXml7Element("LK-702", "20261105", "202611041600", "2"), // 05/11 >= 04/11 -> Đạt (+1 ngày)
        createMockXml7Element("LK-703", "20261103", "", "3"), // Lấy NGAY_RA từ patient (04/11): 03/11 < 04/11 -> Lỗi
      ];
    }
    return [];
  },
};

const xml7Warnings = readXml7Warnings(mockXml7Doc, mockXml7Patients);
assert.equal(xml7Warnings.length, 2, "XML7 phải phát hiện chính xác 2 ca vi phạm ngày ngoại trú");

const wLk701 = xml7Warnings.find((w) => w.MA_LK === "LK-701");
assert.ok(wLk701, "Phải có cảnh báo cho LK-701");
assert.ok(wLk701.message.includes("NGOAITRU_TUNGAY (02/11/2026) không được nhỏ hơn"));
assert.ok(wLk701.message.includes("NGAY_RA (04/11/2026)"));
assert.ok(wLk701.message.includes("05/11/2026"), "Gợi ý phải là +1 ngày sau ra viện: 05/11/2026");

const wLk703 = xml7Warnings.find((w) => w.MA_LK === "LK-703");
assert.ok(wLk703, "Phải có cảnh báo cho LK-703 khi fallback lấy NGAY_RA từ XML1 patient");
assert.ok(wLk703.message.includes("05/11/2026"));

// 27. Kiểm tra rà soát và cảnh báo Giường nằm ghép & Tiền giường (KT251 - Thông tư 39/2024/TT-BYT)
const baseBedRecord = {
  fileName: "test_bed.xml",
  table: "XML3",
  STT: "1",
  MA_DICH_VU: "14.01",
  MA_VAT_TU: "",
  TEN_DICH_VU: "Tiền giường bệnh nội khoa loại 1",
  TEN_VAT_TU: "",
  MA_NHOM: "14",
  MA_BAC_SI: "BS01",
  NGUOI_THUC_HIEN: "",
  MA_BENH: "I10",
  MA_BENH_YHCT: "",
  NGAY_YL: "202611040700",
  MA_MAY: "",
  MA_HIEU_SP: "",
  TT_THAU: "",
  SO_LUONG: 1,
  DON_GIA: 250000,
  TYLE_TT: 100,
  THANH_TIEN: 250000,
  MUC_HUONG: 100,
  rawXml: "<CHI_TIET_DVKT/>",
};

// Case 1: Giường ghép 2 người (giao nhau 6 giờ > 4 giờ), đề nghị 100% -> Giữ lại 1 giường cao nhất/vào trước (0 đ), xuất toán giường sau (250.000 đ)
const bedRec1 = {
  ...baseBedRecord,
  MA_LK: "LK-BED-01",
  MA_BN: "BN-BED-01",
  HO_TEN: "Bệnh nhân Ghép A",
  MA_KHOA: "K01",
  MA_GIUONG: "G001",
  NGAY_TH_YL: "202611041000",
  NGAY_KQ: "202611041800",
};
const bedRec2 = {
  ...baseBedRecord,
  STT: "2",
  MA_LK: "LK-BED-02",
  MA_BN: "BN-BED-02",
  HO_TEN: "Bệnh nhân Ghép B",
  MA_KHOA: "K01",
  MA_GIUONG: "G001",
  NGAY_TH_YL: "202611041200",
  NGAY_KQ: "202611042000",
};

const bedCheckResult1 = addBedWarnings([bedRec1, bedRec2]);
assert.equal(bedCheckResult1.length, 2);
assert.equal(bedCheckResult1[0].hasBedWarning, true);
assert.equal(bedCheckResult1[0].bedWarningType, "bed-sharing");
assert.equal(bedCheckResult1[0].bedSharingCount, 2);
assert.equal(bedCheckResult1[0].isRetainedBed, true);
assert.equal(bedCheckResult1[0].potentialBedRefusal, 0);
assert.equal(bedCheckResult1[0].bedOverlapHours, 6);
assert.equal(bedCheckResult1[0].bedSharingInfo?.length, 1);
assert.equal(bedCheckResult1[0].bedSharingInfo?.[0].peerMaLk, "LK-BED-02");
assert.ok(bedCheckResult1[0].MA_GIUONG_TRUNG?.includes("G001"));
assert.ok(bedCheckResult1[0].detail.includes("Hồ sơ trùng ghép"));
assert.equal(bedCheckResult1[1].hasBedWarning, true);
assert.equal(bedCheckResult1[1].isRetainedBed, false);
assert.equal(bedCheckResult1[1].potentialBedRefusal, 250000);

// Case 2: Giường ghép từ 3 người trở lên (giao nhau > 4 giờ) -> Giữ lại 1 giường cao nhất, xuất toán các giường sau
const bedRec3 = {
  ...baseBedRecord,
  STT: "3",
  MA_LK: "LK-BED-03",
  MA_BN: "BN-BED-03",
  HO_TEN: "Bệnh nhân Ghép C",
  MA_KHOA: "K01",
  MA_GIUONG: "G001",
  NGAY_TH_YL: "202611041100",
  NGAY_KQ: "202611041900",
};

const bedCheckResult2 = addBedWarnings([bedRec1, bedRec2, bedRec3]);
assert.equal(bedCheckResult2[0].bedSharingCount, 3);
assert.equal(bedCheckResult2[0].isRetainedBed, true);
assert.equal(bedCheckResult2[0].potentialBedRefusal, 0);
assert.equal(bedCheckResult2[1].isRetainedBed, false);
assert.equal(bedCheckResult2[1].potentialBedRefusal, 250000);
assert.equal(bedCheckResult2[2].isRetainedBed, false);
assert.equal(bedCheckResult2[2].potentialBedRefusal, 250000);

// Case 3: Giao nhau <= 4 giờ (ví dụ 180 phút: từ 12:00 đến 15:00) -> Không coi là giường nằm ghép theo KT251
const bedRecShort1 = {
  ...baseBedRecord,
  MA_LK: "LK-SHORT-01",
  MA_BN: "BN-SHORT-01",
  MA_KHOA: "K02",
  MA_GIUONG: "G002",
  NGAY_TH_YL: "202611040800",
  NGAY_KQ: "202611041500",
};
const bedRecShort2 = {
  ...baseBedRecord,
  STT: "2",
  MA_LK: "LK-SHORT-02",
  MA_BN: "BN-SHORT-02",
  MA_KHOA: "K02",
  MA_GIUONG: "G002",
  NGAY_TH_YL: "202611041200",
  NGAY_KQ: "202611042000",
};
const bedCheckResultShort = addBedWarnings([bedRecShort1, bedRecShort2]);
assert.equal(bedCheckResultShort[0].hasBedWarning ?? false, false);
assert.equal(bedCheckResultShort[1].hasBedWarning ?? false, false);

// Case 4: Chi phí ngày giường (MA_NHOM = 15) nhưng thiếu MA_GIUONG -> Cảnh báo missing-bed-code
const bedRecMissingCode = {
  ...baseBedRecord,
  MA_NHOM: "15",
  MA_GIUONG: "",
};
const bedCheckResultMissing = addBedWarnings([bedRecMissingCode]);
assert.equal(bedCheckResultMissing[0].hasBedWarning, true);
assert.equal(bedCheckResultMissing[0].bedWarningType, "missing-bed-code");
assert.ok(bedCheckResultMissing[0].detail.includes("thiếu MA_GIUONG"));

// Case 5: Xuất file đối chiếu Excel KT251 qua createBedSharingWorkbook
const bedWorkbook = await createBedSharingWorkbook(bedCheckResult2);
assert.ok(bedWorkbook, "Phải tạo được workbook đối chiếu KT251");
assert.equal(bedWorkbook.worksheets.length, 2);
assert.equal(bedWorkbook.worksheets[0].name, "Tổng hợp KT251");
assert.equal(bedWorkbook.worksheets[1].name, "Chi tiết giường ghép KT251");
assert.ok(bedWorkbook.worksheets[0].rowCount >= 9);
assert.ok(bedWorkbook.worksheets[1].rowCount >= 4);

// Case 6: Giường gối đầu liên tiếp nhiều ngày (>= 2 ngày) giữa BN A và BN B trên cùng giường G001
const bedRecMultiA1 = {
  ...baseBedRecord,
  MA_LK: "LK-MULTI-A",
  MA_BN: "BN-MULTI-A",
  HO_TEN: "Bệnh nhân Gối Đầu A",
  MA_KHOA: "K33",
  MA_GIUONG: "H010",
  NGAY_TH_YL: "202611041000",
  NGAY_KQ: "202611041800",
};
const bedRecMultiA2 = {
  ...baseBedRecord,
  STT: "2",
  MA_LK: "LK-MULTI-A",
  MA_BN: "BN-MULTI-A",
  HO_TEN: "Bệnh nhân Gối Đầu A",
  MA_KHOA: "K33",
  MA_GIUONG: "H010",
  NGAY_TH_YL: "202611051000",
  NGAY_KQ: "202611051800",
};
const bedRecMultiB1 = {
  ...baseBedRecord,
  STT: "3",
  MA_LK: "LK-MULTI-B",
  MA_BN: "BN-MULTI-B",
  HO_TEN: "Bệnh nhân Gối Đầu B",
  MA_KHOA: "K33",
  MA_GIUONG: "H010",
  NGAY_TH_YL: "202611041200",
  NGAY_KQ: "202611042000",
};
const bedRecMultiB2 = {
  ...baseBedRecord,
  STT: "4",
  MA_LK: "LK-MULTI-B",
  MA_BN: "BN-MULTI-B",
  HO_TEN: "Bệnh nhân Gối Đầu B",
  MA_KHOA: "K33",
  MA_GIUONG: "H010",
  NGAY_TH_YL: "202611051200",
  NGAY_KQ: "202611052000",
};

const bedCheckResultMulti = addBedWarnings([
  bedRecMultiA1,
  bedRecMultiA2,
  bedRecMultiB1,
  bedRecMultiB2,
]);
assert.equal(bedCheckResultMulti.length, 4);
assert.equal(bedCheckResultMulti[0].bedWarningType, "multi-day-overlap");
assert.equal(bedCheckResultMulti[0].bedOverlapDaysCount, 2);
assert.ok(bedCheckResultMulti[0].MA_GIUONG_TRUNG?.includes("gối 2 ngày"));
assert.ok(bedCheckResultMulti[0].detail.includes("Giường gối đầu liên tiếp 2 ngày"));

// Case 7: Trùng số phút chuyển tiếp kê giường của cùng một bệnh nhân (12:00 -> 12:00)
const bedRecSamePat1 = {
  ...baseBedRecord,
  STT: "10",
  MA_LK: "LK-SAME-01",
  MA_BN: "BN-SAME-01",
  HO_TEN: "Bệnh nhân Trùng Phút",
  MA_KHOA: "K02",
  MA_GIUONG: "H006",
  NGAY_TH_YL: "202611011200",
  NGAY_KQ: "202611021200",
};
const bedRecSamePat2 = {
  ...baseBedRecord,
  STT: "11",
  MA_LK: "LK-SAME-01",
  MA_BN: "BN-SAME-01",
  HO_TEN: "Bệnh nhân Trùng Phút",
  MA_KHOA: "K02",
  MA_GIUONG: "H006",
  NGAY_TH_YL: "202611021200",
  NGAY_KQ: "202611031200",
};

const bedCheckResultSamePat = addBedWarnings([bedRecSamePat1, bedRecSamePat2]);
assert.equal(bedCheckResultSamePat[0].hasBedWarning, true);
assert.equal(bedCheckResultSamePat[0].bedWarningType, "minute-duplicate");
assert.equal(bedCheckResultSamePat[1].hasBedWarning, true);
assert.equal(bedCheckResultSamePat[1].bedWarningType, "minute-duplicate");
assert.ok(bedCheckResultSamePat[1].MA_GIUONG_TRUNG?.includes("Trùng phút STT 10"));
assert.ok(bedCheckResultSamePat[1].detail.includes("Trùng số phút chuyển tiếp kê giường"));

// Case 7b: Chồng lấn thời gian kê nhiều giường cùng 1 BN (Ngày giường > 1 / DTsheet45) - Ca Triệu Thị Bình
const bedRecMultiSamePat1 = {
  ...baseBedRecord,
  STT: "16",
  MA_LK: "2431676",
  MA_BN: "BA26183866",
  HO_TEN: "TRIỆU THỊ BÌNH",
  MA_KHOA: "K27",
  MA_GIUONG: "G_SAN_01",
  MA_DICH_VU: "K27.NO2",
  TEN_DICH_VU: "Giường Nội khoa loại 2 - Khoa Phụ - Sản",
  DON_GIA: 250000,
  SO_LUONG: 1,
  NGAY_YL: "202611230758",
  NGAY_TH_YL: "202611230758",
  NGAY_KQ: "202611240700",
};
const bedRecMultiSamePat2 = {
  ...baseBedRecord,
  STT: "15",
  MA_LK: "2431676",
  MA_BN: "BA26183866",
  HO_TEN: "TRIỆU THỊ BÌNH",
  MA_KHOA: "K27",
  MA_GIUONG: "G_SAN_01",
  MA_DICH_VU: "K27.NO2",
  TEN_DICH_VU: "Giường Nội khoa loại 2 - Khoa Phụ - Sản",
  DON_GIA: 250000,
  SO_LUONG: 1,
  NGAY_YL: "202611231032",
  NGAY_TH_YL: "202611231032",
  NGAY_KQ: "202611240700",
};

const bedCheckResultMultiSame = addBedWarnings([bedRecMultiSamePat1, bedRecMultiSamePat2]);
assert.equal(bedCheckResultMultiSame.length, 2);
// Dòng 1 (bắt đầu sớm hơn 07:58) được giữ lại thanh toán (0 đ xuất toán)
assert.equal(bedCheckResultMultiSame[0].hasBedWarning, true);
assert.equal(bedCheckResultMultiSame[0].bedWarningType, "multiple-beds");
assert.equal(bedCheckResultMultiSame[0].bedAuditAction, "retained");
assert.equal(bedCheckResultMultiSame[0].isRetainedBed, true);
assert.equal(bedCheckResultMultiSame[0].potentialBedRefusal, 0);
assert.equal(getRecordStatusLabel(bedCheckResultMultiSame[0]), "NGÀY GIƯỜNG > 1");
assert.equal(getXml3RecordCategory(bedCheckResultMultiSame[0]), "multipleBeds");
assert.ok(bedCheckResultMultiSame[0].detail.includes("Số lượng giường trong ngày lớn hơn 01"));
assert.ok(bedCheckResultMultiSame[0].detail.includes("Giữ lại thanh toán"));

// Dòng 2 (bắt đầu sau 10:32, chồng lấn 1228 phút) bị xuất toán
assert.equal(bedCheckResultMultiSame[1].hasBedWarning, true);
assert.equal(bedCheckResultMultiSame[1].bedWarningType, "multiple-beds");
assert.equal(bedCheckResultMultiSame[1].bedAuditAction, "rejected");
assert.equal(bedCheckResultMultiSame[1].isRetainedBed, false);
assert.equal(bedCheckResultMultiSame[1].potentialBedRefusal, 250000);
assert.equal(getRecordStatusLabel(bedCheckResultMultiSame[1]), "NGÀY GIƯỜNG > 1 (XT)");
assert.equal(getXml3RecordCategory(bedCheckResultMultiSame[1]), "multipleBeds");
assert.ok(bedCheckResultMultiSame[1].detail.includes("Số lượng giường trong ngày lớn hơn 01"));
assert.ok(bedCheckResultMultiSame[1].detail.includes("NGUY CƠ XUẤT TOÁN"));

// Case 8: Thời gian kết thúc kê giường vượt quá thời gian ra viện của bệnh nhân (NGAY_RA)
const bedRecExceedDischarge = {
  ...baseBedRecord,
  STT: "15",
  MA_LK: "LK-EXCEED-01",
  MA_BN: "BN-EXCEED-01",
  HO_TEN: "Bệnh nhân Vượt Giờ Ra",
  MA_KHOA: "K33",
  MA_GIUONG: "H012",
  NGAY_TH_YL: "202611100800",
  NGAY_KQ: "202611101400", // Kê giường đến 14:00
  patient: {
    MA_LK: "LK-EXCEED-01",
    MA_BN: "BN-EXCEED-01",
    HO_TEN: "Bệnh nhân Vượt Giờ Ra",
    NGAY_RA: "202611101130", // Ra viện lúc 11:30
  },
};
const bedCheckResultExceed = addBedWarnings([bedRecExceedDischarge]);
assert.equal(bedCheckResultExceed[0].hasBedWarning, true);
assert.equal(bedCheckResultExceed[0].bedWarningType, "bed-exceeds-discharge");
assert.ok(bedCheckResultExceed[0].MA_GIUONG_TRUNG?.includes("vượt ra viện"));
assert.ok(bedCheckResultExceed[0].detail.includes("vượt quá thời gian ra viện"));

// ===========================================================================
// KIỂM TRA PHỤ LỤC II THÔNG TƯ 01/2025/TT-BYT & QUYẾT ĐỊNH 3276/QĐ-BYT
// ===========================================================================
// 1. Kiểm tra khớp danh mục bệnh Phụ lục II TT 01/2025/TT-BYT
const matchC50 = checkPatientDiseasesTt01("C50.1", "");
assert.equal(matchC50.hasAppendix2Disease, true);
assert.equal(matchC50.matchedDiseases[0].matchedCode, "C50.1");

const matchN18 = checkPatientDiseasesTt01("I10", "N18.4;E11");
assert.equal(matchN18.hasAppendix2Disease, true);
assert.equal(matchN18.matchedDiseases[0].matchedCode, "N18.4");

const matchNormal = checkPatientDiseasesTt01("J00", "K29;R50");
assert.equal(matchNormal.hasAppendix2Disease, false);
assert.equal(matchNormal.matchedDiseases.length, 0);

// 2. Kiểm tra XML1 đối chiếu MA_DOITUONG_KCB (1.15 -> 1.16 cho bệnh Phụ lục II)
function createXml1DoiTuongElement(
  maLk,
  maDoiTuong,
  maBenh,
  maBenhKt = "",
  ngaySinh = "",
  ngayVao = "",
) {
  const map = new Map([
    ["MA_LK", maLk],
    ["MA_BN", "BN-" + maLk],
    ["HO_TEN", "Bệnh nhân " + maLk],
    ["MA_DOITUONG_KCB", maDoiTuong],
    ["MA_BENH", maBenh],
    ["MA_BENH_KT", maBenhKt],
    ["NGAY_SINH", ngaySinh],
    ["NGAY_VAO", ngayVao],
  ]);
  return {
    tagName: "TONG_HOP",
    children: Array.from(map.entries()).map(([tag, text]) => ({
      tagName: tag,
      textContent: text,
    })),
    getElementsByTagName(tag) {
      const val = map.get(tag);
      return val !== undefined ? [{ textContent: val }] : [];
    },
  };
}

const mockDocDoiTuong = {
  getElementsByTagName() {
    return [
      // BN ung thư vú C50.1 nhưng khai mã 1.15 -> Cảnh báo gợi ý đổi sang 1.16
      createXml1DoiTuongElement("LK-DT-01", "1.15", "C50.1"),
      // BN khai 1.16 nhưng mã bệnh bình thường J00 -> Cảnh báo không thuộc Phụ lục II
      createXml1DoiTuongElement("LK-DT-02", "1.16", "J00"),
      // Trẻ sơ sinh có ngày sinh trùng ngày vào viện (20261115) khai mã 1.1 -> Cảnh báo gợi ý đổi sang 1.7
      createXml1DoiTuongElement("LK-DT-03", "1.1", "P07", "", "202611150200", "202611150800"),
      // Trẻ sinh khác ngày vào viện (sinh 01/09, vào 01/11) khai mã 1.7 -> Cảnh báo không hợp lệ, gợi ý về 1.15
      createXml1DoiTuongElement("LK-DT-04", "1.7", "J20", "", "202609010000", "202611010800"),
      // Trẻ sinh khác ngày vào viện (sinh 10/11, vào 15/11) khai mã 1.15 -> KHÔNG cảnh báo 1.7
      createXml1DoiTuongElement("LK-DT-03B", "1.15", "J00", "", "202611100000", "202611150800"),
      // BN khai 1.16 đúng chuẩn với N18.5 -> Không có cảnh báo sai đối tượng
      createXml1DoiTuongElement("LK-DT-05", "1.16", "N18.5"),
      // BN cấp cứu khai mã đối tượng 2 có bệnh ung thư C50.1 -> Ưu tiên cấp cứu, KHÔNG cảnh báo đổi sang 1.16
      createXml1DoiTuongElement("LK-DT-07", "2", "C50.1"),
      createXml1DoiTuongElement("LK-DT-08", "2.1", "C50.1"),
      createXml1DoiTuongElement("LK-DT-09", "02", "C50.1"),
    ];
  },
};

const dtWarnings = readXml1Warnings(mockDocDoiTuong);
const wDt01 = dtWarnings.find((w) => w.MA_LK === "LK-DT-01");
assert.ok(wDt01);
assert.equal(getValidationWarningCategory(wDt01), "doiTuongKcb");
assert.ok(wDt01.message.includes("Phụ lục II"));
assert.ok(wDt01.message.includes("1.16"));
assert.equal(wDt01.suggestedCode, "1.16");

const wDt02 = dtWarnings.find((w) => w.MA_LK === "LK-DT-02");
assert.ok(wDt02);
assert.equal(getValidationWarningCategory(wDt02), "doiTuongKcb");
assert.ok(wDt02.message.includes("Mã đối tượng 1.16: Mã bệnh chính"));
assert.ok(wDt02.message.includes("PHẢI THUỘC Phụ lục 2"));
assert.ok(wDt02.message.includes("Gợi ý: Điều chỉnh sang mã 1.15"));
assert.equal(wDt02.suggestedCode, "1.15");

const wDt03 = dtWarnings.find((w) => w.MA_LK === "LK-DT-03");
assert.ok(wDt03);
assert.equal(getValidationWarningCategory(wDt03), "doiTuongKcb");
assert.ok(wDt03.message.includes("TRÙNG với ngày vào viện"));
assert.ok(wDt03.message.includes("1.7"));
assert.equal(wDt03.suggestedCode, "1.7");

const wDt04 = dtWarnings.find((w) => w.MA_LK === "LK-DT-04");
assert.ok(wDt04);
assert.equal(getValidationWarningCategory(wDt04), "doiTuongKcb");
assert.ok(wDt04.message.includes("KHÔNG TRÙNG với ngày vào viện"));
assert.equal(wDt04.suggestedCode, "1.15");

// LK-DT-03B: Ngày sinh khác ngày vào viện khai mã 1.15 -> Không bị gán cảnh báo 1.7
assert.equal(
  dtWarnings.some((w) => w.MA_LK === "LK-DT-03B" && w.MA_DICH_VU === "MA_DOITUONG_KCB"),
  false,
);

// LK-DT-05: Hợp lệ -> Không có cảnh báo đối tượng KCB
assert.equal(
  dtWarnings.some((w) => w.MA_LK === "LK-DT-05" && w.MA_DICH_VU === "MA_DOITUONG_KCB"),
  false,
);

// LK-DT-07, LK-DT-08, LK-DT-09: Cấp cứu (2, 2.1, 02) -> Ưu tiên cấp cứu, bỏ qua cảnh báo 1.16
assert.equal(
  dtWarnings.some((w) => w.MA_LK === "LK-DT-07" && w.MA_DICH_VU === "MA_DOITUONG_KCB"),
  false,
);
assert.equal(
  dtWarnings.some((w) => w.MA_LK === "LK-DT-08" && w.MA_DICH_VU === "MA_DOITUONG_KCB"),
  false,
);
assert.equal(
  dtWarnings.some((w) => w.MA_LK === "LK-DT-09" && w.MA_DICH_VU === "MA_DOITUONG_KCB"),
  false,
);

// Test tùy chọn checkMaBenhKtForDoiTuong
// Bệnh chính J18.1 (không thuộc PL2), bệnh kèm theo E11.7 (thuộc PL2)
const mockDocDoiTuongWithSub = {
  getElementsByTagName() {
    return [createXml1DoiTuongElement("LK-DT-06", "1.16", "J18.1", "E11.7")];
  },
};
// Mặc định (tắt): chỉ căn cứ MA_BENH_CHINH -> Báo lỗi đúng chuẩn!
const dtWarningsDefault = readXml1Warnings(mockDocDoiTuongWithSub);
const wDt06Default = dtWarningsDefault.find((w) => w.MA_LK === "LK-DT-06");
assert.ok(wDt06Default);
assert.ok(
  wDt06Default.message.includes("Mã đối tượng 1.16: Mã bệnh chính [J18.1] PHẢI THUỘC Phụ lục 2"),
);
assert.ok(wDt06Default.message.includes("Gợi ý: Điều chỉnh sang mã 1.15"));
assert.equal(wDt06Default.suggestedCode, "1.15");

// Khi bật tùy chọn checkMaBenhKtForDoiTuong: kiểm tra cả MA_BENH_KT -> Hợp lệ, không báo lỗi!
const dtWarningsWithSub = readXml1Warnings(mockDocDoiTuongWithSub, new Map(), undefined, {
  checkMaBenhKtForDoiTuong: true,
});
assert.equal(
  dtWarningsWithSub.some((w) => w.MA_LK === "LK-DT-06" && w.MA_DICH_VU === "MA_DOITUONG_KCB"),
  false,
);

// ===========================================================================
// KIỂM TRA ĐỐI CHIẾU MÃ MÁY XML3 VỚI BẢNG 6 THÔNG TƯ 12
// ===========================================================================
const mockTt12Unit = {
  unit: { maCskcb: "26066", tenCskcb: "BVĐK Lạc Việt Phúc Yên", capKcb: "co_ban" },
  bang1: [],
  bang2: [],
  bang3: [],
  bang4: [],
  bang5: [],
  bang6: [
    {
      stt: 1,
      tenTb: "Máy chụp cắt lớp vi tính",
      kyHieu: "Optima CT520",
      maMay: "26066.302.26066-23-0001",
      congTySx: "GE Healthcare",
      tuNgay: "20230101",
      denNgay: "20281231",
      maCskcb: "26066",
    },
    {
      stt: 2,
      tenTb: "Máy xét nghiệm cũ",
      kyHieu: "XN-01",
      maMay: "26066.301.OLD-001",
      congTySx: "Roche",
      tuNgay: "20200101",
      denNgay: "20251231", // Hết hạn từ cuối 2025
      maCskcb: "26066",
    },
  ],
};

// Case A: Mã máy tồn tại và còn hạn -> Hợp lệ
const resValidMachine = auditXml3MaMayWithTt12(
  "26066.302.26066-23-0001",
  "202611200830",
  mockTt12Unit,
);
assert.equal(resValidMachine.hasWarning, false);
assert.equal(resValidMachine.message, "");

// Case B: Mã máy không tồn tại trong Bảng 6 TT12 -> Cảnh báo
const resNotFoundMachine = auditXml3MaMayWithTt12(
  "26066.302.UNKNOWN-99",
  "202611200830",
  mockTt12Unit,
);
assert.equal(resNotFoundMachine.hasWarning, true);
assert.ok(resNotFoundMachine.message.includes("không tồn tại trong Bảng 6 TT12"));

// Case C: Mã máy đã hết hạn sử dụng (hết hạn cuối 2025, khám năm 2026) -> Cảnh báo
const resExpiredMachine = auditXml3MaMayWithTt12("26066.301.OLD-001", "202611200830", mockTt12Unit);
assert.equal(resExpiredMachine.hasWarning, true);
assert.ok(resExpiredMachine.message.includes("HẾT HẠN HIỆU LỰC TT12"));

// Case D: Hệ thống máy gồm nhiều serial theo QĐ 3176 (Cobas pro cơ sở 26193) -> Hợp lệ 100% không cảnh báo sai lệch
const mockTt12LacViet26193 = {
  unit: { maCskcb: "26193", tenCskcb: "Bệnh viện Hữu nghị Lạc Việt", capKcb: "co_ban" },
  bang1: [],
  bang2: [],
  bang3: [],
  bang4: [],
  bang5: [],
  bang6: [
    {
      stt: 1,
      tenTb: "Cobas pro",
      kyHieu: "792-0066;798-0041;792-0010;792-0070",
      maMay: "HTM.3[vontuco].C249-02;4275-07;22J2-07;22J2-01",
      congTySx: "Hitachi High-Tech Corporation",
      tuNgay: "20261117",
      denNgay: "",
      maCskcb: "26193",
    },
  ],
};

const resMultiSerialSystem = auditXml3MaMayWithTt12(
  "HTM.3[vontuco].C249-02;4275-07;22J2-07;22J2-01",
  "202611200830",
  mockTt12LacViet26193,
);
assert.equal(resMultiSerialSystem.hasWarning, false);
assert.equal(resMultiSerialSystem.message, "");
assert.equal(resMultiSerialSystem.machine?.tenTb, "Cobas pro");

// Case E: Hệ thống máy trong XML3 có khoảng trắng ngẫu nhiên quanh dấu chấm phẩy
const resMultiSerialSpaces = auditXml3MaMayWithTt12(
  "HTM.3[vontuco].C249-02; 4275-07; 22J2-07; 22J2-01",
  "202611200830",
  mockTt12LacViet26193,
);
assert.equal(resMultiSerialSpaces.hasWarning, false);

// Case F: Kiểm tra phân tách hàm splitMaMayToMachines theo chuẩn QĐ 3176
const splitMachines1 = splitMaMayToMachines("HTM.3[vontuco].C249-02;4275-07;22J2-07;22J2-01");
assert.deepEqual(splitMachines1, ["HTM.3[vontuco].C249-02;4275-07;22J2-07;22J2-01"]);

const splitMachines2 = splitMaMayToMachines("XQ.1.01;XQ.2.02");
assert.deepEqual(splitMachines2, ["XQ.1.01", "XQ.2.02"]);

// Case G: Kiểm tra isValidMaMay nhận diện đúng hệ thống máy nhiều serial theo QĐ 3176
assert.equal(isValidMaMay("HTM.3[vontuco].C249-02;4275-07;22J2-07;22J2-01"), true);

// 26. Kiểm tra rà soát trùng trong khoảng thời gian (Interval Overlap) giữa các nhóm DVKT
const mockOverlapRecords = [
  {
    fileName: "test_overlap.xml",
    table: "XML3",
    MA_LK: "LK-OVERLAP-1",
    MA_BN: "BN-OVERLAP-1",
    HO_TEN: "Bệnh nhân trùng khoảng thời gian",
    STT: "1",
    MA_DICH_VU: "DV_SA_01",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Siêu âm ổ bụng",
    TEN_VAT_TU: "",
    MA_NHOM: "2", // Nhóm 2 CĐHA
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "",
    NGUOI_THUC_HIEN: "",
    MA_BENH: "",
    MA_BENH_YHCT: "",
    NGAY_YL: "202611240800",
    NGAY_TH_YL: "202611240800",
    NGAY_KQ: "202611240830", // 08:00 - 08:30 (30 phút)
    hasOrderWarning: false,
    hasEqualWarning: false,
    hasBedWarning: false,
    hasTtThauWarning: false,
    hasMaMayWarning: false,
    orderIssues: [],
    status: "ok",
    detail: "",
  },
  {
    fileName: "test_overlap.xml",
    table: "XML3",
    MA_LK: "LK-OVERLAP-1",
    MA_BN: "BN-OVERLAP-1",
    HO_TEN: "Bệnh nhân trùng khoảng thời gian",
    STT: "2",
    MA_DICH_VU: "DV_NS_01",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Nội soi dạ dày",
    TEN_VAT_TU: "",
    MA_NHOM: "3", // Nhóm 3 TDCN (khác nhóm)
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "",
    NGUOI_THUC_HIEN: "",
    MA_BENH: "",
    MA_BENH_YHCT: "",
    NGAY_YL: "202611240810",
    NGAY_TH_YL: "202611240815",
    NGAY_KQ: "202611240845", // 08:15 - 08:45 (30 phút) -> trùng 08:15 - 08:30 (15 phút)
    hasOrderWarning: false,
    hasEqualWarning: false,
    hasBedWarning: false,
    hasTtThauWarning: false,
    hasMaMayWarning: false,
    orderIssues: [],
    status: "ok",
    detail: "",
  },
  {
    fileName: "test_overlap.xml",
    table: "XML3",
    MA_LK: "LK-OVERLAP-1",
    MA_BN: "BN-OVERLAP-1",
    HO_TEN: "Bệnh nhân trùng khoảng thời gian",
    STT: "3",
    MA_DICH_VU: "DV_XQ_01",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Chụp X-quang phổi",
    TEN_VAT_TU: "",
    MA_NHOM: "2", // Nhóm 2 CĐHA
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "",
    NGUOI_THUC_HIEN: "",
    MA_BENH: "",
    MA_BENH_YHCT: "",
    NGAY_YL: "202611240845",
    NGAY_TH_YL: "202611240845",
    NGAY_KQ: "202611240900", // 08:45 - 09:00 -> bắt đầu đúng lúc DV 2 kết thúc, KHÔNG trùng
    hasOrderWarning: false,
    hasEqualWarning: false,
    hasBedWarning: false,
    hasTtThauWarning: false,
    hasMaMayWarning: false,
    orderIssues: [],
    status: "ok",
    detail: "",
  },
];

const checkedOverlap = addTimeOverlapWarnings(mockOverlapRecords, { checkTimeOverlap: true });
assert.equal(checkedOverlap[0].hasTimeOverlapWarning, true);
assert.equal(checkedOverlap[1].hasTimeOverlapWarning, true);
assert.equal(checkedOverlap[2].hasTimeOverlapWarning, undefined); // Không trùng
assert.ok(checkedOverlap[0].detail.includes("Trùng khoảng thời gian thực hiện (15 phút)"));
assert.ok(checkedOverlap[0].detail.includes("[Trùng khác nhóm: Nhóm 3]"));
assert.ok(checkedOverlap[1].detail.includes("Trùng khoảng thời gian thực hiện (15 phút)"));
assert.ok(checkedOverlap[1].detail.includes("[Trùng khác nhóm: Nhóm 2]"));
assert.equal(getXml3RecordCategory(checkedOverlap[0]), "timeOverlap");
assert.equal(getRecordStatusLabel(checkedOverlap[0]), "TRÙNG KHOẢNG");

// Kiểm tra ưu tiên cảnh báo Vượt thời lượng và Thiếu thời gian lên trước Trùng khoảng
const overMaxWithOverlap = {
  ...checkedOverlap[0],
  status: "warning",
  durationMinutes: 95,
  detail: "Vượt ngưỡng thời gian 70 phút (thực tế 95 phút) · " + checkedOverlap[0].detail,
};
assert.equal(getXml3RecordCategory(overMaxWithOverlap), "overMax");
assert.equal(getRecordStatusLabel(overMaxWithOverlap), "VƯỢT MAX");

const missingWithOverlap = {
  ...checkedOverlap[1],
  status: "missing",
  durationMinutes: null,
  detail: "Thiếu thời gian thực hiện y lệnh hoặc kết quả · " + checkedOverlap[1].detail,
};
assert.equal(getXml3RecordCategory(missingWithOverlap), "underMin");
assert.equal(getRecordStatusLabel(missingWithOverlap), "THIẾU");

// Kiểm tra khi tắt tùy chọn checkTimeOverlap = false (làm sạch toàn bộ cờ và chuỗi trùng khoảng)
const disabledOverlap = addTimeOverlapWarnings(checkedOverlap, { checkTimeOverlap: false });
assert.equal(disabledOverlap[0].hasTimeOverlapWarning, false);
assert.equal(disabledOverlap[1].hasTimeOverlapWarning, false);
assert.equal(disabledOverlap[0].detail.includes("Trùng khoảng thời gian"), false);

// 27. Kiểm tra mã khoa XML1 nhiều khoa phân cách bằng dấu ';' (theo QĐ 3176/QĐ-BYT & QĐ 5937/QĐ-BYT)
function createMockXml1DeptElement(maLk, maKhoa, maCskcb = "26066") {
  const map = new Map([
    ["MA_LK", maLk],
    ["MA_BN", "BN-" + maLk],
    ["HO_TEN", "Bệnh nhân " + maLk],
    ["MA_CSKCB", maCskcb],
    ["MA_KHOA", maKhoa],
    ["SO_CCCD", "001200000001"],
    ["MA_DOITUONG_KCB", "1.1"],
  ]);
  return {
    tagName: "TONG_HOP",
    children: Array.from(map.entries()).map(([tag, text]) => ({
      tagName: tag,
      textContent: text,
    })),
    getElementsByTagName(tag) {
      const val = map.get(tag);
      return val !== undefined ? [{ textContent: val }] : [];
    },
  };
}

const mockDocMultiDept = {
  getElementsByTagName() {
    return [
      createMockXml1DeptElement("LK-MULTI-KHOA-1", "K01;02.11"),
      createMockXml1DeptElement("LK-MULTI-KHOA-2", "K01;KHOA_KHONG_TON_TAI_999"),
    ];
  },
};

const mockTt12WithBang1 = {
  ...mockTt12Unit,
  bang1: [{ stt: 1, maKhoa: "02.11", tenKhoa: "Khoa Nội tổng hợp" }],
};

const multiDeptWarnings = readXml1Warnings(mockDocMultiDept, new Map(), {
  26066: mockTt12WithBang1,
});

// LK-MULTI-KHOA-1: K01 là mã khoa loại trừ chuẩn Bộ Y tế, 02.11 có trong Bảng 1 mockTt12Unit -> KHÔNG cảnh báo mã khoa!
const wValid = multiDeptWarnings.find(
  (w) => w.MA_LK === "LK-MULTI-KHOA-1" && w.MA_DICH_VU === "MA_KHOA",
);
assert.equal(wValid, undefined);

// LK-MULTI-KHOA-2: K01 hợp lệ, KHOA_KHONG_TON_TAI_999 không hợp lệ -> Có cảnh báo chỉ rõ mã không hợp lệ!
const wInvalid = multiDeptWarnings.find(
  (w) => w.MA_LK === "LK-MULTI-KHOA-2" && w.MA_DICH_VU === "MA_KHOA",
);
assert.ok(wInvalid);
assert.ok(wInvalid.message.includes("KHOA_KHONG_TON_TAI_999"));

// 29. Kiểm tra bộ so khớp tiếng Việt thông minh (removeVietnameseTones & matchesTextFilter)
assert.equal(removeVietnameseTones("ĐÀO THỊ THOA"), "DAO THI THOA");
assert.equal(removeVietnameseTones("Nguyễn Dương Thiên An"), "Nguyen Duong Thien An");
assert.equal(removeVietnameseTones("Giường Nội khoa loại 1"), "Giuong Noi khoa loai 1");
assert.equal(removeVietnameseTones("Chụp X-quang ngực thẳng"), "Chup X-quang nguc thang");

// 29.1 Tìm kiếm tiếng Việt có dấu (NFC / NFD)
assert.equal(matchesTextFilter("ĐÀO THỊ THOA", "ĐÀO THỊ THOA"), true);
assert.equal(matchesTextFilter("ĐÀO THỊ THOA", "đào thị thoa"), true);
assert.equal(matchesTextFilter("ĐÀO THỊ THOA", "ĐÀO THỊ THOA".normalize("NFD")), true);
assert.equal(matchesTextFilter("ĐÀO THỊ THOA".normalize("NFD"), "đào"), true);

// 29.2 Tìm kiếm tiếng Việt không dấu
assert.equal(matchesTextFilter("ĐÀO THỊ THOA", "dao thi thoa"), true);
assert.equal(matchesTextFilter("ĐÀO THỊ THOA", "dao"), true);
assert.equal(matchesTextFilter("Nguyễn Dương Thiên An", "nguyen duong"), true);
assert.equal(matchesTextFilter("Giường Nội khoa loại 1", "giuong noi khoa"), true);

// 29.3 Tìm kiếm nhiều từ (tokenized multi-word) không phân biệt thứ tự
assert.equal(matchesTextFilter("ĐÀO THỊ THOA", "thoa dao"), true);
assert.equal(matchesTextFilter("Nguyễn Dương Thiên An", "an thien nguyen"), true);
assert.equal(
  matchesTextFilter("Chụp X-quang ngực thẳng [số hóa 1 phim]", "xquang nguc thang"),
  true,
);
assert.equal(matchesTextFilter("Chụp X-quang ngực thẳng [số hóa 1 phim]", "nguc x-quang"), true);

// 29.4 Bỏ qua ký tự phân cách (x-quang vs xquang)
assert.equal(matchesTextFilter("Chụp X-quang ngực thẳng", "xquang"), true);
assert.equal(matchesTextFilter("HTM.3[vontuco].C249-02;4275-07", "427507"), true);

// 29.5 Nhận diện tìm kiếm từ khóa "trống" / "rỗng" / "empty"
assert.equal(matchesTextFilter("", "trống"), true);
assert.equal(matchesTextFilter(null, "trống"), true);
assert.equal(matchesTextFilter("—", "rỗng"), true);
assert.equal(matchesTextFilter("Có dữ liệu", "trống"), false);

// 30. Kiểm tra cảnh báo ICD-9-CM Volume 3 cho XML3 và XML1 (Quyết định 1184/QĐ-BYT ngày 25/04/2026 & QĐ 130 / QĐ 3176)
const mapTest = findIcd9Mapping("01.0115.0297");
assert.ok(mapTest);
assert.equal(mapTest.maIcd9, "88.73");
const mapUpdatedQd1184 = findIcd9Mapping("03.0701.0245");
assert.ok(mapUpdatedQd1184);
assert.equal(mapUpdatedQd1184.maIcd9, "00.29");
const mapAddedQd1184 = findIcd9Mapping("06.0040.1799");
assert.ok(mapAddedQd1184);
assert.equal(mapAddedQd1184.maIcd9, "00.69");

// 30.1 Kiểm tra helper isPtttGroup: Chỉ nhóm 8 (08) và 18 được tính là phẫu thuật, thủ thuật
assert.equal(isPtttGroup("8"), true);
assert.equal(isPtttGroup("08"), true);
assert.equal(isPtttGroup("18"), true);
assert.equal(isPtttGroup("2"), false);
assert.equal(isPtttGroup("4"), false);
assert.equal(isPtttGroup("1"), false);
assert.equal(isPtttGroup(undefined), false);

// 30.2 Mặc định onlyPtttIcd9 = true: Nhóm khác 8 và 18 (như nhóm 2 CĐHA) KHÔNG bị cảnh báo thiếu MA_PTTT_QT
const rIcd9Group2Default = evaluateRecord({
  fileName: "test.xml",
  table: "XML3",
  MA_LK: "LK-ICD9-01",
  MA_BN: "BN-01",
  HO_TEN: "BỆNH NHÂN A",
  STT: "1",
  MA_DICH_VU: "01.0115.0297",
  MA_VAT_TU: "",
  TEN_DICH_VU: "Siêu âm nội soi phế quản ống mềm",
  TEN_VAT_TU: "",
  MA_NHOM: "2",
  MA_KHOA: "K01",
  MA_GIUONG: "",
  MA_BAC_SI: "BS01",
  NGUOI_THUC_HIEN: "BS A",
  MA_BENH: "J18.0",
  MA_BENH_YHCT: "",
  NGAY_YL: "202611240900",
  NGAY_TH_YL: "202611240905",
  NGAY_KQ: "202611240930",
  MA_MAY: "",
  MA_HIEU_SP: "",
  TT_THAU: "",
  MA_PTTT_QT: "",
});
assert.equal(rIcd9Group2Default.hasIcd9Warning, false, "Nhóm 2 mặc định không cảnh báo ICD9");

// 30.3 Khi tắt tùy chọn onlyPtttIcd9 = false: Nhóm 2 CĐHA sẽ được rà soát và cảnh báo
const rIcd9Group2All = evaluateRecord(
  {
    fileName: "test.xml",
    table: "XML3",
    MA_LK: "LK-ICD9-01",
    MA_BN: "BN-01",
    HO_TEN: "BỆNH NHÂN A",
    STT: "1",
    MA_DICH_VU: "01.0115.0297",
    MA_VAT_TU: "",
    TEN_DICH_VU: "Siêu âm nội soi phế quản ống mềm",
    TEN_VAT_TU: "",
    MA_NHOM: "2",
    MA_KHOA: "K01",
    MA_GIUONG: "",
    MA_BAC_SI: "BS01",
    NGUOI_THUC_HIEN: "BS A",
    MA_BENH: "J18.0",
    MA_BENH_YHCT: "",
    NGAY_YL: "202611240900",
    NGAY_TH_YL: "202611240905",
    NGAY_KQ: "202611240930",
    MA_MAY: "",
    MA_HIEU_SP: "",
    TT_THAU: "",
    MA_PTTT_QT: "",
  },
  "test.xml",
  new Map(),
  DEFAULT_MANDATORY_MACHINE_SERVICES,
  undefined,
  undefined,
  { onlyPtttIcd9: false },
);
assert.equal(rIcd9Group2All.hasIcd9Warning, true);
assert.equal(rIcd9Group2All.suggestedIcd9, "88.73");
assert.ok(rIcd9Group2All.icd9WarningMessage.includes("88.73"));

// 30.4 Dịch vụ thuộc nhóm 8 (Phẫu thuật) hoặc nhóm 18 (Thủ thuật) thiếu MA_PTTT_QT: Luôn cảnh báo
const rIcd9PtttMissing = evaluateRecord({
  fileName: "test.xml",
  table: "XML3",
  MA_LK: "LK-ICD9-01",
  MA_BN: "BN-01",
  HO_TEN: "BỆNH NHÂN A",
  STT: "2",
  MA_DICH_VU: "01.0115.0297",
  MA_VAT_TU: "",
  TEN_DICH_VU: "Siêu âm nội soi phế quản ống mềm",
  TEN_VAT_TU: "",
  MA_NHOM: "8",
  MA_KHOA: "K01",
  MA_GIUONG: "",
  MA_BAC_SI: "BS01",
  NGUOI_THUC_HIEN: "BS A",
  MA_BENH: "J18.0",
  MA_BENH_YHCT: "",
  NGAY_YL: "202611240900",
  NGAY_TH_YL: "202611240905",
  NGAY_KQ: "202611240930",
  MA_MAY: "",
  MA_HIEU_SP: "",
  TT_THAU: "",
  MA_PTTT_QT: "",
});
assert.equal(rIcd9PtttMissing.hasIcd9Warning, true);
assert.equal(rIcd9PtttMissing.suggestedIcd9, "88.73");
assert.ok(rIcd9PtttMissing.icd9WarningMessage.includes("88.73"));

// 30.5 XML3 đã điền MA_PTTT_QT đầy đủ chuẩn -> Không cảnh báo
const rIcd9Valid = evaluateRecord({
  fileName: "test.xml",
  table: "XML3",
  MA_LK: "LK-ICD9-01",
  MA_BN: "BN-01",
  HO_TEN: "BỆNH NHÂN A",
  STT: "3",
  MA_DICH_VU: "01.0115.0297",
  MA_VAT_TU: "",
  TEN_DICH_VU: "Siêu âm nội soi phế quản ống mềm",
  TEN_VAT_TU: "",
  MA_NHOM: "8",
  MA_KHOA: "K01",
  MA_GIUONG: "",
  MA_BAC_SI: "BS01",
  NGUOI_THUC_HIEN: "BS A",
  MA_BENH: "J18.0",
  MA_BENH_YHCT: "",
  NGAY_YL: "202611240900",
  NGAY_TH_YL: "202611240905",
  NGAY_KQ: "202611240930",
  MA_MAY: "",
  MA_HIEU_SP: "",
  TT_THAU: "",
  MA_PTTT_QT: "88.73",
});
assert.equal(rIcd9Valid.hasIcd9Warning, false);

// 30.6 XML1 tổng hợp chuỗi mã ICD-9-CM:
const mockIcd9Patients = new Map([
  [
    "LK-ICD9-01",
    {
      MA_LK: "LK-ICD9-01",
      HO_TEN: "BỆNH NHÂN A",
      MA_BN: "BN-01",
      NGAY_SINH: "198001010000",
      GIOI_TINH: "1",
      NGAY_VAO: "202611240800",
      NGAY_RA: "202611241100",
      MA_DOITUONG_KCB: "1.15",
      MA_BENH_CHINH: "J18.0",
      MA_BENH_KT: "",
      MA_PTTT_QT: "",
    },
  ],
]);

// Khi bệnh nhân chỉ có bản ghi nhóm 2 và onlyPtttIcd9 = true (mặc định): XML1 KHÔNG cảnh báo thiếu
const xml1Icd9Group2Default = auditXml1Icd9Warnings(mockIcd9Patients, [rIcd9Group2Default]);
assert.equal(
  xml1Icd9Group2Default.length,
  0,
  "XML1 mặc định không cảnh báo khi chỉ có nhóm khác 8/18",
);

// Khi tắt tùy chọn (onlyPtttIcd9: false): XML1 có cảnh báo từ nhóm 2
const xml1Icd9Group2All = auditXml1Icd9Warnings(mockIcd9Patients, [rIcd9Group2Default], {
  onlyPtttIcd9: false,
});
assert.equal(xml1Icd9Group2All.length, 1);
assert.equal(xml1Icd9Group2All[0].suggestedCode, "88.73");

// Khi bệnh nhân có dịch vụ nhóm 8 (hoặc 18) và onlyPtttIcd9 = true (mặc định): XML1 CÓ cảnh báo
const xml1Icd9Pttt = auditXml1Icd9Warnings(mockIcd9Patients, [rIcd9PtttMissing]);
assert.equal(xml1Icd9Pttt.length, 1);
assert.equal(xml1Icd9Pttt[0].suggestedCode, "88.73");
assert.ok(xml1Icd9Pttt[0].message.includes("88.73"));

// 31. Kiểm tra đối chiếu MA_DOITUONG_KCB bảng XML14 (Giấy hẹn khám lại) so với XML1 theo QĐ 3176/QĐ-BYT
function createMockXml14Element(maLk, maDoiTuong, stt = "1") {
  const map = new Map([
    ["STT", stt],
    ["MA_LK", maLk],
    ["MA_DOITUONG_KCB", maDoiTuong],
    ["NGAY_HEN_KHAM", "202612050800"],
  ]);
  return {
    tagName: "CHI_TIEU_DU_LIEU_GIAY_HEN_KHAM_LAI",
    children: Array.from(map.entries()).map(([tag, text]) => ({
      tagName: tag,
      textContent: text,
    })),
    getElementsByTagName(tag) {
      const val = map.get(tag);
      return val !== undefined ? [{ textContent: val }] : [];
    },
  };
}

function createMockXml14Doc(elements) {
  return {
    getElementsByTagName(tag) {
      if (tag === "CHI_TIEU_DU_LIEU_GIAY_HEN_KHAM_LAI" || tag === "GIAY_HEN_KHAM_LAI") {
        return elements;
      }
      return [];
    },
  };
}

// 31.1 XML14 có MA_DOITUONG_KCB khác với XML1 (XML14 là 1.15, XML1 là 1.16)
const docXml14Diff = createMockXml14Doc([createMockXml14Element("2440318", "1.15", "1")]);

const mockPatients14 = new Map([
  [
    "2440318",
    {
      MA_LK: "2440318",
      HO_TEN: "NGUYỄN VĂN A",
      MA_BN: "BA26094672",
      NGAY_SINH: "196511110000",
      GIOI_TINH: "2",
      NGAY_VAO: "202611240936",
      NGAY_RA: "202611260800",
      MA_DOITUONG_KCB: "1.16",
      MA_BENH_CHINH: "C50.1",
    },
  ],
]);

const w14Diff = readXml14Warnings(docXml14Diff, mockPatients14);
assert.equal(w14Diff.length, 1);
assert.equal(w14Diff[0].source, "XML14");
assert.equal(w14Diff[0].suggestedCode, "1.16");
assert.ok(w14Diff[0].message.includes("MA_DOITUONG_KCB phải trùng với xml1"));
assert.equal(getValidationWarningCategory(w14Diff[0]), "doiTuongKcb");

// 31.2 XML14 có MA_DOITUONG_KCB bị trống trong khi XML1 có mã 1.16
const docXml14Empty = createMockXml14Doc([createMockXml14Element("2440318", "", "1")]);
const w14Empty = readXml14Warnings(docXml14Empty, mockPatients14);
assert.equal(w14Empty.length, 1);
assert.equal(w14Empty[0].suggestedCode, "1.16");
assert.ok(w14Empty[0].message.includes("đang để trống"));

// 31.3 XML14 trùng với XML1 (cùng là 1.15) nhưng XML1 có gợi ý đổi sang 1.16: XML14 nhắc đồng bộ đổi sang 1.16
const docXml14Same = createMockXml14Doc([createMockXml14Element("2440318", "1.15", "1")]);
const mockPatients14_115 = new Map([
  [
    "2440318",
    {
      MA_LK: "2440318",
      HO_TEN: "NGUYỄN VĂN A",
      MA_BN: "BA26094672",
      NGAY_SINH: "196511110000",
      GIOI_TINH: "2",
      NGAY_VAO: "202611240936",
      NGAY_RA: "202611260800",
      MA_DOITUONG_KCB: "1.15",
      MA_BENH_CHINH: "C50.1",
    },
  ],
]);
const xml1WarningsWithSuggestion = [
  {
    source: "XML1",
    detailIndex: 1,
    MA_LK: "2440318",
    HO_TEN: "NGUYỄN VĂN A",
    MA_BN: "BA26094672",
    MA_DICH_VU: "MA_DOITUONG_KCB",
    TEN_DICH_VU: "Mã đối tượng KCB",
    message: "Gợi ý đổi sang mã 1.16",
    suggestedCode: "1.16",
    patient: mockPatients14_115.get("2440318"),
  },
];
const w14Sync = readXml14Warnings(docXml14Same, mockPatients14_115, xml1WarningsWithSuggestion);
assert.equal(w14Sync.length, 1);
assert.equal(w14Sync[0].suggestedCode, "1.16");
assert.ok(w14Sync[0].message.includes("đồng bộ sửa cả XML14 sang mã '1.16'"));

// 31.4 XML14 trùng khớp với XML1 (cùng là 1.16) và XML1 không có cảnh báo: không có cảnh báo nào
const docXml14Valid = createMockXml14Doc([createMockXml14Element("2440318", "1.16", "1")]);
const w14Valid = readXml14Warnings(docXml14Valid, mockPatients14);
assert.equal(w14Valid.length, 0);

// 32. Kiểm tra ngưỡng giao thoa thời gian tối thiểu cho Ngày giường > 1 (cùng BN) (mặc định 60 phút)
const bedOverlapRec1 = evaluateRecord(
  {
    MA_LK: "LK_BED_OVERLAP",
    MA_BN: "BN_BED_1",
    HO_TEN: "TRAN VAN BED",
    STT: "1",
    MA_NHOM: "14",
    MA_DICH_VU: "G01",
    TEN_DICH_VU: "Giường điều trị 1",
    MA_GIUONG: "G101",
    NGAY_YL: "202612020800",
    NGAY_TH_YL: "202612020800",
    NGAY_KQ: "202612021230",
    SO_LUONG: "0.5",
    DON_GIA: "200000",
  },
  "bed.xml",
);
const bedOverlapRec2 = evaluateRecord(
  {
    MA_LK: "LK_BED_OVERLAP",
    MA_BN: "BN_BED_1",
    HO_TEN: "TRAN VAN BED",
    STT: "2",
    MA_NHOM: "14",
    MA_DICH_VU: "G02",
    TEN_DICH_VU: "Giường điều trị 2",
    MA_GIUONG: "G102",
    NGAY_YL: "202612021200",
    NGAY_TH_YL: "202612021200", // Giao thoa 30 phút (12:00 -> 12:30)
    NGAY_KQ: "202612021800",
    SO_LUONG: "0.5",
    DON_GIA: "200000",
  },
  "bed.xml",
);

// Mặc định 60 phút -> giao thoa 30 phút KHÔNG cảnh báo Ngày giường > 1
const bedDefaultRes = addBedWarnings([bedOverlapRec1, bedOverlapRec2]);
assert.equal(
  bedDefaultRes.filter((r) => r.hasBedWarning && r.bedWarningType === "multiple-beds").length,
  0,
);

// Tùy chọn ngưỡng 20 phút -> giao thoa 30 phút CÓ cảnh báo Ngày giường > 1
const bedCustom20Res = addBedWarnings([bedOverlapRec1, bedOverlapRec2], undefined, {
  minSamePatientBedOverlapMinutes: 20,
});
assert.equal(
  bedCustom20Res.filter((r) => r.hasBedWarning && r.bedWarningType === "multiple-beds").length,
  2,
);

// 33. Kiểm tra sắp xếp thứ tự CSKCB & đơn vị ưu tiên đối chiếu mặc định 26193
assert.equal(DEFAULT_TT12_PRIORITY_UNIT, "26193");
const mockTt12Units = {
  26066: {
    unit: { maCskcb: "26066", tenCskcb: "BVĐK Lạc Việt Phúc Yên", capKcb: "co_ban" },
    bang1: [],
    bang2: [],
    bang3: [],
    bang4: [],
    bang5: [],
    bang6: [],
  },
  26193: {
    unit: { maCskcb: "26193", tenCskcb: "Bệnh viện Hữu nghị Lạc Việt", capKcb: "co_ban" },
    bang1: [],
    bang2: [],
    bang3: [],
    bang4: [],
    bang5: [],
    bang6: [],
  },
};
const orderedUnits = getOrderedTt12Units(mockTt12Units);
assert.equal(orderedUnits[0].unit.maCskcb, "26193");
const resolvedMissingCode = resolveUnitCatalogForAudit("", mockTt12Units);
assert.equal(resolvedMissingCode?.unit.maCskcb, "26193");
const resolvedSpecificCode = resolveUnitCatalogForAudit("26066", mockTt12Units);
assert.equal(resolvedSpecificCode?.unit.maCskcb, "26066");
const resolvedEmptyCatalog = resolveUnitCatalogForAudit("", {});
assert.equal(resolvedEmptyCatalog, undefined);

// 34. Kiểm tra sao lưu & khôi phục toàn bộ và từng phần (v2.30.0)
const fullBackupSampleInput = {
  serviceRules: [
    {
      MA_DICH_VU: "18.0191.0040",
      TEN_DICH_VU: "Chụp CLVT lồng ngực",
      minMinutes: 5,
      maxMinutes: 70,
    },
  ],
  drugRules: [
    {
      MA_THUOC: "40.123",
      TEN_THUOC: "Paracetamol",
      excluded: true,
    },
  ],
  machineRules: [
    {
      MA_DICH_VU: "18.0191.0040",
      TEN_DICH_VU: "Chụp CLVT lồng ngực",
    },
  ],
  tt12Catalogs: {
    "01MG6": {
      unit: { maCskcb: "01MG6", tenCskcb: "PKĐK 01MG6", capKcb: "ban_dau" },
      bang1: [
        {
          maKhoa: "K01",
          tenKhoa: "Khoa Khám bệnh",
          banKham: "P1",
          giuongPd: "",
          giuongHstc: "",
          giuongHscc: "",
          ldk: "",
          ghiChu: "",
        },
      ],
      bang2: [],
      bang3: [],
      bang4: [],
      bang5: [],
      bang6: [],
    },
  },
  tt12UnitOrder: ["26193", "01MG6"],
  tt12PriorityUnit: "26193",
  tt12ExcludedDepts: ["K12"],
  icd9Services: [
    {
      maDichVu: "08.0001",
      tenDichVu: "Phẫu thuật mẫu",
      maPtttQt: "12.34",
      tenPtttQt: "Sample ICD9",
      nhom: "8",
    },
  ],
  correctionPlan: [
    {
      id: "cp1",
      target: "XML3",
      maLk: "LK001",
      maBn: "BN001",
      hoTen: "NGUYỄN VĂN A",
      maDichVu: "08.0001",
      tenDichVu: "Phẫu thuật mẫu",
      field: "MA_PTTT_QT",
      oldValue: "",
      newValue: "12.34",
      reason: "Test",
      createdAt: "2026-12-10T00:00:00Z",
    },
  ],
  groupCodes: ["1", "8", "18"],
  onlyWarnings: true,
  auditConfig: {
    onlyWarnings: true,
    checkTimeOverlap: true,
    onlyPtttIcd9: true,
    minBedOverlapMinutes: 45,
    theme: "emerald",
  },
  telegramConfig: {
    botToken: "123:abc",
    chatId: "999",
    enabled: true,
  },
};

const partialJson = createFullConfigBackupContent(fullBackupSampleInput, [
  "tt12",
  "icd9",
  "correctionPlan",
]);
const parsedPartial = parseBackupJson(partialJson);
assert.equal(parsedPartial.type, "partial");
assert.deepEqual(parsedPartial.availableSections.sort(), ["correctionPlan", "icd9", "tt12"]);
assert.equal(parsedPartial.tt12Catalogs?.["01MG6"]?.bang1?.length, 1);
assert.equal(parsedPartial.tt12PriorityUnit, "26193");
assert.deepEqual(parsedPartial.tt12ExcludedDepts, ["K12"]);
assert.equal(parsedPartial.icd9Services?.length, 1);
assert.equal(parsedPartial.correctionPlan?.length, 1);
assert.equal(parsedPartial.serviceRules.length, 0);
assert.equal(parsedPartial.auditConfig, undefined);
assert.equal(parsedPartial.telegramConfig, undefined);

const modularFullJson = createFullConfigBackupContent(fullBackupSampleInput, ALL_BACKUP_SECTIONS);
const parsedModularFull = parseBackupJson(modularFullJson);
assert.equal(parsedModularFull.type, "full");
assert.equal(parsedModularFull.availableSections.length, ALL_BACKUP_SECTIONS.length);
assert.equal(parsedModularFull.serviceRules.length, 1);
assert.equal(parsedModularFull.auditConfig?.minBedOverlapMinutes, 45);
assert.equal(parsedModularFull.telegramConfig?.chatId, "999");

console.log(
  "All tests passed: XML1 CCCD validation, Z00.0 & Z30.1 validation, XML3 duplicate machine time validation, XML7 NGOAITRU_TUNGAY < NGAY_RA validation (+1 day suggestion), duplicate machine excel export, KT251 bed sharing & multi-day & minute duplicate validation & workbook export, warning colors & column filter/sort helpers, TT01 Appendix 2 & QĐ 3276 MA_DOITUONG_KCB validation, XML14 MA_DOITUONG_KCB cross-validation (QĐ 3176), TT12 Bảng 6 machine catalog audit, TT12 Bảng 1 multi-department ';' validation, TT12 unit ordering & priority 26193, interval overlap detection, Vietnamese tone search, ICD-9-CM Volume 3 (onlyPtttIcd9 group 8 & 18 audit), minSamePatientBedOverlapMinutes threshold, and modular/full backup-restore OK",
);
