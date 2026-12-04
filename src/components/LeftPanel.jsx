import { Download, Eye, HelpCircle, History, Loader2, Shuffle } from "lucide-react";
import FileField from "./FileField.jsx";
import DateFilter from "./DateFilter.jsx";
import { LogoMark } from "./Logo.jsx";
import { APP_AUTHOR, APP_VERSION, APP_YEAR } from "../config/app.js";
import { SITE_LABELS } from "../utils/sites.js";

/**
 * Control panel kiri. Urutan field:
 * 1 File CRM, 2 File SCH (Schedule site aktif), 3 File WCT,
 * lalu Filter Tanggal Log dan tombol 1-2-3.
 *
 * Hanya ada SATU input SCH. Pemrosesan mengikuti tab site yang aktif, jadi
 * tidak ada lagi input SCH Jakarta dan SCH Jogja terpisah.
 */

const BUTTON_BASE =
  "focus-ring inline-flex h-[40px] w-full items-center justify-center gap-2 rounded-md border px-3 text-[11.5px] font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:border-line disabled:bg-slate-50 disabled:text-slate-400";

const PRIMARY = `${BUTTON_BASE} border-brand-600 bg-brand-600 text-white hover:border-brand-700 hover:bg-brand-700`;
const SECONDARY = `${BUTTON_BASE} border-line bg-white text-ink hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700`;

export default function LeftPanel({ app, onOpenHelp, onOpenHistory }) {
  const {
    site,
    files,
    date1,
    date2,
    setDate1,
    setDate2,
    handleFile,
    removeFile,
    runProcessing,
    runDistribution,
    runExport,
    finalMergedData,
    isProcessing,
    isParsing,
  } = app;

  const canProcess = files.sch.status === "ready";
  const hasRows = finalMergedData.length > 0;

  return (
    <aside
      id="control-panel"
      className="sd-scroll flex w-full flex-col border-b border-line bg-white lg:h-full lg:w-[304px] lg:shrink-0 lg:overflow-y-auto lg:border-b-0 lg:border-r"
    >
      {/* Brand */}
      <div className="sticky top-0 z-10 flex items-center gap-2.5 border-b border-line bg-white px-4 py-3.5">
        <LogoMark size={26} className="shrink-0 text-brand-800" />
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold leading-tight text-ink">
            Penarikan CO
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-[10.5px] leading-tight text-muted">
            Site <span className="font-semibold text-brand-700">{SITE_LABELS[site]}</span>
            <span className="text-line">|</span>
            CRM / SCH / WCT
          </p>
        </div>
      </div>

      {/* Field */}
      <div className="flex-1 divide-y divide-line px-4">
        <FileField
          index="1"
          title="File CRM"
          meta={files.gap}
          accept=".xlsx,.xls,.csv"
          onSelect={(file) => handleFile("gap", file)}
          onRemove={() => removeFile("gap")}
        />

        <FileField
          index="2"
          title="File SCH (Schedule)"
          meta={files.sch}
          onSelect={(file) => handleFile("sch", file)}
          onRemove={() => removeFile("sch")}
        />

        <FileField
          index="3"
          title="File WCT"
          meta={files.wct}
          onSelect={(file) => handleFile("wct", file)}
          onRemove={() => removeFile("wct")}
        />

        <div className="py-3.5">
          <p className="flex items-baseline gap-1.5 text-[12px] font-semibold text-ink">
            <span className="tnum text-[11px] font-semibold text-muted">4.</span>
            Filter Tanggal Log
          </p>
          <div className="mt-2.5">
            <DateFilter
              date1={date1}
              date2={date2}
              onDate1Change={setDate1}
              onDate2Change={setDate2}
            />
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
            File CRM, SCH, dan WCT diproses untuk site{" "}
            <span className="font-semibold text-ink">{SITE_LABELS[site]}</span> saja.
          </p>
        </div>
      </div>

      {/* Tombol */}
      <div className="space-y-2 border-t border-line px-4 py-3.5">
        {isParsing ? (
          <p className="flex items-center gap-1.5 rounded-md border border-brand-100 bg-brand-50 px-2.5 py-1.5 text-[10.5px] font-medium text-brand-700">
            <Loader2 size={12} className="animate-spin" />
            Membaca file, mohon tunggu...
          </p>
        ) : null}

        <button
          type="button"
          onClick={runProcessing}
          disabled={!canProcess || isProcessing || isParsing}
          className={PRIMARY}
        >
          {isProcessing ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />}
          1. Munculkan Data
        </button>

        <button
          type="button"
          onClick={runDistribution}
          disabled={!hasRows || isProcessing || isParsing}
          className={SECONDARY}
        >
          <Shuffle size={14} />
          2. Bagi Checker
        </button>

        <button
          type="button"
          onClick={runExport}
          disabled={!hasRows || isProcessing || isParsing}
          className={SECONDARY}
        >
          <Download size={14} />
          3. Export Excel
        </button>

        <div className="flex items-center gap-1 pt-0.5">
          <button
            type="button"
            onClick={onOpenHelp}
            className="focus-ring flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-[11px] font-medium text-muted transition-colors hover:bg-brand-50 hover:text-brand-700"
          >
            <HelpCircle size={13} />
            Bantuan
          </button>
          <button
            type="button"
            onClick={onOpenHistory}
            className="focus-ring flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-[11px] font-medium text-muted transition-colors hover:bg-brand-50 hover:text-brand-700"
          >
            <History size={13} />
            Riwayat
          </button>
        </div>

        <p className="pt-0.5 text-center text-[10px] leading-relaxed text-muted">
          &copy; {APP_YEAR} {APP_AUTHOR} &middot; Versi {APP_VERSION}
        </p>
      </div>
    </aside>
  );
}
