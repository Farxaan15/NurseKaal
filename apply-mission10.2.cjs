const fs=require('node:fs');
const path=require('node:path');
const file=path.join(__dirname,'App.js');
const raw=fs.readFileSync(file,'utf8');
let app=raw.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
const marker="import {useConnectCalendar} from './src/useConnectCalendar';";
function one(anchor,replacement){const count=typeof anchor==='string'?app.split(anchor).length-1:[...app.matchAll(new RegExp(anchor.source,anchor.flags+'g'))].length;if(count!==1)throw Error('Missing or ambiguous App.js anchor: '+anchor+'. No changes written.');app=app.replace(anchor,replacement);}
const checks=[marker,'const cloudRestoreLock = useRef(false);','const cloudCalendar = useConnectCalendar(','calendarSync={cloudCalendar}','async function restoreCloudShifts(',"if (cloudRestoreLock.current) return;",'Cloud calendar sync is optional'];
if(app.includes(marker)){if(!checks.every(s=>app.includes(s)))throw Error('Partial Mission 10.2 integration. No changes written.');console.log('Mission 10.2 already integrated.');process.exit(0);}
one("import ConnectHome from './src/ConnectHome';",m=>m+'\n'+marker);
one('const saveLock = useRef(false);',m=>m+'\n  const cloudRestoreLock = useRef(false);');
one('const profile = data.profile;',m=>m+`\n\n  const cloudCalendar = useConnectCalendar({
    uid: account?.uid,
    ready: rosterStorageLoaded && authReady,
    profile,
    shifts: data.shifts,
    onRestore: restoreCloudShifts,
  });`);
one('async function commit(nextData) {',m=>`async function restoreCloudShifts(shifts) {
    if (cloudRestoreLock.current || saveLock.current || importLock.current ||
        shareLock.current || busy || saving || queued.length || pending || profileDraft ||
        tab !== 'Team' || !rosterStorageLoaded || Object.keys(data.shifts).length) {
      Alert.alert('Restore unavailable', 'Return to Team with an empty calendar and no import in progress.');
      return false;
    }
    cloudRestoreLock.current = true;
    try {
      // Do not arm alarms using unfamiliar shift definitions on a recovered phone.
      return await commit({...data, shifts, profile: {...profile, autoRosterAlarms: false}});
    } finally {
      cloudRestoreLock.current = false;
    }
  }

  ${m}`);
one('const navigate = useCallback(destination => {',m=>m+'\n    if (cloudRestoreLock.current) return;');
one('if (importLock.current || shareLock.current) {',()=> 'if (cloudRestoreLock.current || importLock.current || shareLock.current) {');
one(/<ConnectHome key=\{account\?\.uid \|\| 'signed-out'\}[^\n]*?\/>/,m=>m.replace(/\s*\/>$/,' calendarSync={cloudCalendar} />'));
one('Your roster and clinical assignments remain local. An optional private Connect profile can be created in Team.',()=> 'Clinical assignments remain local. Cloud calendar sync is optional and uploads confirmed dates and codes only. Manage it in Team.');
one('Roster extraction and scheduling are local. Google Sign-In and optional Connect profiles use the internet. Device reset does not delete a cloud profile; delete it in Team first if needed.',()=> 'Roster extraction is local. Optional cloud profiles and calendar sync use the internet. Device reset does not delete cloud data; delete the cloud calendar and profile in Team first if needed.');
if(!checks.every(s=>app.includes(s)))throw Error('Integration validation failed. No changes written.');
fs.writeFileSync(file,raw.includes('\r\n')?app.replace(/\n/g,'\r\n'):app,'utf8');
console.log('Mission 10.2 integrated. No calendar uploaded. Review git diff and test.');
