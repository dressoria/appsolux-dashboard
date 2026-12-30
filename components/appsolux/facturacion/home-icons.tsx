import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

export function InvoiceGlyph({ size = 40, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M14 3a4 4 0 0 0-4 4v34a4 4 0 0 0 4 4h20a4 4 0 0 0 4-4V14l-10-11H14Z" opacity={0.15} />
      <path d="M14 4a3 3 0 0 0-3 3v34a3 3 0 0 0 3 3h20a3 3 0 0 0 3-3V14.41L27.59 4H14Zm13 1.41L36.59 15H29a2 2 0 0 1-2-2V5.41Z" />
      <rect x="16" y="22" width="16" height="2.4" rx="1.2" />
      <rect x="16" y="28" width="10" height="2.4" rx="1.2" />
      <rect x="16" y="34" width="13" height="2.4" rx="1.2" />
    </svg>
  );
}

export function PurchaseGlyph({ size = 40, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M7 14a3 3 0 0 1 3-3h28a3 3 0 0 1 3 3v3H7v-3Z" />
      <path d="M9 17h30l-2.2 19.2A3 3 0 0 1 33.82 39H14.18a3 3 0 0 1-2.98-2.8L9 17Z" opacity={0.15} />
      <path d="M9.5 17h29l-2.08 18.4A3 3 0 0 1 33.44 38H14.56a3 3 0 0 1-2.98-2.6L9.5 17Z" />
      <rect x="19" y="23" width="2.5" height="8" rx="1.25" fill="white" />
      <rect x="26.5" y="23" width="2.5" height="8" rx="1.25" fill="white" />
    </svg>
  );
}

export function JournalGlyph({ size = 40, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M13 4h22a3 3 0 0 1 3 3v34a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z" />
      <path d="M7 10a2 2 0 0 0-2 2v24a2 2 0 0 0 2 2h3V10H7Z" opacity={0.85} />
      <rect x="16" y="12" width="16" height="2.2" rx="1.1" fill="white" />
      <rect x="16" y="18" width="12" height="2.2" rx="1.1" fill="white" opacity={0.6} />
      <rect x="16" y="24" width="14" height="2.2" rx="1.1" fill="white" opacity={0.6} />
      <rect x="16" y="30" width="9" height="2.2" rx="1.1" fill="white" opacity={0.6} />
    </svg>
  );
}

export function DocumentGlyph({ size = 40, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M13 3a3 3 0 0 0-3 3v36a3 3 0 0 0 3 3h22a3 3 0 0 0 3-3V14.41L27.59 3H13Z" />
      <path d="M27 3v9a2 2 0 0 0 2 2h9L27 3Z" opacity={0.3} />
      <path d="M22 27.5l-3.5-3.5-1.7 1.7L22 30.9l9.2-9.2-1.7-1.7L22 27.5Z" fill="white" />
    </svg>
  );
}

export function InventoryGlyph({ size = 40, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M24 5L5.5 12.4V35.6L24 43l18.5-7.4V12.4L24 5Z" opacity={0.15} />
      <path d="M24 5L5.5 12.4 24 20l18.5-7.6L24 5Z" />
      <path d="M5.5 12.4V35.6L24 43V20L5.5 12.4Z" opacity={0.75} />
      <path d="M42.5 12.4V35.6L24 43V20l18.5-7.6Z" opacity={0.55} />
    </svg>
  );
}

export function ClientsGlyph({ size = 40, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <circle cx="24" cy="15" r="7" />
      <path d="M11 40a13 13 0 0 1 26 0H11Z" />
      <circle cx="37" cy="17" r="4.5" opacity={0.45} />
      <path d="M37 24c4.42 0 8 3.58 8 8v1h-7a15.9 15.9 0 0 0-4-8.5c.95-.32 1.95-.5 3-.5Z" opacity={0.45} />
      <circle cx="11" cy="17" r="4.5" opacity={0.45} />
      <path d="M11 24c-4.42 0-8 3.58-8 8v1h7a15.9 15.9 0 0 1 4-8.5c-.95-.32-1.95-.5-3-.5Z" opacity={0.45} />
    </svg>
  );
}

export function CashGlyph({ size = 40, ...props }: IconProps) {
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

export function CompanyGlyph({ size = 40, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M8 42V13a3 3 0 0 1 3-3h16a3 3 0 0 1 3 3v29H8Z" />
      <path d="M30 42V23a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v19H30Z" opacity={0.6} />
      <rect x="13" y="15" width="4.5" height="3" rx=".8" fill="white" opacity={0.5} />
      <rect x="20.5" y="15" width="4.5" height="3" rx=".8" fill="white" opacity={0.5} />
      <rect x="13" y="22" width="4.5" height="3" rx=".8" fill="white" opacity={0.5} />
      <rect x="20.5" y="22" width="4.5" height="3" rx=".8" fill="white" opacity={0.5} />
      <rect x="13" y="29" width="4.5" height="3" rx=".8" fill="white" opacity={0.5} />
      <rect x="20.5" y="29" width="4.5" height="3" rx=".8" fill="white" opacity={0.5} />
      <rect x="33" y="26" width="4" height="2.5" rx=".6" fill="white" opacity={0.4} />
      <rect x="33" y="32" width="4" height="2.5" rx=".6" fill="white" opacity={0.4} />
      <rect x="18" y="37" width="5" height="5" rx="1" fill="white" />
    </svg>
  );
}

export function TaxGlyph({ size = 40, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M24 4L6 14v4c0 14 7.5 22 18 26 10.5-4 18-12 18-26v-4L24 4Z" />
      <path d="M21.5 27l-4-4-1.5 1.5L21.5 30 32 19.5 30.5 18 21.5 27Z" fill="white" />
    </svg>
  );
}

export function SettingsGlyph({ size = 40, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width={size} height={size} fill="currentColor" {...props}>
      <path d="M20.3 5.7a4.5 4.5 0 0 1 7.4 0l1.3 1.9a4.5 4.5 0 0 0 3.6 2l2.3.1a4.5 4.5 0 0 1 3.7 6.4l-1 2.1a4.5 4.5 0 0 0 0 4.1l1 2.1a4.5 4.5 0 0 1-3.7 6.4l-2.3.1a4.5 4.5 0 0 0-3.6 2l-1.3 1.9a4.5 4.5 0 0 1-7.4 0l-1.3-1.9a4.5 4.5 0 0 0-3.6-2l-2.3-.1a4.5 4.5 0 0 1-3.7-6.4l1-2.1a4.5 4.5 0 0 0 0-4.1l-1-2.1a4.5 4.5 0 0 1 3.7-6.4l2.3-.1a4.5 4.5 0 0 0 3.6-2l1.3-1.9Z" />
      <circle cx="24" cy="24" r="6" fill="white" />
    </svg>
  );
}

export const HOME_ICON_MAP: Record<string, (props: IconProps) => React.JSX.Element> = {
  ReceiptText: InvoiceGlyph,
  ShoppingCart: PurchaseGlyph,
  BookOpen: JournalGlyph,
  FileCheck2: DocumentGlyph,
  Package: InventoryGlyph,
  Users: ClientsGlyph,
  Wallet: CashGlyph,
  Building2: CompanyGlyph,
  ShieldCheck: TaxGlyph,
  Settings2: SettingsGlyph,
};
