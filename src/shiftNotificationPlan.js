const {classify, resolveShift, timing} = require('./engine');

function buildShiftNotificationPlan(shifts, profile) {
  const enabled = profile.notificationsEnabled === true;
  const offset = Number(profile.offset ?? 180);
  const lead = Number(profile.lead ?? 90);
  if (!enabled) {
    return {enabled: false, offset: 180, showArea: false, days: []};
  }
  if (!Number.isInteger(offset) || offset < -720 || offset > 840 ||
      !Number.isInteger(lead) || lead < 0 || lead > 1440) {
    throw new Error('Invalid hospital time zone or preparation time.');
  }
  const showArea = profile.showDutyInNotifications === true;
  const days = [];
  for (const [date, shift] of Object.entries(shifts || {})) {
    if (!shift || shift.confirmed !== true || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      continue;
    }
    const parsed = new Date(`${date}T00:00:00Z`);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
      continue;
    }
    const definition = resolveShift(shift.code, profile);
    const kind = definition?.kind || classify(shift.code, profile.codes).kind;
    const item = {date, kind: String(kind || 'unknown')};
    if (['day', 'night', 'work'].includes(item.kind) && definition) {
      const times = timing(date, definition, lead, offset);
      if (times && Number.isSafeInteger(times.start) && Number.isSafeInteger(times.alarm)) {
        item.start = times.start;
        item.alarm = times.alarm;
        if (showArea) {
          item.area = String(shift.area || '').trim().slice(0, 240);
        }
      }
    }
    days.push(item);
  }
  days.sort((a, b) => a.date.localeCompare(b.date));
  if (days.length > 5000) {
    throw new Error('Notification roster exceeds 5000 confirmed dates.');
  }
  return {enabled, offset, showArea, days};
}

module.exports = {buildShiftNotificationPlan};
