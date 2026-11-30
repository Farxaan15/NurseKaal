/**
 * NurseKaal Design System: "Bedside Monitor"
 *
 * Built for people who check their rota half-awake, mid-shift, one-handed.
 *
 *  1. Shift colour is a language. Day, Night, Off and Leave each own one hue.
 *     Always show the shift code or name too, so colour is never the only cue.
 *  2. Coral means "today". It marks the current date and the next shift.
 *  3. Deep monitor teal is reserved for the one most important card on a screen.
 *  4. Large touch targets, readable text and high contrast come first.
 */
import {StyleSheet} from 'react-native';

// =====================================================================
// 1. COLOUR TOKENS
// =====================================================================

export const C = {
  // Brand: surgical scrub teal
  primary: '#0B766E',
  primaryDark: '#07564F',
  primaryLight: '#DCF2ED',
  primaryBorder: '#B5E0D6',
  accent: '#4FD8B8',

  // Heartbeat accent: "today" and "next shift"
  pulse: '#E5484D',
  pulseText: '#B4232F',
  pulseLight: '#FFE9EA',

  // Application surfaces: cool clinical white
  background: '#F1F7F6',
  card: '#FFFFFF',
  surface: '#E8F2F0',
  surfaceSoft: '#F6FAF9',
  dark: '#0A3940',
  darkRaised: '#13505A',
  darkBorder: '#1F5F68',
  overlay: 'rgba(6, 35, 40, 0.55)',

  // Typography
  text: '#102F35',
  muted: '#47636A',
  subtle: '#547077',
  white: '#FFFFFF',

  // Text on dark surfaces
  onDark: '#FFFFFF',
  onDarkMuted: '#C3E0DE',
  onDarkAccent: '#7CE8CC',

  // Borders
  border: '#DCE9E7',
  borderStrong: '#B5CDC9',
  inputBorder: '#6F928E',

  // Day shift: sunrise amber
  day: '#FFEFC4',
  dayText: '#764800',
  dayBorder: '#F3D37A',
  daySolid: '#F5B326',
  dayOnSolid: '#3A2400',

  // Night shift: moonlight indigo
  night: '#E8E6FC',
  nightText: '#43389E',
  nightBorder: '#C9C3F4',
  nightSolid: '#5348B5',
  nightOnSolid: '#FFFFFF',

  // Off duty: recovery green
  off: '#DFF3E3',
  offText: '#1E6637',
  offBorder: '#B4DFBF',
  offSolid: '#227743',
  offOnSolid: '#FFFFFF',

  // Leave: orchid
  leave: '#FBE5F1',
  leaveText: '#8E2A61',
  leaveBorder: '#EFBDD9',
  leaveSolid: '#AD3A77',
  leaveOnSolid: '#FFFFFF',

  // Unknown or unassigned: slate
  unknown: '#E9EEF2',
  unknownText: '#455A69',
  unknownBorder: '#CAD6DE',
  unknownSolid: '#566B7A',
  unknownOnSolid: '#FFFFFF',

  // Feedback
  warning: '#FFF2E2',
  warningText: '#8A4700',
  warningBorder: '#F2D2A9',
  warningStripe: '#E08A1E',

  danger: '#B42336',
  dangerLight: '#FDECEE',
  dangerBorder: '#F3C5CC',

  success: '#177246',
  successLight: '#E4F5EC',
  successBorder: '#B9E2CB',

  info: '#175E9C',
  infoLight: '#E7F2FC',
  infoBorder: '#BDDAF3',
};

// =====================================================================
// 2. DESIGN TOKENS
// =====================================================================

export const SPACE = {xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32};

// Radius follows hierarchy: the bigger the surface, the softer the corner.
export const RADIUS = {sm: 10, md: 14, lg: 16, xl: 20, xxl: 26, pill: 999};

