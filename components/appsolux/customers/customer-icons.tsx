import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

export function CreateClientGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <circle cx="20" cy="16" r="7" />
      <path d="M8 40a12 12 0 0 1 24 0H8Z" />
      <rect x="34" y="21" width="10" height="3" rx="1.5" opacity={0.7} />
      <rect x="37.5" y="17.5" width="3" height="10" rx="1.5" opacity={0.7} />
    </svg>
  );
}

export function ImportGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M7 30h34v10a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V30Z" />
      <path d="M24 4l-10 12h6v10h8V16h6L24 4Z" opacity={0.85} />
    </svg>
  );
}

export function TemplateGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M13 3a3 3 0 0 0-3 3v36a3 3 0 0 0 3 3h22a3 3 0 0 0 3-3V14l-11-11H13Z" />
      <path d="M27 3v9a2 2 0 0 0 2 2h9L27 3Z" opacity={0.3} />
      <path d="M24 20l-7 8h4.5v8h5v-8H31l-7-8Z" fill="white" />
    </svg>
  );
}

export function PdfGlyph({ size = 20, ...props }: IconProps) {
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

export function ExcelGlyph({ size = 20, ...props }: IconProps) {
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

export function CsvGlyph({ size = 20, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M13 3a3 3 0 0 0-3 3v36a3 3 0 0 0 3 3h22a3 3 0 0 0 3-3V14l-11-11H13Z" />
      <path d="M27 3v9a2 2 0 0 0 2 2h9L27 3Z" opacity={0.3} />
      <rect x="15" y="22" width="4" height="2" rx="1" fill="white" />
      <rect x="21" y="22" width="6" height="2" rx="1" fill="white" opacity={0.6} />
      <rect x="29" y="22" width="5" height="2" rx="1" fill="white" opacity={0.6} />
      <rect x="15" y="27" width="6" height="2" rx="1" fill="white" />
      <rect x="23" y="27" width="4" height="2" rx="1" fill="white" opacity={0.6} />
      <rect x="29" y="27" width="5" height="2" rx="1" fill="white" opacity={0.6} />
      <rect x="15" y="32" width="4" height="2" rx="1" fill="white" />
      <rect x="21" y="32" width="8" height="2" rx="1" fill="white" opacity={0.6} />
      <rect x="31" y="32" width="3" height="2" rx="1" fill="white" opacity={0.6} />
    </svg>
  );
}
