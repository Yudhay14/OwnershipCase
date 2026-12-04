import XLSX from "xlsx-js-style";
import { freezeHeaderRow } from "./xlsxFreeze.js";

/**
 * GAP CO - validasi hasil export Ownership Digital terhadap file SC dan WCT.
 *
 * LOCKED: seluruh aturan di bawah adalah port apa adanya dari GAPCO_v2.html
 * (index SC/WCT, perbandingan REASON ID, Direction, Case Type, dan urutan kolom
 * hasil). Yang ditambahkan hanya formatting Excel (header berwarna, rata tengah,
 * border, freeze, autofilter) supaya seragam dengan export Ownership Digital.
 *
 * Input GAP = file `Final_Checker_Distribution_Report.xlsx` hasil export menu
 * Ownership Digital, jadi hasil export di menu itu bisa langsung dipakai di sini.
 */

export const GAP_EXPORT_FILENAME = "Hasil_Proses_GAP_CO.xlsx";

/** Kolom hasil tambahan yang ditulis sistem di sebelah kanan data GAP. */
export const GAP_CO_KEY = "GAP CO";
export const GAP_RESULT_KEYS = ["Result", "Keterangan", GAP_CO_KEY];

/** Title baris WCT yang cocok, ditulis tepat di sebelah kolom CASE_ID. */
export const WCT_TITLE_KEY = "Title WCT";

const CASE_ID_HEADERS = ["case_id", "case id", "case code"];

/** Isi kolom GAP CO: hasil pembacaan Title file WCT. */
export const GAP_CO_LABELS = {
  outbound: "Outbound",
  attempt: "Attempt",
  inbound: "Inbound",
};

const GAP_CO_TITLE_INVALID = "Title WCT tidak mengandung Outbound/Attempt";
const GAP_CO_DIRECTION_INVALID = "Direction tidak memuat Outbound/Attempt";

/** Header kolom Workflow di file WCT (kolom W). */
const WORKFLOW_HEADERS = ["WorkFlow", "Workflow", "Work Flow"];

