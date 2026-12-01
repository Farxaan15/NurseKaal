import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Svg, {Path} from 'react-native-svg';
import {
  AlarmClock,
  CalendarDays,
  ChevronRight,
  Clock,
  Info,
  Moon,
  Sun,
  Upload,
} from 'lucide-react-native';
import {C, S, SHIFT, RADIUS, SHADOW} from '../ui/theme';
import {Card} from '../ui/components';
import {formatDate, formatTime} from '../ui/rosterPresentation';
const {classify} = require('../engine');

// =====================================================================
// DATE HELPERS
// =====================================================================

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// Returns null for missing or unreadable values,
// so "Invalid Date" or 1970 never reaches the screen.
function toDate(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function shortDate(date) {
  return `${WEEKDAYS[date.getDay()].slice(0, 3)} ${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)}`;
}

// "Today" and "Tomorrow" are easier to trust than a bare date at 4 a.m.
function relativeDay(date, now) {
  const days = Math.round((startOfDay(date) - startOfDay(now)) / 86400000);
  if (days === 0) {
    return `Today, ${shortDate(date)}`;
  }
  if (days === 1) {
    return `Tomorrow, ${shortDate(date)}`;
  }
  return shortDate(date);
}

// Time between waking up and starting the shift, e.g. "1 h 30 min".
function preparationTime(alarm, start) {
  if (!alarm || !start) {
    return null;
  }
  const total = Math.round((start.getTime() - alarm.getTime()) / 60000);
  if (total <= 0 || total >= 24 * 60) {
    return null;
  }
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return [hours ? `${hours} h` : '', minutes ? `${minutes} min` : ''].filter(Boolean).join(' ');
}

// =====================================================================
// SMALL COMPONENTS
// =====================================================================

// Decorative heartbeat trace. react-native-svg is already required by lucide.
// The colour defaults to the original accent, so existing uses look the same.
function PulseLine({color = C.accent}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height={34} viewBox="0 0 320 34" preserveAspectRatio="none">
        <Path
          d="M0 18H92l8-5 8 5h16l6 7 9-22 10 29 8-14h18l11-8 11 8H320"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          opacity={0.7}
        />
      </Svg>
    </View>
  );
}

function HeroDetail({icon: Icon, label, value, wide}) {
  return (
    <View style={[styles.detail, wide && styles.detailWide]}>
      <View style={styles.detailHeader}>
        <Icon size={14} color={C.primary} />
        <Text style={styles.detailLabel}>{label}</Text>
      </View>
      <Text style={styles.detailValue} numberOfLines={2}>{value}</Text>
    </View>
  );
}

function AlarmStatus({enabled, hasTime}) {
  const offMessage = hasTime
    ? 'This is a calculated time only. Enable them in Settings.'
    : 'Enable them in Settings.';
  const textStyle = enabled ? S.infoText : S.warningText;
  return (
    <View style={[enabled ? S.infoCard : S.warningCard, styles.status]}>
      <Info size={19} color={enabled ? C.info : C.warningText} />
      <View style={styles.statusBody}>
        <Text style={[textStyle, styles.statusTitle]}>
          {enabled ? 'Automatic roster alarms enabled' : 'Automatic roster alarms are off'}
        </Text>
        <Text style={textStyle}>
          {enabled ? 'Check the alarm schedule in Settings.' : offMessage}
        </Text>
      </View>
    </View>
  );
}

