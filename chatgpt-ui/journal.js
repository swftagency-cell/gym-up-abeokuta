'use strict'
// Calendar days are local, matching the dates on workout and meal logs.
const jRange=(list,from,to=key())=>list.filter(x=>x.day>=from&&x.day<=to)
const jWeeks=()=>jRange(state.workouts,key(-6))
const jGoal=()=>prefs().dailyMinutes||weekDefaults().minutes
const jVolume=rows=>rows.reduce((n,x)=>n+(Number(x.kg)||0)*(Number(x.reps)||0),0)
const jWeight=n=>val(inUnit(n)||0)+' '+prefs().unit
const jGroup=x=>{
 const m=pgMove(x.exercise)?.muscle
 return m==='Legs'?(/ankle|calf/i.test(x.exercise)?'Calves':'Thighs'):m
}
function jStats(logs){
 const counts={},best=new Map(),sets=[]
 for(const w of logs)for(const x of w.setLog||[]){
  const g=jGroup(x)
  if(zones.includes(g))counts[g]=(counts[g]||0)+1
  sets.push({...x,day:w.day})
  if(!x.reps)continue
  const old=best.get(x.exercise),kg=Number(x.kg)||0
  if(!old||kg>old.kg||kg===old.kg&&x.reps>old.reps)best.set(x.exercise,{...x,kg,day:w.day})
 }
 return {sets,counts,best,volume:jVolume(sets),mins:sum(logs,'mins'),days:new Set(logs.map(w=>w.day)).size}
}
function jBrief(){
 const week=jWeeks(),today=jRange(week,key()),mins=sum(today,'mins'),goal=jGoal()
 const planned=state.trainingWeek?.days.findIndex(d=>!d.completed&&d.date===key())??-1
 const meals=todayMeals(),rem=state.cal-sum(meals,'kcal')
 let title,sub,act
 if(state.session){
  title='Resume '+sessionTitle(state.session);sub='Pick up from your last set';act='resumeSession'
 }else if(planned>=0){
  const d=state.trainingWeek.days[planned]
  title=d.title;sub='Scheduled today · '+d.mins+' min';act='jrPlan:'+planned
 }else if(today.length){
  title=mins>=goal?'Daily goal reached':'Training logged'
  sub='Review your week and plan your next session';act='coachReview'
 }else if(state.trainingWeek&&state.trainingWeek.end>=key()){
  title='Room to recover';sub='No session due today · View your week';act='weekPlanView'
 }else{
  const s={...weekDefaults(),...prefs().coachDefaults},light=coachMode()==='Light'
  title=light||coachMode()==='Recovery'?readiness().title:s.focus
  sub=s.minutes+' min available · '+s.kit+' · Preview';act='jrPreview'
 }
 const dots=Array.from({length:7},(_,i)=>`<span class="${week.some(w=>w.day===key(i-6))?'hit':''}">${date(i-6).toLocaleDateString('en',{weekday:'narrow'})}</span>`).join('')
 return `<section class="jrBrief">
 ${btn('jrGoal',`<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/><circle class="jrArc" cx="50" cy="50" r="44" pathLength="100" stroke-dasharray="${Math.min(100,mins/goal*100)} 100"/></svg><span><strong>${mins}</strong><small>/ ${goal} min</small></span>`,'jrDial','Training today '+mins+' of '+goal+' minutes. Edit target')}
 <div class="jrCopy"><small>DAILY BRIEF</small>${btn(act,E(title)+I('ChevronRight',18),'jrTitle')}<span>${E(sub)}</span></div>
 <div class="jrWeek"><div>${dots}</div><small>${week.length} / ${state.goal} sessions · Last 7 days</small></div>
 ${btn('jrAsk',I('Sparkle',17)+'Ask coach','jrAsk')}
 ${btn('nav:Nutrition',`<b>${val(Math.abs(Math.round(rem)))} kcal ${rem>=0?'left':'over'}</b><span>${['p','c','f'].map((k,i)=>Math.max(0,Math.round(prefs()[k]-sum(meals,k)))+'g '+['protein','carbs','fat'][i]).join(' · ')} left</span>`,'jrMacros')}
 </section>`
}
function jPanel(){
 const logs=jWeeks(),s=jStats(logs),days=Object.keys(prefs().tape||{}).length
 return `<section class="card jrPanel"><div class="between"><h2>Training journal</h2>${btn('jrAsk',I('Sparkle',16)+'Ask coach','pill')}</div>
 <div class="jrLinks">${[
 ['jrStrength','Dumbbell','Strength',s.volume?jWeight(s.volume)+' lifted · 7 days':'Records & volume'],
 ['jrMap','Target','Muscle map',s.sets.length+' sets · 7 days'],
 ['jrBody','ChartSpline','Measurements',days?labelCount(days,'check-in'):'Track in cm'],
 ['jrPhotos','Camera','Progress photos','Private comparison'],
 ['jrReport','CalendarDays','Monthly report','View & share'],
 ['jrWins','Trophy','Milestones',labelCount(state.workouts.length,'session')]
 ].map(([a,i,t,v])=>btn(a,I(i,20)+'<span><b>'+t+'</b><small>'+v+'</small></span>','jrLink')).join('')}</div></section>`
}
const jRow=(a,b)=>'<div class="jrRow"><span>'+a+'</span><b>'+b+'</b></div>'
const jTab=(a,n,t,current)=>btn(a+':'+n,t,current===n?'picked':'')
function jStrength(){
 const s=jStats(jRange(state.workouts,'0000')),w=jStats(jWeeks()),prev=jStats(jRange(state.workouts,key(-13),key(-7)))
 dialog('Strength',jRow('Volume · Last 7 days',jWeight(w.volume))+jRow('Previous 7 days',jWeight(prev.volume))+
 note('Volume counts reps × recorded load. Best sets show the heaviest load, then the most reps at that load.')+
 '<h3>Personal records</h3>'+([...s.best.values()].map((x,i)=>btn('jrLift:'+i,'<span><b>'+E(x.exercise)+'</b><small>'+pretty(x.day)+'</small></span><b>'+setValue(x)+'</b>','dishOption')).join('')||note('Finish a rep-based set in Train to see your first record.'))+btn('nav:Workouts','Open Train','pill wide'))
}
function jLift(i){
 const s=jStats(jRange(state.workouts,'0000')),record=[...s.best.values()][i]
 if(!record)return jStrength()
 const rows=s.sets.filter(x=>x.exercise===record.exercise&&x.reps)
 const dates=[...new Set(rows.map(x=>x.day))].sort().reverse()
 const totals=dates.map(d=>{const sets=rows.filter(x=>x.day===d);return s.best.get(record.exercise).kg?jVolume(sets):sum(sets,'reps')})
 dialog(E(record.exercise),btn('jrStrength','‹ Personal records','text')+jRow('Best set',setValue(record))+
 note(record.kg?'Volume by training day':'Total reps by training day')+dates.map((d,i)=>jRow(pretty(d),record.kg?jWeight(totals[i]):totals[i]+' reps')+bar(totals[i]*100/Math.max(...totals,1))).join(''))
}
let jPeriod=7
function jMap(zone){
 const s=jStats(jRange(state.workouts,key(1-jPeriod))),max=Math.max(...Object.values(s.counts),1)
 const heat=z=>s.counts[z]?'color-mix(in srgb,var(--orange) '+Math.round(30+70*s.counts[z]/max)+'%,var(--raised))':'var(--line)'
 const fig=side=>muscleFigure(side).replace(/data-do="fitZone:(\w+)" class="\w+"/g,(_,z)=>'data-do="jrMap:'+z+'" style="fill:'+heat(z)+';cursor:pointer;'+(zone===z?'stroke:var(--ink);stroke-width:3':'')+'"')
 const moves=[...new Set(s.sets.filter(x=>jGroup(x)===zone).map(x=>x.exercise))]
 dialog('Muscle map','<div class="between"><small>Primary muscle · Sets</small><div class="segments">'+[7,30,90].map(d=>jTab('jrPeriod',d,d+'D',jPeriod)).join('')+'</div></div>'+
 '<div class="figures jrHeat"><div>'+fig(false)+'<small>Front</small></div><div>'+fig(true)+'<small>Back</small></div></div><div class="jrGroups">'+zones.map(z=>btn('jrMap:'+z,z+' <b>'+(s.counts[z]||0)+'</b>',zone===z?'active':'')).join('')+'</div>'+
 (zone?note(moves.length?moves.map(E).join(' · '):'No sets recorded for '+zone.toLowerCase()+'.'):note('Deeper orange means more completed sets. Select a muscle to see exercises.'))+btn('jrAsk','Ask about muscle balance','pill wide','Ask coach'))
}
function jWins(){
 const n=state.workouts.length,w=jWeeks().length,d=streak(),m=sum(state.workouts,'mins')
 dialog('Milestones',[['Sessions logged',n,[1,5,10,25,50,100,250,500]],['Last 7 days',w,[state.goal]],['Current streak',d,[3,7,14,30,60,90]],['Training minutes',m,[60,300,600,1500,3000,6000]]].map(([name,v,tiers])=>{
 const hit=tiers.filter(x=>v>=x).at(-1),next=tiers.find(x=>v<x)||tiers.at(-1)
 return jRow(name,v+' / '+next)+bar(100*v/next)+note(hit?'✓ '+hit+' reached'+(v<next?' · '+(next-v)+' to go':''):'First milestone at '+next)
 }).join('')+btn('pGoals','Edit goals','pill wide'))
}

