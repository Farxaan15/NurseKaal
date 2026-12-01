import React from 'react';
import {StyleSheet, Text, View, TouchableOpacity} from 'react-native';
import {MapPin, ChevronLeft, ChevronRight, CalendarCheck, Clock, AlarmClock, Coffee, Pencil, CalendarDays, Info, X} from 'lucide-react-native';
import {C, S, RADIUS, SHADOW} from '../ui/theme';
import {Card, Button, Field} from '../ui/components';
import ScrollAnchor from '../ui/ScrollAnchor';
import ShiftColorPicker from '../ui/ShiftColorPicker';
import BannerAd from '../ads/BannerAd';
import {FULL_MONTHS, WEEKDAYS, QUICK_CODES} from '../ui/rosterConstants';
import {calendarVisual, calendarCellLabel, normalizeCode, displayCode, formatDate, formatTime} from '../ui/rosterPresentation';
const {dateKey, daysInMonth, classify, resolveShift, timing} = require('../engine');

// =====================================================================
// VISUAL HELPERS (kept outside the screen so inputs never lose focus)
// =====================================================================

// Uses the same theme styles as the calendar cells, so the key always matches.
function MarkerKey({label, markerStyle, dot}) {
  return (
    <View style={styles.keyItem}>
      <View style={[styles.keySwatch, markerStyle]}>
        {dot ? <View style={S.calendarNextDot} /> : null}
      </View>
      <Text style={S.calendarLegendLabel}>{label}</Text>
    </View>
  );
}

