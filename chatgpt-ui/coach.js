'use strict'
// Only the optional request goes to the language model. Adaptations use private logs locally.
const coachAreas=['Full body','Upper body','Lower body','Core']
const coachGroups={'Upper body':['Chest','Back','Arms','Shoulders'],'Lower body':['Legs','Glutes'],Core:['Core']}
const coachHistory=()=>state.workouts.filter(w=>w.day>=key(-27)&&w.day<=key()&&w.setLog?.length).slice().sort((a,b)=>b.day.localeCompare(a.day))
const coachEffort=w=>w?.setLog?.[0]?.effort
function coachMode(){return readiness().pace}
function coachToday(){
 const r=readiness(),saved=prefs().coachDefaults||{}
 const today={...weekDefaults(),...saved,area:r.area||saved.area||'Full body',pace:r.pace}
 if(r.area&&!['Build strength','Build muscle'].includes(today.focus))today.focus='Build strength'
 return today
}
function coachProgress(move,logs,index){
 const matches=logs.filter(w=>w.setLog.some(r=>r.exercise===move.name&&r.reps))
 const last=matches[0]
 if(!last||pgTimed(move.name)||index>0)return
 const effort=coachEffort(last)
 const atGoal=w=>w.setLog.filter(r=>r.exercise===move.name&&r.reps>=move.amount).length>=move.sets
 if(effort==='Hard'){
  move.sets=Math.max(1,move.sets-1)
  move.amount=Math.max(4,move.amount-1)
  move.cue='A lighter target after your last hard session.'
 }else if(effort==='Easy'&&matches[1]&&atGoal(last)&&atGoal(matches[1])){
  move.amount++
  move.cue='One extra rep to try. You reached the previous target twice and rated the latest session easy.'
 }else if(effort==='Steady')move.cue='Repeat your previous pace and check your form.'
}
function catchUpWeek(w){
 const days=structuredClone(w.days),busy=new Set(days.map(d=>d.date))
 const missed=days.filter(d=>!d.completed&&d.date<key()).sort((a,b)=>a.date.localeCompare(b.date))
 const moved=[]
 for(const d of missed){
  for(let i=0;i<7&&key(i)<=w.end;i++){
   if(busy.has(key(i)))continue
   if(pgCategory(d)!=='Mobility'&&(days.some(x=>[key(i-1),key(i+1)].includes(x.date)&&pgCategory(x)!=='Mobility')||
    state.workouts.some(x=>[key(i-1),key(i)].includes(x.day)&&!['Recovery','Mobility'].includes(x.category))))continue
   moved.push({title:d.title,from:d.date,to:key(i)})
   busy.add(key(i));d.date=key(i);break
  }
 }
 return {days,moved,left:missed.length-moved.length}
}
function coachCatch(apply){
 const w=state.trainingWeek
 if(!w||state.session)return toast('Finish your current workout first')
 const {days,moved,left}=catchUpWeek(w)
 if(apply&&moved.length){w.days=days;save();render();return showWeek()}
 dialog('Catch up',note('Completed sessions stay in place. We leave a day between harder workouts.')+
 moved.map(m=>'<div class="dishOption"><b>'+E(m.title)+'</b><small>'+pretty(m.from)+' → '+pretty(m.to)+'</small></div>').join('')+
 (left?note(labelCount(left,'session')+' won’t fit this week. Leave missed sessions behind or start a new week.'):'')+
 (moved.length?btn('coachApply','Move '+labelCount(moved.length,'session'),'primary wide orange'):btn('weekPlanEdit','Plan another week','primary wide'))+btn('weekPlanView','Keep schedule','wide text'))
}
let coachDraft
function coachTile(){
 const last=coachHistory()[0],d=state.trainingWeek?.days.find(d=>!d.completed&&d.date===key())
 const title=state.session?'Resume training':d?'Adjust today’s session':'Today’s coach'
 return btn(state.session?'resumeSession':'coachStart',I('Sparkle',20)+'<span><b>'+title+'</b><small>'+E(last?last.title+' · '+pretty(last.day)+(coachEffort(last)?' · '+coachEffort(last):''):'Tell your coach how much time you have')+'</small></span>'+I('ChevronRight',17),'coachLine')
}
function coachForm(s=coachToday(),msg='',ask=''){
 const last=coachHistory()[0],light=(s.pace||coachMode())==='Light'
 dialog('Today’s coach',`<form id="coachForm">
 <div class="between">${pgTag(E(s.level))}${btn('coachReview',I('TrendingUp',15)+' Weekly check-in','text')}</div>
 ${btn('rcReview',I('HeartPulse',15)+'Daily readiness · '+readiness().title,'text wide')}
 ${btn('jrAsk',I('MessageCircle',16)+' Ask coach','pill wide')}
 ${note(last?'Last tracked session · '+E(last.title)+' on '+pretty(last.day)+(light?'. A lighter session is selected.':''):'Start with a session built around your goal, time and available equipment.')}
 <div class="weekAssist"><label>What would fit today?<input id="coachAsk" maxlength="240" placeholder="20 minutes at home, upper body" value="${E(ask)}"></label>
 <small>${coachOnline()?'Only your words are sent for interpretation by Gym Up and Gemini. Leave out personal details.':'Uses on-device suggestions.'}</small>
 ${btn('coachAsk',I('Sparkle',16)+'Suggest settings','pill wide')}${msg?'<p role="status">'+E(msg)+'</p>':''}</div>
 <div class="fields">${input('Minutes','minutes',s.minutes,'type="number" min="10" max="60" required')}${choose('kit','Equipment',weekKits,s.kit)}</div>
 ${choose('focus','Goal',focuses.map(x=>x[0]),s.focus)}
 <div class="fields">${choose('area','Strength emphasis',coachAreas,s.area||'Full body')}${choose('pace','Effort',['Light','Steady','Recovery'],s.pace||coachMode())}</div>
 ${note('Recovery selects a mobility session. This preview leaves your saved week unchanged.')}
 <label class="jrCheck"><input type="checkbox" name="remember">Remember time, equipment and focus here</label>
 ${submit('Build my session')}</form>`)
}
const coachOnline=()=>hub.signed&&!mobileDisconnected()&&!profileOptions().localAI
async function coachAsk(){
 const field=$('#coachAsk'),text=field.value.trim()
 if(!text)return field.focus()
 const old=Object.fromEntries(new FormData(field.form))
 if(/how am i doing|my progress|weekly (review|summary)|check.in/i.test(text))return coachReview()
 if(/missed|reschedule/i.test(text)&&state.trainingWeek?.days.some(d=>d.date<key()&&!d.completed))return coachCatch(false)
 let patch={}
 if(coachOnline()){
  try{
   const r=await gymFetch('/api/update',{method:'POST',headers:{'Content-Type':'application/json','x-gym-up':'1',Accept:'application/json','X-Gym-Profile':scope},body:JSON.stringify({op:'workout_preferences',request:text})})
   if(r.ok)patch=(await r.json()).preferences||{}
  }catch{}
 }
 if(!field.isConnected||field.value.trim()!==text)return
 const local=quickWeek(text),t=text.toLowerCase()
 if(/upper body|arms|back and chest/.test(t))local.area='Upper body'
 if(/lower body|legs|glutes/.test(t))local.area='Lower body'
 if(/\bcore\b/.test(t))local.area='Core'
 if(/light|gentle|easy|tired/.test(t))local.pace='Light'
 if(/recovery|stretch/.test(t))local.pace='Recovery'
 const combined={...patch,...local};delete combined.intent
 if(combined.place&&combined.place!=='Gym'&&!combined.kit)combined.kit='Bodyweight'
 if(combined.area&&!combined.focus)combined.focus='Build strength'
 coachForm({...weekDefaults(),...old,...combined},Object.keys(combined).length?(Object.keys(patch).length?'Gemini + local':'On-device')+' suggestions · Check your settings.':'No matching settings. Adjust below.',text)
}
function coachBuild(s){
 if(s.remember){
  state.personal={...prefs(),coachDefaults:{minutes:Number(s.minutes),kit:s.kit,focus:s.focus,area:s.area}}
  delete s.remember;save();render()
 }
 const settings={...weekDefaults(),...s,minutes:Number(s.minutes),days:[weekDay(0)],place:s.kit==='Gym'?'Gym':'Home'}
 if(settings.pace==='Recovery')settings.focus='Improve mobility'
 if(settings.area!=='Full body'&&['General fitness','Stay consistent'].includes(settings.focus))settings.focus='Build strength'
 const day=buildWeek(settings).days[0]
 coachDraft={s:settings,day}
 coachShow()
}
function coachShow(){
 const {s,day}=coachDraft
 const groups=[...new Set(day.moves.map(m=>pgMove(m.name).muscle))]
 const planned=state.trainingWeek?.days.find(d=>!d.completed&&d.date===key())
 dialog('Session preview',`<div class="weekSheet">
 ${pgTag(day.mins+' min'+(day.mins<+s.minutes?' of '+s.minutes+' available':'')+' · '+E(s.kit)+' · '+E(s.pace))}<h3>${E(day.title)}</h3>
 ${note(E(day.reason))}
 <div class="coachTags">${groups.map(x=>'<span>'+E(x)+'</span>').join('')}</div>
 ${day.moves.map((m,i)=>'<div class="gMove">'+btn('coachFilm:'+i,demoThumb(m.name)+'<span><b>'+E(m.name)+'</b><small>'+pgDose(m)+(m.rest?' · '+m.rest+'s rest':'')+'</small><small>'+E(m.cue||'')+'</small></span>','movement filmRow')+btn('guideSwap:'+i,'Swap','text','Swap '+E(m.name))+'</div>').join('')}
 ${planned?note('Scheduled today · '+E(planned.title)+'. Replace it for this workout or train separately.')+btn('coachReplace','Start instead of scheduled session','primary wide orange'):''}
 ${btn('coachGo',planned?'Train separately':'Start workout',planned?'pill wide':'primary wide orange')}
 ${jThread.length?btn('guideResume','Back to conversation','text wide'):''}
 ${btn('coachEdit','Adjust session','text wide')}</div>`)
}
function coachAction(a,arg){
 if(a==='coachCatch'||a==='coachApply')return coachCatch(a==='coachApply')
 if(a==='coachReview')return coachReview()
 if(a==='coachStart')return state.session?action('resumeSession'):coachForm()
 if(a==='coachAsk')return task(coachAsk)
 if(!coachDraft)return
 if(a==='coachEdit')return coachForm(coachDraft.s)
 if(a==='coachFilm')return showFilm(coachDraft.day.moves[+arg].name,'coachShow')
 if(a==='coachShow')return coachShow()
 if(state.session)return action('resumeSession')
 const {day,s}=coachDraft,w=state.trainingWeek
 const session={plan:-1,dayPlan:structuredClone(day),kit:s.kit,start:Date.now(),time:0,done:[],coached:true}
 if(a==='coachReplace'){
  const i=w?.days.findIndex(d=>!d.completed&&d.date===key())??-1
  if(i<0)return toast('Reopen your schedule first')
  session.weekId=w.id;session.weekIndex=i
 }
 state.session=session;save();render();routine(-1,true)
}

