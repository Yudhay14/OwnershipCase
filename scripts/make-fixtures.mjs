/**
 * Generates the Excel fixtures used by the browser smoke test.
 * Usage: node scripts/make-fixtures.mjs
 */
import XLSX from "xlsx-js-style";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, "../tests/fixtures");
mkdirSync(outDir, { recursive: true });

export const FILE_DATE = "2026-10-07";

function write(rows, file, sheetName = "Sheet1") {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, sheetName);
  const buffer = XLSX.write(book, { type: "buffer", bookType: "xlsx" });
  writeFileSync(resolve(outDir, file), buffer);
}

write(
  [
    ["AGENT", "CREATE DATE", "CASE ID", "LOG IN ID", "MSISDN", "ID 1"],
    ["Yulia Prihatini", FILE_DATE, "1401294160510001", "VADS.YULI1524", "628110001", "ID-1"],
    ["Selfin Rahmansyah", FILE_DATE, "CASE-2", "VADS.SELFINR", "628110002", "ID-2"],
    ["Not A Real Agent", FILE_DATE, "CASE-3", "VADS.GHOST", "628110003", "ID-3"],
  ],
  "LogBiasa.xlsx"
);

write(
  [
    ["Creator", "Case Creation Time", "Case Code", "LOG IN ID", "Service Number", "ID1"],
    ["Arpin", FILE_DATE, "W-1", "VADS.Arpin1534", "628220001", "WID-1"],
    ["Eka Arsyad Handayani", FILE_DATE, "W-2", "VADS.EKAA", "628220002", "WID-2"],
    ["Gilang Ramadhan", FILE_DATE, "W-3", "VADS.GRAMADH", "628220003", "WID-3"],
  ],
  "CO_WCT.xlsx",
  "Log."
);

write(
  [
    ["No", "Agent Name", "x", "y", "Schedule WFM"],
    [1, "Yulia Prihatini", "", "", "5"],
    [2, "Arpin", "", "", "6a"], // Support Jakarta -> diabaikan schedule
    [3, "Selfin Rahmansyah", "", "", "15"],
  ],
  "ScheduleJakarta.xlsx",
  "Absenteeism"
);

write(
  [
    ["No", "Agent Name", "x", "y", "z", "Schedule WFM"],
    [1, "Sidiq Arief Rivai", "", "", "", "7"],
    [2, "Tiyara Alifianti", "", "", "", "16"],
  ],
  "ScheduleJogja.xlsx",
  "Absenteism"
);

/* ------------------------------------------------------- fixture site Jogja */

write(
  [
    ["AGENT", "CREATE DATE", "CASE ID", "LOG IN ID", "MSISDN", "ID 1"],
    ["Sidiq Arief Rivai", FILE_DATE, "JOG-1", "VADS.SIDIQA", "628310001", "JD-1"],
    // Agent Jakarta: harus dibuang saat tab site Jogja aktif.
    ["Yulia Prihatini", FILE_DATE, "JOG-2", "VADS.YULI1524", "628310002", "JD-2"],
  ],
  "LogBiasaJogja.xlsx"
);

write(
  [
    ["Creator", "Case Creation Time", "Case Code", "LOG IN ID", "Service Number", "ID1"],
    ["Imeilia yulinda salma", FILE_DATE, "JW-1", "VADS.IMEILIA", "628320001", "JWD-1"],
    ["Yulia Prihatini", FILE_DATE, "JW-2", "VADS.YULI1524", "628320002", "JWD-2"],
  ],
  "CO_WCTJogja.xlsx",
  "Log."
);

/* --------------------------------------------------------------- GAP CO */

// File GAP Export meniru hasil export menu Ownership Digital.
write(
  [
    [
      "No",
      "KATEGORI DATA",
      "CASE_ID",
      "CREATE_DATE",
      "CREATOR",
      "SCHEDULE",
      "LOG IN ID",
      "MSISDN",
      "ID 1",
      "CHECKER",
    ],
    [1, "BIASA", "C100", FILE_DATE, "Yulia Prihatini", "5", "VADS.YULI1524", "628110001", "ID-1", "Yulia Prihatini"],
    [2, "BIASA", "C101", FILE_DATE, "Arpin", "6a", "VADS.Arpin1534", "628110002", "ID-2", "Arpin"],
    // CASE_ID sengaja ditulis sebagai teks agar tidak jadi notasi ilmiah.
    // ID 1 harus sama dengan Case Service Type di WCTRef agar validasinya lolos.
    [3, "WCT", "6281234567890123", FILE_DATE, "Gilang Ramadhan", "7", "VADS.GRAMADH", "628110003", "CS-PAKET", "Gilang Ramadhan"],
  ],
  "GapExport.xlsx"
);

write(
  [
    ["Title", "Reason 1", "Reason 2", "Reason 3", "Direction"],
    ["C100 - keluhan jaringan", "R-JARINGAN", "", "", "Outbound"],
    ["C101 - keluhan tagihan", "R-TAGIHAN", "", "", "Inbound"],
  ],
  "SC.xlsx"
);

write(
  [
    ["Title", "Case Type", "Case Service Type"],
    ["6281234567890123 - Outbound - WCT", "Interaction Ticket", "CS-PAKET"],
  ],
  "WCTRef.xlsx"
);

console.log(`Fixtures written to ${outDir}`);
