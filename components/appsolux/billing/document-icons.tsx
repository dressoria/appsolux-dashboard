import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

export function DocumentsGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M14 3a3 3 0 0 0-3 3v34a3 3 0 0 0 3 3h20a3 3 0 0 0 3-3V14.41L27.59 3H14Z" opacity={0.15} />
      <path d="M14 4a3 3 0 0 0-3 3v34a3 3 0 0 0 3 3h20a3 3 0 0 0 3-3V14.41L27.59 4H14Zm13 1.41L36.59 15H29a2 2 0 0 1-2-2V5.41Z" />
      <rect x="16" y="22" width="16" height="2.4" rx="1.2" />
      <rect x="16" y="28" width="10" height="2.4" rx="1.2" opacity={0.6} />
      <rect x="16" y="34" width="13" height="2.4" rx="1.2" opacity={0.6} />
    </svg>
  );
}

export function SubtotalGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <rect x="6" y="6" width="36" height="36" rx="4" opacity={0.15} />
      <rect x="7" y="7" width="34" height="34" rx="3" />
      <rect x="12" y="14" width="10" height="2.5" rx="1.25" fill="white" opacity={0.9} />
      <rect x="26" y="14" width="10" height="2.5" rx="1.25" fill="white" opacity={0.6} />
      <rect x="12" y="21" width="10" height="2.5" rx="1.25" fill="white" opacity={0.6} />
      <rect x="26" y="21" width="10" height="2.5" rx="1.25" fill="white" opacity={0.4} />
      <rect x="12" y="28" width="10" height="2.5" rx="1.25" fill="white" opacity={0.6} />
      <rect x="26" y="28" width="10" height="2.5" rx="1.25" fill="white" opacity={0.4} />
      <rect x="12" y="35" width="24" height="2.5" rx="1.25" fill="white" />
    </svg>
  );
}

export function IvaGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <circle cx="24" cy="24" r="20" opacity={0.15} />
      <circle cx="24" cy="24" r="18" />
      <text x="24" y="30" textAnchor="middle" fill="white" fontSize="16" fontWeight="bold" fontFamily="system-ui">%</text>
    </svg>
  );
}

export function TotalGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <rect x="5" y="10" width="38" height="28" rx="3" />
      <circle cx="24" cy="24" r="6.5" fill="white" opacity={0.25} />
      <circle cx="24" cy="24" r="4.5" fill="white" />
      <rect x="8" y="15" width="3" height="2" rx="1" fill="white" opacity={0.4} />
      <rect x="37" y="31" width="3" height="2" rx="1" fill="white" opacity={0.4} />
    </svg>
  );
}

export function ExportGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M7 30h34v10a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V30Z" />
      <path d="M24 4l-10 12h6v10h8V16h6L24 4Z" opacity={0.85} />
    </svg>
  );
}

export function NewSaleGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M13 3a3 3 0 0 0-3 3v36a3 3 0 0 0 3 3h22a3 3 0 0 0 3-3V14l-11-11H13Z" />
      <path d="M27 3v9a2 2 0 0 0 2 2h9L27 3Z" opacity={0.3} />
      <rect x="18" y="23" width="12" height="3" rx="1.5" fill="white" />
      <rect x="22.5" y="18.5" width="3" height="12" rx="1.5" fill="white" />
    </svg>
  );
}

export function PdfExportGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M13 3a3 3 0 0 0-3 3v36a3 3 0 0 0 3 3h22a3 3 0 0 0 3-3V14l-11-11H13Z" />
      <path d="M27 3v9a2 2 0 0 0 2 2h9L27 3Z" opacity={0.3} />
      <rect x="14" y="22" width="12" height="2.4" rx="1.2" fill="white" />
      <rect x="14" y="27" width="20" height="2.4" rx="1.2" fill="white" opacity={0.7} />
      <rect x="14" y="32" width="16" height="2.4" rx="1.2" fill="white" opacity={0.7} />
      <rect x="14" y="37" width="8" height="2.4" rx="1.2" fill="white" opacity={0.5} />
    </svg>
  );
}

export function ExcelExportGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <rect x="6" y="6" width="36" height="36" rx="3" />
      <rect x="10" y="14" width="10" height="6" rx="1" fill="white" opacity={0.9} />
      <rect x="22" y="14" width="16" height="6" rx="1" fill="white" opacity={0.6} />
      <rect x="10" y="22" width="10" height="6" rx="1" fill="white" opacity={0.6} />
      <rect x="22" y="22" width="16" height="6" rx="1" fill="white" opacity={0.4} />
      <rect x="10" y="30" width="10" height="6" rx="1" fill="white" opacity={0.6} />
      <rect x="22" y="30" width="16" height="6" rx="1" fill="white" opacity={0.4} />
    </svg>
  );
}

export function XmlExportGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M13 3a3 3 0 0 0-3 3v36a3 3 0 0 0 3 3h22a3 3 0 0 0 3-3V14l-11-11H13Z" />
      <path d="M27 3v9a2 2 0 0 0 2 2h9L27 3Z" opacity={0.3} />
      <path d="M14 24l5-5 1.4 1.4L16.8 24l3.6 3.6L19 29l-5-5Z" fill="white" />
      <path d="M34 24l-5 5-1.4-1.4 3.6-3.6-3.6-3.6L29 19l5 5Z" fill="white" />
      <rect x="22" y="18" width="2.5" height="13" rx="1.25" fill="white" opacity={0.7} transform="rotate(-15 23.25 24.5)" />
    </svg>
  );
}