export const GAP_RESULT_LABELS = {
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
 * Hasil evaluasi satu baris: Result + Keterangan + kolom GAP CO + Title WCT
 * (hanya terisi untuk baris WCT yang Case ID-nya ditemukan di file WCT).
 */
function gapResult(Result, Keterangan, gapCo = "", titleWct = "") {
  return { Result, Keterangan, [GAP_CO_KEY]: gapCo, [WCT_TITLE_KEY]: titleWct };
}

/**
 * Menyusun ulang kunci satu baris supaya kolom Title WCT tampil tepat setelah
 * kolom CASE_ID (dipakai tabel maupun export). Jika file GAP tidak punya kolom
 * CASE_ID, kolom itu diletakkan sebelum kolom hasil.
 */
export function orderGapColumns(row) {
  const data = [];
  const extra = [];
  for (const [key, value] of Object.entries(row)) {
    if (key === WCT_TITLE_KEY) continue;
    if (GAP_RESULT_KEYS.includes(key)) extra.push([key, value]);
    else data.push([key, value]);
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

  return Object.fromEntries([...ordered, ...extra]);
}

/**
 * Isi kolom GAP CO dari teks acuan: Title file WCT (kolom F) untuk baris WCT,
 * Direction file SC untuk baris BIASA. Teks wajib memuat kata "Outbound" atau
 * "Attempt"; selain itu - termasuk typo seperti "Outboun" / "Attemp" - dianggap
 * Inbound sehingga CO tidak sah.
 */
export function titleGapCo(title) {
  const text = String(title ?? "");
  if (/outbound/i.test(text)) return GAP_CO_LABELS.outbound;
  if (/attempt/i.test(text)) return GAP_CO_LABELS.attempt;
  return GAP_CO_LABELS.inbound;
}

/**
 * Baris WCT ber-Case Type "Interaction Ticket" masih dicek kolom Workflow (W).
 * Workflow yang memuat "OCR" (mis. `XLSatu_Case_OCR`) dikeluarkan dari hasil,
 * sedangkan "NOCR" (mis. `XLSatu_Case_NONOCR_OWS`) tetap dihitung karena NONOCR
 * mengandung NOCR.
 */
export function workflowHasOcr(value) {
  return /ocr/i.test(String(value ?? "").replace(/nocr/gi, " "));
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

export function evaluateRow(row, scIndex, wctIndex) {
  const id = cleanCaseId(getValue(row, ["CASE_ID", "Case ID", "Case Code"]));
  const kategori = String(getValue(row, ["KATEGORI DATA", "Kategori", "CATEGORY"]))
    .trim()
    .toUpperCase();
  const reasonRaw = getValue(row, ["REASON ID", "Reason ID", "REASON", "Reason"]);
  const reason = clean(reasonRaw);

  // Pertahankan perbandingan REASON ID lama selama kolomnya masih ada.
  if (kategori === "BIASA" || (kategori === "" && id.startsWith("C"))) {
    const matches = scIndex[id];
    if (!matches) return gapResult("Belum CO", "Case ID tidak ditemukan");

    // Case ID ditemukan: Direction (acuan BIASA) wajib memuat Outbound/Attempt.
    // Tanpa kata itu - bukan hanya typo - baris terbaca Belum CO.
    let candidate = null;
    let keywordMatch = null;
    let reasonMatch = false;
    for (const match of matches) {
      const reasonSC = clean(
        `${match["Reason 1"] || ""} ${match["Reason 2"] || ""} ${match["Reason 3"] || ""}`
      );
      const direction = String(match.Direction || "").trim();
      const reasonOk = reason ? reasonSC === reason : true;
      if (reason && reasonOk) reasonMatch = true;
      if (!reasonOk) continue;
      candidate ??= match;
      if (titleGapCo(direction) !== GAP_CO_LABELS.inbound) {
        keywordMatch = match;
        break;
      }
    }
    if (keywordMatch) return gapResult("Done CO", "OK", titleGapCo(keywordMatch.Direction));
    if (candidate) return gapResult("Belum CO", GAP_CO_DIRECTION_INVALID, GAP_CO_LABELS.inbound);
    return gapResult("CO Tidak Sesuai", "Reason ID berbeda");
  }

  // Cabang WCT. Export Ownership Digital tidak punya REASON ID, jadi validasi
  // memakai kecocokan Case ID dan status Case Type. Jika REASON ID ada,
  // perbandingan reason lama tetap dijalankan.
  if (kategori === "WCT" || (kategori === "" && /^\d{15,}$/.test(id))) {
    const matches = wctIndex[id];
    if (!matches) return gapResult("Belum CO", "Case ID tidak ditemukan");

    // Title WCT ditampilkan apa adanya di sebelah CASE_ID agar mudah divalidasi.
    const wctTitle = String(matches[0].Title ?? "").trim();

    // Validasi lama (Case Type + REASON ID bila ada) dijalankan dulu, lalu Title
    // WCT dicek ulang: hanya "Attempt"/"Outbound" yang membuat CO sah.
    let candidate = null;
    let ocrMatch = null;
    let titleMatch = null;
    let reasonMatch = false;
    let gapCo = "";
    for (const match of matches) {
      const reasonWCT = clean(match["Case Service Type"]);
      const caseType = String(match["Case Type"] || "").trim();
      const reasonOk = reason ? reasonWCT === reason : true;
      if (reason && reasonOk) reasonMatch = true;
      if (!reasonOk) continue;
      gapCo ||= titleGapCo(match.Title);
      if (caseType !== "Interaction Ticket") continue;
      // Interaction Ticket dengan Workflow OCR dikeluarkan dari hasil; Workflow
      // bertanda NOCR (NONOCR) tetap dihitung.
      if (workflowHasOcr(getValue(match, WORKFLOW_HEADERS))) {
        ocrMatch ??= match;
        continue;
      }
      candidate ??= match;
      if (titleGapCo(match.Title) !== GAP_CO_LABELS.inbound) {
        titleMatch = match;
        break;
      }
    }
    if (titleMatch) {
      return gapResult("Done CO", "OK", titleGapCo(titleMatch.Title), wctTitle);
    }
    if (candidate) {
      return gapResult("Belum CO", GAP_CO_TITLE_INVALID, GAP_CO_LABELS.inbound, wctTitle);
    }
    // Interaction Ticket dengan Workflow OCR memang bukan CO, jadi barisnya
    // tidak dimasukkan ke hasil sama sekali (null -> dibuang processGapRows).
    if (ocrMatch) return null;
    if (reason) {
      return gapResult(
        "CO Tidak Sesuai",
        reasonMatch ? "Case Type bukan Interaction Ticket" : "Reason ID berbeda",
        reasonMatch ? gapCo : "",
        wctTitle
      );
    }
    return gapResult("CO Tidak Sesuai", "Case Type bukan Interaction Ticket", gapCo, wctTitle);
  }

  // Fallback untuk baris tak terduga / format lama.
  if (id.startsWith("C")) return gapResult("Belum CO", "Case ID tidak ditemukan");
  if (/^\d{15,}$/.test(id)) return gapResult("Belum CO", "Case ID tidak ditemukan");
  return gapResult("Belum CO", "Format Case ID tidak dikenali");
}

/* -------------------------------------------------------------- processing */

/**
 * Menilai seluruh baris GAP. Setiap baris = data GAP apa adanya (tanpa kolom
 * "__EMPTY") + Title WCT di sebelah CASE_ID + Result + Keterangan + GAP CO.
 * Baris WCT ber-Case Type Interaction Ticket dengan Workflow OCR dibuang.
 */
export function processGapRows({ gapRows, scRows, wctRows }) {
  const scIndex = buildSCIndex(scRows || []);
  const wctIndex = buildWCTIndex(wctRows || []);
  return stripEmptyColumns(gapRows)
    .map((row) => {
      const evaluation = evaluateRow(row, scIndex, wctIndex);
      // null = baris WCT ber-Workflow OCR: bukan CO, tidak ikut hasil.
      return evaluation ? orderGapColumns({ ...row, ...evaluation }) : null;
    })
    .filter(Boolean);
}

/** Ringkasan untuk kartu metrik. */
export function summarizeGapResult(finalData) {
  const rows = finalData || [];
  return {
    total: rows.length,
    done: rows.filter((x) => x.Result === "Done CO").length,
    belum: rows.filter((x) => x.Result === "Belum CO").length,
    tidak: rows.filter((x) => x.Result === "CO Tidak Sesuai").length,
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

/**
 * Membangun isi file hasil (tanpa efek samping, bisa diuji di Node).
 * Kolom mengikuti data GAP apa adanya lalu Result + Keterangan + GAP CO - sama
 * seperti `XLSX.utils.json_to_sheet(window.finalData)` di GAPCO_v2.html, ditambah
 * kolom GAP CO dan tanpa kolom "__EMPTY".
 */
export function buildGapExportFile(finalData) {
  const worksheet = XLSX.utils.json_to_sheet(stripEmptyColumns(finalData));

  const range = XLSX.utils.decode_range(worksheet["!ref"] || "A1:A1");
  for (let row = range.s.r; row <= range.e.r; row += 1) {
    for (let col = range.s.c; col <= range.e.c; col += 1) {
      const address = XLSX.utils.encode_cell({ r: row, c: col });
      const cell = worksheet[address];
      if (!cell) continue;
      cell.s = row === 0 ? HEADER_STYLE : CELL_STYLE;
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
