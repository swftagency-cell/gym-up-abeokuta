'use strict'
// Use distinct local dates. Multiple sessions on one day only count once.
function familiarDays(){
 const unique=new Set(state.workouts.map(w=>w.day))
 const hits=Array(7).fill(0)
 for(let i=0;i<28;i++)if(unique.has(key(-i)))hits[date(-i).getDay()]++
 return hits.flatMap((n,d)=>n>=2?[d]:[])
}
function rhythmDone(){
 return {training:state.workouts.some(w=>w.day===key()),meal:todayMeals().length>0}
}
function upcoming(s,now,done){
 const list=[]
 for(let i=0;i<=7;i++){
  const day=new Date(now)
  day.setDate(day.getDate()+i)
  for(const kind of ['training','meal']){
   if(!s[kind]||(!i&&done[kind])||kind==='training'&&!s.days.includes(day.getDay()))continue
   const target=new Date(day),[hour,minute]=s[kind].split(':').map(Number)
   target.setHours(hour,minute,0,0)
   if(target<=now||rpTime(target)!==s[kind]||rpQuiet(s,s[kind]))continue
   list.push({kind,target,i})
  }
 }
 return list.sort((a,b)=>a.target-b.target)[0]
}
function rhythmValues(form){
 const f=new FormData(form)
 return {days:f.getAll('days').map(Number),training:f.has('work')?f.get('training'):null,meal:f.has('food')?f.get('meal'):null,quiet:f.has('quiet'),from:f.get('from'),to:f.get('to'),zone:Intl.DateTimeFormat().resolvedOptions().timeZone}
}
function rhythmSummary(s){
 if(s.training&&!s.days.length)return 'Choose a training day'
 if(s.quiet&&s.from===s.to)return 'Choose different quiet hours'
 if([s.training,s.meal].some(t=>t&&rpQuiet(s,t)))return 'During quiet hours · bell only'
 const next=upcoming(s,new Date(),rhythmDone())
 if(!next)return 'No reminders scheduled'
 const {kind,target,i}=next
 const day=i===0?'Today':i===1?'Tomorrow':target.toLocaleDateString('en-GB',{weekday:'long'})
 return (kind==='meal'?'Meal':'Workout')+' · '+day+' at '+rpTime(target)
}
function rhythmPreview(){
 const form=$('#rpSchedule')
 if(!form)return
 for(const name of ['training','meal','from','to'])form.elements[name].disabled=!(name==='training'?form.elements.work.checked:name==='meal'?form.elements.food.checked:form.elements.quiet.checked)
 const s=rhythmValues(form)
 form.querySelector('output').textContent=rhythmSummary(s)
}
const smartPhone=()=>window.gymUpVersion>=10&&!!window.webkit?.messageHandlers?.gymHealth
let lastPlan='',planId=0,phoneStatus=''
function syncPhone(explicit=false){
 if(!smartPhone()||!appReady||isEntry()||!state.onboarded)return
 const s=state.reminders
 const schedule=s?.nativeAlerts?{...s,done:rhythmDone(),today:key()}:null
 const hash=JSON.stringify([scope,schedule,new Date().getTimezoneOffset()])
 if(!explicit&&hash===lastPlan)return
 lastPlan=hash
 deviceSend('reminders',{schedule,explicit,request:++planId})
}
window.gymUpDelivery=(id,result)=>{
 if(id!==planId)return
 phoneStatus=result
 if(result==='denied'||result==='error'){
  lastPlan=''
  toast(result==='denied'?'Bell only · Allow notifications in iPhone Settings':'Bell only · Save again to retry phone alerts')
 }
 if($('#rpStatus'))$('#rpStatus').textContent=phoneDetail()
}
function phoneDetail(){
 if(phoneStatus==='denied')return 'Alerts off in iPhone Settings. Allow notifications for Gym Up, then save again.'
 if(phoneStatus==='error')return 'Phone alerts unavailable. Save again to retry.'
 return 'Skips completed activities. Open Gym Up to refresh the next four weeks.'
}
function rpSettings(){
 const s=rpDefaults(),days=familiarDays(),labels=['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
 const device=bridge()?rpCheck('phone',s.nativeAlerts,'Notify this phone'):rpCapable()?rpCheck('push',s.push&&Notification.permission==='granted'&&hub.remindersEnabled,'Notify this device'):''
 const detail=smartPhone()?phoneDetail():bridge()?'Phone alerts repeat even after logging.':!hub.signed?'Sign in to enable web push.':!rpCapable()?'To get iPhone alerts, open the native app or add Gym Up to your Home Screen.':'Web push requires an active session. Delivery may be delayed while the server sleeps.'
 dialog('Reminders',`<form id="rpSchedule">
 <div class="rhNext">${I('Clock3',21)}<div><small>Next reminder · ${E(Intl.DateTimeFormat().resolvedOptions().timeZone)}</small><output aria-live="polite"></output></div></div>
 <section>${rpCheck('work',s.training,'Training')}${input('Workout time','training',s.training||'08:00','required type="time"')}
 <div class="rpDays">${labels.map((d,i)=>`<label><input type="checkbox" name="days" value="${i}" ${s.days.includes(i)?'checked':''}><span>${d}</span></label>`).join('')}</div>
 ${days.length?'<button type="button" class="text rhSuggest">Use usual days · '+days.map(d=>labels[d]).join(', ')+'</button>':''}</section>
 <section>${rpCheck('food',s.meal,'Daily meal')}${input('Meal time','meal',s.meal||'13:00','required type="time"')}</section>
 <section>${rpCheck('quiet',s.quiet,'Quiet hours')}<div class="fields">${input('From','from',s.from,'type="time" required')}${input('Until','to',s.to,'type="time" required')}</div></section>
 <section>${device}<p id="rpStatus">${E(detail)}</p>
 ${smartPhone()&&s.nativeAlerts||!bridge()&&rpCapable()&&s.push&&hub.remindersEnabled?'<button type="button" class="text rhTest">Send a test alert</button>':''}</section>
 ${submit('Save reminders')}</form>`)
 $('#rpSchedule').oninput=rhythmPreview
 $('.rhTest')?.addEventListener('click',()=>task(async()=>{
  if(smartPhone()){closeModal();deviceSend('testAlert');return}
  await rpRequest({op:'reminders',intent:'test'})
  closeModal();toast('Test sent to push service')
 }))
 $('.rhSuggest')?.addEventListener('click',()=>{
  $('#rpSchedule').elements.work.checked=true
  for(const el of document.querySelectorAll('.rpDays input'))el.checked=days.includes(+el.value)
  rhythmPreview()
 })
 rhythmPreview()
}

// Only follow known reminder destinations, and never dismiss a form in progress.
window.gymUpRoute=destination=>{
 if(!['Workouts','Nutrition'].includes(destination)||!appReady||isEntry()||modal.open||working)return false
 navigate(destination)
 return true
}
navigator.serviceWorker?.addEventListener('message',e=>{
 if(e.data?.type==='gymup-alert')window.gymUpRoute(e.data.page)
})
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&appReady){syncPhone();rhythmPreview()}
})

const tabOffsets=new Map()
function mobileTab(name){
 if(!matchMedia('(max-width:760px)').matches||!Object.hasOwn(primaryNav,name))return navigate(name)
 if(smartPhone()&&mobileMotion())deviceSend('selection')
 if(page===name&&location.hash==='#'+name){
  window.scrollTo({top:0,behavior:mobileMotion()?'smooth':'instant'})
  return
 }
 if(Object.hasOwn(primaryNav,page))tabOffsets.set(page,window.scrollY)
 const position=tabOffsets.get(name)||0
 navigate(name)
 if(position&&page===name)window.scrollTo({top:position,behavior:'instant'})
}
