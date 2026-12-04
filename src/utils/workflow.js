/**
 * Aturan Workflow (kolom W) file WCT, dipakai bersama oleh menu Ownership
 * (penarikan CO) dan menu GAP CO supaya keduanya membuang baris yang sama:
 * Case Type "Interaction Ticket" dengan Workflow OCR memang bukan CO.
 */

const CASE_TYPE_HEADERS = ["Case Type", "Case Type Name"];

/** Header kolom Workflow di file WCT (kolom W). */
export const WORKFLOW_HEADERS = ["WorkFlow", "Workflow", "Work Flow"];

function normalizeHeader(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/** Ambil nilai kolom pertama yang namanya cocok (tidak peka huruf besar/kecil). */
function readField(row, headers) {
  const keys = Object.keys(row || {});
  for (const header of headers) {
    const target = normalizeHeader(header);
    const key = keys.find((k) => normalizeHeader(k) === target);
    if (key === undefined) continue;
    const value = row[key];
    if (value === undefined || value === null || String(value).trim() === "") continue;
    return value;
  }
  return "";
}

/**
 * Workflow yang memuat "OCR" dianggap OCR. Teks "NOCR" dibuang dulu dari yang
 * diperiksa supaya `XLSatu_Case_NONOCR_OWS` tidak ikut terhitung sebagai OCR.
 */
export function workflowHasOcr(value) {
  return /ocr/i.test(String(value ?? "").replace(/nocr/gi, " "));
}

/** Case Type "Interaction Ticket" (isi sama, huruf besar/kecil bebas). */
export function isInteractionTicket(value) {
  return normalizeHeader(value) === "interaction ticket";
}

/** true bila baris WCT = Interaction Ticket DAN Workflow-nya memuat OCR. */
export function isOcrInteractionTicket(row) {
  return (
    isInteractionTicket(readField(row, CASE_TYPE_HEADERS)) &&
    workflowHasOcr(readField(row, WORKFLOW_HEADERS))
  );
}
