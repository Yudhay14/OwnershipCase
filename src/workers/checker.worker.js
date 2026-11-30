import { parseLogBiasaBuffer, parseLogWCTBuffer } from "../utils/readWorkbooks.js";
import { parseScheduleWorkbook } from "../utils/schedule.js";
import { computeMergedData } from "../utils/processing.js";
import { setOverrides } from "../utils/agentStore.js";
import { SITE_ORDER, normalizeSite } from "../utils/sites.js";

/**
 * Web Worker untuk file besar (WCT bisa 39-50 MB).
 *
 * Parsing log DAN schedule dijalankan di worker agar main thread/UI tetap responsif.
 * Worker memakai fungsi yang sama dari src/utils/*.
 *
 * Baris mentah disimpan terpisah per site, jadi file GAP/WCT yang diunggah di tab
 * Jakarta tidak pernah tercampur dengan tab Jogja.
 */

const rawRows = Object.fromEntries(
  SITE_ORDER.map((site) => [site, { biasa: [], wct: [] }])
);

function reply(payload) {
  self.postMessage(payload);
}

self.onmessage = async (event) => {
  const message = event.data || {};
  const { id, type } = message;

  try {
    if (type === "parse") {
      const site = normalizeSite(message.site);
      const parsed =
        message.kind === "wct"
          ? parseLogWCTBuffer(message.buffer)
          : parseLogBiasaBuffer(message.buffer);

      if (!parsed.ok) {
        reply({ id, ok: false, message: parsed.message });
        return;
      }

      rawRows[site][message.kind] = parsed.rows;
      reply({ id, ok: true, rows: parsed.rows.length });
      return;
    }

    if (type === "parseSchedule") {
      const site = normalizeSite(message.site);
      const parsed = await parseScheduleWorkbook(
        new Blob([message.buffer], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
        site
      );

      if (!parsed.ok) {
        reply({ id, ok: false, message: parsed.message });
        return;
      }

      reply({
        id,
        ok: true,
        result: parsed.result,
        rows: Object.keys(parsed.result).length,
      });
      return;
    }

    if (type === "merge") {
      const site = normalizeSite(message.site);
      // Worker tidak punya localStorage, jadi seluruh override per site dikirim
      // dari main thread.
      if (message.overrides) setOverrides(message.overrides);

      const result = computeMergedData({
        rawDataBiasa: rawRows[site].biasa,
        rawDataWCT: rawRows[site].wct,
        schedule: message.schedule || {},
        site,
        date1: message.date1,
        date2: message.date2,
      });

      reply({
        id,
        ok: true,
        finalMergedData: result.finalMergedData,
        cBiasaGlobal: result.cBiasaGlobal,
        cWCTGlobal: result.cWCTGlobal,
      });
      return;
    }

    if (type === "clear") {
      const site = normalizeSite(message.site);
      rawRows[site][message.kind] = [];
      reply({ id, ok: true });
      return;
    }

    reply({ id, ok: false, message: `Perintah tidak dikenal: ${type}` });
  } catch (err) {
    reply({ id, ok: false, message: (err && err.message) || "Worker gagal memproses data." });
  }
};
