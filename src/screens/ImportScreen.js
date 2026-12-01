import React from 'react';
import {
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import {
  CalendarDays,
  Check,
  FileText,
  Share2,
  ShieldCheck,
  Upload,
} from 'lucide-react-native';
import {C, S, RADIUS, SHADOW} from '../ui/theme';
import {Card, Button, Field} from '../ui/components';
import {MONTHS, FULL_MONTHS} from '../ui/rosterConstants';
import ManualMonthEntry from '../ManualMonthEntry';

import BannerAd from '../ads/BannerAd';

// =====================================================================
// SMALL COMPONENTS (new, local to this screen)
// =====================================================================

// Colours for the miniature roster drawn on the document illustration.
// d = day, n = night, o = off. Same palette as the calendar chips.
const PREVIEW_COLORS = {d: '#087E89', n: '#57449B', o: '#216B46'};
const PREVIEW_ROWS = [
  ['d', 'd', 'n', 'o'],
  ['o', 'd', 'n', 'n'],
  ['d', 'o', 'd', 'n'],
];

// A small stack of paper with a roster grid and an upload badge.
// Purely decorative, so it is hidden from screen readers.
function RosterIllustration() {
  return (
    <View
      style={styles.stack}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <View style={[styles.sheet, styles.sheetBack]} />
      <View style={[styles.sheet, styles.sheetMid]} />

      <View style={[styles.sheet, styles.sheetFront]}>
        <View style={styles.sheetHeader} />
        {PREVIEW_ROWS.map((row, rowIndex) => (
          <View key={rowIndex} style={styles.sheetRow}>
            {row.map((cell, cellIndex) => (
              <View
                key={cellIndex}
                style={[styles.sheetCell, {backgroundColor: PREVIEW_COLORS[cell]}]}
              />
            ))}
          </View>
        ))}
      </View>

      <View style={styles.uploadBadge}>
        <Upload size={18} color={C.white} strokeWidth={2.4} />
      </View>
    </View>
  );
}

function DockPoint({label}) {
  return (
    <View style={styles.dockPoint}>
      <View style={styles.dockPointIcon}>
        <Check size={11} color={C.primaryDark} strokeWidth={3} />
      </View>
      <Text style={styles.dockPointText}>{label}</Text>
    </View>
  );
}

function StepRow({number, text, last}) {
  return (
    <View style={styles.stepRow}>
      <View style={styles.stepRail}>
        <View style={styles.stepBadge}>
          <Text style={styles.stepBadgeText}>{number}</Text>
        </View>
        {!last ? <View style={styles.stepLine} /> : null}
      </View>
      <Text style={[S.muted, styles.stepText]}>{text}</Text>
    </View>
  );
}

// =====================================================================
// IMPORT SCREEN
// =====================================================================

export default function ImportScreen({
  navigate,
  profile,
  busy,
  importFiles,
  importYear,
  importMonth,
  saving,
  openManualMonth,
  queued,
  setImportYear,
  setImportMonth,
  processFiles,
  setQueued,
}) {
  const initial = String(profile.name || '').trim();

  return (
    <>
      {/* ---------- Header ---------- */}
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={S.heading} accessibilityRole="header">
            Private on-device extraction. No network required.
          </Text>

        </View>
      </View>

      {/* ---------- Roster identity ---------- */}
      {!!profile.id && !!profile.name && (
        <Card style={S.homeCard}>
          <View style={styles.identityRow}>
            <View
              style={styles.avatar}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants">
              <Text style={styles.avatarText}>
                {Array.from(initial)[0] ? Array.from(initial)[0].toUpperCase() : ''}
              </Text>
            </View>

            <View style={styles.identityBody}>
              <Text style={styles.identityCaption}>Roster identity</Text>
              <Text style={[S.label, styles.identityName]} numberOfLines={1}>
                {profile.name}
              </Text>
              <View style={styles.idPill}>
                <Text style={styles.idPillText}>Employee ID: {profile.id}</Text>
              </View>
            </View>
          </View>

          <Text style={S.muted}>Manage your identity in Settings.</Text>
        </Card>
      )}


      {/* ---------- Sponsored advertisement ---------- */}
      
{/*            
              <View>
                <BannerAd />
              </View> */}
           
      
            {/* ---------- Selected date details ---------- */}

      {/* ---------- Import dock ---------- */}
      <Card style={[S.homeCard, styles.dock]}>
        <View style={[styles.dropZone, busy && styles.dropZoneBusy]}>
          <RosterIllustration />

          <Text style={styles.dockTitle} maxFontSizeMultiplier={1.3}>
            Add your monthly roster
          </Text>
          <Text style={[S.muted, styles.dockText]}>
            Pick the hospital PDF or screenshots and we will read your shifts.
          </Text>
        </View>

        <Button
          title="Choose monthly PDF or screenshots"
          disabled={busy}
          onPress={() => importFiles()}
        />

        <View style={styles.dockPoints}>
          <DockPoint label="PDF" />
          <DockPoint label="Screenshots" />
          <DockPoint label="On your phone" />
        </View>
      </Card>

      {/* ---------- Import history ---------- */}
      <Button secondary title="Import history" onPress={() => navigate('Files')} />

      {/* ---------- Manual entry ---------- */}
      {queued.length === 0 && (
        <View style={styles.manualWrap}>
          <ManualMonthEntry
            initialYear={importYear}
            initialMonth={importMonth}
            busy={busy || saving}
            onStart={openManualMonth}
          />
        </View>
      )}

      {/* ---------- Selected files ---------- */}
      {queued.length > 0 && (
        <Card style={S.homeCard}>
          <View style={S.homeCardHeader}>
            <View style={S.homeCardIcon}>
              <FileText size={21} color={C.primary} />
            </View>
            <Text style={S.homeCardTitle}>{queued.length} selected file(s)</Text>
          </View>

          <View style={styles.fileList}>
            {queued.map((file, index) => (
              <View key={index} style={styles.fileRow}>
                <View style={styles.fileDot} />
                <Text style={[S.muted, styles.fileName]} numberOfLines={1}>
                  {file.name}
                </Text>
              </View>
            ))}
          </View>

          <Field
            label="Roster year"
            value={importYear}
            onChangeText={setImportYear}
            keyboardType="number-pad"
            editable={!busy}
          />

          <Text style={S.label}>Roster month</Text>

          <View style={S.monthGrid}>
            {MONTHS.map((label, index) => (
              <TouchableOpacity
                key={label}
                disabled={busy}
                onPress={() => setImportMonth(String(index + 1))}
                activeOpacity={0.8}
                style={[
                  S.monthButton,
                  Number(importMonth) === index + 1 && S.monthButtonActive,
                  Number(importMonth) === index + 1 && styles.monthSelected,
                ]}
              >
                <Text
                  style={[
                    S.chipText,
                    Number(importMonth) === index + 1 && S.whiteText,
                  ]}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.periodPanel}>
            <View style={styles.periodIcon}>
              <CalendarDays size={20} color={C.primary} />
            </View>
            <View style={styles.periodBody}>
              <Text style={styles.periodCaption}>Selected period</Text>
              <Text style={styles.periodValue}>
                {FULL_MONTHS[Number(importMonth) - 1]}{' '}
                {importYear}
              </Text>
            </View>
          </View>

          <Text style={S.muted}>
            Select the month printed on the document.
          </Text>

          {busy && (
            <View style={[S.processing, styles.processing]}>
              <ActivityIndicator size="large" color={C.primary} />

              <Text style={S.label}>Reading your schedule...</Text>

              <Text style={S.muted}>All processing is local.</Text>
            </View>
          )}

          <Button
            title={busy ? 'Extracting...' : 'Extract locally'}
            disabled={busy}
            onPress={() => processFiles()}
          />

          <Button
            secondary
            title="Cancel selection"
            disabled={busy}
            onPress={() => setQueued([])}
          />
        </Card>
      )}

      {/* ---------- Share from WhatsApp ---------- */}
      <Card style={S.homeCard}>
        <View style={S.homeCardHeader}>
          <View style={S.homeCardIcon}>
            <Share2 size={21} color={C.primary} />
          </View>
          <Text style={S.homeCardTitle}>Share from WhatsApp</Text>
        </View>

        <View style={styles.steps}>
          <StepRow number="1" text="Open the monthly hospital roster." />
          <StepRow number="2" text="Tap Share." />
          <StepRow number="3" text="Select NurseKaal." />
          <StepRow number="4" text="Review and save your schedule." last />
        </View>
      </Card>

      {/* ---------- Privacy ---------- */}
      <Card style={[S.privacyCard, styles.privacy]}>
        <View style={styles.privacyHeader}>
          <View style={styles.privacyIcon}>
            <ShieldCheck size={20} color={C.info} />
          </View>
          <Text style={S.title}>Private extraction</Text>
        </View>

        <Text style={S.muted}>
          Your roster documents are processed on your phone, not uploaded. Add or edit duty areas directly in Calendar.
        </Text>
      </Card>
    </>
  );
}

// =====================================================================
// SCREEN STYLES (built from the shared theme tokens)
// =====================================================================

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontSize: 13,
    fontWeight: '700',
    color: C.primary,
  },
  privateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  privateText: {
    flex: 1,
  },

  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
  identityBody: {
    flex: 1,
    gap: 3,
  },
  identityCaption: {
    fontSize: 12,
    fontWeight: '600',
    color: C.muted,
  },
  identityName: {
    fontSize: 17,
    fontWeight: '800',
  },
  idPill: {
    alignSelf: 'flex-start',
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  idPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: C.muted,
    fontVariant: ['tabular-nums'],
  },

  // ---- Import dock ----
  dock: {
    gap: 12,
  },
  dropZone: {
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: C.primaryBorder,
    paddingTop: 18,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  dropZoneBusy: {
    opacity: 0.6,
  },
  dockTitle: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
    lineHeight: 26,
    color: C.text,
    textAlign: 'center',
    marginTop: 6,
  },
  dockText: {
    textAlign: 'center',
    paddingHorizontal: 6,
  },
  dockPoints: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  dockPoint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: C.border,
    paddingLeft: 6,
    paddingRight: 11,
    paddingVertical: 5,
  },
  dockPointIcon: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: C.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockPointText: {
    fontSize: 12,
    fontWeight: '700',
    color: C.muted,
  },

  // ---- Roster illustration ----
  stack: {
    width: 112,
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    position: 'absolute',
    width: 68,
    height: 80,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.primaryBorder,
    backgroundColor: C.card,
  },
  sheetBack: {
    backgroundColor: C.primaryLight,
    transform: [{rotate: '-9deg'}, {translateX: -14}],
  },
  sheetMid: {
    backgroundColor: C.card,
    transform: [{rotate: '7deg'}, {translateX: 12}],
  },
  sheetFront: {
    padding: 8,
    gap: 5,
    borderColor: C.border,
    ...SHADOW.card,
  },
  sheetHeader: {
    height: 7,
    width: '55%',
    borderRadius: 4,
    backgroundColor: C.primaryBorder,
    marginBottom: 2,
  },
  sheetRow: {
    flexDirection: 'row',
    gap: 4,
  },
  sheetCell: {
    flex: 1,
    height: 14,
    borderRadius: 4,
  },
  uploadBadge: {
    position: 'absolute',
    right: 6,
    bottom: 0,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: C.primary,
    borderWidth: 3,
    borderColor: C.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.button,
  },

  manualWrap: {
    borderRadius: RADIUS.xl,
  },

  fileList: {
    gap: 6,
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fileDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: C.primary,
  },
  fileName: {
    flex: 1,
    fontWeight: '600',
  },

  monthSelected: {
    ...SHADOW.button,
  },
  periodPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  periodIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: C.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodBody: {
    flex: 1,
  },
  periodCaption: {
    fontSize: 12,
    fontWeight: '600',
    color: C.muted,
  },
  periodValue: {
    fontSize: 20,
    lineHeight: 27,
    fontWeight: '800',
    color: C.text,
  },

  processing: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.primaryBorder,
    backgroundColor: C.primaryLight,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 6,
  },

  steps: {
    gap: 0,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  stepRail: {
    alignItems: 'center',
    width: 28,
  },
  stepBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: C.primaryLight,
    borderWidth: 1,
    borderColor: C.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    fontSize: 13,
    fontWeight: '800',
    color: C.primaryDark,
  },
  stepLine: {
    width: 2,
    height: 16,
    backgroundColor: C.primaryBorder,
  },
  stepText: {
    flex: 1,
    paddingTop: 4,
    paddingBottom: 14,
  },

  privacy: {
    borderRadius: RADIUS.xl,
  },
  privacyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  privacyIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
});