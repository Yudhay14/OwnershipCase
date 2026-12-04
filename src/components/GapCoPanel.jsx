import { Download, HelpCircle, Loader2, Play } from "lucide-react";
import FileField from "./FileField.jsx";
import { LogoMark } from "./Logo.jsx";
import { APP_AUTHOR, APP_VERSION, APP_YEAR } from "../config/app.js";

/**
 * Control panel kiri menu GAP CO. Urutan field tetap:
 * 1 File GAP Export (hasil export Ownership Digital), 2 File SC, 3 File WCT,
 * lalu tombol Proses Data + Download Excel.
 * Panel ini punya scroll sendiri seperti control panel Ownership Digital.
 */

const BUTTON_BASE =
  "focus-ring inline-flex h-[40px] w-full items-center justify-center gap-2 rounded-md border px-3 text-[11.5px] font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:border-line disabled:bg-slate-50 disabled:text-slate-400";

const PRIMARY = `${BUTTON_BASE} border-brand-600 bg-brand-600 text-white hover:border-brand-700 hover:bg-brand-700`;
const SECONDARY = `${BUTTON_BASE} border-line bg-white text-ink hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700`;

export default function GapCoPanel({ app, onOpenHelp }) {
  const { files, handleFile, removeFile, runProcess, runExport, canProcess, hasRows, isProcessing } =
    app;

  return (
    <aside
      id="gapco-panel"
      className="sd-scroll flex w-full flex-col border-b border-line bg-white lg:h-full lg:w-[304px] lg:shrink-0 lg:overflow-y-auto lg:border-b-0 lg:border-r"
    >
      {/* Brand */}
      <div className="sticky top-0 z-10 flex items-center gap-2.5 border-b border-line bg-white px-4 py-3.5">
        <LogoMark size={26} className="shrink-0 text-brand-800" />
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold leading-tight text-ink">GAP CO</p>
          <p className="mt-0.5 truncate text-[10.5px] leading-tight text-muted">
            CO Validation &amp; Gap Matching
          </p>
        </div>
      </div>

      {/* Field */}
      <div className="flex-1 divide-y divide-line px-4">
        <FileField
          index="1"
          title="File GAP Export"
          meta={files.gap}
          accept=".xlsx,.xls,.csv"
          onSelect={(file) => handleFile("gap", file)}
          onRemove={() => removeFile("gap")}
        />

        <FileField
          index="2"
          title="File SC"
          meta={files.sc}
          accept=".xlsx,.xls,.csv"
          onSelect={(file) => handleFile("sc", file)}
          onRemove={() => removeFile("sc")}
        />

        <FileField
          index="3"
          title="File WCT"
          meta={files.wct}
          accept=".xlsx,.xls,.csv"
          onSelect={(file) => handleFile("wct", file)}
          onRemove={() => removeFile("wct")}
        />

        <div className="py-3.5">
          <p className="text-[10.5px] leading-relaxed text-muted">
            Gunakan file{" "}
            <span className="font-semibold text-ink">
              Final_Checker_Distribution_Report.xlsx
            </span>{" "}
            hasil export dari menu Ownership Digital sebagai File GAP Export.
          </p>
        </div>
      </div>

      {/* Tombol */}
      <div className="space-y-2 border-t border-line px-4 py-3.5">
        <button
          type="button"
          onClick={runProcess}
          disabled={!canProcess || isProcessing}
          className={PRIMARY}
        >
          {isProcessing ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
          1. Proses Data
        </button>

        <button type="button" onClick={runExport} disabled={!hasRows} className={SECONDARY}>
          <Download size={14} />
          2. Download Excel
        </button>

        <button
          type="button"
          onClick={onOpenHelp}
          className="focus-ring mt-0.5 flex w-full items-center justify-center gap-1.5 rounded-md py-1.5 text-[11px] font-medium text-muted transition-colors hover:bg-brand-50 hover:text-brand-700"
        >
          <HelpCircle size={13} />
          Bantuan
        </button>

        <p className="pt-0.5 text-center text-[10px] leading-relaxed text-muted">
          &copy; {APP_YEAR} {APP_AUTHOR} &middot; Versi {APP_VERSION}
        </p>
      </div>
    </aside>
  );
}
