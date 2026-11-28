const fs=require('node:fs');
const file='App.js';
const raw=fs.readFileSync(file,'utf8');
const crlf=raw.includes('\r\n');
let s=raw.replace(/\r\n/g,'\n');
const marker='// Mission 11.6: explicit bulk OFF review';
if(s.includes(marker)){console.log('Mission 11.6 review shortcut already installed.');process.exit(0);}
const anchor="  function nextMissingShift() {";
const ui="        {missingRecords.length > 0 && (\n          <View style={S.warningCard}>";
for(const a of [anchor,ui])if(s.split(a).length!==2)throw Error('App.js integration anchor missing or ambiguous; no changes written.');
s=s.replace(anchor,`  ${marker}
  function markMissingAsOff() {
    if (pending?.type !== 'monthly') return;
    const missing = pending.records.filter(record => !normalizeCode(record.code));
    if (!missing.length) return;
    const dates = new Set(missing.map(record => record.date));
    Alert.alert(
      'Mark remaining dates OFF?',
      'Only continue if you checked every missing date in the original roster and confirmed it is a day off. Existing shift codes will not change.',
      [
        {text: 'Cancel', style: 'cancel'},
        {text: 'Mark OFF', onPress: () => {
          setPending(previous => {
            if (previous !== pending) return previous;
            return {...previous, records: previous.records.map(record =>
              dates.has(record.date) && !normalizeCode(record.code)
                ? {...record, code: '/', uncertain: true, manuallyEdited: true,
                    manuallyVerified: false, evidence: 'OFF selected during manual review.'}
                : record)};
          });
          setReviewFilter('all');
        }},
      ],
    );
  }

${anchor}`);
s=s.replace(ui,`        {monthlyReview && missingRecords.length > 0 && missingRecords.length < reviewRecords.length && (
          <Button secondary title="Mark remaining as OFF" onPress={markMissingAsOff} disabled={busy || saving} />
        )}

${ui}`);
fs.writeFileSync(file,crlf?s.replace(/\n/g,'\r\n'):s);
console.log('Mission 11.6 review shortcut installed. No roster data changed.');
