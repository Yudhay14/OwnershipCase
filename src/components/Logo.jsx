/**
 * Logo CO System.
 *
 * Tanda geometris sederhana: satu lembar data (kepemilikan) dengan tiga baris
 * informasi, ditutup node biru bercentang di sudutnya sebagai simbol proses
 * matching/validasi. Tanpa gradient dan tanpa detail kecil, supaya tetap tajam
 * di sidebar navy maupun header putih.
 *
 * Warna garis memakai `currentColor` sehingga mengikuti warna teks induk;
 * aksen node selalu biru primer brand.
 */
export function LogoMark({ size = 24, className = "", title }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      role={title ? "img" : "presentation"}
      aria-hidden={title ? undefined : "true"}
      aria-label={title}
      className={className}
    >
      <rect
        x="2.1"
        y="2.6"
        width="14.2"
        height="18.8"
        rx="3.1"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path
        d="M5.6 8.4h7.2M5.6 12h5.1M5.6 15.6h3.4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        opacity="0.5"
      />
      <circle cx="17.4" cy="17.4" r="4.7" fill="#2463a6" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M15.3 17.4l1.5 1.5 2.6-2.8"
        stroke="#ffffff"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Logo + wordmark untuk header/sidebar. `tone="light"` untuk latar navy. */
export default function Logo({ tone = "dark", compact = false }) {
  const light = tone === "light";
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark
        size={compact ? 22 : 26}
        className={light ? "text-brand-100" : "text-brand-800"}
      />
      <span className="flex flex-col leading-none">
        <span
          className={`text-[13px] font-bold tracking-tight ${
            light ? "text-white" : "text-brand-800"
          }`}
        >
          CO System
        </span>
        {compact ? null : (
          <span
            className={`mt-0.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] ${
              light ? "text-brand-200" : "text-muted"
            }`}
          >
            Ownership Digital
          </span>
        )}
      </span>
    </span>
  );
}
