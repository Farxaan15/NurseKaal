'use strict';
const fs=require('node:fs');
const path=require('node:path');
const file=path.join(__dirname,'src','engine.js');
const raw=fs.readFileSync(file,'utf8');
let src=raw.replace(/\r\n/g,'\n');
const mark='// NK exact roster diagnostic v1';
if(src.includes(mark)){console.log('Exact roster diagnostics already installed.');process.exit(0);}
if(!src.includes("require('./rosterTrace')"))throw Error('Install Mission 11.2 diagnostics first.');
function one(a,b){if(src.split(a).length!==2)throw Error('Missing or ambiguous anchor: '+a.slice(0,90)+'; no changes written.');src=src.replace(a,b);}
one('      const rowY = cy(employee);',`      ${mark}
      // Never log raw OCR text, employee ID or staff names.
      const trimmed = employee.text.trim();
      const idStart = trimmed.indexOf(id);
      const before = idStart < 0 ? '' : trimmed.slice(0, idStart);
      const after = idStart < 0 ? '' : trimmed.slice(idStart + id.length);
      const shape = value => Array.from(value, ch => {
        if (/\\s/u.test(ch)) return 'space(U+' + ch.codePointAt(0).toString(16).toUpperCase() + ')';
        if (/\\p{L}/u.test(ch)) return 'letter';
        if (/\\p{N}/u.test(ch)) return 'digit';
        return 'U+' + ch.codePointAt(0).toString(16).toUpperCase();
      });
      rosterTrace('exact-id-token', {
        exact: trimmed === id, prefix: shape(before), suffix: shape(after),
        numericRuns: (trimmed.match(/\\d+/g) || []).map(n => n === id ? 'target' : 'other'),
        box: [employee.left, employee.top, employee.right, employee.bottom],
        width: width(employee), height: height(employee),
      });
      const rowY = cy(employee);`);
one('      const bands = createHeaderBands(anchors);',`      const bands = createHeaderBands(anchors);
      rosterTrace('exact-header-input', {
        anchorCount: anchors.length,
        bands: bands.map(b => ({days: b.map(a => a.day),
          points: b.map(a => [a.day, a.x, a.y, height(a), Boolean(a.estimated)])})),
      });`);
one('  let best = null;\n\n  // Try pairs of known dates as possible grid anchors.',`  let best = null;
  const rejections = {shortDistance:0,pitch:0,origin:0,anchorCount:0,coverage:0};
  let bestCountSeen = 0;
  let smallestOriginGap = null;
  let largestOriginGap = null;

  // Try pairs of known dates as possible grid anchors.`);
one('      if (dayDistance < 5) continue;','      if (dayDistance < 5) { rejections.shortDistance++; continue; }');
one('        pitch <= averageHeight * 0.5\n      ) {\n        continue;','        pitch <= averageHeight * 0.5\n      ) {\n        rejections.pitch++;\n        continue;');
one('      if (origin <= employee.right) continue;',`      const gap = origin - employee.right;
      smallestOriginGap = smallestOriginGap === null ? gap : Math.min(smallestOriginGap, gap);
      largestOriginGap = largestOriginGap === null ? gap : Math.max(largestOriginGap, gap);
      if (origin <= employee.right) { rejections.origin++; continue; }`);
one('      if (!fit || fit.count < minAnchors) continue;\n\n      if (fit.coverage < expected * 0.75) continue;',`      bestCountSeen = Math.max(bestCountSeen, fit?.count || 0);
      if (!fit || fit.count < minAnchors) { rejections.anchorCount++; continue; }

      if (fit.coverage < expected * 0.75) { rejections.coverage++; continue; }`);
one('  if (!best) return null;\n\n  const refined = refineGrid(best.points);',`  if (!best) {
    rosterTrace('exact-grid-decision', {reason:'no-fit',rejections,bestCountSeen,minAnchors,smallestOriginGap,largestOriginGap,averageHeight});
    return null;
  }

  const refined = refineGrid(best.points);`);
one('  if (first > 3 || expected - last > 2) {\n    return null;\n  }',`  if (first > 3 || expected - last > 2) {
    rosterTrace('exact-grid-decision', {reason:'edge-coverage',first,last,expected,rejections,bestCountSeen,minAnchors});
    return null;
  }
  rosterTrace('exact-grid-decision', {reason:'accepted',first,last,expected,rejections,bestCountSeen,minAnchors});`);
fs.writeFileSync(file,raw.includes('\r\n')?src.replace(/\n/g,'\r\n'):src,'utf8');
console.log('Exact roster diagnostics installed. No extraction decisions changed.');
