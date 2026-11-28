const {rosterTrace} = require('./rosterTrace');

const pad = n => String(n).padStart(2, '0');

const dateKey = (y, m, d) =>
  `${y}-${pad(m)}-${pad(d)}`;

const daysInMonth = (y, m) =>
  new Date(y, m, 0).getDate();

const CODES = {
  D: { kind: 'day', time: '07:00' },
  N: { kind: 'night', time: '19:00' },
  DC: { kind: 'day', time: '07:00' },
  NC: { kind: 'night', time: '19:00' },
  AL: { kind: 'leave' },
  OFF: { kind: 'off' },
  '/': { kind: 'off' },
};

function classify(raw, custom = {}) {
  const code = String(raw || '')
    .trim()
    .toUpperCase();

  return {
    code,
    ...(custom?.[code] ||
      CODES[code] ||
      { kind: 'unknown' }),
  };
}


function validShiftTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(
    String(value || ''),
  );
}

function resolveShift(raw, profile = {}) {
  const shift = classify(
    raw,
    profile.codes,
  );

  const custom = profile.codes?.[shift.code];

  // Explicit per-code configuration takes priority.
  if (custom && validShiftTime(custom.time)) {
    return shift;
  }

  if (shift.kind === 'day') {
    return {
      ...shift,

      time: validShiftTime(profile.dayStart)
        ? profile.dayStart
        : '07:00',
    };
  }

  if (shift.kind === 'night') {
    return {
      ...shift,

      time: validShiftTime(profile.nightStart)
        ? profile.nightStart
        : '19:00',
    };
  }

  return shift;
}

function timing(
  date,
  shift,
  lead = 90,
  offset = 180,
) {

  if (
    !validShiftTime(shift?.time) ||
    !['day', 'night', 'work'].includes(
      shift.kind,
    )
  ) {
    return null;
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  ) {
    return null;
  }

  const [y, m, d] =
    date.split('-').map(Number);

  const [h, min] =
    shift.time.split(':').map(Number);

  const parsedLead = Number(lead);
  const parsedOffset = Number(offset);

  const safeLead =
    Number.isFinite(parsedLead) &&
    parsedLead >= 0 &&
    parsedLead <= 1440
      ? parsedLead
      : 90;

  const safeOffset =
    Number.isFinite(parsedOffset) &&
    parsedOffset >= -720 &&
    parsedOffset <= 840
      ? parsedOffset
      : 180;

  const start =
    Date.UTC(y, m - 1, d, h, min) -
    safeOffset * 60000;

  return {
    start,
    alarm: start - safeLead * 60000,
  };
}

function upcoming(
  shifts,
  profile,
  now = Date.now(),
) {

  return (
    Object.entries(shifts)

      .filter(([, shift]) => shift.confirmed)

      .map(([date, shift]) => {

        const definition = resolveShift(
          shift.code,
          profile,
        );

        const times = timing(
          date,
          definition,
          profile.lead ?? 90,
          profile.offset ?? 180,
        );

        if (!times) {
          return null;
        }

        return {
          ...shift,
          date,

          ...times,
        };
      })

      .filter(
        shift =>
          shift &&
          shift.start > now,
      )

      .sort(
        (a, b) => a.start - b.start,
      )[0] || null
  );
}


