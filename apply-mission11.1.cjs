const fs=require('node:fs');
const path=require('node:path');
const file=path.join(__dirname,'App.js');
const raw=fs.readFileSync(file,'utf8');let app=raw.replace(/\r\n/g,'\n');
const marker="const { reviewMonthly } = require('./src/monthlyRecovery');";
function one(a,b){if(app.split(a).length!==2)throw Error('Missing or ambiguous App.js anchor: '+a.slice(0,100)+'; no App.js changes written.');app=app.replace(a,b);}
const checks=[marker,'await reviewMonthly(monthly, pages, profile, year, monthNumber, failedFiles)','let failedFiles = 0;',"pending.recoveryMode === 'manual'",'if (/^[?？]+$/.test(code)) return'];
if(app.includes(marker)){if(!checks.every(x=>app.includes(x)))throw Error('Partial integration; review App.js.');console.log('Mission 11.1 already integrated.');process.exit(0);}
one("const { monthly, daily } = require('./src/localExtraction');", "const { monthly, daily } = require('./src/localExtraction');\n"+marker);
one("function normalizeCode(value) {\n  return String(value || '')\n    .trim()\n    .toUpperCase()\n    .replace(/[／⁄∕]/g, '/');\n}","function normalizeCode(value) {\n  const code = String(value || '')\n    .trim()\n    .toUpperCase()\n    .replace(/[／⁄∕]/g, '/');\n  if (/^[?？]+$/.test(code)) return '';\n  return code;\n}");
one('    const pages = [];\n\n    for (const file of sourceFiles) {','    const pages = [];\n    let failedFiles = 0;\n\n    for (const file of sourceFiles) {\n      try {');
one("      for (const page of recognizedPages) {\n        pages.push({\n          ...page,\n          page: file.name + ' / ' + page.page,\n        });\n      }\n    }", "      for (const page of recognizedPages) {\n        if (!page || typeof page !== 'object') continue;\n        pages.push({\n          ...page,\n          page: file.name + ' / ' + page.page,\n        });\n      }\n      } catch (recognitionError) {\n        if (importType !== 'monthly') throw recognitionError;\n        failedFiles += 1;\n      }\n    }");
one('    if (!pages.length) {','    if (!pages.length && importType !== \'monthly\') {');
one("    if (\n      importType === 'monthly' &&\n      !pages.some(page => Boolean(page.grid))\n    ) {\n      throw new Error(\n        'The native roster method returned no physical-grid data. ' +\n          'Check the installed Android module and rebuild if necessary.',\n      );\n    }\n\n",'');
one("        ? await monthly(\n            pages,\n            profile,\n            year,\n            monthNumber,\n          )",'        ? await reviewMonthly(monthly, pages, profile, year, monthNumber, failedFiles)');
one("            {pending.identity === 'id_and_name'\n              ? 'Employee ID and name matched'\n              : 'Verify detected identity'}","            {pending.identity === 'id_and_name'\n              ? 'Employee ID and name matched'\n              : pending.identity === 'manual'\n              ? 'Confirm employee and roster manually'\n              : 'Verify detected identity'}");
one('        {missingRecords.length > 0 && (\n          <View style={S.warningCard}>',`        {pending.recoveryMode === 'manual' && (
          <View style={S.warningCard}>
            <Text style={S.warningText}>We couldn't safely read the shifts. Enter them from your original roster.</Text>
          </View>
        )}
        {pending.recoveryMode === 'partial' && (
          <View style={S.warningCard}>
            <Text style={S.warningText}>Partial roster recovered. Check every shift against the original.</Text>
          </View>
        )}
        {missingRecords.length > 0 && (
          <View style={S.warningCard}>`);
// Make the manual path immediately available even before OCR, on the selected file/month.
const anchor='            <Button\n              title={busy ? \'Extracting...\' : \'Extract locally\'}';
one(anchor,`            {importType === 'monthly' && (
              <Button secondary title="Enter shifts manually" disabled={busy} onPress={() => processFiles(queued, true)} />
            )}
\n${anchor}`);
one('async function processFiles(sourceFiles = queued) {','async function processFiles(sourceFiles = queued, manualOnly = false) {');
one('  if (!native) {\n    Alert.alert(\n      \'Native extraction unavailable\',','  if (!native && !manualOnly) {\n    Alert.alert(\n      \'Native extraction unavailable\',');
one('    for (const file of sourceFiles) {\n      try {','    for (const file of manualOnly ? [] : sourceFiles) {\n      try {');
one('    const records = extracted.records.map(record => ({',`    if (__DEV__ && importType === 'monthly') {
      console.log('[NurseKaal] Monthly review summary', {
        mode: extracted.recoveryMode || 'standard',
        total: extracted.records.length,
        recovered: extracted.records.filter(record => !!normalizeCode(record.code)).length,
        failedFiles,
      });
    }

    const records = extracted.records.map(record => ({`);
one('recognizedPages.map(page => ({', 'recognizedPages.filter(Boolean).map(page => ({');
// Indent original loop body consistently without touching unrelated code.
const start=app.indexOf('      try {\n      // Monthly imports use physical-grid extraction.');
if(start>=0){const end=app.indexOf('      } catch (recognitionError)',start);const from=start+'      try {\n'.length;app=app.slice(0,from)+app.slice(from,end).split('\n').map(s=>s?'  '+s:s).join('\n')+app.slice(end);}
if(!checks.every(x=>app.includes(x)))throw Error('Integration verification failed.');
fs.writeFileSync(file,raw.includes('\r\n')?app.replace(/\n/g,'\r\n'):app,'utf8');console.log('Mission 11.1 integrated. Existing roster data untouched.');
