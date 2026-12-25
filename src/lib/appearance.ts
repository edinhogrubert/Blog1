import type { SiteAppearanceSettings } from '../types/portal';

export const DEFAULT_APPEARANCE_SETTINGS: SiteAppearanceSettings = {
  heroOverlayOpacity: 75,
  heroSideOverlayOpacity: 80,
  heroImageOpacity: 100,
  heroBadgeOpacity: 70,
  headerOpacity: 95,
  mediaOverlayOpacity: 75,
};

const OPACITY_CLASS_MAP: Record<number, string> = {
  0: 'opacity-0',
  5: 'opacity-5',
  10: 'opacity-10',
  15: 'opacity-15',
  20: 'opacity-20',
  25: 'opacity-25',
  30: 'opacity-30',
  35: 'opacity-35',
  40: 'opacity-40',
  45: 'opacity-45',
  50: 'opacity-50',
  55: 'opacity-55',
  60: 'opacity-60',
  65: 'opacity-65',
  70: 'opacity-70',
  75: 'opacity-75',
  80: 'opacity-80',
  85: 'opacity-85',
  90: 'opacity-90',
  95: 'opacity-95',
  100: 'opacity-100',
};

const HEADER_BG_CLASS_MAP: Record<number, string> = {
  50: 'bg-white/50',
  55: 'bg-white/55',
  60: 'bg-white/60',
  65: 'bg-white/65',
  70: 'bg-white/70',
  75: 'bg-white/75',
  80: 'bg-white/80',
  85: 'bg-white/85',
  90: 'bg-white/90',
  95: 'bg-white/95',
  100: 'bg-white',
};

const HERO_BADGE_BG_CLASS_MAP: Record<number, string> = {
  0: 'bg-transparent',
  10: 'bg-[#0C4A6E]/10',
  20: 'bg-[#0C4A6E]/20',
  30: 'bg-[#0C4A6E]/30',
  40: 'bg-[#0C4A6E]/40',
  50: 'bg-[#0C4A6E]/50',
  60: 'bg-[#0C4A6E]/60',
  70: 'bg-[#0C4A6E]/70',
  80: 'bg-[#0C4A6E]/80',
  90: 'bg-[#0C4A6E]/90',
  100: 'bg-[#0C4A6E]',
};

function snapToStep(value: number, min: number, max: number, step: number): number {
  const clamped = Math.min(max, Math.max(min, Math.round(value)));
  return Math.round(clamped / step) * step;
}

export function clampAppearanceSettings(
  input?: Partial<SiteAppearanceSettings> | null
): SiteAppearanceSettings {
  return {
    heroOverlayOpacity: snapToStep(
      input?.heroOverlayOpacity ?? DEFAULT_APPEARANCE_SETTINGS.heroOverlayOpacity,
      0,
      100,
      5
    ),
    heroSideOverlayOpacity: snapToStep(
      input?.heroSideOverlayOpacity ?? DEFAULT_APPEARANCE_SETTINGS.heroSideOverlayOpacity,
      0,
      100,
      5
    ),
    heroImageOpacity: snapToStep(
      input?.heroImageOpacity ?? DEFAULT_APPEARANCE_SETTINGS.heroImageOpacity,
      20,
      100,
      5
    ),
    heroBadgeOpacity: snapToStep(
      input?.heroBadgeOpacity ?? DEFAULT_APPEARANCE_SETTINGS.heroBadgeOpacity,
      0,
      100,
      10
    ),
    headerOpacity: snapToStep(
      input?.headerOpacity ?? DEFAULT_APPEARANCE_SETTINGS.headerOpacity,
      50,
      100,
      5
    ),
    mediaOverlayOpacity: snapToStep(
      input?.mediaOverlayOpacity ?? DEFAULT_APPEARANCE_SETTINGS.mediaOverlayOpacity,
      0,
      100,
      5
    ),
  };
}

export function getOpacityClass(percent: number): string {
  const snapped = snapToStep(percent, 0, 100, 5);
  return OPACITY_CLASS_MAP[snapped] ?? 'opacity-100';
}

export function getHeaderBgClass(percent: number): string {
  const snapped = snapToStep(percent, 50, 100, 5);
  return HEADER_BG_CLASS_MAP[snapped] ?? 'bg-white/95';
}

export function getHeroBadgeBgClass(percent: number): string {
  const snapped = snapToStep(percent, 0, 100, 10);
  return HERO_BADGE_BG_CLASS_MAP[snapped] ?? 'bg-[#0C4A6E]/70';
}
