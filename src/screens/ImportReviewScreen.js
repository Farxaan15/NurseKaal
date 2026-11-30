import React from 'react';
import {Text, View, TouchableOpacity} from 'react-native';
import {C, S} from '../ui/theme';
import {Card, Button, Field, Chip, Stat} from '../ui/components';
import {FULL_MONTHS, WEEKDAYS, QUICK_CODES} from '../ui/rosterConstants';
import {cleanName, normalizeCode, reviewCellVisual, displayCode, formatDate} from '../ui/rosterPresentation';
const {dateKey, daysInMonth} = require('../engine');

export default function ImportReviewScreen({
  pending,
  importYear,
  importMonth,
  reviewFilter,
  reviewDate,
  profile,
  busy,
  saving,
  markMissingAsOff,
  setReviewFilter,
  setReviewDate,
  setReviewCode,
  nextMissingShift,
  confirmImport,
  processFiles,
  cancelReview,
}) {
  const reviewRecords = pending?.records || [];

  const missingRecords = reviewRecords.filter(
    record => !normalizeCode(record.code),
  );

  const activeReview =
    reviewRecords.find(record => record.date === reviewDate) || null;

  const reviewYear = pending?.year || Number(importYear);

  const reviewMonth = pending?.month || Number(importMonth);

    if (!pending) {
      return null;
    }

    const reviewMap = new Map(
      reviewRecords.map(record => [record.date, record]),
    );

    const leading = new Date(reviewYear, reviewMonth - 1, 1).getDay();

    const visibleRecords =
      reviewFilter === 'missing' ? missingRecords : reviewRecords;

    return (
      <>
        <Text style={S.heading}>{pending.manualEntry?'Add or edit shifts':'Review your roster'}</Text>

        <Card>
          <Text style={S.title}>
            {pending.manualEntry ? 'Personal schedule' : cleanName(pending.detectedName || profile.name) || 'Personal schedule'}
          </Text>

          {!pending.manualEntry && !!profile.id && <Text style={S.muted}>Employee ID: {profile.id}</Text>}

          <Text
            style={[
              S.label,
              {
                color:
                  pending.identity === 'id_and_name'
                    ? C.success
                    : C.warningText,
              },
            ]}
          >
            {pending.identity === 'id_and_name'
              ? 'Employee ID and name matched'
              : pending.identity === 'manual'
              ? (pending.manualEntry?'Manual schedule entry':'Confirm employee and roster manually')
              : 'Verify detected identity'}
          </Text>

          <Text style={S.muted}>
            {FULL_MONTHS[reviewMonth - 1] + ' ' + reviewYear}
          </Text>
        </Card>

        <View style={S.row}>
          <Stat
            label="Populated"
            value={reviewRecords.length - missingRecords.length}
          />

          <Stat
            label={pending.manualEntry?"Unassigned":"Missing"}
            value={missingRecords.length}
            color={missingRecords.length ? C.warningText : C.success}
          />

          <Stat label="Total" value={reviewRecords.length} />
        </View>

        {pending.recoveryMode === 'manual' && (
          <View style={S.warningCard}>
            <Text style={S.warningText}>We couldn't safely read the shifts. Enter them from your original roster.</Text>
          </View>
        )}
        {pending.recoveryMode === 'partial' && (
          <View style={S.warningCard}>
            <Text style={S.warningText}>Partial roster recovered. Check every shift against the original.</Text>
          </View>
        )}
        {!pending.manualEntry && missingRecords.length > 0 && missingRecords.length < reviewRecords.length && (
          <Button secondary title="Mark remaining as OFF" onPress={markMissingAsOff} disabled={busy || saving} />
        )}

        {!pending.manualEntry && missingRecords.length > 0 && (
          <View style={S.warningCard}>
            <Text style={S.warningText}>
              {missingRecords.length} shift codes need correction. Tap an amber
              date and choose the correct shift.
            </Text>
          </View>
        )}

        <Card>
          <View style={S.wrap}>
            <Chip
              text="All dates"
              active={reviewFilter === 'all'}
              onPress={() => setReviewFilter('all')}
            />

            <Chip
              text={'Missing (' + missingRecords.length + ')'}
              active={reviewFilter === 'missing'}
              onPress={() => setReviewFilter('missing')}
            />
          </View>

          <View style={S.grid}>
            {reviewFilter === 'all' &&
              WEEKDAYS.map(day => (
                <Text key={day} style={S.weekday}>
                  {day}
                </Text>
              ))}

            {reviewFilter === 'all' &&
              Array.from({ length: leading }, (_, index) => (
                <View key={'blank-' + index} style={S.emptyCell} />
              ))}

            {(reviewFilter === 'all'
              ? Array.from(
                  {
                    length: daysInMonth(reviewYear, reviewMonth),
                  },
                  (_, index) => {
                    const date = dateKey(reviewYear, reviewMonth, index + 1);

                    return (
                      reviewMap.get(date) || {
                        date,
                        code: '',
                        unavailable: true,
                      }
                    );
                  },
                )
              : visibleRecords
            ).map(record => {
              const date = record.date;

              const isMissing = !normalizeCode(record.code);

              return (
                <View key={date} style={S.cellContainer}>
                  <TouchableOpacity
                    disabled={record.unavailable}
                    onPress={() => setReviewDate(date)}
                    style={[
                      S.cell,
                      {
                        backgroundColor: reviewCellVisual(record.code, profile.codes, profile.calendarColors).bg,

                        borderColor:
                          reviewDate === date
                            ? C.primary
                            : isMissing
                            ? '#D9A441'
                            : C.border,
                      },
                      reviewDate === date ? S.selectedCell : S.normalCell,
                    ]}
                  >
                    <Text style={[S.day,{color:reviewCellVisual(record.code,profile.codes,profile.calendarColors).fg}]}>{Number(date.slice(-2))}</Text>

                    <Text style={[S.code,{color:reviewCellVisual(record.code,profile.codes,profile.calendarColors).fg}]} numberOfLines={1}>
                      {displayCode(record.code)}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>

          <Text style={S.muted}>
            {pending.manualEntry?'Tap dates to add or edit shifts. Unassigned dates may stay blank.':'Amber cells require a shift code. Other cells also need comparison with the source.'}
          </Text>
        </Card>

        {activeReview && (
          <Card>
            <Text style={S.title}>{formatDate(activeReview.date)}</Text>

            <Text style={S.muted}>Select the correct shift.</Text>

            <View style={S.wrap}>
              {QUICK_CODES.map(code => (
                <Chip
                  key={code}
                  text={displayCode(code)}
                  active={normalizeCode(activeReview.code) === code}
                  onPress={() => setReviewCode(activeReview.date, code)}
                />
              ))}
            </View>

            <Field
              label="Custom shift code"
              value={activeReview.code}
              onChangeText={code => setReviewCode(activeReview.date, code)}
              autoCapitalize="characters"
              placeholder="Enter original roster code"
            />

            {!!activeReview.evidence && (
              <Text style={S.muted}>{activeReview.evidence}</Text>
            )}

            <Button
              secondary
              title="Next missing shift →"
              disabled={missingRecords.length === 0}
              onPress={nextMissingShift}
            />
          </Card>
        )}

        <Card>
          <Text style={S.title}>Final verification</Text>

          <Text style={S.muted}>
            {pending.manualEntry?'Only dates you edited and gave a shift code will be saved. Other dates remain unchanged.':'Compare the complete calendar with your original roster. You can confirm all dates together.'}
          </Text>

          <Button
            title={saving ? 'Saving schedule...' : pending.manualEntry?'Save selected shifts':'Verify and save schedule'}
            disabled={saving || busy}
            onPress={confirmImport}
          />

          {!pending.manualEntry && <Button
            secondary
            title="Extract again"
            disabled={busy || saving}
            onPress={() => processFiles(pending.files)}
          />}

          <Button
            secondary
            danger
            title="Cancel review"
            disabled={saving}
            onPress={cancelReview}
          />
        </Card>

        <Card>
          <Text style={S.label}>Extraction details</Text>

          {(pending.warnings || [])
            .filter(message => !/cells require manual entry/i.test(message))
            .map((message, index) => (
              <Text key={index} style={S.muted}>
                • {message}
              </Text>
            ))}

          <Text style={S.muted}>
            Current missing cells: {missingRecords.length}
          </Text>
        </Card>
      </>
    );
}
