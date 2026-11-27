const {cleanRosterName} = require('./identity');

const {
  extractMonthly,
  daysInMonth,
  dateKey,
  normalizeName,
  classify,
} = require('./engine');



// ---------------------------------------------
// Monthly roster extraction
// ---------------------------------------------

function monthly(pages, profile, year, month) {
  if (
    !Number.isInteger(year) ||
    year < 2000 ||
    year > 2100 ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    throw Error('Enter the roster month and year.');
  }

  const expected = daysInMonth(year, month);
  const employeeId = String(profile.id || '').trim();

  if (!employeeId || !profile.name?.trim()) {
    throw Error('Complete your employee profile.');
  }

  // -------------------------------------------
  // Physical table extraction: preferred path
  // -------------------------------------------

  const physicalMatches = pages.filter(
    p => p.grid?.status === 'success',
  );

  const gridDiagnostics = pages
    .filter(p => p.grid)
    .map(p => {
      const g = p.grid;

      return [
        `Page ${p.page}: ${g.status}`,
        `ID matches: ${g.idMatches ?? 0}`,
        `Vertical lines: ${g.verticalLines ?? 0}`,
        `Header anchors: ${g.headerAnchors ?? 0}`,
      ].join(', ');
    });

  const physicalIdCount = pages.reduce(
    (sum, p) => sum + (p.grid?.idMatches || 0),
    0,
  );

  if (
    physicalMatches.length > 1 ||
    physicalIdCount > 1
  ) {
    throw Error(
      'Multiple employee matches found. ' +
      'Import one roster version at a time.',
    );
  }

  if (physicalMatches.length === 1) {
    const page = physicalMatches[0];
    const grid = page.grid;

    if (
      String(grid.detectedId) !== employeeId
    ) {
      throw Error('Employee identity mismatch.');
    }

    if (
      !Array.isArray(grid.slots) ||
      grid.slots.length !== expected ||
      !grid.slots.every(
        (slot, i) => slot.day === i + 1,
      )
    ) {
      throw Error('Invalid physical date grid.');
    }

    const detected = normalizeName(
      grid.detectedName,
    );

    const wanted = normalizeName(profile.name);

    const verified =
      wanted.length > 0 &&
      (` ${detected} `).includes(` ${wanted} `);

    const empty = grid.slots.filter(
      s => !String(s.code || '').trim(),
    ).length;

    if (empty === expected) {
      throw Error(
        'Physical table detected, but shift ' +
        'recognition returned no readable cells.',
      );
    }

    return {
      type: 'monthly',

      identity: verified
        ? 'id_and_name'
        : 'id_only',

      detectedId: employeeId,
      detectedName: cleanRosterName(grid.detectedName),

      warnings: [
        'Physical table borders detected.',
        'Confirm the roster month and year.',
        'Compare every shift with the source.',
        `${grid.headerAnchors} date headers verified.`,
        ...(empty
          ? [`${empty} cells require manual entry.`]
          : []),
        ...(!verified
          ? ['Confirm the detected employee name.']
          : []),
      ],

      records: grid.slots.map(slot => ({
        date: dateKey(year, month, slot.day),
        code: String(slot.code || '').trim(),
        area: '',
        uncertain: true,
        evidence:
          `Physical grid: ${page.page}, ` +
          `day ${slot.day}`,
      })),
    };
  }

  // -------------------------------------------
  // Existing geometric extraction: fallback
  // -------------------------------------------

  const diagnostics = [];

  const matches = extractMonthly(
    pages,
    employeeId,
    profile.name,
    expected,
    diagnostics,
  );

  if (matches.length !== 1) {
    const message = matches.length
      ? 'Multiple matching rows found.'
      : diagnostics.some(p => p.idMatches)
      ? 'Employee ID found, but table alignment failed.'
      : 'Employee ID not detected.';

    throw Error(
      message +
      '\n\nPhysical table diagnostics:\n' +
      (
        gridDiagnostics.join('\n') ||
        'Native grid extraction unavailable.'
      ) +
      '\n\nGeometric fallback:\n' +
      diagnostics.map((p, i) =>
        `Page ${i + 1}: ${p.method}, ` +
        `${p.elements} elements, ` +
        `ID matches ${p.idMatches}, ` +
        `date anchors ${p.headerAnchors}`,
      ).join('\n'),
    );
  }

  const match = matches[0];

  if (match.slots.length !== expected) {
    throw Error('Incorrect number of date columns.');
  }

  return {
    type: 'monthly',

    identity: match.verified
      ? 'id_and_name'
      : 'id_only',

    detectedId: employeeId,
    detectedName: cleanRosterName(match.detected),

    warnings: [
      'Geometric fallback used.',
      'Confirm month/year and every shift.',
      ...(match.inferred
        ? ['Some date positions were estimated.']
        : []),
      ...(!match.verified
        ? ['Name could not be verified automatically.']
        : []),
    ],

    records: match.slots.map(slot => ({
      date: dateKey(year, month, slot.day),
      code: slot.code,
      area: '',

      uncertain:
        slot.uncertain ||
        !slot.code ||
        classify(
          slot.code,
          profile.codes,
        ).kind === 'unknown' ||
        !match.verified,

      evidence:
        `Page ${match.page}, day ${slot.day}`,
    })),
  };
}

// ---------------------------------------------
// Daily assignment extraction
// ---------------------------------------------

function daily(pages, profile, date, code) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  ) {
    throw Error('Enter a valid duty date.');
  }

  if (
    !['day', 'night'].includes(
      classify(code, profile.codes).kind,
    )
  ) {
    throw Error('Choose D or N.');
  }

  const names = [
    profile.name,
    ...String(profile.aliases || '').split(','),
  ]
    .map(normalizeName)
    .filter(Boolean);

  const candidates = [];

  for (const page of pages) {
    const elements = page.elements || [];

    for (const token of elements) {
      const center =
        (token.top + token.bottom) / 2;

      const tolerance = Math.max(
        2,
        (token.bottom - token.top) * 0.55,
      );

      const row = elements
        .filter(t =>
          Math.abs(
            (t.top + t.bottom) / 2 - center,
          ) <= tolerance,
        )
        .sort((a, b) => a.left - b.left);

      const text = normalizeName(
        row.map(t => t.text).join(' '),
      );

      const idFound = row.some(
        t => t.text.trim() === profile.id.trim(),
      );

      const nameFound = names.some(
        n => (` ${text} `).includes(` ${n} `),
      );

      if (idFound || nameFound) {
        candidates.push({
          page: page.page,
          id: idFound,
          name: nameFound,
        });
      }
    }
  }

  if (!candidates.length) {
    throw Error(
      'No employee ID or confirmed name alias found.',
    );
  }

  const idFound = candidates.some(c => c.id);

  return {
    type: 'daily',

    identity: idFound
      ? 'id_found'
      : 'name_found',

    detectedId: idFound ? profile.id : '',
    detectedName: 'Confirm from source',

    warnings: [
      'Daily station mapping requires confirmation.',
    ],

    records: [{
      date,
      code,
      area: '',
      uncertain: true,
      evidence:
        'Identity candidate found. Confirm duty area.',
    }],
  };
}

module.exports = { monthly, daily };
