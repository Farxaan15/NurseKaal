import ManualMonthEntry from './src/ManualMonthEntry';
import CalendarColorSettings from './src/CalendarColorSettings';
const {createManualMonth,manualChanges}=require('./src/manualMonth');
const {applyColor,contrast}=require('./src/calendarColors');
import {NurseKaalAlertHost} from './src/NurseKaalAlert';
import {AppAlert as Alert} from './src/NurseKaalAlert';
import React, { useEffect, useState, useRef, useCallback } from 'react';
import {recognizeDocument} from './src/nativeExtraction';

import {
  House,
  CalendarDays,
  ScanLine,
  Users,
  Settings,
  Sun,
  Moon,
  Coffee,
  GraduationCap,
  Palmtree,
  Clock,
  CircleDashed,
  Minus,
  ChevronLeft,
  ChevronRight,
  MapPin,
  AlarmClock,
  Pencil,
  CalendarCheck,
  ShieldCheck,
  UserRound,
  Bell,
  LockKeyhole,
} from 'lucide-react-native';

import {ScrollView, View, Text, TextInput, TouchableOpacity, StyleSheet, NativeModules, AppState, BackHandler, ActivityIndicator, StatusBar} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import { load, save, initial } from './src/storage';

import { login, logout } from './src/auth';

import {
  requestNotificationPermission,
  notificationModuleAvailable,
} from './src/notifications';
import {syncBackgroundNotifications} from './src/backgroundNotifications';

import {
  getAuth,
  onAuthStateChanged,
} from '@react-native-firebase/auth';

import {
  alarmModuleAvailable,
  canScheduleAlarms,
  requestAlarmAccess,
  scheduleTestAlarm,
  cancelTestAlarm,
  requestFullScreenAlarmAccess,
} from './src/alarms';

import AlarmPreferences from './src/AlarmPreferences';
import SettingsSection from './src/SettingsSection';
import AlarmHealth from './src/AlarmHealth';
import PrivacyReset from './src/PrivacyReset';
import ConnectHome from './src/ConnectHome';
import {useConnectCalendar} from './src/useConnectCalendar';
import {clearTeamAlertsOnLogout} from './src/teamApi';

import {
  useRosterAlarms,
  RosterAlarmCard,
} from './src/RosterAlarms';


const { monthly, daily } = require('./src/localExtraction');
const { reviewMonthly } = require('./src/monthlyRecovery');

const {
  dateKey,
  daysInMonth,
  classify,
  upcoming,
  validShiftTime,
  resolveShift,
  timing,
} = require('./src/engine');

const native = NativeModules.NurseKaalNative;

// --------------------------------------------------
// THEME
// --------------------------------------------------

const C = {
  // Brand
  primary: '#087F75',
  primaryDark: '#065F58',
  primaryLight: '#DDEFE8',
  accent: '#53C7AE',

  // Application surfaces
  background: '#EDF4F1',
  card: '#FCFEFD',
  surface: '#E4EFEB',
  dark: '#124B48',

  // Typography
  text: '#173B3B',
  muted: '#4D6765',
  subtle: '#5B7470',
  white: '#FFFFFF',

  // Borders
  border: '#D5E4DE',
  borderStrong: '#B9CEC5',

  // Shift categories
  day: '#CFEFF2',
  dayText: '#116D79',

  night: '#E5DFFA',
  nightText: '#6251A6',

  off: '#E0F2E5',
  offText: '#36764B',

  leave: '#F9EAC8',
  leaveText: '#98651D',

  unknown: '#E9EEF3',
  unknownText: '#526575',

  // Feedback
  warning: '#FFF1D9',
  warningText: '#946018',

  danger: '#B42336',
  dangerLight: '#FDECEE',

  success: '#18794E',
  successLight: '#E6F5EC',
};

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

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
  const code = String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[／⁄∕]/g, '/');
  if (/^[?？]+$/.test(code)) return '';
  return code;
}

function displayCode(value) {
  const code = normalizeCode(value);

  if (code === '/') {
    return 'OFF';
  }

  return code || '?';
}

function calendarCellLabel(shift) {
  if (!shift) return '—';
  return String(shift.displayLabel || '').trim() || displayCode(shift.code);
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const time = Date.parse(value);

  return (
    Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
  );
}

