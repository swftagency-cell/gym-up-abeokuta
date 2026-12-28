'use strict'
const weekKits=['Bodyweight','Chair','Dumbbells','Gym'],weekNames=['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
const weekAllowed=(m,kit)=>kit==='Gym'||m.kit==='Bodyweight'||m.kit===kit
const weekDay=n=>(date(n).getDay()+6)%7
let weekDraft=null
function weekDefaults(){
 const last=state.trainingWeek?.settings
 if(last)return {...structuredClone(last),level:prefs().experience,focus:prefs().focus}
 const count=Math.min(7,Math.max(1,+state.goal||3))
 return {focus:prefs().focus,level:prefs().experience,place:state.place||'Home',kit:state.place==='Gym'?'Gym':'Bodyweight',
  minutes:[15,20,30,45,40][Math.max(0,levels.findIndex(x=>x[0]===prefs().experience))],days:Array.from({length:count},(_,i)=>weekDay(Math.floor(i*7/count)))}
}
function recentTraining(){
 return state.workouts.filter(x=>x.day>=key(-6)&&x.day<=key())
}
function buildWeek(settings){
 const {minutes,focus,level,kit,days,place}=settings
 const freq={},recent=recentTraining(),history=coachHistory()
 const emphasis=coachGroups[settings.area]
 const light=settings.pace==='Light'||(!settings.pace&&coachMode()==='Light')
 for(const w of recent)for(const r of w.setLog||[]){
  const group=pgMove(r.exercise)?.muscle
  if(group)freq[group]=(freq[group]||0)+1
 }
 const skill=Math.max(0,levels.findIndex(x=>x[0]===level))
 const novice=skill<2,intense=focus===focuses[0][0],muscle=focus===focuses[1][0]
 let lastHard=-2,ordinal=0
 const sessions=[]
 for(let n=0;n<7;n++){
  if(!days.includes(weekDay(n)))continue
  const reset=focus===focuses[4][0]||lastHard===n-1||(!settings.pace&&n===0&&recent.some(w=>w.day===key()&&w.setLog?.length&&!['Mobility','Recovery'].includes(w.category)))
  const run=!reset&&(focus===focuses[2][0]||(!intense&&!muscle&&(ordinal%3===1||place==='Outdoors'&&ordinal%2===0)))
  const moves=[]
  let title,mins=minutes,reason
  if(reset){
   title='Mobility flow';mins=Math.min(15,minutes)
   reason=focus===focuses[4][0]?'Work through a comfortable range of motion.':'A lighter day between training sessions.'
   for(const name of plans[4][5])moves.push({...pgDefaultMove(name),amount:Math.floor(mins*6)-10,sets:2,rest:10})
  }else if(run){
   const easy=novice||light&&ordinal===0
   title=easy?'Brisk walk':skill===4?'Race rhythm':'Walk & run'
   reason=place==='Home'?'Choose a clear walking space or treadmill.':'Start and finish with a relaxed walk.'
   const names=easy?['Warm-up walk','Brisk walk','Cool-down walk']:plans[2][5]
   const bookend=Math.min(5,Math.floor(mins/4))
   names.forEach((name,i)=>moves.push({...pgDefaultMove(name),amount:(i===0||i===names.length-1?bookend*60:(minutes-2*bookend)*60/(names.length-2)),rest:0}))
  }else{
   const available=exercises.filter(m=>!pgTimed(m.name)&&weekAllowed(m,kit)&&!(novice&&['Push-up','Bench press'].includes(m.name)))
   const priority=available.filter(x=>emphasis?.includes(x.muscle))
   const pool=priority.length?priority:available
   const round=ordinal%2
   const pick=(muscles,exclude=[])=>pool.filter(m=>muscles.includes(m.muscle)&&!exclude.includes(m.name))
   const lower=pick(['Legs','Glutes'],['Calf raise','Standing calf raise']),upper=pick(['Back','Chest','Shoulders'])
   const core=pick(['Core','Glutes']),accessories=pick(['Legs','Arms'])
   const groups=round?[upper,lower,accessories,core,pool]:[lower,upper,core,accessories,pool]
   const rest=intense?90:skill===4?75:60, seconds=rest+45
   const total=Math.min([6,10,16,21,20][skill],Math.floor((minutes*60-60)/seconds))
   const count=Math.min([3,4,5,6,5][skill],Math.min(pool.length,Math.max(3,Math.ceil(total/(novice?2:3)))))
   const used=new Set(),chosen=new Set()
   for(let i=0;i<count;i++){
    const choices=(groups[i]||pool).filter(x=>!used.has(x.name))
    const score=x=>(skill===0&&x.kit!=='Bodyweight'?12:0)+(chosen.has(x.muscle)?50:0)+(freq[x.muscle]||0)+(x.kit===kit?0:2)+((x.id+ordinal*7)%pool.length)/pool.length
    const m=(choices.length?choices:pool.filter(x=>!used.has(x.name))).sort((a,b)=>score(a)-score(b))[0]
    if(!m)break
    chosen.add(m.muscle);used.add(m.name)
    const sets=Math.min(novice?2:4,Math.floor(total/count)+(i<total%count?1:0))
    moves.push({...pgDefaultMove(m.name),sets,rest,amount:intense?6:muscle?10:novice?8:12})
    const move=moves.at(-1)
    coachProgress(move,history,ordinal)
    if(light&&ordinal===0){
     move.sets=Math.max(1,Math.ceil(sets/2))
     move.amount=Math.min(move.amount,intense?5:8)
     move.cue='Lighter session · fewer sets and comfortable reps.'
    }
    freq[m.muscle]=(freq[m.muscle]||0)+move.sets
   }
   title=(intense?'Strength':muscle?'Muscle building':'Full body')+' · '+(round?'B':'A')
   if(priority.length)title=settings.area+' · '+(intense?'Strength':muscle?'Muscle building':'Basics')
   mins=Math.min(minutes,Math.ceil((moves.reduce((n,x)=>n+x.sets,0)*seconds+60)/60))
   reason=(recent.some(w=>w.setLog?.length)?'Balances muscle groups against the last seven days. ':'')+'Start gently and choose a comfortable load.'
  }
  if(!reset){
   if(light&&ordinal===0)reason='Lighter first session. '+reason
   lastHard=n;ordinal++
  }
  reason=['Watch each demonstration before your first set. ','Use the form cues and adjust each set. ','Compare with your previous session. ','Adapt the sets to your current training block. ','Fit this session around your event schedule. '][skill]+reason
  sessions.push({title,mins,moves,reason,date:key(n)})
 }
 return {id:crypto.randomUUID(),start:key(),end:key(6),settings,days:sessions}
}
function nextWeekSession(w){
 const next=w.days.filter(d=>!d.completed).sort((a,b)=>a.date.localeCompare(b.date))
 return next.find(d=>d.date>=key())||next[0]
}
function plannerTile(){
 const w=state.trainingWeek,d=w&&nextWeekSession(w)
 return btn(w?'weekPlanView':'weekPlanEdit',photo(d?pgCategory(d)==='Cardio'?'run':pgCategory(d)==='Mobility'?'flex':'upper':'warm')+
 '<span><small>'+(w?E(w.settings.focus)+' · '+w.days.filter(x=>x.completed).length+'/'+w.days.length+' complete':'Personal training')+'</small><strong>'+(w?'My week':'Plan my week')+'</strong><small>'+
 (w?d?pretty(d.date)+' · '+E(d.title)+' · '+d.mins+' min':'Week complete':'Built around your time, goals and equipment')+'</small></span>'+I('ChevronRight'),'weekBanner')
}
function planToday(){
 const w=state.trainingWeek,active=state.session
 if(active?.programmeId)return ''
 if(!active&&!w)return ''
 const days=w?.days||[],next=w&&nextWeekSession(w)
 const done=days.filter(d=>d.completed).length,total=days.length
 const title=active?sessionTitle(active):next?next.title:'Week complete'
 const label=active?'Workout in progress':next?next.date===key()?'Today’s plan':next.date<key()?'Earlier this week':'Up next':'My week'
 const subtitle=active?'Resume from your last set':next?pretty(next.date)+' · '+next.mins+' min · '+done+'/'+total+' done':done+' sessions logged'
 const percent=total?Math.round(done/total*100):0
 return btn(active?'resumeSession':next?'weekPlanDay:'+days.indexOf(next):'weekPlanView',
 '<span class="dayDial" style="--done:'+percent+'%">'+I(active?'Play':next?'CalendarDays':'Check',19)+'</span><span><small>'+label+'</small><b>'+E(title)+'</b><small>'+E(subtitle)+'</small></span>'+I('ChevronRight',17),'dayFocus')
}
function editWeek(s=weekDefaults(),status='',request=''){
 dialog('Plan my week',`<form id="weekSettings">
 <div class="weekAssist"><label>Describe your schedule<input id="weekAsk" value="${E(request)}" maxlength="240" placeholder="Mon, Wed, Fri · 25 min · dumbbells"></label>
 <small>${hub.signed&&!mobileDisconnected()&&!profileOptions().localAI?'Only this description goes to Gym Up and may be shared with Gemini. Leave out personal details.':'Try days, minutes and equipment. Suggestions run on this device.'}</small>
 ${btn('weekPlanAsk',I('Sparkle',16)+'Suggest settings','pill wide')}${status?'<p role="status">'+E(status)+'</p>':''}</div>
 ${choose('focus','Goal',focuses.map(x=>x[0]),s.focus)}
 ${choose('level','Experience',levels.map(x=>x[0]),s.level)}
 <div class="fields">${choose('place','Where',venues.map(x=>x[0]),s.place)}${choose('kit','Equipment',weekKits,s.kit)}</div>
 ${input('Time available (minutes)','minutes',s.minutes,'required min="10" max="60" type="number"')}
 <fieldset class="weekPick"><legend>Training days</legend>${weekNames.map((day,i)=>`<label><input name="days" type="checkbox" value="${i}" ${s.days.includes(i)?'checked':''}><span>${day}</span></label>`).join('')}</fieldset>
 ${submit('Preview my week')}</form>`)
}
function weekValues(){
 const form=$('#weekSettings')
 const {focus,level,minutes,kit,place}=Object.fromEntries(new FormData(form))
 return {focus,level,minutes:+minutes,kit,place,days:new FormData(form).getAll('days').map(Number)}
}
function quickWeek(text){
 const t=text.toLowerCase(),out={}
 const n=t.match(/\b(\d{2})\s*(?:min|m\b)/)
 if(n&&+n[1]>=10&&+n[1]<=60)out.minutes=+n[1]
 const days=weekNames.flatMap((d,i)=>new RegExp('\\b'+d.toLowerCase()+'[a-z]*\\b').test(t)?[i]:[])
 if(days.length)out.days=days
 if(/no equipment|body\s?weight/.test(t))out.kit='Bodyweight'
 else if(/dumbbell/.test(t))out.kit='Dumbbells'
 else if(/chair/.test(t))out.kit='Chair'
 else if(/gym/.test(t))out.kit='Gym'
 if(/home/.test(t))out.place='Home'
 else if(/outdoor/.test(t))out.place='Outdoors'
 else if(out.kit==='Gym')out.place='Gym'
 const focus=['strength','muscle','endurance|cardio','consisten','mobility','general'].findIndex(re=>new RegExp(re).test(t))
 if(focus>=0)out.focus=focuses[focus][0]
 return out
}
async function weekSuggest(){
 const field=$('#weekAsk'),request=field.value.trim()
 if(!request)return field.focus()
 const old=weekValues()
 let patch
 if(hub.signed&&!mobileDisconnected()&&!profileOptions().localAI){
  const response=await gymFetch('/api/update',{method:'POST',headers:{'Content-Type':'application/json','x-gym-up':'1','Accept':'application/json','X-Gym-Profile':scope},body:JSON.stringify({op:'workout_preferences',request})}).catch(()=>null)
  if(response?.ok)patch=(await response.json()).preferences
 }
 if(!field.isConnected||!modal.open||field.value.trim()!==request)return
 const gemini=!!Object.keys(patch||{}).length
 patch={...patch,...quickWeek(request)}
 delete patch.area;delete patch.pace;delete patch.intent
 if(patch.place&&patch.place!=='Gym'&&!patch.kit&&old.kit==='Gym')patch.kit='Bodyweight'
 editWeek({...old,...patch},Object.keys(patch).length?(gemini?'Gemini':'On-device')+' suggestions · Review the settings below.':'No matching settings. Choose them below.',request)
}
function previewWeek(){
 const s=weekValues()
 if(!s.days.length)return toast('Select at least one training day')
 weekDraft=buildWeek(s);showWeek(true)
}
function showWeek(preview=false){
 const w=preview?weekDraft:state.trainingWeek,s=w.settings,r=recentTraining()
 const list=w.days.map((d,i)=>({...d,i})).sort((a,b)=>a.date.localeCompare(b.date))
 dialog(preview?'Your preview':'My week',`<div class="weekSheet">
 ${!preview?mobilePackButton('week',w.id):''}
 ${pgTag(pretty(w.start)+' – '+pretty(w.end))}<h3>${E(s.focus)}</h3>
 <small>${E(s.level)} · ${E(s.place)} · ${E(s.kit)}</small>
 <div class="weekRail">${Array.from({length:7},(_,i)=>{
 const dt=new Date(w.start+'T12:00:00');dt.setDate(dt.getDate()+i)
 const d=list.find(x=>x.date===dt.toLocaleDateString('sv-SE'))
 return '<span class="'+(d?.completed?'complete':d?'booked':'')+'">'+weekNames[(dt.getDay()+6)%7]+'<b>'+(d?.completed?'✓':dt.getDate())+'</b></span>'
 }).join('')}</div>
 ${!preview&&!state.session&&list.some(x=>!x.completed&&x.date>=key())?btn('guideWeek',I('Sparkle',15)+' Adapt my week','pill wide'):''}
 ${!preview&&list.some(d=>!d.completed&&d.date<key())?btn('coachCatch',I('CalendarDays',16)+'Reschedule missed sessions','pill wide'):''}
 ${list.map(d=>btn('weekPlanDay:'+d.i,'<span><b>'+E(d.title)+'</b><small>'+pretty(d.date)+' · '+d.mins+' min · '+d.moves.length+' exercises'+(d.completed?' · Done':'')+'</small></span>'+I(d.completed?'Check':'ChevronRight',18),'dishOption')).join('')}
 ${note('Last 7 days · '+r.length+' sessions · '+r.reduce((sum,x)=>sum+Number(x.mins),0)+' min logged')}
 ${preview?note((hub.signed?'Saved to your account.':'Saved on this device.')+(state.trainingWeek?' This replaces your schedule. Logged workouts stay in your history.':''))+btn('weekPlanSave','Use this plan','primary wide orange'):''}
 ${btn('weekPlanEdit',preview?'Adjust settings':'Plan another week','pill wide')}</div>`)
}
function weekDetail(i){
 const w=weekDraft||state.trainingWeek,d=w.days[i]
 const active=state.session
 dialog(E(d.title),btn('weekPlanView',I('ChevronLeft',16)+'My week','text')+note(pretty(d.date)+' · '+d.mins+' min · '+E(w.settings.kit))+note(E(d.reason))+(!weekDraft&&!d.completed&&d.date===key()?btn('coachStart','Adjust today’s session','pill wide'):'')+
 d.moves.map((m,j)=>{
 const last=priorRows(m.name).at(-1)
 return btn('weekPlanFilm:'+i+'.'+j,demoThumb(m.name)+'<span><b>'+E(m.name)+'</b><small>'+pgDose(m)+(m.rest?' · '+m.rest+'s rest':'')+'</small>'+(last?'<small>Last set · '+E(setValue(last))+'</small>':'')+'</span>','movement filmRow')
 }).join('')+(weekDraft||d.completed?btn('weekPlanView',weekDraft?'Back to preview':'Completed · My week','pill wide'):
 btn('weekPlanGo:'+i,active?'Resume active workout':'Start workout','primary wide orange')+
 (w.end<key()?'':'<div class="weekMove">'+input('Move session to','moveDay',d.date,'id="moveDay" type="date" min="'+key()+'" max="'+w.end+'"')+btn('weekPlanMove:'+i,'Move','pill')+'</div>')))
}
function plannerAction(a,arg){
 const i=Number(arg),w=state.trainingWeek
 if(a==='weekPlanEdit')return editWeek(weekDraft?.settings)
 if(a==='weekPlanAsk')return task(weekSuggest)
 if(a==='weekPlanView')return showWeek(!!weekDraft)
 if(a==='weekPlanSave'){if(state.session?.weekId)return toast('Finish your active session first');state.trainingWeek=weekDraft;weekDraft=null;save();render();return showWeek()}
 if(a==='weekPlanDay')return weekDetail(i)
 if(a==='weekPlanFilm'){
  const [index,j]=arg.split('.')
  return showFilm((weekDraft||w).days[index].moves[j].name,'weekPlanDay:'+index)
 }
 if(!w||weekDraft)return
 const d=w.days[i]
 if(a==='weekPlanMove'){
  const value=$('#moveDay').value
  if(!value||value<key()||value>w.end)return toast('Choose a remaining day in this plan')
  if(w.days.some(x=>x!==d&&x.date===value))return toast('Another session is scheduled that day')
  d.date=value
  save();render();return showWeek()
 }
 if(a==='weekPlanGo'){
  if(state.session)return action('resumeSession')
  state.session={plan:-1,dayPlan:structuredClone(d),kit:w.settings.kit,weekId:w.id,weekIndex:i,start:Date.now(),time:0,done:[]}
  save();render();routine(-1,true)
 }
}
document.addEventListener('change',({target:t})=>{
 if(t.form?.id!=='weekSettings'||t.name!=='place')return
 const kit=t.form.elements.kit
 if(t.value!=='Gym'&&kit.value==='Gym')kit.value='Bodyweight'
})
modal.addEventListener('close',()=>{if(modal.open)return;weekDraft=null;plateDraft=null;cloudPhoto=false;plateHint=''})
