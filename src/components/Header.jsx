import SiteTabs from "./SiteTabs.jsx";
import { LogoMark } from "./Logo.jsx";
import { SITE_LABELS } from "../utils/sites.js";

/**
 * Header compact milik workspace kanan. Tab site menentukan master agent dan
 * hasil yang ditampilkan; Master Agent / Eligible Checker mengikuti site aktif.
 */
function InfoBlock({ label, value, tone = "neutral", dot = false }) {
  const valueTone = tone === "success" ? "text-success-600" : "text-ink";

  return (
    <div className="flex min-w-[104px] flex-col justify-center rounded-md border border-line bg-white px-2.5 py-1">
      <span className="flex items-center gap-1 text-[9.5px] font-semibold uppercase tracking-[0.07em] text-muted">
        {dot ? <span className="h-1.5 w-1.5 rounded-full bg-success-500" /> : null}
        {label}
      </span>
      <span className={`tnum text-[13px] font-semibold leading-tight ${valueTone}`}>{value}</span>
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
    <header className="flex min-h-[64px] shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-4 py-2.5 sm:px-5">
      <div className="flex min-w-0 items-center gap-2.5">
        <LogoMark size={26} className="hidden shrink-0 text-brand-800 sm:block" />
        <div className="min-w-0">
          <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-muted">
            CO System
          </p>
          <h1 className="mt-0.5 truncate text-[17px] font-semibold leading-tight tracking-tight text-ink">
            Penarikan CO
          </h1>
          <p className="truncate text-[11px] leading-tight text-muted">
            Site {SITE_LABELS[site]} &middot; CRM, SCH, dan WCT diproses per site
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <SiteTabs site={site} onChange={onSiteChange} counts={siteCounts} />
        <div className="hidden md:block">
          <InfoBlock label="Master Agent" value={masterAgentCount} />
        </div>
        <div className="hidden sm:block">
          <InfoBlock
            label="Eligible Checker"
            value={eligibleCount}
            tone="success"
            dot={hasSchedule}
          />
        </div>
      </div>
    </header>
  );
}
