
const assert = require('assert').strict;
const { extractMonthly } = require('../src/engine');

const elements = [];

const missingHeaders = [4, 8, 13, 19, 24, 28];

function token(text, x, y, w = 10, h = 10) {
  return {
    text: text,
    left: x,
    right: x + w,
    top: y,
    bottom: y + h
  };
}

// Employee information
elements.push(token('EXAMPLE NURSE', 30, 100, 110));
elements.push(token('00123', 170, 100, 30));

// Generate calendar columns
for (let day = 1; day <= 31; day++) {
  const x = 220 + (day - 1) * 25;

  if (!missingHeaders.includes(day)) {
    elements.push(
      token(String(day).padStart(2, '0'), x, 20 + (day % 2))
    );
  }

  elements.push(
    token(day % 2 === 0 ? 'N' : 'D', x, 100)
  );
}

const diagnostics = [];

const pages = [
  {
    page: 4,
    method: 'local-ocr',
    elements: elements
  }
];

// Test 1: Missing date headers
const result = extractMonthly(
  pages,
  '00123',
  'EXAMPLE NURSE',
  31,
  diagnostics
);

assert.equal(result.length, 1);
assert.equal(result[0].slots.length, 31);
assert.equal(result[0].slots[0].code, 'D');
assert.equal(result[0].slots[1].code, 'N');
assert.equal(result[0].slots[3].code, 'N');
assert.equal(result[0].inferred, true);

assert.ok(
  result[0].slots.every(function (slot) {
    return slot.uncertain;
  })
);

console.log('PASS: 25-anchor reconstruction');

// Test 2: Incorrect month
const wrongMonth = extractMonthly(
  pages,
  '00123',
  'EXAMPLE NURSE',
  30
);

assert.equal(wrongMonth.length, 0);

console.log('PASS: Incorrect month rejection');

// Test 3: Incorrect employee ID
const wrongEmployee = extractMonthly(
  pages,
  '99999',
  'EXAMPLE NURSE',
  31
);

assert.equal(wrongEmployee.length, 0);

console.log('PASS: Incorrect employee rejection');

console.log('\nAll geometry tests completed successfully.');
