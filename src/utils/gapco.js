import XLSX from "xlsx-js-style";
import { freezeHeaderRow } from "./xlsxFreeze.js";
import { isInteractionTicket } from "./workflow.js";

/**
 * GAP CO - validasi hasil export Ownership Digital terhadap file SC dan WCT.
 *
 * Alur validasi baris WCT:
 * 1. `CASE_ID` (kolom export) dicari di kolom `Title` file WCT.
 * 2. Bila ditemukan, `ID 1` (kolom J export) dibandingkan dengan
 *    `Case Service Type` (kolom D WCT). File WCT menulis pemisah "->" sedangkan
 *    export memakai spasi, jadi keduanya dinormalisasi dulu (lihat `clean()`).
 * 3. `Case Type` WCT harus Interaction Ticket.
 * 4. `Title` WCT (kolom F) harus memuat Outbound/Attempt.
 * Semua lolos -> Done CO. Case ID ditemukan tetapi ada validasi gagal -> CO Tidak
 * Sesuai dengan Result GAP CO Inbound. Case ID tidak ditemukan -> Belum CO.
 *
 * Baris BIASA memakai file SC (Direction) seperti sebelumnya, ditambah
 * perbandingan REASON ID bila kolom itu masih ada di file.
 *
 * Input GAP = file `Final_Checker_Distribution_Report.xlsx` hasil export menu
 * Ownership Digital, jadi hasil export di menu itu bisa langsung dipakai di sini.
 */

export const GAP_EXPORT_FILENAME = "Hasil_Proses_GAP_CO.xlsx";

/** Kolom hasil tambahan yang ditulis sistem di sebelah kanan data GAP. */
export const GAP_CO_KEY = "Result GAP CO";
export const GAP_STATUS_KEY = "Status";
// Result GAP CO sengaja paling kanan (kolom terakhir) setelah Status + Keterangan.
export const GAP_RESULT_KEYS = [GAP_STATUS_KEY, "Keterangan", GAP_CO_KEY];

/** Title baris WCT yang cocok, ditulis tepat di sebelah kolom CASE_ID. */
export const WCT_TITLE_KEY = "Title WCT";

const CASE_ID_HEADERS = ["case_id", "case id", "case code"];

/** Label hasil pembacaan Title/Direction (Outbound/Attempt/Inbound). */
export const GAP_CO_LABELS = {
  outbound: "Outbound",
  attempt: "Attempt",
  inbound: "Inbound",
};

const GAP_CO_TITLE_INVALID = "Title WCT tidak mengandung Outbound/Attempt";
const GAP_CO_DIRECTION_INVALID = "Direction tidak memuat Outbound/Attempt";

/** Isi kolom "Result GAP CO" (badge berwarna). */
export const GAP_RESULT_LABELS = {
  done: "Done CO",
  inbound: "Inbound",
  belum: "Belum CO",
};

/** Isi kolom "Status" (kategori hasil validasi). */
export const GAP_STATUS_LABELS = {
  done: "Done CO",
  belum: "Belum CO",
  tidak: "CO Tidak Sesuai",
};

/* ------------------------------------------------------------------ helpers */