// iOS reads the shadow* props. Android reads elevation (and shadowColor on API 28+).
const makeShadow = (elevation = 2, opacity = 0.07, radius = 12, y = 4, color = '#0A3940') => ({
  elevation,
  shadowColor: color,
  shadowOffset: {width: 0, height: y},
  shadowOpacity: opacity,
  shadowRadius: radius,
});

export const SHADOW = {
  none: makeShadow(0, 0, 0, 0),
  soft: makeShadow(1, 0.05, 6, 2),
  card: makeShadow(2, 0.07, 14, 5),
  raised: makeShadow(5, 0.14, 16, 7),
  hero: makeShadow(7, 0.24, 20, 10),
  button: makeShadow(3, 0.24, 10, 5, '#07564F'),
};

// Single source of truth for rendering any shift.
export const SHIFT = {
  day: {label: 'Day', bg: C.day, text: C.dayText, border: C.dayBorder, solid: C.daySolid, onSolid: C.dayOnSolid},
  night: {label: 'Night', bg: C.night, text: C.nightText, border: C.nightBorder, solid: C.nightSolid, onSolid: C.nightOnSolid},
  off: {label: 'Off', bg: C.off, text: C.offText, border: C.offBorder, solid: C.offSolid, onSolid: C.offOnSolid},
  leave: {label: 'Leave', bg: C.leave, text: C.leaveText, border: C.leaveBorder, solid: C.leaveSolid, onSolid: C.leaveOnSolid},
  unknown: {label: 'Unknown', bg: C.unknown, text: C.unknownText, border: C.unknownBorder, solid: C.unknownSolid, onSolid: C.unknownOnSolid},
};

// Optional: for react-native-linear-gradient or expo-linear-gradient.
// Nothing in S depends on a gradient library.
export const GRADIENT = {
  hero: ['#0A3940', '#0D5456', '#0B6B63'],
  primary: ['#0E857A', '#07645C'],
  day: ['#FFF4D3', '#FFE5A3'],
  night: ['#2E2A6E', '#5348B5'],
};

// Group member avatars: muted on purpose so they are not mistaken for shift colours.
// All are dark enough for white initials.
export const AVATAR_COLORS = ['#0B766E', '#175E9C', '#334E68', '#0E6E83', '#5A5F73', '#6D5A52'];

export const avatarColor = (name = '') => {
  let total = 0;
  for (let i = 0; i < name.length; i += 1) {
    total += name.charCodeAt(i);
  }
  return AVATAR_COLORS[total % AVATAR_COLORS.length];
};

// =====================================================================
// 3. STYLES
// =====================================================================

