
import AsyncStorage from
  '@react-native-async-storage/async-storage';

const KEY = 'nursekaal.local.v1';

export const initial = {
  profile: {
    id: '',
    name: '',
    aliases: '',
    hospital: '',

    // Default shift times
    dayStart: '07:00',
    nightStart: '19:00',

    // Wake-up preparation time
    lead: 90,

    // Hospital timezone: UTC+3
    offset: 180,

    // Custom shift definitions
    codes: {},

    // Notification preferences
    notificationsEnabled: false,
    showDutyInNotifications: false,
  },

  shifts: {},
  imports: [],
};

export async function load() {
  const raw = await AsyncStorage.getItem(KEY);

  if (!raw) {
    return initial;
  }

  const saved = JSON.parse(raw);

  return {
    ...initial,
    ...saved,

    profile: {
      ...initial.profile,
      ...saved.profile,
    },

    shifts: saved.shifts || {},
    imports: saved.imports || [],
  };
}

export async function save(data) {
  await AsyncStorage.setItem(
    KEY,
    JSON.stringify(data),
  );
}
