// Tiki-Techa's own icon set: solid shapes on a 20px grid, drawn for this project.
const PATHS = {
  club: "M10 1 2 4v6c0 4.6 3.2 7.6 8 9 4.8-1.4 8-4.4 8-9V4l-8-3Zm0 4.2 1.5 3.1 3.4.5-2.5 2.3.6 3.4-3-1.6-3 1.6.6-3.4-2.5-2.3 3.4-.5L10 5.2Z",
  squad: "M6.8 1.5 1 4.2 2.6 9l2.4-.7V18.5h10V8.3l2.4.7L19 4.2l-5.8-2.7a3.3 3.3 0 0 1-6.4 0Z",
  league: "M1 12h5.4v7H1v-7Zm6.3-10h5.4v17H7.3V2Zm6.3 6H19v11h-5.4V8Z",
  fixtures: "M1 3h18v4H1V3Zm0 5.6h5V13H1V8.600Zm6.5 0h5V13h-5V8.600Zm6.5 0h5V13h-5V8.600ZM1 14.500h5V18H1v-3.500Zm6.5 0h5V18h-5v-3.500Z",
  play: "M4 1.800v16.400L18 10 4 1.800Z",
  market: "M1 5.500h11V2l7 5.2-7 5V9H1V5.500Zm18 9H8V18l-7-5.200L4.5 10l3.5 1.200h11v3.300Z",
  history: "M3 1h14v18l-3.5-2.300L10 19l-3.5-2.300L3 19V1Zm3 4v2h8V5H6Zm0 4.500v2h5.500v-2H6Z",
  scout: "M8.5 1a7.5 7.5 0 1 0 4.3 13.700l4.1 4.2 2.1-2.1-4.2-4.100A7.5 7.5 0 0 0 8.5 1Zm0 3a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Z",
  settings: "M1 4h9.200a3 3 0 0 1 5.6 0H19v2.500h-3.200a3 3 0 0 1-5.6 0H1V4Zm0 9.500h3.200a3 3 0 0 1 5.6 0H19V16H9.800a3 3 0 0 1-5.6 0H1v-2.500Z",
  more: "M1 3.500h18v3H1v-3Zm0 5h18v3H1v-3Zm0 5h18v3H1v-3Z",
  sun: "M10 5.500a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9ZM9 0h2v3.500H9V0Zm0 16.500h2V20H9v-3.500ZM0 9h3.500v2H0V9Zm16.5 0H20v2h-3.500V9Z",
  moon: "M12.5 1.200A9 9 0 1 0 19 12.8 7.6 7.6 0 0 1 12.5 1.200Z",
  left: "M13.5 2 5 10l8.5 8 1.9-2L9 10l6.4-6-1.9-2Z",
  right: "M6.5 2 15 10l-8.5 8-1.9-2L11 10 4.6 4l1.9-2Z",
  up: "M10 5 17 14H3l7-9Z",
  down: "M10 15 3 6h14l-7 9Z",
  check: "m7.6 16.8-6-6.1 2.3-2.3 3.7 3.8 8.5-9 2.3 2.300L7.6 16.800Z",
  close: "m4 2 6 6 6-6 2 2-6 6 6 6-2 2-6-6-6 6-2-2 6-6-6-6 2-2Z",
  ball: "M10 .8a9.2 9.2 0 1 0 0 18.4A9.2 9.2 0 0 0 10 .8ZM10.00 6.50L13.33 8.92L12.06 12.83L7.94 12.83L6.67 8.92ZM10.00 3.40L12.40 2.16L7.60 2.16ZM16.28 7.96L18.20 9.86L16.72 5.30ZM13.88 15.34L12.67 17.75L16.55 14.93ZM6.12 15.34L3.45 14.93L7.33 17.75ZM3.72 7.96L3.28 5.30L1.80 9.86Z",
  flame: "M11 .8c.6 3.400-4.900 5.500-6.500 9.600C3 14.600 5.700 19.200 10 19.200s7.300-4.200 6.200-8.500c-.5-2-1.700-3.300-2.300-4.900-.9 1-1.300 1.900-1.400 3C11.300 6.800 12.300 3.500 11 .8Z",
} as const;

export type IconName = keyof typeof PATHS;

export default function Icon({ name, size = 18, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} fill="currentColor" fillRule="evenodd" className={`shrink-0 ${className}`} aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