export default function CalendarScreen({
  scrollRef,
  editScrollRequest,
  month,
  clock,
  data,
  profile,
  next,
  selected,
  draft,
  countdownText,
  moveMonth,
  editCalendarDate,
  setDraft,
  saveShift,
  deleteShift,
  setSelected,
}) {

  const total = daysInMonth(month.y, month.m);

  const leading =
    new Date(month.y, month.m - 1, 1).getDay();

  const today = new Date(clock);

  const todayKey = dateKey(
    today.getFullYear(),
    today.getMonth() + 1,
    today.getDate(),
  );

  const prefix =
    `${month.y}-${String(month.m).padStart(2, '0')}-`;

  const monthRecords =
    Object.entries(data.shifts).filter(
      ([date]) => date.startsWith(prefix),
    );

  const countKind = kind =>
    monthRecords.filter(
      ([, shift]) =>
        classify(
          shift.code,
          profile.codes,
        ).kind === kind,
    ).length;

  const dayCount = countKind('day');

  const nightCount = countKind('night');

  const offCount = countKind('off');

  const otherCount =
    monthRecords.length -
    dayCount -
    nightCount -
    offCount;

  const nextVisual = next
    ? calendarVisual(next.code, profile.codes, profile.calendarColors, data.shifts[next.date]?.personalColor)
    : null;

  const selectedVisual = selected
    ? calendarVisual(draft.code, profile.codes, profile.calendarColors, draft.personalColor)
    : null;

  const selectedDefinition = selected
    ? resolveShift(draft.code, profile)
    : null;

  const selectedTimes =
    selected && selectedDefinition
      ? timing(
          selected,
          selectedDefinition,
          profile.lead ?? 90,
          profile.offset ?? 180,
        )
      : null;

  const legends = [
    ['D', 'Day'],
    ['N', 'Night'],
    ['/', 'Off'],
    ['ACLS', 'Training'],
    ['AL', 'Leave'],
    ['DOT', 'Overtime'],
    ['R', 'Other'],
  ];

  // Visual only: feeds the month progress bar.
  const coveragePercent = total
    ? Math.round((monthRecords.length / total) * 100)
    : 0;

  const monthMix = [
    ['D', dayCount],
    ['N', nightCount],
    ['/', offCount],
    ['R', otherCount],
  ];

  return (
    <>

      <Text style={S.heading} accessibilityRole="header">
        My schedule
      </Text>



      {/* ---------- Upcoming duty ---------- */}

      {!!next && !!nextVisual && (

        <View style={styles.nextCard}>

          {/* Colour strip: follows the shift's own colour */}
          <View
            style={[
              styles.nextStrip,
              {backgroundColor: nextVisual.fg},
            ]}
          />

          <View style={styles.nextBody}>

            <View style={styles.nextTop}>

              <Text style={styles.nextCaption}>
                Upcoming duty
              </Text>

              {!!next.code && (
                <View
                  style={[
                    styles.nextCode,
                    {
                      backgroundColor: nextVisual.bg,
                      borderColor: nextVisual.border,
                    },
                  ]}
                  accessible
                  accessibilityLabel={`Shift code ${displayCode(next.code)}`}
                >
                  <Text
                    style={[
                      styles.nextCodeText,
                      {color: nextVisual.fg},
                    ]}
                  >
                    {displayCode(next.code)}
                  </Text>
                </View>
              )}

            </View>

            <View style={styles.nextMain}>

              <View
                style={[
                  styles.nextIcon,
                  {
                    backgroundColor: nextVisual.bg,
                    borderColor: nextVisual.border,
                  },
                ]}
              >

                <nextVisual.Icon
                  size={30}
                  color={nextVisual.fg}
                  strokeWidth={2}
                />

              </View>

              <View style={[S.flexOne, styles.nextInfo]}>

                <Text
                  style={styles.nextTitle}
                  numberOfLines={2}
                  maxFontSizeMultiplier={1.3}
                >
                  {nextVisual.label}
                </Text>

                <View style={styles.nextMeta}>
                  <CalendarDays size={15} color={C.primary} />
                  <Text style={[styles.nextMetaText, styles.shrink]}>
                    {formatDate(next.date)}
                  </Text>
                </View>

                <View style={styles.nextMeta}>
                  <Clock size={15} color={C.primary} />
                  <Text style={[styles.nextMetaText, styles.shrink]}>
                    {formatTime(next.start)}
                  </Text>
                </View>

              </View>

            </View>

            <View style={styles.nextCountdown}>

              <Text style={styles.nextCountdownCaption}>
                Time until your shift
              </Text>

              <Text
                style={styles.nextCountdownValue}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                maxFontSizeMultiplier={1.3}
              >
                {countdownText} remaining
              </Text>

            </View>

            {!!next.area && (

              <View style={styles.nextArea}>

                <View style={styles.nextAreaIcon}>
                  <MapPin
                    size={18}
                    color={C.primary}
                  />
                </View>

                <View style={S.flexOne}>

                  <Text style={styles.nextAreaCaption}>
                    Clinical assignment
                  </Text>

                  <Text style={styles.nextAreaText}>
                    {next.area}
                  </Text>

                </View>

              </View>

            )}

          </View>

        </View>

      )}


      {/* ---------- Sponsored advertisement ---------- */}


        {/* <View >
          <BannerAd />
        </View> */}


      {/* ---------- Selected date details ---------- */}

      {/* ---------- Monthly statistics ---------- */}

      <View style={S.calendarStatsGrid}>

        {[
          {
            label: 'Day duties',
            value: dayCount,
            code: 'D',
          },
          {
            label: 'Night duties',
            value: nightCount,
            code: 'N',
          },
          {
            label: 'Days off',
            value: offCount,
            code: '/',
          },
          {
            label: 'Other duties',
            value: otherCount,
            code: 'R',
          },
        ].map(item => {

          const visual = calendarVisual(
            item.code,
            profile.codes,
                profile.calendarColors,
          );

          const Icon = visual.Icon;

          return (

            <View
              key={item.label}
              style={[S.calendarStatCard, styles.statCard]}
            >

              <View
                style={[
                  S.calendarStatIcon,
                  styles.statIcon,
                  {
                    backgroundColor: visual.bg,
                  },
                ]}
              >

                <Icon
                  size={20}
                  color={visual.fg}
                  strokeWidth={2}
                />

              </View>

              <View style={S.flexOne}>

                {/* Ink text stays readable with any custom shift colour */}
                <Text style={[S.calendarStatNumber, styles.statNumber]}>
                  {item.value}
                </Text>

                <Text style={styles.statLabel}>
                  {item.label}
                </Text>

              </View>

            </View>

          );
        })}

      </View>

      {/* ---------- Main monthly calendar ---------- */}

      <Card style={S.calendarCardPremium}>

        <View style={S.calendarMonthHeader}>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            onPress={() => moveMonth(-1)}
            style={S.calendarArrow}
          >
            <ChevronLeft
              size={22}
              color={C.primary}
            />
          </TouchableOpacity>

          <View style={S.flexOne}>

            <Text style={S.calendarMonthTitle}>
              {FULL_MONTHS[month.m - 1]}
            </Text>

            <Text style={S.calendarYear}>
              {month.y}
            </Text>

          </View>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Next month"
            onPress={() => moveMonth(1)}
            style={S.calendarArrow}
          >
            <ChevronRight
              size={22}
              color={C.primary}
            />
          </TouchableOpacity>

        </View>

        {/* Schedule completeness and shift mix */}

        <View style={styles.coverage}>

          <View style={styles.coverageRow}>

            <CalendarCheck
              size={17}
              color={C.primary}
            />

            <Text style={[S.calendarCoverageText, S.flexOne]}>
              {monthRecords.length} of {total}
              {' '}dates scheduled
            </Text>

            <Text style={S.calendarCoverageText}>
              {coveragePercent}%
            </Text>

          </View>

          <View
            style={styles.coverageTrack}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {monthMix.map(([code, count]) => count > 0 && (
              <View
                key={code}
                style={{
                  flex: count,
                  backgroundColor: calendarVisual(
                    code,
                    profile.codes,
                    profile.calendarColors,
                  ).bg,
                }}
              />
            ))}

            {total > monthRecords.length && (
              <View style={{flex: total - monthRecords.length}} />
            )}
          </View>

        </View>

        <View style={S.calendarGridPremium}>

          {WEEKDAYS.map((day, index) => (

            <Text
              key={day}
              style={[
                S.calendarWeekday,
                (index === 0 || index === 6) &&
                  S.calendarWeekend,
              ]}
            >
              {day}
            </Text>

          ))}

          {Array.from(
            { length: leading },
            (_, index) => (
              <View
                key={'blank-' + index}
                style={S.calendarBlank}
              />
            ),
          )}

          {Array.from(
            { length: total },
            (_, index) => {

              const day = index + 1;

              const key = dateKey(
                month.y,
                month.m,
                day,
              );

              const shift = data.shifts[key];

              const visual = calendarVisual(
                shift?.code,
                profile.codes,
                profile.calendarColors,
                shift?.personalColor,
              );

              const Icon = visual.Icon;

              const isSelected =
                selected === key;

              const isToday =
                todayKey === key;

              const isNext =
                next?.date === key;

              return (

                <View
                  key={key}
                  style={S.calendarCellWrapper}
                >

                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={
                      formatDate(key) +
                      ', ' +
                      visual.label
                    }
                    accessibilityState={{selected: isSelected}}
                    activeOpacity={0.75}
                    onPress={() =>

                      editCalendarDate(key)

                    }
                    style={[
                      S.calendarCellPremium,
                      {
                        backgroundColor: visual.bg,
                        borderColor: visual.border,
                      },
                      isToday &&
                        S.calendarTodayCell,
                      isNext &&
                        S.calendarNextCell,
                      isSelected &&
                        S.calendarSelectedCell,
                    ]}
                  >

                    <View style={S.calendarCellTop}>

                      {/* Today keeps its badge even when also next or selected */}
                      <Text
                        style={[
                          S.calendarDayNumber,
                          {color: visual.fg},
                          isToday && styles.todayNumber,
                        ]}
                      >
                        {day}
                      </Text>

                      <Icon
                        size={12}
                        color={visual.fg}
                        strokeWidth={2}
                      />

                    </View>

                    <View style={S.calendarCodeContainer}>

                      <Text
                        numberOfLines={shift?.displayLabel ? 2 : 1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.7}
                        style={[
                          S.calendarShiftCode,

                          calendarCellLabel(shift).length >= 4
                            ? S.calendarCodeLong
                            : S.calendarCodeShort,

                          { color: visual.fg },
                        ]}
                      >
                        {calendarCellLabel(shift)}
                      </Text>

                    </View>

                    {isNext && (
                      <View
                        style={S.calendarNextDot}
                      />
                    )}

                  </TouchableOpacity>

                </View>

              );
            },
          )}

        </View>

        {/* Calendar legend */}

        <View style={[S.calendarLegend, styles.legendRow]}>

          {legends.map(([code, label]) => {

            const visual = calendarVisual(
              code,
              profile.codes,
                profile.calendarColors,
            );

            return (

              <View
                key={code}
                style={[S.calendarLegendItem, styles.legendItem]}
              >

                <View
                  style={[
                    S.calendarLegendDot,
                    styles.legendSwatch,
                    {
                      backgroundColor: visual.bg,
                      borderColor: visual.fg,
                    },
                  ]}
                >
                  <visual.Icon
                    size={12}
                    color={visual.fg}
                    strokeWidth={2.4}
                  />
                </View>

                <Text
                  style={S.calendarLegendLabel}
                >
                  {label}
                </Text>

              </View>

            );
          })}

        </View>

        <View style={styles.guide}>

          <View style={styles.keyRow}>
            <MarkerKey label="Today" markerStyle={S.calendarTodayCell} />
            <MarkerKey label="Next shift" markerStyle={S.calendarNextCell} dot />
            <MarkerKey label="Selected" markerStyle={S.calendarSelectedCell} />
          </View>

          <Text style={S.calendarHint}>
            A highlighted border marks your next
            upcoming shift. Tap any date for details.
          </Text>

          <Text style={S.calendarHint}>
            — means not imported, not a day off.
          </Text>

        </View>

      </Card>



      {selected && selectedVisual && (

        <ScrollAnchor key={editScrollRequest} scrollRef={scrollRef}>
        <Card style={styles.detailCard}>

          <View
            style={[styles.detailAccent, {backgroundColor: selectedVisual.bg}]}
          />

          <View style={S.calendarDetailHeader}>

            <View
              style={[
                S.calendarDetailIcon,
                {
                  backgroundColor:
                    selectedVisual.bg,
                },
              ]}
            >

              <selectedVisual.Icon
                size={27}
                color={selectedVisual.fg}
                strokeWidth={2}
              />

            </View>

            <View style={S.flexOne}>

              <Text style={S.muted}>
                {formatDate(selected)}
              </Text>

              <Text style={S.title}>
                {selectedVisual.label}
              </Text>
              {!!draft.displayLabel && <Text style={S.muted}>{draft.displayLabel}</Text>}

            </View>

            {/* Shortcut to the same action as "Close details" below */}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close date details"
              onPress={() => setSelected(null)}
              style={styles.closeIcon}
            >
              <X size={20} color={C.muted} />
            </TouchableOpacity>

          </View>

          {!!selectedTimes && (

            <View style={styles.timeRow}>

              <View style={S.calendarDetailTime}>

                <View style={styles.timeIcon}>
                  <Clock
                    size={18}
                    color={C.primary}
                  />
                </View>

                <Text style={styles.timeLabel}>
                  Shift starts
                </Text>

                <Text style={styles.timeValue}>
                  {formatTime(
                    selectedTimes.start,
                  )}
                </Text>

              </View>

              <View style={S.calendarDetailTime}>

                <View style={styles.timeIcon}>
                  <AlarmClock
                    size={18}
                    color={C.primary}
                  />
                </View>

                <Text style={styles.timeLabel}>
                  Planned wake-up
                </Text>

                <Text style={styles.timeValue}>
                  {formatTime(
                    selectedTimes.alarm,
                  )}
                </Text>

              </View>

            </View>

          )}

          {selectedVisual.kind === 'off' && (

            <View style={S.calendarRestCard}>

              <Coffee
                color={C.offText}
                size={22}
              />

              <Text style={S.calendarRestText}>
                Enjoy your day off.
                No regular duty is scheduled.
              </Text>

            </View>

          )}

          {/* Clinical assignment */}

          <View style={styles.assignment}>

            <View style={S.homeCardIcon}>
              <MapPin
                size={19}
                color={C.primary}
              />
            </View>

            <View style={S.flexOne}>

              <Text style={S.label}>
                Clinical assignment
              </Text>

              <Text style={S.muted}>
                {draft.area ||
                  'No daily assignment saved.'}
              </Text>

            </View>

          </View>

          {/* Existing calendar editing */}

          <View style={styles.sectionDivider}>

            <Pencil
              size={17}
              color={C.primary}
            />

            <Text style={S.sectionTitle}>
              Edit this date
            </Text>

          </View>

          <View style={styles.chipGrid}>

            {QUICK_CODES.map(code => {

              const visual = calendarVisual(
                code,
                profile.codes,
                profile.calendarColors,
              );

              const active =
                normalizeCode(draft.code) === code;

              return (

                // The outer ring shows the selection on any shift colour
                <View
                  key={code}
                  style={[styles.chipRing, active && styles.chipRingActive]}
                >

                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityState={{selected: active}}
                    onPress={() =>
                      setDraft(previous => ({
                        ...previous,
                        displayLabel: normalizeCode(previous.code) === code ? previous.displayLabel : '',
                        code,
                      }))
                    }
                    style={[
                      S.calendarEditChip,
                      styles.editChip,

                      active
                        ? S.calendarChipActive
                        : S.calendarChipInactive,

                      {
                        backgroundColor: visual.bg,
                        borderColor: active
                          ? visual.fg
                          : visual.border,
                      },
                    ]}
                  >

                    <visual.Icon
                      size={15}
                      color={visual.fg}
                      strokeWidth={2.2}
                    />

                    <Text
                      style={[
                        S.calendarEditChipText,
                        {
                          color: visual.fg,
                        },
                      ]}
                    >
                      {displayCode(code)}
                    </Text>

                  </TouchableOpacity>

                </View>

              );
            })}

          </View>

          <Field
            label="Actual shift code"
            value={draft.code}
            onChangeText={code =>
              setDraft(previous => ({
                ...previous,
                displayLabel: normalizeCode(previous.code) === normalizeCode(code) ? previous.displayLabel : '',
                code: code.toUpperCase(),
              }))
            }
            autoCapitalize="characters"
          />

          <Field
            label="Personal display label (optional)"
            value={draft.displayLabel || ''}
            placeholder="e.g. 😴 OFF, ☕ Rest, 🌙 N"
            onChangeText={displayLabel =>
              setDraft(previous => ({...previous, displayLabel}))
            }
            maxLength={48}
            autoCapitalize="none"
          />

          <View style={[S.infoCard, styles.note]}>
            <Info size={18} color={C.info} />
            <Text style={[S.infoText, styles.noteText]}>
              The actual shift code controls alarms and cloud sharing. The personal label only changes this device's calendar appearance. Use short labels without private details.
            </Text>
          </View>

          {classify(normalizeCode(draft.code), profile.codes).kind === 'unknown' && !!normalizeCode(draft.code) && (
            <Button
              secondary
              title="Keep text and mark as OFF"
              onPress={() => setDraft(previous => ({
                ...previous,
                displayLabel: previous.displayLabel || previous.code,
                code: '/',
              }))}
            />
          )}

          <View style={styles.divider} />

          <Field
            label="Duty area"
            value={draft.area || ''}
            placeholder="e.g. Critical Care"
            onChangeText={area =>
              setDraft(previous => ({
                ...previous,
                area,
              }))
            }
          />

          <ShiftColorPicker
            color={draft.personalColor}
            defaultColor={calendarVisual(draft.code, profile.codes, profile.calendarColors).bg}
            onChange={personalColor => setDraft(previous => ({...previous, personalColor}))}
          />

          <View style={styles.divider} />

          <Button
            title="Save shift"
            onPress={saveShift}
          />

          {!!data.shifts[selected] && (

            <Button
              secondary
              danger
              title="Delete shift"
              onPress={deleteShift}
            />

          )}

          <Button
            secondary
            title="Close details"
            onPress={() => setSelected(null)}
          />

        </Card>
        </ScrollAnchor>

      )}

    </>
  );
}

