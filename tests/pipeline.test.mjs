import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

import XLSX from "xlsx-js-style";
import { unzipSync, strFromU8 } from "fflate";

import { readLogBiasa, readLogWCT } from "../src/utils/readWorkbooks.js";
import { parseScheduleWorkbook, getEligibleCount } from "../src/utils/schedule.js";
import {
  computeMergedData,
  distributeCheckers,
  distributeCheckersForSite,
} from "../src/utils/processing.js";
import {
  buildExportFile,
  EXPORT_FILENAME,
  EXPORT_HEADERS,
} from "../src/utils/exportExcel.js";
import { formatDateToString } from "../src/utils/dates.js";
import { resetOverrides } from "../src/utils/agentStore.js";

/**
 * Pipeline test: drives the ported readers + algorithm with synthetic workbooks
 * and asserts the LOCKED rules (ownership, redistribution, Support handling,
 * creator preservation, export shape) untuk masing-masing site.
 */

// Cell value written into every fixture; the filter date is whatever the shared
// date normaliser produces from it, so the test is timezone independent.
const FILE_DATE = "2026-10-07";
const DAY = formatDateToString(FILE_DATE);

function makeFile(aoa, name, options = {}) {
  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, options.sheetName || "Sheet1");
  const buffer = XLSX.write(book, { type: "array", bookType: "xlsx" });
  return new File([buffer], name);
}

/* --------------------------------------------------------------- fixtures */

// Schedule WFM is a text value ("5", "6a", "15", "OFF") exactly as the real files.
const jakartaRows = [
  ["No", "Agent Name", "x", "y", "Schedule WFM"],
  [1, "Yulia Prihatini", "", "", "5"],
  [2, "Ennita Batubara", "", "", "6a"],
  [3, "Selfin rahmansyah", "", "", "15"],
  [4, "Eka Arsyad Handayani", "", "", "7"], // Support agent -> ignored in schedule
  [5, "Sidiq Arief Rivai", "", "", "8"], // Agent Jogja -> ignored in Jakarta schedule
  [6, "Not A Real Agent", "", "", "8"], // unknown -> ignored
];

const jogjaRows = [
  ["No", "Agent Name", "x", "y", "z", "Schedule WFM"],
  [1, "Sidiq Arief Rivai", "", "", "", "7"],
  [2, "Tiyara Alifianti", "", "", "", "16"],
  [3, "Yulia Prihatini", "", "", "", "9"], // Agent Jakarta -> ignored in Jogja schedule
];

const biasaRows = [
  ["AGENT", "CREATE DATE", "CASE ID", "LOG IN ID", "MSISDN", "ID 1"],
  ["Yulia Prihatini", FILE_DATE, "CASE-JKT-1", "VADS.YULI1524", "62811", "ID-1"],
  ["Selfin rahmansyah", FILE_DATE, "CASE-JKT-2", "VADS.SELFINR", "62812", "ID-2"],
  ["Sidiq Arief Rivai", FILE_DATE, "CASE-JKT-3", "VADS.SIDIQA", "62813", "ID-3"],
  ["Not A Real Agent", FILE_DATE, "CASE-JKT-4", "VADS.GHOST", "62814", "ID-4"],
  ["Yulia Prihatini", "2026-09-01", "CASE-JKT-5", "VADS.YULI1524", "62815", "ID-5"],
];

const wctRows = [
  ["Creator", "Case Creation Time", "Case Code", "LOG IN ID", "Service Number", "ID1"],
  ["Ennita Batubara", FILE_DATE, "W-JKT-1", "VADS.ENNITA", "62821", "WID-1"],
  ["Eka Arsyad Handayani", FILE_DATE, "W-JKT-2", "VADS.EKAA", "62822", "WID-2"],
  ["Sidiq Arief Rivai", FILE_DATE, "W-JKT-3", "VADS.SIDIQA", "62823", "WID-3"],
  ["Tifhalni Afifah Ferdi", FILE_DATE, "W-JKT-4", "VADS.TIFHALNI1601", "62824", "WID-4"],
  ["Totally Unknown", FILE_DATE, "W-JKT-5", "VADS.NOPE", "62825", "WID-5"],
];

