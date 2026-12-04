import { useRef } from "react";
import { motion } from "framer-motion";
import { Check, FileSpreadsheet, Loader2, RotateCcw, TriangleAlert, Upload } from "lucide-react";

/**
 * Satu field upload di control panel: judul bernomor, tombol pilih file,
 * status, nama file, ukuran, dan baris info (jumlah baris) jika ada.
 * Parsing file tetap milik pemanggil.
 */

const STATUS = {
  processing: { label: "Membaca", className: "text-brand-700", Icon: Loader2 },
  ready: { label: "Siap", className: "text-success-600", Icon: Check },
  error: { label: "Gagal", className: "text-danger-600", Icon: TriangleAlert },
};

function formatSize(bytes) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function FileField({
  index,
  title,
  meta,
  accept = ".xlsx,.xls",
  onSelect,
  onRemove,
}) {
  const inputRef = useRef(null);
  const file = meta || {};
  const status = STATUS[file.status] || null;
  const StatusIcon = status?.Icon;
  const hasFile = Boolean(file.name);
  const isReady = file.status === "ready";

  return (
    <div className="py-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-baseline gap-1.5 text-[12px] font-semibold text-ink">
          <span className="tnum text-[11px] font-semibold text-muted">{index}.</span>
          {title}
        </p>
        {status ? (
          <span
            className={`inline-flex items-center gap-1 text-[10.5px] font-semibold ${status.className}`}
          >
            {StatusIcon ? (
              <StatusIcon
                size={11}
                className={file.status === "processing" ? "animate-spin" : ""}
              />
            ) : null}
            {status.label}
          </span>
        ) : null}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) onSelect(picked);
          e.target.value = "";
        }}
      />

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={file.status === "processing"}
        className="focus-ring mt-2 flex h-[36px] w-full items-center justify-center gap-2 rounded-md border border-line bg-white text-[11.5px] font-semibold text-ink transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
      >
        {file.status === "processing" ? (
          <Loader2 size={13} className="animate-spin" />
        ) : (
          <Upload size={13} strokeWidth={1.9} />
        )}
        {hasFile ? "Ganti file" : "Choose File"}
      </button>

      {hasFile ? (
        <motion.div
          initial={{ opacity: 0, y: -2 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className={`mt-2 flex items-start gap-2 rounded-md border px-2 py-1.5 ${
            isReady ? "border-line bg-subtle" : "border-line bg-white"
          }`}
        >
          <FileSpreadsheet
            size={14}
            strokeWidth={1.8}
            className={`mt-0.5 shrink-0 ${isReady ? "text-success-600" : "text-muted"}`}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-medium text-ink" title={file.name}>
              {file.name}
            </p>
            <p className="tnum mt-0.5 text-[10px] text-muted">
              {[
                formatSize(file.size),
                isReady && file.rows > 0 ? `${file.rows} baris` : null,
              ]
                .filter(Boolean)
                .join(" · ") || "Menunggu pembacaan"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onRemove();
              if (inputRef.current) inputRef.current.value = "";
            }}
            className="focus-ring shrink-0 rounded p-1 text-muted transition-colors hover:bg-white hover:text-danger-600"
            aria-label={`Reset ${title}`}
            title="Reset file"
          >
            <RotateCcw size={12} />
          </button>
        </motion.div>
      ) : null}
    </div>
  );
}
