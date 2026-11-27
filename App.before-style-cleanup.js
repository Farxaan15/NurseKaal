
import React, {
  useEffect,
  useState,
  useRef,
 useCallback,
} from 'react';

import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  NativeModules,
  AppState,
  ActivityIndicator,
} from 'react-native';

import {
  load,
  save,
  initial,
} from './src/storage';

import {
  login,
  logout,
} from './src/auth';

const {
  monthly,
  daily,
} = require('./src/localExtraction');

const {
  dateKey,
  daysInMonth,
  classify,
  upcoming,
} = require('./src/engine');

const native = NativeModules.NurseKaalNative;

// --------------------------------------------------
// THEME
// --------------------------------------------------

const C = {
  background: '#F3F8F7',
  card: '#FFFFFF',
  primary: '#087F77',
  dark: '#133E45',
  text: '#14363A',
  muted: '#637D80',
  border: '#DCE8E5',
  day: '#C5EEEE',
  night: '#DDD6FA',
  off: '#D9EED6',
  leave: '#FFE6AF',
  unknown: '#E8EBEC',
  warning: '#FFF0D7',
  warningText: '#995515',
  danger: '#B42318',
  success: '#16794B',
};

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr',
  'May', 'Jun', 'Jul', 'Aug',
  'Sep', 'Oct', 'Nov', 'Dec',
];

const FULL_MONTHS = [
  'January', 'February', 'March',
  'April', 'May', 'June',
  'July', 'August', 'September',
  'October', 'November', 'December',
];

const WEEKDAYS = [
  'Sun', 'Mon', 'Tue',
  'Wed', 'Thu', 'Fri', 'Sat',
];

const QUICK_CODES = [
  'D',
  'N',
  '/',
  'DC',
  'NC',
  'AL',
  'R',
  'RR',
  'DOT',
  'NOT',
  'ACLS',
  'BLS',
  'ASLS',
  'DA',
  'ED',
  'MSC',
  'MIV',
  'SA',
];

const now = new Date();

// --------------------------------------------------
// UTILITIES
// --------------------------------------------------

function cleanName(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(
      /^(?:ER\s+SUP\.?|RN\s*III|RN\s*II|RN\s*I|RN|AHN|HN|PCT)(?=\s|$)\s*/i,
      '',
    )
    .trim();
}

function normalizeCode(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[／⁄∕]/g, '/');
}

function displayCode(value) {
  const code = normalizeCode(value);

  if (code === '/') {
    return 'OFF';
  }

  return code || '?';
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const time = Date.parse(value);

  return (
    Number.isFinite(time) &&
    new Date(time).toISOString().slice(0, 10) === value
  );
}

function shiftColor(code, customCodes) {
  if (!normalizeCode(code)) {
    return C.warning;
  }

  const shift = classify(
    normalizeCode(code),
    customCodes,
  );

  switch (shift.kind) {
    case 'day':
      return C.day;

    case 'night':
      return C.night;

    case 'off':
      return C.off;

    case 'leave':
      return C.leave;

    default:
      return C.unknown;
  }
}

function formatDate(value) {
  if (!validDate(value)) {
    return value || '';
  }

  const [year, month, day] =
    value.split('-').map(Number);

  return new Date(
    year,
    month - 1,
    day,
  ).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatTime(value) {
  if (!Number.isFinite(value)) {
    return 'Not available';
  }

  return new Date(value).toLocaleTimeString(
    'en-US',
    {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    },
  );
}

// --------------------------------------------------
// REUSABLE COMPONENTS
// --------------------------------------------------

function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
  danger = false,
}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      activeOpacity={0.75}
      style={[
        S.button,
        secondary && S.buttonSecondary,
        danger && S.buttonDanger,
        disabled && S.buttonDisabled,
      ]}
    >
      <Text
        style={[
          S.buttonText,
          secondary && {
            color: C.primary,
          },
          danger && {
            color: C.danger,
          },
        ]}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
}

function Field({
  label,
  value,
  onChangeText,
  ...props
}) {
  return (
    <View style={S.field}>
      <Text style={S.label}>
        {label}
      </Text>

      <TextInput
        style={S.input}
        value={String(value ?? '')}
        onChangeText={onChangeText}
        placeholderTextColor={C.muted}
        {...props}
      />
    </View>
  );
}

function Card({children, style}) {
  return (
    <View style={[S.card, style]}>
      {children}
    </View>
  );
}

function Chip({
  text,
  active,
  onPress,
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[
        S.chip,
        active && S.chipActive,
      ]}
    >
      <Text
        style={[
          S.chipText,
          active && {
            color: '#FFFFFF',
          },
        ]}
      >
        {text}
      </Text>
    </TouchableOpacity>
  );
}

