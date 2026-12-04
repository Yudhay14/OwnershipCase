import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

import XLSX from "xlsx-js-style";
import { unzipSync, strFromU8 } from "fflate";

import {
  normalizeHeader,
  getValue,
  clean,
  cleanCaseId,
  buildSCIndex,
  buildWCTIndex,
  evaluateRow,
  processGapRows,
  summarizeGapResult,
  usesNewGapFormat,
  buildGapExportFile,
  GAP_EXPORT_FILENAME,
  GAP_RESULT_KEYS,
  GAP_CO_KEY,
  GAP_STATUS_KEY,
  WCT_TITLE_KEY,
  titleGapCo,
  stripEmptyColumns,
} from "../src/utils/gapco.js";

/**
 * Helper GAP CO diuji parity terhadap fungsi yang sama di GAPCO_v2.html. Aturan
 * validasi sendiri sudah berubah mengikuti alur menu GAP CO yang baru, jadi
 * evaluateRow diuji langsung di bawah (bukan lagi parity).
 */

const here = dirname(fileURLToPath(import.meta.url));
const legacyHtml = readFileSync(resolve(here, "../GAPCO_v2.html"), "utf8");

function extractFunction(name) {
  const start = legacyHtml.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `legacy function ${name} not found`);
  const open = legacyHtml.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < legacyHtml.length; i += 1) {
    const ch = legacyHtml[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return legacyHtml.slice(start, i + 1);
    }
  }
  throw new Error(`unbalanced braces in ${name}`);
}

const HELPERS = [
  "normalizeHeader",
  "getValue",
  "clean",
  "cleanCaseId",
  "buildSCIndex",
  "buildWCTIndex",
];

const legacySource =
  HELPERS.map(extractFunction).join("\n") + `\nreturn { ${HELPERS.join(", ")} };`;
// eslint-disable-next-line no-new-func
const legacy = new Function(legacySource)();

const ported = {
  normalizeHeader,
  getValue,
  clean,
  cleanCaseId,
  buildSCIndex,
  buildWCTIndex,
};

/* --------------------------------------------------------------- mock files */

const scRows = [
  {
    Title: "C100 - keluhan jaringan",
    "Reason 1": "R-JARINGAN",
    "Reason 2": "",
    "Reason 3": "",
    Direction: "Outbound",
  },
  {
    Title: "C101 - keluhan tagihan",
    "Reason 1": "R-TAGIHAN",
    "Reason 2": "",
    "Reason 3": "",
    Direction: "Inbound",
  },
  {
    Title: "C102 - keluhan lain",
    "Reason 1": "R-A",
    "Reason 2": "R-B",
    "Reason 3": "",
    Direction: "Outbound",
  },
];

const wctRows = [
  {
    Title: "6281234567890123 - Outbound - WCT",
    "Case Type": "Interaction Ticket",
    "Case Service Type": "CS-PAKET",
  },
  { Title: "6281234567890124 - WCT", "Case Type": "Request", "Case Service Type": "CS-LAIN" },
];

const gapRows = [
  { "KATEGORI DATA": "BIASA", CASE_ID: "C100" },
  { "KATEGORI DATA": "BIASA", CASE_ID: "C101" },
  { "KATEGORI DATA": "BIASA", CASE_ID: "C102" },
  { "KATEGORI DATA": "BIASA", CASE_ID: "C999" },
  { "KATEGORI DATA": "WCT", CASE_ID: "6281234567890123" },
  { "KATEGORI DATA": "WCT", CASE_ID: "6281234567890124" },
  { "KATEGORI DATA": "WCT", CASE_ID: "6281234567899999" },
  { "REASON ID": "R-JARINGAN", CASE_ID: "C100" },
  { "REASON ID": "R-TAGIHAN", CASE_ID: "C101" },
  { "REASON ID": "R-TAGIHAN", CASE_ID: "C102" },
  { CASE_ID: "ABC" },
  { CASE_ID: "" },
  { KATEGORI: "biasa", CASE_ID: "c100" },
  { CATEGORY: "wct", "Case ID": "6281234567890123" },
];

/* ------------------------------------------------------------------- tests */

