interface VzGreenMarkProps {
  className?: string;
}

/**
 * Bespoke VZ Green Brand Emblem: geometric VZ monogram fused with an emerald leaf.
 * Mirrors /public/favicon.svg for visual consistency across browser tabs and app UI.
 */
export function VzGreenMark({ className = 'w-6 h-6' }: VzGreenMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="vzg-mark-bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0B1412" />
          <stop offset="55%" stopColor="#0C2019" />
          <stop offset="100%" stopColor="#072E20" />
        </linearGradient>
        <linearGradient id="vzg-mark-leaf" x1="30" y1="10" x2="56" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6EE7B7" />
          <stop offset="55%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#vzg-mark-bg)" />
      <rect
        x="1.5"
        y="1.5"
        width="61"
        height="61"
        rx="13.5"
        stroke="#10B981"
        strokeOpacity="0.34"
        strokeWidth="1.5"
      />
      <path
        d="M35.5 23.5C37 14 45.5 10.5 53.5 11.5C53 20.5 47.8 27.5 38.8 28.5C36.8 28.7 35.2 26.2 35.5 23.5Z"
        fill="url(#vzg-mark-leaf)"
      />
      <path
        d="M38.5 25.5C42.2 22 46.2 18 50.2 14.5"
        stroke="#06281D"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeOpacity="0.72"
      />
      <path
        d="M11.5 21H17.6L23.5 38.2L29.4 21H35.2L26.2 46H20.8L11.5 21Z"
        fill="#FFFFFF"
      />
      <path
        d="M34.5 29.5H50.5L35 45.5H51.5"
        stroke="#34D399"
        strokeWidth="4.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
