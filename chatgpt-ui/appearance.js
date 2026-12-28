'use strict'

// The first paint uses the browser preference read in the document head.
const schemeQuery=matchMedia('(prefers-color-scheme: dark)')
const appearanceModes=['Light','Dark','System']
const selectedMode=()=>document.documentElement.dataset.preference||'System'
function applyScheme(mode){
 const root=document.documentElement
 root.dataset.preference=appearanceModes.includes(mode)?mode:'System'
 root.dataset.theme=selectedMode()==='System'?(schemeQuery.matches?'dark':'light'):selectedMode().toLowerCase()
 document.querySelector('meta[name="theme-color"]').content=root.dataset.theme==='dark'?'#121412':'#f6f6f4'
 window.syncGymChrome?.()
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===selectedMode())))
}
schemeQuery.addEventListener('change',()=>applyScheme(selectedMode()))
window.addEventListener('storage',e=>{if(e.key==='gymup:theme')applyScheme(e.newValue)})
function themeControl(){
 return `<div role="group" aria-label="Color theme" class="themeControl">${appearanceModes.map(m=>`<button type="button" data-do="lookTheme:${m}" data-mode="${m}" aria-pressed="${m===selectedMode()}"><span class="schemeIcon"></span>${m}</button>`).join('')}</div>`
}
function appearanceActions(a,id){
 if(a==='lookTheme'){
  applyScheme(id)
  try{localStorage.setItem('gymup:theme',selectedMode())}catch{toast('Theme applied for this visit')}
  return
 }
 if(a==='lookWidgets')return editWidgets()
 if(a==='lookReset'){widgetDraft=defaultWidgets();return refreshWidgets()}
 if(a==='lookSave'){
  if(!widgetDraft.enabled.length)return toast('Choose at least one widget')
  state.options={...profileOptions(),widgets:widgetDraft}
  widgetDraft=null
  return commit('Today updated')
 }
 if(a==='lookUp'||a==='lookDown'){
  const list=widgetDraft.order,i=list.indexOf(id),j=i+(a==='lookUp'?-1:1)
  if(i<0||j<0||j>=list.length)return
  ;[list[i],list[j]]=[list[j],list[i]]
  refreshWidgets()
  const moved=modal.querySelector('[data-do="'+a+':'+id+'"]')
  ;(moved.disabled?moved.closest('.widgetRow').querySelector('input'):moved).focus()
 }
}
const widgetTitles={
 brief:['Sparkle','Daily brief'],
 training:['Dumbbell','Workout'],fuel:['Apple','Nutrition'],activity:['ChartSpline','Activity'],
 challenge:['Trophy','Crew challenge'],gyms:['MapPin','Find a gym'],health:['HeartPulse','Health connections'],
 discover:['Compass','Community & shop'],shortcuts:['Zap','Quick actions'],recent:['Clock3','Recent workouts']
}
const defaultWidgets=()=>({order:Object.keys(widgetTitles),enabled:Object.keys(widgetTitles).filter(k=>!['shortcuts','recent'].includes(k)&&(k!=='health'||healthData()))})
function todayWidgets(){
 const saved=state.options?.widgets
 if(!Array.isArray(saved?.order)||!Array.isArray(saved?.enabled))return defaultWidgets()
 const order=[...new Set([...saved.order,...Object.keys(widgetTitles)])].filter(k=>Object.hasOwn(widgetTitles,k))
 const enabled=order.filter(k=>saved.enabled.includes(k))
 return enabled.length?{order,enabled}:defaultWidgets()
}
let widgetDraft
function widgetRows(){
 const {order,enabled}=widgetDraft
 return order.map((key,i)=>{
  const [icon,title]=widgetTitles[key]
  return `<div class="widgetRow">
  <label><input type="checkbox" data-widget="${key}" ${enabled.includes(key)?'checked':''}><span>${I(icon,17)}${title}</span></label>
  <button type="button" data-do="lookUp:${key}" aria-label="Move ${title} up" ${i?'':'disabled'}>${I('ChevronDown',17)}</button>
  <button type="button" data-do="lookDown:${key}" aria-label="Move ${title} down" ${i===order.length-1?'disabled':''}>${I('ChevronDown',17)}</button></div>`
 }).join('')
}
function refreshWidgets(){
 $('#widgetList').innerHTML=widgetRows()
 $('#widgetSave').disabled=!widgetDraft.enabled.length
}
function editWidgets(){
 widgetDraft=todayWidgets()
 dialog('Edit widgets',`<p class="widgetHint">Choose what appears on Today. Use the arrows to change the order.</p><div id="widgetList">${widgetRows()}</div>
 <div class="widgetButtons">${btn('lookReset','Restore defaults','text')}<button id="widgetSave" class="primary" data-do="lookSave">Save layout</button></div>`)
}
document.addEventListener('change',({target:t})=>{
 if(!t.dataset.widget||!widgetDraft)return
 toggle(widgetDraft.enabled,t.dataset.widget)
 $('#widgetSave').disabled=!widgetDraft.enabled.length
})
function recentWidget(){
 return `<div class="card recentWidget"><div class="between"><h2>Recent workouts</h2>${circle('nav:Workouts','ChevronRight','Open training history')}</div>${state.workouts.slice(0,3).map((x,i)=>listItem('Dumbbell',x.title,pretty(x.day)+' · '+x.mins+' min',x.setLog?.length?circle('fitHistory:'+i,'ClipboardList','Review sets for '+E(x.title)):'')).join('')||empty('Your logged workouts will appear here.')}</div>`
}
function quickWidget(){
 return `<div class="card quickWidget"><h2>Quick actions</h2><div>${[['log','Dumbbell','Log workout'],['scan','ScanLine','Scan food'],['nav:Dashboard','ChartSpline','Progress'],['nav:Discover','MapPin','Find gyms']].map(([a,icon,label])=>btn(a,I(icon,20)+label)).join('')}</div></div>`
}
function widgetPanel(){
 const {enabled}=todayWidgets(),rows=[]
 const draw={
  brief:jBrief,
  training:()=>'<div id="hero">'+hero()+'</div>',fuel:nutrition,
  activity:()=>'<div class="card weekly">'+activity()+'</div>',challenge,gyms:nearby,
  health:()=>todayHealth()||'<section class="card healthSetup"><h2>Health connections</h2>'+btn('pHealth','Set up','pill')+'</section>',
  discover:homeShop,shortcuts:quickWidget,recent:recentWidget
 }
 const full=k=>['brief','health','discover'].includes(k),large=k=>['training','fuel'].includes(k)
 const queue=enabled.slice()
 while(queue.length){
  const first=queue.shift()
  if(full(first)){rows.push(draw[first]());continue}
  const group=[first]
  if(queue.length&&!full(queue[0]))group.push(queue.shift())
  if(group.length===2&&queue.length&&!full(queue[0])&&![...group,queue[0]].some(large))group.push(queue.shift())
  rows.push(`<section class="widgetGroup ${group.length===3?'secondary':'dashboard'} group${group.length} ${group.includes('training')?'withTraining':''}">${group.map(k=>draw[k]()).join('')}</section>`)
 }
 return `<div class="todayWidgets">${rows.join('')}</div><div class="editToday">${btn('lookWidgets',I('SlidersHorizontal',16)+'Edit widgets','pill')}</div>`
}