test("GAP CO helpers match the legacy implementation", () => {
  const valueCases = ["", "  hello world ", "KATEGORI DATA", "kategori  data", null, undefined];
  for (const value of valueCases) {
    assert.equal(ported.normalizeHeader(value), legacy.normalizeHeader(value));
  }

  const row = { "CASE ID": "C-1", "Case Code": "  ", "KATEGORI DATA": "BIASA" };
  const candidateSets = [
    ["CASE_ID", "Case ID", "Case Code"],
    ["KATEGORI DATA", "Kategori", "CATEGORY"],
    ["REASON ID", "Reason"],
    ["NOTHING"],
  ];
  for (const candidates of candidateSets) {
    assert.equal(
      JSON.stringify(ported.getValue(row, candidates)),
      JSON.stringify(legacy.getValue(row, candidates))
    );
  }

  for (const value of ["", " A -> B ", "R-JARINGAN", null, undefined, "  x   y "]) {
    assert.equal(ported.clean(value), legacy.clean(value));
    assert.equal(ported.cleanCaseId(value), legacy.cleanCaseId(value));
  }
});

test("GAP CO indexes match the legacy implementation", () => {
  assert.equal(
    JSON.stringify(ported.buildSCIndex(scRows)),
    JSON.stringify(legacy.buildSCIndex(scRows))
  );
  assert.equal(
    JSON.stringify(ported.buildWCTIndex(wctRows)),
    JSON.stringify(legacy.buildWCTIndex(wctRows))
  );
});

test("WCT membandingkan ID 1 dengan Case Service Type (pemisah -> = spasi)", () => {
  const rows = [
    {
      Title: "6281234567890123 - Outbound - WCT",
      "Case Type": "Interaction Ticket",
      "Case Service Type": "Complaint FBB->Data Connection->IF Connect to Internet Failed",
    },
  ];
  const wctIndex = buildWCTIndex(rows);

  assert.deepEqual(
    evaluateRow(
      {
        "KATEGORI DATA": "WCT",
        CASE_ID: "6281234567890123",
        "ID 1": "Complaint FBB Data Connection IF Connect to Internet Failed",
      },
      {},
      wctIndex
    ),
    {
      [GAP_CO_KEY]: "Done CO",
      [GAP_STATUS_KEY]: "Done CO",
      Keterangan: "OK",
      [WCT_TITLE_KEY]: "6281234567890123 - Outbound - WCT",
    }
  );

  // ID 1 berbeda -> CO Tidak Sesuai + Result GAP CO Inbound.
  assert.deepEqual(
    evaluateRow(
      {
        "KATEGORI DATA": "WCT",
        CASE_ID: "6281234567890123",
        "ID 1": "Complaint FBB Data Connection Specific Website",
      },
      {},
      wctIndex
    ),
    {
      [GAP_CO_KEY]: "Inbound",
      [GAP_STATUS_KEY]: "CO Tidak Sesuai",
      Keterangan: "Reason ID berbeda",
      [WCT_TITLE_KEY]: "6281234567890123 - Outbound - WCT",
    }
  );

  // Beberapa baris WCT untuk satu Case ID: satu cocok sudah cukup untuk Done CO.
  const multi = buildWCTIndex([
    {
      Title: "6281234567890123 - Outbound - WCT",
      "Case Type": "Interaction Ticket",
      "Case Service Type": "CS-LAIN",
    },
    {
      Title: "6281234567890123 - Attempt - WCT",
      "Case Type": "Interaction Ticket",
      "Case Service Type": "Complaint FBB->Data Connection->IF Connect to Internet Failed",
    },
  ]);
  assert.equal(
    evaluateRow(
      {
        "KATEGORI DATA": "WCT",
        CASE_ID: "6281234567890123",
        "ID 1": "Complaint FBB Data Connection IF Connect to Internet Failed",
      },
      {},
      multi
    )[GAP_CO_KEY],
    "Done CO"
  );
});

