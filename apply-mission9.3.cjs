const fs = require('node:fs');
const path = require('node:path');
const names = ['App.js','android/app/src/main/java/com/nursekaal/NurseKaalNative.kt','android/app/src/main/AndroidManifest.xml'];
const paths = names.map(n => path.join(__dirname,n));
const raw = paths.map(p=>fs.readFileSync(p,'utf8'));
let [app,native,manifest]=raw.map(s=>s.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n'));
function one(s,re,replacement) {
  if ([...s.matchAll(new RegExp(re.source,'g'))].length!==1) throw Error('Missing or ambiguous integration anchor: '+re);
  return s.replace(re,replacement);
}
const imp="import PrivacyReset from './src/PrivacyReset';";
const section=/<SettingsSection title="Privacy"[^>]*>[\s\S]*?<\/SettingsSection>/g;
if (!app.includes(imp)) {
  app=one(app,/import AlarmHealth from '\.\/src\/AlarmHealth';/,m=>m+'\n'+imp);
  app=one(app,section,m=>{
    if (!m.includes('Erase local schedule and profile') || !m.includes('commit(initial)')) throw Error('Unexpected existing privacy section.');
    return '<SettingsSection title="Privacy" subtitle="Manage locally stored information" icon={LockKeyhole}>\n          <Text style={S.muted}>Roster extraction and scheduling are local. Google Sign-In uses the internet.</Text>\n          <PrivacyReset />\n        </SettingsSection>';
  });
} else if (!app.includes('<PrivacyReset />') || app.includes('Erase local schedule and profile')) throw Error('Partial Privacy integration.');
if (!native.includes('NurseKaalPrivacyModule(context)')) {
  native=one(native,/NurseKaalAlarmHealthModule\(context\)[ \t]*,?/,()=> 'NurseKaalAlarmHealthModule(context),\n            NurseKaalPrivacyModule(context),');
}
manifest=one(manifest,/<application\b[^>]*>/,tag=>{
  if (/android:backupAgent\s*=/.test(tag)) throw Error('Custom backup agent: review manually.');
  const attrs={allowBackup:'false',fullBackupContent:'false',dataExtractionRules:'@xml/nursekaal_no_backup'};
  for (const [name,value] of Object.entries(attrs)) {
    const re=new RegExp('android:'+name+'\\s*=\\s*(["\'])(.*?)\\1');
    const match=tag.match(re);
    if (match) {
      if (name !== 'allowBackup' && !['true','false',value].includes(match[2])) throw Error('Existing custom backup rules: '+name);
      tag=tag.replace(re, 'android:'+name+'="'+value+'"');
    } else tag=tag.slice(0,-1)+'\n        android:'+name+'="'+value+'">';
  }
  return tag;
});
if ((app.match(/<PrivacyReset \/>/g)||[]).length!==1 || (native.match(/NurseKaalPrivacyModule\(context\)/g)||[]).length!==1) throw Error('Integration validation failed.');
[app,native,manifest].forEach((s,i)=>{if(s!==raw[i].replace(/^\uFEFF/,'').replace(/\r\n/g,'\n')) fs.writeFileSync(paths[i],raw[i].includes('\r\n')?s.replace(/\n/g,'\r\n'):s,'utf8');});
console.log('Mission 9.3 integrated. No data erased. Review git diff and build.');