function normalizeName(value) {
  return String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// --------------------------------------------------
// Geometry helpers
// --------------------------------------------------

const cx = t => (t.left + t.right) / 2;
const cy = t => (t.top + t.bottom) / 2;
const height = t => Math.max(0.1, t.bottom - t.top);
const width = t => Math.max(0.1, t.right - t.left);

function median(values) {
  if (!values.length) return 0;

  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function validElement(t) {
  return (
    typeof t.text === 'string' &&
    [t.left, t.right, t.top, t.bottom].every(
      Number.isFinite,
    ) &&
    t.right > t.left &&
    t.bottom > t.top
  );
}

// --------------------------------------------------
// Employee ID matching
// --------------------------------------------------

function findEmployeeTokens(elements, employeeId) {
  return elements.filter(t => {
    const numbers = t.text.match(/\d+/g) || [];
    return numbers.includes(employeeId);
  });
}

// --------------------------------------------------
// Collect candidate date headers
// --------------------------------------------------

function collectDateAnchors(elements, employee) {
  const result = [];

  for (const t of elements) {
    // Date headers must be above the employee row.
    if (cy(t) >= cy(employee)) continue;

    // Date columns must be to the right of the ID.
    if (cx(t) <= employee.right) continue;

    const parts = t.text.trim().split(/\s+/);

    if (
      !parts.every(
        p => /^\d{1,2}$/.test(p) && +p >= 1 && +p <= 31,
      )
    ) {
      continue;
    }

    if (parts.length === 1) {
      result.push({
        ...t,
        day: Number(parts[0]),
        x: cx(t),
        y: cy(t),
        estimated: false,
      });

      continue;
    }

    // Some PDF/OCR engines merge neighboring dates.
    const consecutive = parts.every(
      (p, i) =>
        i === 0 || Number(p) === Number(parts[i - 1]) + 1,
    );

    if (!consecutive) continue;

    const cellWidth = width(t) / parts.length;

    parts.forEach((part, index) => {
      result.push({
        ...t,
        day: Number(part),
        x: t.left + cellWidth * (index + 0.5),
        y: cy(t),
        estimated: true,
      });
    });
  }

  return result;
}

// --------------------------------------------------
// Find horizontal date-header bands
// --------------------------------------------------

function createHeaderBands(anchors) {
  const bands = [];
  const seen = new Set();

  for (const seed of anchors) {
    const tolerance = Math.max(
      2,
      height(seed) * 1.15,
    );

    const band = anchors
      .filter(a => Math.abs(a.y - seed.y) <= tolerance)
      .sort((a, b) => a.x - b.x);

    if (band.length < 12) continue;

    const key = band
      .map(a => `${a.day}:${a.x.toFixed(2)}:${a.y.toFixed(2)}`)
      .join('|');

    if (seen.has(key)) continue;

    seen.add(key);
    bands.push(band);
  }

  return bands;
}

// --------------------------------------------------
// Fit a regular calendar grid to OCR anchors
// --------------------------------------------------

function scoreGrid(band, origin, pitch) {
  const matches = new Map();

  for (const anchor of band) {
    const predicted =
      origin + (anchor.day - 1) * pitch;

    const error = Math.abs(anchor.x - predicted);

    // Reject anchors that are too far from the grid.
    if (error > pitch * 0.30) continue;

    const previous = matches.get(anchor.day);

    if (!previous || error < previous.error) {
      matches.set(anchor.day, {
        ...anchor,
        error,
      });
    }
  }

  const points = [...matches.values()]
    .sort((a, b) => a.day - b.day);

  if (!points.length) return null;

  const coverage =
    points[points.length - 1].day -
    points[0].day + 1;

  const meanError =
    points.reduce((sum, a) => sum + a.error, 0) /
    points.length;

  return {
    origin,
    pitch,
    points,
    count: points.length,
    coverage,
    meanError,
    score:
      points.length * 10 +
      coverage -
      (meanError / pitch) * 10,
  };
}

function refineGrid(points) {
  const xs = points.map(p => p.day - 1);
  const ys = points.map(p => p.x);

  const meanX =
    xs.reduce((a, b) => a + b, 0) / xs.length;

  const meanY =
    ys.reduce((a, b) => a + b, 0) / ys.length;

  let numerator = 0;
  let denominator = 0;

  for (let i = 0; i < xs.length; i++) {
    numerator +=
      (xs[i] - meanX) * (ys[i] - meanY);

    denominator +=
      (xs[i] - meanX) ** 2;
  }

  if (!denominator) return null;

  const pitch = numerator / denominator;
  const origin = meanY - pitch * meanX;

  return { origin, pitch };
}

function reconstructDateGrid(band, expected, employee) {
  if (band.length < 12) return null;

  const minAnchors = Math.max(
    12,
    Math.ceil(expected * 0.60),
  );

  const averageHeight = median(band.map(height));

  let best = null;
  const rejections = {shortDistance:0,pitch:0,origin:0,anchorCount:0,coverage:0};
  let bestCountSeen = 0;
  let smallestOriginGap = null;
  let largestOriginGap = null;

  // Try pairs of known dates as possible grid anchors.
  for (let i = 0; i < band.length; i++) {
    for (let j = i + 1; j < band.length; j++) {
      const a = band[i];
      const b = band[j];

      const dayDistance = b.day - a.day;

      if (dayDistance < 5) { rejections.shortDistance++; continue; }

      const pitch = (b.x - a.x) / dayDistance;

      if (
        !Number.isFinite(pitch) ||
        pitch <= averageHeight * 0.5
      ) {
        rejections.pitch++;
        continue;
      }

      const origin = a.x - (a.day - 1) * pitch;

      // First date cannot overlap the employee ID.
      const gap = origin - employee.right;
      smallestOriginGap = smallestOriginGap === null ? gap : Math.min(smallestOriginGap, gap);
      largestOriginGap = largestOriginGap === null ? gap : Math.max(largestOriginGap, gap);
      if (origin <= employee.right) { rejections.origin++; continue; }

      const fit = scoreGrid(band, origin, pitch);

      bestCountSeen = Math.max(bestCountSeen, fit?.count || 0);
      if (!fit || fit.count < minAnchors) { rejections.anchorCount++; continue; }

      if (fit.coverage < expected * 0.75) { rejections.coverage++; continue; }

      if (!best || fit.score > best.score) {
        best = fit;
      }
    }
  }

  if (!best) {
    rosterTrace('exact-grid-decision', {reason:'no-fit',rejections,bestCountSeen,minAnchors,smallestOriginGap,largestOriginGap,averageHeight});
    return null;
  }

  const refined = refineGrid(best.points);

  if (refined && refined.pitch > 0) {
    const fit = scoreGrid(
      band,
      refined.origin,
      refined.pitch,
    );

    if (fit && fit.score >= best.score) {
      best = fit;
    }
  }

  // Reject a shorter selected month if the grid
  // contains credible later date headers.
  if (best.points.some(p => p.day > expected)) {
    return {
      error: 'MONTH_MISMATCH',
      count: best.count,
    };
  }

  const first = best.points[0].day;
  const last = best.points[best.points.length - 1].day;

  // Avoid excessive extrapolation outside observed dates.
  if (first > 3 || expected - last > 2) {
    rosterTrace('exact-grid-decision', {reason:'edge-coverage',first,last,expected,rejections,bestCountSeen,minAnchors});
    return null;
  }
  rosterTrace('exact-grid-decision', {reason:'accepted',first,last,expected,rejections,bestCountSeen,minAnchors});

  const knownDays = new Set(
    best.points.map(p => p.day),
  );

  const centers = Array.from(
    { length: expected },
    (_, index) => best.origin + index * best.pitch,
  );

  return {
    ...best,
    centers,
    knownDays,
    inferred:
      knownDays.size !== expected ||
      best.points.some(p => p.estimated),
  };
}

// --------------------------------------------------
// Extract shifts from employee row
// --------------------------------------------------

function extractShiftCells(elements, employee, grid) {
  const rowY = cy(employee);

  const tolerance = Math.max(
    height(employee) * 0.55,
    grid.pitch * 0.18,
  );

  const row = elements
    .filter(t => {
      if (t === employee) return false;

      if (cx(t) <= employee.right) return false;

      return Math.abs(cy(t) - rowY) <= tolerance;
    })
    .sort((a, b) => a.left - b.left);

  return grid.centers.map((center, index) => {
    const day = index + 1;

    const left = center - grid.pitch / 2;
    const right = center + grid.pitch / 2;

    const cells = row.filter(
      t => cx(t) >= left && cx(t) < right,
    );

    const code = cells
      .map(t => t.text.trim())
      .join('')
      .trim();

    const overlaps = cells.some(
      t =>
        t.left < left - grid.pitch * 0.15 ||
        t.right > right + grid.pitch * 0.15,
    );

    return {
      day,
      code,
      uncertain:
        grid.inferred ||
        !grid.knownDays.has(day) ||
        !code ||
        overlaps,
    };
  });
}

// --------------------------------------------------
// Main monthly roster extraction
// --------------------------------------------------

function extractMonthly(
  pages,
  id,
  name,
  expected = 0,
  diagnostics = [],
) {
  id = String(id || '').trim();

  if (!/^\d+$/.test(id)) {
    throw Error('Enter employee ID first');
  }

  const matches = [];

  for (const page of pages) {
    const elements = (page.elements || [])
      .filter(validElement);

    const employeeTokens =
      findEmployeeTokens(elements, id);

    let bestCount = 0;
    let monthMismatch = false;

    const options = [];

    for (const employee of employeeTokens) {
      // NK exact roster diagnostic v1
      // Never log raw OCR text, employee ID or staff names.
      const trimmed = employee.text.trim();
      const idStart = trimmed.indexOf(id);
      const before = idStart < 0 ? '' : trimmed.slice(0, idStart);
      const after = idStart < 0 ? '' : trimmed.slice(idStart + id.length);
      const shape = value => Array.from(value, ch => {
        if (/\s/u.test(ch)) return 'space(U+' + ch.codePointAt(0).toString(16).toUpperCase() + ')';
        if (/\p{L}/u.test(ch)) return 'letter';
        if (/\p{N}/u.test(ch)) return 'digit';
        return 'U+' + ch.codePointAt(0).toString(16).toUpperCase();
      });
      rosterTrace('exact-id-token', {
        exact: trimmed === id, prefix: shape(before), suffix: shape(after),
        numericRuns: (trimmed.match(/\d+/g) || []).map(n => n === id ? 'target' : 'other'),
        box: [employee.left, employee.top, employee.right, employee.bottom],
        width: width(employee), height: height(employee),
      });
      const rowY = cy(employee);

      const employeeRow = elements.filter(
        t =>
          Math.abs(cy(t) - rowY) <=
          height(employee) * 0.55,
      );

      const detected = employeeRow
        .filter(
          t =>
            t.right <= employee.left +
              height(employee) * 0.2,
        )
        .sort((a, b) => a.left - b.left)
        .map(t => t.text)
        .join(' ');

      const wantedName = normalizeName(name);
      const detectedName = normalizeName(
        detected + ' ' + employee.text.replace(id, ''),
      );

      const verified =
        Boolean(wantedName) &&
        detectedName.includes(wantedName);

      const anchors = collectDateAnchors(
        elements,
        employee,
      );

      const bands = createHeaderBands(anchors);
      rosterTrace('exact-header-input', {
        anchorCount: anchors.length,
        bands: bands.map(b => ({days: b.map(a => a.day),
          points: b.map(a => [a.day, a.x, a.y, height(a), Boolean(a.estimated)])})),
      });

      for (const band of bands) {
        bestCount = Math.max(
          bestCount,
          new Set(band.map(a => a.day)).size,
        );

        const totalDays =
          expected ||
          Math.max(...band.map(a => a.day));

        if (totalDays < 28 || totalDays > 31) {
          continue;
        }

        const grid = reconstructDateGrid(
          band,
          totalDays,
          employee,
        );

        if (!grid) {
          rosterTrace('strict-grid-rejected', {anchors: new Set(band.map(a => a.day)).size, reason: 'no-grid'});
          continue;
        }

        if (grid.error === 'MONTH_MISMATCH') {
          monthMismatch = true;
          continue;
        }

        const slots = extractShiftCells(
          elements,
          employee,
          grid,
        );

        const populated = slots.filter(
          slot => slot.code,
        ).length;

        // A valid date grid alone is insufficient.
        rosterTrace('strict-grid-cells', {
          expected: totalDays,
          populated,
          minimum: Math.ceil(totalDays * 0.5),
          inferred: Boolean(grid.inferred),
          knownDays: [...grid.knownDays],
          populatedDays: slots.filter(slot => slot.code).map(slot => slot.day),
          uncertainDays: slots.filter(slot => slot.uncertain).map(slot => slot.day),
        });
        if (populated < Math.ceil(totalDays * 0.5)) {
          continue;
        }

        options.push({
          detected: detectedName,
          verified,
          slots,
          page: page.page,
          inferred: grid.inferred,
          score: grid.score,
          centers: grid.centers,
          pitch: grid.pitch,
        });
      }
    }

    options.sort((a, b) => b.score - a.score);

    if (options.length) {
      const best = options[0];

      // Reject competing rows or grids with
      // different results and near-identical scores.
      const conflict = options.some(
        candidate =>
          candidate !== best &&
          Math.abs(candidate.score - best.score) < 2 &&
          candidate.slots.some(
            (slot, index) =>
              slot.code !== best.slots[index]?.code,
          ),
      );

      if (!conflict) {
        matches.push(best);
      }
    }

    rosterTrace('strict-page-result', {
      elements: elements.length,
      idMatches: employeeTokens.length,
      headerAnchors: bestCount,
      acceptedCandidates: options.length,
      monthMismatch,
    });
    diagnostics.push({
      page: page.page,
      method: page.method || 'unknown',
      elements: elements.length,
      idMatches: employeeTokens.length,
      headerAnchors: bestCount,
      monthMismatch,
    });
  }

  return matches;
}

module.exports = {
  dateKey,
  daysInMonth,
  classify,
  timing,
  upcoming,
  extractMonthly,
  normalizeName,

  resolveShift,
  validShiftTime,
};