const jogjaBiasaRows = [
  ["AGENT", "CREATE DATE", "CASE ID", "LOG IN ID", "MSISDN", "ID 1"],
  ["Sidiq Arief Rivai", FILE_DATE, "CASE-JOG-1", "VADS.SIDIQA", "62831", "JD-1"],
  ["Yulia Prihatini", FILE_DATE, "CASE-JOG-2", "VADS.YULI1524", "62832", "JD-2"],
];

const jogjaWctRows = [
  ["Creator", "Case Creation Time", "Case Code", "LOG IN ID", "Service Number", "ID1"],
  ["Imeilia yulinda salma", FILE_DATE, "W-JOG-1", "VADS.IMEILIA", "62841", "JWD-1"],
  ["Yulia Prihatini", FILE_DATE, "W-JOG-2", "VADS.YULI1524", "62842", "JWD-2"],
];

/* ------------------------------------------------------------------ tests */

test("mode dense menghasilkan baris identik dengan mode default", async () => {
  // File besar diparse dengan { dense: true } (±3x lebih cepat). Test ini mengunci
  // janji bahwa isinya tetap sama, jadi optimasi itu aman.
  const file = makeFile(wctRows, "wct.xlsx", { sheetName: "Log." });
  const buffer = await file.arrayBuffer();

  const normal = XLSX.read(new Uint8Array(buffer), { type: "array" });
  const dense = XLSX.read(new Uint8Array(buffer), { type: "array", dense: true });

  const sheetOptions = { raw: false, defval: "" };
  const fromNormal = XLSX.utils.sheet_to_json(normal.Sheets["Log."], sheetOptions);
  const fromDense = XLSX.utils.sheet_to_json(dense.Sheets["Log."], sheetOptions);

  assert.deepEqual(fromDense, fromNormal);
  assert.deepEqual(dense.SheetNames, normal.SheetNames);
});

test("readers load the Log Biasa first sheet and the WCT Log. sheet", async () => {
  const biasa = await readLogBiasa(makeFile(biasaRows, "log-biasa.xlsx"));
  assert.equal(biasa.ok, true);
  assert.equal(biasa.rows.length, 5);
  assert.equal(biasa.rows[0].AGENT, "Yulia Prihatini");

  const wct = await readLogWCT(makeFile(wctRows, "wct.xlsx", { sheetName: "Log." }));
  assert.equal(wct.ok, true);
  assert.equal(wct.rows.length, 5);
});

test("WCT reader rejects a workbook without a Log. sheet", async () => {
  const res = await readLogWCT(makeFile(wctRows, "wct.xlsx", { sheetName: "Other" }));
  assert.equal(res.ok, false);
  assert.equal(res.message, 'Sheet "Log." tidak ditemukan.');
});

test("schedule parser maps Jakarta (E) / Jogja (F) against that site's master only", async () => {
  const jakarta = await parseScheduleWorkbook(
    makeFile(jakartaRows, "jakarta.xlsx", { sheetName: "Absenteeism" }),
    "JAKARTA"
  );
  assert.equal(jakarta.ok, true);
  // Yulia, Ennita, Selfin. Support, agent Jogja, dan nama asing diabaikan.
  assert.equal(Object.keys(jakarta.result).length, 3);
  assert.equal(
    Object.values(jakarta.result).some((entry) => entry.agentName === "Sidiq Arief Rivai"),
    false
  );

  const jogja = await parseScheduleWorkbook(
    makeFile(jogjaRows, "jogja.xlsx", { sheetName: "Absenteism" }),
    "JOGJA"
  );
  assert.equal(jogja.ok, true);
  // Sidiq + Tiyara; Yulia (agent Jakarta) diabaikan.
  assert.equal(Object.keys(jogja.result).length, 2);
  assert.equal(
    Object.values(jogja.result).some((entry) => entry.agentName === "Yulia Prihatini"),
    false
  );
  assert.equal(Object.values(jogja.result)[0].site, "JOGJA");
});