// Reports are rendered from this allowlist only. Never include a name, image or body metric.
function jMonth(month){
 const logs=state.workouts.filter(w=>w.day.startsWith(month+'-')&&w.day<=key())
 const s=jStats(logs)
 return {month:new Date(month+'-01T12:00:00').toLocaleDateString('en',{month:'long',year:'numeric'}),sessions:logs.length,minutes:s.mins,days:s.days,sets:s.sets.length,volume:jWeight(s.volume)}
}
function jReport(month=key().slice(0,7)){
 const r=jMonth(month),options=[...new Set([key().slice(0,7),...state.workouts.filter(w=>w.day<=key()).map(w=>w.day.slice(0,7))])].sort().reverse()
 dialog('Monthly report',choose('jrMonth','Month',options,month)+
 '<canvas id="jrCanvas" width="960" height="880" role="img" aria-label="'+E(Object.values(r).join(', '))+'"></canvas>'+
 note('Only the figures shown on this card will be shared.')+
 btn('jrDownload',I('Download',16)+'Save image','primary wide')+(navigator.share?btn('jrShare','Share report','pill wide'):''))
 const g=$('#jrCanvas').getContext('2d')
 const text=(t,x,y,size,col='#fff')=>{g.fillStyle=col;g.font='700 '+size+'px Manrope, sans-serif';g.fillText(t,x,y,835)}
 g.fillStyle='#181b19';g.fillRect(0,0,960,880)
 for(let i=0;i<22;i++){
  g.strokeStyle='rgba(255,107,52,'+(.24+i*.026)+')';g.lineWidth=3;g.beginPath();g.moveTo(-20,295+i*6);g.bezierCurveTo(420,485+i*6,620,40+i*11,1010,200+i*9);g.stroke()
 }
 text('GYM UP  /  TRAINING',60,84,29,'#ff8654');text(r.month,56,188,82)
 ;[[r.sessions,'Sessions'],[r.days,'Active days'],[r.minutes,'Minutes'],[r.sets,'Sets'],[r.volume,'Volume lifted']].forEach(([n,t],i)=>{
 const x=60+i%3*298,y=i<3?577:758
 text(n,x,y,typeof n==='string'?52:76);text(t,x,y+45,29,'#c9cbc5')
 })
}
async function jShare(download,canvas=$('#jrCanvas'),period=$('[name=jrMonth]').value){
 const blob=await new Promise(resolve=>canvas.toBlob(resolve))
 if(!blob||!canvas.isConnected)return
 const file=new File([blob],'gym-up-'+period+'.png',{type:'image/png'})
 if(!download&&navigator.canShare?.({files:[file]})){
  try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}
 }
 const link=document.createElement('a')
 link.href=URL.createObjectURL(file);link.download=file.name;link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