export function normalizeHeader(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export function getValue(row, candidates) {
  const keys = Object.keys(row);
  for (const c of candidates) {
    const target = normalizeHeader(c);
    const exact = keys.find((k) => normalizeHeader(k) === target);
    if (
      exact !== undefined &&
      row[exact] !== undefined &&
      row[exact] !== null &&
      String(row[exact]).trim() !== ""
    ) {
      return row[exact];
    }
  }
  return "";
}

export function clean(value) {
  return String(value ?? "")
    .replace(/->/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function cleanCaseId(value) {
  return String(value ?? "").trim();
}

/**
 * Hasil evaluasi satu baris: Result GAP CO + Status + Keterangan + Title WCT
 * (hanya terisi untuk baris WCT yang Case ID-nya ditemukan di file WCT).
 */
function gapResult(Status, Keterangan, resultGapCo, titleWct = "") {
  return {
    [GAP_CO_KEY]: resultGapCo,
    [GAP_STATUS_KEY]: Status,
    Keterangan,
    [WCT_TITLE_KEY]: titleWct,
  };
}

/**
 * Menyusun ulang kunci satu baris supaya kolom Title WCT tampil tepat setelah
 * kolom CASE_ID (dipakai tabel maupun export). Jika file GAP tidak punya kolom
 * CASE_ID, kolom itu diletakkan sebelum kolom hasil.
 */
export function orderGapColumns(row) {
  const data = [];
  for (const [key, value] of Object.entries(row)) {
    if (key === WCT_TITLE_KEY || GAP_RESULT_KEYS.includes(key)) continue;
    data.push([key, value]);
  }

  const ordered = [];
  let placed = false;
  for (const entry of data) {
    ordered.push(entry);
    if (!placed && CASE_ID_HEADERS.includes(normalizeHeader(entry[0]))) {
      ordered.push([WCT_TITLE_KEY, row[WCT_TITLE_KEY] ?? ""]);
      placed = true;
    }
  }
  if (!placed) ordered.push([WCT_TITLE_KEY, row[WCT_TITLE_KEY] ?? ""]);

  // Kolom hasil selalu di akhir dengan urutan GAP_RESULT_KEYS.
  for (const key of GAP_RESULT_KEYS) ordered.push([key, row[key] ?? ""]);

  return Object.fromEntries(ordered);
}

/**
 * Validasi kata kunci dari teks acuan: Title file WCT (kolom F) untuk baris WCT,
 * Direction file SC untuk baris BIASA. Teks wajib memuat "Outbound" atau
 * "Attempt"; selain itu - termasuk typo seperti "Outboun" / "Attemp" - dianggap
 * Inbound sehingga CO tidak sah.
 */
export function titleGapCo(title) {
  const text = String(title ?? "");
  if (/outbound/i.test(text)) return GAP_CO_LABELS.outbound;
  if (/attempt/i.test(text)) return GAP_CO_LABELS.attempt;
  return GAP_CO_LABELS.inbound;
}

const EMPTY_HEADER_KEY = /^__EMPTY(_\d+)?$/i;

/**
 * SheetJS menamai kolom tanpa header "__EMPTY", "__EMPTY_1", ... Kolom seperti
 * itu tidak dibutuhkan, jadi dibuang sebelum data ditampilkan maupun diexport.
 */
export function stripEmptyColumns(rows) {
  return (rows || []).map((row) => {
    const cleaned = {};
    for (const [key, value] of Object.entries(row)) {
      if (EMPTY_HEADER_KEY.test(key)) continue;
      cleaned[key] = value;
    }
    return cleaned;
  });
}

/* ------------------------------------------------------------------- index */

export function buildSCIndex(rows) {
  const index = {};
  rows.forEach((sc) => {
    const title = String(sc.Title ?? "").trim();
    const match = title.match(/C\d+/i);
    if (!match) return;
    const id = match[0];
    (index[id] ??= []).push(sc);
  });
  return index;
}

export function buildWCTIndex(rows) {
  const index = {};
  rows.forEach((wct) => {
    const title = String(wct.Title ?? "").trim();
    const match = title.match(/\d{16}/);
    if (!match) return;
    const id = match[0];
    (index[id] ??= []).push(wct);
  });
  return index;
}

/* ------------------------------------------------------------------ evaluasi */

/** REASON ID hanya ada di format lama, dipakai untuk baris BIASA. */
const REASON_HEADERS = ["REASON ID", "Reason ID", "REASON", "Reason"];

/**
 * Format export baru memakai `ID 1` (service type) sebagai acuan kolom
 * `Case Service Type` file WCT. REASON ID tetap dibaca bila file lama dipakai.
 */
const SERVICE_HEADERS = ["ID 1", "ID1", ...REASON_HEADERS];

/**
 * Validasi satu baris GAP (lihat alur di komentar atas file).
 *
 * Hasil: { "Result GAP CO", Status, Keterangan, "Title WCT" }.
 */
export function evaluateRow(row, scIndex, wctIndex) {
  const id = cleanCaseId(getValue(row, ["CASE_ID", "Case ID", "Case Code"]));
  const kategori = String(getValue(row, ["KATEGORI DATA", "Kategori", "CATEGORY"]))
    .trim()
    .toUpperCase();

  if (kategori === "BIASA" || (kategori === "" && id.startsWith("C"))) {
    const reason = clean(getValue(row, REASON_HEADERS));
    const matches = scIndex[id];
    if (!matches) {
      return gapResult(GAP_STATUS_LABELS.belum, "Case ID tidak ditemukan", GAP_RESULT_LABELS.belum);
    }

    // Case ID ditemukan: Direction (acuan BIASA) wajib memuat Outbound/Attempt.
    // Tanpa kata itu - bukan hanya typo - baris terbaca Belum CO.
    let candidate = null;
    let keywordMatch = null;
    for (const match of matches) {
      const reasonSC = clean(
        `${match["Reason 1"] || ""} ${match["Reason 2"] || ""} ${match["Reason 3"] || ""}`
      );
      const direction = String(match.Direction || "").trim();
      const reasonOk = reason ? reasonSC === reason : true;
      if (!reasonOk) continue;
      candidate ??= match;
      if (titleGapCo(direction) !== GAP_CO_LABELS.inbound) {
        keywordMatch = match;
        break;
      }
    }
    if (keywordMatch) return gapResult(GAP_STATUS_LABELS.done, "OK", GAP_RESULT_LABELS.done);
    if (candidate) {
      return gapResult(GAP_STATUS_LABELS.belum, GAP_CO_DIRECTION_INVALID, GAP_RESULT_LABELS.inbound);
    }
    return gapResult(GAP_STATUS_LABELS.tidak, "Reason ID berbeda", GAP_RESULT_LABELS.inbound);
  }

  // Cabang WCT: ID 1 -> Case Service Type -> Case Type -> Title WCT.
  if (kategori === "WCT" || (kategori === "" && /^\d{15,}$/.test(id))) {
    const matches = wctIndex[id];
    if (!matches) {
      return gapResult(GAP_STATUS_LABELS.belum, "Case ID tidak ditemukan", GAP_RESULT_LABELS.belum);
    }

    // Title WCT ditampilkan apa adanya di sebelah CASE_ID agar mudah divalidasi.
    const wctTitle = String(matches[0].Title ?? "").trim();
    // ID 1: "Complaint FBB Data Connection ..." vs WCT
    // "Complaint FBB->Data Connection->..." - clean() menyamakan keduanya.
    const service = clean(getValue(row, SERVICE_HEADERS));

    let reasonMatch = false;
    let typeMatch = false;
    let titleMatch = null;
    for (const match of matches) {
      if (service && clean(match["Case Service Type"]) !== service) continue;
      reasonMatch = true;
      if (!isInteractionTicket(match["Case Type"])) continue;
      typeMatch = true;
      if (titleGapCo(match.Title) !== GAP_CO_LABELS.inbound) {
        titleMatch = match;
        break;
      }
    }
    if (titleMatch) {
      return gapResult(GAP_STATUS_LABELS.done, "OK", GAP_RESULT_LABELS.done, wctTitle);
    }
    if (!reasonMatch) {
      return gapResult(
        GAP_STATUS_LABELS.tidak,
        "Reason ID berbeda",
        GAP_RESULT_LABELS.inbound,
        wctTitle
      );
    }
    if (!typeMatch) {
      return gapResult(
        GAP_STATUS_LABELS.tidak,
        "Case Type bukan Interaction Ticket",
        GAP_RESULT_LABELS.inbound,
        wctTitle
      );
    }
    // Termasuk typo seperti "Outboun" / "Attemp": CO Tidak Sesuai + Inbound.
    return gapResult(
      GAP_STATUS_LABELS.tidak,
      GAP_CO_TITLE_INVALID,
      GAP_RESULT_LABELS.inbound,
      wctTitle
    );
  }

  // Fallback untuk baris tak terduga / format lama.
  if (id.startsWith("C")) {
    return gapResult(GAP_STATUS_LABELS.belum, "Case ID tidak ditemukan", GAP_RESULT_LABELS.belum);
  }
  if (/^\d{15,}$/.test(id)) {
    return gapResult(GAP_STATUS_LABELS.belum, "Case ID tidak ditemukan", GAP_RESULT_LABELS.belum);
  }
  return gapResult(GAP_STATUS_LABELS.belum, "Format Case ID tidak dikenali", GAP_RESULT_LABELS.belum);
}

/* -------------------------------------------------------------- processing */

/**
 * Menilai seluruh baris GAP. Setiap baris = data GAP apa adanya (tanpa kolom
 * "__EMPTY") + Title WCT di sebelah CASE_ID + Result GAP CO + Status + Keterangan.
 * Semua baris GAP ikut hasil - tidak ada baris yang dibuang.
 */
export function processGapRows({ gapRows, scRows, wctRows }) {
  const scIndex = buildSCIndex(scRows || []);
  const wctIndex = buildWCTIndex(wctRows || []);
  return stripEmptyColumns(gapRows).map((row) =>
    orderGapColumns({ ...row, ...evaluateRow(row, scIndex, wctIndex) })
  );
}

/** Ringkasan untuk kartu metrik, dihitung dari kolom Status. */
export function summarizeGapResult(finalData) {
  const rows = finalData || [];
  return {
    total: rows.length,
    done: rows.filter((x) => x[GAP_STATUS_KEY] === GAP_STATUS_LABELS.done).length,
    belum: rows.filter((x) => x[GAP_STATUS_KEY] === GAP_STATUS_LABELS.belum).length,
    tidak: rows.filter((x) => x[GAP_STATUS_KEY] === GAP_STATUS_LABELS.tidak).length,
  };
}

/** True bila file GAP memakai format export baru (tanpa REASON ID). */
export function usesNewGapFormat(rows) {
  if (!rows.length) return true;
  return "KATEGORI DATA" in rows[0] || "CASE_ID" in rows[0];
}

/* ------------------------------------------------------------------ reading */

/**
 * Membaca sheet pertama sebuah file (.xlsx/.xls/.csv) menjadi array baris.
 * Sama seperti readFile() di GAPCO_v2.html: CSV dibaca binary, sisanya array.
 */
export async function readSheetRows(file) {
  const ext = file.name.split(".").pop().toLowerCase();

  const workbook = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const wb =
          ext === "csv"
            ? XLSX.read(e.target.result, { type: "binary" })
            : XLSX.read(new Uint8Array(e.target.result), { type: "array" });
        resolve(wb);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = reject;
    if (ext === "csv") reader.readAsBinaryString(file);
    else reader.readAsArrayBuffer(file);
  });

  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) throw new Error("Sheet pertama tidak ditemukan");
  // Kolom tanpa header ("__EMPTY", "__EMPTY_1", ...) tidak ikut ditampilkan.
  return stripEmptyColumns(XLSX.utils.sheet_to_json(sheet, { raw: false, defval: "" }));
}