// =====================================================================
// SCREEN STYLES (built from the shared theme tokens)
// =====================================================================

const styles = StyleSheet.create({
  shrink: {
    flexShrink: 1,
  },

  // Upcoming duty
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
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3,
    color: C.primary,
  },
  nextCode: {
    minWidth: 40,
    alignItems: 'center',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  nextCodeText: {
    fontSize: 13,
    fontWeight: '900',
  },
  nextMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  nextIcon: {
    width: 66,
    height: 66,
    borderRadius: 20,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextInfo: {
    gap: 4,
  },
  nextTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
    lineHeight: 28,
    color: C.text,
  },
  nextMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  nextMetaText: {
    fontSize: 14.5,
    fontWeight: '600',
    color: C.muted,
    fontVariant: ['tabular-nums'],
  },
  nextCountdown: {
    alignItems: 'center',
    gap: 2,
    backgroundColor: C.primaryLight,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.primaryBorder,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  nextCountdownCaption: {
    fontSize: 12,
    fontWeight: '600',
    color: C.muted,
  },
  nextCountdownValue: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
    lineHeight: 31,
    color: C.primaryDark,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  nextArea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.border,
    padding: 11,
  },
  nextAreaIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: C.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextAreaCaption: {
    fontSize: 12,
    fontWeight: '600',
    color: C.muted,
  },
  nextAreaText: {
    fontSize: 15,
    fontWeight: '800',
    color: C.text,
  },

  // Monthly statistics
  statCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 11,
  },
  statIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
  },
  statNumber: {
    fontSize: 23,
    lineHeight: 28,
    color: C.text,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
    color: C.muted,
  },

  // Month progress
  coverage: {
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.border,
    padding: 11,
    gap: 9,
  },
  coverageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  coverageTrack: {
    flexDirection: 'row',
    gap: 2,
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: C.border,
  },

  // Today marker inside a calendar cell
  todayNumber: {
    minWidth: 18,
    backgroundColor: C.white,
    color: C.pulseText,
    borderRadius: 7,
    overflow: 'hidden',
    textAlign: 'center',
    paddingHorizontal: 3,
    fontWeight: '900',
  },

  // Legend and key
  legendRow: {
    columnGap: 6,
    rowGap: 6,
    paddingHorizontal: 0,
  },
  legendItem: {
    gap: 5,
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: C.border,
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: 9,
  },
  legendSwatch: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guide: {
    gap: 6,
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.lg,
    padding: 11,
  },
  keyRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 16,
    rowGap: 8,
    paddingHorizontal: 4,
    paddingBottom: 4,
  },
  keyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  keySwatch: {
    width: 22,
    height: 24,
    borderRadius: 7,
    backgroundColor: C.card,
  },

  // Selected date
  detailCard: {
    gap: 12,
  },
  detailAccent: {
    alignSelf: 'center',
    width: 56,
    height: 6,
    borderRadius: 3,
  },
  closeIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  timeIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: C.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: C.muted,
  },
  timeValue: {
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: C.text,
    fontVariant: ['tabular-nums'],
  },
  assignment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.border,
    padding: 12,
  },
  sectionDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 14,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  chipRing: {
    borderWidth: 2.5,
    borderColor: 'transparent',
    borderRadius: 18,
    padding: 2,
  },
  chipRingActive: {
    borderColor: C.text,
    ...SHADOW.soft,
    backgroundColor: C.card,
  },
  editChip: {
    minWidth: 56,
    minHeight: 54,
    gap: 3,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
  },
  noteText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 20,
  },
  divider: {
    height: 1,
    backgroundColor: C.border,
    marginVertical: 2,
  },
});