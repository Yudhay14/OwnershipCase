import XLSX from "xlsx-js-style";
import { cleanText, normalizeKey } from "./text.js";
import { normalizeSite } from "./sites.js";
import {
  AGENT_LISTS,
  AGENT_STATUS_LABELS,
  IMPORT_MODES,
  findDuplicateInSite,
} from "./agentStore.js";

/**
 * Import master agent dari Excel (format: No | Agent | Chanel | Status).
 *
 * Parsing dan validasi dipisah dari apply supaya bisa diuji di Node:
 *  - parseAgentWorkbookBuffer(buffer) -> { ok, rows, message }
 *  - buildAgentImportPreview(site, rows) -> baris + tanda duplikat
 *  - applyAgentImport(site, rows, mode) -> delegasi ke agentStore.importAgents
 */

const HEADER_AGENT = ["agent", "namaagent", "agentname", "nama"];
const HEADER_CHANNEL = ["chanel", "channel", "kanal"];
const HEADER_STATUS = ["status", "kategori"];

function findHeader(keys, candidates) {
  return keys.find((key) => candidates.includes(normalizeKey(key))) || "";
}

export function normalizeAgentStatus(value) {
  const key = normalizeKey(value);
  if (key === "agentutama" || key === "utama" || key === "regular") return AGENT_LISTS.REGULAR;
  if (key === "agentsupport" || key === "support") return AGENT_LISTS.SUPPORT;
  return "";
}

function pick(row, candidates) {
  const keys = Object.keys(row);
  for (const candidate of candidates) {
    const key = keys.find((k) => normalizeKey(k) === candidate);
    if (key !== undefined && String(row[key] ?? "").trim() !== "") {
      return String(row[key]).trim();
    }
  }
  return "";
}

/** Ubah baris mentah sheet menjadi baris import bersih + error per baris. */
export function mapAgentImportRows(rows) {
  return (rows || []).map((row, index) => {
    const name = cleanText(pick(row, HEADER_AGENT));
    const channel = cleanText(pick(row, HEADER_CHANNEL));
    const rawStatus = cleanText(pick(row, HEADER_STATUS));
    const status = normalizeAgentStatus(rawStatus);

    let error = "";
    if (!name) error = "Nama agent kosong";
    else if (!status) error = "Status harus Agent Utama / Agent Support";

    return {
      rowNumber: index + 2, // +2: baris 1 adalah header
      name,
      channel,
      rawStatus,
      status,
      error,
    };
  });
}

/** Validasi header lalu map semua baris. */
export function parseAgentImportRows(rows) {
  if (!rows || rows.length === 0) {
    return { ok: false, message: "File tidak memiliki data. Pastikan sheet berisi tabel agent." };
  }

  const keys = Object.keys(rows[0] || {});
  const hasAgent = findHeader(keys, HEADER_AGENT);
  const hasChannel = findHeader(keys, HEADER_CHANNEL);
  const hasStatus = findHeader(keys, HEADER_STATUS);

  const missing = [];
  if (!hasAgent) missing.push("Agent");
  if (!hasChannel) missing.push("Chanel");
  if (!hasStatus) missing.push("Status");

  if (missing.length > 0) {
    return {
      ok: false,
      message: `Format file tidak sesuai. Kolom wajib tidak ditemukan: ${missing.join(", ")}.`,
    };
  }

  const mapped = mapAgentImportRows(rows);
  if (!mapped.some((row) => !row.error)) {
    return { ok: false, message: "Tidak ada baris valid di file ini." };
  }

  return { ok: true, rows: mapped };
}

/** Baca sheet pertama file Excel menjadi baris mentah. */
export function parseAgentWorkbookBuffer(buffer) {
  const workbook = XLSX.read(new Uint8Array(buffer), { type: "array" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return { ok: false, message: "Sheet pertama tidak ditemukan pada file." };
  const rows = XLSX.utils.sheet_to_json(sheet, { raw: false, defval: "" });
  return parseAgentImportRows(rows);
}

/** Baca file dari <input type="file"> lalu validasi. */
export function readAgentWorkbook(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        resolve(parseAgentWorkbookBuffer(event.target.result));
      } catch (err) {
        console.error(err);
        resolve({ ok: false, message: "Gagal membaca file. Pastikan formatnya .xlsx atau .xls." });
      }
    };
    reader.onerror = () =>
      resolve({ ok: false, message: "Gagal membaca file. Pastikan formatnya .xlsx atau .xls." });
    reader.readAsArrayBuffer(file);
  });
}

/**
 * Pratinjau import: tandai baris invalid, duplikat di dalam file, dan duplikat
 * terhadap master site yang sedang aktif.
 */
export function buildAgentImportPreview(site, rows) {
  const normalizedSite = normalizeSite(site);
  const seen = new Set();

  const preview = (rows || []).map((row) => {
    if (row.error) return { ...row, reason: row.error, duplicate: false };

    const nameKey = normalizeKey(row.name);
    if (seen.has(nameKey)) {
      return { ...row, reason: "Duplikat di dalam file", duplicate: true };
    }
    seen.add(nameKey);

    const existing = findDuplicateInSite(normalizedSite, row);
    if (existing) {
      return {
        ...row,
        reason: `Sudah ada sebagai ${AGENT_STATUS_LABELS[existing.status]}`,
        duplicate: true,
      };
    }
    return { ...row, reason: "", duplicate: false };
  });

  const valid = preview.filter((row) => !row.reason);
  return {
    rows: preview,
    validCount: valid.length,
    duplicateCount: preview.filter((row) => row.duplicate).length,
    invalidCount: preview.filter((row) => row.error).length,
    utama: valid.filter((row) => row.status === AGENT_LISTS.REGULAR).length,
    support: valid.filter((row) => row.status === AGENT_LISTS.SUPPORT).length,
  };
}

/**
 * Jumlah baris yang benar-benar bisa diimpor pada mode yang dipilih.
 *
 *  - merge   : hanya baris baru; duplikat dilewati (tidak dihitung).
 *  - replace : semua baris tanpa error; duplikat menimpa data lama, jadi tetap
 *              dihitung. Inilah alasan tombol import tidak boleh memakai
 *              preview.validCount saja: file yang seluruhnya duplikat tetap sah
 *              diimpor pada mode replace.
 */
export function getImportReadiness(preview, mode = IMPORT_MODES.MERGE) {
  const validRows = (preview?.rows || []).filter((row) => !row.error);
  const importable =
    mode === IMPORT_MODES.REPLACE
      ? validRows
      : validRows.filter((row) => !row.duplicate);

  return {
    importableCount: importable.length,
    duplicateCount: validRows.filter((row) => row.duplicate).length,
    utama: importable.filter((row) => row.status === AGENT_LISTS.REGULAR).length,
    support: importable.filter((row) => row.status === AGENT_LISTS.SUPPORT).length,
    canImport: importable.length > 0,
  };
}
