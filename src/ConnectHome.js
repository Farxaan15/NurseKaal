import {AppAlert as Alert} from './NurseKaalAlert';
import {ExchangePicker, DutyPicker, ExchangeChanges} from './ExchangePicker';
import React,{createContext,useCallback,useContext,useEffect,useRef,useState} from 'react';
import {ActivityIndicator,AppState,StyleSheet,Text,TextInput,TouchableOpacity,View} from 'react-native';
import {Users,CalendarDays,ArrowLeftRight,Bell,Settings,ChevronRight,ChevronDown,ChevronLeft,UserPlus,ShieldCheck,RefreshCw,Check,Search} from 'lucide-react-native';
import {getMessaging,onMessage} from '@react-native-firebase/messaging';
import ConnectCalendarCard from './ConnectCalendarCard';
import InvitationShare from './ui/InvitationShare';
import {GroupDirectory, GroupWorkspace} from './TeamGroups';
import {createConnectProfile,readConnectProfile,removeConnectProfile} from './connectProfiles';
import {teamCall,teamPush} from './teamApi';
import {C,RADIUS,SHADOW,avatarColor} from './ui/theme';
import BannerAd from './ads/BannerAd';

const {ACCOUNT_ONLY}=require('./teamIdentityPolicy');
const {createAndActivate}=require('./ui/screenFlow');
const TeamBusy=createContext(false);
const palette={day:'#087E89',night:'#57449B',off:'#216B46',leave:'#946116',training:'#295DA8',unknown:'#536273'};
const shiftStyles=StyleSheet.create(Object.fromEntries(Object.entries({...palette,empty:'#E9EEF3'}).map(([k,v])=>[k,{backgroundColor:v}])));
const builtins={D:'day',DC:'day',N:'night',NC:'night','/':'off',OFF:'off',AL:'leave',ACLS:'training',BLS:'training',ASLS:'training'};
const category=(c,defs=[])=>defs.find(x=>x.code===c)?.kind||(Object.prototype.hasOwnProperty.call(builtins,c)?builtins[c]:'unknown');
const label=(c,defs=[])=>defs.find(x=>x.code===c)?.label||(c==='/'?'OFF':c||'—');
const todayMonth=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;};
const prettyMonth=m=>new Date(`${m}-15T12:00:00`).toLocaleDateString('en-US',{month:'long',year:'numeric'});
const addMonth=(m,n)=>{const [y,mo]=m.split('-').map(Number),d=new Date(y,mo-1+n,1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;};
const daysIn=m=>{const [y,mo]=m.split('-').map(Number);return new Date(y,mo,0).getDate();};
// ---------- Visual-only helpers ----------
const TONES={teal:[C.primaryLight,C.primaryDark],blue:[C.infoLight,C.info],violet:[C.night,C.nightText],amber:[C.warning,C.warningText]};
const CONTACT_TONE={accepted:'good',received:'wait',sent:'info',blocked:'bad'};
const SWAP_TONE={pending:'wait',accepted:'info',completed:'good',declined:'bad',cancelled:'off'};
const weekdayOf=(m,day)=>{const [y,mo]=m.split('-').map(Number);return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(y,mo-1,day).getDay()];};
function StatusPill({tone='off',children}){return <View style={[S.statusPill,S[`pill_${tone}`]]}><Text style={[S.statusText,S[`pillText_${tone}`]]}>{children}</Text></View>;}

