import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { History, Trash2, X } from "lucide-react";
import SiteTabs from "./SiteTabs.jsx";
import { useHistoryStore } from "../hooks/useHistoryStore.js";
import { SITE_LABELS, normalizeSite } from "../utils/sites.js";

/**
 * Riwayat penarikan CO per site.
 *
 * Tab site di dialog ini hanya memfilter riwayat yang ditampilkan; tab workspace
 * tidak ikut berubah. Setiap run menyimpan ringkasan jumlah case, file sumber,
 * dan rekap case per agent penerima.
 */

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleString("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

const LABEL = "text-[10px] font-bold uppercase tracking-[0.06em] text-slate-400";

export default function HistoryDialog({ open, onClose, site }) {
  const [viewSite, setViewSite] = useState(normalizeSite(site));
  const [selectedId, setSelectedId] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const { runs, clear } = useHistoryStore(viewSite);

  useEffect(() => {
    if (!open) return;
    setViewSite(normalizeSite(site));
    setSelectedId(null);
    setConfirmClear(false);
  }, [open, site]);

  useEffect(() => {
    setSelectedId(null);
    setConfirmClear(false);
  }, [viewSite]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const selected = runs.find((run) => run.id === selectedId) || runs[0] || null;

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto p-4 sm:items-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/45"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="history-title"
            initial={{ opacity: 0, y: 10, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.99 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative my-auto flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-md border border-slate-200 bg-white shadow-[0_18px_50px_rgba(16,24,40,0.22)]"
          >
            <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-4 py-3">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand-600 text-white">
                  <History size={15} />
                </span>
                <div>
                  <h2 id="history-title" className="text-[13px] font-bold text-slate-800">
                    Riwayat Penarikan CO
                  </h2>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Riwayat, hasil distribusi, dan rekap agent disimpan terpisah per site.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="focus-ring -mr-1 rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                aria-label="Tutup riwayat"
              >
                <X size={16} />
              </button>
            </header>

            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-2">
              <SiteTabs site={viewSite} onChange={setViewSite} idPrefix="history-site" />
              <p className="text-[10.5px] text-slate-400">
                {runs.length} riwayat &middot; site {SITE_LABELS[viewSite]}
              </p>
            </div>

            {runs.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <p className="text-[12.5px] font-semibold text-slate-600">
                  Belum ada riwayat {SITE_LABELS[viewSite]}.
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Riwayat tercatat otomatis setelah tombol &quot;2. Bagi Checker&quot; dijalankan.
                </p>
              </div>
            ) : (
              <div className="grid min-h-0 flex-1 gap-0 overflow-hidden sm:grid-cols-[228px_1fr]">
                <ul className="sd-scroll max-h-[240px] overflow-y-auto border-b border-slate-200 sm:max-h-none sm:border-b-0 sm:border-r">
                  {runs.map((run) => {
                    const active = selected && run.id === selected.id;
                    return (
                      <li key={run.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(run.id)}
                          className={`focus-ring w-full border-b border-line px-3 py-2.5 text-left transition-colors ${
                            active ? "bg-brand-50" : "bg-white hover:bg-slate-50"
                          }`}
                        >
                          <p className="text-[11.5px] font-semibold text-slate-700">
                            {formatTime(run.at)}
                          </p>
                          <p className="tnum mt-0.5 text-[10.5px] text-slate-400">
                            {run.counts.total} case &middot; {run.counts.redis} redistribusi
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {selected ? (
                  <div className="sd-scroll min-h-0 overflow-y-auto px-4 py-3">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {[
                        ["Total Case", selected.counts.total],
                        ["Case GAP", selected.counts.gap],
                        ["Case WCT", selected.counts.wct],
                        ["Redistribusi", selected.counts.redis],
                      ].map(([label, value]) => (
                        <div
                          key={label}
                          className="rounded-md border border-line bg-brand-50 px-2.5 py-2"
                        >
                          <p className="text-[9.5px] font-bold uppercase tracking-[0.06em] text-slate-500">
                            {label}
                          </p>
                          <p className="tnum mt-0.5 text-[15px] font-bold text-brand-800">
                            {value}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 rounded-md border border-line px-3 py-2">
                      <p className={LABEL}>File sumber</p>
                      <ul className="mt-1 space-y-0.5 text-[11px] text-slate-600">
                        <li className="truncate">GAP: {selected.files.gap || "-"}</li>
                        <li className="truncate">SCH: {selected.files.sch || "-"}</li>
                        <li className="truncate">WCT: {selected.files.wct || "-"}</li>
                      </ul>
                      <p className="mt-1.5 text-[10.5px] text-slate-400">
                        {selected.recap.length} agent menerima case &middot;{" "}
                        {selected.eligible} agent eligible 05-14
                      </p>
                    </div>

                    <p className={`mt-3 ${LABEL}`}>Rekap case per agent</p>
                    <div className="mt-1 overflow-hidden rounded-md border border-line">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="bg-[#E7EDF4] text-[10px] font-bold uppercase tracking-[0.05em] text-[#1F4E79]">
                            <th className="px-2.5 py-1.5">Agent</th>
                            <th className="w-[72px] px-2 py-1.5 text-right">Total</th>
                            <th className="w-[82px] px-2 py-1.5 text-right">Ownership</th>
                            <th className="w-[92px] px-2 py-1.5 text-right">Redistribusi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selected.recap.map((entry) => (
                            <tr key={entry.agent} className="border-t border-line/70">
                              <td className="truncate px-2.5 py-1.5 text-[11.5px] text-slate-700">
                                {entry.agent}
                              </td>
                              <td className="tnum px-2 py-1.5 text-right text-[11.5px] font-semibold text-ink">
                                {entry.total}
                              </td>
                              <td className="tnum px-2 py-1.5 text-right text-[11.5px] text-slate-500">
                                {entry.ownership}
                              </td>
                              <td className="tnum px-2 py-1.5 text-right text-[11.5px] text-slate-500">
                                {entry.redistribution}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}
              </div>
            )}

            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
              <button
                type="button"
                onClick={() => {
                  if (!confirmClear) {
                    setConfirmClear(true);
                    return;
                  }
                  clear();
                  setConfirmClear(false);
                }}
                disabled={runs.length === 0}
                className={`focus-ring inline-flex items-center gap-1.5 rounded border px-3 py-2 text-[11px] font-bold uppercase tracking-[0.05em] transition-colors disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-300 ${
                  confirmClear
                    ? "border-red-300 bg-red-600 text-white hover:bg-red-700"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Trash2 size={12} />
                {confirmClear ? `Hapus riwayat ${SITE_LABELS[viewSite]}?` : "Hapus riwayat site"}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="focus-ring inline-flex items-center justify-center rounded-md bg-brand-600 px-3.5 py-2 text-[11.5px] font-bold uppercase tracking-[0.05em] text-white transition-colors hover:bg-brand-700"
              >
                Tutup
              </button>
            </footer>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
