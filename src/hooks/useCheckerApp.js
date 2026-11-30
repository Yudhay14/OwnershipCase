import { useCallback, useMemo, useRef, useState } from "react";
import { readLogBiasa, readLogWCT } from "../utils/readWorkbooks.js";
import { parseScheduleWorkbook, isEligibleSchedule } from "../utils/schedule.js";
import { computeMergedData, distributeCheckersForSite } from "../utils/processing.js";
import { exportExcelCombined } from "../utils/exportExcel.js";
import { getOverrides } from "../utils/agentStore.js";
import { recordRun } from "../utils/historyStore.js";
import { DEFAULT_SITE, SITE_LABELS, SITE_ORDER } from "../utils/sites.js";
import {
  WORKER_SUPPORTED,
  clearLogInWorker,
  mergeInWorker,
  parseLogInWorker,
  parseScheduleInWorker,
} from "../utils/checkerWorker.js";
import { useAgentStore } from "./useAgentStore.js";

const EMPTY_FILE = { name: "", size: 0, lastModified: 0, status: "idle", rows: 0 };

const PROCESS_STAGES = [
  "Reading files...",
  "Processing data...",
  "Matching agents...",
  "Preparing results...",
];

function emptySiteState() {
  return {
    files: {
      gap: { ...EMPTY_FILE },
      sch: { ...EMPTY_FILE },
      wct: { ...EMPTY_FILE },
    },
    schedule: {},
    rows: [],
    hasProcessed: false,
    counts: { gap: 0, wct: 0, redis: 0 },
  };
}

function emptyAllSites() {
  return Object.fromEntries(SITE_ORDER.map((site) => [site, emptySiteState()]));
}

/**
 * Orkestrasi menu Penarikan CO (Ownership Digital) dengan dua site terpisah.
 *
 * Setiap site punya state sendiri: file GAP/SCH/WCT, schedule, hasil distribusi,
 * dan statistik. Tab site hanya menampilkan state site tersebut, jadi hasil
 * Jakarta dan Jogja tidak pernah tercampur.
 *
 * Tidak ada aturan bisnis di sini - semuanya didelegasikan ke src/utils/*.
 */
