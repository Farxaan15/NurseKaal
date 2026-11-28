const fs=require('node:fs');
const path=require('node:path');
const file=path.join(__dirname,'src','engine.js');
const raw=fs.readFileSync(file,'utf8');
let src=raw.replace(/\r\n/g,'\n');
const marker="const {rosterTrace} = require('./rosterTrace');";
const tags=['strict-grid-rejected','strict-grid-cells','strict-page-result'];
if(src.includes(marker)){
  if(!tags.every(t=>src.includes(t)))throw Error('Incomplete diagnostic patch; inspect engine.js.');
  console.log('Geometric diagnostics already installed.');process.exit(0);
}
function one(a,b){if(src.split(a).length!==2)throw Error('Engine source differs from expected. No engine.js changes written. Missing anchor: '+a.slice(0,90));src=src.replace(a,b);}
one('        if (!grid) continue;',`        if (!grid) {
          rosterTrace('strict-grid-rejected', {anchors: new Set(band.map(a => a.day)).size, reason: 'no-grid'});
          continue;
        }`);
one('        if (populated < Math.ceil(totalDays * 0.5)) {',`        rosterTrace('strict-grid-cells', {
          expected: totalDays,
          populated,
          minimum: Math.ceil(totalDays * 0.5),
          inferred: Boolean(grid.inferred),
          knownDays: [...grid.knownDays],
          populatedDays: slots.filter(slot => slot.code).map(slot => slot.day),
          uncertainDays: slots.filter(slot => slot.uncertain).map(slot => slot.day),
        });
        if (populated < Math.ceil(totalDays * 0.5)) {`);
one('    diagnostics.push({\n      page: page.page,',`    rosterTrace('strict-page-result', {
      elements: elements.length,
      idMatches: employeeTokens.length,
      headerAnchors: bestCount,
      acceptedCandidates: options.length,
      monthMismatch,
    });
    diagnostics.push({
      page: page.page,`);
// Keep any existing strict-mode directive first.
const directive=/^(\uFEFF?\s*['"]use strict['"];?\s*\n)/;
if(directive.test(src))src=src.replace(directive,`$1${marker}\n`);else src=marker+'\n'+src;
fs.writeFileSync(file,raw.includes('\r\n')?src.replace(/\n/g,'\r\n'):src,'utf8');
console.log('Geometric diagnostics installed. No extraction thresholds changed.');
