import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

export function ProformaBatchGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M18 6a3 3 0 0 0-3 3v30a3 3 0 0 0 3 3h18a3 3 0 0 0 3-3V16.41L29.59 6H18Z" opacity={0.15} />
      <path d="M12 4a3 3 0 0 0-3 3v30a3 3 0 0 0 3 3h18a3 3 0 0 0 3-3V14.41L23.59 4H12Zm11 1.41L32.59 15H25a2 2 0 0 1-2-2V5.41Z" />
      <rect x="14" y="21" width="14" height="2" rx="1" fill="white" opacity={0.9} />
      <rect x="14" y="26" width="9" height="2" rx="1" fill="white" opacity={0.6} />
      <rect x="14" y="31" width="11" height="2" rx="1" fill="white" opacity={0.6} />
      <rect x="30" y="26" width="12" height="16" rx="2" />
      <path d="M36 31v6m-3-3h6" stroke="white" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function SaveAllGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <rect x="6" y="6" width="36" height="36" rx="4" opacity={0.15} />
      <path d="M10 7h22.59L39 13.41V38a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3V10a3 3 0 0 1 3-3Z" />
      <rect x="16" y="7" width="12" height="10" rx="1" fill="white" opacity={0.3} />
      <rect x="15" y="27" width="18" height="14" rx="2" fill="white" opacity={0.9} />
      <path d="M20 33l3 3 5-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export function AddProformaGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <rect x="8" y="6" width="32" height="36" rx="3" opacity={0.15} />
      <rect x="9" y="7" width="30" height="34" rx="3" />
      <path d="M24 17v14m-7-7h14" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function DuplicateGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <rect x="14" y="10" width="26" height="30" rx="3" opacity={0.15} />
      <rect x="8" y="8" width="24" height="28" rx="3" />
      <rect x="13" y="16" width="14" height="2" rx="1" fill="white" opacity={0.9} />
      <rect x="13" y="21" width="9" height="2" rx="1" fill="white" opacity={0.6} />
      <rect x="13" y="26" width="11" height="2" rx="1" fill="white" opacity={0.6} />
      <rect x="18" y="14" width="22" height="28" rx="3" opacity={0.5} />
    </svg>
  );
}

export function BackGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <circle cx="24" cy="24" r="20" opacity={0.15} />
      <circle cx="24" cy="24" r="18" />
      <path d="M27 16l-8 8 8 8" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export function ProformaGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M14 3a3 3 0 0 0-3 3v34a3 3 0 0 0 3 3h20a3 3 0 0 0 3-3V14.41L27.59 3H14Z" opacity={0.15} />
      <path d="M14 4a3 3 0 0 0-3 3v34a3 3 0 0 0 3 3h20a3 3 0 0 0 3-3V14.41L27.59 4H14Zm13 1.41L36.59 15H29a2 2 0 0 1-2-2V5.41Z" />
      <rect x="16" y="22" width="8" height="2.4" rx="1.2" opacity={0.7} />
      <rect x="16" y="27" width="8" height="2.4" rx="1.2" opacity={0.5} />
      <rect x="16" y="32" width="8" height="2.4" rx="1.2" opacity={0.5} />
      <path d="M30.5 24.5l2 2 4-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity={0.8} />
    </svg>
  );
}

export function MultiProformaGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M18 7a3 3 0 0 0-3 3v28a3 3 0 0 0 3 3h18a3 3 0 0 0 3-3V17.41L31.59 7H18Z" opacity={0.12} />
      <path d="M12 5a3 3 0 0 0-3 3v30a3 3 0 0 0 3 3h18a3 3 0 0 0 3-3V15.41L25.59 5H12Z" opacity={0.15} />
      <path d="M12 6a3 3 0 0 0-3 3v30a3 3 0 0 0 3 3h18a3 3 0 0 0 3-3V15.41L25.59 6H12Zm13 1.41L34.59 17H27a2 2 0 0 1-2-2V7.41Z" />
      <rect x="13" y="22" width="12" height="2.2" rx="1.1" opacity={0.7} />
      <rect x="13" y="27" width="9" height="2.2" rx="1.1" opacity={0.5} />
      <rect x="13" y="32" width="10" height="2.2" rx="1.1" opacity={0.5} />
    </svg>
  );
}