function shiftColor(code, customCodes) {
  if (!normalizeCode(code)) {
    return C.warning;
  }

  const shift = classify(normalizeCode(code), customCodes);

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




function defaultCalendarVisual(raw, customCodes) {
  const code = normalizeCode(raw);

  const make = (kind, label, bg, Icon, fg = '#FFFFFF') => ({
    kind,
    label,
    bg,
    fg,
    border: bg,
    Icon,
  });

  if (!code || code === '—') {
    return {
      kind: 'missing',
      label: 'Not imported',
      bg: '#F2F5F7',
      fg: '#64748B',
      border: '#DDE5EA',
      Icon: Minus,
    };
  }

  const shift = classify(code, customCodes);

  if (
    code === '/' ||
    code === 'OFF' ||
    shift.kind === 'off'
  ) {
    return make(
      'off',
      'Day off',
      '#216B46',
      Coffee,
    );
  }

  if ([
    'DOT', 'NOT',
    'D4OT', 'N4OT',
    'D8OT', 'N8OT',
  ].includes(code)) {
    return make(
      'overtime',
      'Overtime · ' + code,
      '#AC4B19',
      Clock,
    );
  }

  if ([
    'ACLS', 'BLS', 'ASLS',
    'MSC', 'PIP', 'GNO', 'AC',
  ].includes(code)) {
    return make(
      'training',
      'Training · ' + code,
      '#295DA8',
      GraduationCap,
    );
  }

  if (shift.kind === 'day') {
    return make(
      'day',
      code === 'D'
        ? 'Day duty'
        : 'Day duty · ' + code,
      '#087E89',
      Sun,
    );
  }

  if (shift.kind === 'night') {
    return make(
      'night',
      code === 'N'
        ? 'Night duty'
        : 'Night duty · ' + code,
      '#57449B',
      Moon,
    );
  }

  if (shift.kind === 'leave') {
    return make(
      'leave',
      code === 'AL'
        ? 'Annual leave'
        : 'Leave · ' + code,
      '#946116',
      Palmtree,
    );
  }

  if (code === 'DA') {
    return make(
      'other',
      'Special roster code · DA',
      '#596779',
      CircleDashed,
    );
  }

  return make(
    'other',
    'Special roster code · ' + code,
    '#536273',
    CircleDashed,
  );
}



function calendarVisual(raw, customCodes, colors) {
  return applyColor(defaultCalendarVisual(raw, customCodes), normalizeCode(raw), colors);
}

function reviewCellVisual(raw, customCodes, colors) {
  const original=defaultCalendarVisual(raw, customCodes);
  const updated=calendarVisual(raw,customCodes,colors);
  return updated===original || updated.bg===original.bg && updated.fg===original.fg
    ? {bg:shiftColor(raw,customCodes),fg:C.text}
    : {bg:updated.bg,fg:contrast(updated.bg)};
}

function formatDate(value) {
  if (!validDate(value)) {
    return value || '';
  }

  const [year, month, day] = value.split('-').map(Number);

  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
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

  return new Date(value).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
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

function Field({ label, value, onChangeText, ...props }) {
  return (
    <View style={S.field}>
      <Text style={S.label}>{label}</Text>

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

function Card({ children, style }) {
  return <View style={[S.card, style]}>{children}</View>;
}

function Chip({ text, active, onPress }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[S.chip, active && S.chipActive]}
    >
      <Text style={[S.chipText, active && S.whiteText]}>{text}</Text>
    </TouchableOpacity>
  );
}

function Stat({ label, value, color = C.primary }) {
  return (
    <View style={S.stat}>
      <Text style={S.muted}>{label}</Text>

      <Text style={[S.statValue, { color }]}>{value}</Text>
    </View>
  );
}

// --------------------------------------------------
// MAIN APPLICATION
// --------------------------------------------------

function App() {
  const [data, setData] = useState(initial);

  const [ready, setReady] = useState(false);

  const [rosterStorageLoaded, setRosterStorageLoaded] =
  useState(false);

  const [tab, setTab] = useState('Home');
  const teamBackRef = useRef(null);

  const [clock, setClock] = useState(Date.now());

 const [account, setAccount] = useState(null);

const [authReady, setAuthReady] = useState(false);

const [authBusy, setAuthBusy] = useState(false);

  const [busy, setBusy] = useState(false);

  const [saving, setSaving] = useState(false);

  const [appError, setAppError] = useState('');

  const scrollRef = useRef(null);

  const importLock = useRef(false);

  const saveLock = useRef(false);
  const cloudRestoreLock = useRef(false);

  const shareLock = useRef(false);

  // Calendar state

  const [month, setMonth] = useState({
    y: now.getFullYear(),
    m: now.getMonth() + 1,
  });

  const [selected, setSelected] = useState(null);

  const [draft, setDraft] = useState({
    code: '',
    area: '',
  });

  // Profile state

  const [profileDraft, setProfileDraft] = useState(null);

  const [profileSaving, setProfileSaving] = useState(false);

  const [shiftSettings, setShiftSettings] = useState(null);

  const [shiftSettingsSaving, setShiftSettingsSaving] =
    useState(false);

  // Import state

  const [queued, setQueued] = useState([]);

  const [pending, setPending] = useState(null);

  const [importType, setImportType] = useState('monthly');

  const [importYear, setImportYear] = useState(String(now.getFullYear()));

  const [importMonth, setImportMonth] = useState(String(now.getMonth() + 1));

  const [dutyDate, setDutyDate] = useState(
    dateKey(now.getFullYear(), now.getMonth() + 1, now.getDate()),
  );

  const [dutyCode, setDutyCode] = useState('D');

  // Compact review state

  const [reviewDate, setReviewDate] = useState(null);

  const [reviewFilter, setReviewFilter] = useState('all');

  // ------------------------------------------------
  // INITIALIZATION
  // ------------------------------------------------


useEffect(() => {

  const unsubscribe = onAuthStateChanged(
    getAuth(),

    user => {

      setAccount(
        user
          ? {
              uid: user.uid,
              email: user.email,
              name: user.displayName,
              photo: user.photoURL,
            }
          : null,
      );

      setAuthReady(true);
      setAuthBusy(false);
    },
  );

  return unsubscribe;

}, []);


  
useEffect(() => {
  load()
    .then(result => {
      const restored = {
        ...initial,
        ...result,
        profile: {
          ...initial.profile,
          ...result?.profile,
        },
        shifts: result?.shifts || {},
        imports: result?.imports || [],
      };

      setData(restored);

      setRosterStorageLoaded(true);

      const today = new Date();

      const currentYear = today.getFullYear();
      const currentMonth = today.getMonth() + 1;

      const currentPrefix =
        `${currentYear}-` +
        String(currentMonth).padStart(2, '0') +
        '-';

      const savedDates = Object.keys(
        restored.shifts,
      ).sort();

      const hasCurrentMonth = savedDates.some(
        date => date.startsWith(currentPrefix),
      );

      const nextShift = upcoming(
        restored.shifts,
        restored.profile,
        Date.now(),
      );

      if (hasCurrentMonth) {
        setMonth({
          y: currentYear,
          m: currentMonth,
        });

      } else if (nextShift) {

        const [year, monthNumber] =
          nextShift.date.split('-').map(Number);

        setMonth({
          y: year,
          m: monthNumber,
        });

      } else if (savedDates.length) {

        const latestDate =
          savedDates[savedDates.length - 1];

        const [year, monthNumber] =
          latestDate.split('-').map(Number);

        setMonth({
          y: year,
          m: monthNumber,
        });
      }
    })
    .catch(e => {
      setAppError(String(e));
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

  const cloudCalendar = useConnectCalendar({
    uid: account?.uid,
    ready: rosterStorageLoaded && authReady,
    profile,
    shifts: data.shifts,
    onRestore: restoreCloudShifts,
    onReconcile: reconcileConnectShifts,
  });

  const rosterAlarms = useRosterAlarms(
  rosterStorageLoaded,
  data.shifts,
  profile,
);

  const profileComplete = Boolean(
    String(profile.id || '').trim() && String(profile.name || '').trim(),
  );

  // ------------------------------------------------
  // LOCAL STORAGE
  // ------------------------------------------------

  async function reconcileConnectShifts(shifts, expected) {
    const {makeMonths, canonical} = require('./src/connectCalendarPayload');
    if (cloudRestoreLock.current || saveLock.current || importLock.current ||
        shareLock.current || busy || saving || queued.length || pending || profileDraft ||
        tab !== 'Team' || !rosterStorageLoaded || !account?.uid ||
        canonical(makeMonths(data.shifts)) !== expected) {
      Alert.alert('Review needed', 'Return to Team and check your calendar again.');
      return false;
    }
    cloudRestoreLock.current = true;
    try {
      return await commit({...data, shifts});
    } finally {
      cloudRestoreLock.current = false;
    }
  }

  async function restoreCloudShifts(shifts) {
    if (cloudRestoreLock.current || saveLock.current || importLock.current ||
        shareLock.current || busy || saving || queued.length || pending || profileDraft ||
        tab !== 'Team' || !rosterStorageLoaded || Object.keys(data.shifts).length) {
      Alert.alert('Restore unavailable', 'Return to Team with an empty calendar and no import in progress.');
      return false;
    }
    cloudRestoreLock.current = true;
    try {
      // Do not arm alarms using unfamiliar shift definitions on a recovered phone.
      return await commit({...data, shifts, profile: {...profile, autoRosterAlarms: false}});
    } finally {
      cloudRestoreLock.current = false;
    }
  }

  async function commit(nextData) {
    try {
      await save(nextData);
      setData(nextData);

      return true;
    } catch (e) {
      Alert.alert('Save failed', String(e));

      return false;
    }
  }

  const scrollTeamTop = useCallback(() => {
    scrollRef.current?.scrollTo({y: 0, animated: false});
  }, []);

  const navigate = useCallback(destination => {
    if (cloudRestoreLock.current) return;
    setTab(destination);

    scrollRef.current?.scrollTo({
      y: 0,
      animated: false,
    });
  }, []);

  useEffect(() => {
    if (tab !== 'Team' && tab !== 'Files') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (cloudRestoreLock.current) return true;
      if (tab === 'Team' && teamBackRef.current?.()) return true;
      navigate(tab === 'Files' ? 'Import' : 'Home');
      return true;
    });
    return () => sub.remove();
  }, [tab, navigate]);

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

    const input = profileDraft || profile;

    const id = String(input.id || '').trim();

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

    if (Object.keys(data.shifts).length > 0 && identityChanged) {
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

      const success = await commit(updated);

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

 async function editProfile(key, value) {
  return await commit({
    ...data,
    profile: {
      ...profile,
      [key]: value,
    },
  });
}



async function saveShiftSettings() {

  if (!shiftSettings || shiftSettingsSaving) {
    return;
  }

  const dayStart = String(
    shiftSettings.dayStart || '',
  ).trim();

  const nightStart = String(
    shiftSettings.nightStart || '',
  ).trim();

  const leadText = String(
    shiftSettings.lead ?? '',
  ).trim();

  const lead = Number(leadText);

  if (
    !validShiftTime(dayStart) ||
    !validShiftTime(nightStart)
  ) {
    Alert.alert(
      'Invalid shift time',
      'Use 24-hour HH:MM format. ' +
      'For example, 07:00 or 19:30.',
    );

    return;
  }

  if (
    !leadText ||
    !Number.isInteger(lead) ||
    lead < 0 ||
    lead > 1440
  ) {
    Alert.alert(
      'Invalid preparation time',
      'Enter a value between 0 and 1440 minutes.',
    );

    return;
  }

  setShiftSettingsSaving(true);

  try {

    const success = await commit({
      ...data,

      profile: {
        ...profile,
        dayStart,
        nightStart,
        lead,
      },
    });

    if (success) {
      setShiftSettings(null);

      Alert.alert(
        'Shift preferences saved',
        'Your upcoming shift, countdown and ' +
        'planned wake-up times have been updated.',
      );
    }

  } finally {

    setShiftSettingsSaving(false);
  }
}

  // ------------------------------------------------
  // CALENDAR MANAGEMENT
  // ------------------------------------------------

  function moveMonth(amount) {
    const date = new Date(month.y, month.m - 1 + amount, 1);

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
    const code = normalizeCode(draft.code);

    if (!selected || !code) {
      Alert.alert('Enter a shift code');

      return;
    }

    const updated = {
      ...data,
      shifts: {
        ...data.shifts,
        [selected]: {
          ...draft,
          code,
          displayLabel: Array.from(String(draft.displayLabel || '').trim()).slice(0, 24).join(''),
          area: String(draft.area || '').trim(),
          confirmed: true,
        },
      },
    };

    const success = await commit(updated);

    if (success) {
      setSelected(null);
    }
  }

  function deleteShift() {
    Alert.alert('Delete shift?', 'This date will become unassigned, not OFF.', [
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

          const success = await commit({
            ...data,
            shifts,
          });

          if (success) {
            setSelected(null);
          }
        },
      },
    ]);
  }

  // ------------------------------------------------
  // FILE IMPORT
  // ------------------------------------------------

  const importFiles = useCallback(
    async (shared = false) => {
      if (cloudRestoreLock.current || importLock.current || shareLock.current) {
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

        if (Array.isArray(files) && files.length > 0) {
          setQueued(files);
          setPending(null);
          setReviewDate(null);

          navigate('Import');
        }
      } catch (e) {
        Alert.alert('Import failed', String(e));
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
        if (cancelled || pending || importLock.current || shareLock.current) {
          return;
        }

        const hasShared = await native.hasShared();

        if (hasShared && !cancelled) {
          await importFiles(true);
        }
      } catch (shareError) {
        if (__DEV__) {
          console.warn('[NurseKaal] Shared-file check failed:', shareError);
        }
      }
    };

    checkShared();

    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        checkShared();
      }
    });

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [ready, pending, importFiles]);

  // ------------------------------------------------
  // LOCAL EXTRACTION
  // ------------------------------------------------


async function processFiles(sourceFiles = queued, manualOnly = false) {
  if (importLock.current) {
    return;
  }

  if (!profileComplete) {
    openProfile();
    return;
  }

  if (!sourceFiles.length) {
    Alert.alert('Select a document first');
    return;
  }

  if (!native && !manualOnly) {
    Alert.alert(
      'Native extraction unavailable',
      'Rebuild the Android application.',
    );
    return;
  }

  const year = Number(importYear);
  const monthNumber = Number(importMonth);

  if (importType === 'monthly') {
    if (
      !Number.isInteger(year) ||
      year < 1900 ||
      year > 2200
    ) {
      Alert.alert('Invalid roster year');
      return;
    }

    if (
      !Number.isInteger(monthNumber) ||
      monthNumber < 1 ||
      monthNumber > 12
    ) {
      Alert.alert('Select a valid roster month');
      return;
    }
  }

  importLock.current = true;
  setBusy(true);

  try {
    const pages = [];
    let failedFiles = 0;

    for (const file of manualOnly ? [] : sourceFiles) {
      try {
        // Monthly imports use physical-grid extraction.
        // Daily imports use standard offline OCR.

        const raw = await recognizeDocument({
          uri: file.uri,
          type: importType,
          profile,
          year,
          month: monthNumber,
        });

        const recognizedPages =
          typeof raw === 'string'
            ? JSON.parse(raw)
            : raw;

        if (!Array.isArray(recognizedPages)) {
          throw new Error(
            'Unexpected native recognition response.',
          );
        }

        if (__DEV__) {
          console.log(
            '[NurseKaal] Native extraction diagnostics',
            recognizedPages.filter(Boolean).map(page => ({
              page: page.page,
              method: page.method,
              elements: page.elements?.length || 0,
              gridAvailable: Boolean(page.grid),
              gridStatus: page.grid?.status || 'unavailable',
              headerAnchors: page.grid?.headerAnchors || 0,
              slots: page.grid?.slots?.length || 0,
            })),
          );
        }

        for (const page of recognizedPages) {
          if (!page || typeof page !== 'object') continue;
          pages.push({
            ...page,
            page: file.name + ' / ' + page.page,
          });
        }
      } catch (recognitionError) {
        if (importType !== 'monthly') throw recognitionError;
        failedFiles += 1;
      }
    }

    if (!pages.length && importType !== 'monthly') {
      throw new Error(
        'No readable document pages were found.',
      );
    }

    const extracted =
      importType === 'monthly'
        ? await reviewMonthly(monthly, pages, profile, year, monthNumber, failedFiles)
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

    if (__DEV__ && importType === 'monthly') {
      console.log('[NurseKaal] Monthly review summary', {
        mode: extracted.recoveryMode || 'standard',
        total: extracted.records.length,
        recovered: extracted.records.filter(record => !!normalizeCode(record.code)).length,
        failedFiles,
      });
    }

    const records = extracted.records.map(record => ({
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
      year,
      month: monthNumber,
    };

    setPending(result);
    setQueued([]);

    const missing = records.find(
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
      e.message || String(e),
    );
  } finally {
    importLock.current = false;
    setBusy(false);
  }
}


  // ------------------------------------------------
  // REVIEW MANAGEMENT
  // ------------------------------------------------

  function updateReviewRecord(date, changes) {
    setPending(previous => {
      if (!previous) {
        return previous;
      }

      return {
        ...previous,
        records: previous.records.map(record => {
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
        }),
      };
    });
  }

  function setReviewCode(date, code) {
    updateReviewRecord(date, {
      code: String(code || '')
        .toUpperCase()
        .replace(/[／⁄∕]/g, '/'),
    });
  }

  // Mission 11.6: explicit bulk OFF review
  function markMissingAsOff() {
    if (pending?.type !== 'monthly') return;
    const missing = pending.records.filter(record => !normalizeCode(record.code));
    if (!missing.length) return;
    const dates = new Set(missing.map(record => record.date));
    Alert.alert(
      'Mark remaining dates OFF?',
      'Only continue if you checked every missing date in the original roster and confirmed it is a day off. Existing shift codes will not change.',
      [
        {text: 'Cancel', style: 'cancel'},
        {text: 'Mark OFF', onPress: () => {
          setPending(previous => {
            if (previous !== pending) return previous;
            return {...previous, records: previous.records.map(record =>
              dates.has(record.date) && !normalizeCode(record.code)
                ? {...record, code: '/', uncertain: true, manuallyEdited: true,
                    manuallyVerified: false, evidence: 'OFF selected during manual review.'}
                : record)};
          });
          setReviewFilter('all');
        }},
      ],
    );
  }

  function nextMissingShift() {
    const records = pending?.records || [];

    const missing = records.filter(record => !normalizeCode(record.code));

    if (!missing.length) {
      Alert.alert(
        'All shifts populated',
        'Compare the complete schedule with the original before saving.',
      );

      return;
    }

    const next = missing.find(record => record.date > reviewDate) || missing[0];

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

    if (pending.manualEntry) {
      const records=manualChanges(pending);
      if (!records.length) {Alert.alert('No shifts to save','Choose and enter at least one shift.');return;}
      const snapshot={...pending,records};
      Alert.alert('Save selected shifts?',records.length+' selected dates will be updated. Other dates stay unchanged.',[
        {text:'Keep reviewing',style:'cancel'},
        {text:'Save shifts',onPress:()=>applyImport(snapshot)},
      ]);
      return;
    }
    const records = pending.records;

    if (!records.length) {
      Alert.alert('No records to save');

      return;
    }

    const missing = records.filter(record => !normalizeCode(record.code));

    if (missing.length > 0) {
      setReviewDate(missing[0].date);
      setReviewFilter('missing');

      Alert.alert(
        'Complete missing shifts',
        'The following dates still need a shift code:\n\n' +
          missing.map(record => record.date).join('\n'),
      );

      return;
    }

    // No need to individually confirm 31 rows.
    // The user confirms the complete roster.

    const unknown = records.filter(
      record =>
        classify(normalizeCode(record.code), profile.codes).kind === 'unknown',
    );

    const unknownMessage =
      unknown.length > 0
        ? '\n\nSome codes do not have configured shift times: ' +
          [...new Set(unknown.map(record => normalizeCode(record.code)))].join(
            ', ',
          ) +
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
          onPress: () => applyImport(pending),
        },
      ],
    );
  }

  async function applyImport(reviewedImport) {
    if (saveLock.current || !reviewedImport) {
      return;
    }

    saveLock.current = true;
    setSaving(true);

    try {
      if (
        profile.id !== reviewedImport.profileId ||
        profile.name !== reviewedImport.profileName
      ) {
        throw new Error('Profile changed. Import the document again.');
      }

      if (
        reviewedImport.detectedId &&
        String(reviewedImport.detectedId).trim() !== String(profile.id).trim()
      ) {
        throw new Error('Detected employee ID does not match your profile.');
      }

      const records = reviewedImport.records;

      if (!records.length) {
        throw new Error('No records to save.');
      }

      const shifts = {
        ...data.shifts,
      };

      const seen = new Set();

      for (const record of records) {
        const date = record.date;

        const code = normalizeCode(record.code);

        if (!validDate(date)) {
          throw new Error('Invalid date: ' + date);
        }

        if (seen.has(date)) {
          throw new Error('Duplicate date: ' + date);
        }

        if (!code) {
          throw new Error('Missing shift on ' + date);
        }

        if (reviewedImport.type === 'monthly') {
          const [y, m] = date.split('-').map(Number);

          if (y !== reviewedImport.year || m !== reviewedImport.month) {
            throw new Error('Date outside selected roster month: ' + date);
          }
        }

        seen.add(date);

        const old = shifts[date];

        const kind = classify(code, profile.codes).kind;

        const area = String(record.area || '').trim();

        if (reviewedImport.type === 'daily') {
          if (!['day', 'night'].includes(kind)) {
            throw new Error('Daily assignment requires a day or night shift.');
          }

          if (!area) {
            throw new Error('Enter the duty area for ' + date);
          }

          if (old && classify(old.code, profile.codes).kind !== kind) {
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

          code: reviewedImport.type === 'daily' && old ? old.code : code,
          displayLabel: reviewedImport.type === 'daily' || old?.code === code
            ? old?.displayLabel || '' : '',

          area:
            reviewedImport.type === 'daily'
              ? area
              : old?.code === code
              ? old.area || ''
              : '',

          confirmed: true,

          manuallyVerified: true,

          source: record.evidence || '',

          updatedAt: new Date().toISOString(),
        };
      }

      // A monthly import must cover the
      // selected month's dates exactly.

      if (reviewedImport.type === 'monthly' && !reviewedImport.manualEntry) {
        const expected = daysInMonth(reviewedImport.year, reviewedImport.month);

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

            name: reviewedImport.manualEntry ? 'Manual schedule' : reviewedImport.files.map(file => file.name).join(', '),

            type: reviewedImport.type,

            date: new Date().toISOString(),

            count: seen.size,
          },

          ...data.imports,
        ],
      };

      await save(updated);
      setData(updated);

      const firstDate = [...seen].sort()[0];

      const [year, monthNumber] = firstDate.split('-').map(Number);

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
        seen.size + ' dates were successfully saved on your device.',
      );
    } catch (e) {
      Alert.alert('Cannot save import', e.message || String(e));
    } finally {
      setSaving(false);
      saveLock.current = false;
    }
  }

  // ------------------------------------------------
  // DERIVED VALUES
  // ------------------------------------------------

  const next = upcoming(data.shifts, profile, clock);


