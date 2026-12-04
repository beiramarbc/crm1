type BrandLogoProps = {
  compact?: boolean;
};

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <div className={`brand ${compact ? "brand--compact" : ""}`}>
      <svg
        className="brand__mark"
        viewBox="0 0 88 88"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M24 18h18.2c8.9 0 14.6 4.5 14.6 11.4 0 4.3-2.3 7.7-6.1 9.5 5.1 1.6 8.4 5.6 8.4 11.1 0 7.8-6.2 12.8-16.3 12.8H24V18zm12.2 10.2v8.3h5.2c3.3 0 5.2-1.5 5.2-4.2s-1.9-4.1-5.1-4.1h-5.3zm0 18.1v9.1h6.4c3.9 0 6.2-1.8 6.2-4.6s-2.3-4.5-6.3-4.5h-6.3z"
          fill="currentColor"
        />
        <path
          d="M20 68c11-5.2 26-5.2 37 0"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M26 74c8.5-3.4 21-3.4 29.5 0"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          opacity="0.9"
        />
        <path
          d="M32 79.5c6-2.2 15-2.2 21 0"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.75"
        />
      </svg>
      <div className="brand__text">
        <p className="brand__name">BEIRA MAR BC</p>
        <p className="brand__tag">
          <span className="brand__rule" aria-hidden="true" />
          IMOBILIÁRIA
          <span className="brand__rule" aria-hidden="true" />
        </p>
      </div>
    </div>
  );
}
