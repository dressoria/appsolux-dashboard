import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

export function OrderGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M12 4a3 3 0 0 0-3 3v34a3 3 0 0 0 3 3h24a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3H12Z" opacity={0.15} />
      <path d="M12 5a3 3 0 0 0-3 3v33a3 3 0 0 0 3 3h24a3 3 0 0 0 3-3V8a3 3 0 0 0-3-3H12Z" />
      <rect x="20" y="2" width="8" height="6" rx="1.5" fill="currentColor" />
      <rect x="20" y="2.5" width="8" height="5" rx="1" fill="white" opacity={0.3} />
      <rect x="15" y="18" width="18" height="2.4" rx="1.2" fill="white" />
      <rect x="15" y="24" width="14" height="2.4" rx="1.2" fill="white" opacity={0.6} />
      <rect x="15" y="30" width="16" height="2.4" rx="1.2" fill="white" opacity={0.6} />
      <rect x="15" y="36" width="10" height="2.4" rx="1.2" fill="white" opacity={0.4} />
    </svg>
  );
}

export function SaveGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M8 7a3 3 0 0 1 3-3h21.17L40 11.83V38a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V7Z" opacity={0.15} />
      <path d="M8 8a3 3 0 0 1 3-3h20.59L40 13.41V39a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V8Z" />
      <rect x="15" y="5" width="14" height="10" rx="1" fill="white" opacity={0.3} />
      <rect x="14" y="27" width="20" height="14" rx="2" fill="white" />
      <rect x="17" y="30" width="14" height="2" rx="1" opacity={0.5} />
      <rect x="17" y="34" width="10" height="2" rx="1" opacity={0.3} />
    </svg>
  );
}

export function PrintGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M10 16h28a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V19a3 3 0 0 1 3-3Z" opacity={0.15} />
      <path d="M10 17h28a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V20a3 3 0 0 1 3-3Z" />
      <path d="M14 6h20v11H14V6Z" opacity={0.7} />
      <rect x="14" y="30" width="20" height="12" rx="1" fill="white" />
      <rect x="17" y="33" width="14" height="2" rx="1" opacity={0.4} />
      <rect x="17" y="37" width="10" height="2" rx="1" opacity={0.25} />
      <circle cx="35" cy="22" r="1.5" fill="white" opacity={0.6} />
    </svg>
  );
}

export function TicketGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M15 3a3 3 0 0 0-3 3v36a3 3 0 0 0 3 3h18a3 3 0 0 0 3-3V6a3 3 0 0 0-3-3H15Z" opacity={0.15} />
      <path d="M15 4a3 3 0 0 0-3 3v35a3 3 0 0 0 3 3h18a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3H15Z" />
      <rect x="18" y="10" width="12" height="2" rx="1" fill="white" />
      <rect x="18" y="15" width="12" height="1.5" rx=".75" fill="white" opacity={0.5} />
      <rect x="18" y="19" width="8" height="1.5" rx=".75" fill="white" opacity={0.5} />
      <rect x="18" y="23" width="10" height="1.5" rx=".75" fill="white" opacity={0.5} />
      <line x1="17" y1="28" x2="31" y2="28" stroke="white" strokeWidth="1" strokeDasharray="2 1.5" opacity={0.4} />
      <rect x="18" y="31" width="12" height="2.5" rx="1" fill="white" />
      <rect x="18" y="36" width="8" height="1.5" rx=".75" fill="white" opacity={0.4} />
    </svg>
  );
}

export function BackGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <circle cx="24" cy="24" r="20" opacity={0.15} />
      <circle cx="24" cy="24" r="18" />
      <path d="M28 14l-10 10 10 10" fill="none" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function NewOrderGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M12 4a3 3 0 0 0-3 3v34a3 3 0 0 0 3 3h24a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3H12Z" />
      <rect x="20" y="2" width="8" height="5" rx="1" opacity={0.3} />
      <rect x="18" y="20" width="12" height="3" rx="1.5" fill="white" />
      <rect x="22.5" y="15.5" width="3" height="12" rx="1.5" fill="white" />
    </svg>
  );
}

export function WarehouseGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M24 4L5 18v2h38v-2L24 4Z" />
      <rect x="7" y="20" width="34" height="22" rx="1" opacity={0.7} />
      <rect x="12" y="26" width="10" height="8" rx="1" fill="white" opacity={0.5} />
      <rect x="26" y="26" width="10" height="8" rx="1" fill="white" opacity={0.5} />
      <rect x="19" y="38" width="10" height="6" rx="1" fill="white" opacity={0.3} />
    </svg>
  );
}

export function PriceListGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M25.4 4.6l18 18a2 2 0 0 1 0 2.83l-16 16a2 2 0 0 1-2.83 0l-18-18A2 2 0 0 1 6 22.17V6.6a2 2 0 0 1 2-2h15.57a2 2 0 0 1 1.42.59Z" opacity={0.15} />
      <path d="M25.4 5.6l18 18a2 2 0 0 1 0 2.83l-16 16a2 2 0 0 1-2.83 0l-18-18A2 2 0 0 1 6 23.17V7.6a2 2 0 0 1 2-2h15.57a2 2 0 0 1 1.42.59Z" />
      <circle cx="13" cy="14" r="3" fill="white" />
    </svg>
  );
}

export function DiscountGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <circle cx="24" cy="24" r="20" opacity={0.15} />
      <circle cx="24" cy="24" r="18" />
      <text x="24" y="30" textAnchor="middle" fill="white" fontSize="16" fontWeight="bold" fontFamily="system-ui">%</text>
    </svg>
  );
}

export function DeleteLineGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M14 14h20l-1.5 24a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3L14 14Z" opacity={0.7} />
      <rect x="10" y="10" width="28" height="4" rx="2" />
      <rect x="20" y="6" width="8" height="4" rx="1" opacity={0.5} />
      <rect x="19" y="19" width="2.5" height="16" rx="1.25" fill="white" opacity={0.5} />
      <rect x="23" y="19" width="2.5" height="16" rx="1.25" fill="white" opacity={0.5} />
      <rect x="27" y="19" width="2.5" height="16" rx="1.25" fill="white" opacity={0.5} />
    </svg>
  );
}
