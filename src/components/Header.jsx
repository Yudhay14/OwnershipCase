import SiteTabs from "./SiteTabs.jsx";
import { SITE_LABELS } from "../utils/sites.js";

/**
 * Header compact milik workspace kanan. Tab site menentukan master agent dan
 * hasil yang ditampilkan; Master Agent / Eligible Checker mengikuti site aktif.
 */
function StatusBlock({ label, value, tone = "neutral" }) {
  const tones = {
    neutral: "border-line bg-white text-ink",
    success: "border-success-200 bg-success-50 text-success-700",
    brand: "border-brand-200 bg-brand-50 text-brand-700",
  };

  return (
    <div
      className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 ${
        tones[tone] || tones.neutral
      }`}
    >
      <span className="text-[10px] font-bold uppercase tracking-[0.06em] opacity-70">{label}</span>
      <span className="tnum text-[12.5px] font-bold">{value}</span>
    </div>
  );
}

export default function Header({
  site,
  onSiteChange,
  siteCounts,
  masterAgentCount,
  eligibleCount,
  hasSchedule,
}) {
  return (
    <header className="flex min-h-[56px] shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2 sm:px-5">
      <div className="min-w-0">
        <h1 className="truncate text-[18px] font-bold leading-tight tracking-tight text-ink">
          Penarikan CO
        </h1>
        <p className="truncate text-[11px] leading-tight text-slate-500">
          Site {SITE_LABELS[site]} &middot; GAP, SCH, WCT dan distribusi terpisah per site
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <SiteTabs site={site} onChange={onSiteChange} counts={siteCounts} />
        <div className="hidden md:block">
          <StatusBlock label="Master Agent" value={masterAgentCount} />
        </div>
        <div className="relative hidden sm:block">
          <StatusBlock label="Eligible Checker" value={eligibleCount} tone="success" />
          {hasSchedule ? (
            <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-success-500" />
          ) : null}
        </div>
      </div>
    </header>
  );
}
