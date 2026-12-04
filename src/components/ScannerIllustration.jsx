/**
 * Ilustrasi empty state: dokumen spreadsheet melayang dengan garis scan dan
 * kaca pembesar. Murni SVG + CSS animation (tanpa gambar/GIF) supaya ringan,
 * dan seluruh gerakannya dimatikan saat prefers-reduced-motion aktif.
 */
export default function ScannerIllustration() {
  return (
    <svg
      viewBox="0 0 260 200"
      role="img"
      aria-label="Ilustrasi dokumen sedang dipindai"
      className="sd-scanner"
    >
      <defs>
        <radialGradient id="sdScannerGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#2c7cbe" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#2c7cbe" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sdScannerBeam" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#2c7cbe" stopOpacity="0" />
          <stop offset="50%" stopColor="#1d6fb8" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#2c7cbe" stopOpacity="0" />
        </linearGradient>
        <clipPath id="sdScannerPaper">
          <rect x="82" y="46" width="96" height="116" rx="6" />
        </clipPath>
      </defs>

      <ellipse
        className="sd-scanner__glow"
        cx="130"
        cy="104"
        rx="104"
        ry="82"
        fill="url(#sdScannerGlow)"
      />

      <ellipse cx="130" cy="172" rx="62" ry="7" fill="#0f172a" opacity="0.06" />

      <g className="sd-scanner__float">
        {/* lembar belakang untuk memberi kesan tumpukan dokumen */}
        <rect
          x="88"
          y="38"
          width="96"
          height="116"
          rx="6"
          fill="#eef3f9"
          stroke="#d8e2ee"
          strokeWidth="1.2"
        />

        <g clipPath="url(#sdScannerPaper)">
          <rect x="82" y="46" width="96" height="116" fill="#ffffff" />
          <rect x="82" y="46" width="96" height="14" fill="#eaf2fa" />

          {/* baris tabel */}
          {[74, 88, 102, 116, 130, 144].map((y) => (
            <line key={y} x1="82" y1={y} x2="178" y2={y} stroke="#e6edf5" strokeWidth="1" />
          ))}
          <rect x="83" y="103" width="94" height="13" fill="#e7f1fb" />

          {/* kolom tabel */}
          <line x1="108" y1="60" x2="108" y2="162" stroke="#eef2f7" strokeWidth="1" />
          <line x1="136" y1="60" x2="136" y2="162" stroke="#eef2f7" strokeWidth="1" />
          <line x1="156" y1="60" x2="156" y2="162" stroke="#eef2f7" strokeWidth="1" />

          {/* isi sel */}
          {[68, 82, 96, 110, 124, 138, 152].map((y, row) => (
            <g key={y} fill={row === 2 ? "#bcd7ee" : "#dfe7f0"}>
              <rect x="88" y={y} width="14" height="3" rx="1.5" />
              <rect x="114" y={y} width="16" height="3" rx="1.5" />
              <rect x="142" y={y} width="10" height="3" rx="1.5" />
              <rect x="162" y={y} width="9" height="3" rx="1.5" />
            </g>
          ))}

          {/* garis scan */}
          <g className="sd-scanner__scan">
            <rect x="82" y="57" width="96" height="9" fill="url(#sdScannerBeam)" opacity="0.18" />
            <rect x="82" y="60" width="96" height="1.6" fill="url(#sdScannerBeam)" />
          </g>
        </g>

        <rect
          x="82"
          y="46"
          width="96"
          height="116"
          rx="6"
          fill="none"
          stroke="#cfdbe8"
          strokeWidth="1.4"
        />
      </g>

      {/* kaca pembesar */}
      <g className="sd-scanner__lens">
        <circle cx="0" cy="0" r="18" fill="#ffffff" fillOpacity="0.72" />
        <circle cx="0" cy="0" r="18" fill="none" stroke="#1d6fb8" strokeWidth="3" />
        <circle cx="0" cy="0" r="13" fill="#2c7cbe" fillOpacity="0.08" />
        <circle cx="-5.5" cy="-6" r="3" fill="#ffffff" fillOpacity="0.9" />
        <line
          x1="13"
          y1="13"
          x2="29"
          y2="29"
          stroke="#1d6fb8"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
