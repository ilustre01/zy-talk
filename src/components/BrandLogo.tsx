import React from 'react';

interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 34, showWordmark = true }) => {
  return (
    <div className="inline-flex items-center gap-3 shrink-0 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect x="2" y="2" width="36" height="36" rx="10" fill="#0B2E1B" stroke="#22C55E" strokeWidth="1.5" />
        <path
          d="M11 13H21L12 27H22"
          stroke="#F4F7F5"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M23 13L26.5 19.5M30 13L26.5 19.5M26.5 19.5V27"
          stroke="#22C55E"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="30.5" cy="27.5" r="2.2" fill="#22C55E" />
      </svg>
      {showWordmark && (
        <span className="text-base font-semibold tracking-tight text-[#F4F7F5] whitespace-nowrap">
          ZY TALK <span className="text-[#22C55E]">LOCAL</span>
        </span>
      )}
    </div>
  );
};