const notificationStart = next?.start || 0;
const notificationAlarm = next?.alarm || 0;
const notificationCode = next?.code || '';
const notificationArea = next?.area || '';

const notificationTodayKey = (() => {

  const currentNow = new Date(clock);

  return [
    currentNow.getFullYear(),
    String(currentNow.getMonth() + 1).padStart(2, '0'),
    String(currentNow.getDate()).padStart(2, '0'),
  ].join('-');

})();

useEffect(() => {
  if (!rosterStorageLoaded) {
    return;
  }
  const refresh = () => {
    syncBackgroundNotifications(data.shifts, profile).catch(error => {
      if (__DEV__) {
        console.warn('[NurseKaal] Notification sync failed:', error.message);
      }
    });
  };
  refresh();
  const subscription = AppState.addEventListener('change', state => {
    if (state === 'active') {
      refresh();
    }
  });
  return () => subscription.remove();
}, [
  rosterStorageLoaded,
  data.shifts,
  profile,
  notificationStart,
  notificationAlarm,
  notificationCode,
  notificationArea,
  notificationTodayKey,
]);


  const remaining = next ? Math.max(0, next.start - clock) : 0;
const remainingDays =
  Math.floor(remaining / 86400000);

const remainingHours =
  Math.floor(remaining / 3600000) % 24;

