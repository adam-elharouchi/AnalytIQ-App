/**
 * The design system's values. The only file allowed to hold a raw colour,
 * size or duration — every component reads from here.
 *
 * Source of truth: docs/APP_DESIGN.md §5 in adam-elharouchi/AnalytIQ
 * (decision D-056). Contrast ratios are measured against `bg` / `surface`.
 */
import { Platform } from 'react-native';

export const color = {
  bg: '#111827', // page
  surface: '#1a2235', // lists, inputs, tab bar
  card: '#1f283a', // solid card
  windowGlass: 'rgba(34,44,62,0.72)', // the signature window, over blur
  windowSolid: 'rgba(31,40,58,0.94)', // a window holding a form: legible first
  windowBar: 'rgba(100,116,139,0.28)',
  border: 'rgba(255,255,255,0.10)',
  borderStrong: 'rgba(226,232,240,0.18)',
  text: '#f0f4ff', // 16.1:1 on bg
  text2: '#929baf', // 6.0:1 on bg, 5.7:1 on surface
  brand: '#2569f4', // fills only — 3.7:1 as text, which fails AA
  brandPressed: '#1d5ad4',
  brandText: '#5b8cff', // brand as text or icon: 5.6:1 bg, 5.0:1 surface
  brandTint: 'rgba(37,105,244,0.14)',
  white: '#ffffff',
  success: '#10b981', // 7.0:1
  warning: '#f59e0b', // 8.3:1
  danger: '#f87171', // 6.4:1
  dotRed: '#ef4444',
  dotYellow: '#f59e0b',
  dotGreen: '#10b981',
  codeComment: '#929baf',
  codeKeyword: '#a78bfa',
  codeNumber: '#fbbf24',
  codeString: '#6ee7b7',
} as const;

export const font = {
  body: Platform.select({ ios: 'System', default: 'sans-serif' }),
  mono: Platform.select({ ios: 'Menlo', default: 'monospace' }),
} as const;

export const size = {
  xs: 12,
  sm: 14,
  base: 16,
  lg: 18,
  xl: 21,
  '2xl': 28,
  '3xl': 34,
  display: 40,
} as const;

export const weight = {
  regular: '400',
  semibold: '600',
  heavy: '800',
} as const;

export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  12: 48,
} as const;

export const radius = { sm: 6, md: 10, lg: 14, xl: 20, pill: 999 } as const;

/** Tap targets. 44pt is Apple's floor; buttons sit comfortably above it. */
export const touch = { min: 44, button: 52, field: 50 } as const;

export const elevation = {
  window: {
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
} as const;

export const motion = {
  fast: 180,
  base: 300,
  /** The welcome screen's drifting windows, as on the website hero. */
  float: { amplitude: 14, durationsMs: [14000, 17000, 20000] },
} as const;
