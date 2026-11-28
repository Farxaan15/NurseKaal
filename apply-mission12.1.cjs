const fs=require('node:fs');
const file='App.js',raw=fs.readFileSync(file,'utf8'),crlf=raw.includes('\r\n');let s=raw.replace(/\r\n/g,'\n');
if(s.includes('// Mission 12.1: manual calendar entry')){console.log('Mission 12.1 already integrated.');process.exit(0);}
function replace(a,b){if(s.split(a).length!==2)throw Error('App integration anchor missing or ambiguous: '+a.slice(0,100));s=s.replace(a,b);}
function regex(a,b,n){const count=[...s.matchAll(a)].length;if(count!==n)throw Error('App integration pattern mismatch: '+a+' ('+count+')');s=s.replace(a,b);}
s="import ManualMonthEntry from './src/ManualMonthEntry';\nimport CalendarColorSettings from './src/CalendarColorSettings';\nconst {createManualMonth,manualChanges}=require('./src/manualMonth');\nconst {applyColor,contrast}=require('./src/calendarColors');\n"+s;
// Keep the underlying duty and icon unchanged. Only paint the visual result.
replace('function calendarVisual(raw, customCodes) {','function defaultCalendarVisual(raw, customCodes) {');
replace('function formatDate(value) {',`function calendarVisual(raw, customCodes, colors) {
  return applyColor(defaultCalendarVisual(raw, customCodes), normalizeCode(raw), colors);
}

function reviewCellVisual(raw, customCodes, colors) {
  const original=defaultCalendarVisual(raw, customCodes);
  const updated=calendarVisual(raw,customCodes,colors);
  return updated===original || updated.bg===original.bg && updated.fg===original.fg
    ? {bg:shiftColor(raw,customCodes),fg:C.text}
    : {bg:updated.bg,fg:contrast(updated.bg)};
}

function formatDate(value) {`);
regex(/calendarVisual\((next\.code|draft\.code), profile\.codes\)/g,'calendarVisual($1, profile.codes, profile.calendarColors)',2);
regex(/(calendarVisual\(\n\s+(?:item\.code|shift\?\.code|code),\n\s+profile\.codes,)(\n\s+\))/g,'$1\n                profile.calendarColors,$2',4);
replace('backgroundColor: shiftColor(record.code, profile.codes),','backgroundColor: reviewCellVisual(record.code, profile.codes, profile.calendarColors).bg,');
replace('<Text style={S.day}>{Number(date.slice(-2))}</Text>','<Text style={[S.day,{color:reviewCellVisual(record.code,profile.codes,profile.calendarColors).fg}]}>{Number(date.slice(-2))}</Text>');
replace('<Text style={S.code} numberOfLines={1}>\n                      {displayCode(record.code)}','<Text style={[S.code,{color:reviewCellVisual(record.code,profile.codes,profile.calendarColors).fg}]} numberOfLines={1}>\n                      {displayCode(record.code)}');
replace('  function renderImport() {',`  // Mission 12.1: manual calendar entry
  function openManualMonth(year, monthNumber) {
    if (busy || saving || pending || importLock.current) return;
    if (!profileComplete) {openProfile();return;}
    try {
      const draftMonth=createManualMonth(year,monthNumber,profile,data.shifts);
      setPending(draftMonth);
      setReviewDate(draftMonth.records.find(r=>!r.code)?.date || draftMonth.records[0].date);
      setReviewFilter('all');
      scrollRef.current?.scrollTo({y:0,animated:false});
    } catch(e) {Alert.alert('Unable to open month',e.message||String(e));}
  }

  function renderImport() {`);
replace('        {queued.length > 0 && (\n          <Card>',`        <ManualMonthEntry initialYear={importYear} initialMonth={importMonth} busy={busy||saving} onStart={openManualMonth}/>

        {queued.length > 0 && (
          <Card>`);
