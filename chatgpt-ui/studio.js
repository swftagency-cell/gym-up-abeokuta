'use strict'

// One catalogue for the library, map, plan preview and active session.
const techniques={
 'Dumbbell row':['bent-over-dumbbell-row','Draw both elbows back, then lower the dumbbells together.'],
 'Bench press':['barbell-bench-press','Watch the pause at the chest and the return to the top.'],
 'Shoulder press':['press','Follow the dumbbells from shoulder height to overhead and back.'],
 'Lat pulldown':['lat-pull-down','Notice the elbows moving down as the bar approaches the chest.'],
 'Biceps curl':['standing-hammer-curl','Hammer variation · The palms face inward through the curl.'],
 'Triceps extension':['two-arm-dumbbell-extension','Watch the elbows bend and straighten as the weight moves behind the head.'],
 'Push-up':['push-up','The chest and hips rise and lower together.'],
 'Reverse fly':['bent-over-dumbbell-reverse-fly','Watch both arms open out to the sides, then return together.'],
 'Goblet squat':['dumbbell-goblet-squat','The dumbbell stays close to the chest throughout the squat.'],
 'Reverse lunge':['lunge','One foot steps back, then returns to standing. Switch sides.'],
 'Hip thrust':['thrust','With the upper back supported, the hips rise and lower.'],
 'Romanian deadlift':['hinge','Watch the hips travel back as the weights move down the legs.'],
 'Calf raise':['bodyweight-standing-calf-raise','The heels lift together and settle back down.'],
 'Step-up':['step','Step onto the platform, then return to the starting side. Alternate the lead leg.'],
 'Warm-up walk':['walk','Start with an easy stride and relaxed arm swing.',.85],
 'Easy jog':['run','Short running strides at an easy rhythm.',.9],
 'Brisk walk':['walk','Watch the arm swing as the walking pace increases.',1.2],
 'Steady run':['run','Keep an even rhythm through the interval.',1.12],
 'Cool-down walk':['walk','Ease back into a slower walking rhythm.',.78],
 'Chair squat':['chair','The hips travel back to the chair before the return to standing.'],
 'Wall push-up':['wall','The elbows bend as the body moves toward the wall.'],
 'Glute bridge':['bodyweight-glute-bridge','The hips lift from the floor and lower again.'],
 'Bird dog':['bird','The opposite arm and leg extend together. Repeat on the other side.'],
 'Standing calf raise':['bodyweight-standing-calf-raise','Watch the heels lift and lower together.'],
 'Shoulder rolls':['roll','Trace a circle with both shoulders, then reverse.'],
 'Cat-cow':['cat','Watch the back move between a rounded shape and a gentle arch.'],
 'Seated rotations':['rotation','The shoulders turn from side to side while the hips stay seated.'],
 'Hip circles':['hip','Trace a circle with the hips in each direction.'],
 'Ankle circles':['ankle','Trace a small circle with the lifted foot. Switch directions and sides.']
}
const demoThumb=name=>`<span class="filmThumb"><img loading="lazy" alt="" src="demos/${techniques[name][0]}.jpg">${I('Play',12,true)}</span>`
const exerciseCard=m=>btn('movement:'+m.id,demoThumb(m.name)+'<span><b>'+E(m.name)+'</b><small>'+m.muscle+' · '+m.kit+'</small></span>'+I('ChevronRight',17),'movement filmRow')
function showFilm(name,back=''){
 const [file,cue,speed=1]=techniques[name],m=exercises.find(x=>x.name===name)
 const autoplay=!profileOptions().dataSaver&&profileOptions().motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!navigator.connection?.saveData
 const quick=state.session?btn('resumeSession','Return to '+E(sessionTitle(state.session)),'primary wide'):
  btn('fitSolo:'+m.id,I('Play',15,true)+'Start this exercise','primary wide orange')
 const links=m.links.map(i=>{
  const [a,b,pic,min,level]=plans[i]
  return btn('details:'+i,photo(pic)+'<span><b>'+a+' '+b+'</b><small>'+min+' min · '+level+'</small></span>'+I('ChevronRight',17),'movement')
 }).join('')
 dialog(E(name),`<video id="demoFilm" preload="${profileOptions().dataSaver?'none':'metadata'}" muted playsinline controls loop poster="demos/${file}.jpg" aria-label="${E(name)} movement demonstration" src="demos/${file}.mp4"></video>
 <div class="between filmNote">${inlineLoader()}<span>${file.includes('-')?'Technique video':'Illustrated guide'}</span>${btn('fitSpeed','0.5× speed','pill')}</div>
 <div id="filmSave"></div><p class="cue">${cue}</p><div class="exerciseMeta">${I('Target',16)} ${m.muscle} · ${m.kit}</div>
 ${back?btn(back,I('ArrowLeft',16)+'Back to workout','primary wide'):quick+'<h3 class="filmPlans">Included in</h3>'+links}`)
 const v=$('#demoFilm')
 downloadButton(m.id)
 const waiting=()=>v.classList.add('buffering'),ready=()=>v.classList.remove('buffering')
 v.addEventListener('waiting',waiting)
 for(const event of ['playing','canplay','pause','error'])v.addEventListener(event,ready)
 v.dataset.rate=speed;v.playbackRate=speed
 v.onerror=()=>{if(v.isConnected)toast(mobileDisconnected()?'Go online to download this demo first.':'Video unavailable. Try opening it again.')}
 if(autoplay)v.play().catch(()=>{})
}
modal.addEventListener('close',()=>{if(!modal.open)$('#demoFilm')?.pause()})