export function useCheckerApp({ pushToast }) {
  const [site, setSite] = useState(DEFAULT_SITE);
  const [sites, setSites] = useState(emptyAllSites);
  const [date1, setDate1] = useState("");
  const [date2, setDate2] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [processStage, setProcessStage] = useState(PROCESS_STAGES[0]);

  // Baris mentah per site tidak pernah dirender, jadi disimpan di ref.
  const rawRef = useRef(
    Object.fromEntries(SITE_ORDER.map((key) => [key, { gap: [], wct: [] }]))
  );

  const { masterCount } = useAgentStore(site);

  const updateSite = useCallback((targetSite, updater) => {
    setSites((current) => ({
      ...current,
      [targetSite]: typeof updater === "function" ? updater(current[targetSite]) : updater,
    }));
  }, []);

  const setFileState = useCallback(
    (targetSite, key, patch) => {
      updateSite(targetSite, (current) => ({
        ...current,
        files: { ...current.files, [key]: { ...current.files[key], ...patch } },
      }));
    },
    [updateSite]
  );

  /* ---------------------------------------------------------------- uploads */

  const handleFile = useCallback(
    async (kind, file, targetSite = site) => {
      if (!file) return;

      setFileState(targetSite, kind, {
        name: file.name,
        size: file.size,
        lastModified: file.lastModified,
        status: "processing",
        rows: 0,
      });
      setIsParsing(true);

      try {
        if (kind === "sch") {
          const buffer = await file.arrayBuffer();
          const res = WORKER_SUPPORTED
            ? await parseScheduleInWorker(targetSite, buffer)
            : await parseScheduleWorkbook(file, targetSite);

          if (!res.ok) {
            setFileState(targetSite, kind, { status: "error" });
            pushToast("danger", res.message);
            return;
          }

          updateSite(targetSite, (current) => ({
            ...current,
            schedule: res.result,
            files: {
              ...current.files,
              sch: {
                ...current.files.sch,
                status: "ready",
                rows: Object.keys(res.result).length,
              },
            },
          }));

          pushToast(
            "success",
            `SCH ${SITE_LABELS[targetSite]} berhasil diproses: ${
              Object.keys(res.result).length
            } agent terpetakan.`
          );
          return;
        }

        const workerKind = kind === "gap" ? "biasa" : "wct";

        if (WORKER_SUPPORTED) {
          const res = await parseLogInWorker(
            targetSite,
            workerKind,
            await file.arrayBuffer()
          );

          if (!res.ok) {
            setFileState(targetSite, kind, { status: "error" });
            pushToast("danger", res.message);
            return;
          }

          setFileState(targetSite, kind, { status: "ready", rows: res.rows });
          return;
        }

        const parsed = kind === "gap" ? await readLogBiasa(file) : await readLogWCT(file);

        if (!parsed.ok) {
          setFileState(targetSite, kind, { status: "error" });
          pushToast("danger", parsed.message);
          return;
        }

        rawRef.current[targetSite][kind] = parsed.rows;
        setFileState(targetSite, kind, { status: "ready", rows: parsed.rows.length });
      } catch (err) {
        console.error(err);
        setFileState(targetSite, kind, { status: "error" });
        pushToast("danger", "Gagal membaca file. Pastikan formatnya .xlsx, .xls, atau sesuai.");
      } finally {
        setIsParsing(false);
      }
    },
    [pushToast, setFileState, site, updateSite]
  );

  const removeFile = useCallback(
    (kind, targetSite = site) => {
      updateSite(targetSite, (current) => ({
        ...current,
        files: { ...current.files, [kind]: { ...EMPTY_FILE } },
        schedule: kind === "sch" ? {} : current.schedule,
      }));

      if (kind !== "sch") rawRef.current[targetSite][kind] = [];

      if (WORKER_SUPPORTED && kind !== "sch") {
        const workerKind = kind === "gap" ? "biasa" : "wct";
        clearLogInWorker(targetSite, workerKind).catch((err) => console.error(err));
      }
    },
    [site, updateSite]
  );

  /* --------------------------------------------------------------- workflow */

  const runProcessing = useCallback(async () => {
    const current = sites[site];

    if (!current.files.sch.name) {
      pushToast("warning", `Upload file SCH ${SITE_LABELS[site]} terlebih dahulu.`);
      return;
    }
    if (!date1) {
      pushToast("warning", "Pilih Tanggal Utama Filter.");
      return;
    }

    setIsProcessing(true);
    setProcessStage(PROCESS_STAGES[0]);

    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      setProcessStage(PROCESS_STAGES[Math.min(step, PROCESS_STAGES.length - 1)]);
    }, 140);

    try {
      await new Promise((resolve) => setTimeout(resolve, 560));

      const result = WORKER_SUPPORTED
        ? await mergeInWorker({
            site,
            schedule: current.schedule,
            date1,
            date2,
            overrides: getOverrides(),
          })
        : {
            ok: true,
            ...computeMergedData({
              rawDataBiasa: rawRef.current[site].gap,
              rawDataWCT: rawRef.current[site].wct,
              schedule: current.schedule,
              site,
              date1,
              date2,
            }),
          };

      if (!result.ok) {
        pushToast("danger", result.message || "Gagal memproses data.");
        return;
      }

      updateSite(site, (state) => ({
        ...state,
        rows: result.finalMergedData,
        hasProcessed: true,
        counts: {
          gap: result.cBiasaGlobal,
          wct: result.cWCTGlobal,
          redis: 0,
        },
      }));
    } catch (err) {
      console.error(err);
      pushToast("danger", "Gagal memproses data.");
    } finally {
      clearInterval(timer);
      setIsProcessing(false);
    }
  }, [date1, date2, pushToast, site, sites, updateSite]);

  const runDistribution = useCallback(() => {
    const current = sites[site];
    if (current.rows.length === 0) return;

    const draft = current.rows.map((item) => ({ ...item }));
    const res = distributeCheckersForSite(draft, current.schedule, site);

    if (!res.ok) {
      pushToast("danger", res.message);
      return;
    }

    const counts = { ...current.counts, redis: res.redisCount };

    updateSite(site, (state) => ({
      ...state,
      rows: res.finalMergedData,
      counts,
    }));

    recordRun({
      site,
      counts,
      files: {
        gap: current.files.gap.name,
        sch: current.files.sch.name,
        wct: current.files.wct.name,
      },
      rows: res.finalMergedData,
      eligible: res.eligibleAgentsCount,
    });

    pushToast(
      "success",
      `${SITE_LABELS[site]}: checker berhasil dibagi. ${res.redisCount} case masuk redistribusi ke ${res.eligibleAgentsCount} agent duty 05-14.`
    );
  }, [pushToast, site, sites, updateSite]);

  const runExport = useCallback(() => {
    const current = sites[site];
    if (current.rows.length === 0) return;
    exportExcelCombined(current.rows);
  }, [site, sites]);

  /* ----------------------------------------------------------------- derived */

  const current = sites[site];

  const eligibleCount = useMemo(
    () =>
      Object.values(current.schedule).filter((info) => isEligibleSchedule(info.schedule)).length,
    [current.schedule]
  );

  return {
    site,
    setSite,
    siteCounts: useMemo(
      () =>
        Object.fromEntries(
          SITE_ORDER.map((key) => [
            key,
            sites[key].counts.gap + sites[key].counts.wct,
          ])
        ),
      [sites]
    ),

    files: current.files,
    date1,
    date2,
    schedule: current.schedule,
    finalMergedData: current.rows,
    hasProcessed: current.hasProcessed,
    counts: current.counts,
    eligibleCount,
    masterAgentCount: masterCount,
    hasSchedule: Object.keys(current.schedule).length > 0,
    isProcessing,
    isParsing,
    processStage,

    setDate1,
    setDate2,
    handleFile,
    removeFile,
    runProcessing,
    runDistribution,
    runExport,
  };
}
