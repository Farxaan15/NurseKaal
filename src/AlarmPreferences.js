import {AppAlert as Alert} from './NurseKaalAlert';

import React, {useEffect, useState} from 'react';

import {NativeModules, StyleSheet, Switch, Text, TouchableOpacity, View} from 'react-native';

import {
  AlarmClock,
  Volume2,
  Music,
  Play,
  Square,
  Minus,
  Plus,
  Vibrate,
  Clock,
  Check,
  ChevronDown,
  ChevronUp,
  Save,
} from 'lucide-react-native';

function getBridge() {
  return NativeModules.NurseKaalAlarmPreferences;
}

const COLORS = {
  primary: '#087F75',
  dark: '#132E38',
  muted: '#647985',
  border: '#DDE8E5',
  light: '#EDF7F4',
  white: '#FFFFFF',
};

const SNOOZE_OPTIONS = [1, 5, 10, 15];

const DURATION_OPTIONS = [2, 5, 10, 15];

// ==========================================
// REUSABLE OPTION SELECTOR
// ==========================================

function Options({
  options,
  value,
  onChange,
}) {
  return (
    <View style={S.optionRow}>
      {options.map(item => {
        const selected = item === value;

        return (
          <TouchableOpacity
            key={item}
            accessibilityRole="button"
            accessibilityState={{selected}}
            onPress={() => onChange(item)}
            style={[
              S.option,
              selected && S.optionSelected,
            ]}
          >
            <Text
              style={[
                S.optionText,
                selected && S.optionTextSelected,
              ]}
            >
              {item} min
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// ==========================================
// ALARM PREFERENCES COMPONENT
// ==========================================

export default function AlarmPreferences() {
  const [prefs, setPrefs] = useState(null);

  const [savedPrefs, setSavedPrefs] =
    useState(null);

  const [tones, setTones] = useState([]);

  const [expanded, setExpanded] =
    useState(false);

  const [busy, setBusy] = useState(false);

  const [loadMessage, setLoadMessage] =
    useState('Loading alarm preferences...');

  useEffect(() => {
    let mounted = true;

    async function loadPreferences() {
      try {
        const bridge = getBridge();

        if (
          !bridge ||
          typeof bridge.getSettings !== 'function'
        ) {
          throw new Error(
            'Native preferences module unavailable. Rebuild Android.',
          );
        }

        const [settings, availableTones] =
          await Promise.all([
            bridge.getSettings(),
            bridge.getAlarmTones(),
          ]);

        if (!mounted) {
          return;
        }

        setPrefs(settings);

        setSavedPrefs(settings);

        setTones(availableTones);
      } catch (loadError) {
        if (mounted) {
          setLoadMessage(
            String(
              loadError?.message ||
                loadError,
            ),
          );
        }
      }
    }

    loadPreferences();

    return () => {
      mounted = false;

      const bridge = getBridge();

      if (
        typeof bridge?.stopPreview === 'function'
      ) {
        bridge.stopPreview().catch(() => {});
      }
    };
  }, []);

  function update(key, value) {
    setPrefs(previous => ({
      ...previous,
      [key]: value,
    }));
  }

  async function selectTone(tone) {
    try {
      await getBridge().stopPreview();

      setPrefs(previous => ({
        ...previous,
        toneUri: tone.uri,
        toneName: tone.name,
      }));

      setExpanded(false);
    } catch (toneError) {
      Alert.alert(
        'Alarm sound',
        String(toneError),
      );
    }
  }

  async function preview() {
    try {
      await getBridge().previewTone(prefs);
    } catch (previewError) {
      Alert.alert(
        'Sound preview',
        String(
          previewError?.message ||
            previewError,
        ),
      );
    }
  }

  async function stopPreview() {
    try {
      await getBridge().stopPreview();
    } catch (stopError) {
      Alert.alert(
        'Sound preview',
        String(stopError),
      );
    }
  }

  async function save() {
    try {
      setBusy(true);

      await getBridge().stopPreview();

      await getBridge().saveSettings(prefs);

      setSavedPrefs({...prefs});

      Alert.alert(
        'Preferences saved',
        'Your next wake-up alarm will use these settings.',
      );
    } catch (saveError) {
      Alert.alert(
        'Unable to save preferences',
        String(saveError),
      );
    } finally {
      setBusy(false);
    }
  }

  if (!prefs) {
    return (
      <View style={S.card}>
        <Text style={S.title}>
          Alarm preferences
        </Text>

        <Text style={S.muted}>
          {loadMessage}
        </Text>
      </View>
    );
  }

  const dirty =
    JSON.stringify(prefs) !==
    JSON.stringify(savedPrefs);

  return (
    <View style={S.card}>

      {/* HEADER */}

      <View style={S.header}>

        <View style={S.headerIcon}>
          <AlarmClock
            size={27}
            color={COLORS.primary}
            strokeWidth={2}
          />
        </View>

        <View style={S.flex}>
          <Text style={S.title}>
            Alarm preferences
          </Text>

          <Text style={S.muted}>
            Personalize your wake-up experience.
          </Text>
        </View>

      </View>

      {/* RINGTONE */}

      <View style={S.section}>

        <View style={S.labelRow}>
          <Music
            size={19}
            color={COLORS.primary}
          />

          <Text style={S.label}>
            Alarm ringtone
          </Text>
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          onPress={() =>
            setExpanded(previous => !previous)
          }
          style={S.toneSelector}
        >
          <Text
            style={S.toneName}
            numberOfLines={1}
          >
            {prefs.toneName}
          </Text>

          {expanded ? (
            <ChevronUp
              size={20}
              color={COLORS.primary}
            />
          ) : (
            <ChevronDown
              size={20}
              color={COLORS.primary}
            />
          )}
        </TouchableOpacity>

        {expanded && (
          <View style={S.toneList}>

            {tones.map(tone => (
              <TouchableOpacity
                key={tone.uri || 'default'}
                onPress={() => selectTone(tone)}
                style={[
                  S.toneItem,

                  prefs.toneUri === tone.uri &&
                    S.toneItemSelected,
                ]}
              >
                <Music
                  size={17}
                  color={COLORS.primary}
                />

                <Text style={S.toneItemText}>
                  {tone.name}
                </Text>

                {prefs.toneUri === tone.uri && (
                  <Check
                    size={19}
                    color={COLORS.primary}
                  />
                )}
              </TouchableOpacity>
            ))}

          </View>
        )}

        <View style={S.buttonRow}>

          <TouchableOpacity
            onPress={preview}
            style={S.secondaryButton}
          >
            <Play
              size={17}
              color={COLORS.primary}
            />

            <Text style={S.secondaryText}>
              Preview
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={stopPreview}
            style={S.secondaryButton}
          >
            <Square
              size={16}
              color={COLORS.primary}
            />

            <Text style={S.secondaryText}>
              Stop
            </Text>
          </TouchableOpacity>

        </View>

        <Text style={S.hint}>
          Preview plays for up to 8 seconds.
        </Text>

      </View>

      {/* VOLUME */}

      <View style={S.section}>

        <View style={S.labelRow}>
          <Volume2
            size={19}
            color={COLORS.primary}
          />

          <Text style={S.label}>
            Ringing volume
          </Text>
        </View>

        <View style={S.volumeRow}>

          <TouchableOpacity
            accessibilityLabel="Decrease alarm volume"
            disabled={prefs.volume <= 10}
            onPress={() =>
              update(
                'volume',
                Math.max(10, prefs.volume - 5),
              )
            }
            style={S.volumeButton}
          >
            <Minus
              size={24}
              color={COLORS.primary}
            />
          </TouchableOpacity>

          <Text style={S.volumeValue}>
            {prefs.volume}%
          </Text>

          <TouchableOpacity
            accessibilityLabel="Increase alarm volume"
            disabled={prefs.volume >= 100}
            onPress={() =>
              update(
                'volume',
                Math.min(100, prefs.volume + 5),
              )
            }
            style={S.volumeButton}
          >
            <Plus
              size={24}
              color={COLORS.primary}
            />
          </TouchableOpacity>

        </View>

        <View style={S.volumeTrack}>
          <View
            style={[
              S.volumeFill,
              {width: `${prefs.volume}%`},
            ]}
          />
        </View>

        <Text style={S.hint}>
          Relative to your phone's alarm volume.
        </Text>

      </View>

      {/* VIBRATION */}

      <View style={S.settingRow}>

        <Vibrate
          size={21}
          color={COLORS.primary}
        />

        <View style={S.flex}>
          <Text style={S.label}>
            Vibration
          </Text>

          <Text style={S.muted}>
            Vibrate while the alarm rings.
          </Text>
        </View>

        <Switch
          value={prefs.vibration}
          onValueChange={value =>
            update('vibration', value)
          }
          trackColor={{
            false: '#CBD5E1',
            true: '#A8DDD1',
          }}
          thumbColor={
            prefs.vibration
              ? COLORS.primary
              : '#FFFFFF'
          }
        />

      </View>

      {/* GRADUAL VOLUME */}

      <View style={S.settingRow}>

        <Volume2
          size={21}
          color={COLORS.primary}
        />

        <View style={S.flex}>
          <Text style={S.label}>
            Gradual volume
          </Text>

          <Text style={S.muted}>
            Increase sound over 30 seconds.
          </Text>
        </View>

        <Switch
          value={prefs.gradual}
          onValueChange={value =>
            update('gradual', value)
          }
          trackColor={{
            false: '#CBD5E1',
            true: '#A8DDD1',
          }}
          thumbColor={
            prefs.gradual
              ? COLORS.primary
              : '#FFFFFF'
          }
        />

      </View>

      {/* SNOOZE */}

      <View style={S.section}>

        <View style={S.labelRow}>
          <Clock
            size={19}
            color={COLORS.primary}
          />

          <Text style={S.label}>
            Snooze duration
          </Text>
        </View>

        <Options
          options={SNOOZE_OPTIONS}
          value={prefs.snoozeMinutes}
          onChange={value =>
            update('snoozeMinutes', value)
          }
        />

      </View>

      {/* RINGING TIMEOUT */}

      <View style={S.section}>

        <View style={S.labelRow}>
          <AlarmClock
            size={19}
            color={COLORS.primary}
          />

          <Text style={S.label}>
            Maximum ringing duration
          </Text>
        </View>

        <Options
          options={DURATION_OPTIONS}
          value={prefs.ringMinutes}
          onChange={value =>
            update('ringMinutes', value)
          }
        />

        <Text style={S.hint}>
          The alarm stops automatically after
          this duration unless dismissed earlier.
        </Text>

      </View>

      {/* CONFIGURATION SUMMARY */}

      <View style={S.summary}>

        <Text style={S.summaryTitle}>
          {dirty
            ? 'Unsaved preferences'
            : 'Saved alarm preferences'}
        </Text>

        <Text style={S.summaryText}>
          {prefs.toneName}
          {' · '}
          {prefs.volume}% volume
        </Text>

        <Text style={S.summaryText}>
          {prefs.vibration
            ? 'Sound and vibration'
            : 'Sound only'}
          {' · '}
          {prefs.snoozeMinutes}m snooze
        </Text>

        <Text style={S.summaryText}>
          {prefs.gradual
            ? 'Gradual volume'
            : 'Immediate volume'}
          {' · '}
          {prefs.ringMinutes}m ringing limit
        </Text>

      </View>

      {/* SAVE BUTTON */}

      <TouchableOpacity
        accessibilityRole="button"
        disabled={busy || !dirty}
        onPress={save}
        style={[
          S.saveButton,
          (busy || !dirty) &&
            S.disabledButton,
        ]}
      >
        <Save
          size={19}
          color={COLORS.white}
        />

        <Text style={S.saveText}>
          {busy
            ? 'Saving...'
            : dirty
              ? 'Save alarm preferences'
              : 'Preferences saved'}
        </Text>
      </TouchableOpacity>

      <Text style={S.hint}>
        Save your preferences before using
        the test alarm.
      </Text>

    </View>
  );
}

// ==========================================
// STYLES
// ==========================================

const S = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 18,
  },

  flex: {
    flex: 1,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  headerIcon: {
    width: 54,
    height: 54,
    borderRadius: 17,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },

  title: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.dark,
  },

  muted: {
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.muted,
  },

  section: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 16,
    gap: 12,
  },

  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  label: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.dark,
  },

  toneSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.light,
    borderRadius: 13,
    padding: 14,
    gap: 10,
  },

  toneName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },

  toneList: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 13,
    overflow: 'hidden',
  },

  toneItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  toneItemSelected: {
    backgroundColor: COLORS.light,
  },

  toneItemText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.dark,
  },

  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },

  secondaryButton: {
    flex: 1,
    minHeight: 43,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  secondaryText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },

  volumeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  volumeButton: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: COLORS.light,
    alignItems: 'center',
    justifyContent: 'center',
  },

  volumeValue: {
    fontSize: 32,
    fontWeight: '800',
    color: COLORS.primary,
    fontVariant: ['tabular-nums'],
  },

  volumeTrack: {
    height: 9,
    backgroundColor: COLORS.light,
    borderRadius: 8,
    overflow: 'hidden',
  },

  volumeFill: {
    height: 9,
    backgroundColor: COLORS.primary,
    borderRadius: 8,
  },

  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 15,
  },

  optionRow: {
    flexDirection: 'row',
    gap: 6,
  },

  option: {
    flex: 1,
    minHeight: 43,
    backgroundColor: COLORS.light,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  optionSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },

  optionText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },

  optionTextSelected: {
    color: COLORS.white,
  },

  summary: {
    backgroundColor: COLORS.light,
    borderRadius: 15,
    padding: 14,
    gap: 5,
  },

  summaryTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primary,
    marginBottom: 3,
  },

  summaryText: {
    fontSize: 12,
    lineHeight: 19,
    color: '#216B46',
  },

  saveButton: {
    minHeight: 49,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },

  disabledButton: {
    opacity: 0.55,
  },

  saveText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.white,
  },

  hint: {
    fontSize: 11,
    lineHeight: 18,
    color: COLORS.muted,
  },
});
