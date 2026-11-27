
import { NativeModules } from 'react-native';

const { daysInMonth } = require('./engine');

const native = NativeModules.NurseKaalNative;

export async function recognizeDocument({
  uri,
  type,
  profile,
  year,
  month,
}) {
  if (!native) {
    throw new Error(
      'NurseKaal native module is unavailable.',
    );
  }

  if (!uri) {
    throw new Error('No document selected.');
  }

  // ==========================================
  // MONTHLY PHYSICAL GRID EXTRACTION
  // ==========================================

  if (type === 'monthly') {
    const employeeId = String(
      profile?.id || '',
    ).trim();

    const rosterYear = Number(year);
    const rosterMonth = Number(month);

    if (!employeeId) {
      throw new Error(
        'Employee ID is required.',
      );
    }

    if (
      !Number.isInteger(rosterYear) ||
      rosterYear < 1900 ||
      rosterYear > 2200
    ) {
      throw new Error('Invalid roster year.');
    }

    if (
      !Number.isInteger(rosterMonth) ||
      rosterMonth < 1 ||
      rosterMonth > 12
    ) {
      throw new Error('Invalid roster month.');
    }

    const expectedDays = daysInMonth(
      rosterYear,
      rosterMonth,
    );

    if (
      typeof native.recognizeRoster !== 'function'
    ) {
      throw new Error(
        'Physical grid extraction is not available ' +
          'in the installed Android application. ' +
          'Rebuild NurseKaal.',
      );
    }

    if (__DEV__) {
      console.log(
        '[NurseKaal] Physical grid extraction started',
        {
          year: rosterYear,
          month: rosterMonth,
          expectedDays,
        },
      );
    }

    const result = await native.recognizeRoster(
      uri,
      employeeId,
      expectedDays,
    );

    return result;
  }

  // ==========================================
  // DAILY ASSIGNMENT EXTRACTION
  // ==========================================

  if (type === 'daily') {
    if (
      typeof native.recognize !== 'function'
    ) {
      throw new Error(
        'Native OCR is unavailable.',
      );
    }

    if (__DEV__) {
      console.log(
        '[NurseKaal] Daily assignment extraction started',
      );
    }

    return await native.recognize(uri);
  }

  throw new Error(
    'Unsupported roster import type: ' + type,
  );
}