// ---------- Shared building blocks ----------
function Action({title,onPress,disabled=false,secondary=false,danger=false,small=false}){const pending=useContext(TeamBusy);const isDisabled=disabled||pending;return <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled:isDisabled}} disabled={isDisabled} onPress={onPress} activeOpacity={.8} style={[S.button,secondary&&S.secondary,danger&&S.danger,small&&S.small,danger&&small&&S.quietDanger,isDisabled&&S.disabled]}><Text style={[S.buttonText,(secondary||danger)&&S.secondaryText,danger&&S.red]}>{title}</Text></TouchableOpacity>;}
function Field({value,onChangeText,placeholder,...props}){const [focused,setFocused]=useState(false);return <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={C.subtle} onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)} style={[S.input,focused&&S.inputFocused]} {...props}/>;}
function Panel({title,icon:Icon,children}){return <View style={S.card}>{title&&<View style={S.row}>{Icon&&<View style={S.tileIcon}><Icon size={21} color={C.primaryDark}/></View>}<Text style={[S.title,S.flex]}>{title}</Text></View>}{children}</View>;}
function Chip({code,defs}){return <View style={[S.shift,shiftStyles[code?category(code,defs):'empty']||shiftStyles.unknown]}><Text adjustsFontSizeToFit numberOfLines={2} minimumFontScale={.65} style={[S.shiftText,!code&&S.muted]}>{label(code,defs)}</Text></View>;}
function Avatar({name}){return <View style={[S.avatar,{backgroundColor:avatarColor(String(name||'N'))}]}><Text style={S.avatarText}>{String(name||'N').split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()}</Text></View>;}
function Confirm(title,body,action){Alert.alert(title,body,[{text:'Cancel',style:'cancel'},{text:'Confirm',onPress:action}]);}
function MonthNav({month,setMonth}){return <View style={S.monthRow}><TouchableOpacity accessibilityLabel="Previous month" onPress={()=>setMonth(addMonth(month,-1))} style={S.iconButton}><ChevronLeft color={C.primaryDark}/></TouchableOpacity><Text style={S.monthTitle}>{prettyMonth(month)}</Text><TouchableOpacity accessibilityLabel="Next month" onPress={()=>setMonth(addMonth(month,1))} style={S.iconButton}><ChevronRight color={C.primaryDark}/></TouchableOpacity></View>;}
function MenuRow({icon:Icon,title,detail,count,onPress,tile=false,tone='teal'}){
 const busy=useContext(TeamBusy);
 const [tint,ink]=TONES[tone]||TONES.teal;
 const isNew=typeof count==='string';
 const iconBox=<View style={[S.tileIcon,{backgroundColor:tint}]}><Icon color={ink} size={21}/></View>;
 const badge=count!==undefined&&<View style={[S.countPill,isNew&&S.countPillNew]}><Text style={[S.menuCount,isNew&&S.countTextNew]}>{count}</Text></View>;
 return <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={onPress} activeOpacity={.8} style={tile?S.tile:S.menuRow}>
  {tile?<>
   <View style={S.tileTop}>{iconBox}{badge}</View>
   <View><Text style={S.tileTitle}>{title}</Text>{!!detail&&<Text style={S.tileDetail}>{detail}</Text>}</View>
  </>:<>
   {iconBox}<View style={S.flex}><Text style={S.title}>{title}</Text>{!!detail&&<Text style={S.muted}>{detail}</Text>}</View>{badge}<ChevronRight size={18} color={C.muted}/>
  </>}
 </TouchableOpacity>;
}
function Fold({title,icon:Icon,detail,open,onPress,children}){return <Panel><TouchableOpacity accessibilityRole="button" accessibilityState={{expanded:open}} onPress={onPress} style={[S.row,S.foldHeader]}>{Icon&&<View style={S.tileIcon}><Icon color={C.primaryDark} size={21}/></View>}<View style={S.flex}><Text style={S.title}>{title}</Text>{!!detail&&<Text style={S.muted}>{detail}</Text>}</View><View style={[S.chevron,open&&S.chevronOpen]}>{open?<ChevronDown color={C.primaryDark} size={19}/>:<ChevronRight color={C.muted} size={19}/>}</View></TouchableOpacity>{open&&<View style={S.foldBody}>{children}</View>}</Panel>;}
function CalendarRows({result,month,filter,ownDefs}){const items=Array.from({length:daysIn(month)},(_,i)=>i).filter(i=>filter==='all'||result.comparison[i]===filter);return <View style={S.list}>{items.length===0&&<Text style={S.empty}>No matching dates.</Text>}{items.map(i=><View key={i} style={[S.compareRow,S.compareItem]}><View style={S.dateColumn}><Text style={S.dateNumber}>{i+1}</Text><Text style={S.dateWeekday}>{weekdayOf(month,i+1)}</Text></View><View style={S.flex}><Chip code={result.mine[i]} defs={ownDefs}/></View><View style={S.flex}><Chip code={result.theirs[i]} defs={result.definitions}/></View><View style={[S.matchPill,S[`match_${result.comparison[i]}`]]}><Text style={[S.matchText,S[`matchText_${result.comparison[i]}`]]}>{({same:'Same duty type',off:'Both off',different:'Different',missing:'Not shared',unknown:'Unclassified'})[result.comparison[i]]}</Text></View></View>)}</View>;}
export default function ConnectHome({account,authReady,profile,rosterStorageLoaded,onOpenSettings,onSignIn,calendarSync,teamBackRef,onTeamNavigate,onProfileLoaded,localShifts={}}){
 const uid=account?.uid;
 const [saved,setSaved]=useState(undefined),[team,setTeam]=useState(null),[page,setPage]=useState('home'),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [invite,setInvite]=useState(''),[month,setMonth]=useState(todayMonth),[selected,setSelected]=useState(null),[groupId,setGroupId]=useState(null),[comparison,setComparison]=useState(null),[groupData,setGroupData]=useState(null),[filter,setFilter]=useState('all');
 const [dateA,setDateA]=useState(''),[customCode,setCustomCode]=useState(''),[customLabel,setCustomLabel]=useState(''),[customKind,setCustomKind]=useState('off');
 const [showSettings,setShowSettings]=useState(false),[swapOrigin,setSwapOrigin]=useState('people'),[swapGroup,setSwapGroup]=useState(null),[groupTab,setGroupTab]=useState('calendar');
 const [inviteOpen,setInviteOpen]=useState(false),[moreOpen,setMoreOpen]=useState(false),[codeOpen,setCodeOpen]=useState(false);
 const [suggestions,setSuggestions]=useState(null),[statistics,setStatistics]=useState(null),[fixedOffer,setFixedOffer]=useState('');
 const lock=useRef(false),alive=useRef(true),epoch=useRef(0),refreshSeq=useRef(0);
 const refresh=useCallback(async()=>{if(!uid)return;const n=++refreshSeq.current;const [p,t]=await Promise.all([readConnectProfile(uid),teamCall(uid,'status')]);if(!alive.current||n!==refreshSeq.current)return;setSaved(p);setTeam(p?t:null);onProfileLoaded?.(uid,p);},[uid,onProfileLoaded]);
 useEffect(()=>{alive.current=true;if(uid)refresh().catch(()=>{if(alive.current)setNotice('Could not connect. Try refresh.');});const sub=AppState.addEventListener('change',s=>{if(s==='active'&&uid&&!lock.current)refresh().catch(()=>{});});const unsub=onMessage(getMessaging(),()=>{if(uid&&!lock.current)refresh().catch(()=>{});});const timer=setInterval(()=>{if(uid&&AppState.currentState==='active'&&!lock.current)refresh().catch(()=>{});},60000);return()=>{alive.current=false;sub.remove();unsub();clearInterval(timer);};},[uid,refresh]);
 const act=async(fn,update=true)=>{if(lock.current)return false;lock.current=true;epoch.current+=1;refreshSeq.current+=1;setBusy(true);setNotice('');try{await fn();if(update){try{await refresh();}catch{setNotice('Saved. Refresh to see the latest changes.');}}return true;}catch(e){const msg=String(e?.message||'').replace(/^\[functions\/[^\]]+\]\s*/, '');const friendly=/\b(firebase|firestore|functions\/|internal|permission-denied|network request failed)\b/i.test(msg)?'Could not complete this action. Check your connection and try again.':msg.slice(0,180)||'Could not complete this action.';setNotice(friendly);if(['swap','swaps','finder','group'].includes(page))Alert.alert('Action unavailable',friendly);if(__DEV__)console.log('[NK_TEAM]',{page,code:String(e?.code||'unknown')});return false;}finally{lock.current=false;setBusy(false);}};
 const call=(op,data={})=>act(()=>teamCall(uid,op,data));
 const go=p=>{setNotice('');setShowSettings(false);setInviteOpen(false);setMoreOpen(false);setCodeOpen(false);setPage(p);setComparison(null);setGroupData(null);setFilter('all');setSuggestions(null);setStatistics(null);};
 const matches=saved&&String(profile.id??'').trim()===saved.employeeId&&String(profile.name??'').trim()===saved.rosterName&&String(profile.hospital??'').trim()===saved.hospital&&Number(profile.offset??180)===saved.offsetMinutes;
 const legacyIdentity=saved&&(saved.employeeId!==ACCOUNT_ONLY||saved.hospital!=='');
 const upgradeIdentity=()=>Confirm('Update Connect privacy?','Remove your saved employee ID and personal hospital name from Connect. Your display name, connections and calendars stay. Review calendar sync again afterwards.',()=>act(()=>teamCall(uid,'clearLegacyIdentity')));
 const ready=team?.active&&matches;
 const upcomingMonth=Object.keys(localShifts).filter(d=>localShifts[d]?.confirmed===true&&['D','DC','N','NC'].includes(localShifts[d].code)&&Date.parse(d+'T00:00:00Z')>=Date.now()+86400000).sort()[0]?.slice(0,7)||month;
 const standardEligible=(profile.dayStart||'07:00')==='07:00'&&(profile.nightStart||'19:00')==='19:00'&&['D','DC','N','NC','/','OFF'].every(c=>!profile.codes?.[c]);
 const contacts=team?.contacts||[],groups=team?.groups||[],swaps=team?.swaps||[],defs=team?.definitions||[];
 useEffect(()=>{if(selected&&comparison&&!team?.contacts?.some(p=>p.uid===selected.uid&&p.status==='accepted'&&p.sharedWithMe))setComparison(null);if(groupId&&groupData&&!team?.groups?.some(g=>g.id===groupId))setGroupData(null);},[team,selected,comparison,groupId,groupData]);
 const pending=contacts.filter(x=>x.status==='received').length+swaps.filter(x=>x.status==='pending'&&x.b===uid).length;
 const viewCompare=(p)=>{setSelected(p);setComparison(null);setFilter('all');setPage('compare');act(async()=>setComparison(await teamCall(uid,'compare',{uid:p.uid,month})),false);};
 const viewGroup=(g,initialTab='calendar')=>{if(lock.current)return;setGroupTab(initialTab);setGroupId(g.id);setGroupData(null);setPage('group');act(async()=>setGroupData(await teamCall(uid,'groupView',{group:g.id,month})),false);};
 const groupRefresh=()=>act(async()=>{await Promise.all([teamCall(uid,'groupView',{group:groupId,month}).then(setGroupData),refresh()]);},false);
 const groupAction=(op,data={})=>act(async()=>{await teamCall(uid,op,{group:groupId,...data});if(op==='groupLeave')go('groups');try{if(op==='groupLeave')await refresh();else await Promise.all([teamCall(uid,'groupView',{group:groupId,month}).then(setGroupData),refresh()]);}catch{setNotice('Saved. Refresh to see the latest changes.');}},false);
 const changeMonth=m=>{if(lock.current)return;setMonth(m);setComparison(null);setGroupData(null);if(page==='compare'&&selected)act(async()=>setComparison(await teamCall(uid,'compare',{uid:selected.uid,month:m})),false);if(page==='group')act(async()=>setGroupData(await teamCall(uid,'groupView',{group:groupId,month:m})),false);};
 const createProfile=()=>Confirm('Create profile and join Connect?','Your Google display name will be saved online and visible to people you connect with and groups you join. Employee IDs and roster documents stay on your phone. Calendar sharing is off until you enable it. Never include patient details in codes or posts.',()=>act(async()=>{try{await createAndActivate(()=>createConnectProfile(uid,profile),()=>teamCall(uid,'activate'));}catch(error){try{await refresh();}catch{/* Keep the original error. */}throw error;}}));
 const activate=()=>Confirm('Join NurseKaal Connect?','Your Connect display name will be visible to people you connect with and groups you join. Calendar sharing is off until you enable it. Never include patient details in codes or posts.',()=>call('activate'));
 const sendSwap=(a,b,preview)=>{if(!preview?.changes?.length)return;const describe=c=>c==='/'?'OFF':c;const detail=preview.changes.map(c=>`${c.date}: You ${describe(c.aBefore)} → ${describe(c.aAfter)}; colleague ${describe(c.bBefore)} → ${describe(c.bAfter)}`).join('\n');Confirm('Request exchange?',`${detail}\n\nYour schedule stays unchanged until hospital approval is confirmed by both nurses.`,()=>act(async()=>{await teamCall(uid,'swapRequest',{uid:selected.uid,dateA:a,dateB:b,exchangeVersion:preview.exchangeVersion,revisionA:preview.revisionA,revisionB:preview.revisionB,...(swapGroup?{group:swapGroup}:{})});go('swaps');}));};
 const confirmStandard=()=>Confirm('Standard 12-hour duties?','Confirm only if D/DC start at 07:00 and N/NC at 19:00, all last 12 hours, with no overrides.',()=>call('standard',{enabled:true}));
 const beginSwap=(p,origin='people',g=null,offeredDate='')=>{setFixedOffer(offeredDate);setSelected(p);setSwapOrigin(origin);setSwapGroup(g);if(origin!=='finder')setDateA('');go('swap');};
 const back=()=>{
  if(busy||lock.current)return true;
  if(page==='home')return false;
  if(page==='group'){if(groupTab!=='calendar')setGroupTab('calendar');else go('groups');return true;}
  if(page==='swap'){if(swapOrigin==='group'&&groupId)viewGroup({id:groupId},groupTab);else go(swapOrigin);return true;}
  go(page==='compare'?'people':'home');return true;
 };
 // The parent owns the only hardware BackHandler; delegate to this screen first.
 useEffect(()=>{if(!teamBackRef)return;teamBackRef.current=back;return()=>{teamBackRef.current=null;};});
 useEffect(()=>{onTeamNavigate?.();},[page,groupTab,onTeamNavigate]);
 useEffect(()=>{if(page!=='group'||!uid||!groupId)return;let live=true;
  const load=async()=>{if(lock.current||AppState.currentState!=='active')return;const n=epoch.current;try{const result=await teamCall(uid,'groupView',{group:groupId,month});if(live&&!lock.current&&n===epoch.current)setGroupData(result);}catch{if(live&&!lock.current&&n===epoch.current)setGroupData(null);}};
  const timer=setInterval(load,60000);const unsub=onMessage(getMessaging(),load);const sub=AppState.addEventListener('change',s=>{if(s==='active')load();});return()=>{live=false;clearInterval(timer);unsub();sub.remove();};
 },[page,uid,groupId,month]);
 const unread=groups.reduce((n,g)=>n+(g.unread||0)+(g.joinPending||0),0);
 return <TeamBusy.Provider value={busy}><View style={S.root}>
 <View style={S.hero}><View style={S.row}><View style={S.heroBadge}><Users size={24} color={C.onDarkAccent}/></View><View style={S.flex}><Text style={S.heroTitle}>{page==='home'?'My team':'NurseKaal Connect'}</Text><Text style={S.heroBody}>Your shift. Your team.</Text></View><TouchableOpacity accessibilityLabel="Refresh team" disabled={busy} onPress={()=>page==='group'?groupRefresh():act(refresh,false)} style={S.heroIcon}>{busy||!authReady||calendarSync?.busy||(uid&&saved===undefined&&!notice)?<ActivityIndicator size="small" color={C.onDarkAccent}/>:<RefreshCw color={C.onDarkAccent} size={20}/>}</TouchableOpacity></View>{ready&&page==='home'&&<View style={S.heroStats}>{[[contacts.filter(x=>x.status==='accepted').length,'Colleagues'],[groups.length,'Groups'],[pending,'Requests']].map(([n,t])=><View key={t} style={[S.flex,S.heroStat,t==='Requests'&&n>0&&S.heroStatAlert]}><Text style={S.heroNumber}>{n}</Text><Text style={[S.heroBody,S.heroStatText]}>{t}</Text></View>)}</View>}</View>
 {!!notice&&<Text accessibilityLiveRegion="polite" style={S.notice}>{notice}</Text>}
 {!authReady?null:!uid?<Panel title="Connect with your team" icon={Users}><Action title="Sign in with Google" onPress={onSignIn}/><Text style={S.muted}>Your personal calendar works without an account.</Text></Panel>:<>
 {saved===undefined?<Panel><Action title="Check account" onPress={()=>act(refresh,false)}/></Panel>:!saved?<Panel title="Set up Connect" icon={ShieldCheck}><Action title="Create profile and join Connect" disabled={!rosterStorageLoaded||busy} onPress={createProfile}/></Panel>:!matches?<Panel title="Review your profile" icon={ShieldCheck}><Text style={S.muted}>{legacyIdentity?'Update your older Connect profile to remove personal employment information.':'The saved time zone differs from this device.'}</Text>{legacyIdentity&&<Action title="Update Connect privacy" onPress={upgradeIdentity}/>}<Action title="Open settings" secondary onPress={onOpenSettings}/></Panel>:!team?.active?<Panel title="Join your team" icon={Users}><Action title="Activate Connect" onPress={activate} disabled={busy}/></Panel>:null}
 {ready&&page!=='home'&&<TouchableOpacity accessibilityRole="button" onPress={back} style={S.back}><ChevronLeft color={C.primaryDark} size={20}/><Text style={S.link}>Back</Text></TouchableOpacity>}
 {ready&&page==='home'&&<>
 <Panel><Text style={S.sectionLabel}>WORKSPACE</Text><View style={S.tiles}><MenuRow tile icon={Users} title="Groups" detail="Hospital teams & catch-up circles" count={unread?`${unread} new`:groups.length} onPress={()=>go('groups')}/><MenuRow tile tone="blue" icon={UserPlus} title="Colleagues" detail="Connections & shared schedules" count={contacts.filter(x=>x.status==='accepted').length} onPress={()=>go('people')}/><MenuRow tile tone="violet" icon={ArrowLeftRight} title="Exchanges" count={swaps.filter(x=>['pending','accepted'].includes(x.status)).length} onPress={()=>go('swaps')}/><MenuRow tile tone="amber" icon={Bell} title="Activity" count={team.events?.length||0} onPress={()=>go('activity')}/></View></Panel>
 
 {/* <View>
    <BannerAd />
  </View> */}
 
 <Fold title="Your invitation" icon={UserPlus} detail="Invite a colleague" open={inviteOpen} onPress={()=>setInviteOpen(x=>!x)}>
    
    
    <InvitationShare code={team.code} expiresAt={team.codeExpiresAt} busy={busy} message="Connect with me on NurseKaal. Open Team, Colleagues and enter the six-digit code I send separately." onRenew={()=>call('personalRotate')}/></Fold>
 <Fold title="More tools" icon={Settings} open={moreOpen} onPress={()=>setMoreOpen(x=>!x)}><MenuRow tone="blue" icon={Search} title="Find an exchange" onPress={()=>{setDateA('');setMonth(upcomingMonth);go('finder');}}/><MenuRow tone="violet" icon={CalendarDays} title="My statistics" onPress={()=>{go('stats');act(async()=>setStatistics(await teamCall(uid,'myStats',{month})),false);}}/><MenuRow icon={Settings} title="Preferences" onPress={()=>go('settings')}/></Fold>
 </>}
 {ready&&page==='people'&&<><Panel title="Add colleague" icon={UserPlus}><Field value={invite} onChangeText={setInvite} placeholder="6-digit invitation code" keyboardType="number-pad" maxLength={6} autoCorrect={false}/><Action title="Send invitation" disabled={!/^\d{6}$/.test(invite.trim())||busy} onPress={()=>act(async()=>{await teamCall(uid,'connect',{code:invite});setInvite('');})}/></Panel>{contacts.map(p=><Panel key={p.uid}><View style={S.row}><Avatar name={p.name}/><View style={S.flex}><Text style={S.title}>{p.name}</Text><StatusPill tone={CONTACT_TONE[p.status]}>{({accepted:p.sharedWithMe?'Schedule shared':'Connected',received:'Invitation received',sent:'Invitation sent',blocked:'Blocked'})[p.status]}</StatusPill></View></View>{p.status==='received'&&<Action title="Accept invitation" onPress={()=>call('accept',{uid:p.uid})}/>}
{p.status==='accepted'&&<><Action title={p.share?'Stop sharing my calendar':'Share my calendar'} secondary onPress={()=>Confirm(p.share?'Stop sharing?':'Share your calendar?',p.share?'This colleague will no longer see your dates.':'This colleague can view your synchronized dates, codes and team code labels.',()=>call('share',{uid:p.uid,enabled:!p.share}))}/>{p.sharedWithMe&&<Action title="Compare schedules" onPress={()=>viewCompare(p)}/>}
{p.sameHospital&&<Action title="Request exchange" secondary onPress={()=>beginSwap(p)}/>}<Action title="Block" danger small onPress={()=>Confirm('Block colleague?','Schedule access and invitations will stop.',()=>call('block',{uid:p.uid}))}/></>}{p.status==='blocked'?p.canUnblock&&<Action title="Unblock" secondary onPress={()=>call('unblock',{uid:p.uid})}/>:<Action title={p.status==='received'?'Decline':'Remove'} danger small onPress={()=>Confirm('Remove connection?','Shared access will end.',()=>call('remove',{uid:p.uid}))}/>}</Panel>)}{contacts.length===0&&<Text style={S.empty}>Invite a colleague to get started.</Text>}</>}
 {ready&&page==='compare'&&<><Panel title={selected?.name||'Compare'} icon={CalendarDays}><MonthNav month={month} setMonth={changeMonth}/>{comparison&&<><View style={S.stats}>{[['same','Same type'],['off','Both off'],['different','Different']].map(([k,t])=><View key={k} style={[S.stat,S[`stat_${k}`]]}><Text style={S.statValue}>{comparison.comparison.filter(x=>x===k).length}</Text><Text style={S.muted}>{t}</Text></View>)}</View><View style={S.wrap}>{[['all','All'],['same','Same'],['off','Both off'],['different','Different']].map(([k,t])=><Action key={k} title={t} small secondary={filter!==k} onPress={()=>setFilter(k)}/>)}</View><View style={[S.compareRow,S.compareHead]}><Text style={[S.date,S.headText]}>Day</Text><Text style={[S.flex,S.headText]}>You</Text><Text style={[S.flex,S.headText]}>{selected.name.split(' ')[0]}</Text><Text style={[S.compareLabel,S.headText]}>Match</Text></View><CalendarRows result={comparison} month={month} filter={filter} ownDefs={defs}/></>}<Action title="Refresh comparison" secondary onPress={()=>viewCompare(selected)}/></Panel></>}
 {ready&&page==='groups'&&<GroupDirectory groups={groups} busy={busy} onOpen={viewGroup} onCreate={(name,type)=>act(()=>teamCall(uid,'groupCreate',{name,type}))} onJoin={code=>act(async()=>{await teamCall(uid,'groupJoin',{code});Alert.alert('Request sent','The group owner must approve your request. Refresh Groups after approval.');})}/>}
 {ready&&page==='group'&&<GroupWorkspace key={groupId} data={groupData} uid={uid} tab={groupTab} onTab={setGroupTab} month={month} busy={busy} onMonth={changeMonth} onRefresh={groupRefresh} onAction={groupAction} onSwap={(p,date)=>beginSwap(p,'group',groupId,date)} standard={team.standard===true} standardEligible={standardEligible} onStandard={confirmStandard}/>}
 {ready&&page==='finder'&&<Panel title="Find an exchange" icon={Search}><DutyPicker shifts={localShifts} initialMonth={upcomingMonth} value={dateA} onChange={v=>{setDateA(v);setSuggestions(null);}} busy={busy}/>{!standardEligible?<Text style={S.muted}>Standard duty times are required.</Text>:!team.standard?<Action title="Confirm standard duties" onPress={confirmStandard}/>:null}<MonthNav month={month} setMonth={m=>{setMonth(m);setSuggestions(null);}}/><Action title="Find compatible dates" disabled={!dateA||busy||!team.standard||!standardEligible} onPress={()=>act(async()=>setSuggestions(await teamCall(uid,'findSwap',{date:dateA,month})),false)}/>{suggestions&&suggestions.results.length===0&&<Text style={S.empty}>No compatible dates found.</Text>}{suggestions?.results.map(p=><View key={p.uid} style={S.dayGroup}><View style={S.row}><Avatar name={p.name}/><Text style={[S.title,S.flex]}>{p.name}</Text></View><View style={S.wrap}>{p.dates.map(d=><Action key={d.date} title={`${d.date.slice(5)} · ${label(d.code)}`} small secondary onPress={()=>{beginSwap(p,'finder',p.group,d.date);}}/>)}</View></View>)}<Action title="Open group duty offers" secondary onPress={()=>go('groups')}/></Panel>}
 {ready&&page==='stats'&&<Panel title="My working month" icon={CalendarDays}><MonthNav month={month} setMonth={m=>{setMonth(m);setStatistics(null);act(async()=>setStatistics(await teamCall(uid,'myStats',{month:m})),false);}}/>{statistics&&<><Text style={S.muted}>{statistics.confirmed} confirmed dates</Text>{Object.values(statistics.totals).some(n=>n>0)&&<View style={S.mixBar}>{Object.entries(statistics.totals).map(([k,n])=>n>0&&<View key={k} style={{flex:Number(n),backgroundColor:palette[k]||palette.unknown}}/>)}</View>}<View style={S.tiles}>{Object.entries(statistics.totals).map(([k,n])=><View key={k} style={[S.statTile,{borderLeftColor:palette[k]||palette.unknown}]}><Text style={[S.statValue,{color:palette[k]}]}>{n}</Text><Text style={S.muted}>{k==='unknown'?'Other':k[0].toUpperCase()+k.slice(1)}</Text></View>)}</View></>}<Action title="Refresh statistics" secondary onPress={()=>act(async()=>setStatistics(await teamCall(uid,'myStats',{month})),false)}/></Panel>}
 {ready&&page==='swap'&&<Panel title={`Exchange with ${selected?.name||'colleague'}`} icon={ArrowLeftRight}>
 {!standardEligible?<Text style={S.muted}>Your duty times or code overrides do not support standard exchanges.</Text>:!team.standard?<><Text style={S.muted}>Confirm your standard duty pattern to continue.</Text><Action title="Confirm standard duties" onPress={confirmStandard}/></>:<ExchangePicker key={`${selected?.uid}:${swapGroup||''}:${fixedOffer}`} initialMonth={fixedOffer?fixedOffer.slice(0,7):upcomingMonth} initialOwnDate={swapOrigin==='finder'?dateA:''} fixedDate={fixedOffer} busy={busy} load={(params,receive)=>act(async()=>receive(await teamCall(uid,'exchangeOptions',{uid:selected.uid,...params,...(swapGroup?{group:swapGroup}:{})})),false)} onSend={sendSwap}/>}
 </Panel>}
 {ready&&page==='swaps'&&<><Panel title="Exchanges" icon={ArrowLeftRight}><Text style={S.muted}>Both nurses must confirm hospital approval before calendars change.</Text><Action title="New request" secondary onPress={()=>go('groups')}/></Panel>{swaps.map(x=><Panel key={x.id}><View style={S.row}><Avatar name={x.other}/><View style={S.flex}><Text style={S.title}>{x.other}</Text><StatusPill tone={SWAP_TONE[x.status]}>{({pending:'Awaiting response',accepted:'Awaiting hospital approval',completed:'Completed · review calendar',declined:'Declined',cancelled:'Cancelled'})[x.status]}</StatusPill></View></View><View style={S.swapRow}><View style={[S.flex,S.swapBox]}><Text style={S.muted}>{x.a===uid?'You offer':'They offer'}</Text><Text style={[S.title,S.swapDate]}>{x.dateA}</Text><Chip code={x.codeA}/></View><View style={S.swapArrow}><ArrowLeftRight size={18} color={C.primaryDark}/></View><View style={[S.flex,S.swapBox]}><Text style={S.muted}>{x.a===uid?'They offer':'You offer'}</Text><Text style={[S.title,S.swapDate]}>{x.dateB}</Text><Chip code={x.codeB}/></View></View><ExchangeChanges changes={x.changes} reverse={x.b===uid}/>{x.status==='pending'&&x.b===uid&&<><Action title="Accept" onPress={()=>call('swapAccept',{id:x.id,exchangeVersion:2})}/><Action title="Decline" danger onPress={()=>call('swapDecline',{id:x.id})}/></>}{x.status==='accepted'&&<Action title={x.approval?.[uid]?'Approval confirmed':'Confirm hospital approval'} disabled={x.approval?.[uid]===true||!standardEligible} onPress={()=>Confirm('Hospital approval obtained?','Confirm only if the hospital authorized this exchange. Both nurses must confirm. Review your local alarms afterward.',()=>call('swapApprove',{id:x.id,confirmed:true,exchangeVersion:2}))}/>}
{['pending','accepted'].includes(x.status)?<Action title="Cancel request" danger small onPress={()=>Confirm('Cancel exchange?','The original schedule will remain.',()=>call('swapCancel',{id:x.id}))}/>:<><Action title="Archive" secondary small onPress={()=>call('swapArchive',{id:x.id})}/>{x.status==='completed'&&<Action title="Review online changes" onPress={()=>{go('settings');setShowSettings(true);}}/>}</>}</Panel>)}</>}
 {ready&&page==='activity'&&<Panel title="Activity" icon={Bell}>{(team.events||[]).map(e=><View key={e.id} style={[S.row,S.activityRow]}><View style={S.tileIcon}><Check color={C.primaryDark} size={18}/></View><View style={S.flex}><Text style={S.title}>{e.message}</Text><Text style={S.muted}>{new Date(e.at).toLocaleString()}</Text></View></View>)}{!team.events?.length&&<Text style={S.empty}>You're all caught up.</Text>}</Panel>}
 {ready&&page==='settings'&&<><Panel title="Team preferences" icon={Settings}>{!standardEligible&&<Text style={S.muted}>Your local shift settings are not the standard pattern. Exchanges are unavailable.</Text>}<Action title={team.push?'Turn off team alerts':'Enable team alerts'} secondary onPress={()=>act(()=>teamPush(uid,!team.push))}/><Action title={team.standard?'Standard duties confirmed':'Confirm standard duties'} disabled={!team.standard&&!standardEligible} secondary onPress={()=>Confirm('Standard 12-hour duties?',team.standard?'Disable exchange eligibility?':'Confirm only if D/DC start 07:00, N/NC start 19:00, all last 12 hours, and there are no overrides. Nonstandard duties cannot be exchanged here.',()=>call('standard',{enabled:!team.standard}))}/></Panel><Fold title="Custom code labels" open={codeOpen} onPress={()=>setCodeOpen(x=>!x)}><Text style={S.muted}>Shared labels only. No patient details. Alarms are unchanged.</Text><Field value={customCode} onChangeText={setCustomCode} placeholder="Actual custom code" autoCapitalize="characters"/><Field value={customLabel} onChangeText={setCustomLabel} placeholder="Label or emoji"/><View style={S.wrap}>{['off','day','night','leave','training','unknown'].map(k=><Action key={k} title={k} small secondary={customKind!==k} onPress={()=>setCustomKind(k)}/>)}</View><Action title="Save code label" disabled={!customCode||!customLabel} onPress={()=>act(async()=>{await teamCall(uid,'setCode',{code:customCode,label:customLabel,kind:customKind});setCustomCode('');setCustomLabel('');})}/>{defs.map(x=><View key={x.code} style={[S.row,S.defRow]}><Chip code={x.code} defs={defs}/><Text style={[S.muted,S.flex]}>{x.code} · {x.kind}</Text><Action title="Remove" danger small onPress={()=>call('removeCode',{code:x.code})}/></View>)}</Fold><Action title="Leave Connect" danger onPress={()=>Confirm('Leave Connect?','Your connections, group access and exchange history will be removed, including shared request history. Completed calendar changes and your personal calendar remain.',()=>act(async()=>{await teamCall(uid,'deactivate');go('home');}))}/></>}
 {saved&&(!ready||page==='settings'||page==='home')&&<Fold title="Calendar sync" icon={CalendarDays} detail={`${calendarSync?.enabled?'On':'Off'} · ${calendarSync?.localCount||0} dates`} open={showSettings} onPress={()=>setShowSettings(x=>!x)}>{calendarSync&&<ConnectCalendarCard sync={calendarSync}/>}</Fold>}
 {saved&&!team?.active&&<Panel><Action title="Delete private profile" danger onPress={()=>Confirm('Delete private profile?','Delete your online calendar first. Your local data remains.',()=>act(()=>removeConnectProfile(uid)))}/></Panel>}
 </>}
 </View></TeamBusy.Provider>;
}
// =====================================================================
// STYLES (all original keys kept; colours now come from the shared theme)
// =====================================================================
const S=StyleSheet.create({
 // Foundation
 root:{gap:12},
 row:{flexDirection:'row',alignItems:'center',gap:10},
 flex:{flex:1,minWidth:0},
 wrap:{flexDirection:'row',flexWrap:'wrap',gap:7},
 list:{gap:6},
 card:{padding:15,borderRadius:RADIUS.xl,borderWidth:1,borderColor:C.border,backgroundColor:C.card,gap:11,...SHADOW.card},
 title:{fontSize:16,color:C.text,fontWeight:'800',flexShrink:1,lineHeight:22},
 muted:{fontSize:13,color:C.muted,lineHeight:19},
 sectionLabel:{fontSize:12,fontWeight:'800',letterSpacing:0.8,color:C.muted},
 empty:{fontSize:13.5,color:C.muted,lineHeight:20,textAlign:'center',paddingVertical:22,paddingHorizontal:16,borderRadius:RADIUS.lg,borderWidth:1.5,borderStyle:'dashed',borderColor:C.borderStrong,backgroundColor:C.surfaceSoft},
 notice:{backgroundColor:C.warning,paddingVertical:13,paddingHorizontal:14,borderRadius:RADIUS.md,borderWidth:1,borderColor:C.warningBorder,borderLeftWidth:5,borderLeftColor:C.warningStripe,color:C.text,fontWeight:'600',lineHeight:20},

 // Header
 hero:{backgroundColor:C.dark,padding:16,borderRadius:RADIUS.xxl,borderWidth:1,borderColor:C.darkBorder,gap:15,...SHADOW.hero},
 heroBadge:{width:46,height:46,borderRadius:15,backgroundColor:C.darkRaised,alignItems:'center',justifyContent:'center'},
 heroTitle:{fontSize:20.5,color:C.onDark,fontWeight:'800',letterSpacing:-0.5,lineHeight:27},
 heroBody:{fontSize:13,color:C.onDarkMuted,lineHeight:19},
 heroIcon:{width:46,height:46,borderRadius:23,backgroundColor:C.darkRaised,borderWidth:1,borderColor:C.darkBorder,alignItems:'center',justifyContent:'center'},
 heroStats:{flexDirection:'row',gap:8},
 heroStat:{backgroundColor:C.darkRaised,borderRadius:RADIUS.md,borderWidth:1,borderColor:C.darkRaised,paddingVertical:9,paddingHorizontal:4,alignItems:'center'},
 heroStatAlert:{borderColor:C.onDarkAccent},
 heroStatText:{fontSize:11.5,fontWeight:'700',textAlign:'center'},
 heroNumber:{fontSize:25,color:C.onDark,fontWeight:'800',lineHeight:31,fontVariant:['tabular-nums']},

 // Workspace tiles and menu rows
 tiles:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:10},
 tile:{width:'48.5%',justifyContent:'flex-start',gap:10,padding:12,backgroundColor:C.surfaceSoft,borderColor:C.border,borderWidth:1,borderRadius:18},
 tileTop:{flexDirection:'row',alignItems:'flex-start',justifyContent:'space-between',gap:6},
 tileIcon:{width:42,height:42,borderRadius:14,backgroundColor:C.primaryLight,alignItems:'center',justifyContent:'center'},
 tileTitle:{fontSize:15.5,fontWeight:'800',color:C.text},
 tileDetail:{fontSize:12,color:C.muted,lineHeight:16,marginTop:2},
 menuRow:{flexDirection:'row',alignItems:'center',gap:12,minHeight:62,paddingVertical:8,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:C.border},
 countPill:{minWidth:28,paddingHorizontal:9,paddingVertical:4,borderRadius:RADIUS.pill,backgroundColor:C.card,borderWidth:1,borderColor:C.primaryBorder,alignItems:'center'},
 countPillNew:{backgroundColor:C.pulseText,borderColor:C.pulseText},
 menuCount:{color:C.primaryDark,fontWeight:'800',fontSize:13,fontVariant:['tabular-nums']},
 countTextNew:{color:C.white,fontSize:11.5},

 // Collapsible sections
 foldHeader:{minHeight:44},
 chevron:{width:32,height:32,borderRadius:16,backgroundColor:C.surface,alignItems:'center',justifyContent:'center'},
 chevronOpen:{backgroundColor:C.primaryLight},
 foldBody:{gap:11,borderTopWidth:1,borderColor:C.border,paddingTop:12},

 // Buttons
 button:{paddingHorizontal:14,paddingVertical:12,minHeight:50,backgroundColor:C.primary,borderRadius:RADIUS.lg,borderWidth:1,borderColor:C.primary,alignItems:'center',justifyContent:'center',...SHADOW.soft},
 buttonText:{color:C.white,fontWeight:'800',fontSize:14.5,textAlign:'center'},
 secondary:{backgroundColor:C.primaryLight,borderColor:C.primaryBorder,...SHADOW.none},
 secondaryText:{color:C.primaryDark},
 danger:{backgroundColor:C.dangerLight,borderColor:C.dangerBorder,...SHADOW.none},
 red:{color:C.danger},
 small:{paddingHorizontal:13,paddingVertical:9,minHeight:44,borderRadius:RADIUS.md},
 quietDanger:{alignSelf:'center',minWidth:132,backgroundColor:'transparent'},
 disabled:{opacity:.45,...SHADOW.none},
 back:{alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:3,minHeight:44,paddingVertical:8,paddingLeft:10,paddingRight:16,borderRadius:RADIUS.pill,backgroundColor:C.card,borderWidth:1,borderColor:C.primaryBorder},
 link:{fontWeight:'800',color:C.primaryDark},
 iconButton:{backgroundColor:C.primaryLight,borderWidth:1,borderColor:C.primaryBorder,padding:8,borderRadius:23,minWidth:46,minHeight:46,alignItems:'center',justifyContent:'center'},

 // Inputs
 input:{minHeight:52,borderWidth:1.5,borderColor:C.inputBorder,borderRadius:RADIUS.md,paddingHorizontal:14,paddingVertical:11,color:C.text,backgroundColor:C.card,fontSize:16},
 inputFocused:{borderColor:C.primary,borderWidth:2},
 invite:{fontSize:18,fontWeight:'800',color:C.primary,letterSpacing:1},

 // People
 avatar:{width:46,height:46,borderRadius:23,backgroundColor:C.primary,alignItems:'center',justifyContent:'center'},
 avatarText:{fontSize:15,fontWeight:'800',color:C.white},
 statusPill:{alignSelf:'flex-start',marginTop:4,borderRadius:RADIUS.pill,borderWidth:1,paddingHorizontal:10,paddingVertical:3},
 statusText:{fontSize:12,fontWeight:'800',lineHeight:17},
 pill_good:{backgroundColor:C.successLight,borderColor:C.successBorder},
 pill_wait:{backgroundColor:C.warning,borderColor:C.warningBorder},
 pill_info:{backgroundColor:C.infoLight,borderColor:C.infoBorder},
 pill_bad:{backgroundColor:C.dangerLight,borderColor:C.dangerBorder},
 pill_off:{backgroundColor:C.unknown,borderColor:C.unknownBorder},
 pillText_good:{color:C.success},
 pillText_wait:{color:C.warningText},
 pillText_info:{color:C.info},
 pillText_bad:{color:C.danger},
 pillText_off:{color:C.unknownText},

 // Shift chips and comparison
 shift:{paddingHorizontal:7,paddingVertical:6,minHeight:34,borderRadius:RADIUS.sm,alignItems:'center',justifyContent:'center'},
 shiftText:{color:C.white,fontSize:12.5,fontWeight:'800',textAlign:'center'},
 monthRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
 monthTitle:{flex:1,fontSize:17,fontWeight:'800',color:C.text,textAlign:'center'},
 stats:{flexDirection:'row',gap:8},
 stat:{flex:1,paddingVertical:10,paddingHorizontal:6,borderRadius:RADIUS.md,borderWidth:1,borderColor:C.border,backgroundColor:C.surfaceSoft,alignItems:'center'},
 stat_same:{backgroundColor:C.primaryLight,borderColor:C.primaryBorder},
 stat_off:{backgroundColor:C.successLight,borderColor:C.successBorder},
 stat_different:{backgroundColor:C.warning,borderColor:C.warningBorder},
 statValue:{fontSize:24,fontWeight:'800',color:C.primaryDark,fontVariant:['tabular-nums']},
 compareRow:{flexDirection:'row',alignItems:'center',gap:5},
 compareHead:{backgroundColor:C.surface,borderRadius:RADIUS.sm,paddingVertical:8,paddingHorizontal:5},
 headText:{fontSize:12,fontWeight:'800',color:C.muted},
 compareItem:{paddingVertical:5,paddingHorizontal:5,borderRadius:RADIUS.md,borderWidth:1,borderColor:C.border},
 date:{width:34,fontSize:12,color:C.text,fontWeight:'700'},
 dateColumn:{width:34,alignItems:'center'},
 dateNumber:{fontSize:15,fontWeight:'800',color:C.text,fontVariant:['tabular-nums']},
 dateWeekday:{fontSize:10.5,fontWeight:'700',color:C.muted},
 compareLabel:{width:80,fontSize:12,color:C.muted,textAlign:'center'},
 matchPill:{width:80,minHeight:34,justifyContent:'center',borderRadius:RADIUS.sm,paddingHorizontal:3,paddingVertical:3},
 matchText:{fontSize:11.5,fontWeight:'800',textAlign:'center',lineHeight:14},
 match_same:{backgroundColor:C.primaryLight},
 match_off:{backgroundColor:C.successLight},
 match_different:{backgroundColor:C.warning},
 match_missing:{backgroundColor:C.surface},
 match_unknown:{backgroundColor:C.unknown},
 matchText_same:{color:C.primaryDark},
 matchText_off:{color:C.success},
 matchText_different:{color:C.warningText},
 matchText_missing:{color:C.muted},
 matchText_unknown:{color:C.unknownText},

 // Statistics
 mixBar:{flexDirection:'row',gap:2,height:12,borderRadius:6,overflow:'hidden',backgroundColor:C.surface},
 statTile:{width:'48%',backgroundColor:C.surfaceSoft,paddingVertical:11,paddingHorizontal:12,borderRadius:RADIUS.md,borderWidth:1,borderColor:C.border,borderLeftWidth:5,gap:2},

 // Exchanges and finder
 swapRow:{flexDirection:'row',alignItems:'stretch',gap:7},
 swapBox:{gap:6,backgroundColor:C.surfaceSoft,borderRadius:RADIUS.md,borderWidth:1,borderColor:C.border,padding:9},
 swapDate:{fontSize:14},
 swapArrow:{alignSelf:'center',width:32,height:32,borderRadius:16,backgroundColor:C.primaryLight,alignItems:'center',justifyContent:'center'},
 dayGroup:{padding:11,borderRadius:RADIUS.lg,borderWidth:1,borderColor:C.border,backgroundColor:C.surfaceSoft,gap:9},
 memberShift:{width:'31%',gap:3},

 // Activity and custom codes
 activityRow:{alignItems:'flex-start',paddingBottom:11,borderBottomWidth:1,borderColor:C.border},
 defRow:{paddingTop:10,borderTopWidth:1,borderColor:C.border},
});