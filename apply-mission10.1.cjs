const fs = require('node:fs');
const path = require('node:path');
const file = path.join(__dirname,'App.js');
const raw = fs.readFileSync(file,'utf8');
let app = raw.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
const marker = "import ConnectHome from './src/ConnectHome';";
const anchors = [
  ["import PrivacyReset from './src/PrivacyReset';", m=>m+'\n'+marker],
  [/^  FolderOpen,\n/m, ()=> '  Users,\n'],
  ["<Text style={S.heading}>Import schedule</Text>", m=>m+'\n        <Button secondary title="Import history" onPress={() => navigate(\'Files\')} />'],
  ["<Text style={S.heading}>My imports</Text>", m=>m+'\n        <Button secondary title="Back to import" onPress={() => navigate(\'Import\')} />'],
  [/name: 'Files',\s*Icon: FolderOpen,/, ()=>"name: 'Team',\n      Icon: Users,"],
  ["{tab === 'Files' && renderFiles()}", m=>m+"\n        {tab === 'Team' && <ConnectHome key={account?.uid || 'signed-out'} account={account} authReady={authReady} profile={profile} rosterStorageLoaded={rosterStorageLoaded} onOpenSettings={() => navigate('Settings')} />}"],
  ["const active = tab === item.name;", ()=>"const active = tab === item.name || (tab === 'Files' && item.name === 'Import');"],
  [/Your roster and clinical assignments\s+remain stored locally on this device\./, ()=> 'Your roster and clinical assignments remain local. An optional private Connect profile can be created in Team.'],
  ["Roster extraction and scheduling are local. Google Sign-In uses the internet.", ()=>"Roster extraction and scheduling are local. Google Sign-In and optional Connect profiles use the internet. Device reset does not delete a cloud profile; delete it in Team first if needed."],
];
function count(text, anchor) {return typeof anchor==='string'?text.split(anchor).length-1:[...text.matchAll(new RegExp(anchor.source,anchor.flags+'g'))].length;}
const required=[marker,"name: 'Team',",'<ConnectHome key=', 'title="Import history"','title="Back to import"',"tab === 'Files' && item.name === 'Import'",'Device reset does not delete a cloud profile'];
if (app.includes(marker)) {
  if (!required.every(s=>count(app,s)===1)) throw new Error('Partial Mission 10.1 integration. No changes written.');
  console.log('Mission 10.1 already integrated. No changes.');
  process.exit(0);
}
for (const [anchor,replacement] of anchors) {
  if (count(app,anchor)!==1) throw new Error('Missing or ambiguous anchor: '+anchor+'. No changes written.');
  app=app.replace(anchor,replacement);
}
if (!required.every(s=>count(app,s)===1)) throw new Error('Integration check failed. No changes written.');
fs.writeFileSync(file,raw.includes('\r\n')?app.replace(/\n/g,'\r\n'):app,'utf8');
console.log('Mission 10.1 integrated. No cloud profile created. Review git diff and build.');