const remainingMinutes =
  Math.floor(remaining / 60000) % 60;

const remainingSeconds =
  Math.floor(remaining / 1000) % 60;

const countdownText =
  remainingDays > 0
    ? `${remainingDays}d ${remainingHours}h ${remainingMinutes}m`
    : `${remainingHours}h ${remainingMinutes}m ${String(remainingSeconds).padStart(2, '0')}s`;

  const reviewRecords = pending?.records || [];

  const missingRecords = reviewRecords.filter(
    record => !normalizeCode(record.code),
  );

  const activeReview =
    reviewRecords.find(record => record.date === reviewDate) || null;

  const reviewYear = pending?.year || Number(importYear);

  const reviewMonth = pending?.month || Number(importMonth);

  // ------------------------------------------------
  // LOADING
  // ------------------------------------------------

  if (!ready) {
    return (
      <SafeAreaView style={S.screen} edges={['top', 'bottom', 'left', 'right']}>
        <StatusBar barStyle="dark-content" />

        <View style={S.loading}>
          <ActivityIndicator size="large" color={C.primary} />

          <Text style={S.brand}>NurseKaal</Text>

          <Text style={S.muted}>Preparing your schedule...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ------------------------------------------------
  // FIRST-LAUNCH ONBOARDING
  // ------------------------------------------------

  const setup = profileDraft || (!profileComplete ? profile : null);

  if (setup) {
    return (
      <SafeAreaView style={S.screen} edges={['top', 'bottom', 'left', 'right']}>
        <StatusBar barStyle="dark-content" />
        <ScrollView
          contentContainerStyle={S.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={S.brand}>NurseKaal</Text>

          <Text style={S.tagline}>YOUR SHIFT. YOUR PEACE OF MIND.</Text>

          <Text style={S.heading}>Make it yours.</Text>

          <Text style={S.muted}>
            Set up your personal nursing profile. Your roster identity stays on
            this phone.
          </Text>

          {queued.length > 0 && (
            <Card>
              <Text style={S.title}>{queued.length} document(s) ready</Text>

              <Text style={S.muted}>
                Your selected documents will be waiting after setup.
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
              <Stat label="Day duty" value="07:00" />

              <Stat label="Night duty" value="19:00" />
            </View>

            <Button
              title={profileSaving ? 'Saving...' : 'Save profile and continue'}
              disabled={profileSaving}
              onPress={saveProfile}
            />

            {profileComplete && (
              <Button
                secondary
                title="Cancel"
                onPress={() => setProfileDraft(null)}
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

    const todayShift = data.shifts[today];

    return (
      <>
        <Text style={S.heading}>Hello, {profile.name.split(' ')[0]}.</Text>

        <Text style={S.muted}>Your working life, organized.</Text>

        <View style={S.hero}>
          <View style={S.homeHeroTop}>
            <Text style={S.heroLabel}>NEXT CONFIRMED SHIFT</Text>
            <View style={S.homeHeroIcon}><Clock size={21} color={C.white}/></View>
          </View>

          <Text style={S.heroTitle}>
            {next
              ? classify(next.code, profile.codes).kind === 'night'
                ? 'Night duty'
                : 'Day duty'
              : 'No upcoming shift'}
          </Text>

          <Text style={S.heroText}>
            {next
              ? formatDate(next.date) + ' · ' + formatTime(next.start)
              : 'Import a roster or add a shift.'}
          </Text>

          {next && (
            <>
              <Text style={S.countdown}>
              {countdownText}
            </Text>

              <Text style={S.heroText}>
                {next.area || 'Duty area not assigned yet'}
              </Text>
            </>
          )}
        </View>

        <Card style={S.homeCard}>
          <View style={S.homeCardHeader}>
            <View style={S.homeCardIcon}><CalendarDays size={20} color={C.primary}/></View>
            <Text style={S.homeCardTitle}>Today's schedule</Text>
          </View>
          <Text style={S.homeCardValue}>
            {todayShift ? displayCode(todayShift.code) : 'Not imported'}
          </Text>

          <Text style={S.muted}>
            {todayShift?.area || 'No clinical assignment saved.'}
          </Text>
        </Card>

        <Card style={S.homeCard}>
          <View style={S.homeCardHeader}>
            <View style={S.homeCardIcon}><AlarmClock size={20} color={C.primary}/></View>
            <Text style={S.homeCardTitle}>Wake-up plan</Text>
          </View>
          <Text style={S.homeCardValue}>
            {next ? formatTime(next.alarm) : 'Not calculated'}
          </Text>

          <Text style={S.muted}>
            {next ? new Date(next.alarm).toLocaleDateString() : ''}
          </Text>

          <Text style={S.muted}>
            {profile.autoRosterAlarms === true
              ? 'Automatic roster alarms enabled. Verify the native schedule in Settings.'
              : 'Calculated wake-up time only. Enable automatic roster alarms in Settings.'}
          </Text>
        </Card>

        <View style={S.homeActions}>
          <Button title="Import a roster" onPress={() => navigate('Import')} />

        <Button
          secondary
          title="Open calendar"
          onPress={() => navigate('Calendar')}
        />
        </View>
      </>
    );
  }

  // ------------------------------------------------
  // CALENDAR SCREEN
  // ------------------------------------------------

 
function renderCalendar() {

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
    ? calendarVisual(next.code, profile.codes, profile.calendarColors)
    : null;

  const selectedVisual = selected
    ? calendarVisual(draft.code, profile.codes, profile.calendarColors)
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

  return (
    <>

      <Text style={S.heading}>
        My schedule
      </Text>

      <Text style={S.muted}>
        Your month at a glance.
      </Text>

      {!!next && !!nextVisual && (

        <View style={S.calendarHero}>

          <Text style={S.heroLabel}>
            UPCOMING DUTY
          </Text>

          <View style={S.calendarHeroRow}>

            <View
              style={[
                S.calendarHeroIcon,
                {
                  backgroundColor: nextVisual.bg,
                },
              ]}
            >

              <nextVisual.Icon
                size={28}
                color={nextVisual.fg}
                strokeWidth={2}
              />

            </View>

            <View style={S.flexOne}>

              <Text style={S.calendarHeroTitle}>
                {nextVisual.label}
              </Text>

              <Text style={S.heroText}>
                {formatDate(next.date)}
              </Text>

              <Text style={S.heroText}>
                {formatTime(next.start)}
              </Text>

            </View>

          </View>

          <Text style={S.calendarHeroCountdown}>
            {countdownText} remaining
          </Text>

          {!!next.area && (

            <View style={S.calendarHeroRow}>

              <MapPin
                size={16}
                color="#A5DFD4"
              />

              <Text style={S.heroText}>
                {next.area}
              </Text>

            </View>

          )}

        </View>

      )}

      {/* Monthly statistics */}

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
              style={S.calendarStatCard}
            >

              <View style={S.calendarStatHeader}>

                <View
                  style={[
                    S.calendarStatIcon,
                    {
                      backgroundColor: visual.bg,
                    },
                  ]}
                >

                  <Icon
                    size={19}
                    color={visual.fg}
                    strokeWidth={2}
                  />

                </View>

                <Text style={S.calendarStatLabel}>
                  {item.label}
                </Text>

              </View>

              <Text
                style={[
                  S.calendarStatNumber,
                  {
                    color: visual.bg,
                  },
                ]}
              >
                {item.value}
              </Text>

            </View>

          );
        })}

      </View>

      {/* Main monthly calendar */}

      <Card style={S.calendarCardPremium}>

        <View style={S.calendarMonthHeader}>

          <TouchableOpacity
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

        {/* Schedule completeness */}

        <View style={S.calendarCoverage}>

          <CalendarCheck
            size={17}
            color={C.primary}
          />

          <Text style={S.calendarCoverageText}>
            {monthRecords.length} of {total}
            {' '}dates scheduled
          </Text>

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

                      <Text
                        style={[
                          S.calendarDayNumber,
                          {color: visual.fg},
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

        <View style={S.calendarLegend}>

          {legends.map(([code, label]) => {

            const visual = calendarVisual(
              code,
              profile.codes,
                profile.calendarColors,
            );

            return (

              <View
                key={code}
                style={S.calendarLegendItem}
              >

                <View
                  style={[
                    S.calendarLegendDot,
                    {
                      backgroundColor: visual.bg,
                      borderColor: visual.fg,
                    },
                  ]}
                />

                <Text
                  style={S.calendarLegendLabel}
                >
                  {label}
                </Text>

              </View>

            );
          })}

        </View>

        <Text style={S.calendarHint}>
          A highlighted border marks your next
          upcoming shift. Tap any date for details.
        </Text>

        <Text style={S.calendarHint}>
          — means not imported, not a day off.
        </Text>

      </Card>

      {/* Selected date details */}

      {selected && selectedVisual && (

        <Card>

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

          </View>

          {!!selectedTimes && (

            <View style={S.row}>

              <View style={S.calendarDetailTime}>

                <Clock
                  size={19}
                  color={C.primary}
                />

                <Text style={S.muted}>
                  Shift starts
                </Text>

                <Text style={S.title}>
                  {formatTime(
                    selectedTimes.start,
                  )}
                </Text>

              </View>

              <View style={S.calendarDetailTime}>

                <AlarmClock
                  size={19}
                  color={C.primary}
                />

                <Text style={S.muted}>
                  Planned wake-up
                </Text>

                <Text style={S.title}>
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
                color="#38734D"
                size={22}
              />

            <Text style={S.calendarRestText}>
            Enjoy your day off.
            No regular duty is scheduled.
          </Text>

            </View>

          )}

          {/* Clinical assignment */}

          <View style={S.calendarHeroRow}>

            <MapPin
              size={19}
              color={C.primary}
            />

            <Text style={S.label}>
              Clinical assignment
            </Text>

          </View>

          <Text style={S.muted}>
            {draft.area ||
              'No daily assignment saved.'}
          </Text>

          {/* Existing calendar editing */}

          <View style={S.calendarHeroRow}>

            <Pencil
              size={17}
              color={C.primary}
            />

            <Text style={S.label}>
              Edit this date
            </Text>

          </View>

          <View style={S.wrap}>

            {QUICK_CODES.map(code => {

              const visual = calendarVisual(
                code,
                profile.codes,
                profile.calendarColors,
              );

              const active =
                normalizeCode(draft.code) === code;

              return (

                <TouchableOpacity
                  key={code}
                  onPress={() =>
                    setDraft(previous => ({
                      ...previous,
                      displayLabel: normalizeCode(previous.code) === code ? previous.displayLabel : '',
                      code,
                    }))
                  }
                  style={[
                    S.calendarEditChip,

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
          <Text style={S.muted}>
            The actual shift code controls alarms and cloud sharing. The personal label only changes this device's calendar appearance. Use short labels without private details.
          </Text>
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

    const monthlyReview = pending.type === 'monthly';

    const reviewMap = new Map(
      reviewRecords.map(record => [record.date, record]),
    );

    const leading = monthlyReview
      ? new Date(reviewYear, reviewMonth - 1, 1).getDay()
      : 0;

    const visibleRecords =
      reviewFilter === 'missing' ? missingRecords : reviewRecords;

    return (
      <>
        <Text style={S.heading}>{pending.manualEntry?'Add or edit shifts':'Review your roster'}</Text>

        <Card>
          <Text style={S.title}>
            {cleanName(pending.detectedName || profile.name)}
          </Text>

          <Text style={S.muted}>Employee ID: {profile.id}</Text>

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
            {monthlyReview
              ? FULL_MONTHS[reviewMonth - 1] + ' ' + reviewYear
              : 'Daily assignment'}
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
        {!pending.manualEntry && monthlyReview && missingRecords.length > 0 && missingRecords.length < reviewRecords.length && (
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
            {monthlyReview &&
              reviewFilter === 'all' &&
              WEEKDAYS.map(day => (
                <Text key={day} style={S.weekday}>
                  {day}
                </Text>
              ))}

            {monthlyReview &&
              reviewFilter === 'all' &&
              Array.from({ length: leading }, (_, index) => (
                <View key={'blank-' + index} style={S.emptyCell} />
              ))}

            {(monthlyReview && reviewFilter === 'all'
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

            {!monthlyReview && (
              <Field
                label="Clinical assignment"
                value={activeReview.area || ''}
                onChangeText={area =>
                  updateReviewRecord(activeReview.date, { area })
                }
                placeholder="e.g. Trauma Bay 2"
              />
            )}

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

  // ------------------------------------------------
  // IMPORT SCREEN
  // ------------------------------------------------

  // Mission 12.1: manual calendar entry
  function openManualMonth(year, monthNumber) {
    if (busy || saving || pending || importLock.current) return;
    if (!profileComplete) {openProfile();return;}
    try {
      const draftMonth=createManualMonth(year,monthNumber,profile,data.shifts);
      setPending(draftMonth);
      setReviewDate(draftMonth.records.find(r=>!r.code)?.date || draftMonth.records[0].date);
      setReviewFilter('all');
      scrollRef.current?.scrollTo({y:0,animated:false});
    } catch(e) {Alert.alert('Unable to open month',e.message||String(e));}
  }

  function renderImport() {
    if (pending) {
      return renderReview();
    }

    return (
      <>
        <Text style={S.heading}>Import schedule</Text>
        <Button secondary title="Import history" onPress={() => navigate('Files')} />

        <Text style={S.muted}>
          Private on-device extraction. No network required.
        </Text>

        <Card>
          <Text style={S.title}>Roster identity</Text>

          <Text style={S.label}>{profile.name}</Text>

          <Text style={S.muted}>Employee ID: {profile.id}</Text>

          {!!profile.aliases && (
            <Text style={S.muted}>Aliases: {profile.aliases}</Text>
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

        <ManualMonthEntry initialYear={importYear} initialMonth={importMonth} busy={busy||saving} onStart={openManualMonth}/>

        {queued.length > 0 && (
          <Card>
            <Text style={S.title}>{queued.length} selected file(s)</Text>

            {queued.map((file, index) => (
              <Text key={index} style={S.muted}>
                {file.name}
              </Text>
            ))}

            <View style={S.wrap}>
              <Chip
                text="Monthly"
                active={importType === 'monthly'}
                onPress={() => !busy && setImportType('monthly')}
              />

              <Chip
                text="Daily"
                active={importType === 'daily'}
                onPress={() => !busy && setImportType('daily')}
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

                <Text style={S.label}>Roster month</Text>

                <View style={S.monthGrid}>
                  {MONTHS.map((label, index) => (
                    <TouchableOpacity
                      key={label}
                      disabled={busy}
                      onPress={() => setImportMonth(String(index + 1))}
                      style={[
                        S.monthButton,
                        Number(importMonth) === index + 1 &&
                          S.monthButtonActive,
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

                <Text style={S.muted}>
                  Selected period: {FULL_MONTHS[Number(importMonth) - 1]}{' '}
                  {importYear}
                </Text>

                <Text style={S.muted}>
                  Select the month printed on the document.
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
                    onPress={() => !busy && setDutyCode('D')}
                  />

                  <Chip
                    text="Night duty"
                    active={dutyCode === 'N'}
                    onPress={() => !busy && setDutyCode('N')}
                  />
                </View>
              </>
            )}

            {busy && (
              <View style={S.processing}>
                <ActivityIndicator size="large" color={C.primary} />

                <Text style={S.label}>Reading your schedule...</Text>

                <Text style={S.muted}>All processing is local.</Text>
              </View>
            )}

            {importType === 'monthly' && (
              <Button secondary title="Enter shifts manually" disabled={busy} onPress={() => processFiles(queued, true)} />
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

        <Card>
          <Text style={S.title}>Share from WhatsApp</Text>

          <Text style={S.muted}>1. Open the hospital roster.</Text>

          <Text style={S.muted}>2. Tap Share.</Text>

          <Text style={S.muted}>3. Select NurseKaal.</Text>

          <Text style={S.muted}>4. Review and save your schedule.</Text>
        </Card>

        <Card style={S.privacyCard}>
          <Text style={S.title}>Private extraction</Text>

          <Text style={S.muted}>
            Your roster is processed locally, only in your mobile. never sent to the internet. 
           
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
        <Text style={S.heading}>My imports</Text>
        <Button secondary title="Back to import" onPress={() => navigate('Import')} />

        <Text style={S.muted}>
          Your local import history. Removing history does not remove confirmed
          calendar shifts.
        </Text>

        {!data.imports.length && (
          <Card>
            <Text style={S.title}>No imports yet</Text>

            <Button
              title="Import schedule"
              onPress={() => navigate('Import')}
            />
          </Card>
        )}

        {data.imports.map(item => (
          <Card key={item.id}>
            <Text style={S.title}>{item.name}</Text>

            <Text style={S.muted}>
              {item.count} dates · {new Date(item.date).toLocaleDateString()}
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
                          imports: data.imports.filter(
                            value => value.id !== item.id,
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
        <Text style={S.heading}>Settings</Text>
        <Text style={S.muted}>Tap a section to manage your preferences.</Text>
        <SettingsSection title="Calendar colors" subtitle="Personalize duties and shift codes" icon={CalendarDays}>
          <CalendarColorSettings colors={profile.calendarColors||{}} codes={[...new Set([...QUICK_CODES,...Object.keys(profile.codes||{}),...Object.values(data.shifts).map(r=>normalizeCode(r.code)).filter(Boolean)])]} onSave={colors=>editProfile('calendarColors',colors)} />
        </SettingsSection>
        <SettingsSection title="Alarm health" subtitle="Check permissions and alarm readiness" icon={ShieldCheck}>
          <AlarmHealth enabled={profile.autoRosterAlarms === true} roster={rosterAlarms} onTest={handleTestAlarm} />
        </SettingsSection>

        <SettingsSection title="Automatic roster alarms" subtitle={profile.autoRosterAlarms === true ? "Enabled · Manage wake-up alarms" : "Disabled · Manage wake-up alarms"} icon={AlarmClock}>
        <RosterAlarmCard
          enabled={profile.autoRosterAlarms === true}
          state={rosterAlarms}
          onToggle={enabled =>
            commit({
              ...data,
              profile: {
                ...profile,
                autoRosterAlarms: enabled,
              },
            })
          }
        />

        </SettingsSection>

        <SettingsSection title="Alarm preferences" subtitle="Ringtone, volume, vibration and snooze" icon={Settings}>
          <AlarmPreferences />
        </SettingsSection>

        <SettingsSection title="Your profile" subtitle="Roster identity and hospital" icon={UserRound}>
          <Text style={S.label}>{profile.name}</Text>

          <Text style={S.muted}>Employee ID: {profile.id}</Text>

          <Button
            secondary
            title="Edit roster identity"
            onPress={openProfile}
          />

          <Field
            label="Daily roster aliases"
            value={profile.aliases || ''}
            onChangeText={value => editProfile('aliases', value)}
          />

          <Field
            label="Hospital"
            value={profile.hospital}
            onChangeText={value => editProfile('hospital', value)}
          />
        </SettingsSection>

       
<SettingsSection title="Shift and wake-up settings" subtitle="Duty times and preparation time" icon={Clock}>

  {shiftSettings ? (

    <>

      <Text style={S.muted}>
        Customize your hospital's shift starting
        times using the 24-hour clock.
      </Text>

      <Field
        label="Day shift starts"
        value={shiftSettings.dayStart}
        onChangeText={dayStart =>
          setShiftSettings(previous => ({
            ...previous,
            dayStart,
          }))
        }
        placeholder="07:00"
        maxLength={5}
        editable={!shiftSettingsSaving}
      />

      <Field
        label="Night shift starts"
        value={shiftSettings.nightStart}
        onChangeText={nightStart =>
          setShiftSettings(previous => ({
            ...previous,
            nightStart,
          }))
        }
        placeholder="19:00"
        maxLength={5}
        editable={!shiftSettingsSaving}
      />

      <Field
        label="Wake-up lead time (minutes)"
        value={shiftSettings.lead}
        onChangeText={lead =>
          setShiftSettings(previous => ({
            ...previous,
            lead,
          }))
        }
        keyboardType="number-pad"
        editable={!shiftSettingsSaving}
      />

      <Button
        title={
          shiftSettingsSaving
            ? 'Saving...'
            : 'Save shift preferences'
        }
        disabled={shiftSettingsSaving}
        onPress={saveShiftSettings}
      />

      <Button
        secondary
        title="Restore defaults"
        disabled={shiftSettingsSaving}
        onPress={() =>
          setShiftSettings({
            dayStart: '07:00',
            nightStart: '19:00',
            lead: '90',
          })
        }
      />

      <Button
        secondary
        title="Cancel"
        disabled={shiftSettingsSaving}
        onPress={() => setShiftSettings(null)}
      />

    </>

  ) : (

    <>

      <View style={S.row}>

        <Stat
          label="Day starts"
          value={profile.dayStart || '07:00'}
        />

        <Stat
          label="Night starts"
          value={profile.nightStart || '19:00'}
        />

      </View>

      <Stat
        label="Wake-up preparation"
        value={`${profile.lead ?? 90} min`}
      />

      <Button
        secondary
        title="Edit shift preferences"
        onPress={() =>
          setShiftSettings({
            dayStart:
              profile.dayStart || '07:00',

            nightStart:
              profile.nightStart || '19:00',

            lead:
              String(profile.lead ?? 90),
          })
        }
      />

    </>

  )}

  <Text style={S.muted}>
    Hospital time zone: UTC+3.
    Notification countdowns update automatically.
    Manage automatic ringing alarms in Settings.
  </Text>

</SettingsSection>



<SettingsSection title="Test your alarm" subtitle="Check sound and lock-screen delivery" icon={AlarmClock}>

  <View style={S.wakeAlarmHeader}>

    <View style={S.wakeAlarmIcon}>
      <AlarmClock
        size={26}
        color="#087F75"
        strokeWidth={2}
      />
    </View>

    <View style={S.flexOne}>

     <Text style={S.title}>
      Native alarm test
    </Text>

      <Text style={S.muted}>
        Native Android alarm system
      </Text>

    </View>

  </View>

  <View style={S.wakeAlarmInfo}>

    <Text style={S.wakeAlarmInfoText}>
      Test your alarm sound and vibration
      before enabling automatic roster alarms.
    </Text>

  </View>




  <Button
    title="Enable full-screen alarms"
    secondary
    onPress={handleFullScreenAlarmAccess}
  />


  <Button
    title="Test alarm in 30 seconds"
    onPress={handleTestAlarm}
  />

  <Button
    title="Cancel or stop test alarm"
    secondary
    onPress={handleCancelTestAlarm}
  />

  <Text style={S.wakeAlarmHint}>
    The test alarm uses your phone's alarm
    volume and works without internet.
  </Text>

</SettingsSection>

     


<SettingsSection title="Shift notifications" subtitle="Countdown and notification privacy" icon={Bell}>

  <Text style={S.muted}>
    See your next shift, live countdown and duty
    assignment without opening NurseKaal.
  </Text>

  <Text style={S.label}>
    {
      profile.notificationsEnabled
        ? 'Status: Enabled'
        : 'Status: Disabled'
    }
  </Text>

  <Button
    title={
      profile.notificationsEnabled
        ? 'Disable shift notifications'
        : 'Enable shift notifications'
    }
    secondary={profile.notificationsEnabled}
    onPress={async () => {

      try {
          if (profile.notificationsEnabled) {
          await editProfile('notificationsEnabled', false);
          return;
        }

        if (!notificationModuleAvailable()) {

          Alert.alert(
            'Notification module unavailable',
            'Rebuild the Android application.',
          );

          return;
        }

        const allowed =
          await requestNotificationPermission();

        if (!allowed) {

          Alert.alert(
            'Permission required',
            'Enable NurseKaal notifications ' +
            'in Android settings.',
          );

          return;
        }

        editProfile(
          'notificationsEnabled',
          true,
        );

      } catch (error) {

        Alert.alert(
          'Notification error',
          String(error),
        );
      }
    }}
  />

  <Button
    secondary
    title={
      profile.showDutyInNotifications
        ? 'Hide duty assignment'
        : 'Show duty assignment'
    }
    onPress={() =>

      editProfile(
        'showDutyInNotifications',
        !profile.showDutyInNotifications,
      )

    }
  />

  <Text style={S.muted}>
    Duty details are optional. Android lock-screen
    privacy settings control which information
    is visible when your phone is locked.
  </Text>

  <Button
    secondary
    title="Refresh next shift notification"
    onPress={async () => {

      try {

        if (!notificationModuleAvailable()) {

          Alert.alert(
            'Module unavailable',
            'Install the updated Android build.',
          );

          return;
        }

       if (!rosterStorageLoaded) {
          Alert.alert('Schedule unavailable', 'Your saved roster could not be loaded.');
          return;
        }
        const success = await syncBackgroundNotifications(data.shifts, profile);

        Alert.alert(
          success
            ? 'Notification updated'
            : 'No notification displayed',

          success
            ? 'Check your notification panel.'
            : 'Check notification permissions, ' +
              'settings and your upcoming schedule.',
        );

      } catch (error) {

        Alert.alert(
          'Notification error',
          String(error),
        );
      }
    }}
  />

</SettingsSection>


          
<SettingsSection title="Google account" subtitle="Manage your sign-in" icon={UserRound}>

  {!authReady ? (

    <View style={S.row}>

      <ActivityIndicator
        size="small"
        color={C.primary}
      />

      <Text style={S.muted}>
        Checking your account...
      </Text>

    </View>

  ) : account ? (

    <>

      <Text style={{
        ...S.label,
        color: C.success,
      }}>
        Signed in
      </Text>

      {!!account.name && (

        <Text style={S.title}>
          {account.name}
        </Text>

      )}

      <Text style={S.muted}>
        {account.email || account.uid}
      </Text>

      <Button
        secondary
        danger
        disabled={authBusy}
        title={
          authBusy
            ? 'Signing out...'
            : 'Sign out'
        }
        onPress={async () => {

          setAuthBusy(true);

          try {

            await clearTeamAlertsOnLogout(account?.uid);
            await logout();

          } catch (error) {

            Alert.alert(
              'Sign-out failed',
              error.message || String(error),
            );

          } finally {

            setAuthBusy(false);
          }
        }}
      />

    </>

  ) : (

    <>

      <Text style={S.muted}>
        You are not signed in.
        You can continue using your local
        nursing schedule without an account.
      </Text>

      <Button
        disabled={authBusy}
        title={
          authBusy
            ? 'Signing in...'
            : 'Sign in with Google'
        }
        onPress={async () => {

          setAuthBusy(true);

          try {

            await login();

          } catch (error) {

            Alert.alert(
              'Sign-in failed',
              error.message || String(error),
            );

          } finally {

            setAuthBusy(false);
          }
        }}
      />

    </>

  )}

  <Text style={S.muted}>
    Clinical assignments remain local. Cloud calendar sync is optional and uploads confirmed dates and codes only. Manage it in Team.
  </Text>

</SettingsSection>


        <SettingsSection title="Privacy" subtitle="Manage locally stored information" icon={LockKeyhole}>
          <Text style={S.muted}>Roster extraction is local. Optional cloud profiles and calendar sync use the internet. Device reset does not delete cloud data; delete the cloud calendar and profile in Team first if needed.</Text>
          <PrivacyReset />
        </SettingsSection>
      </>
    );
  }

  // ------------------------------------------------
  // MAIN LAYOUT
  // ------------------------------------------------

  const tabs = [
    {
      name: 'Home',
      Icon: House,
    },
    {
      name: 'Calendar',
      Icon: CalendarDays,
    },
    {
      name: 'Import',
      Icon: ScanLine,
    },
    {
      name: 'Team',
      Icon: Users,
    },
    {
      name: 'Settings',
      Icon: Settings,
    },
  ];

  return (
    <SafeAreaView style={S.screen} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar barStyle="dark-content" />

      <View style={S.header}>
        <View>
          <Text style={S.brand}>NurseKaal</Text>

          <Text style={S.tagline}>YOUR SHIFT. YOUR PEACE OF MIND.</Text>
        </View>

        <Text style={S.localBadge}>LOCAL</Text>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={S.content}
        keyboardShouldPersistTaps="handled"
      >
        {!!appError && (
          <View style={S.warningCard}>
            <Text style={S.warningText}>{appError}</Text>
          </View>
        )}

        {tab === 'Home' && renderHome()}

        {tab === 'Calendar' && renderCalendar()}

        {tab === 'Import' && renderImport()}

        {tab === 'Files' && renderFiles()}
        {tab === 'Team' && <ConnectHome key={account?.uid || 'signed-out'} account={account} authReady={authReady} profile={profile} rosterStorageLoaded={rosterStorageLoaded} onOpenSettings={() => navigate('Settings')} calendarSync={cloudCalendar} localShifts={data.shifts} teamBackRef={teamBackRef} onTeamNavigate={scrollTeamTop} />}

        {tab === 'Settings' && renderSettings()}
      </ScrollView>

      <View style={S.navigation}>
        {tabs.map(item => {
          const Icon = item.Icon;
          const active = tab === item.name || (tab === 'Files' && item.name === 'Import');

          return (
            <TouchableOpacity
              key={item.name}
              accessibilityRole="tab"
              accessibilityState={{
                selected: active,
              }}
              accessibilityLabel={item.name}
              activeOpacity={0.75}
              onPress={() => navigate(item.name)}
              style={[S.navItem, active && S.navActive]}
            >
              <Icon
                size={24}
                color={active ? C.primary : C.subtle}
                strokeWidth={active ? 2.5 : 1.8}
              />

              <Text style={[S.navText, active && S.activeNavText]}>
                {item.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );


async function handleFullScreenAlarmAccess() {
  try {
    const allowed =
      await requestFullScreenAlarmAccess();

    if (allowed) {
      Alert.alert(
        'Full-screen alarms enabled',
        'NurseKaal has permission to display alarms over the lock screen.',
      );
    }
  } catch (fullScreenError) {
    Alert.alert(
      'Alarm permission',
      String(
        fullScreenError?.message ||
          fullScreenError,
      ),
    );
  }
}


async function handleTestAlarm() {
  try {
    if (!alarmModuleAvailable()) {
      Alert.alert(
        'Alarm module unavailable',
        'Rebuild the Android application first.',
      );

      return;
    }

    const allowed =
      await canScheduleAlarms();

    if (!allowed) {
      Alert.alert(
        'Allow wake-up alarms',

        'NurseKaal needs Android Alarms & reminders access to ring at the correct time. Enable access, return to NurseKaal and press Test alarm again.',

        [
          {
            text: 'Cancel',
            style: 'cancel',
          },
          {
            text: 'Open settings',

            onPress: async () => {
              try {
                await requestAlarmAccess();
              } catch (permissionError) {
                Alert.alert(
                  'Permission error',
                  String(permissionError),
                );
              }
            },
          },
        ],
      );

      return;
    }

    const triggerAt =
      await scheduleTestAlarm(30);

    const timeText =
      new Date(triggerAt)
        .toLocaleTimeString(
          'en-US',
          {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          },
        );

    Alert.alert(
      'Test alarm scheduled',

      `Your alarm will ring at ${timeText}.\n\nLock your phone now to test the sound and vibration.`,
    );

  } catch (alarmError) {
    Alert.alert(
      'Alarm error',
      String(
        alarmError?.message ||
        alarmError,
      ),
    );
  }
}

async function handleCancelTestAlarm() {
  try {
    await cancelTestAlarm();

    Alert.alert(
      'Alarm cancelled',
      'The test alarm has been stopped.',
    );

  } catch (cancelError) {
    Alert.alert(
      'Alarm error',
      String(cancelError),
    );
  }
}



}

// --------------------------------------------------
// STYLES
// --------------------------------------------------

const S = StyleSheet.create({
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
    paddingBottom: 24,
    gap: 12,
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
    backgroundColor: '#EDF4F1',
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
    fontWeight: '800',
    letterSpacing: -0.9,
    color: C.primary,
  },

  tagline: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: C.muted,
    marginTop: 2,
  },

  localBadge: {
    backgroundColor: C.primaryLight,
    color: C.primaryDark,

    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,

    paddingHorizontal: 12,
    paddingVertical: 6,

    borderRadius: 24,
    borderWidth: 0,
    borderColor: '#C9E8DE',

    overflow: 'hidden',
  },

  // ==========================================
  // TYPOGRAPHY
  // ==========================================

  heading: {
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.6,
    lineHeight: 34,
    color: C.text,
  },

  title: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.35,
    lineHeight: 24,
    color: C.text,
  },

  label: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.15,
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
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.9,
    lineHeight: 34,
    color: C.primaryDark,
    fontVariant: ['tabular-nums'],
  },

  whiteText: {
    color: C.white,
  },

  // ==========================================
  // PREMIUM CARDS
  // ==========================================

  card: {
    backgroundColor: C.card,

    borderRadius: 20,
    padding: 16,
    gap: 10,

    borderWidth: 0,
    borderColor: C.border,

    elevation: 0,

    shadowColor: '#183F48',
    shadowOffset: {
      width: 0,
      height: 3,
    },
    shadowOpacity: 0,
    shadowRadius: 10,
  },

  privacyCard: {
    backgroundColor: '#E3F1E9',
    borderColor: '#CDE8DB',
    elevation: 0,
  },

  warningCard: {
    backgroundColor: C.warning,

    paddingHorizontal: 15,
    paddingVertical: 14,

    borderRadius: 16,
    borderWidth: 0,
    borderColor: '#EED7AA',

    borderLeftWidth: 3,
    borderLeftColor: '#D6A64D',
  },

  warningText: {
    color: C.warningText,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 21,
  },

  // ==========================================
  // INPUT FIELDS
  // ==========================================

  field: {
    marginBottom: 5,
    gap: 6,
  },

  input: {
    minHeight: 50,

    backgroundColor: '#F4F8F6',

    borderWidth: 1,
    borderColor: '#B9CEC5',
    borderRadius: 13,

    paddingHorizontal: 16,
    paddingVertical: 11,

    color: C.text,
    fontSize: 15,
    fontWeight: '500',

    textAlignVertical: 'center',
  },

  // ==========================================
  // PRIMARY & SECONDARY BUTTONS
  // ==========================================

  button: {
    minHeight: 48,

    backgroundColor: C.primary,

    paddingHorizontal: 16,
    paddingVertical: 12,

    borderRadius: 14,

    alignItems: 'center',
    justifyContent: 'center',

    marginVertical: 1,

    elevation: 0,

    shadowColor: C.primaryDark,
    shadowOffset: {
      width: 0,
      height: 3,
    },
    shadowOpacity: 0,
    shadowRadius: 6,
  },

  buttonText: {
    color: C.white,

    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.15,
    lineHeight: 21,

    textAlign: 'center',
  },

  buttonSecondary: {
    backgroundColor: C.primaryLight,

    borderWidth: 0,
    borderColor: '#CDE7DF',

    elevation: 0,
    shadowOpacity: 0,
  },

  buttonDanger: {
    backgroundColor: C.dangerLight,

    borderWidth: 0,
    borderColor: '#F4CDD4',

    elevation: 0,
    shadowOpacity: 0,
  },

  buttonDisabled: {
    opacity: 0.45,
    elevation: 0,
    shadowOpacity: 0,
  },

  // ==========================================
  // SIGNATURE DASHBOARD HERO
  // ==========================================

  hero: {
    backgroundColor: C.dark,

    paddingHorizontal: 20,
    paddingVertical: 19,

    borderRadius: 23,
    gap: 9,

    borderWidth: 0,
    borderColor: '#24565C',

    elevation: 0,

    shadowColor: '#103E45',
    shadowOffset: {
      width: 0,
      height: 7,
    },
    shadowOpacity: 0,
    shadowRadius: 14,
  },

  heroLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
    color: '#A5DFD4',
    lineHeight: 16,
  },

  heroTitle: {
    fontSize: 29,
    fontWeight: '800',
    letterSpacing: -1.0,
    lineHeight: 36,
    color: C.white,
  },

  heroText: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 21,
    color: '#C7DFDE',
  },

  countdown: {
    color: C.white,

    fontSize: 31,
    fontWeight: '800',
    letterSpacing: -0.8,
    lineHeight: 40,

    marginTop: 0,

    fontVariant: ['tabular-nums'],
  },

  // ==========================================
  // FLEX LAYOUT HELPERS
  // ==========================================

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 9,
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
    minHeight: 72,

    backgroundColor: '#E4EFEB',

    borderRadius: 15,
    borderWidth: 0,
    borderColor: '#DCEAE7',

    paddingHorizontal: 12,
    paddingVertical: 10,

    justifyContent: 'center',
    gap: 4,
  },

  statValue: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.8,
    lineHeight: 30,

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

    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,

    color: C.muted,
    textAlign: 'center',

    paddingTop: 6,
    paddingBottom: 8,
  },

  emptyCell: {
    width: '14.2857%',
    height: 62,
  },

  cellContainer: {
    width: '14.2857%',
    padding: 2,
  },

  cell: {
    height: 58,

    borderWidth: 1,
    borderRadius: 10,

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
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.1,
    lineHeight: 13,

    color: C.text,

    textAlign: 'center',
    maxWidth: '96%',
  },

  selectedCell: {
    borderWidth: 2,
    elevation: 2,

    shadowColor: C.primary,
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.12,
    shadowRadius: 4,
  },

  normalCell: {
    borderWidth: 1,
    elevation: 0,
    shadowOpacity: 0,
  },

  // ==========================================
  // SHIFT SELECTION CHIPS
  // ==========================================

  chip: {
    minWidth: 49,
    minHeight: 44,

    backgroundColor: '#E4EFEB',

    borderRadius: 12,
    borderWidth: 0,
    borderColor: '#DCEAE7',

    paddingHorizontal: 14,
    paddingVertical: 11,

    alignItems: 'center',
    justifyContent: 'center',
  },

  chipActive: {
    backgroundColor: C.primary,
    borderColor: C.primary,

    elevation: 1,
  },

  chipText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.15,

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
    gap: 7,

    marginVertical: 4,
  },

  monthButton: {
    width: '23%',

    minHeight: 46,

    backgroundColor: '#E4EFEB',

    borderRadius: 13,
    borderWidth: 0,
    borderColor: '#DCEAE7',

    paddingVertical: 13,

    alignItems: 'center',
    justifyContent: 'center',
  },

  monthButtonActive: {
    backgroundColor: C.primary,
    borderColor: C.primary,

    elevation: 2,
  },

  // ==========================================
  // EXTRACTION PROCESSING
  // ==========================================

  processing: {
    paddingHorizontal: 20,
    paddingVertical: 26,

    backgroundColor: C.primaryLight,

    borderWidth: 0,
    borderColor: '#CDE8DF',

    borderRadius: 16,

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
    paddingTop: 6,
    paddingBottom: 7,
    backgroundColor: '#FCFEFD',
    borderTopWidth: 1,
    borderTopColor: '#D5E4DE',

    elevation: 0,
    shadowColor: '#132E38',
    shadowOffset: {
      width: 0,
      height: -3,
    },
    shadowOpacity: 0,
    shadowRadius: 10,
  },

  navItem: {
    flex: 1,
    minHeight: 56,
    marginHorizontal: 2,
    paddingVertical: 6,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    gap: 3,
  },

  navActive: {
    backgroundColor: '#DDEFE8',
  },

  navText: {
    fontSize: 11,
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
// NURSEKAAL PREMIUM CALENDAR
// ==========================================

calendarHero: {
  backgroundColor: '#124B48',
  borderRadius: 21,
  padding: 17,
  gap: 10,
  borderWidth: 0,
  borderColor: '#285B60',
  elevation: 0,
},

calendarHeroRow: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 11,
},

calendarHeroIcon: {
  width: 57,
  height: 57,
  borderRadius: 18,
  alignItems: 'center',
  justifyContent: 'center',
},

calendarHeroTitle: {
  fontSize: 23,
  fontWeight: '800',
  color: '#FFFFFF',
  letterSpacing: -0.6,
},

calendarHeroCountdown: {
  fontSize: 15,
  fontWeight: '700',
  color: '#A5DFD4',
  fontVariant: ['tabular-nums'],
  lineHeight: 23,
},

// Monthly statistics

calendarStatsGrid: {
  flexDirection: 'row',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  rowGap: 10,
},

calendarStatCard: {
  width: '48.5%',
  backgroundColor: '#FCFEFD',
  borderRadius: 16,
  borderWidth: 0,
  borderColor: '#E1E8ED',
  padding: 12,
  gap: 8,
},

calendarStatHeader: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 8,
},

calendarStatIcon: {
  width: 35,
  height: 35,
  borderRadius: 11,
  alignItems: 'center',
  justifyContent: 'center',
},

calendarStatLabel: {
  flex: 1,
  fontSize: 12,
  fontWeight: '600',
  color: '#4D6765',
},

calendarStatNumber: {
  fontSize: 27,
  fontWeight: '800',
  letterSpacing: -0.8,
  fontVariant: ['tabular-nums'],
},

// Main calendar


calendarMonthHeader: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 10,
  paddingHorizontal: 6,
},
calendarArrow: {
  width: 42,
  height: 42,
  borderRadius: 12,
  backgroundColor: C.primaryLight,
  alignItems: 'center',
  justifyContent: 'center',
},
calendarMonthTitle: {
  color: C.text,
  fontSize: 22,
  fontWeight: '800',
  textAlign: 'center',
},
calendarYear: {
  color: C.muted,
  fontSize: 13,
  fontWeight: '600',
  textAlign: 'center',
},
calendarCoverage: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  backgroundColor: C.primaryLight,
  borderRadius: 12,
  padding: 9,
},
calendarCoverageText: {
  color: C.primaryDark,
  fontSize: 13,
  fontWeight: '700',
},
calendarHint: {
  color: C.muted,
  fontSize: 12,
  lineHeight: 18,
  paddingHorizontal: 4,
},
calendarDetailHeader: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 12,
},
calendarDetailIcon: {
  width: 54,
  height: 54,
  borderRadius: 16,
  alignItems: 'center',
  justifyContent: 'center',
},
calendarDetailTime: {
  flex: 1,
  padding: 12,
  gap: 6,
  backgroundColor: C.primaryLight,
  borderRadius: 14,
},
calendarRestCard: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 10,
  padding: 12,
  borderRadius: 14,
  backgroundColor: C.off,
},
calendarEditChip: {
  minWidth: 48,
  minHeight: 42,
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: 12,
  paddingHorizontal: 10,
  paddingVertical: 8,
},
calendarEditChipText: {
  fontSize: 13,
  fontWeight: '800',
},

calendarCardPremium: {
  padding: 9,
  gap: 12,
},

calendarGridPremium: {
  flexDirection: 'row',
  flexWrap: 'wrap',
  marginHorizontal: -2,
},

calendarWeekday: {
  width: '14.285%',
  textAlign: 'center',
  fontSize: 11,
  fontWeight: '700',
  color: '#526674',
  paddingBottom: 12,
  paddingTop: 4,
},

calendarCellWrapper: {
  width: '14.285%',
  padding: 2,
},

calendarBlank: {
  width: '14.285%',
  height: 66,
},

calendarCellPremium: {
  width: '100%',
  height: 62,
  borderRadius: 9,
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
  fontWeight: '700',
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

calendarTodayCell: {
  borderColor: '#FFFFFF',
  borderWidth: 2,
},

calendarNextCell: {
  borderColor: '#102F36',
  borderWidth: 2,
},

calendarSelectedCell: {
  borderColor: '#102F36',
  borderWidth: 2,
  elevation: 3,
},

calendarNextDot: {
  position: 'absolute',
  right: 3,
  bottom: 3,
  width: 5,
  height: 5,
  borderRadius: 3,
  backgroundColor: '#FFFFFF',
},

calendarLegend: {
  flexDirection: 'row',
  flexWrap: 'wrap',
  columnGap: 12,
  rowGap: 10,
  paddingTop: 10,
  borderTopWidth: 1,
  borderTopColor: '#D5E4DE',
},

calendarLegendItem: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 5,
},

calendarLegendDot: {
  width: 12,
  height: 12,
  borderRadius: 4,
  borderWidth: 0,
},

calendarLegendLabel: {
  color: '#4D6765',
  fontSize: 12,
  fontWeight: '600',
},

calendarWeekend: {
  color: '#84949C',
},

// ==========================================
// REUSABLE STYLES
// ==========================================

flexOne: {
  flex: 1,
},



calendarCodeLong: {
  fontSize: 14,
},

calendarCodeShort: {
  fontSize: 19,
},

calendarRestText: {
  flex: 1,
  color: '#38734D',
  lineHeight: 21,
},

calendarChipActive: {
  borderWidth: 2,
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
  width: 54,
  height: 54,
  borderRadius: 17,
  backgroundColor: '#E0F2EC',
  alignItems: 'center',
  justifyContent: 'center',
},

wakeAlarmInfo: {
  backgroundColor: '#DDEFE8',
  borderWidth: 0,
  borderColor: '#D4E8DF',
  borderRadius: 13,
  padding: 12,
},

wakeAlarmInfoText: {
  fontSize: 13,
  color: '#216B46',
  lineHeight: 21,
},

wakeAlarmFeatureRow: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  paddingVertical: 5,
  gap: 10,
},

wakeAlarmValue: {
  fontSize: 13,
  fontWeight: '700',
  color: '#132E38',
},

wakeAlarmHint: {
  fontSize: 12,
  color: '#4D6765',
  lineHeight: 18,
},


  homeHeroTop: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  homeHeroIcon: {width: 38, height: 38, borderRadius: 12, backgroundColor: '#25615D', alignItems: 'center', justifyContent: 'center'},
  homeCard: {padding: 14, gap: 7},
  homeCardHeader: {flexDirection: 'row', alignItems: 'center', gap: 10},
  homeCardIcon: {width: 36, height: 36, borderRadius: 12, backgroundColor: '#DDEFE8', alignItems: 'center', justifyContent: 'center'},
  homeCardTitle: {flex: 1, fontSize: 15, fontWeight: '700', color: '#173B3B'},
  homeCardValue: {fontSize: 25, fontWeight: '800', lineHeight: 32, color: '#065F58', fontVariant: ['tabular-nums']},
  homeActions: {gap: 7},
});

export default function NurseKaalRoot(){return <><App/><NurseKaalAlertHost/></>;}