/* ------------------------------------------------------------------- export */

const HEADER_FILL_RGB = "FF1F4E79"; // navy, sama dengan identitas aplikasi
const BORDER = { style: "thin", color: { rgb: "FFDDE4EC" } };
const CELL_BORDER = { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER };

const HEADER_STYLE = {
  fill: { patternType: "solid", fgColor: { rgb: HEADER_FILL_RGB } },
  font: { bold: true, color: { rgb: "FFFFFFFF" }, sz: 11 },
  alignment: { horizontal: "center", vertical: "center", wrapText: true },
  border: CELL_BORDER,
};

const CELL_STYLE = {
  alignment: { horizontal: "center", vertical: "center" },
  border: CELL_BORDER,
};

/** Kolom Result GAP CO: latar kuning, teks berwarna sesuai status. */
const GAP_RESULT_FILL_RGB = "FFFFEB9C";
const GAP_RESULT_TEXT_RGB = {
  "Done CO": "FF15803D", // hijau
  Inbound: "FFC2410C", // oranye
  "Belum CO": "FFB91C1C", // merah
};

function gapResultCellStyle(value) {
  return {
    alignment: CELL_STYLE.alignment,
    border: CELL_BORDER,
    fill: { patternType: "solid", fgColor: { rgb: GAP_RESULT_FILL_RGB } },
    font: { color: { rgb: GAP_RESULT_TEXT_RGB[value] || "FF1F2937" } },
  };
}

