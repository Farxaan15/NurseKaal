const fs=require('node:fs');
const path=require('node:path');
const file=path.join(__dirname,'App.js');
const raw=fs.readFileSync(file,'utf8');let app=raw.replace(/\r\n/g,'\n');
const marker='const teamBackRef = useRef(null);';
function one(old,next){const count=typeof old==='string'?app.split(old).length-1:[...app.matchAll(new RegExp(old.source,old.flags+'g'))].length;if(count!==1)throw Error('Missing or ambiguous App.js anchor: '+old+'. No App.js changes written.');app=app.replace(old,next);}
const checks=[marker,'teamBackRef={teamBackRef}','onTeamNavigate={scrollTeamTop}',"BackHandler.addEventListener('hardwareBackPress'",'const scrollTeamTop = useCallback('];
if(app.includes(marker)){if(!checks.every(x=>app.includes(x)))throw Error('Partial Mission 10.11 integration.');console.log('Mission 10.11 already integrated.');process.exit(0);}
if(!app.includes('onReconcile: reconcileConnectShifts')||!app.includes('calendarSync={cloudCalendar}'))throw Error('Install the Team beta first.');
one('  AppState,\n','  AppState,\n  BackHandler,\n');
one("const [tab, setTab] = useState('Home');",m=>m+'\n  '+marker);
one('  const navigate = useCallback(destination => {',m=>`  const scrollTeamTop = useCallback(() => {
    scrollRef.current?.scrollTo({y: 0, animated: false});
  }, []);

${m}`);
one('  // PROFILE MANAGEMENT',m=>`  // PROFILE MANAGEMENT`); // anchor check only
one('  // ------------------------------------------------\n  // PROFILE MANAGEMENT',m=>`  useEffect(() => {
    if (tab !== 'Team' && tab !== 'Files') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (cloudRestoreLock.current) return true;
      if (tab === 'Team' && teamBackRef.current?.()) return true;
      navigate(tab === 'Files' ? 'Import' : 'Home');
      return true;
    });
    return () => sub.remove();
  }, [tab, navigate]);

${m}`);
one('calendarSync={cloudCalendar} />','calendarSync={cloudCalendar} teamBackRef={teamBackRef} onTeamNavigate={scrollTeamTop} />');
if(!checks.every(x=>app.includes(x)))throw Error('Integration verification failed. No App.js changes written.');
fs.writeFileSync(file,raw.includes('\r\n')?app.replace(/\n/g,'\r\n'):app,'utf8');console.log('Mission 10.11 integrated. No roster or online data changed.');