test("schedule parser reports a missing sheet", async () => {
  const res = await parseScheduleWorkbook(
    makeFile(jakartaRows, "jakarta.xlsx", { sheetName: "Wrong" }),
    "JAKARTA"
  );
  assert.equal(res.ok, false);
  assert.equal(res.message, 'Sheet "Absenteeism" tidak ditemukan pada Schedule JAKARTA.');
});

test("processing Jakarta hanya memakai creator dan schedule Jakarta", async () => {
  resetOverrides();

  const biasa = await readLogBiasa(makeFile(biasaRows, "log-biasa.xlsx"));
  const wct = await readLogWCT(makeFile(wctRows, "wct.xlsx", { sheetName: "Log." }));
  const jakarta = await parseScheduleWorkbook(
    makeFile(jakartaRows, "jakarta.xlsx", { sheetName: "Absenteeism" }),
    "JAKARTA"
  );

  const result = computeMergedData({
    rawDataBiasa: biasa.rows,
    rawDataWCT: wct.rows,
    schedule: jakarta.result,
    site: "JAKARTA",
    date1: DAY,
    date2: "",
  });

  // Creator Jogja (CASE-JKT-3, W-JKT-3) dan creator asing dibuang.
  assert.equal(result.cBiasaGlobal, 2);
  assert.equal(result.cWCTGlobal, 3);
  assert.equal(result.finalMergedData.length, 5);

  const byCase = Object.fromEntries(result.finalMergedData.map((row) => [row.caseId, row]));

  // Creator is preserved verbatim; schedule comes from the site SCH file.
  assert.equal(byCase["CASE-JKT-1"].creator, "Yulia Prihatini");
  assert.equal(byCase["CASE-JKT-1"].schedule, "5");
  assert.equal(byCase["CASE-JKT-2"].schedule, "15");
  assert.equal(byCase["W-JKT-4"].schedule, "-");

  // Support keeps schedule "Support" and never becomes the checker.
  assert.equal(byCase["W-JKT-2"].creator, "Eka Arsyad Handayani");
  assert.equal(byCase["W-JKT-2"].schedule, "Support");
  assert.equal(byCase["W-JKT-2"].checkerType, "support");

  // Setiap baris membawa identitas site.
  result.finalMergedData.forEach((row) => assert.equal(row.site, "JAKARTA"));

  // ------------------------------------------------------------ distribute
  const distributed = distributeCheckersForSite(
    result.finalMergedData,
    jakarta.result,
    "JAKARTA"
  );
  assert.equal(distributed.ok, true);

  // Eligible agents duty 05-14 Jakarta: Yulia (5) dan Ennita (6a).
  assert.equal(distributed.eligibleAgentsCount, 2);
  // Pool: Selfin (15), Support Eka, dan Tifhalni (tanpa schedule).
  assert.equal(distributed.redisCount, 3);

  const after = Object.fromEntries(distributed.finalMergedData.map((row) => [row.caseId, row]));

  assert.equal(after["CASE-JKT-1"].checkerType, "ownership");
  assert.equal(after["CASE-JKT-1"].checker, "Yulia Prihatini");
  assert.equal(after["W-JKT-1"].checker, "Ennita Batubara");

  // Round-robin pool: [Selfin, Eka, Tifhalni] -> Yulia, Ennita, Yulia.
  assert.equal(after["CASE-JKT-2"].checkerType, "redistribution");
  assert.equal(after["CASE-JKT-2"].checker, "Yulia Prihatini");
  assert.equal(after["W-JKT-2"].checkerType, "redistribution");
  assert.equal(after["W-JKT-2"].checker, "Ennita Batubara");
  assert.equal(after["W-JKT-4"].checker, "Yulia Prihatini");

  // Creator is never rewritten, and the checker is a name (never an LDAP).
  distributed.finalMergedData.forEach((row) => {
    assert.equal(/VADS\./i.test(row.checker), false, `checker is an LDAP: ${row.checker}`);
  });
  assert.equal(after["W-JKT-2"].creator, "Eka Arsyad Handayani");
});