function coachReview(){
 const logs=recentTraining(),previous=state.workouts.filter(w=>w.day>=key(-13)&&w.day<key(-6))
 const minutes=xs=>xs.reduce((n,w)=>n+Number(w.mins),0)
 const trend=minutes(logs)-minutes(previous)
 const counts={}
 for(const w of logs)for(const row of w.setLog||[]){
  const group=pgMove(row.exercise)?.muscle
  if(group)counts[group]=(counts[group]||0)+1
 }
 const areas=Object.entries(counts).sort((a,b)=>b[1]-a[1])
 const w=state.trainingWeek,missed=w?.days.some(d=>!d.completed&&d.date<key())
 const last=coachHistory()[0]
 const next=mobileCheck()?'Today’s check-in and recent training suggest '+coachMode().toLowerCase()+' effort. You can change this before starting.':coachMode()==='Light'?'Today’s readiness suggests a lighter option.':
  coachMode()==='Recovery'?'Your next suggestion starts with mobility.':
  missed?'You have an unfinished session from an earlier day. Check where it could fit before adding more.':
  !logs.length?'Try a short session at a time that works for you. Rate the effort afterwards to guide your next plan.':
  areas.length?areas[0][0]+' got the most work. Your next full-body suggestion gives less-trained groups priority.':'Track individual sets for a breakdown by muscle group.'
 dialog('Training check-in',`<div class="weekSheet">${pgTag('Last 7 days')}<h3>${labelCount(logs.length,'session')} · ${minutes(logs)} min</h3>
 <small>${previous.length?(trend>0?'+':'')+trend+' min vs the preceding week':'Log another week for a comparison'}</small>
 ${guideStats()}
 ${note(E(next))}
 ${note(E(jMeals(jRange(state.meals,key(-6)))))}
 ${w&&!state.session?btn('guideWeek','Adapt my week','pill wide'):''}
 ${areas.length?'<h3>Completed sets</h3>'+areas.map(([name,n])=>'<div class="coachBar"><b>'+E(name)+'</b><span><i style="width:'+100*n/areas[0][1]+'%"></i></span>'+n+'</div>').join(''):''}
 ${last?note('Latest tracked session · '+pretty(last.day)+' · '+E(last.title)+(coachEffort(last)?' · '+E(coachEffort(last)):'')):''}
 ${missed&&!state.session?btn('coachCatch','Review missed sessions','pill wide'):''}
 ${btn('coachStart',state.session?'Resume workout':'Plan a session','primary orange wide')}
 ${btn('weekPlanEdit','Build my week','text wide')}</div>`)
}
