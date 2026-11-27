const {classify, timing} = require('./engine');

// Use the same timing engine as the calendar and next-shift notification.
function buildRosterAlarmPlan(shifts, profile) {
  if (profile.autoRosterAlarms !== true) {
    return {enabled: false, alarms: []};
  }
  const rawLead = profile.lead ?? 90;
  const rawOffset = profile.offset ?? 180;
  const lead = Number(rawLead);
  const offset = Number(rawOffset);
  if (
    String(rawLead).trim() === '' ||
    !Number.isInteger(lead) || lead < 0 || lead > 1440 ||
    String(rawOffset).trim() === '' ||
    !Number.isInteger(offset) || offset < -720 || offset > 840
  ) {
    throw new Error('Enter a valid preparation time (0–1440 minutes) and hospital time zone. Existing alarms are unchanged.');
  }
  const alarms = [];
  Object.entries(shifts || {}).forEach(([date, shift]) => {
    if (!shift || shift.confirmed !== true) {
      return;
    }
    const classified = classify(shift.code, profile.codes);
    if (!['day', 'night', 'work'].includes(classified.kind) || !classified.time) {
      return;
    }
    const code = String(shift.code || '').trim().toUpperCase();
    const time = String(classified.time);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) || !code || code.length > 32) {
      throw new Error(`Invalid confirmed shift timing: ${date}. Existing alarms are unchanged.`);
    }
    const dateCheck = new Date(`${date}T00:00:00Z`);
    if (!Number.isFinite(dateCheck.getTime()) || dateCheck.toISOString().slice(0, 10) !== date) {
      throw new Error(`Invalid roster date: ${date}.`);
    }
    const times = timing(date, classified, lead, offset);
    if (!times || !Number.isSafeInteger(times.start) || !Number.isSafeInteger(times.alarm)) {
      throw new Error(`Cannot calculate alarm for ${date}. Existing alarms are unchanged.`);
    }
    // Include past records: native code decides whether to preserve a snooze,
    // retain consumed history or skip a newly imported overdue alarm.
    alarms.push({date, code, kind: classified.kind, time, startAt: times.start, alarmAt: times.alarm});
  });
  alarms.sort((a, b) => a.alarmAt - b.alarmAt);
  return {enabled: true, alarms};
}

module.exports = {buildRosterAlarmPlan};