/**
 * Membangun isi file hasil (tanpa efek samping, bisa diuji di Node).
 * Kolom mengikuti data GAP apa adanya lalu Result + Keterangan + GAP CO - sama
 * seperti `XLSX.utils.json_to_sheet(window.finalData)` di GAPCO_v2.html, ditambah
 * kolom GAP CO dan tanpa kolom "__EMPTY".
 */
export function buildGapExportFile(finalData) {
  const rows = stripEmptyColumns(finalData);
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const resultColumn = rows.length ? Object.keys(rows[0]).indexOf(GAP_CO_KEY) : -1;

  const range = XLSX.utils.decode_range(worksheet["!ref"] || "A1:A1");
  for (let row = range.s.r; row <= range.e.r; row += 1) {
    for (let col = range.s.c; col <= range.e.c; col += 1) {
      const address = XLSX.utils.encode_cell({ r: row, c: col });
      const cell = worksheet[address];
      if (!cell) continue;
      if (row === 0) cell.s = HEADER_STYLE;
      else if (col === resultColumn) cell.s = gapResultCellStyle(String(cell.v ?? ""));
      else cell.s = CELL_STYLE;
    }
  }

  const columnCount = range.e.c + 1;
  worksheet["!cols"] = Array.from({ length: columnCount }, (_, index) =>
    index === 0 ? { wch: 6 } : { wch: 22 }
  );
  worksheet["!autofilter"] = { ref: worksheet["!ref"] };

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Hasil");

  const array = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  return freezeHeaderRow(array);
}

/** Unduh di browser dengan nama file yang sama seperti GAPCO_v2.html. */
export function exportGapExcel(finalData) {
  if (!finalData || finalData.length === 0) return;

  const bytes = buildGapExportFile(finalData);
  const blob = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = GAP_EXPORT_FILENAME;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