test("processing Jogja terpisah dan distribusi hanya ke agent Jogja", async () => {
  resetOverrides();

  const biasa = await readLogBiasa(makeFile(jogjaBiasaRows, "log-biasa.xlsx"));
  const wct = await readLogWCT(makeFile(jogjaWctRows, "wct.xlsx", { sheetName: "Log." }));
  const jogja = await parseScheduleWorkbook(
    makeFile(jogjaRows, "jogja.xlsx", { sheetName: "Absenteism" }),
    "JOGJA"
  );

  const result = computeMergedData({
    rawDataBiasa: biasa.rows,
    rawDataWCT: wct.rows,
    schedule: jogja.result,
    site: "JOGJA",
    date1: DAY,
    date2: "",
  });

  // Yulia (agent Jakarta) tidak ikut diproses di Jogja.
  assert.equal(result.cBiasaGlobal, 1);
  assert.equal(result.cWCTGlobal, 1);
  assert.deepEqual(
    result.finalMergedData.map((row) => row.caseId).sort(),
    ["CASE-JOG-1", "W-JOG-1"]
  );

  const distributed = distributeCheckersForSite(result.finalMergedData, jogja.result, "JOGJA");
  assert.equal(distributed.ok, true);
  assert.equal(distributed.eligibleAgentsCount, 1); // Sidiq (7); Tiyara 16 tidak eligible.
  distributed.finalMergedData.forEach((row) => {
    assert.equal(row.checker, "Sidiq Arief Rivai");
    assert.equal(row.site, "JOGJA");
  });
});

test("distribution bails out when no agent is duty 05-14", async () => {
  const ineligible = [
    ["No", "Agent Name", "x", "y", "Schedule WFM"],
    [1, "Yulia Prihatini", "", "", "16"],
  ];
  const jakarta = await parseScheduleWorkbook(
    makeFile(ineligible, "jakarta.xlsx", { sheetName: "Absenteeism" }),
    "JAKARTA"
  );
  assert.equal(jakarta.ok, true);

  const res = distributeCheckersForSite([], jakarta.result, "JAKARTA");
  assert.equal(res.ok, false);
  assert.equal(res.message, "Tidak ada agent dengan schedule 05-14 yang ditemukan.");
});

test("legacy distributeCheckers (dua schedule) tetap berjalan", async () => {
  const jakarta = await parseScheduleWorkbook(
    makeFile(jakartaRows, "jakarta.xlsx", { sheetName: "Absenteeism" }),
    "JAKARTA"
  );
  const jogja = await parseScheduleWorkbook(
    makeFile(jogjaRows, "jogja.xlsx", { sheetName: "Absenteism" }),
    "JOGJA"
  );

  const res = distributeCheckers([], jakarta.result, jogja.result);
  assert.equal(res.ok, true);
  assert.equal(res.eligibleAgentsCount, 3); // Yulia, Ennita, Sidiq.
});

test("eligible count only counts 05-14 across both schedule files", async () => {
  const jakarta = await parseScheduleWorkbook(
    makeFile(jakartaRows, "jakarta.xlsx", { sheetName: "Absenteeism" }),
    "JAKARTA"
  );
  const jogja = await parseScheduleWorkbook(
    makeFile(jogjaRows, "jogja.xlsx", { sheetName: "Absenteism" }),
    "JOGJA"
  );
  // Yulia(5), Ennita(6a) Jakarta + Sidiq(7) Jogja = 3. Tiyara 16 & Selfin 15 tidak.
  assert.equal(getEligibleCount(jakarta.result, jogja.result), 3);
});