test("WCT: validasi berurutan Case Type lalu Title, typo jadi CO Tidak Sesuai", () => {
  const rows = [
    {
      Title: "6281234567890130 - Attemot - WCT",
      "Case Type": "Interaction Ticket",
      "Case Service Type": "CS-X",
    },
    {
      Title: "6281234567890131 - Outbound - WCT",
      "Case Type": "Case Ticket",
      "Case Service Type": "CS-Y",
    },
    {
      Title: "6281234567890132 - Inbound - WCT",
      "Case Type": "Interaction Ticket",
      "Case Service Type": "CS-Z",
    },
    {
      Title: "6281234567890123 - Outbound - WCT",
      "Case Type": "Interaction Ticket",
      "Case Service Type": "CS-PAKET",
    },
  ];
  const wctIndex = buildWCTIndex(rows);
  const evaluate = (row) => evaluateRow(row, {}, wctIndex);

  // Typo Outbound/Attempt: sebelumnya Belum CO, sekarang CO Tidak Sesuai + Inbound.
  assert.deepEqual(evaluate({ "KATEGORI DATA": "WCT", CASE_ID: "6281234567890130" }), {
    [GAP_CO_KEY]: "Inbound",
    [GAP_STATUS_KEY]: "CO Tidak Sesuai",
    Keterangan: "Title WCT tidak mengandung Outbound/Attempt",
    [WCT_TITLE_KEY]: "6281234567890130 - Attemot - WCT",
  });

  assert.deepEqual(evaluate({ "KATEGORI DATA": "WCT", CASE_ID: "6281234567890131" }), {
    [GAP_CO_KEY]: "Inbound",
    [GAP_STATUS_KEY]: "CO Tidak Sesuai",
    Keterangan: "Case Type bukan Interaction Ticket",
    [WCT_TITLE_KEY]: "6281234567890131 - Outbound - WCT",
  });

  assert.deepEqual(
    evaluate({
      "KATEGORI DATA": "WCT",
      CASE_ID: "6281234567890132",
      "ID 1": "CS-Z",
    }),
    {
      [GAP_CO_KEY]: "Inbound",
      [GAP_STATUS_KEY]: "CO Tidak Sesuai",
      Keterangan: "Title WCT tidak mengandung Outbound/Attempt",
      [WCT_TITLE_KEY]: "6281234567890132 - Inbound - WCT",
    }
  );

  // Case ID tidak ditemukan -> Belum CO + Result GAP CO Belum CO.
  assert.deepEqual(evaluate({ "KATEGORI DATA": "WCT", CASE_ID: "6281234567899999" }), {
    [GAP_CO_KEY]: "Belum CO",
    [GAP_STATUS_KEY]: "Belum CO",
    Keterangan: "Case ID tidak ditemukan",
    [WCT_TITLE_KEY]: "",
  });

  // Tanpa ID 1 / REASON ID, pengecekan service type dilewati (format lama).
  assert.equal(
    evaluate({ "KATEGORI DATA": "WCT", CASE_ID: "6281234567890123" })[GAP_STATUS_KEY],
    "Done CO"
  );
});

test("baris WCT ber-Workflow OCR tetap divalidasi di GAP CO", () => {
  // Catatan: menu Ownership tetap membuang Interaction Ticket ber-Workflow OCR.
  // GAP CO mengikuti alur validasi Case ID / ID 1 / Case Type / Title saja.
  const rows = [
    {
      Title: "6281234567800001 - Outbound - WCT",
      "Case Type": "Interaction Ticket",
      WorkFlow: "XLSatu_Case_OCR",
    },
    {
      Title: "6281234567800002 - Outbound - WCT",
      "Case Type": "Interaction Ticket",
      WorkFlow: "XLSatu_Case_NONOCR_OWS",
    },
  ];
  const wctIndex = buildWCTIndex(rows);

  for (const id of ["6281234567800001", "6281234567800002"]) {
    assert.deepEqual(evaluateRow({ "KATEGORI DATA": "WCT", CASE_ID: id }, {}, wctIndex), {
      [GAP_CO_KEY]: "Done CO",
      [GAP_STATUS_KEY]: "Done CO",
      Keterangan: "OK",
      [WCT_TITLE_KEY]: `${id} - Outbound - WCT`,
    });
  }

  const finalData = processGapRows({
    gapRows: [
      { "KATEGORI DATA": "BIASA", CASE_ID: "C100" },
      { "KATEGORI DATA": "WCT", CASE_ID: "6281234567800001" },
      { "KATEGORI DATA": "WCT", CASE_ID: "6281234567800002" },
    ],
    scRows,
    wctRows: rows,
  });
  assert.deepEqual(
    finalData.map((item) => item.CASE_ID),
    ["C100", "6281234567800001", "6281234567800002"]
  );
  assert.deepEqual(summarizeGapResult(finalData), { total: 3, done: 3, belum: 0, tidak: 0 });
});

