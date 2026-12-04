// Иконки нового дизайна: пути из макетов, обводка — currentColor.
import type { SpecIcon } from "@/lib/home/specialties";

export const SPEC_ICON_PATHS: Record<SpecIcon, string> = {
  heart: "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z",
  steth: "M6 3v6a6 6 0 0 0 12 0V3M9 3H6M18 3h-3M12 15v3a3 3 0 0 0 6 0v-3",
  drop: "M12 2.7l5.7 7.3a7 7 0 1 1-11.4 0z",
  brain: "M9 3a3 3 0 0 0-3 3v1a3 3 0 0 0-2 3v2a3 3 0 0 0 2 3v1a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3v-1a3 3 0 0 0 2-3v-2a3 3 0 0 0-2-3V6a3 3 0 0 0-3-3zM12 3v18",
  flower: "M12 22V12M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4zm0 0a4 4 0 1 0 4-4 4 4 0 0 0-4 4z",
  kidney: "M8 4c-3 0-5 3-5 8s2 8 5 8c2 0 3-2 3-4V8c0-2-1-4-3-4zm8 0c3 0 5 3 5 8s-2 8-5 8c-2 0-3-2-3-4V8c0-2 1-4 3-4z",
  ear: "M6 10a6 6 0 0 1 12 0c0 4-3 4-3 7a3 3 0 0 1-6 0M9 10a3 3 0 0 1 6 0",
  eye: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
};

type P = { size?: number; width?: number; style?: React.CSSProperties; stroke?: string };
const base = ({ size = 20, width = 2, stroke = "currentColor", style }: P) => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke, strokeWidth: width,
  strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true, style,
});

export const IconPath = ({ d, ...p }: P & { d: string }) => <svg {...base(p)}><path d={d} /></svg>;
export const ArrowIcon = (p: P) => <svg {...base({ size: 18, width: 2.4, ...p })}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
export const BackIcon = (p: P) => <svg {...base({ size: 20, width: 2.4, ...p })}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>;
export const SearchIcon = (p: P) => <svg {...base({ size: 20, width: 2.4, ...p })}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>;
export const PhoneIcon = (p: P) => <svg {...base({ size: 20, width: 2.2, ...p })}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" /></svg>;
export const UserIcon = (p: P) => <svg {...base({ size: 16, width: 2.2, ...p })}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>;
export const HomeIcon = (p: P) => <svg {...base({ size: 22, width: 2.1, ...p })}><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></svg>;
export const CalendarIcon = (p: P) => <svg {...base({ size: 22, width: 2.1, ...p })}><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4M8 15h3" /></svg>;
export const DocIcon = (p: P) => <svg {...base(p)}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></svg>;
export const FlaskIcon = (p: P) => <svg {...base(p)}><path d="M9 3h6M10 3v6.5L4.5 19a2 2 0 0 0 1.8 3h11.4a2 2 0 0 0 1.8-3L14 9.5V3M7 16h10" /></svg>;
export const FamilyIcon = (p: P) => <svg {...base(p)}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5M17 7a3 3 0 0 1 0 6M20 20c-.5-2.5-2-4.3-4-5" /></svg>;
export const CalendarSmallIcon = (p: P) => <svg {...base(p)}><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>;
