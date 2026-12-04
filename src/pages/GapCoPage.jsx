import MetricBar from "../components/MetricBar.jsx";
import GapCoTable from "../components/GapCoTable.jsx";
import EmptyState from "../components/EmptyState.jsx";
import LoadingState from "../components/LoadingState.jsx";

/**
 * Workspace kanan menu GAP CO: header compact, metric bar, lalu tabel hasil.
 * Tabel mengisi sisa tinggi layar dengan scroll internal sendiri.
 */
export default function GapCoPage({ app }) {
  const { hasProcessed, finalData, counts, isProcessing, processStage } = app;

  return (
    <div id="gapco-workspace" className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header className="flex min-h-[64px] shrink-0 items-center justify-between gap-4 border-b border-line bg-white px-4 py-2.5 sm:px-5">
        <div className="min-w-0">
          <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-muted">
            CO System
          </p>
          <h1 className="mt-0.5 truncate text-[17px] font-semibold leading-tight tracking-tight text-ink">
            GAP CO
          </h1>
          <p className="truncate text-[11px] leading-tight text-muted">
            Validasi CO hasil export Ownership Digital terhadap file SC &amp; WCT
          </p>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-3 px-4 py-4 sm:px-5">
        {isProcessing ? (
          <LoadingState stage={processStage} />
        ) : !hasProcessed ? (
          <EmptyState
            title="Belum ada hasil GAP"
            subtitle='Unggah file GAP Export, SC, dan WCT lalu klik "1. Proses Data".'
          />
        ) : (
          <>
            <MetricBar
              items={[
                { label: "Total GAP", value: counts.total },
                { label: "Done CO", value: counts.done, valueClass: "text-success-600" },
                { label: "Belum CO", value: counts.belum, valueClass: "text-warning-600" },
                { label: "CO Tidak Sesuai", value: counts.tidak, valueClass: "text-danger-600" },
              ]}
            />

            <GapCoTable rows={finalData} />
          </>
        )}
      </main>
    </div>
  );
}