test("BIASA memakai Direction SC dan REASON ID lama", () => {
  const scIndex = buildSCIndex(scRows);
  const wctIndex = buildWCTIndex(wctRows);

  assert.deepEqual(evaluateRow({ "KATEGORI DATA": "BIASA", CASE_ID: "C100" }, scIndex, wctIndex), {
    [GAP_CO_KEY]: "Done CO",
    [GAP_STATUS_KEY]: "Done CO",
    Keterangan: "OK",
    [WCT_TITLE_KEY]: "",
  });

  // Direction Inbound: acuan ketemu tetapi tanpa Outbound/Attempt -> Belum CO.
  assert.deepEqual(evaluateRow({ "KATEGORI DATA": "BIASA", CASE_ID: "C101" }, scIndex, wctIndex), {
    [GAP_CO_KEY]: "Inbound",
    [GAP_STATUS_KEY]: "Belum CO",
    Keterangan: "Direction tidak memuat Outbound/Attempt",
    [WCT_TITLE_KEY]: "",
  });

  assert.deepEqual(evaluateRow({ "KATEGORI DATA": "BIASA", CASE_ID: "C999" }, scIndex, wctIndex), {
    [GAP_CO_KEY]: "Belum CO",
    [GAP_STATUS_KEY]: "Belum CO",
    Keterangan: "Case ID tidak ditemukan",
    [WCT_TITLE_KEY]: "",
  });

  // REASON ID lama tetap dibandingkan bila kolomnya ada.
  assert.deepEqual(
    evaluateRow({ "REASON ID": "R-TAGIHAN", CASE_ID: "C101" }, scIndex, wctIndex),
    {
      [GAP_CO_KEY]: "Inbound",
      [GAP_STATUS_KEY]: "Belum CO",
      Keterangan: "Direction tidak memuat Outbound/Attempt",
      [WCT_TITLE_KEY]: "",
    }
  );
  assert.deepEqual(
    evaluateRow({ "REASON ID": "R-TAGIHAN", CASE_ID: "C102" }, scIndex, wctIndex),
    {
      [GAP_CO_KEY]: "Inbound",
      [GAP_STATUS_KEY]: "CO Tidak Sesuai",
      Keterangan: "Reason ID berbeda",
      [WCT_TITLE_KEY]: "",
    }
  );

  // Format Case ID tak dikenali tetap jatuh ke Belum CO.
  assert.deepEqual(evaluateRow({ CASE_ID: "ABC" }, scIndex, wctIndex), {
    [GAP_CO_KEY]: "Belum CO",
    [GAP_STATUS_KEY]: "Belum CO",
    Keterangan: "Format Case ID tidak dikenali",
    [WCT_TITLE_KEY]: "",
  });

  assert.equal(titleGapCo("6281234567890123 - Outbound"), "Outbound");
});

test("kolom __EMPTY dari SheetJS dibuang dari tampilan dan export", () => {
  const rows = [
    { No: 1, "KATEGORI DATA": "BIASA", CASE_ID: "C100", __EMPTY: "", __EMPTY_1: "", __EMPTY_2: "" },
    { No: 2, "KATEGORI DATA": "WCT", CASE_ID: "6281234567890123", __EMPTY: "", __EMPTY_1: "", __EMPTY_2: "" },
  ];

  assert.deepEqual(Object.keys(stripEmptyColumns(rows)[0]), ["No", "KATEGORI DATA", "CASE_ID"]);

  const finalData = processGapRows({ gapRows: rows, scRows, wctRows });
  assert.deepEqual(Object.keys(finalData[0]), [
    "No",
    "KATEGORI DATA",
    "CASE_ID",
    WCT_TITLE_KEY,
    ...GAP_RESULT_KEYS,
  ]);
  assert.equal(finalData[1][GAP_CO_KEY], "Done CO");

  const book = XLSX.read(Buffer.from(buildGapExportFile(finalData)), { type: "buffer" });
  const header = XLSX.utils
    .sheet_to_json(book.Sheets.Hasil, { header: 1, raw: true })[0]
    .map(String);
  assert.deepEqual(header, [
    "No",
    "KATEGORI DATA",
    "CASE_ID",
    WCT_TITLE_KEY,
    ...GAP_RESULT_KEYS,
  ]);
  assert.equal(
    header.some((key) => /^__EMPTY/i.test(key)),
    false,
    "export still has __EMPTY columns"
  );
});

test("processGapRows keeps GAP data as-is and appends Result GAP CO + Status", () => {
  const result = processGapRows({ gapRows, scRows, wctRows });

  assert.equal(result.length, gapRows.length);
  assert.deepEqual(Object.keys(result[0]), [
    "KATEGORI DATA",
    "CASE_ID",
    WCT_TITLE_KEY,
    ...GAP_RESULT_KEYS,
  ]);
  assert.equal(result[0]["KATEGORI DATA"], "BIASA");
  assert.equal(result[0].CASE_ID, "C100");
  assert.equal(result[0][GAP_CO_KEY], "Done CO");
  assert.equal(result[0][GAP_STATUS_KEY], "Done CO");

  assert.deepEqual(summarizeGapResult(result), {
    total: 14,
    done: 5,
    belum: 7,
    tidak: 2,
  });
});

