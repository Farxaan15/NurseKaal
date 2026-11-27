
const { classify } = require('./engine');

const MONTH_NAMES = [
  'JANUARY', 'FEBRUARY', 'MARCH',
  'APRIL', 'MAY', 'JUNE',
  'JULY', 'AUGUST', 'SEPTEMBER',
  'OCTOBER', 'NOVEMBER', 'DECEMBER',
];

function normalize(value) {
  return String(value || '')
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function validDate(value) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

const cx = t => (t.left + t.right) / 2;
const cy = t => (t.top + t.bottom) / 2;
const height = t => t.bottom - t.top;

function validToken(t) {
  return (
    typeof t.text === 'string' &&
    [t.left, t.right, t.top, t.bottom].every(Number.isFinite) &&
    t.right > t.left &&
    t.bottom > t.top
  );
}

function median(values) {
  if (!values.length) return 0;

  const sorted = [...values].sort((a, b) => a - b);

  return (
    sorted[Math.floor((sorted.length - 1) / 2)] +
    sorted[Math.floor(sorted.length / 2)]
  ) / 2;
}

// Group OCR elements into horizontal rows.
function groupRows(elements) {
  const tokens = elements
    .filter(validToken)
    .sort((a, b) => cy(a) - cy(b));

  const typicalHeight = median(tokens.map(height));

  const tolerance = Math.max(
    0.1,
    typicalHeight * 0.55,
  );

  const rows = [];

  for (const token of tokens) {
    let best = null;
    let distance = Infinity;

    for (const row of rows) {
      const d = Math.abs(row.y - cy(token));

      if (d <= tolerance && d < distance) {
        best = row;
        distance = d;
      }
    }

    if (!best) {
      best = {
        y: cy(token),
        tokens: [],
      };

      rows.push(best);
    }

    best.tokens.push(token);

    best.y =
      best.tokens.reduce((sum, t) => sum + cy(t), 0) /
      best.tokens.length;
  }

  return rows
    .sort((a, b) => a.y - b.y)
    .map(row => ({
      ...row,
      tokens: row.tokens.sort(
        (a, b) => a.left - b.left,
      ),
      text: row.tokens
        .sort((a, b) => a.left - b.left)
        .map(t => t.text)
        .join(' '),
    }));
}

// Detect a date such as:
// DATE: 16 NOVEMBER 2026
function detectDailyDate(pages) {
  const dates = new Set();

  const monthPattern = MONTH_NAMES
    .flatMap(m => [m, m.slice(0, 3)])
    .join('|');

  const pattern = new RegExp(
    '\\b(\\d{1,2})\\s+(' +
      monthPattern +
      ')\\s+(20\\d{2})\\b',
    'g',
  );

  for (const page of pages) {
    const rows = groupRows(page.elements || []);

    // The document date should appear near the top.
    const text = rows
      .slice(0, 8)
      .map(row => normalize(row.text))
      .join(' ');

    for (const match of text.matchAll(pattern)) {
      const day = Number(match[1]);

      const month = MONTH_NAMES.findIndex(
        m => m === match[2] ||
             m.slice(0, 3) === match[2],
      ) + 1;

      const year = Number(match[3]);

      const date =
        `${year}-${String(month).padStart(2, '0')}-` +
        String(day).padStart(2, '0');

      if (month > 0 && validDate(date)) {
        dates.add(date);
      }
    }
  }

  if (dates.size > 1) {
    throw Error(
      'Multiple document dates found. Import one daily roster at a time.',
    );
  }

  return [...dates][0] || null;
}

function profileNames(profile) {
  return [...new Set([
    profile.name,
    ...String(profile.aliases || '').split(','),
  ].map(normalize).filter(Boolean))];
}

// Recognize the primary clinical assignment rows.
const CLINICAL_AREA =
  /^(?:\d+(?:\s+\d+)?\s+)?(?:CHARGE NURSE|SCREENING UNIT|TRIAGE|REASSESSMENT|TRAUMA BAY|TRAUMA ISOLATION|CRITICAL CARE|FAST TRACK|ISO|GYNE ROOM|ADULT CARE|TREATMENT|RAZ|CDU ADULT|CDU PEDIA|PEDIATRICS)\b/;

function identifyArea(row) {
  const tokens = row.tokens;

  // Clinical area normally appears at the left.
  const max = Math.min(tokens.length, 9);

  let result = null;

  for (let i = 1; i <= max; i++) {
    const text = normalize(
      tokens.slice(0, i)
        .map(t => t.text)
        .join(' '),
    );

    if (!CLINICAL_AREA.test(text)) {
      continue;
    }

    // Keep numeric bed numbers and recognized qualifiers.
    const last = normalize(tokens[i - 1].text);

    if (
      i > 1 &&
      !/^(?:\d+(?:\s+\d+)*|NURSE|UNIT|BAY|ISOLATION|CARE|TRACK|ROOM|ADULT|PEDIA|CHARGE|PEDIATRICS|TRIAGE|REASSESSMENT|TREATMENT|RAZ|ISO|SCREENING|CRITICAL|FAST|GYNE|CDU|TRAUMA)$/.test(last)
    ) {
      break;
    }

    result = {
      area: tokens.slice(0, i)
        .map(t => t.text)
        .join(' ')
        .replace(/^\d+(?:[-–]\d+)?[.)]?\s+/, '')
        .trim(),
      right: tokens[i - 1].right,
      consumed: i,
    };
  }

  return result;
}

