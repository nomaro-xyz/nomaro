/* Line icons drawn for Nomaro on a 16 grid (1.5 px strokes, round caps). */
type P = { size?: number };
const S = ({ size = 16, children }: P & { children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);
export const ArrowUpRight = (p: P) => <S {...p}><path d="M5 11l6-6M6.5 5H11v4.5" /></S>;
export const ArrowRight = (p: P) => <S {...p}><path d="M3 8h10M9.5 4.5L13 8l-3.5 3.5" /></S>;
export const CheckIcon = (p: P) => <S {...p}><path d="M3 8.5l3 3 7-7" /></S>;
export const CloseIcon = (p: P) => <S {...p}><path d="M4 4l8 8M12 4l-8 8" /></S>;
export const CopyIcon = (p: P) => <S {...p}><rect x="5.5" y="5.5" width="8" height="8" rx="1.5" /><path d="M10.5 3.2V3a.5.5 0 0 0-.5-.5H3a.5.5 0 0 0-.5.5v7a.5.5 0 0 0 .5.5h.2" /></S>;
export const LogOutIcon = (p: P) => <S {...p}><path d="M6.5 13.5h-3a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3M10.5 11l3-3-3-3M13.5 8H6" /></S>;
export const PlayIcon = (p: P) => <S {...p}><path d="M5 3.5l8 4.5-8 4.5z" /></S>;
export const RefreshIcon = (p: P) => <S {...p}><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v3h-3" /></S>;
export const WalletIcon = (p: P) => <S {...p}><rect x="2" y="4" width="12" height="9.5" rx="1.5" /><path d="M2 6.5h12M10.5 10h1" /></S>;
export const MenuIcon = (p: P) => <S {...p}><path d="M2.5 5h11M2.5 11h11" /></S>;
export const ExternalIcon = (p: P) => <S {...p}><path d="M9.5 2.5h4v4M13.5 2.5L8 8M11.5 9.5v3a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3" /></S>;
export const GaugeIcon = (p: P) => <S {...p}><path d="M2.5 11a5.5 5.5 0 1 1 11 0" /><path d="M8 11l2.5-3.5" /><circle cx="8" cy="11" r=".8" /></S>;
export const SealIcon = (p: P) => <S {...p}><circle cx="8" cy="7" r="4.5" /><path d="M5.5 10.8L4.5 14.5 8 13l3.5 1.5-1-3.7" /><path d="M6.3 7l1.2 1.2L9.8 5.9" /></S>;
export const LockIcon = (p: P) => <S {...p}><rect x="3" y="7" width="10" height="7" rx="1.5" /><path d="M5 7V5a3 3 0 0 1 6 0v2" /></S>;
export const EyeOffIcon = (p: P) => <S {...p}><path d="M2 2l12 12M6.6 3.7A6.6 6.6 0 0 1 8 3.5c4 0 6.5 4.5 6.5 4.5a11 11 0 0 1-1.9 2.4M4.2 5.2A11 11 0 0 0 1.5 8S4 12.5 8 12.5c1 0 1.9-.3 2.7-.7" /></S>;
export const ScaleIcon = (p: P) => <S {...p}><path d="M8 2.5v11M4 13.5h8M3.5 5h9M3.5 5L1.8 9.5a1.8 1.8 0 0 0 3.4 0zM12.5 5l-1.7 4.5a1.8 1.8 0 0 0 3.4 0z" /></S>;
export const ChipIcon = (p: P) => <S {...p}><rect x="4" y="4" width="8" height="8" rx="1" /><path d="M6 1.5V4M10 1.5V4M6 12v2.5M10 12v2.5M1.5 6H4M1.5 10H4M12 6h2.5M12 10h2.5" /></S>;
export const ClockIcon = (p: P) => <S {...p}><circle cx="8" cy="8" r="6" /><path d="M8 4.5V8l2.5 1.5" /></S>;
export const DownloadIcon = (p: P) => <S {...p}><path d="M8 2.5v8M4.5 7L8 10.5 11.5 7M2.5 13.5h11" /></S>;
export const UploadIcon = (p: P) => <S {...p}><path d="M8 10.5v-8M4.5 6L8 2.5 11.5 6M2.5 13.5h11" /></S>;
export const TrashIcon = (p: P) => <S {...p}><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4" /></S>;
export const PlusIcon = (p: P) => <S {...p}><path d="M8 3v10M3 8h10" /></S>;
export const WaveIcon = (p: P) => <S {...p}><path d="M1.5 9.5l2.5-3 3 4 3-6 2 3.5h2.5" /></S>;
export const XIcon = (p: P) => (
  <svg width={p.size ?? 16} height={p.size ?? 16} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M18.2 2.3h3.3l-7.2 8.2 8.5 11.2h-6.7l-5.2-6.8-6 6.8H1.6l7.7-8.8L1.2 2.3H8l4.7 6.2zm-1.2 17.4h1.8L7.1 4.2H5.1z" />
  </svg>
);
export const GithubIcon = (p: P) => (
  <svg width={p.size ?? 16} height={p.size ?? 16} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.37-3.87-1.37-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
  </svg>
);