test("usesNewGapFormat detects the Ownership Digital export shape", () => {
  assert.equal(usesNewGapFormat([]), true);
  assert.equal(usesNewGapFormat(gapRows), true);
  assert.equal(usesNewGapFormat([{ "REASON ID": "R1", "CASE ID": "C1" }]), false);
});

test("GAP CO export keeps the data columns and adds the requested formatting", () => {
  // Baris seragam supaya header export deterministik (json_to_sheet memakai
  // union kunci dari seluruh baris, sama seperti GAPCO_v2.html).
  const finalData = processGapRows({ gapRows: gapRows.slice(0, 7), scRows, wctRows });
  const bytes = buildGapExportFile(finalData);

  const archive = unzipSync(new Uint8Array(bytes));
  const sheetXml = strFromU8(archive["xl/worksheets/sheet1.xml"]);
  const stylesXml = strFromU8(archive["xl/styles.xml"]);

  // Formatting sama seperti export Ownership Digital.
  assert.match(stylesXml, /1F4E79/, "header fill colour is missing");
  assert.match(stylesXml, /FFFFFFFF/, "white bold header font is missing");
  assert.match(stylesXml, /horizontal="center"/);
  assert.match(stylesXml, /vertical="center"/);
  assert.match(stylesXml, /<left style="thin"/);
  assert.match(sheetXml, /<pane[^>]*state="frozen"/, "header row is not frozen");
  assert.match(sheetXml, /<autoFilter /);

  // Kontrak data: kolom GAP apa adanya lalu Result GAP CO + Status + Keterangan.
  const book = XLSX.read(Buffer.from(bytes), { type: "buffer" });
  assert.deepEqual(book.SheetNames, ["Hasil"]);

  const sheet = book.Sheets.Hasil;
  const header = XLSX.utils
    .sheet_to_json(sheet, { header: 1, raw: true })[0]
    .map(String);
  assert.deepEqual(header, ["KATEGORI DATA", "CASE_ID", WCT_TITLE_KEY, ...GAP_RESULT_KEYS]);
  // Result GAP CO = kolom paling kanan.
  assert.deepEqual(header.slice(-3), [GAP_STATUS_KEY, "Keterangan", GAP_CO_KEY]);
  assert.equal(header[header.length - 1], GAP_CO_KEY);

  // Title WCT tampil tepat di sebelah CASE_ID dan hanya terisi untuk baris WCT.
  assert.equal(sheet.C2.v, "");
  assert.equal(sheet.C6.v, "6281234567890123 - Outbound - WCT");

  // CASE_ID harus tetap sel teks.
  assert.equal(sheet.B2.t, "s");
  assert.equal(sheet.B2.v, "C100");

  // Status + Keterangan, lalu Result GAP CO di kolom terakhir.
  assert.equal(sheet.D2.v, "Done CO"); // BIASA C100
  assert.equal(sheet.E2.v, "OK");
  assert.equal(sheet.F2.v, "Done CO");
  assert.equal(sheet.D3.v, "Belum CO"); // BIASA C101
  assert.equal(sheet.E3.v, "Direction tidak memuat Outbound/Attempt");
  assert.equal(sheet.F3.v, "Inbound");
  assert.equal(sheet.D4.v, "Done CO"); // BIASA C102
  assert.equal(sheet.F4.v, "Done CO");
  assert.equal(sheet.D5.v, "Belum CO"); // BIASA C999 tidak ditemukan
  assert.equal(sheet.F5.v, "Belum CO");
  assert.equal(sheet.D6.v, "Done CO"); // WCT 6281234567890123
  assert.equal(sheet.F6.v, "Done CO");
  assert.equal(sheet.D7.v, "CO Tidak Sesuai"); // WCT 6281234567890124
  assert.equal(sheet.F7.v, "Inbound");
  assert.equal(sheet.D8.v, "Belum CO"); // WCT 6281234567899999
  assert.equal(sheet.F8.v, "Belum CO");

  // Kolom Result GAP CO: latar kuning + teks hijau/oranye/merah.
  assert.match(stylesXml, /FFEB9C/i, "latar kuning kolom Result GAP CO hilang");
  assert.match(stylesXml, /15803D/i, "teks hijau Done CO hilang");
  assert.match(stylesXml, /C2410C/i, "teks oranye Inbound hilang");
  assert.match(stylesXml, /B91C1C/i, "teks merah Belum CO hilang");

  assert.equal(GAP_EXPORT_FILENAME, "Hasil_Proses_GAP_CO.xlsx");
});
