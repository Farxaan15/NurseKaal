import React, {useEffect, useState, useRef, useCallback} from 'react';
import {House, CalendarDays, ScanLine, Users, Settings} from 'lucide-react-native';
import {View, Text, TouchableOpacity, NativeModules, AppState, BackHandler, ActivityIndicator, StatusBar, Keyboard} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {getAuth, onAuthStateChanged} from '@react-native-firebase/auth';
import {NurseKaalAlertHost, AppAlert as Alert} from './src/NurseKaalAlert';
import {recognizeDocument} from './src/nativeExtraction';
import {load, save, initial} from './src/storage';
import {syncBackgroundNotifications} from './src/backgroundNotifications';
import {useConnectCalendar} from './src/useConnectCalendar';
import {useTeamIdentity} from './src/useTeamIdentity';
import {useRosterAlarms} from './src/RosterAlarms';
import {C, S} from './src/ui/theme';
import {KeyboardAwareLayout, KeyboardAwareScrollView} from './src/ui/KeyboardAware';
import {cleanName, normalizeCode, validDate} from './src/ui/rosterPresentation';
import HomeScreen from './src/screens/HomeScreen';
import BannerAd from './src/ads/BannerAd';
import UpdateGate from './src/UpdateGate';
import CalendarScreen from './src/screens/CalendarScreen';
import ImportScreen from './src/screens/ImportScreen';
import ImportReviewScreen from './src/screens/ImportReviewScreen';
import ImportHistoryScreen from './src/screens/ImportHistoryScreen';
import TeamScreen from './src/screens/TeamScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import ProfileScreen from './src/screens/ProfileScreen';
const {createManualMonth, manualChanges} = require('./src/manualMonth');
const {monthly} = require('./src/localExtraction');
const {hasRosterIdentity, identityConflictsWithSchedule, cancelRosterIdentitySetup} = require('./src/rosterIdentityPolicy');
const {reviewMonthly} = require('./src/monthlyRecovery');
const {daysInMonth, classify, upcoming, validShiftTime} = require('./src/engine');
const native = NativeModules.NurseKaalNative;
const now = new Date();

// --------------------------------------------------
// MAIN APPLICATION
// --------------------------------------------------