export const S = StyleSheet.create({
  // ==========================================
  // APPLICATION FOUNDATION
  // ==========================================

  screen: {
    flex: 1,
    backgroundColor: C.background,
  },

  content: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 32,
    gap: 14,
  },

  loading: {
    flex: 1,
    backgroundColor: C.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    padding: 24,
  },

  // ==========================================
  // BRAND HEADER
  // ==========================================

  header: {
    backgroundColor: C.background,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 0,
    borderBottomColor: C.border,
  },

  brand: {
    fontSize: 27,
    fontWeight: '900',
    letterSpacing: -1,
    color: C.primaryDark,
  },

  tagline: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: C.muted,
    marginTop: 1,
  },

  localBadge: {
    backgroundColor: C.card,
    color: C.primaryDark,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.primaryBorder,
    overflow: 'hidden',
  },

  // ==========================================
  // TYPOGRAPHY
  // ==========================================

  heading: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.7,
    lineHeight: 35,
    color: C.text,
  },

  title: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
    lineHeight: 25,
    color: C.text,
  },

  label: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.1,
    lineHeight: 21,
    color: C.text,
  },

  muted: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '400',
    color: C.muted,
  },

  big: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.9,
    lineHeight: 36,
    color: C.primaryDark,
    fontVariant: ['tabular-nums'],
  },

  whiteText: {
    color: C.white,
  },

  // ==========================================
  // CARDS
  // ==========================================

  card: {
    backgroundColor: C.card,
    borderRadius: RADIUS.xl,
    borderCurve: 'continuous',
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: C.border,
    ...SHADOW.card,
  },

  privacyCard: {
    backgroundColor: C.successLight,
    borderColor: C.successBorder,
    ...SHADOW.none,
  },

  warningCard: {
    backgroundColor: C.warning,
    paddingHorizontal: 15,
    paddingVertical: 14,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.warningBorder,
    borderLeftWidth: 5,
    borderLeftColor: C.warningStripe,
    ...SHADOW.none,
  },

  warningText: {
    color: C.warningText,
    fontSize: 13.5,
    fontWeight: '600',
    lineHeight: 21,
  },

  // ==========================================
  // INPUT FIELDS
  // ==========================================

  field: {
    marginBottom: 6,
    gap: 7,
  },

  input: {
    minHeight: 52,
    backgroundColor: C.card,
    borderWidth: 1.5,
    borderColor: C.inputBorder,
    borderRadius: RADIUS.md,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: C.text,
    fontSize: 16,
    fontWeight: '500',
    textAlignVertical: 'center',
  },

  // ==========================================
  // PRIMARY & SECONDARY BUTTONS
  // ==========================================

  button: {
    minHeight: 52,
    backgroundColor: C.primary,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
    ...SHADOW.button,
  },

  buttonText: {
    color: C.white,
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: 0.1,
    lineHeight: 21,
    textAlign: 'center',
  },

  buttonSecondary: {
    backgroundColor: C.primaryLight,
    borderWidth: 1,
    borderColor: C.primaryBorder,
    ...SHADOW.none,
  },

  buttonDanger: {
    backgroundColor: C.dangerLight,
    borderWidth: 1,
    borderColor: C.dangerBorder,
    ...SHADOW.none,
  },

  buttonDisabled: {
    opacity: 0.45,
    ...SHADOW.none,
  },

  // ==========================================
  // SIGNATURE DASHBOARD HERO
  // ==========================================

  hero: {
    backgroundColor: C.dark,
    paddingHorizontal: 20,
    paddingVertical: 20,
    borderRadius: RADIUS.xxl,
    borderCurve: 'continuous',
    gap: 9,
    borderWidth: 1,
    borderColor: C.darkBorder,
    ...SHADOW.hero,
  },

  heroLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    color: C.onDarkAccent,
    lineHeight: 18,
  },

  heroTitle: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.9,
    lineHeight: 37,
    color: C.onDark,
  },

  heroText: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 21,
    color: C.onDarkMuted,
  },

  countdown: {
    color: C.onDarkAccent,
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.8,
    lineHeight: 42,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },

  // ==========================================
  // FLEX LAYOUT HELPERS
  // ==========================================

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },

  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  // ==========================================
  // STATISTICS
  // ==========================================

  stat: {
    flex: 1,
    minHeight: 78,
    backgroundColor: C.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 11,
    justifyContent: 'center',
    gap: 3,
    ...SHADOW.soft,
  },

  statValue: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.8,
    lineHeight: 32,
    color: C.primaryDark,
    fontVariant: ['tabular-nums'],
  },

  // ==========================================
  // MONTHLY CALENDAR
  // ==========================================

  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -2,
    marginTop: 4,
  },

  weekday: {
    width: '14.2857%',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.2,
    color: C.muted,
    textAlign: 'center',
    paddingTop: 6,
    paddingBottom: 9,
  },

  emptyCell: {
    width: '14.2857%',
    height: 64,
  },

  cellContainer: {
    width: '14.2857%',
    padding: 2,
  },

  cell: {
    height: 60,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 1,
  },

  day: {
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 19,
    color: C.text,
    fontVariant: ['tabular-nums'],
  },

  code: {
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.1,
    lineHeight: 14,
    color: C.text,
    textAlign: 'center',
    maxWidth: '96%',
  },

  selectedCell: {
    borderWidth: 2.5,
    ...SHADOW.raised,
  },

  normalCell: {
    borderWidth: 1,
    ...SHADOW.none,
  },

  // ==========================================
  // SHIFT SELECTION CHIPS
  // ==========================================

  chip: {
    minWidth: 52,
    minHeight: 48,
    backgroundColor: C.card,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: C.borderStrong,
    paddingHorizontal: 15,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  chipActive: {
    backgroundColor: C.primary,
    borderColor: C.primary,
    ...SHADOW.button,
  },

  chipText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.1,
    color: C.text,
    textAlign: 'center',
  },

  // ==========================================
  // ROSTER MONTH SELECTOR
  // ==========================================

  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 6,
    marginVertical: 4,
  },

  monthButton: {
    width: '23%',
    minHeight: 48,
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },

  monthButtonActive: {
    backgroundColor: C.primary,
    borderColor: C.primary,
    ...SHADOW.button,
  },

  // ==========================================
  // EXTRACTION PROCESSING
  // ==========================================

  processing: {
    paddingHorizontal: 20,
    paddingVertical: 28,
    backgroundColor: C.primaryLight,
    borderWidth: 1.5,
    borderColor: C.accent,
    borderStyle: 'dashed',
    borderRadius: RADIUS.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },

  // ==========================================
  // BOTTOM NAVIGATION
  // ==========================================

  navigation: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 8,
    backgroundColor: C.card,
    borderTopWidth: 1,
    borderTopColor: C.border,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    ...makeShadow(12, 0.08, 14, -4),
  },

  navItem: {
    flex: 1,
    minHeight: 58,
    marginHorizontal: 2,
    paddingVertical: 7,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.lg,
    gap: 3,
  },

  navActive: {
    backgroundColor: C.primaryLight,
  },

  navText: {
    fontSize: 11.5,
    fontWeight: '600',
    letterSpacing: 0.1,
    lineHeight: 15,
    color: C.muted,
  },

  activeNavText: {
    color: C.primaryDark,
    fontWeight: '800',
  },

  // ==========================================
  // PREMIUM CALENDAR: HERO
  // ==========================================

  calendarHero: {
    backgroundColor: C.dark,
    borderRadius: RADIUS.xxl,
    borderCurve: 'continuous',
    padding: 18,
    gap: 11,
    borderWidth: 1,
    borderColor: C.darkBorder,
    ...SHADOW.hero,
  },

  calendarHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },

  calendarHeroIcon: {
    width: 58,
    height: 58,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },

  calendarHeroTitle: {
    fontSize: 23,
    fontWeight: '800',
    color: C.onDark,
    letterSpacing: -0.5,
    lineHeight: 30,
  },

  calendarHeroCountdown: {
    fontSize: 15,
    fontWeight: '700',
    color: C.onDarkAccent,
    fontVariant: ['tabular-nums'],
    lineHeight: 23,
  },

  // ==========================================
  // PREMIUM CALENDAR: MONTHLY STATISTICS
  // ==========================================

  calendarStatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },

  calendarStatCard: {
    width: '48.5%',
    backgroundColor: C.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    padding: 13,
    gap: 6,
    ...SHADOW.soft,
  },

  calendarStatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  calendarStatIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  calendarStatLabel: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: C.muted,
  },

  calendarStatNumber: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.9,
    lineHeight: 36,
    fontVariant: ['tabular-nums'],
  },

  // ==========================================
  // PREMIUM CALENDAR: MONTH AND GRID
  // ==========================================

  calendarMonthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 6,
    paddingTop: 4,
  },

  calendarArrow: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: C.primaryLight,
    borderWidth: 1,
    borderColor: C.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },

  calendarMonthTitle: {
    color: C.text,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
    textAlign: 'center',
  },

  calendarYear: {
    color: C.muted,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },

  calendarCoverage: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: C.primaryLight,
    borderRadius: RADIUS.pill,
    paddingVertical: 9,
    paddingHorizontal: 14,
  },

  calendarCoverageText: {
    color: C.primaryDark,
    fontSize: 13,
    fontWeight: '700',
  },

  calendarHint: {
    color: C.muted,
    fontSize: 12.5,
    lineHeight: 19,
    paddingHorizontal: 4,
  },

  calendarDetailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  calendarDetailIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },

  calendarDetailTime: {
    flex: 1,
    padding: 13,
    gap: 5,
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.border,
  },

  calendarRestCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 14,
    borderRadius: RADIUS.lg,
    backgroundColor: C.off,
    borderWidth: 1,
    borderColor: C.offBorder,
  },

  calendarEditChip: {
    minWidth: 52,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },

  calendarEditChipText: {
    fontSize: 13.5,
    fontWeight: '900',
  },

  calendarCardPremium: {
    padding: 8,
    gap: 12,
    borderRadius: 24,
  },

  calendarGridPremium: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -2,
  },

  calendarWeekday: {
    width: '14.285%',
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '800',
    color: C.muted,
    paddingBottom: 11,
    paddingTop: 4,
  },

  calendarCellWrapper: {
    width: '14.285%',
    padding: 2,
  },

  calendarBlank: {
    width: '14.285%',
    height: 68,
  },

  calendarCellPremium: {
    width: '100%',
    height: 64,
    borderRadius: 12,
    borderWidth: 1,
    paddingTop: 5,
    paddingHorizontal: 3,
    paddingBottom: 4,
    justifyContent: 'space-between',
  },

  calendarCellTop: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  calendarDayNumber: {
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },

  calendarCodeContainer: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },

  calendarShiftCode: {
    width: '100%',
    fontSize: 19,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -0.5,
    includeFontPadding: false,
  },

  // Today: coral ring
  calendarTodayCell: {
    borderColor: C.pulse,
    borderWidth: 2.5,
  },

  // Next shift: teal ring, paired with the coral dot below
  calendarNextCell: {
    borderColor: C.primary,
    borderWidth: 2,
  },

  // Selected: ink ring that lifts off the grid
  calendarSelectedCell: {
    borderColor: C.text,
    borderWidth: 2.5,
    ...SHADOW.raised,
  },

  calendarNextDot: {
    position: 'absolute',
    right: 3,
    bottom: 3,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: C.white,
    backgroundColor: C.pulse,
  },

  calendarLegend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 14,
    rowGap: 10,
    paddingTop: 12,
    paddingHorizontal: 6,
    paddingBottom: 4,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },

  calendarLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  calendarLegendDot: {
    width: 14,
    height: 14,
    borderRadius: 5,
    borderWidth: 0,
  },

  calendarLegendLabel: {
    color: C.muted,
    fontSize: 12.5,
    fontWeight: '700',
  },

  calendarWeekend: {
    color: C.primary,
  },

  // ==========================================
  // REUSABLE STYLES
  // ==========================================

  flexOne: {
    flex: 1,
  },

  calendarCodeLong: {
    fontSize: 13.5,
  },

  calendarCodeShort: {
    fontSize: 19,
  },

  calendarRestText: {
    flex: 1,
    color: C.offText,
    fontWeight: '600',
    lineHeight: 21,
  },

  calendarChipActive: {
    borderWidth: 2.5,
  },

  calendarChipInactive: {
    borderWidth: 1,
  },

  // ==========================================
  // WAKE-UP ALARM SETTINGS
  // ==========================================

  wakeAlarmHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  wakeAlarmIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: C.night,
    borderWidth: 1,
    borderColor: C.nightBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },

  wakeAlarmInfo: {
    backgroundColor: C.infoLight,
    borderWidth: 1,
    borderColor: C.infoBorder,
    borderRadius: RADIUS.md,
    padding: 13,
  },

  wakeAlarmInfoText: {
    fontSize: 13.5,
    color: C.info,
    fontWeight: '500',
    lineHeight: 21,
  },

  wakeAlarmFeatureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    gap: 10,
  },

  wakeAlarmValue: {
    fontSize: 14,
    fontWeight: '800',
    color: C.text,
    fontVariant: ['tabular-nums'],
  },

  wakeAlarmHint: {
    fontSize: 12.5,
    color: C.muted,
    lineHeight: 19,
  },

  // ==========================================
  // HOME DASHBOARD
  // ==========================================

  homeHeroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },

  homeHeroIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: C.darkRaised,
    borderWidth: 1,
    borderColor: C.darkBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },

  homeCard: {
    padding: 15,
    gap: 8,
  },

  homeCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },

  homeCardIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: C.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  homeCardTitle: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '800',
    color: C.text,
  },

  homeCardValue: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.6,
    lineHeight: 33,
    color: C.primaryDark,
    fontVariant: ['tabular-nums'],
  },

  homeActions: {
    gap: 8,
  },

  // =====================================================================
  // NEW STYLES
  // Everything below is additive. Apply these in your screens to use them.
  // =====================================================================

  // ---------- Button text variants and outline ----------

  buttonSecondaryText: {
    color: C.primaryDark,
  },

  buttonDangerText: {
    color: C.danger,
  },

  buttonOutline: {
    backgroundColor: C.card,
    borderWidth: 1.5,
    borderColor: C.primary,
    ...SHADOW.none,
  },

  // ---------- Form states ----------

  inputFocused: {
    borderColor: C.primary,
    borderWidth: 2,
  },

  inputError: {
    borderColor: C.danger,
    borderWidth: 2,
    backgroundColor: C.dangerLight,
  },

  errorText: {
    color: C.danger,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 19,
  },

  // ---------- Section headers ----------

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 4,
  },

  sectionTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: C.text,
  },

  sectionAction: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },

  sectionActionText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: C.primary,
  },

  // ---------- Hero extras ----------

  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 7,
    backgroundColor: C.darkRaised,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },

  heroPillText: {
    color: C.onDark,
    fontSize: 12.5,
    fontWeight: '700',
  },

  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: C.accent,
  },

  heroDivider: {
    height: 1,
    backgroundColor: C.darkBorder,
    marginVertical: 5,
  },

  heroStatRow: {
    flexDirection: 'row',
    gap: 8,
  },

  heroStat: {
    flex: 1,
    backgroundColor: C.darkRaised,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    paddingHorizontal: 10,
    gap: 2,
  },

  heroStatValue: {
    color: C.onDark,
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },

  heroStatLabel: {
    color: C.onDarkMuted,
    fontSize: 11.5,
    fontWeight: '600',
  },

  // ---------- Shift list ("chart tab" rows) ----------

  shiftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 72,
    backgroundColor: C.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    paddingVertical: 12,
    paddingRight: 12,
    paddingLeft: 10,
    ...SHADOW.soft,
  },

  // Set backgroundColor from SHIFT[type].solid
  shiftRowStripe: {
    width: 6,
    alignSelf: 'stretch',
    borderRadius: 3,
  },

  shiftRowBody: {
    flex: 1,
    gap: 3,
  },

  shiftRowTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: C.text,
  },

  shiftRowTime: {
    fontSize: 13,
    fontWeight: '600',
    color: C.muted,
    fontVariant: ['tabular-nums'],
  },

  // Set backgroundColor and borderColor from SHIFT[type]
  shiftBadge: {
    minWidth: 40,
    alignItems: 'center',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },

  shiftBadgeText: {
    fontSize: 12.5,
    fontWeight: '900',
  },

  // ---------- Groups ----------

  groupCard: {
    backgroundColor: C.card,
    borderRadius: RADIUS.xl,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: C.border,
    padding: 15,
    gap: 12,
    ...SHADOW.card,
  },

  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  groupAvatar: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  groupAvatarText: {
    color: C.white,
    fontSize: 18,
    fontWeight: '800',
  },

  groupName: {
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.2,
    color: C.text,
  },

  groupMeta: {
    fontSize: 13,
    fontWeight: '500',
    color: C.muted,
    marginTop: 2,
  },

  groupFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },

  avatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 8,
  },

  // Set backgroundColor with avatarColor(member.name)
  avatarSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginLeft: -8,
    borderWidth: 2,
    borderColor: C.card,
    alignItems: 'center',
    justifyContent: 'center',
  },

  avatarSmallText: {
    color: C.white,
    fontSize: 12,
    fontWeight: '800',
  },

  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },

  memberAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },

  memberInfo: {
    flex: 1,
    gap: 2,
  },

  memberName: {
    fontSize: 15,
    fontWeight: '700',
    color: C.text,
  },

  memberMeta: {
    fontSize: 12.5,
    color: C.muted,
  },

  onShiftDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: C.card,
    backgroundColor: C.success,
  },

  roleBadge: {
    backgroundColor: C.surface,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },

  roleBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: C.primaryDark,
  },

  inviteCodeBox: {
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.primaryLight,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    borderColor: C.primary,
    borderStyle: 'dashed',
    padding: 16,
  },

  inviteCode: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 5,
    color: C.primaryDark,
    fontVariant: ['tabular-nums'],
  },

  unreadBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: C.pulseText,
    alignItems: 'center',
    justifyContent: 'center',
  },

  unreadBadgeText: {
    color: C.white,
    fontSize: 11.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },

  // ---------- Segmented control (e.g. My shifts / Team) ----------

  segmented: {
    flexDirection: 'row',
    gap: 4,
    backgroundColor: C.surface,
    borderRadius: RADIUS.lg,
    padding: 4,
  },

  segment: {
    flex: 1,
    minHeight: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },

  segmentActive: {
    backgroundColor: C.card,
    ...SHADOW.soft,
  },

  segmentText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: C.muted,
  },

  segmentTextActive: {
    color: C.primaryDark,
    fontWeight: '800',
  },

  // ---------- Feedback cards ----------

  successCard: {
    backgroundColor: C.successLight,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.successBorder,
    padding: 14,
  },

  successText: {
    color: C.success,
    fontSize: 13.5,
    fontWeight: '600',
    lineHeight: 21,
  },

  infoCard: {
    backgroundColor: C.infoLight,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.infoBorder,
    padding: 14,
  },

  infoText: {
    color: C.info,
    fontSize: 13.5,
    fontWeight: '600',
    lineHeight: 21,
  },

  dangerCard: {
    backgroundColor: C.dangerLight,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.dangerBorder,
    padding: 14,
  },

  dangerText: {
    color: C.danger,
    fontSize: 13.5,
    fontWeight: '600',
    lineHeight: 21,
  },

  // ---------- Empty state ----------

  emptyState: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 34,
    paddingHorizontal: 24,
    backgroundColor: C.card,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: C.borderStrong,
    borderStyle: 'dashed',
  },

  emptyStateIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: C.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  emptyStateTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: C.text,
    textAlign: 'center',
  },

  emptyStateText: {
    fontSize: 14,
    lineHeight: 21,
    color: C.muted,
    textAlign: 'center',
  },

  // ---------- Bottom sheet and floating action button ----------

  sheetBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: C.overlay,
  },

  sheet: {
    backgroundColor: C.card,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    gap: 14,
  },

  sheetHandle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: C.borderStrong,
    marginBottom: 4,
  },

  fab: {
    position: 'absolute',
    right: 18,
    bottom: 18,
    width: 60,
    height: 60,
    borderRadius: 22,
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.raised,
  },
});