function QuickAction({icon: Icon, title, subtitle, primary, onPress}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={subtitle}
      onPress={onPress}
      style={({pressed}) => [
        styles.action,
        primary && styles.actionPrimary,
        pressed && styles.actionPressed,
      ]}>
      <View style={styles.actionTop}>
        <View style={[styles.actionIcon, primary && styles.actionIconPrimary]}>
          <Icon size={22} color={primary ? C.white : C.primaryDark} />
        </View>
        <ChevronRight size={20} color={primary ? C.white : C.muted} />
      </View>
      <View>
        <Text style={[styles.actionTitle, primary && styles.actionTitlePrimary]}>{title}</Text>
        <Text style={[styles.actionSubtitle, primary && styles.actionSubtitlePrimary]}>
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

// =====================================================================
// HOME SCREEN
// =====================================================================

export default function HomeScreen({
  profile,
  next,
  countdownText,
  navigate,
}) {
  const now = new Date();
  const firstName = String(profile.name || '').trim().split(/\s+/)[0];
  const todayText = `${WEEKDAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]}`;

  const isNight = next ? classify(next.code, profile.codes).kind === 'night' : false;
  const shiftColors = isNight ? SHIFT.night : SHIFT.day;
  const shiftTitle = next ? (isNight ? 'Night duty' : 'Day duty') : 'No upcoming shift';
  const ShiftIcon = next ? (isNight ? Moon : Sun) : CalendarDays;

  const alarmDate = next ? toDate(next.alarm) : null;
  const startDate = next ? toDate(next.start) : null;
  const prepTime = preparationTime(alarmDate, startDate);
  const alarmPassed = alarmDate ? alarmDate.getTime() < now.getTime() : false;

  return (
    <>
      {/* ---------- Greeting ---------- */}
      <View style={styles.greeting}>
        <View style={styles.greetingText}>
          <Text style={styles.today}>{todayText}</Text>
          <Text style={S.heading} accessibilityRole="header">
            {firstName ? `Hello, ${firstName}.` : 'Welcome to NurseKaal.'}
          </Text>
          <Text style={S.muted}>Your working life, organized.</Text>
        </View>

        {firstName ? (
          <View
            style={styles.avatar}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants">
            <Text style={styles.avatarText}>{Array.from(firstName)[0].toUpperCase()}</Text>
          </View>
        ) : null}
      </View>

      {/* ---------- Next shift ---------- */}
      <View style={styles.nextCard}>
        {/* Colour strip: follows the shift type (day or night) */}
        <View
          style={[
            styles.nextStrip,
            {backgroundColor: next ? shiftColors.text : C.primaryBorder},
          ]}
        />

        <View style={styles.nextBody}>
          <View style={styles.nextTop}>
            <Text style={styles.nextCaption}>Next confirmed shift</Text>

            {next && next.code ? (
              <View
                style={[
                  S.shiftBadge,
                  {backgroundColor: shiftColors.bg, borderColor: shiftColors.border},
                ]}
                accessible
                accessibilityLabel={`Shift code ${next.code}`}>
                <Text style={[S.shiftBadgeText, {color: shiftColors.text}]}>{next.code}</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.titleRow}>
            <View
              style={[
                styles.nextIcon,
                next
                  ? {backgroundColor: shiftColors.bg, borderColor: shiftColors.border}
                  : styles.nextIconEmpty,
              ]}>
              <ShiftIcon size={30} color={next ? shiftColors.text : C.primary} strokeWidth={2} />
            </View>

            <Text
              style={styles.heroTitle}
              numberOfLines={2}
              maxFontSizeMultiplier={1.3}
              accessibilityRole="header">
              {shiftTitle}
            </Text>
          </View>

          {next ? (
            <>
              <View style={styles.details}>
                <HeroDetail icon={CalendarDays} label="Date" value={formatDate(next.date)} wide />
                <HeroDetail icon={Clock} label="Starts" value={formatTime(next.start)} />
              </View>

              <View style={styles.countdownPanel}>
                <Text style={styles.countdownCaption}>Time until your shift</Text>
                <Text
                  style={[
                    styles.countdown,
                    String(countdownText).length > 14 && styles.countdownLong,
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                  maxFontSizeMultiplier={1.3}>
                  {countdownText}
                </Text>
              </View>
            </>
          ) : (
            <>
              <Text style={styles.emptyText}>Import a roster or add a shift.</Text>
              <PulseLine color={C.primary} />
            </>
          )}
        </View>
      </View>

      {/* ---------- Wake-up plan ---------- */}
      <Card style={S.homeCard}>
        <View style={S.homeCardHeader}>
          <View style={S.homeCardIcon}>
            <AlarmClock size={21} color={C.primary} />
          </View>
          <Text style={S.homeCardTitle}>Wake-up plan</Text>
        </View>

        {alarmDate ? (
          <>
            <View style={styles.alarmDayRow}>
              <Text style={styles.alarmDay}>{relativeDay(alarmDate, now)}</Text>
              {alarmPassed ? (
                <View style={styles.passedPill}>
                  <Text style={styles.passedText}>Time has passed</Text>
                </View>
              ) : null}
            </View>

            {prepTime ? (
              <>
                <View style={styles.timeline}>
                  <View>
                    <Text style={styles.timeLabel}>Wake up</Text>
                    <Text
                      style={[S.homeCardValue, styles.timelineValue]}
                      maxFontSizeMultiplier={1.2}>
                      {formatTime(next.alarm)}
                    </Text>
                  </View>

                  <View style={styles.track}>
                    <View style={styles.trackDot} />
                    <View style={styles.trackLine} />
                    <View style={[styles.trackDot, styles.trackDotEnd]} />
                  </View>

                  <View style={styles.timeEnd}>
                    <Text style={styles.timeLabel}>Shift starts</Text>
                    <Text
                      style={[S.homeCardValue, styles.timelineValue, styles.startValue]}
                      maxFontSizeMultiplier={1.2}>
                      {formatTime(next.start)}
                    </Text>
                  </View>
                </View>
                <Text style={styles.prepText}>{prepTime} between wake-up and shift start</Text>
              </>
            ) : (
              <Text style={S.homeCardValue}>{formatTime(next.alarm)}</Text>
            )}
          </>
        ) : (
          <>
            <Text style={S.homeCardValue}>Not calculated</Text>
            <Text style={S.muted}>
              {next
                ? 'This shift has no wake-up time yet.'
                : 'Add a shift to see your wake-up time.'}
            </Text>
          </>
        )}

        <AlarmStatus
          enabled={profile.autoRosterAlarms === true}
          hasTime={Boolean(alarmDate)}
        />
      </Card>

      {/* ---------- Quick actions ---------- */}
      {/* Positions stay fixed. The highlight moves to the most useful action. */}
      <View style={styles.actions}>
        <QuickAction
          icon={CalendarDays}
          title="Open calendar"
          subtitle="See your month"
          primary={Boolean(next)}
          onPress={() => navigate('Calendar')}
        />
        <QuickAction
          icon={Upload}
          title="Import a roster"
          subtitle="Add your shifts"
          primary={!next}
          onPress={() => navigate('Import')}
        />
      </View>
    </>
  );
}

// =====================================================================
// SCREEN STYLES (built from the shared theme tokens)
// =====================================================================

const styles = StyleSheet.create({
  greeting: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  greetingText: {
    flex: 1,
    gap: 2,
  },
  today: {
    fontSize: 13,
    fontWeight: '700',
    color: C.primary,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: C.primaryLight,
    borderWidth: 2,
    borderColor: C.card,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.soft,
  },
  avatarText: {
    fontSize: 21,
    fontWeight: '800',
    color: C.primaryDark,
  },

  // Next shift card
  nextCard: {
    backgroundColor: C.card,
    borderRadius: RADIUS.xxl,
    borderWidth: 1,
    borderColor: C.border,
    overflow: 'hidden',
    ...SHADOW.card,
  },
  nextStrip: {
    height: 6,
  },
  nextBody: {
    padding: 16,
    gap: 14,
  },
  nextTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  nextCaption: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3,
    color: C.primary,
  },
  nextIcon: {
    width: 66,
    height: 66,
    borderRadius: 20,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextIconEmpty: {
    backgroundColor: C.primaryLight,
    borderColor: C.primaryBorder,
  },
  emptyText: {
    fontSize: 14.5,
    fontWeight: '600',
    lineHeight: 21,
    color: C.muted,
  },

  heroLabelRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heroTitle: {
    flex: 1,
    flexShrink: 1,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
    lineHeight: 30,
    color: C.text,
  },

  details: {
    flexDirection: 'row',
    gap: 8,
  },
  detail: {
    flex: 1,
    gap: 4,
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  detailWide: {
    flex: 1.35,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: C.muted,
  },
  detailValue: {
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 21,
    color: C.text,
    fontVariant: ['tabular-nums'],
  },

  countdownPanel: {
    alignItems: 'center',
    gap: 2,
    backgroundColor: C.primaryLight,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.primaryBorder,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  countdownCaption: {
    fontSize: 12,
    fontWeight: '600',
    color: C.muted,
  },
  countdown: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
    lineHeight: 33,
    color: C.primaryDark,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  countdownLong: {
    fontSize: 23,
    lineHeight: 31,
    letterSpacing: -0.3,
  },

  alarmDayRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  alarmDay: {
    fontSize: 14,
    fontWeight: '700',
    color: C.muted,
  },
  passedPill: {
    backgroundColor: C.warning,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: C.warningBorder,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  passedText: {
    fontSize: 12,
    fontWeight: '800',
    color: C.warningText,
  },

  timeline: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  timelineValue: {
    fontSize: 22,
    lineHeight: 29,
  },
  timeLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: C.muted,
  },
  timeEnd: {
    alignItems: 'flex-end',
  },
  startValue: {
    color: C.text,
  },
  track: {
    flex: 1,
    minWidth: 22,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    height: 32,
  },
  trackDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: C.primary,
  },
  trackDotEnd: {
    backgroundColor: C.card,
    borderWidth: 2,
    borderColor: C.primary,
  },
  trackLine: {
    flex: 1,
    height: 2,
    backgroundColor: C.primaryBorder,
  },
  prepText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.muted,
    textAlign: 'center',
  },

  status: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 2,
  },
  statusBody: {
    flex: 1,
  },
  statusTitle: {
    fontWeight: '800',
  },

  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  action: {
    flex: 1,
    minHeight: 118,
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: C.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: C.border,
    padding: 14,
    ...SHADOW.card,
  },
  actionPrimary: {
    backgroundColor: C.primary,
    borderColor: C.primary,
    ...SHADOW.button,
  },
  actionPressed: {
    opacity: 0.85,
    transform: [{scale: 0.98}],
  },
  actionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actionIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: C.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIconPrimary: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  actionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: C.text,
  },
  actionTitlePrimary: {
    color: C.white,
  },
  actionSubtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    color: C.muted,
    marginTop: 2,
  },
  actionSubtitlePrimary: {
    color: C.primaryLight,
  },
});