export function GearGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <circle cx="24" cy="24" r="18" opacity={0.12} />
      <path d="M25.8 7h-3.6l-.7 3.8a12.6 12.6 0 0 0-3.1 1.8L14.9 11l-1.8 3.1 2.8 2.5a12.8 12.8 0 0 0 0 3.6l-2.8 2.5 1.8 3.1 3.5-1.6a12.6 12.6 0 0 0 3.1 1.8l.7 3.8h3.6l.7-3.8a12.6 12.6 0 0 0 3.1-1.8l3.5 1.6 1.8-3.1-2.8-2.5a12.8 12.8 0 0 0 0-3.6l2.8-2.5-1.8-3.1-3.5 1.6a12.6 12.6 0 0 0-3.1-1.8L25.8 7Z" opacity={0.6} />
      <circle cx="24" cy="20" r="5" />
      <circle cx="24" cy="20" r="2.5" fill="white" opacity={0.6} />
    </svg>
  );
}

export function ViewGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M24 14c-8.5 0-15.6 9-16.7 10.5a1 1 0 0 0 0 1C8.4 27 15.5 36 24 36s15.6-9 16.7-10.5a1 1 0 0 0 0-1C39.6 23 32.5 14 24 14Z" opacity={0.15} />
      <path d="M24 16c-7.5 0-13.9 7.5-15 9 1.1 1.5 7.5 9 15 9s13.9-7.5 15-9c-1.1-1.5-7.5-9-15-9Z" />
      <circle cx="24" cy="25" r="6" fill="white" />
      <circle cx="24" cy="25" r="3.5" />
    </svg>
  );
}

export function EditGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M8 36l2-8L32.5 5.5a3.5 3.5 0 0 1 5 0l3 3a3.5 3.5 0 0 1 0 5L18 36l-8 2Z" opacity={0.15} />
      <path d="M9.5 35l1.6-6.4L33 6.6a2.5 2.5 0 0 1 3.5 0l2.9 2.9a2.5 2.5 0 0 1 0 3.5L17.4 35l-6.4 1.6a1 1 0 0 1-1.2-1l-.3-.6Z" />
      <path d="M31 9l6 6" fill="none" stroke="currentColor" strokeWidth="2" opacity={0.5} />
    </svg>
  );
}

export function PrintProformaGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M10 16h28a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V19a3 3 0 0 1 3-3Z" opacity={0.15} />
      <path d="M10 17h28a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V20a3 3 0 0 1 3-3Z" />
      <path d="M14 6h20v11H14V6Z" opacity={0.7} />
      <rect x="14" y="30" width="20" height="12" rx="1" fill="white" />
      <rect x="17" y="33" width="14" height="2" rx="1" opacity={0.4} />
      <rect x="17" y="37" width="10" height="2" rx="1" opacity={0.25} />
      <circle cx="35" cy="22" r="1.5" fill="white" opacity={0.5} />
    </svg>
  );
}

export function ConvertOrderGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M10 5a3 3 0 0 0-3 3v34a3 3 0 0 0 3 3h16a3 3 0 0 0 3-3V14.41L19.59 5H10Z" opacity={0.15} />
      <path d="M10 6a2.5 2.5 0 0 0-2.5 2.5v33A2.5 2.5 0 0 0 10 44h16a2.5 2.5 0 0 0 2.5-2.5V14.41L19.59 6H10Z" />
      <rect x="12" y="22" width="10" height="2.2" rx="1.1" fill="white" opacity={0.6} />
      <rect x="12" y="27" width="7" height="2.2" rx="1.1" fill="white" opacity={0.4} />
      <path d="M34 25l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M39 30H30" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function ConvertInvoiceGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M10 5a3 3 0 0 0-3 3v34a3 3 0 0 0 3 3h16a3 3 0 0 0 3-3V14.41L19.59 5H10Z" opacity={0.15} />
      <path d="M10 6a2.5 2.5 0 0 0-2.5 2.5v33A2.5 2.5 0 0 0 10 44h16a2.5 2.5 0 0 0 2.5-2.5V14.41L19.59 6H10Z" />
      <rect x="12" y="22" width="10" height="2.2" rx="1.1" fill="white" opacity={0.6} />
      <rect x="12" y="27" width="7" height="2.2" rx="1.1" fill="white" opacity={0.4} />
      <circle cx="36" cy="32" r="9" opacity={0.15} />
      <circle cx="36" cy="32" r="7" />
      <path d="M33 32l2 2 4-4" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CancelGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <circle cx="24" cy="24" r="18" opacity={0.12} />
      <circle cx="24" cy="24" r="15" />
      <path d="M18 18l12 12M30 18L18 30" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