test("export keeps the locked data shape and adds the requested formatting", () => {
  const rows = [
    {
      site: "JAKARTA",
      kategori: "BIASA",
      caseId: "1401294160510001",
      createDate: DAY,
      creator: "Yulia Prihatini",
      schedule: "5",
      loginId: "VADS.YULI1524",
      msisdn: "62811",
      id1: "ID-1",
      checker: "Yulia Prihatini",
      checkerType: "ownership",
    },
    {
      site: "JAKARTA",
      kategori: "WCT",
      caseId: "CASE-2",
      createDate: DAY,
      creator: "Selfin rahmansyah",
      schedule: "15",
      loginId: "VADS.SELFINR",
      msisdn: "62812",
      id1: "ID-2",
      checker: "Yulia Prihatini",
      checkerType: "redistribution",
    },
  ];

  const bytes = buildExportFile(rows);
  const dir = mkdtempSync(resolve(tmpdir(), "od-export-"));
  const file = resolve(dir, EXPORT_FILENAME);
  writeFileSync(file, bytes);

  try {
    const archive = unzipSync(new Uint8Array(bytes));
    const sheetXml = strFromU8(archive["xl/worksheets/sheet1.xml"]);
    const stylesXml = strFromU8(archive["xl/styles.xml"]);

    // Header: warna navy + teks putih bold.
    assert.match(stylesXml, /1F4E79/, "header fill colour is missing");
    assert.match(stylesXml, /FFFFFFFF/, "white bold header font is missing");

    // Semua sel rata tengah + border tipis.
    assert.match(stylesXml, /horizontal="center"/);
    assert.match(stylesXml, /vertical="center"/);
    assert.match(stylesXml, /<left style="thin"/);

    // Freeze header + autofilter.
    assert.match(sheetXml, /<pane[^>]*state="frozen"/, "header row is not frozen");
    assert.match(sheetXml, /<autoFilter /);

    // Setiap sel harus punya style index.
    const cells = [...sheetXml.matchAll(/<c r="[A-Z]+\d+"[^>]*>/g)].map((m) => m[0]);
    // 1 baris header + 2 baris data, 10 kolom.
    assert.equal(cells.length, 30, "expected 3 rows x 10 columns");
    assert.ok(
      cells.every((cell) => /\bs="\d+"/.test(cell)),
      "every exported cell must carry a style index"
    );

    // Kontrak data tidak boleh berubah.
    const book = XLSX.read(readFileSync(file), { type: "buffer" });
    assert.deepEqual(book.SheetNames, ["Checker Distribution"]);

    const sheet = book.Sheets["Checker Distribution"];
    const header = XLSX.utils
      .sheet_to_json(sheet, { header: 1, raw: true })[0]
      .map(String);

    assert.deepEqual(header, EXPORT_HEADERS);
    assert.equal(header.includes("CHECKER TYPE"), false);

    // Case ID must stay a string cell (no scientific notation).
    assert.equal(sheet.C2.t, "s");
    assert.equal(sheet.C2.v, "1401294160510001");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("WCT Interaction Ticket dengan Workflow OCR tidak ikut penarikan CO", async () => {
  resetOverrides();

  const rows = [
    ["Creator", "Case Creation Time", "Case Code", "Case Type", "WorkFlow"],
    ["Ennita Batubara", FILE_DATE, "W-OCR-1", "Interaction Ticket", "XLSatu_Case_OCR"],
    ["Ennita Batubara", FILE_DATE, "W-NOCR-1", "Interaction Ticket", "XLSatu_Case_NONOCR_OWS"],
    ["Ennita Batubara", FILE_DATE, "W-CASE-1", "Case Ticket", "XLSatu_Case_OCR"],
    ["Ennita Batubara", FILE_DATE, "W-OCR-2", "interaction ticket", "xlsatu_case_ocr"],
    ["Ennita Batubara", FILE_DATE, "W-NO-TYPE", "", "XLSatu_Case_OCR"],
  ];

  const wct = await readLogWCT(makeFile(rows, "wct.xlsx", { sheetName: "Log." }));
  assert.equal(wct.ok, true);

  const result = computeMergedData({
    rawDataBiasa: [],
    rawDataWCT: wct.rows,
    schedule: {},
    site: "JAKARTA",
    date1: DAY,
    date2: "",
  });

  // Hanya Interaction Ticket + Workflow OCR yang dibuang; NOCR, Case Ticket,
  // dan baris tanpa Case Type tetap ditarik.
  assert.equal(result.cWCTGlobal, 3);
  assert.deepEqual(
    result.finalMergedData.map((row) => row.caseId).sort(),
    ["W-CASE-1", "W-NO-TYPE", "W-NOCR-1"]
  );
});
