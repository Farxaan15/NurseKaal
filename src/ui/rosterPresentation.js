import {Sun, Moon, Coffee, GraduationCap, Palmtree, Clock, CircleDashed, Minus} from 'lucide-react-native';
import {C} from './theme';
const {classify} = require('../engine');
const {applyColor, contrast} = require('../calendarColors');
const {applyDateColor} = require('./screenFlow');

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



function calendarVisual(raw, customCodes, colors, personalColor) {
  const visual = applyColor(defaultCalendarVisual(raw, customCodes), normalizeCode(raw), colors);
  return applyDateColor(visual, personalColor);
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

export {cleanName, normalizeCode, displayCode, calendarCellLabel, validDate, calendarVisual, reviewCellVisual, formatDate, formatTime};
