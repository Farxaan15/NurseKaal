const fs=require('node:fs');const path=require('node:path');
const file=path.join(__dirname,'App.js');const raw=fs.readFileSync(file,'utf8');let app=raw.replace(/\r\n/g,'\n');
function one(old,next){if(app.split(old).length!==2)throw Error('Missing or ambiguous App.js anchor: '+old+'; no App.js changes written.');app=app.replace(old,next);}
const marker='async function reconcileConnectShifts(';
if(app.includes(marker)){if(!app.includes('onReconcile: reconcileConnectShifts'))throw Error('Partial Team integration.');console.log('Team integration already applied.');process.exit(0);}
if(!app.includes('calendarSync={cloudCalendar}')||!app.includes('function calendarCellLabel('))throw Error('Install Missions 10.2 and 10.2.1 first.');
one('onRestore: restoreCloudShifts,','onRestore: restoreCloudShifts,\n    onReconcile: reconcileConnectShifts,');
one('async function restoreCloudShifts(shifts) {',`async function reconcileConnectShifts(shifts, expected) {
    const {makeMonths, canonical} = require('./src/connectCalendarPayload');
    if (cloudRestoreLock.current || saveLock.current || importLock.current ||
        shareLock.current || busy || saving || queued.length || pending || profileDraft ||
        tab !== 'Team' || !rosterStorageLoaded || !account?.uid ||
        canonical(makeMonths(data.shifts)) !== expected) {
      Alert.alert('Review needed', 'Return to Team and check your calendar again.');
      return false;
    }
    cloudRestoreLock.current = true;
    try {
      return await commit({...data, shifts});
    } finally {
      cloudRestoreLock.current = false;
    }
  }

  async function restoreCloudShifts(shifts) {`);
one("import {useConnectCalendar} from './src/useConnectCalendar';", "import {useConnectCalendar} from './src/useConnectCalendar';\nimport {clearTeamAlertsOnLogout} from './src/teamApi';");
one('await logout();','await clearTeamAlertsOnLogout(account?.uid);\n            await logout();');
// Never let the installer overwrite the user's authentication configuration.
fs.writeFileSync(file,raw.includes('\r\n')?app.replace(/\n/g,'\r\n'):app,'utf8');
console.log('Team integration applied. No roster or online data modified.');