// Half contours mirrored about the centreline. The buttons below duplicate the
// pointer targets for keyboard and assistive technology users.
const zones=['Chest','Back','Shoulders','Arms','Core','Glutes','Thighs','Calves']
let focusZone='Chest'
function muscleFigure(rear){
 const path=(zone,d)=>`<path ${zone?'data-do="fitZone:'+zone+'" class="'+(zone===focusZone?'hot':'zone')+'"':''} d="${d}"/>`
 const head=`<path d="M-13 24 Q-16 5 0 5Q16 5 13 24L15 23 13 32 10 33 Q6 42 0 42Q-7 42 -10 33L-13 32 -15 23Z"/>`
 const side=path('','M0 48L8 39 11 37 12 46 27 54 4 57 0 56Z M62 159L72 156 81 173 79 188 76 190 76 176 70 172 68 180 65 178 65 169Z M20 323L32 323 34 334 46 345Q48 351 27 348L19 343Z')+
 path('Shoulders',rear?'M26 54 Q53 47 54 83L43 78 33 67Z':'M25 54Q54 50 54 83L41 78Q39 63 25 54Z')+
 path('Arms',rear?'M41 78L54 85Q62 99 60 117L52 109 45 98Z M42 85L44 99 53 115 46 113Z':'M41 79Q59 85 57 113Q42 105 41 79Z M56 87L61 106 60 115Z M42 96L54 114 46 112Z')+
 path('Arms','M46 114L56 118 65 159 61 159Q46 136 46 114Z M57 118L61 115Q70 127 71 154L67 158Z')+
 (rear?path('Back','M1 45L9 41 11 48 28 56 39 76Q17 78 2 112Z M39 78L41 95 27 129 12 143 3 116Q16 83 39 78Z M1 118L12 146 27 137 30 152Q14 146 1 162Z')+
 path('Glutes','M2 165Q14 148 31 155Q42 183 28 196Q8 198 2 187Z'):
 path('Chest','M2 59Q27 51 40 78Q32 98 3 91Q0 84 2 59Z')+
 path('Core','M20 96L39 86 28 124 30 150 11 162Z M2 95L17 96 15 111 2 110Z M2 113L15 114 14 128 2 127Z M2 130L13 131 10 145 2 144Z M1 147L9 148 7 164 1 175Z'))+
 path('Thighs',rear?'M5 195Q20 201 29 197L20 239 15 253Q6 232 5 195Z M33 193Q40 215 30 246L24 251 23 237Z':'M31 153Q47 197 30 239L26 224Z M9 166L28 155Q25 180 24 231Q13 215 9 166Z M5 173L13 221 22 237 15 248Q2 225 5 173Z M24 230L30 243 28 251 19 250Z')+
 path('Calves',rear?'M14 256L22 255 24 292 18 299Q7 286 14 256Z M24 255L31 251Q41 286 27 297Z M18 300L25 295 33 294 31 322 21 322Z':'M14 252L21 255 24 321 21 321Q8 273 14 252Z M23 254L31 252Q41 269 31 321L26 321Z')
 return `<svg viewBox="-86 0 172 358" aria-hidden="true">${head}${side}<g transform="scale(-1 1)">${side}</g></svg>`
}
function zoneMatch(m){
 if(focusZone==='Calves')return /calf|ankle/i.test(m.name)
 if(focusZone==='Thighs')return m.muscle==='Legs'&&!/calf|ankle/i.test(m.name)
 return m.muscle===focusZone||({Back:['Reverse fly','Bird dog'],Glutes:['Reverse lunge','Goblet squat','Romanian deadlift','Step-up','Chair squat'],Arms:['Push-up','Dumbbell row','Lat pulldown','Shoulder press'],Core:['Cat-cow','Push-up'],Shoulders:['Wall push-up','Push-up']}[focusZone]||[]).includes(m.name)
}
function mapPanel(){
 const matches=exercises.filter(zoneMatch)
 return `<div class="atlas"><section class="card anatomy"><div class="figures">${['Front','Back'].map((v,i)=>'<div>'+muscleFigure(i)+'<small>'+v+'</small></div>').join('')}</div>
 <div class="zoneKeys">${zones.map(z=>`<button aria-pressed="${focusZone===z}" data-do="fitZone:${z}">${z}</button>`).join('')}</div></section>
 <section class="zoneResults"><div class="between"><h2>${focusZone}</h2><small>${matches.length} exercises</small></div>${matches.map(exerciseCard).join('')}</section></div>`
}