function App({versionBlocked}) {
  const [data, setData] = useState(initial);

  const [ready, setReady] = useState(false);

  const [rosterStorageLoaded, setRosterStorageLoaded] =
  useState(false);

  const [tab, setTab] = useState('Home');
  const [teamSignIn, setTeamSignIn] = useState(false);
  const [editScrollRequest, setEditScrollRequest] = useState(0);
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
  const profileForImport = useRef(false);

  const [profileSaving, setProfileSaving] = useState(false);

  const [shiftSettings, setShiftSettings] = useState(null);

  const [shiftSettingsSaving, setShiftSettingsSaving] =
    useState(false);

  // Import state

  const [queued, setQueued] = useState([]);

  const [pending, setPending] = useState(null);

  const [importYear, setImportYear] = useState(String(now.getFullYear()));

  const [importMonth, setImportMonth] = useState(String(now.getMonth() + 1));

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

  const teamIdentity = useTeamIdentity(account, profile);
  const cloudCalendar = useConnectCalendar({
    uid: account?.uid,
    ready: rosterStorageLoaded && authReady && teamIdentity.ready,
    profile: teamIdentity.profile,
    shifts: data.shifts,
    onRestore: restoreCloudShifts,
    onReconcile: reconcileConnectShifts,
  });

  const rosterAlarms = useRosterAlarms(
  rosterStorageLoaded,
  data.shifts,
  profile,
);

  const profileComplete = hasRosterIdentity(profile);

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

  const navigate = useCallback((destination, fromTeamSignIn = false) => {
    if (cloudRestoreLock.current) return;
    setTeamSignIn(destination === 'Settings' && fromTeamSignIn === true);
    setTab(destination);

    scrollRef.current?.scrollTo({
      y: 0,
      animated: false,
    });
  }, []);

  const openGoogleSettings = useCallback(() => navigate('Settings', true), [navigate]);

  useEffect(() => {
    if (teamSignIn && tab === 'Settings' && account?.uid) navigate('Team');
  }, [teamSignIn, tab, account?.uid, navigate]);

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
    profileForImport.current = false;
    setProfileDraft({...profile});
  }

  const cancelProfile = useCallback(() => {
    if (profileSaving) return;
    Keyboard.dismiss();
    cancelRosterIdentitySetup(profileForImport.current, {
      close: () => setProfileDraft(null),
      discard: () => {
        setQueued([]);
        setPending(null);
        setReviewDate(null);
        setReviewFilter('all');
        navigate('Import');
      },
    });
    profileForImport.current = false;
  }, [profileSaving, navigate]);

  useEffect(() => {
    if (!profileDraft) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      cancelProfile();
      return true;
    });
    return () => sub.remove();
  }, [profileDraft, cancelProfile]);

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

    if (identityConflictsWithSchedule(
      {...profile, name: cleanName(profile.name)}, {id, name}, data.shifts,
    )) {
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
        profileForImport.current = false;
        Keyboard.dismiss();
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
    setEditScrollRequest(value => value + 1);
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
      if (cloudRestoreLock.current || importLock.current || shareLock.current || profileDraft || profileSaving) {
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
          if (!profileComplete) {
            profileForImport.current = true;
            setProfileDraft(previous => previous || {...profile});
          }
        }
      } catch (e) {
        Alert.alert('Import failed', String(e));
      } finally {
        shareLock.current = false;
      }
    },
    [pending, navigate, profileComplete, profile, profileDraft, profileSaving],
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

  if (!sourceFiles.length) {
    Alert.alert('Select a document first');
    return;
  }

  if (!profileComplete) {
    profileForImport.current = true;
    setProfileDraft({...profile});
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

  importLock.current = true;
  setBusy(true);

  try {
    const pages = [];
    let failedFiles = 0;

    for (const file of manualOnly ? [] : sourceFiles) {
      try {
        // Monthly imports use physical-grid extraction.

        const raw = await recognizeDocument({
          uri: file.uri,
          type: 'monthly',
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
      } catch {
        failedFiles += 1;
      }
    }

    const extracted = await reviewMonthly(monthly, pages, profile, year, monthNumber, failedFiles);

    if (
      !Array.isArray(extracted.records) ||
      !extracted.records.length
    ) {
      throw new Error(
        'No schedule records were extracted.',
      );
    }

    if (__DEV__) {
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
      if (reviewedImport.type !== 'monthly') {
        throw new Error('Only monthly schedule imports are supported. Edit duty areas in Calendar.');
      }
      if (!reviewedImport.manualEntry && !profileComplete) {
        throw new Error('Set up your roster identity before saving a document import.');
      }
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

        // Explicit whole-roster confirmation
        // replaces individual row confirmations.

        shifts[date] = {
          ...old,

          code,
          displayLabel: old?.code === code ? old?.displayLabel || '' : '',
          area: old?.code === code ? old.area || '' : '',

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

  // ------------------------------------------------
  // LOADING
  // ------------------------------------------------

  if (versionBlocked) return null;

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
  // EXPLICIT ROSTER IDENTITY SETUP / EDIT
  // ------------------------------------------------

  const setup = profileDraft;

  if (setup) {
    return (
      <ProfileScreen
        setup={setup}
        queued={queued}
        setProfileDraft={setProfileDraft}
        profileSaving={profileSaving}
        saveProfile={saveProfile}
        cancelProfile={cancelProfile}
        profileComplete={profileComplete}
        hasSavedShifts={Object.keys(data.shifts).length > 0}
      />
    );
  }

  // Mission 12.1: manual calendar entry
  function openManualMonth(year, monthNumber) {
    if (busy || saving || pending || queued.length || importLock.current || shareLock.current || cloudRestoreLock.current) return;
    try {
      const draftMonth=createManualMonth(year,monthNumber,profile,data.shifts);
      setPending(draftMonth);
      setReviewDate(draftMonth.records.find(r=>!r.code)?.date || draftMonth.records[0].date);
      setReviewFilter('all');
      scrollRef.current?.scrollTo({y:0,animated:false});
    } catch(e) {Alert.alert('Unable to open month',e.message||String(e));}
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

      <KeyboardAwareLayout>
      <View style={S.header}>
        <View>
          <Text style={S.brand}>NurseKaal</Text>

          <Text style={S.tagline}>YOUR SHIFT. YOUR PEACE OF MIND.</Text>
        </View>

        <Text style={S.localBadge}>LOCAL</Text>
      </View>

      <KeyboardAwareScrollView
        ref={scrollRef}
        contentContainerStyle={S.content}
        keyboardShouldPersistTaps="handled"
      >
        {!!appError && (
          <View style={S.warningCard}>
            <Text style={S.warningText}>{appError}</Text>
          </View>
        )}

        {tab === 'Home' && <HomeScreen
          clock={clock}
          data={data}
          profile={profile}
          next={next}
          countdownText={countdownText}
          navigate={navigate}
        />}

        {tab === 'Calendar' && <CalendarScreen
          scrollRef={scrollRef}
          editScrollRequest={editScrollRequest}
          month={month}
          clock={clock}
          data={data}
          profile={profile}
          next={next}
          selected={selected}
          draft={draft}
          countdownText={countdownText}
          moveMonth={moveMonth}
          editCalendarDate={editCalendarDate}
          setDraft={setDraft}
          saveShift={saveShift}
          deleteShift={deleteShift}
          setSelected={setSelected}
        />}

        {tab === 'Import' && (pending ? (
          <ImportReviewScreen
            pending={pending}
            importYear={importYear}
            importMonth={importMonth}
            reviewFilter={reviewFilter}
            reviewDate={reviewDate}
            profile={profile}
            busy={busy}
            saving={saving}
            markMissingAsOff={markMissingAsOff}
            setReviewFilter={setReviewFilter}
            setReviewDate={setReviewDate}
            setReviewCode={setReviewCode}
            nextMissingShift={nextMissingShift}
            confirmImport={confirmImport}
            processFiles={processFiles}
            cancelReview={cancelReview}
          />
        ) : (
          <ImportScreen
            navigate={navigate}
            profile={profile}
            busy={busy}
            importFiles={importFiles}
            importYear={importYear}
            importMonth={importMonth}
            saving={saving}
            openManualMonth={openManualMonth}
            queued={queued}
            setImportYear={setImportYear}
            setImportMonth={setImportMonth}
            processFiles={processFiles}
            setQueued={setQueued}
          />
        ))}

        {tab === 'Files' && <ImportHistoryScreen
          navigate={navigate}
          data={data}
          commit={commit}
        />}
        {tab === 'Team' && <TeamScreen
          account={account}
          authReady={authReady}
          teamIdentity={teamIdentity}
          rosterStorageLoaded={rosterStorageLoaded}
          navigate={navigate}
          cloudCalendar={cloudCalendar}
          data={data}
          teamBackRef={teamBackRef}
          openGoogleSettings={openGoogleSettings}
          scrollTeamTop={scrollTeamTop}
        />}

        {tab === 'Settings' && <SettingsScreen
          scrollRef={scrollRef}
          openGoogleAccount={teamSignIn}
          profile={profile}
          data={data}
          editProfile={editProfile}
          rosterAlarms={rosterAlarms}
          commit={commit}
          openProfile={openProfile}
          shiftSettings={shiftSettings}
          setShiftSettings={setShiftSettings}
          shiftSettingsSaving={shiftSettingsSaving}
          saveShiftSettings={saveShiftSettings}
          rosterStorageLoaded={rosterStorageLoaded}
          authReady={authReady}
          account={account}
          authBusy={authBusy}
          setAuthBusy={setAuthBusy}
        />}
      </KeyboardAwareScrollView>

      {!versionBlocked &&
        !busy &&
        !saving &&
        !profileDraft &&
        !pending &&
        !selected &&
        queued.length === 0 && (
          <BannerAd />
        )}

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
      </KeyboardAwareLayout>
    </SafeAreaView>
  );
}

export default function NurseKaalRoot(){
  return <UpdateGate renderApp={blocked => <App versionBlocked={blocked}/>} alertHost={<NurseKaalAlertHost/>}/>;
}