// Manual entry uses the same review and confirmation but may save only selected dates.
replace('    const records = pending.records;\n\n    if (!records.length)',`    if (pending.manualEntry) {
      const records=manualChanges(pending);
      if (!records.length) {Alert.alert('No shifts to save','Choose and enter at least one shift.');return;}
      const snapshot={...pending,records};
      Alert.alert('Save selected shifts?',records.length+' selected dates will be updated. Other dates stay unchanged.',[
        {text:'Keep reviewing',style:'cancel'},
        {text:'Save shifts',onPress:()=>applyImport(snapshot)},
      ]);
      return;
    }
    const records = pending.records;

    if (!records.length)`);
replace('      if (reviewedImport.type === \'monthly\') {\n        const expected = daysInMonth','      if (reviewedImport.type === \'monthly\' && !reviewedImport.manualEntry) {\n        const expected = daysInMonth');
replace("name: reviewedImport.files.map(file => file.name).join(', '),","name: reviewedImport.manualEntry ? 'Manual schedule' : reviewedImport.files.map(file => file.name).join(', '),");
replace('<Text style={S.heading}>Review your roster</Text>',"<Text style={S.heading}>{pending.manualEntry?'Add or edit shifts':'Review your roster'}</Text>");
replace("? 'Confirm employee and roster manually'","? (pending.manualEntry?'Manual schedule entry':'Confirm employee and roster manually')");
replace('{monthlyReview && missingRecords.length > 0 && missingRecords.length < reviewRecords.length && (','{!pending.manualEntry && monthlyReview && missingRecords.length > 0 && missingRecords.length < reviewRecords.length && (');
replace('{missingRecords.length > 0 && (\n          <View style={S.warningCard}>','{!pending.manualEntry && missingRecords.length > 0 && (\n          <View style={S.warningCard}>');
replace('label="Missing"\n            value={missingRecords.length}','label={pending.manualEntry?"Unassigned":"Missing"}\n            value={missingRecords.length}');
replace('            Amber cells require a shift code. Other cells also need comparison\n            with the source.',"            {pending.manualEntry?'Tap dates to add or edit shifts. Unassigned dates may stay blank.':'Amber cells require a shift code. Other cells also need comparison with the source.'}");
replace('            Compare the complete calendar with your original roster. You can\n            confirm all dates together instead of reviewing 31 separate cards.',"            {pending.manualEntry?'Only dates you edited and gave a shift code will be saved. Other dates remain unchanged.':'Compare the complete calendar with your original roster. You can confirm all dates together.'}");
replace("title={saving ? 'Saving schedule...' : 'Verify and save schedule'}", "title={saving ? 'Saving schedule...' : pending.manualEntry?'Save selected shifts':'Verify and save schedule'}");
replace('          <Button\n            secondary\n            title="Extract again"\n            disabled={busy || saving}\n            onPress={() => processFiles(pending.files)}\n          />','          {!pending.manualEntry && <Button\n            secondary\n            title="Extract again"\n            disabled={busy || saving}\n            onPress={() => processFiles(pending.files)}\n          />}');
replace('        <Text style={S.muted}>Tap a section to manage your preferences.</Text>',`        <Text style={S.muted}>Tap a section to manage your preferences.</Text>
        <SettingsSection title="Calendar colors" subtitle="Personalize duties and shift codes" icon={CalendarDays}>
          <CalendarColorSettings colors={profile.calendarColors||{}} codes={[...new Set([...QUICK_CODES,...Object.keys(profile.codes||{}),...Object.values(data.shifts).map(r=>normalizeCode(r.code)).filter(Boolean)])]} onSave={colors=>editProfile('calendarColors',colors)} />
        </SettingsSection>`);
replace('calendarSync={cloudCalendar} teamBackRef=', 'calendarSync={cloudCalendar} localShifts={data.shifts} teamBackRef=');
// Verify with TypeScript parser where available, or project's Babel parser.
try {const babel=require('@babel/parser');babel.parse(s,{sourceType:'module',plugins:['jsx']});}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;const ts=require('typescript');const ast=ts.createSourceFile(file,s,ts.ScriptTarget.Latest,true,ts.ScriptKind.JSX);if(ast.parseDiagnostics.length)throw Error('Generated App.js failed syntax check.');}
fs.writeFileSync(file,crlf?s.replace(/\n/g,'\r\n'):s);console.log('Mission 12.1 integrated. No roster data changed.');