const jTape=['Waist','Chest','Hips','Arm','Thigh']
const jDate=d=>input('Date','day',d,'type="date" min="1900-01-01" max="'+key()+'" required')
function jBody(day=key()){
 const tape=prefs().tape||{},row=tape[day]||{},dates=Object.keys(tape).sort().reverse()
 const diff=(d,k)=>{
  const before=tape[dates.find(x=>x<d&&tape[x][k])]?.[k]
  if(!before)return ''
  const delta=Math.round((tape[d][k]-before)*10)/10
  return ' ('+(delta>0?'+':'')+delta+')'
 }
 dialog('Measurements','<form id="jrTape">'+jDate(day)+'<div class="fields jrFields">'+jTape.map(k=>input(k+' (cm)',k,row[k]||'','type="number" min="1" max="400" step=".1" placeholder="—"')).join('')+'</div>'+
 note('On this browser only. Use the same side each time. Clearing site data removes these entries.')+
 submit(tape[day]?'Update measurements':'Save measurements')+'</form>'+
 (tape[day]?btn('jrDelete:'+day,'Delete this entry','text wide'):'')+
 (dates.length?'<h3>History · cm</h3>'+dates.map(d=>btn('jrBody:'+d,'<span><b>'+E(d)+'</b><small>'+jTape.filter(k=>tape[d][k]).map(k=>k+' '+tape[d][k]+diff(d,k)).join(' · ')+'</small></span>'+I('Pencil',16),'dishOption')).join(''):''))
}
function jSaveBody(day,row){
 const tape={...prefs().tape}
 if(row)tape[day]=row
 else delete tape[day]
 const old=state.personal
 state.personal={...prefs(),tape}
 try{save()}catch{state.personal=old;return toast('Storage full. Changes were not saved.')}
 render();jBody(day);toast(row?'Measurements saved':'Entry deleted')
}
// Store resized JPEGs separately from synced logs and JSON exports.
const jVault=()=>deviceKey('private-photos-v1')
function jClearPhotos(){
 if(window.indexedDB)indexedDB.deleteDatabase(jVault())
}
function jStore(op,id,value){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(jVault(),1)
  req.onupgradeneeded=()=>req.result.createObjectStore('images')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('images',op.startsWith('get')?'readonly':'readwrite'),store=tx.objectStore('images')
   const result=op==='put'?store.put(value,id):op==='delete'?store.delete(id):op==='get'?store.get(id):store.getAllKeys()
   tx.oncomplete=()=>resolve(result.result)
   tx.onabort=()=>reject(tx.error)
   db.close()
  }
 })
}
async function jPhotos(a,b){
 if(!hub.signed||scope==='guest'||scope==='signed')return dialog('Progress photos',note('Sign in to keep a separate photo collection on this device.')+btn('uauth','Sign in','primary wide'))
 const ids=(await jStore('getAllKeys')).reverse()
 const picks=ids.length>1?[a||ids.at(-1),b||ids[0]]:ids
 const photos=await Promise.all(picks.map(d=>jStore('get',d)))
 dialog('Progress photos',note('Only on this browser. Anyone using this signed-in profile can view them. Clearing site data deletes them.')+
 (ids.length?'<div class="jrCompare">'+picks.map((d,i)=>'<div>'+choose('jrPhoto'+i,i?'Compare with':'View',ids,d)+'<img alt="Progress '+d+'" src="'+E(photos[i])+'">'+btn('jrRemove:'+d,'Delete','text wide')+'</div>').join('')+'</div>':note('Add a photo, then another on a different date to compare them side by side.'))+
 '<form id="jrImage">'+jDate(key())+'<label>Photo<input type="file" name="photo" accept="image/*" required></label>'+submit('Save on this device')+'</form>')
}
async function jImage(form,f){
 if(!hub.signed||!f.photo?.size)return toast('Choose a photo first')
 if(await jStore('get',f.day))return toast('A photo already exists on this date')
 const img=new Image(),url=URL.createObjectURL(f.photo)
 try{
  img.src=url;await img.decode()
  const canvas=document.createElement('canvas'),scale=Math.min(1,1080/Math.max(img.naturalWidth,img.naturalHeight))
  canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale)
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
  if(!form.isConnected)return
  await jStore('put',f.day,canvas.toDataURL('image/jpeg',.84))
  await jPhotos()
 }catch{toast('Could not save. Try a smaller JPEG or check browser storage.')}
 finally{URL.revokeObjectURL(url)}
}