function findNameMatches(tokens, names) {
  const results = [];

  for (let i = 0; i < tokens.length; i++) {
    // Account for names split into multiple OCR elements.
    for (
      let size = 1;
      size <= 6 && i + size <= tokens.length;
      size++
    ) {
      const group = tokens.slice(i, i + size);

      const text = normalize(
        group.map(t => t.text).join(' '),
      );

      if (!names.includes(text)) {
        continue;
      }

      results.push({
        text,
        x: (group[0].left + group[group.length - 1].right) / 2,
        left: group[0].left,
        right: group[group.length - 1].right,
      });
    }
  }

  return results.filter((value, index, all) =>
    all.findIndex(v =>
      v.text === value.text &&
      v.left === value.left &&
      v.right === value.right
    ) === index
  );
}

function extractDailyAssignment(
  pages,
  profile,
  selectedDate,
  selectedCode,
) {
  const names = profileNames(profile);

  const id = String(profile.id || '').trim();

  if (!id || !names.length) {
    throw Error('Complete your employee profile.');
  }

  const detectedDate = detectDailyDate(pages);

  if (detectedDate &&
      selectedDate &&
      detectedDate !== selectedDate) {
    throw Error(
      'Document date is ' + detectedDate +
      ', but the selected date is ' + selectedDate +
      '. Select the document date and extract again.',
    );
  }

  const date = detectedDate || selectedDate;

  if (!validDate(date)) {
    throw Error('Select a valid duty date.');
  }

  const selectedKind = classify(
    selectedCode,
    profile.codes,
  ).kind;

  if (!['day', 'night'].includes(selectedKind)) {
    throw Error('Choose Day or Night duty.');
  }

  const candidates = [];

  for (const page of pages) {
    const elements = (page.elements || [])
      .filter(validToken);

    const rows = groupRows(elements);

    for (const row of rows) {
      const label = identifyArea(row);

      if (!label) continue;

      const staffTokens = row.tokens
        .slice(label.consumed)
        .filter(t => cx(t) > label.right);

      const matches = findNameMatches(
        staffTokens,
        names,
      );

      const idTokens = staffTokens.filter(
        t => (t.text.match(/\d+/g) || []).includes(id),
      );

      if (!matches.length && !idTokens.length) {
        continue;
      }

      candidates.push({
        area: label.area,
        page: page.page,
        evidence: row.text,
        names: matches.map(m => m.text),
        idFound: idTokens.length > 0,
      });
    }
  }

  if (!candidates.length) {
    throw Error(
      'No matching employee found in a recognized clinical assignment row. ' +
      'Check the roster alias or use manual duty entry.',
    );
  }

  // Exact ID candidates have priority.
  const idMatches = candidates.filter(c => c.idFound);

  const eligible = idMatches.length
    ? idMatches
    : candidates;

  const areas = [...new Set(
    eligible.map(c => c.area),
  )];

  // Never silently choose between competing assignments.
  const unique = areas.length === 1;

  const candidate = unique ? eligible[0] : null;

  return {
    type: 'daily',

    identity: idMatches.length
      ? 'id_found'
      : 'alias_review',

    detectedId: idMatches.length ? id : '',

    detectedName: profile.name,

    detectedDate,

    warnings: [
      detectedDate
        ? 'Document date detected: ' + detectedDate
        : 'Document date could not be detected.',

      'Verify the employee and day/night column.',

      ...(unique
        ? []
        : ['Multiple possible assignments found. Select the correct area.']),
    ],

    candidates: eligible,

    records: [{
      date,

      code: selectedKind === 'night' ? 'N' : 'D',

      area: candidate?.area || '',

      uncertain: true,

      evidence: candidate
        ? `Page ${candidate.page}: ${candidate.evidence}`
        : 'Multiple possible assignments: ' + areas.join('; '),

      areaCandidates: areas,
    }],
  };
}

module.exports = {
  extractDailyAssignment,
  detectDailyDate,
  groupRows,
};
