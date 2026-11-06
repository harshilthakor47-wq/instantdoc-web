interface DocuPulseLogoProps {
  size?: number;
  showText?: boolean;
  className?: string;
}

export function DocuPulseIcon({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="dp-bg" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2563EB" />
          <stop offset="1" stopColor="#4F46E5" />
        </linearGradient>
        <linearGradient id="dp-spark" x1="28" y1="8" x2="42" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#06B6D4" />
          <stop offset="1" stopColor="#4F46E5" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="12" fill="url(#dp-bg)" />
      {/* Back document sheet - angled, translucent */}
      <path
        d="M10 18L16 14.5L31 18.5L25 22L10 18Z"
        fill="white"
        fillOpacity="0.12"
      />
      <path
        d="M16 14.5L31 18.5V33.5C31 34.3284 30.3284 35 29.5 35H16C15.1716 35 14.5 34.3284 14.5 33.5V14.5H16Z"
        fill="white"
        fillOpacity="0.18"
      />
      {/* Front document sheet */}
      <path
        d="M17 12.5C17 11.6716 17.6716 11 18.5 11H28L34.5 17.5V34.5C34.5 35.3284 33.8284 36 33 36H18.5C17.6716 36 17 35.3284 17 34.5V12.5Z"
        fill="white"
        fillOpacity="0.95"
      />
      <path d="M28 11L34.5 17.5H29.5C28.6716 17.5 28 16.8284 28 16V11Z" fill="white" fillOpacity="0.6" />
      {/* Document content lines */}
      <rect x="20" y="21" width="9" height="1.5" rx="0.75" fill="#2563EB" fillOpacity="0.3" />
      <rect x="20" y="24.5" width="7" height="1.5" rx="0.75" fill="#2563EB" fillOpacity="0.25" />
      <rect x="20" y="28" width="8" height="1.5" rx="0.75" fill="#2563EB" fillOpacity="0.2" />
      {/* 4-point tech spark / diamond plus */}
      <circle cx="36" cy="14" r="7" fill="url(#dp-spark)" fillOpacity="0.25" />
      <path
        d="M36 8L37.8 12.2L42 14L37.8 15.8L36 20L34.2 15.8L30 14L34.2 12.2L36 8Z"
        fill="url(#dp-spark)"
      />
    </svg>
  );
}

export default function DocuPulseLogo({ size = 40, showText = true, className = '' }: DocuPulseLogoProps) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <DocuPulseIcon size={size} />
      {showText && (
        <span
          className="font-bold tracking-tight text-slate-800 dark:text-white"
          style={{ fontSize: size * 0.45, lineHeight: 1 }}
        >
          Docu<span className="bg-gradient-to-r from-blue-600 to-cyan-500 bg-clip-text text-transparent dark:from-cyan-400 dark:to-blue-400">Plus</span>
        </span>
      )}
    </div>
  );
}