// Display a single, nonblocking mark while requests overlap. Fast requests
// finish before the badge is shown. Long-running modal work stays cancellable.
const workMarks=new Set()
let markDelay
const workMark=$('#workMark')
function refreshMark(){
 const spinner=workMark
 if(!workMarks.size||document.body.classList.contains('booting')||modal.querySelector('#match>.brandMotion')){
  clearTimeout(markDelay);markDelay=null
  spinner.hidden=true
  if(spinner.parentNode!==document.body)document.body.append(spinner)
  return
 }
 const host=modal.open?modal:document.body
 if(spinner.parentNode!==host)host.append(spinner)
 if(markDelay==null)markDelay=setTimeout(()=>{spinner.hidden=false},180)
}
function startMark(){
 const key=Symbol()
 workMarks.add(key);refreshMark()
 return ()=>{workMarks.delete(key);refreshMark()}
}
async function gymFetch(url,options={}){
 const stop=startMark()
 try{
  const response=await fetch(url,{...options,signal:options.signal||AbortSignal.timeout(String(url).includes('scan-photo')?60000:20000)})
  if(response.status>=500&&typeof betaSignal==='function')betaSignal('service')
  return response
 }
 finally{stop()}
}
function releaseMark(){
 const spinner=workMark
 if(spinner&&spinner.parentNode!==document.body)document.body.append(spinner)
}
function finishSplash(){
 const boot=$('#boot'),root=document.documentElement
 const noMotion=root.classList.contains('stillUI')||matchMedia('(prefers-reduced-motion: reduce)').matches
 if(noMotion){boot.remove();return}
 const delay=Math.max(0,600-performance.now())
 const exit=boot.animate([{opacity:1},{opacity:0}],{duration:190,delay,fill:'forwards'})
 exit.finished.then(()=>boot.remove())
}
applyScheme(selectedMode())
$('#workMark').append($('#boot svg').cloneNode(true))
modal.addEventListener('close',()=>{releaseMark();refreshMark()})
function inlineLoader(){return workMark.querySelector('svg').outerHTML}