const sessionTitle=s=>s.dayPlan?.title||s.solo||plans[s.plan].slice(0,2).join(' ')
const sessionNames=s=>s.dayPlan?s.dayPlan.moves.map(m=>m.name):s.solo?[s.solo]:plans[s.plan][5]
const timedPlan=(s,j=s.active)=>s.dayPlan?pgTimed(s.dayPlan.moves[j].name):[2,4].includes(s.plan)
const targetRows=i=>i===2||i===4?1:[3,5,6].includes(i)?2:3
const targetAmount=i=>i===2?300:i===4?180:targetRows(i)===2?8:10
const planDose=i=>targetRows(i)===1?targetAmount(i)/60+' min':targetRows(i)+' sets × '+targetAmount(i)+' reps'
const weighted=name=>['Barbell','Dumbbells','Machine'].includes(exercises.find(m=>m.name===name).kit)
const priorRows=name=>state.workouts.find(w=>w.setLog?.some(x=>x.exercise===name))?.setLog.filter(x=>x.exercise===name)||[]
const showWeight=(kg,unit)=>Math.round(kg*(unit==='lb'?mlbs:1)*100)/100
const setValue=(x,unit=prefs().unit)=>x.seconds?Math.floor(x.seconds/60)+':'+String(x.seconds%60).padStart(2,'0'):(+x.kg?showWeight(x.kg,unit)+' '+unit+' × ':'')+x.reps+(+x.kg?'':+x.reps===1?' rep':' reps')
function prepareSets(s){
 if(s.logs)return
 s.unit=prefs().unit==='lb'?'lb':'kg'
 s.logs=sessionNames(s).map((name,j)=>{
  if(s.dayPlan){
   const m=s.dayPlan.moves[j]
   return Array.from({length:m.sets},()=>({weight:m.kg?showWeight(m.kg,s.unit):'',amount:m.amount,done:false}))
  }
  const last=priorRows(name)
  return Array.from({length:targetRows(s.plan)},(_,k)=>{
   const prev=last[k]
   return {weight:prev?.kg?showWeight(prev.kg,s.unit):'',amount:prev?.reps||prev?.seconds||targetAmount(s.plan),done:s.done.includes(j)}
  })
 })
 s.active=Math.max(0,s.logs.findIndex(rows=>rows.some(r=>!r.done)))
 save()
}
function finishedSets(s){
 prepareSets(s)
 return s.logs.flatMap((rows,j)=>rows.filter(r=>r.done).map(r=>{
  const exercise=sessionNames(s)[j]
  if(timedPlan(s,j))return {exercise,seconds:+r.amount}
  const row={exercise,reps:+r.amount}
  if(+r.weight)row.kg=Number((r.weight/(s.unit==='lb'?mlbs:1)).toFixed(5))
  return row
 }))
}
function setSummary(rows){
 const byName=new Map()
 for(const row of rows){
  if(!byName.has(row.exercise))byName.set(row.exercise,[])
  byName.get(row.exercise).push(setValue(row))
 }
 return `<section class="setSummary"><b>${rows.length} ${rows.length===1?'set':'sets'} logged</b>${Array.from(byName,([name,values])=>`<div><b>${E(name)}</b><small>${E(values.join('  ·  '))}</small></div>`).join('')}</section>`
}
function recapSets(s){
 const rows=finishedSets(s),remaining=s.logs.flat().length-rows.length
 return setSummary(rows)+(remaining?note(remaining+' unchecked '+(remaining===1?'set stays':'sets stay')+' out of your log.'):'')+btn('fitReturn',I('ArrowLeft',15)+'Review sets','text')
}
function routine(i,running=false){
 const [a,b,img,min,level,moves]=plans[i]||[],s=state.session
 if(!running){
  dialog(a+' '+b,photo(img,'cover')+note(min+' minutes · '+level+' · '+moves.length+' exercises')+
   btn(s?.plan===i?'resumeSession':'start:'+i,I('Play',15,true)+(s?.plan===i?s.solo?'Resume exercise':'Resume workout':'Start workout'),'primary wide orange')+
   mobilePackButton('routine',i)+btn('rcLink:workout.'+i,I('Link2',15)+'Copy workout link','text wide')+moves.map((name,j)=>btn('fitPreview:'+i+'.'+j,demoThumb(name)+'<span><b>'+name+'</b><small>'+planDose(i)+'</small></span>','movement filmRow')).join(''))
  return
 }
 prepareSets(s)
 dialog(E(sessionTitle(s)),'<div id="tracker"></div>')
 drawTracker(s)
}
function drawTracker(s){
 const j=s.active,names=sessionNames(s),name=names[j],rows=s.logs[j],last=priorRows(name)
 const time=timedPlan(s),weight=weighted(name),all=s.logs.flat(),count=all.filter(x=>x.done).length
 const step=rows.every(r=>r.done),next=s.logs.findIndex((sets,k)=>k>j&&sets.some(x=>!x.done))
 const jump=next>=0?next:s.logs.findIndex(sets=>sets.some(x=>!x.done))
 const entry=(r,k,key,label,max)=>`<input type="number" inputmode="${key==='weight'?'decimal':'numeric'}" autocomplete="off" aria-label="${label} for set ${k+1}" data-set="${k}" data-field="${key}" min="${key==='weight'?0:1}" max="${max}" step="${key==='weight'?'any':1}" placeholder="0" value="${E(r[key])}" ${r.done?'readonly':''}>`
 $('#tracker').innerHTML=`${mobileGymControls(s)}<div class="between live"><div><strong id="timer">${timeText()}</strong><small>${count} of ${all.length} sets</small></div>${btn('pause',I(s.start?'Pause':'Play',15)+(s.start?'Pause':'Resume'),'primary')}</div>
 <div class="setMeter"><div style="width:${100*count/all.length}%"></div></div>
 <div class="setTitle"><div><small>Exercise ${j+1} / ${names.length}</small><h3>${name}</h3></div>${btn('fitWatch',demoThumb(name),'watchSet','Watch '+name)}</div>
 ${s.dayPlan?pgGuidance(s):''}
 ${last.length?'<p class="lastTime">Last time · '+E(last.map(x=>setValue(x,s.unit)).join('  ·  '))+'</p>':''}
 <div class="setTable ${weight?'loaded':''}">
 <div class="setRow setHead"><span>Set</span>${weight?'<span>'+s.unit+'</span>':''}<span>${time?'Seconds':'Reps'}</span><span>Done</span></div>
 ${rows.map((r,k)=>`<div class="setRow ${r.done?'logged':''}"><b>${k+1}</b>${weight?entry(r,k,'weight','Weight in '+s.unit,s.unit==='lb'?4409:2000):''}${entry(r,k,'amount',time?'Seconds':'Reps',time?86400:9999)}${btn('fitCheck:'+k,I('Check',18),'setTick',(r.done?'Undo':'Complete')+' set '+(k+1))}</div>`).join('')}</div>
 <div class="between editSets">${rows.length<20?btn('fitAdd',I('Plus',15)+'Add set','text'):''}${rows.length>1&&!rows.at(-1).done?btn('fitRemove',I('Minus',15)+'Remove last','text'):''}</div>
 <div class="between restTime" hidden><span>${I('Timer',17)} Rest <b id="restCount"></b></span>${s.gymMode?btn('mbLess','−15s','text')+btn('mbMore','+15s','text'):''}${btn('fitSkip','Skip','text')}</div>
 ${step&&jump>=0?btn('fitJump:'+jump,'Next · '+names[jump]+I('ChevronRight',16),'primary wide orange'):''}
 ${names.length>1?`<details class="sessionList"><summary>All exercises <small>${s.done.length} / ${names.length}</small></summary>${names.map((n,k)=>btn('fitJump:'+k,'<span>'+n+'</span><small>'+s.logs[k].filter(x=>x.done).length+' / '+s.logs[k].length+'</small>'+I('ChevronRight',15),'exercise'+(k===j?' currentMove':''))).join('')}</details>`:''}
 ${btn('finish','Finish workout','primary wide'+(jump<0?' orange':''))}${btn('discard','Discard session','text wide')}`
 updateRest();mobileGym(s)
}
function updateRest(){
 const counter=$('#restCount'),s=state.session
 if(!counter||!s)return
 const remaining=Math.max(0,Math.ceil(((s.restUntil||0)-Date.now())/1000))
 counter.textContent=Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0')
 counter.closest('.restTime').hidden=!remaining
}
setInterval(updateRest,500)
document.addEventListener('input',({target:t})=>{
 if(!t.matches('#tracker input[data-set]'))return
 const s=state.session,r=s.logs[s.active][+t.dataset.set]
 r[t.dataset.field]=t.value
 t.removeAttribute('aria-invalid');save()
})
function studioAction(a,arg){
 if(a==='fitZone'){
  focusZone=arg
  const keyboard=document.activeElement?.closest('.zoneKeys')
  $('#workoutRows').innerHTML=mapPanel()
  if(keyboard)$('#workoutRows [aria-pressed="true"]').focus({preventScroll:true})
  return
 }
 if(a==='fitSolo'){
  if(state.session)return action('start',state.session.plan)
  const m=exercises[+arg]
  state.session={plan:m.links[0],solo:m.name,start:Date.now(),time:0,done:[]}
  return action('start',state.session.plan)
 }
 if(a==='fitSpeed'){
  const v=$('#demoFilm'),rate=+v.dataset.rate,slow=Math.abs(v.playbackRate-rate)<.01
  v.playbackRate=slow?rate/2:rate
  $('[data-do="fitSpeed"]').textContent=slow?'Normal speed':'0.5× speed'
  return
 }
 if(a==='fitPreview'){
  const [i,j]=arg.split('.').map(Number)
  return showFilm(plans[i][5][j],'details:'+i)
 }
 if(a==='fitHistory'){
  const w=state.workouts[+arg]
  return dialog(E(w.title),note(pretty(w.day)+' · '+w.mins+' min')+setSummary(w.setLog))
 }
 const s=state.session
 if(!s)return
 const j=s.active,rows=s.logs[j]
 switch(a){
  case 'fitWatch':return showFilm(sessionNames(s)[j],'fitReturn')
  case 'fitReturn':return routine(s.plan,true)
  case 'fitJump':s.active=+arg;modal.scrollTop=0;break
  case 'fitSkip':s.restUntil=0;break
  case 'fitAdd':if(rows.length<20)rows.push({...rows.at(-1),done:false});break
  case 'fitRemove':if(rows.length>1&&!rows.at(-1).done)rows.pop();break
  case 'fitCheck':{
   const row=rows[+arg]
   if(!row.done){
    for(const el of modal.querySelectorAll('input[data-set="'+arg+'"]')){
     if(!el.validity.valid||(el.dataset.field==='amount'&&!el.value)){
      el.setAttribute('aria-invalid','true');el.focus()
      return toast('Enter '+(el.dataset.field==='weight'?'a weight':'a whole number')+' from '+el.min+' to '+el.max)
     }
    }
   }
   row.done=!row.done
   if(row.done)mobileBuzz()
   s.restUntil=row.done&&(s.dayPlan||!timedPlan(s))&&s.logs.flat().some(x=>!x.done)?Date.now()+(s.dayPlan?s.dayPlan.moves[j].rest:60)*1000:0
   break
  }
 }
 s.done=s.logs.flatMap((sets,k)=>sets.every(x=>x.done)?[k]:[])
 save();drawTracker(s)
 if(a==='fitCheck')modal.querySelector('[data-do="fitCheck:'+arg+'"]').focus({preventScroll:true})
}