function Stat({
  label,
  value,
  color = C.primary,
}) {
  return (
    <View style={S.stat}>
      <Text style={S.muted}>
        {label}
      </Text>

      <Text
        style={[
          S.statValue,
          {color},
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

// --------------------------------------------------
// MAIN APPLICATION
// --------------------------------------------------

export default function App() {
  const [data, setData] =
    useState(initial);

  const [ready, setReady] =
    useState(false);

  const [tab, setTab] =
    useState('Home');

  const [clock, setClock] =
    useState(Date.now());

  const [account, setAccount] =
    useState(null);

  const [busy, setBusy] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState('');

  const scrollRef = useRef(null);

  const importLock = useRef(false);

  const saveLock = useRef(false);

  const shareLock = useRef(false);

  // Calendar state

  const [month, setMonth] =
    useState({
      y: now.getFullYear(),
      m: now.getMonth() + 1,
    });

  const [selected, setSelected] =
    useState(null);

  const [draft, setDraft] =
    useState({
      code: '',
      area: '',
    });

  // Profile state

  const [profileDraft, setProfileDraft] =
    useState(null);

  const [profileSaving, setProfileSaving] =
    useState(false);

  // Import state

  const [queued, setQueued] =
    useState([]);

  const [pending, setPending] =
    useState(null);

  const [importType, setImportType] =
    useState('monthly');

  const [importYear, setImportYear] =
    useState(
      String(now.getFullYear()),
    );

  const [importMonth, setImportMonth] =
    useState(
      String(now.getMonth() + 1),
    );

  const [dutyDate, setDutyDate] =
    useState(
      dateKey(
        now.getFullYear(),
        now.getMonth() + 1,
        now.getDate(),
      ),
    );

  const [dutyCode, setDutyCode] =
    useState('D');

  // Compact review state

  const [reviewDate, setReviewDate] =
    useState(null);

  const [reviewFilter, setReviewFilter] =
    useState('all');

  // ------------------------------------------------
  // INITIALIZATION
  // ------------------------------------------------

  useEffect(() => {
    load()
      .then(result => {
        setData({
          ...initial,
          ...result,
          profile: {
            ...initial.profile,
            ...result?.profile,
          },
          shifts: result?.shifts || {},
          imports: result?.imports || [],
        });
      })
      .catch(e => {
        setError(String(e));
      })
      .finally(() => {
        setReady(true);
      });

    const timer = setInterval(() => {
      setClock(Date.now());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const profile = data.profile;

  const profileComplete = Boolean(
    String(profile.id || '').trim() &&
    String(profile.name || '').trim(),
  );

  // ------------------------------------------------
  // LOCAL STORAGE
  // ------------------------------------------------

  async function commit(nextData) {
    try {
      await save(nextData);
      setData(nextData);

      return true;
    } catch (e) {
      Alert.alert(
        'Save failed',
        String(e),
      );

      return false;
    }
  }

const navigate = useCallback(destination => {
  setTab(destination);

  scrollRef.current?.scrollTo({
    y: 0,
    animated: false,
  });
}, []);

  // ------------------------------------------------
  // PROFILE MANAGEMENT
  // ------------------------------------------------

  function openProfile() {
    setProfileDraft({
      ...profile,
    });
  }

  async function saveProfile() {
    if (profileSaving) {
      return;
    }

    const input =
      profileDraft || profile;

    const id = String(input.id || '')
      .trim();

    const name = cleanName(input.name);

    if (!id || !name) {
      Alert.alert(
        'Complete your profile',
        'Employee ID and roster name are required.',
      );

      return;
    }

    const identityChanged =
      id !== String(profile.id || '').trim() ||
      name !== cleanName(profile.name);

    if (
      Object.keys(data.shifts).length > 0 &&
      identityChanged
    ) {
      Alert.alert(
        'Existing schedule',
        'This version supports one nurse per device. Changing identity could mix two different schedules.',
      );

      return;
    }

    setProfileSaving(true);

    try {
      const updated = {
        ...data,
        profile: {
          ...profile,
          ...input,
          id,
          name,
        },
      };

      const success =
        await commit(updated);

      if (success) {
        setProfileDraft(null);

        if (queued.length > 0) {
          navigate('Import');
        }
      }
    } finally {
      setProfileSaving(false);
    }
  }

  function editProfile(key, value) {
    commit({
      ...data,
      profile: {
        ...profile,
        [key]: value,
      },
    });
  }

  // ------------------------------------------------
  // CALENDAR MANAGEMENT
  // ------------------------------------------------

  function moveMonth(amount) {
    const date = new Date(
      month.y,
      month.m - 1 + amount,
      1,
    );

    setMonth({
      y: date.getFullYear(),
      m: date.getMonth() + 1,
    });

    setSelected(null);
  }

  function editCalendarDate(date) {
    setSelected(date);

    setDraft({
      code: '',
      area: '',
      ...data.shifts[date],
    });
  }

  async function saveShift() {
    const code = normalizeCode(
      draft.code,
    );

    if (!selected || !code) {
      Alert.alert(
        'Enter a shift code',
      );

      return;
    }

    const updated = {
      ...data,
      shifts: {
        ...data.shifts,
        [selected]: {
          ...draft,
          code,
          area: String(
            draft.area || '',
          ).trim(),
          confirmed: true,
        },
      },
    };

    const success =
      await commit(updated);

    if (success) {
      setSelected(null);
    }
  }

  function deleteShift() {
    Alert.alert(
      'Delete shift?',
      'This date will become unassigned, not OFF.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const shifts = {
              ...data.shifts,
            };

            delete shifts[selected];

            const success =
              await commit({
                ...data,
                shifts,
              });

            if (success) {
              setSelected(null);
            }
          },
        },
      ],
    );
  }

  // ------------------------------------------------
  // FILE IMPORT
  // ------------------------------------------------

  

const importFiles = useCallback(
  async (shared = false) => {
    if (
      importLock.current ||
      shareLock.current
    ) {
      return;
    }

    if (!native) {
      Alert.alert(
        'Native import unavailable',
        'Install the updated Android module.',
      );

      return;
    }

    if (pending) {
      if (!shared) {
        Alert.alert(
          'Review in progress',
          'Save or cancel the current import first.',
        );
      }

      return;
    }

    shareLock.current = true;

    try {
      const files = shared
        ? await native.consumeShared()
        : await native.pickFiles();

      if (
        Array.isArray(files) &&
        files.length > 0
      ) {
        setQueued(files);
        setPending(null);
        setReviewDate(null);

        navigate('Import');
      }
    } catch (e) {
      Alert.alert(
        'Import failed',
        String(e),
      );
    } finally {
      shareLock.current = false;
    }
  },
  [pending, navigate],
);


  // Receive WhatsApp shares.

  

// Receive WhatsApp shares.
useEffect(() => {
  if (!ready || !native) {
    return;
  }

  let cancelled = false;

  const checkShared = async () => {
    try {
      if (
        cancelled ||
        pending ||
        importLock.current ||
        shareLock.current
      ) {
        return;
      }

      const hasShared =
        await native.hasShared();

      if (hasShared && !cancelled) {
        await importFiles(true);
      }
    } catch (shareError) {
  if (__DEV__) {
    console.warn(
      '[NurseKaal] Shared-file check failed:',
      shareError,
    );
  }
}
  };

  checkShared();

  const subscription =
    AppState.addEventListener(
      'change',
      state => {
        if (state === 'active') {
          checkShared();
        }
      },
    );

  return () => {
    cancelled = true;
    subscription.remove();
  };
}, [ready, pending, importFiles]);


  // ------------------------------------------------
  // LOCAL EXTRACTION
  // ------------------------------------------------

  async function processFiles(
    sourceFiles = queued,
  ) {
    if (importLock.current) {
      return;
    }

    if (!profileComplete) {
      openProfile();
      return;
    }

    if (!sourceFiles.length) {
      Alert.alert(
        'Select a document first',
      );

      return;
    }

    if (!native) {
      Alert.alert(
        'Native extraction unavailable',
      );

      return;
    }

    importLock.current = true;
    setBusy(true);

    try {
      const pages = [];

      // Existing native recognition interface.
      // Keep the current native implementation.

      for (const file of sourceFiles) {
        const raw = await native.recognize(
          file.uri,
        );

        const result =
          typeof raw === 'string'
            ? JSON.parse(raw)
            : raw;

        if (!Array.isArray(result)) {
          throw new Error(
            'Unexpected recognition response.',
          );
        }

        for (const page of result) {
          pages.push({
            ...page,
            page:
              file.name +
              ' / ' +
              page.page,
          });
        }
      }

      const extracted =
        importType === 'monthly'
          ? await monthly(
              pages,
              profile,
              Number(importYear),
              Number(importMonth),
            )
          : await daily(
              pages,
              profile,
              dutyDate,
              dutyCode,
            );

      if (
        !Array.isArray(extracted.records) ||
        !extracted.records.length
      ) {
        throw new Error(
          'No schedule records were extracted.',
        );
      }

      const records =
        extracted.records.map(record => ({
          ...record,
          code: normalizeCode(record.code),
          area: record.area || '',
        }));

      const result = {
        ...extracted,
        records,
        detectedName: cleanName(
          extracted.detectedName,
        ),
        files: sourceFiles,
        profileId: profile.id,
        profileName: profile.name,
        year: Number(importYear),
        month: Number(importMonth),
      };

      setPending(result);
      setQueued([]);

      const missing =
        records.find(
          record => !record.code,
        );

      setReviewDate(
        missing?.date ||
        records[0]?.date ||
        null,
      );

      setReviewFilter('all');

      scrollRef.current?.scrollTo({
        y: 0,
        animated: true,
      });

    } catch (e) {
      Alert.alert(
        'Local extraction failed',
        String(e),
      );
    } finally {
      importLock.current = false;
      setBusy(false);
    }
  }

  // ------------------------------------------------
  // REVIEW MANAGEMENT
  // ------------------------------------------------

  function updateReviewRecord(
    date,
    changes,
  ) {
    setPending(previous => {
      if (!previous) {
        return previous;
      }

      return {
        ...previous,
        records: previous.records.map(
          record => {
            if (record.date !== date) {
              return record;
            }

            return {
              ...record,
              ...changes,
              uncertain: true,
              manuallyEdited: true,
              manuallyVerified: false,
            };
          },
        ),
      };
    });
  }

  function setReviewCode(date, code) {
    updateReviewRecord(
      date,
      {
        code: String(code || '')
          .toUpperCase()
          .replace(/[／⁄∕]/g, '/'),
      },
    );
  }

  function nextMissingShift() {
    const records =
      pending?.records || [];

    const missing = records.filter(
      record =>
        !normalizeCode(record.code),
    );

    if (!missing.length) {
      Alert.alert(
        'All shifts populated',
        'Compare the complete schedule with the original before saving.',
      );

      return;
    }

    const next =
      missing.find(
        record =>
          record.date > reviewDate,
      ) || missing[0];

    setReviewDate(next.date);
  }

  function cancelReview() {
    Alert.alert(
      'Cancel this review?',
      'Your previously saved calendar will not be affected.',
      [
        {
          text: 'Continue review',
          style: 'cancel',
        },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            setPending(null);
            setReviewDate(null);
          },
        },
      ],
    );
  }

  // ------------------------------------------------
  // VERIFY AND SAVE IMPORT
  // ------------------------------------------------

  function confirmImport() {
    if (!pending || saving) {
      return;
    }

    const records = pending.records;

    if (!records.length) {
      Alert.alert(
        'No records to save',
      );

      return;
    }

    const missing = records.filter(
      record =>
        !normalizeCode(record.code),
    );

    if (missing.length > 0) {
      setReviewDate(missing[0].date);
      setReviewFilter('missing');

      Alert.alert(
        'Complete missing shifts',
        'The following dates still need a shift code:\n\n' +
          missing
            .map(record => record.date)
            .join('\n'),
      );

      return;
    }

    // No need to individually confirm 31 rows.
    // The user confirms the complete roster.

    const unknown = records.filter(
      record =>
        classify(
          normalizeCode(record.code),
          profile.codes,
        ).kind === 'unknown',
    );

    const unknownMessage =
      unknown.length > 0
        ? '\n\nSome codes do not have configured shift times: ' +
          [
            ...new Set(
              unknown.map(
                record =>
                  normalizeCode(record.code),
              ),
            ),
          ].join(', ') +
          '. They will be saved without calculated alarms.'
        : '';

    Alert.alert(
      'Verify and save schedule',
      'Confirm that you have compared the employee identity, month, dates and all shift codes against the original document.' +
        unknownMessage,
      [
        {
          text: 'Keep reviewing',
          style: 'cancel',
        },
        {
          text: 'Confirm and save',
          onPress: () =>
            applyImport(pending),
        },
      ],
    );
  }

  async function applyImport(
    reviewedImport,
  ) {
    if (
      saveLock.current ||
      !reviewedImport
    ) {
      return;
    }

    saveLock.current = true;
    setSaving(true);

    try {
      if (
        profile.id !==
          reviewedImport.profileId ||
        profile.name !==
          reviewedImport.profileName
      ) {
        throw new Error(
          'Profile changed. Import the document again.',
        );
      }

      if (
        reviewedImport.detectedId &&
        String(
          reviewedImport.detectedId,
        ).trim() !==
          String(profile.id).trim()
      ) {
        throw new Error(
          'Detected employee ID does not match your profile.',
        );
      }

      const records =
        reviewedImport.records;

      if (!records.length) {
        throw new Error(
          'No records to save.',
        );
      }

      const shifts = {
        ...data.shifts,
      };

      const seen = new Set();

      for (const record of records) {
        const date = record.date;

        const code = normalizeCode(
          record.code,
        );

        if (!validDate(date)) {
          throw new Error(
            'Invalid date: ' + date,
          );
        }

        if (seen.has(date)) {
          throw new Error(
            'Duplicate date: ' + date,
          );
        }

        if (!code) {
          throw new Error(
            'Missing shift on ' + date,
          );
        }

        if (
          reviewedImport.type ===
          'monthly'
        ) {
          const [y, m] = date
            .split('-')
            .map(Number);

          if (
            y !== reviewedImport.year ||
            m !== reviewedImport.month
          ) {
            throw new Error(
              'Date outside selected roster month: ' +
                date,
            );
          }
        }

        seen.add(date);

        const old = shifts[date];

        const kind = classify(
          code,
          profile.codes,
        ).kind;

        const area = String(
          record.area || '',
        ).trim();

        if (
          reviewedImport.type ===
          'daily'
        ) {
          if (
            !['day', 'night'].includes(kind)
          ) {
            throw new Error(
              'Daily assignment requires a day or night shift.',
            );
          }

          if (!area) {
            throw new Error(
              'Enter the duty area for ' +
                date,
            );
          }

          if (
            old &&
            classify(
              old.code,
              profile.codes,
            ).kind !== kind
          ) {
            throw new Error(
              'Daily assignment conflicts with your monthly schedule on ' +
                date +
                '. Correct the calendar first.',
            );
          }
        }

        // Explicit whole-roster confirmation
        // replaces individual row confirmations.

        shifts[date] = {
          ...old,

          code:
            reviewedImport.type ===
              'daily' && old
              ? old.code
              : code,

          area:
            reviewedImport.type ===
            'daily'
              ? area
              : old?.code === code
                ? old.area || ''
                : '',

          confirmed: true,

          manuallyVerified: true,

          source: record.evidence || '',

          updatedAt:
            new Date().toISOString(),
        };
      }

      // A monthly import must cover the
      // selected month's dates exactly.

      if (
        reviewedImport.type ===
        'monthly'
      ) {
        const expected = daysInMonth(
          reviewedImport.year,
          reviewedImport.month,
        );

        if (seen.size !== expected) {
          throw new Error(
            'The monthly roster is incomplete. Expected ' +
              expected +
              ' dates, received ' +
              seen.size +
              '.',
          );
        }
      }

      const updated = {
        ...data,

        shifts,

        imports: [
          {
            id: String(Date.now()),

            name: reviewedImport.files
              .map(file => file.name)
              .join(', '),

            type: reviewedImport.type,

            date: new Date().toISOString(),

            count: seen.size,
          },

          ...data.imports,
        ],
      };

      await save(updated);
      setData(updated);

      const firstDate =
        [...seen].sort()[0];

      const [year, monthNumber] =
        firstDate.split('-').map(Number);

      setMonth({
        y: year,
        m: monthNumber,
      });

      setPending(null);
      setReviewDate(null);
      setSelected(null);

      navigate('Calendar');

      Alert.alert(
        'Schedule saved',
        seen.size +
          ' dates were successfully saved on your device.',
      );

    } catch (e) {
      Alert.alert(
        'Cannot save import',
        e.message || String(e),
      );
    } finally {
      setSaving(false);
      saveLock.current = false;
    }
  }

  // ------------------------------------------------
  // DERIVED VALUES
  // ------------------------------------------------

  const next = upcoming(
    data.shifts,
    profile,
    clock,
  );

  const remaining = next
    ? Math.max(0, next.start - clock)
    : 0;

  const remainingHours = Math.floor(
    remaining / 3600000,
  );

  const remainingMinutes =
    Math.floor(
      remaining / 60000,
    ) % 60;

  const remainingSeconds =
    Math.floor(
      remaining / 1000,
    ) % 60;

  const reviewRecords =
    pending?.records || [];

  const missingRecords =
    reviewRecords.filter(
      record =>
        !normalizeCode(record.code),
    );

  const activeReview =
    reviewRecords.find(
      record =>
        record.date === reviewDate,
    ) || null;

  const reviewYear =
    pending?.year ||
    Number(importYear);

  const reviewMonth =
    pending?.month ||
    Number(importMonth);

  // ------------------------------------------------
  // LOADING
  // ------------------------------------------------

  if (!ready) {
    return (
      <SafeAreaView style={S.screen}>
        <View style={S.loading}>
          <ActivityIndicator
            size="large"
            color={C.primary}
          />

          <Text style={S.brand}>
            NurseKaal
          </Text>

          <Text style={S.muted}>
            Preparing your schedule...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // ------------------------------------------------
  // FIRST-LAUNCH ONBOARDING
  // ------------------------------------------------

  const setup =
    profileDraft ||
    (!profileComplete ? profile : null);

  if (setup) {
    return (
      <SafeAreaView style={S.screen}>
        <ScrollView
          contentContainerStyle={S.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={S.brand}>
            NurseKaal
          </Text>

          <Text style={S.tagline}>
            YOUR SHIFT. YOUR PEACE OF MIND.
          </Text>

          <Text style={S.heading}>
            Make it yours.
          </Text>

          <Text style={S.muted}>
            Set up your personal nursing
            profile. Your roster identity
            stays on this phone.
          </Text>

          {queued.length > 0 && (
            <Card>
              <Text style={S.title}>
                {queued.length} document(s)
                ready
              </Text>

              <Text style={S.muted}>
                Your selected documents will
                be waiting after setup.
              </Text>
            </Card>
          )}

          <Card>
            <Field
              label="Employee ID *"
              value={setup.id}
              onChangeText={id =>
                setProfileDraft({
                  ...setup,
                  id,
                })
              }
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Employee ID from roster"
            />

            <Field
              label="Full roster name *"
              value={setup.name}
              onChangeText={name =>
                setProfileDraft({
                  ...setup,
                  name,
                })
              }
              placeholder="Name as printed"
            />

            <Field
              label="Daily roster aliases"
              value={setup.aliases || ''}
              onChangeText={aliases =>
                setProfileDraft({
                  ...setup,
                  aliases,
                })
              }
              placeholder="Separate aliases with commas"
            />

            <Field
              label="Hospital"
              value={setup.hospital}
              onChangeText={hospital =>
                setProfileDraft({
                  ...setup,
                  hospital,
                })
              }
              placeholder="Optional"
            />

            <View style={S.row}>
              <Stat
                label="Day duty"
                value="07:00"
              />

              <Stat
                label="Night duty"
                value="19:00"
              />
            </View>

            <Button
              title={
                profileSaving
                  ? 'Saving...'
                  : 'Save profile and continue'
              }
              disabled={profileSaving}
              onPress={saveProfile}
            />

            {profileComplete && (
              <Button
                secondary
                title="Cancel"
                onPress={() =>
                  setProfileDraft(null)
                }
              />
            )}
          </Card>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ------------------------------------------------
  // HOME SCREEN
  // ------------------------------------------------

  function renderHome() {
    const today = dateKey(
      new Date(clock).getFullYear(),
      new Date(clock).getMonth() + 1,
      new Date(clock).getDate(),
    );

    const todayShift =
      data.shifts[today];

    return (
      <>
        <Text style={S.heading}>
          Hello, {profile.name.split(' ')[0]}.
        </Text>

        <Text style={S.muted}>
          Your working life, organized.
        </Text>

        <View style={S.hero}>
          <Text style={S.heroLabel}>
            NEXT CONFIRMED SHIFT
          </Text>

          <Text style={S.heroTitle}>
            {next
              ? classify(
                  next.code,
                  profile.codes,
                ).kind === 'night'
                ? 'Night duty'
                : 'Day duty'
              : 'No upcoming shift'}
          </Text>

          <Text style={S.heroText}>
            {next
              ? formatDate(next.date) +
                ' · ' +
                formatTime(next.start)
              : 'Import a roster or add a shift.'}
          </Text>

          {next && (
            <>
              <Text style={S.countdown}>
                {remainingHours}h{' '}
                {remainingMinutes}m{' '}
                {remainingSeconds}s
              </Text>

              <Text style={S.heroText}>
                {next.area ||
                  'Duty area not assigned yet'}
              </Text>
            </>
          )}
        </View>

        <Card>
          <Text style={S.title}>
            Today's schedule
          </Text>

          <Text style={S.big}>
            {todayShift
              ? displayCode(todayShift.code)
              : 'Not imported'}
          </Text>

          <Text style={S.muted}>
            {todayShift?.area ||
              'No clinical assignment saved.'}
          </Text>
        </Card>

        <Card>
          <Text style={S.title}>
            Wake-up plan
          </Text>

          <Text style={S.big}>
            {next
              ? formatTime(next.alarm)
              : 'Not calculated'}
          </Text>

          <Text style={S.muted}>
            {next
              ? new Date(
                  next.alarm,
                ).toLocaleDateString()
              : ''}
          </Text>

          <Text style={S.muted}>
            Calculated wake-up time only.
            Actual ringing alarms are not
            enabled in this version.
          </Text>
        </Card>

        <Button
          title="Import a roster"
          onPress={() =>
            navigate('Import')
          }
        />

        <Button
          secondary
          title="Open calendar"
          onPress={() =>
            navigate('Calendar')
          }
        />
      </>
    );
  }

  // ------------------------------------------------
  // CALENDAR SCREEN
  // ------------------------------------------------

  function renderCalendar() {
    const total = daysInMonth(
      month.y,
      month.m,
    );

    const leading = new Date(
      month.y,
      month.m - 1,
      1,
    ).getDay();

    const monthRecords =
      Object.entries(data.shifts)
        .filter(([date]) =>
          date.startsWith(
            `${month.y}-${String(
              month.m,
            ).padStart(2, '0')}-`,
          ),
        );

    const countKind = kind =>
      monthRecords.filter(
        ([, shift]) =>
          classify(
            shift.code,
            profile.codes,
          ).kind === kind,
      ).length;

    return (
      <>
        <Text style={S.heading}>
          My calendar
        </Text>

        <View style={S.row}>
          <Button
            secondary
            title="‹"
            onPress={() => moveMonth(-1)}
          />

          <Text style={S.title}>
            {FULL_MONTHS[month.m - 1]}{' '}
            {month.y}
          </Text>

          <Button
            secondary
            title="›"
            onPress={() => moveMonth(1)}
          />
        </View>

        <Card>
          <View style={S.grid}>
            {WEEKDAYS.map(day => (
              <Text
                key={day}
                style={S.weekday}
              >
                {day}
              </Text>
            ))}

            {Array.from(
              {length: leading},
              (_, index) => (
                <View
                  key={'empty-' + index}
                  style={S.emptyCell}
                />
              ),
            )}

            {Array.from(
              {length: total},
              (_, index) => {
                const day = index + 1;

                const key = dateKey(
                  month.y,
                  month.m,
                  day,
                );

                const shift =
                  data.shifts[key];

                return (
                  <View
                    key={key}
                    style={S.cellContainer}
                  >
                    <TouchableOpacity
                      onPress={() =>
                        editCalendarDate(key)
                      }
                      style={[
                        S.cell,
                        {
                          backgroundColor: shift
                            ? shiftColor(
                                shift.code,
                                profile.codes,
                              )
                            : C.card,
                          borderColor:
                            selected === key
                              ? C.primary
                              : C.border,
                        },
                      ]}
                    >
                      <Text style={S.day}>
                        {day}
                      </Text>

                      <Text
                        style={S.code}
                        numberOfLines={1}
                      >
                        {shift
                          ? displayCode(
                              shift.code,
                            )
                          : '—'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              },
            )}
          </View>

          <Text style={S.muted}>
            — means not imported.
            It is not an off day.
          </Text>
        </Card>

        <View style={S.row}>
          <Stat
            label="Day"
            value={countKind('day')}
          />

          <Stat
            label="Night"
            value={countKind('night')}
          />

          <Stat
            label="Off"
            value={countKind('off')}
          />
        </View>

        {selected && (
          <Card>
            <Text style={S.title}>
              {formatDate(selected)}
            </Text>

            <Field
              label="Shift code"
              value={draft.code}
              onChangeText={code =>
                setDraft(previous => ({
                  ...previous,
                  code: code.toUpperCase(),
                }))
              }
              autoCapitalize="characters"
            />

            <View style={S.wrap}>
              {QUICK_CODES.map(code => (
                <Chip
                  key={code}
                  text={displayCode(code)}
                  active={
                    normalizeCode(
                      draft.code,
                    ) === code
                  }
                  onPress={() =>
                    setDraft(previous => ({
                      ...previous,
                      code,
                    }))
                  }
                />
              ))}
            </View>

            <Field
              label="Duty area"
              value={draft.area || ''}
              onChangeText={area =>
                setDraft(previous => ({
                  ...previous,
                  area,
                }))
              }
            />

            <Button
              title="Save shift"
              onPress={saveShift}
            />

            <Button
              secondary
              danger
              title="Delete shift"
              onPress={deleteShift}
            />

            <Button
              secondary
              title="Cancel"
              onPress={() =>
                setSelected(null)
              }
            />
          </Card>
        )}
      </>
    );
  }

  // ------------------------------------------------
  // MONTHLY IMPORT REVIEW
  // ------------------------------------------------

  function renderReview() {
    if (!pending) {
      return null;
    }

    const monthlyReview =
      pending.type === 'monthly';

    const reviewMap = new Map(
      reviewRecords.map(record => [
        record.date,
        record,
      ]),
    );

    const leading = monthlyReview
      ? new Date(
          reviewYear,
          reviewMonth - 1,
          1,
        ).getDay()
      : 0;

    const visibleRecords =
      reviewFilter === 'missing'
        ? missingRecords
        : reviewRecords;

    return (
      <>
        <Text style={S.heading}>
          Review your roster
        </Text>

        <Card>
          <Text style={S.title}>
            {cleanName(
              pending.detectedName ||
                profile.name,
            )}
          </Text>

          <Text style={S.muted}>
            Employee ID: {profile.id}
          </Text>

          <Text
            style={[
              S.label,
              {
                color:
                  pending.identity ===
                  'id_and_name'
                    ? C.success
                    : C.warningText,
              },
            ]}
          >
            {pending.identity ===
            'id_and_name'
              ? 'Employee ID and name matched'
              : 'Verify detected identity'}
          </Text>

          <Text style={S.muted}>
            {monthlyReview
              ? FULL_MONTHS[
                  reviewMonth - 1
                ] +
                ' ' +
                reviewYear
              : 'Daily assignment'}
          </Text>
        </Card>

        <View style={S.row}>
          <Stat
            label="Populated"
            value={
              reviewRecords.length -
              missingRecords.length
            }
          />

          <Stat
            label="Missing"
            value={missingRecords.length}
            color={
              missingRecords.length
                ? C.warningText
                : C.success
            }
          />

          <Stat
            label="Total"
            value={reviewRecords.length}
          />
        </View>

        {missingRecords.length > 0 && (
          <View style={S.warningCard}>
            <Text style={S.warningText}>
              {missingRecords.length} shift
              codes need correction.
              Tap an amber date and choose
              the correct shift.
            </Text>
          </View>
        )}

        <Card>
          <View style={S.wrap}>
            <Chip
              text="All dates"
              active={
                reviewFilter === 'all'
              }
              onPress={() =>
                setReviewFilter('all')
              }
            />

            <Chip
              text={
                'Missing (' +
                missingRecords.length +
                ')'
              }
              active={
                reviewFilter === 'missing'
              }
              onPress={() =>
                setReviewFilter('missing')
              }
            />
          </View>

          <View style={S.grid}>
            {monthlyReview &&
              reviewFilter === 'all' &&
              WEEKDAYS.map(day => (
                <Text
                  key={day}
                  style={S.weekday}
                >
                  {day}
                </Text>
              ))}

            {monthlyReview &&
              reviewFilter === 'all' &&
              Array.from(
                {length: leading},
                (_, index) => (
                  <View
                    key={'blank-' + index}
                    style={S.emptyCell}
                  />
                ),
              )}

            {(
              monthlyReview &&
              reviewFilter === 'all'
                ? Array.from(
                    {
                      length: daysInMonth(
                        reviewYear,
                        reviewMonth,
                      ),
                    },
                    (_, index) => {
                      const date = dateKey(
                        reviewYear,
                        reviewMonth,
                        index + 1,
                      );

                      return (
                        reviewMap.get(date) ||
                        {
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

              const isMissing =
                !normalizeCode(record.code);

              return (
                <View
                  key={date}
                  style={S.cellContainer}
                >
                  <TouchableOpacity
                    disabled={
                      record.unavailable
                    }
                    onPress={() =>
                      setReviewDate(date)
                    }
                    style={[
                      S.cell,
                      {
                        backgroundColor:
                          shiftColor(
                            record.code,
                            profile.codes,
                          ),

                        borderColor:
                          reviewDate === date
                            ? C.primary
                            : isMissing
                              ? '#D9A441'
                              : C.border,

                        borderWidth:
                          reviewDate === date
                            ? 2
                            : 1,
                      },
                    ]}
                  >
                    <Text style={S.day}>
                      {Number(
                        date.slice(-2),
                      )}
                    </Text>

                    <Text
                      style={S.code}
                      numberOfLines={1}
                    >
                      {displayCode(
                        record.code,
                      )}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>

          <Text style={S.muted}>
            Amber cells require a shift
            code. Other cells also need
            comparison with the source.
          </Text>
        </Card>

        {activeReview && (
          <Card>
            <Text style={S.title}>
              {formatDate(
                activeReview.date,
              )}
            </Text>

            <Text style={S.muted}>
              Select the correct shift.
            </Text>

            <View style={S.wrap}>
              {QUICK_CODES.map(code => (
                <Chip
                  key={code}
                  text={displayCode(code)}
                  active={
                    normalizeCode(
                      activeReview.code,
                    ) === code
                  }
                  onPress={() =>
                    setReviewCode(
                      activeReview.date,
                      code,
                    )
                  }
                />
              ))}
            </View>

            <Field
              label="Custom shift code"
              value={activeReview.code}
              onChangeText={code =>
                setReviewCode(
                  activeReview.date,
                  code,
                )
              }
              autoCapitalize="characters"
              placeholder="Enter original roster code"
            />

            {!monthlyReview && (
              <Field
                label="Clinical assignment"
                value={
                  activeReview.area || ''
                }
                onChangeText={area =>
                  updateReviewRecord(
                    activeReview.date,
                    {area},
                  )
                }
                placeholder="e.g. Trauma Bay 2"
              />
            )}

            {!!activeReview.evidence && (
              <Text style={S.muted}>
                {activeReview.evidence}
              </Text>
            )}

            <Button
              secondary
              title="Next missing shift →"
              disabled={
                missingRecords.length === 0
              }
              onPress={nextMissingShift}
            />
          </Card>
        )}

        <Card>
          <Text style={S.title}>
            Final verification
          </Text>

          <Text style={S.muted}>
            Compare the complete calendar
            with your original roster.
            You can confirm all dates
            together instead of reviewing
            31 separate cards.
          </Text>

          <Button
            title={
              saving
                ? 'Saving schedule...'
                : 'Verify and save schedule'
            }
            disabled={saving || busy}
            onPress={confirmImport}
          />

          <Button
            secondary
            title="Extract again"
            disabled={busy || saving}
            onPress={() =>
              processFiles(pending.files)
            }
          />

          <Button
            secondary
            danger
            title="Cancel review"
            disabled={saving}
            onPress={cancelReview}
          />
        </Card>

        <Card>
          <Text style={S.label}>
            Extraction details
          </Text>

          {(pending.warnings || [])
            .filter(
              message =>
                !/cells require manual entry/i
                  .test(message),
            )
            .map((message, index) => (
              <Text
                key={index}
                style={S.muted}
              >
                • {message}
              </Text>
            ))}

          <Text style={S.muted}>
            Current missing cells:{' '}
            {missingRecords.length}
          </Text>
        </Card>
      </>
    );
  }

  // ------------------------------------------------
  // IMPORT SCREEN
  // ------------------------------------------------

  function renderImport() {
    if (pending) {
      return renderReview();
    }

    return (
      <>
        <Text style={S.heading}>
          Import schedule
        </Text>

        <Text style={S.muted}>
          Private on-device extraction.
          No network required.
        </Text>

        <Card>
          <Text style={S.title}>
            Roster identity
          </Text>

          <Text style={S.label}>
            {profile.name}
          </Text>

          <Text style={S.muted}>
            Employee ID: {profile.id}
          </Text>

          {!!profile.aliases && (
            <Text style={S.muted}>
              Aliases: {profile.aliases}
            </Text>
          )}

          <Button
            secondary
            title="Change roster identity"
            disabled={busy}
            onPress={openProfile}
          />
        </Card>

        <Button
          title="Choose PDFs or screenshots"
          disabled={busy}
          onPress={() => importFiles()}
        />

        {queued.length > 0 && (
          <Card>
            <Text style={S.title}>
              {queued.length} selected file(s)
            </Text>

            {queued.map((file, index) => (
              <Text
                key={index}
                style={S.muted}
              >
                {file.name}
              </Text>
            ))}

            <View style={S.wrap}>
              <Chip
                text="Monthly"
                active={
                  importType === 'monthly'
                }
                onPress={() =>
                  !busy &&
                  setImportType('monthly')
                }
              />

              <Chip
                text="Daily"
                active={
                  importType === 'daily'
                }
                onPress={() =>
                  !busy &&
                  setImportType('daily')
                }
              />
            </View>

            {importType === 'monthly' ? (
              <>
                <Field
                  label="Roster year"
                  value={importYear}
                  onChangeText={setImportYear}
                  keyboardType="number-pad"
                  editable={!busy}
                />

                <Text style={S.label}>
                  Roster month
                </Text>

                <View style={S.monthGrid}>
                  {MONTHS.map(
                    (label, index) => (
                      <TouchableOpacity
                        key={label}
                        disabled={busy}
                        onPress={() =>
                          setImportMonth(
                            String(index + 1),
                          )
                        }
                        style={[
                          S.monthButton,
                          Number(
                            importMonth,
                          ) === index + 1 &&
                            S.monthButtonActive,
                        ]}
                      >
                        <Text
                          style={[
                            S.chipText,
                            Number(
                              importMonth,
                            ) === index + 1 && {
                              color: 'white',
                            },
                          ]}
                        >
                          {label}
                        </Text>
                      </TouchableOpacity>
                    ),
                  )}
                </View>

                <Text style={S.muted}>
                  Selected period:{' '}
                  {FULL_MONTHS[
                    Number(importMonth) - 1
                  ]}{' '}
                  {importYear}
                </Text>

                <Text style={S.muted}>
                  Select the month printed
                  on the document.
                </Text>
              </>
            ) : (
              <>
                <Field
                  label="Duty date"
                  value={dutyDate}
                  onChangeText={setDutyDate}
                  placeholder="YYYY-MM-DD"
                  editable={!busy}
                />

                <View style={S.wrap}>
                  <Chip
                    text="Day duty"
                    active={dutyCode === 'D'}
                    onPress={() =>
                      !busy &&
                      setDutyCode('D')
                    }
                  />

                  <Chip
                    text="Night duty"
                    active={dutyCode === 'N'}
                    onPress={() =>
                      !busy &&
                      setDutyCode('N')
                    }
                  />
                </View>
              </>
            )}

            {busy && (
              <View style={S.processing}>
                <ActivityIndicator
                  size="large"
                  color={C.primary}
                />

                <Text style={S.label}>
                  Reading your schedule...
                </Text>

                <Text style={S.muted}>
                  All processing is local.
                </Text>
              </View>
            )}

            <Button
              title={
                busy
                  ? 'Extracting...'
                  : 'Extract locally'
              }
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

        <Card>
          <Text style={S.title}>
            Share from WhatsApp
          </Text>

          <Text style={S.muted}>
            1. Open the hospital roster.
          </Text>

          <Text style={S.muted}>
            2. Tap Share.
          </Text>

          <Text style={S.muted}>
            3. Select NurseKaal.
          </Text>

          <Text style={S.muted}>
            4. Review and save your schedule.
          </Text>
        </Card>

        <Card style={{backgroundColor: '#E5F3EC'}}>
          <Text style={S.title}>
            Private extraction
          </Text>

          <Text style={S.muted}>
            Your roster is processed locally.
            It is not sent to Firebase or an
            external AI service.
          </Text>
        </Card>
      </>
    );
  }

  // ------------------------------------------------
  // FILE HISTORY
  // ------------------------------------------------

  function renderFiles() {
    return (
      <>
        <Text style={S.heading}>
          My imports
        </Text>

        <Text style={S.muted}>
          Your local import history.
          Removing history does not remove
          confirmed calendar shifts.
        </Text>

        {!data.imports.length && (
          <Card>
            <Text style={S.title}>
              No imports yet
            </Text>

            <Button
              title="Import schedule"
              onPress={() =>
                navigate('Import')
              }
            />
          </Card>
        )}

        {data.imports.map(item => (
          <Card key={item.id}>
            <Text style={S.title}>
              {item.name}
            </Text>

            <Text style={S.muted}>
              {item.count} dates ·{' '}
              {new Date(
                item.date,
              ).toLocaleDateString()}
            </Text>

            <Button
              secondary
              danger
              title="Remove history"
              onPress={() =>
                Alert.alert(
                  'Remove import history?',
                  'Saved calendar shifts will remain.',
                  [
                    {
                      text: 'Cancel',
                      style: 'cancel',
                    },
                    {
                      text: 'Remove',
                      onPress: () =>
                        commit({
                          ...data,
                          imports:
                            data.imports.filter(
                              value =>
                                value.id !==
                                item.id,
                            ),
                        }),
                    },
                  ],
                )
              }
            />
          </Card>
        ))}
      </>
    );
  }

  // ------------------------------------------------
  // SETTINGS
  // ------------------------------------------------

  function renderSettings() {
    return (
      <>
        <Text style={S.heading}>
          Settings
        </Text>

        <Card>
          <Text style={S.title}>
            Your profile
          </Text>

          <Text style={S.label}>
            {profile.name}
          </Text>

          <Text style={S.muted}>
            Employee ID: {profile.id}
          </Text>

          <Button
            secondary
            title="Edit roster identity"
            onPress={openProfile}
          />

          <Field
            label="Daily roster aliases"
            value={profile.aliases || ''}
            onChangeText={value =>
              editProfile(
                'aliases',
                value,
              )
            }
          />

          <Field
            label="Hospital"
            value={profile.hospital}
            onChangeText={value =>
              editProfile(
                'hospital',
                value,
              )
            }
          />
        </Card>

        <Card>
          <Text style={S.title}>
            Shift and wake-up settings
          </Text>

          <Field
            label="Wake-up lead time (minutes)"
            value={profile.lead ?? 90}
            onChangeText={value =>
              editProfile('lead', value)
            }
            keyboardType="number-pad"
          />

          <View style={S.row}>
            <Stat
              label="Day starts"
              value="07:00"
            />

            <Stat
              label="Night starts"
              value="19:00"
            />
          </View>

          <Text style={S.muted}>
            Hospital time zone: UTC+3.
            Native ringing alarms are
            not yet enabled.
          </Text>
        </Card>

        <Card>
          <Text style={S.title}>
            Google account
          </Text>

          <Text style={S.muted}>
            {account ||
              'Not signed in this session'}
          </Text>

          <Button
            title="Sign in with Google"
            onPress={async () => {
              try {
                const result =
                  await login();

                setAccount(
                  result.user.email ||
                    result.user.uid,
                );
              } catch (e) {
                Alert.alert(
                  'Sign-in failed',
                  String(e),
                );
              }
            }}
          />

          <Button
            secondary
            title="Sign out"
            onPress={async () => {
              try {
                await logout();
                setAccount(null);
              } catch (e) {
                Alert.alert(
                  'Sign-out failed',
                  String(e),
                );
              }
            }}
          />
        </Card>

        <Card>
          <Text style={S.title}>
            Privacy
          </Text>

          <Text style={S.muted}>
            Documents, identities and
            schedules remain on your
            device. Google Sign-In uses
            the internet.
          </Text>

          <Button
            secondary
            danger
            title="Erase local schedule and profile"
            onPress={() =>
              Alert.alert(
                'Erase local data?',
                'This removes the saved profile, calendar and import history.',
                [
                  {
                    text: 'Cancel',
                    style: 'cancel',
                  },
                  {
                    text: 'Erase',
                    style: 'destructive',
                    onPress: async () => {
                      const success =
                        await commit(initial);

                      if (success) {
                        setPending(null);
                        setQueued([]);
                        setSelected(null);
                        setProfileDraft(null);
                        setReviewDate(null);
                        navigate('Home');
                      }
                    },
                  },
                ],
              )
            }
          />
        </Card>
      </>
    );
  }

  // ------------------------------------------------
  // MAIN LAYOUT
  // ------------------------------------------------

  const tabs = [
    {name: 'Home', icon: '⌂'},
    {name: 'Calendar', icon: '▦'},
    {name: 'Import', icon: '⊕'},
    {name: 'Files', icon: '▤'},
    {name: 'Settings', icon: '⚙'},
  ];

  return (
    <SafeAreaView style={S.screen}>
      <View style={S.header}>
        <View>
          <Text style={S.brand}>
            NurseKaal
          </Text>

          <Text style={S.tagline}>
            YOUR SHIFT. YOUR PEACE OF MIND.
          </Text>
        </View>

        <Text style={S.localBadge}>
          LOCAL
        </Text>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={S.content}
        keyboardShouldPersistTaps="handled"
      >
        {!!error && (
          <View style={S.warningCard}>
            <Text style={S.warningText}>
              {error}
            </Text>
          </View>
        )}

        {tab === 'Home' && renderHome()}

        {tab === 'Calendar' &&
          renderCalendar()}

        {tab === 'Import' &&
          renderImport()}

        {tab === 'Files' && renderFiles()}

        {tab === 'Settings' &&
          renderSettings()}
      </ScrollView>

      <View style={S.navigation}>
        {tabs.map(item => (
          <TouchableOpacity
            key={item.name}
            accessibilityRole="button"
            onPress={() =>
              navigate(item.name)
            }
            style={[
              S.navItem,
              tab === item.name &&
                S.navActive,
            ]}
          >
            <Text
              style={[
                S.navIcon,
                tab === item.name && {
                  color: C.primary,
                },
              ]}
            >
              {item.icon}
            </Text>

            <Text
              style={[
                S.navText,
                tab === item.name && {
                  color: C.primary,
                  fontWeight: '800',
                },
              ]}
            >
              {item.name}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

// --------------------------------------------------
// STYLES
// --------------------------------------------------

const S = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.background,
  },

  header: {
    backgroundColor: C.card,
    paddingHorizontal: 20,
    paddingVertical: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderColor: C.border,
  },

  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },

  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
  },

  brand: {
    fontSize: 26,
    fontWeight: '900',
    color: C.primary,
  },

  tagline: {
    fontSize: 8,
    color: C.muted,
    letterSpacing: 1,
    fontWeight: '600',
  },

  localBadge: {
    backgroundColor: '#E2F2EC',
    color: C.primary,
    fontSize: 11,
    fontWeight: '800',
    padding: 9,
    borderRadius: 20,
  },

  heading: {
    color: C.text,
    fontSize: 27,
    fontWeight: '800',
  },

  title: {
    color: C.text,
    fontSize: 18,
    fontWeight: '800',
  },

  label: {
    color: C.text,
    fontSize: 14,
    fontWeight: '700',
  },

  muted: {
    fontSize: 13,
    lineHeight: 20,
    color: C.muted,
  },

  big: {
    color: C.primary,
    fontSize: 25,
    fontWeight: '800',
  },

  card: {
    backgroundColor: C.card,
    borderRadius: 20,
    padding: 15,
    gap: 12,
    borderWidth: 1,
    borderColor: C.border,
  },

  field: {
    marginBottom: 6,
    gap: 6,
  },

  input: {
    backgroundColor: '#FAFDFC',
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 13,
    color: C.text,
    fontSize: 16,
  },

  button: {
    backgroundColor: C.primary,
    paddingVertical: 15,
    paddingHorizontal: 15,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },

  buttonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
    textAlign: 'center',
  },

  buttonSecondary: {
    backgroundColor: '#E4F2EF',
  },

  buttonDanger: {
    backgroundColor: '#FCEBE8',
  },

  buttonDisabled: {
    opacity: 0.45,
  },

  hero: {
    backgroundColor: C.dark,
    padding: 23,
    borderRadius: 24,
    gap: 10,
  },

  heroLabel: {
    color: '#A3E1D4',
    fontSize: 11,
    letterSpacing: 1.5,
    fontWeight: '800',
  },

  heroTitle: {
    color: 'white',
    fontSize: 29,
    fontWeight: '800',
  },

  heroText: {
    color: '#CEE6E3',
    fontSize: 14,
    lineHeight: 21,
  },

  countdown: {
    color: 'white',
    fontSize: 32,
    fontWeight: '900',
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },

  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },

  stat: {
    flex: 1,
    backgroundColor: '#EAF4F1',
    borderRadius: 13,
    padding: 12,
    gap: 5,
  },

  statValue: {
    fontSize: 23,
    fontWeight: '800',
  },

  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },

  weekday: {
    width: '14.2857%',
    color: C.muted,
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
    paddingBottom: 10,
  },

  emptyCell: {
    width: '14.2857%',
    height: 56,
  },

  cellContainer: {
    width: '14.2857%',
    padding: 2,
  },

  cell: {
    height: 54,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },

  day: {
    fontSize: 14,
    fontWeight: '800',
    color: C.text,
  },

  code: {
    fontSize: 10,
    fontWeight: '700',
    color: C.text,
    maxWidth: '95%',
  },

  chip: {
    minWidth: 48,
    minHeight: 42,
    backgroundColor: '#E5F2EF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },

  chipActive: {
    backgroundColor: C.primary,
  },

  chipText: {
    color: C.text,
    fontSize: 12,
    fontWeight: '800',
  },

  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 5,
  },

  monthButton: {
    width: '23%',
    paddingVertical: 14,
    backgroundColor: '#E5F2EF',
    borderRadius: 10,
    alignItems: 'center',
  },

  monthButtonActive: {
    backgroundColor: C.primary,
  },

  warningCard: {
    backgroundColor: C.warning,
    borderRadius: 13,
    padding: 13,
  },

  warningText: {
    color: C.warningText,
    fontSize: 13,
    lineHeight: 20,
  },

  processing: {
    padding: 16,
    alignItems: 'center',
    gap: 12,
  },

  navigation: {
    flexDirection: 'row',
    paddingHorizontal: 6,
    paddingVertical: 8,
    backgroundColor: C.card,
    borderTopWidth: 1,
    borderColor: C.border,
  },

  navItem: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    gap: 4,
  },

  navActive: {
    backgroundColor: '#E4F3EF',
  },

  navIcon: {
    color: C.muted,
    fontSize: 25,
    fontWeight: '600',
  },

  navText: {
    color: C.muted,
    fontSize: 10,
    fontWeight: '600',
  },

  whiteText: {
  color: '#FFFFFF',
},

selectedCell: {
  borderWidth: 2,
},

normalCell: {
  borderWidth: 1,
},

privacyCard: {
  backgroundColor: '#E5F3EC',
},

activeNavText: {
  color: C.primary,
  fontWeight: '800',
},


});