function jMeals(rows){
 const days=new Set(rows.map(r=>r.day)).size
 return days?days+(days===1?' logged day · ':' logged days · ')+val(Math.round(sum(rows,'kcal')/days))+' kcal and '+val(Math.round(sum(rows,'p')/days))+' g protein per logged day':'No meals recorded'
}
function jPlateau(logs){
 const exercises=new Map()
 for(const w of logs)for(const r of w.setLog||[]){
  if(!r.reps)continue
  const byDay=exercises.get(r.exercise)||new Map()
  const best=byDay.get(w.day)
  if(!best||(+r.kg||0)>(+best.kg||0)||(+r.kg||0)===(+best.kg||0)&&r.reps>best.reps)byDay.set(w.day,r)
  exercises.set(r.exercise,byDay)
 }
 for(const [name,days] of exercises){
  const rows=[...days.keys()].sort().reverse().slice(0,3).map(d=>days.get(d))
  if(rows.length===3&&rows.every(r=>r.reps===rows[0].reps&&(+r.kg||0)===(+rows[0].kg||0)))return name+' had the same best set on three training days ('+setValue(rows[0])+'). Check your form and effort before changing the target.'
 }
 return ''
}
function jIntent(t){
 if(/reschedul|missed|catch up|rearrange/.test(t))return 'schedule'
 if(/swap|substitut|alternative|replace/.test(t))return 'swap'
 if(/suggest.*(food|meal)|what.*eat|meal idea|nigerian|breakfast|lunch|dinner/.test(t))return 'meal'
 if(/food|nutrition|calorie|protein|meal|diet/.test(t))return 'nutrition'
 if(/neglect|muscle balance|imbalance|muscle group|muscle map|undertrain|least.*train/.test(t))return 'balance'
 if(/stuck|plateau|stronger|record|lifted/.test(t))return 'records'
 if(/review|summary|progress|how.*doing|check.in/.test(t))return 'review'
 if(/workout|session|train|stretch|recover|tired|easy|light|upper|lower|core|legs|arms|gentle/.test(t)||Object.keys(quickWeek(t)).length)return 'session'
}
let jThread=[],jSettings={},jContext=false
function jChat(fresh=false){
 if(fresh){jThread=[];jSettings={...prefs().coachDefaults};jContext=false}
 const content=jThread.map((r,i)=>'<div class="jrQuestion">'+E(r.q)+'</div><div class="jrAnswer">'+E(r.answer)+(r.settings?btn('guidePlan:'+i,'Preview workout','pill'):'')+(r.link?btn(r.link==='settings'?'jrSettings:'+i:r.link,r.cta+I('ChevronRight',16),'text'):'')+'</div>').join('')
 dialog('Ask coach','<div class="jrChat" aria-live="polite">'+(content||'<h3>What would help today?</h3><p>Try “Upper body at home”, then “Make it shorter” or “Why?”</p>')+'</div>'+
 '<div class="jrPrompts">'+['Weekly review','Muscle balance','Meal ideas','Nutrition trends','20 min at home','Missed workouts'].map((q,i)=>btn('jrQuestion:'+i,q,'pill')).join('')+'</div>'+
 '<form id="jrChat"><label>Ask a question<input maxlength="240" name="question" required placeholder="What muscles have I neglected?"></label>'+
 '<label class="jrCheck"><input type="checkbox" name="context" '+(jContext?'checked':'')+'>Use my workouts and meals for this chat</label>'+
 note(coachOnline()?'Only your typed question may be sent to Gemini. Summaries run here. Leave out private details.':'Answers use on-device rules. Your chat stays here.')+
 submit('Ask coach')+'</form>'+ (prefs().coachDefaults?btn('jrForget','Forget saved session preferences','text wide'):''))
 const el=$('.jrChat');el.scrollTop=el.scrollHeight
}
async function jQuestion(form,text){
 const t=text.toLowerCase(),context=form.elements.context.checked
 const follow=jThread.findLast(r=>r.settings)?.settings
 let intent=/^(why|explain|how come)\b/.test(t)&&follow?'why':/adapt.*week|adjust.*week|update.*plan/.test(t)?'adapt':jIntent(t),patch={}
 if(follow&&/shorter|longer|instead|just |make it|same .*but|without equipment/.test(t)&&!intent)intent='session'
 if(coachOnline()&&(!intent||intent==='session')){
  try{
   const res=await gymFetch('/api/update',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json','x-gym-up':'1','X-Gym-Profile':scope},body:JSON.stringify({op:'workout_preferences',request:text})})
   if(res.ok)patch=(await res.json()).preferences||{}
  }catch{}
 }
 if(!form.isConnected||form.elements.context.checked!==context||!modal.open)return
 jContext=context
 intent=intent||patch.intent
 delete patch.intent
 if(!intent&&Object.keys(patch).length)intent='session'
 let answer='Try a training request with time and equipment, a weekly review or a question about nutrition trends.',link,cta,settings
 if(intent==='why'){
  settings={...follow}
  const why=follow.pace==='Recovery'?'Recovery keeps the plan focused on mobility.':follow.pace==='Light'?'Light effort reduces the number of sets.':'Your experience level sets the starting volume.'
  answer='I used your '+follow.minutes+'-minute limit and '+follow.kit.toLowerCase()+' equipment preference. '+why+(context?' '+readiness().reasons.join(' '):'')
  link='settings';cta='Review settings'
 }else if(intent==='adapt'){
  answer=context?'I can review your remaining sessions against your check-in, effort and available equipment. You choose which plan to keep.':'Turn on workout and meal context for a personalised review.'
  if(context){link='guideWeek';cta='Review week'}
 }else if(['balance','records','review','nutrition','schedule'].includes(intent)&&!context){
  answer='Turn on “Use my workouts and meals” below and ask again for a personal summary.'
 }else if(intent==='nutrition'){
  answer='Last 30 days · '+jMeals(jRange(state.meals,key(-29)))+'. Previous 30 · '+jMeals(jRange(state.meals,key(-59),key(-30)))+'. Partial logs can affect averages.'
  link='nav:Nutrition';cta='Review meals'
 }else if(intent==='balance'){
  const counts=jStats(jWeeks()).counts,low=Math.min(...zones.map(z=>counts[z]||0))
  answer=Object.keys(counts).length?'Fewest primary sets in the last 7 days ('+low+') · '+zones.filter(z=>(counts[z]||0)===low).join(', ')+'. Secondary muscles are excluded.':'Log sets to see your training balance.'
  link='jrMap';cta='See muscle map'
 }else if(intent==='records'){
  const s=jStats(jWeeks())
  answer='Last 7 days · '+jWeight(s.volume)+' lifted. '+(jPlateau(jRange(state.workouts,key(-29)))||'No matching best sets across three training days in the last 30 days.')
  link='jrStrength';cta='View records'
 }else if(intent==='review'){
  const logs=jWeeks(),s=jStats(logs)
  answer=logs.length+' of '+state.goal+' sessions in 7 days · '+s.mins+' min across '+labelCount(s.days,'day')+'. '+(coachMode()==='Light'?'A lighter option is ready.':'Compare your activity with the prior week.')
  link='coachReview';cta='Open check-in'
 }else if(intent==='schedule'){
  const w=state.trainingWeek,n=w?catchUpWeek(w).moved.length:0
  answer=n?'I found room for '+labelCount(n,'missed session')+'. Check the dates before applying.':'No missed session fits the remaining dates. Review your week or plan another.'
  link=n?'coachCatch':w?'weekPlanView':'weekPlanEdit';cta='Review schedule'
 }else if(intent==='meal'&&/allerg|\bno\b|without|avoid|intoleran|vegetarian|vegan|gluten|diabet|pregnan|restrict/.test(t)){
  answer='I cannot verify dietary restrictions or allergens. Choose your own ingredients and check their labels.'
  link='dishBuild';cta='Build a plate'
 }else if(intent==='meal'){
  const idea=jIdea(t,context)
  answer=idea.name+' · About '+idea.totals.kcal+' kcal and '+idea.totals.p+' g protein.'+idea.why+' Check ingredients and portions before logging.'
  link='jrMeal:'+idea.id;cta='Review this plate'
 }else if(intent==='swap'){
  const m=exercises.find(m=>t.includes(m.name.toLowerCase()))
  const others=m?exercises.filter(x=>x.name!==m.name&&x.muscle===m.muscle&&pgTimed(m.name)===pgTimed(x.name)&&(!quickWeek(t).kit||weekAllowed(x,quickWeek(t).kit))):[]
  answer=others.length?'Also targeting '+m.muscle.toLowerCase()+': '+others.slice(0,3).map(x=>x.name).join(', ')+'. Use Swap before the first set of a planned exercise.':'Name an exercise from the library to find alternatives. Use Swap before logging its first set.'
  link=others.length?'movement:'+others[0].id:'nav:Workouts';cta=others.length?'View demonstration':'Open Train'
 }else if(intent==='session'){
  const next={...patch,...quickWeek(t)}
  const oldMinutes=follow?.minutes||weekDefaults().minutes
  if(follow&&/shorter|longer/.test(t)){
   const delta=Number(t.match(/(\d+)\s*min/)?.[1]||5)
   next.minutes=Math.max(10,Math.min(60,oldMinutes+(/shorter/.test(t)?-delta:delta)))
  }
  if(/without equipment|no weights|no dumbbells/.test(t))next.kit='Bodyweight'
  if(/full body/.test(t))next.area='Full body'
  if(/upper|arms/.test(t))next.area='Upper body'
  if(/lower|legs/.test(t))next.area='Lower body'
  if(/\bcore\b/.test(t))next.area='Core'
  if(/light|easy|tired|gentle/.test(t))next.pace='Light'
  if(/recovery|stretch/.test(t))next.pace='Recovery'
  if(/steady/.test(t))next.pace='Steady'
  if(next.place==='Home'&&!next.kit)next.kit='Bodyweight'
  if(next.area&&!next.focus)next.focus='Build strength'
  jSettings={...jSettings,...next}
  settings={...weekDefaults(),area:context&&readiness().area||'Full body',pace:context?coachMode():'Steady',...jSettings}
  if(settings.pace==='Recovery')settings.focus='Improve mobility'
  answer=['Up to '+settings.minutes+' min',settings.kit,settings.area,settings.pace].join(' · ')+'. Change a detail here or review in the session planner. The planner uses recent training to adjust sets.'
  link='settings';cta='Review settings'
 }
 jThread=[...jThread.slice(-7),{q:text,answer,link,cta,settings}]
 jChat()
}
function jAction(a,id){
 switch(a){
 case 'jrGoal':return dialog('Daily training target','<form id="jrGoal">'+numField('Minutes','minutes',jGoal(),360)+note('Tracks logged training minutes. Your weekly session goal stays the same.')+submit('Save target')+'</form>')
 case 'jrPreview':return coachBuild(coachToday())
 case 'jrPlan':weekDraft=null;return weekDetail(+id)
 case 'jrStrength':return jStrength()
 case 'jrLift':return jLift(+id)
 case 'jrMap':return jMap(id)
 case 'jrPeriod':jPeriod=+id;return jMap()
 case 'jrWins':return jWins()
 case 'jrReport':return jReport()
 case 'jrShare':case 'jrDownload':return task(()=>jShare(a==='jrDownload'))
 case 'jrBody':return jBody(id)
 case 'jrDelete':return confirmAction('Delete measurements?','Remove the entry for '+id+' from this device.','jrErase:'+id,'Delete')
 case 'jrErase':return jSaveBody(id,null)
 case 'jrPhotos':return task(()=>jPhotos())
 case 'jrRemove':return confirmAction('Remove photo?',id+' will be removed from this browser.','jrErasePhoto:'+id,'Remove photo')
 case 'jrErasePhoto':return task(async()=>{await jStore('delete',id);await jPhotos()})
 case 'jrAsk':return jChat(true)
 case 'jrQuestion':return task(()=>jQuestion($('#jrChat'),document.querySelectorAll('.jrPrompts button')[+id].textContent))
 case 'jrSettings':return coachForm(jThread[+id].settings)
 case 'jrForget':delete state.personal.coachDefaults;save();render();return jChat(true)
 case 'jrMeal':return plateStart(kitchenIdeas[+id].foods.map(k=>plateFood(k)),'Meal idea · Check portions')
 }
}
function jSubmit(form,f){
 if(form.id==='jrGoal'){state.personal={...prefs(),dailyMinutes:+f.minutes};return commit('Target saved')}
 if(form.id==='jrTape'){
  const row=Object.fromEntries(jTape.filter(k=>f[k]).map(k=>[k,+f[k]]))
  if(!Object.keys(row).length)return toast('Enter at least one measurement')
  return jSaveBody(f.day,row)
 }
 if(form.id==='jrImage')return task(()=>jImage(form,f))
 if(form.id==='jrChat')return task(()=>jQuestion(form,f.question.trim()))
}
document.addEventListener('change',e=>{
 const el=e.target
 if(el.name==='context'&&!el.checked){jContext=false;jThread=[];jSettings={...prefs().coachDefaults};$('.jrChat').innerHTML=''}
 if(el.form?.id==='jrTape'&&el.name==='day'&&el.value&&el.validity.valid)jBody(el.value)
 if(el.name==='jrMonth')jReport(el.value)
 if(el.name==='jrPhoto0'||el.name==='jrPhoto1')task(()=>jPhotos($('[name=jrPhoto0]').value,$('[name=jrPhoto1]')?.value))
})
modal.addEventListener('close',()=>{if(!modal.open){jThread=[];jSettings={};jContext=false}})

function jWeightTrend(){
 const avg=(n,offset)=>{
  const samples=Array.from({length:n},(_,i)=>getValue('weight',key(-i-offset))).filter(Number.isFinite)
  return samples.length?samples.reduce((a,b)=>a+b,0)/samples.length:null
 }
 return [7,30].map(n=>{
  const value=avg(n,0),prev=avg(n,n)
  if(!value)return ''
  const delta=prev===null?null:Math.round((value-prev)*10)/10
  return jRow(n+'D average',val(value)+' '+prefs().unit+(delta===null?'':' · '+(delta>0?'+':'')+delta+' vs prior '+n+'D'))
 }).join('')
}
const jIdeas=[
 {name:'Stewed beans & dodo',foods:['beans','plantain']},
 {name:'Jollof rice & grilled chicken',foods:['jollof','chicken']},
 {name:'Boiled yam, egg & avocado',foods:['yam','egg','avo']},
 {name:'Rice & grilled fish',foods:['rice','fish']}
]
function jIdea(text,context){
 const options=kitchenIdeas.map((m,id)=>({...m,id,totals:plateSum(m.foods.map(k=>plateFood(k)))}))
 const query=' '+norm(text)+' '
 const match=m=>m.foods.reduce((sum,k)=>sum+Math.max(0,...[k,foods[k][0],...(foods[k][6]||'').split(',')].map(norm).filter(v=>v&&query.includes(' '+v+' ')).map(v=>v.length)),0)
 const named=options.filter(match).sort((a,b)=>match(b)-match(a))[0]
 if(named)return {...named,why:''}
 if(/breakfast/.test(text))return {...options[2],why:''}
 if(!context)return {...options[0],why:''}
 const top=kitchenRank(kitchenTargets())[0]
 return {...options[top.id],why:' Based on today’s remaining targets and recent meals.'}
}
