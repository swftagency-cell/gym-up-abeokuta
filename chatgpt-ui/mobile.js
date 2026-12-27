'use strict'
// Local-only access never creates a login cookie. Writes still require the matching server session.
const mobilePassKey='gymup:offline-access'
const mobileDisconnected=()=>offline||!navigator.onLine
function mobilePass(){
 try{
  const p=JSON.parse(localStorage.getItem(mobilePassKey))
  if(p?.until>Date.now()&&p.scope.startsWith('user_')&&p.time>Number(localStorage.getItem('gymup:ended:'+p.scope)))return p
 }catch{}
}
function mobileRemember(){
 try{
  if(hub.localOnly)return
  if(!hub.signed||!hub.sessionUntil){sessionStorage.removeItem('gymup:active');return}
  if(offline)return
  const time=Date.now()
  sessionStorage.setItem('gymup:active',JSON.stringify({scope,time,until:Math.min(hub.sessionUntil*1000,time+10800000)}))
 }catch{}
}
function mobileRestore(){
 try{
  const data=JSON.parse(sessionStorage.getItem('gymup:active')),pass=mobilePass()
  if(!offline){
   if(!hub.signed||data?.scope!==hub.scope)sessionStorage.removeItem('gymup:active')
   if(pass&&(!hub.remembered||pass.scope!==hub.scope))localStorage.removeItem(mobilePassKey)
   return
  }
  const active=data?.until>Date.now()?data:pass
  if(!active?.scope?.startsWith('user_')||active.time<=Number(localStorage.getItem('gymup:ended:'+active.scope)))return
  const saved=JSON.parse(localStorage.getItem('gymup:'+active.scope+':logs'))
  if(!saved?.onboarded)return
  hub={...hub,scope:active.scope,signed:true,userName:'Athlete',userEmail:'Offline copy',userRole:'MEMBER',sessionUntil:active.until/1000,localOnly:true}
  if(saved.session)replaceRoute('Workouts')
 }catch{}
}
function mobileTrust(on){
 if(on){
  if(!hub.signed||!hub.remembered||mobileDisconnected())return toast('Sign in online with Keep me signed in enabled')
  const time=Date.now(),until=Math.min(time+86400000,hub.sessionUntil*1000)
  localStorage.setItem(mobilePassKey,JSON.stringify({scope,time,until}))
 }else localStorage.removeItem(mobilePassKey)
 openDownloads()
}
function mobileCatalogue(data){
 try{
  if(data?.foods?.length)localStorage.setItem('gymup:food-index',JSON.stringify(data.foods))
  else if(offline){
   hub.foods=JSON.parse(localStorage.getItem('gymup:food-index')||'[]')
   mergeBackendFoods(hub.foods)
  }
 }catch{}
}
function mobileReconcile(){
 if(!appReady||offline||!hub.signed||scope!==hub.scope)return
 mobileRemember()
 const packs=state.packs||[]
 let changed=false
 for(const pack of packs.filter(x=>x.kind==='programme')){
  const mine=programme(pack.id)?.mine
  if(!mine?.plan||mine.version!==pack.version){pack.locked=true;changed=true;continue}
  const done=mobileCursor(mine.done,pack.id,pending)
  if(done!==pack.done||pack.locked!==(mine.status==='paused')){
   pack.done=done;pack.locked=mine.status==='paused';changed=true
  }
 }
 if(changed)try{localStorage.setItem(deviceKey('logs'),JSON.stringify(state))}catch{toast('Storage full. Check your downloads.')}
}
function mobileCursor(done,id,ops){
 for(const op of ops)if(!op.remove&&op.entry?.programmeId===id&&op.entry.programmeDay===done)done++
 return done
}
const packList=()=>state.packs||[]
const mobileSize=bytes=>bytes>=1048576?(bytes/1048576).toFixed(1)+' MB':Math.ceil(bytes/1024)+' KB'
const mobilePackPaths=p=>[...new Set(p.days.flatMap(d=>d.moves.flatMap(m=>[m.name,m.alternative].filter(Boolean))).map(n=>filmPath(pgMove(n).id)))]
function mobilePack(kind,id){
 if(kind==='programme'){
  const mine=programme(id)?.mine
  if(!mine?.plan||mine.status!=='active')return
  return {kind,id,title:mine.plan.title,version:mine.version,done:mobileCursor(mine.done,id,pending),days:mine.plan.days}
 }
 if(kind==='week'){
  const w=state.trainingWeek
  if(w)return {kind,id:w.id,title:'My week · '+pretty(w.start),days:w.days}
 }
 if(kind==='routine'){
  const [a,b,,mins,,moves]=plans[id]
  return {kind,id,title:a+' '+b,days:[{title:a+' '+b,mins,moves:moves.map(name=>({name}))}]}
 }
}
const mobilePackButton=(kind,id)=>btn('mbPack:'+kind+'.'+id,I('Download',16)+(packList().some(p=>p.kind===kind&&p.id===String(id))?'Update offline copy':'Download for offline'),'pill wide mbDownload')
let mobileTransfer
async function mobileDownload(kind,id){
 const pack=mobilePack(kind,id)
 if(!pack||!offlineReady()||!navigator.serviceWorker.controller)return toast('Go online and reload once to prepare downloads')
 if(mobileTransfer)return toast('A download is already running')
 const paths=mobilePackPaths(pack),controller=new AbortController()
 mobileTransfer=controller
 dialog('Download for offline','<div class="mbTransfer">'+pgTag('Training library')+'<h3>'+E(pack.title)+'</h3><progress value="0" max="'+paths.length+'"></progress><p role="status" id="mbCount">Checking saved demos…</p>'+btn('mbCancel','Cancel','pill wide')+'</div>')
 const el=$('#mbCount')
 try{
  const cache=await caches.open(filmVault)
  for(const [i,path] of paths.entries()){
   if(!el.isConnected||controller.signal.aborted)return
   el.textContent='Saving demo '+(i+1)+' of '+paths.length
   if(!await cache.match(path)){
    const r=await fetch(path,{signal:controller.signal})
    if(r.status!==200||!r.headers.get('Content-Type')?.includes('video'))throw Error()
    await cache.put(path,r)
   }
   el.previousElementSibling.value=i+1
  }
  if(!el.isConnected||controller.signal.aborted)return
  const previous=state.packs
  state.packs=[structuredClone(pack),...packList().filter(p=>p.kind!==kind||p.id!==pack.id)]
  try{mobileIndexFilms();save()}catch(e){state.packs=previous;throw e}
  render();await openDownloads();toast('Ready offline')
 }catch(e){
  if(el.isConnected&&!controller.signal.aborted)dialog('Download paused',note('Check your connection and browser storage. Completed demos are kept for your next try.')+mobilePackButton(kind,id)+btn('acctOffline','Manage downloads','text wide'))
 }finally{mobileTransfer=null}
}
// Reference only public paths, never another member’s saved log or account details.
function mobileIndexFilms(){
 const paths=new Set([...packList().flatMap(mobilePackPaths),...(state.keepFilms||[])])
 localStorage.setItem(deviceKey('filmPaths'),JSON.stringify([...paths]))
}
function mobileSharedFilms(){
 const shared=new Set()
 for(const key of Object.keys(localStorage)){
  if(!key.startsWith('gymup:')||!key.endsWith(':filmPaths')||key===deviceKey('filmPaths'))continue
  try{for(const path of JSON.parse(localStorage.getItem(key)))shared.add(path)}catch{}
 }
 return shared
}
async function mobileRemove(i){
 const pack=packList()[i]
 if(!pack)return
 state.packs=packList().filter(x=>x!==pack)
 mobileIndexFilms();save()
 const keep=new Set([...mobileSharedFilms(),...packList().flatMap(mobilePackPaths),...(state.keepFilms||[])])
 const cache=await caches.open(filmVault)
 for(const path of mobilePackPaths(pack))if(!keep.has(path))await cache.delete(path)
 render();await openDownloads()
}
function mobileShelf(){
 if(!packList().length)return ''
 return '<div class="mbShelf">'+packList().map((p,i)=>tile('mbOpen:'+i,'Download',E(p.title),labelCount(p.days.length,'session')+' · '+labelCount(mobilePackPaths(p).length,'demo'))).join('')+'</div>'
}
function mobileView(i){
 const p=packList()[i]
 if(!p)return openDownloads()
 const prog=p.kind==='programme',week=p.kind==='week'
 const current=week&&state.trainingWeek?.id===p.id?state.trainingWeek.days:p.days
 dialog('Offline copy',pgTag(prog?'Programme · Version '+p.version:week?'Weekly plan':'Training library')+'<h3>'+E(p.title)+'</h3>'+
 (prog&&p.locked?note('Reconnect and check your enrolment to resume this programme.'):'')+
 current.map((d,j)=>{
 const played=prog?j<p.done:d.completed,ready=!played&&(!prog||!p.locked&&j===p.done)
 return '<section class="mbDay"><div class="between"><b>'+(prog?'Session '+(j+1)+' · ':'')+(p.kind==='routine'?labelCount(d.moves.length,'exercise'):E(d.title))+'</b><small>'+d.mins+' min</small></div>'+
 '<div class="mbStrip">'+d.moves.map(m=>btn('mbDemo:'+i+'.'+pgMove(m.name).id,demoThumb(m.name),'',m.name)).join('')+'</div>'+
 (played?pgTag('Complete'):ready?btn('mbStart:'+i+'.'+j,'Start session','primary wide orange'):'')+'</section>'
 }).join('')+btn('mbRemove:'+i,'Remove download','text wide'))
}
function mobileStart(i,j){
 const p=packList()[i]
 if(!p)return
 if(state.session)return action('resumeSession')
 if(p.kind==='routine')return action('start',p.id)
 if(p.kind==='week'&&state.trainingWeek?.id===p.id){weekDraft=null;return plannerAction('weekPlanGo',String(j))}
 if(p.kind==='programme'&&(p.done!==j||p.locked))return mobileView(i)
 const s={dayPlan:structuredClone(p.days[j]),plan:-1,start:Date.now(),time:0,done:[]}
 if(p.kind==='programme')Object.assign(s,{programmeId:p.id,programmeDay:j})
 state.session=s;save();render();routine(-1,true)
}
async function mobileLibrary(){
 dialog('Offline library','<div class="mbLoading" role="status">'+inlineLoader()+'Checking downloads…</div>')
 const loading=$('.mbLoading')
 const cache=offlineReady()?await caches.open(filmVault).catch(()=>null):null
 const paths=cache?(await cache.keys()).map(r=>new URL(r.url).pathname):[]
 const saved=exercises.filter(m=>paths.includes(filmPath(m.id)))
 const used=new Set(packList().flatMap(mobilePackPaths)),shared=mobileSharedFilms()
 let size=0
 for(const path of paths){
  const response=await cache.match(path)
  if(response)size+=Number(response.headers.get('content-length'))||(await response.blob()).size
 }
 if(!loading.isConnected)return
 const pass=mobilePass()?.scope===scope?mobilePass():null
 const missing=packList().some(p=>mobilePackPaths(p).some(path=>!paths.includes(path)))
 dialog('Offline library',`<div id="downloadList">
 <section class="mbSpace">${pgTag(mobileDisconnected()?'Offline':'On this browser')}<h3>${mobileSize(size)}</h3><span>${labelCount(paths.length,'demo')} · ${labelCount(packList().length,'plan')}</span></section>
 ${tile('levelSync','RefreshCw','Storage and sync',E(syncLabel()))}
 ${toggleOption('dataSaver','Data saver','Play demos only on tap and load fewer pictures.')}
 ${hub.signed?(pass?note('Offline reopening allowed until '+new Date(pass.until).toLocaleString()+'.')+btn('mbUntrust','Turn off offline reopening','pill wide'):hub.remembered?btn('mbTrust','Allow offline reopening for 24 hours','pill wide'):note('Keep this tab open to train offline. To enable offline reopening, sign in with “Keep me signed in”.')):''}
 ${note('Plans and meals stay on this device while offline. Anyone using this browser profile can see saved demos. Clearing site data removes downloads and unsynced changes.')}
 ${missing?note('Some demos were cleared. Download the plan again when connected.') : ''}
 <h3>Plans</h3>${mobileShelf()||note('Download a workout, your saved week or a joined programme to keep its demos together.')}
 ${btn('nav:Workouts','Browse workouts','primary wide')}
 <h3>Saved demos</h3>${saved.map(m=>'<div class="mbFilm">'+btn('movement:'+m.id,demoThumb(m.name)+'<span>'+E(m.name)+'</span>','movement filmRow')+(used.has(filmPath(m.id))?'<small>In plan</small>':shared.has(filmPath(m.id))&&!state.keepFilms?.includes(filmPath(m.id))?'<small>Shared</small>':circle('mbFilm:'+m.id,'Trash2','Remove '+E(m.name)))+'</div>').join('')||note('No downloads yet.')}
 </div>`)
}

const mobileQuestions=[
 ['sleep','Sleep',['Poor','Fair','Rested']],
 ['energy','Energy',['Low','Okay','High']],
 ['sore','Soreness',['High','Some','None']],
 ['stress','Stress',['High','Moderate','Low']],
 ['drive','Motivation',['Low','Steady','High']]
]
const mobileCheck=()=>state.checkIn?.day===key()?state.checkIn:null
function mobileSuggest(x){
 const signals=mobileQuestions.filter(([k])=>x[k]===0).map(([,label])=>label.toLowerCase())
 const pace=x.sore===0||signals.length>=3?'Recovery':signals.length?'Light':'Steady'
 return {pace,reason:signals.length?'Based on your '+signals.join(', ')+', consider '+(pace==='Recovery'?'a mobility session or a rest day.':'a lighter session.'):'Your answers suggest a steady session.'}
}
function mobilePrompt(){
 const x=mobileCheck()
 return btn('mbCheck',I('HeartPulse',18)+'<span>'+(x?'Today · '+coachMode():'How do you feel?')+'</span>'+I('ChevronRight',15),'mbPrompt')
}
function mobileCheckForm(){
 const x=mobileCheck()
 dialog('Daily check-in',`<form id="mbCheck">
 ${note('For today only. Your answers stay in this browser. You decide whether to adjust your workout.')}
 ${mobileQuestions.map(([k,label,values])=>`<fieldset><legend>${label}</legend><div class="mbChoices">${values.map((v,i)=>`<label><input required type="radio" name="${k}" value="${i}" ${x?.[k]===i?'checked':''}><span>${v}</span></label>`).join('')}</div></fieldset>`).join('')}
 ${submit('Review my day')}</form>${x?btn('mbClear','Remove today’s check-in','text wide'):''}`)
}
function mobileResults(f){
 const x={day:key(),...Object.fromEntries(mobileQuestions.map(([k])=>[k,Number(f[k])]))}
 state.checkIn=x;save();render()
 const suggestion=mobileSuggest(x),pace=coachMode()
 dialog('Your day',`<div class="mbSpace">${pgTag('Session suggestion')}<h3>${pace==='Recovery'?'Mobility or rest':pace==='Light'?'Take it light':'Steady effort'}</h3></div>
 ${note(E(suggestion.reason)+(pace!==suggestion.pace?' Recent training suggests a gentler option.':''))}
 ${note('This is a training preference based on your answers and recent logs. No health readings were used. Your saved plan stays unchanged.')}
 ${btn('coachStart',state.session?'Resume workout':'Review session settings','primary wide orange')}
 ${btn('mbCheck','Edit answers','text wide')}`)
}
let mobileLock=null,lockPending=false
function mobileWakeWanted(){
 return !!(modal.open&&$('#tracker')&&state.session?.start&&state.session?.awake&&state.session?.gymMode&&!document.hidden)
}
async function mobileWake(){
 if(!mobileWakeWanted()){
  const prev=mobileLock;mobileLock=null
  if(prev)await prev.release().catch(()=>{})
  return
 }
 if(mobileLock||lockPending||!navigator.wakeLock)return
 lockPending=true
 try{
  const lock=await navigator.wakeLock.request('screen')
  if(!mobileWakeWanted()){await lock.release();return}
  mobileLock=lock
  lock.addEventListener('release',()=>{if(mobileLock===lock){mobileLock=null;mobileWakeLabel()}})
 }catch{if(state.session)state.session.awake=false;toast('Screen lock unavailable. Check power saving settings.')}
 finally{lockPending=false;mobileWakeLabel()}
}
function mobileWakeLabel(){
 const button=$('[data-do="mbAwake"]')
 if(button)button.textContent=mobileLock?'Screen awake ✓':state.session?.awake&&!state.session?.start?'Awake on resume':'Keep awake'
}
function mobileGymControls(s){
 return `<div class="mbControls">${btn('mbGym',I('Dumbbell',16)+(s.gymMode?'Exit Gym Mode':'Gym Mode'),'pill')}
 ${s.gymMode&&navigator.wakeLock?btn('mbAwake',mobileLock?'Screen awake ✓':'Keep awake','pill'):''}
 ${s.gymMode?btn('mbRest',I('Timer',15)+'Rest','pill'):''}</div>`
}
function mobileGym(s){
 modal.classList.toggle('mbGym',!!s.gymMode)
 mobileWakeLabel();mobileWake()
}
function mobileRest(delta){
 const s=state.session
 if(!s)return
 s.restUntil=Math.max(Date.now(),s.restUntil||0)+delta*1000
 save();updateRest()
}
document.addEventListener('visibilitychange',()=>{if(appReady)mobileWake()})
modal.addEventListener('close',()=>{if(!modal.open){mobileTransfer?.abort();modal.classList.remove('mbGym');mobileWake()}})
function mobileBuzz(){
 if(profileOptions().haptic&&navigator.vibrate)navigator.vibrate(18)
}
let installEvent
const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone||!!bridge()
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e})
window.addEventListener('appinstalled',()=>{installEvent=null;toast('Gym Up installed')})
function mobileInstall(){
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1
 const guide=ios?['Open Gym Up in Safari.','Tap Share and choose Add to Home Screen.','Turn on Open as Web App if offered, then tap Add.']:['Open this page in Chrome or Edge.','Open the browser menu and choose Install app or Add to Home screen.','Confirm and launch Gym Up from your device.']
 dialog('Gym Up on your device',`<div class="mbInstall"><img src="/gymup.png" alt=""><h3>Gym Up</h3><small>${installed()?'App view active':'A shortcut to your training'}</small></div>
 ${installed()?note('You’re already using the app view.'):installEvent?btn('mbPromptInstall',I('Download',18)+'Install Gym Up','primary wide orange'):guide.map((v,i)=>jRow('0'+(i+1),v)).join('')}
 ${note('Sign in when connected and save a workout for offline use. Downloads and private photos may be separate from your browser.')}
 ${btn('acctOffline','Offline library','pill wide')}`)
}
async function mobileAction(a,arg=''){
 const [id,index]=arg.split('.'),s=state.session
 switch(a){
 case 'mbInstall':return mobileInstall()
 case 'mbPromptInstall':{
  const prompt=installEvent;installEvent=null
  if(!prompt)return mobileInstall()
  await prompt.prompt()
  if((await prompt.userChoice).outcome==='accepted')closeModal()
  else mobileInstall()
  break
 }
 case 'mbTrust':return confirmAction('Allow offline reopening?','For up to 24 hours, anyone with this browser could see local records offline, even if you end this session remotely. Use a private device only. Signing out here clears access.','mbConfirm','Allow on this device')
 case 'mbConfirm':case 'mbUntrust':return mobileTrust(a==='mbConfirm')
 case 'mbPack':return mobileDownload(id,index)
 case 'mbCancel':mobileTransfer?.abort();return openDownloads()
 case 'mbOpen':return mobileView(+id)
 case 'mbStart':return mobileStart(+id,+index)
 case 'mbDemo':return showFilm(exercises[+index].name,'mbOpen:'+id)
 case 'mbRemove':return confirmAction('Remove this download?','This removes this offline copy and demos not needed by your other downloads. Your training history stays intact.','mbRemoveYes:'+id,'Remove')
 case 'mbRemoveYes':return mobileRemove(+id)
 case 'mbFilm':return storeFilm(+id,false)
 case 'mbCheck':return mobileCheckForm()
 case 'mbClear':delete state.checkIn;return commit('Check-in removed')
 case 'mbGym':s.gymMode=!s.gymMode;if(!s.gymMode)s.awake=false;save();drawTracker(s);modal.scrollTop=0;return
 case 'mbAwake':s.awake=!s.awake;save();mobileWakeLabel();return mobileWake()
 case 'mbRest':return mobileRest(60)
 case 'mbMore':return mobileRest(15)
 case 'mbLess':return mobileRest(-15)
 }
}
// Use one finger and ignore interactive controls, horizontal carousels and forms.
let mobileTouch,mobileRefreshing=false
function mobileMotion(){return !document.documentElement.classList.contains('stillUI')&&!matchMedia('(prefers-reduced-motion: reduce)').matches}
function mobileEntrance(){
 if(!mobileMotion()||!matchMedia('(max-width:760px)').matches||isEntry())return
 main.querySelector('.intro')?.animate([{opacity:.55,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:220,easing:'ease-out'})
}
function mobileHint(text){
 let e=$('#mbPull')
 if(!e){e=document.createElement('div');e.id='mbPull';e.setAttribute('role','status');document.body.append(e)}
 e.hidden=!text;e.textContent=text
}
async function mobileRefresh(){
 if(working||sending||mobileRefreshing)return
 if(!navigator.onLine)return toast('Offline · Changes stay on this device')
 mobileRefreshing=true;mobileHint('Refreshing…');document.body.classList.add('mbRefreshing')
 try{
  await flushProgress();await sync()
  if(!modal.open&&!isEntry()&&!document.activeElement?.matches('input,textarea,select'))render()
  toast(offline?'Unable to refresh':pending.length?'Changes still pending':'Updated')
 }finally{mobileRefreshing=false;document.body.classList.remove('mbRefreshing');mobileHint('')}
}
document.addEventListener('touchstart',e=>{
 if(mobileTouch&&!mobileRefreshing)mobileHint('')
 mobileTouch=null
 if(!appReady||isEntry()||mobileRefreshing||e.touches.length!==1||!matchMedia('(max-width:760px)').matches)return
 const t=e.target
 if(t.closest('button,input,label,select,a,textarea,video,#hero,[contenteditable],.discussion,.segments,.feedNav,.trainBar,.carousel,.heroNav,details,.plot'))return
 const point=e.touches[0]
 if(modal.open&&!t.closest('.dialogHead')||!modal.open&&(point.clientX<26||point.clientX>innerWidth-26))return
 for(let n=t;n&&n!==document.body;n=n.parentElement)if(n.scrollWidth>n.clientWidth+2&&/(auto|scroll)/.test(getComputedStyle(n).overflowX))return
 mobileTouch={x:point.clientX,y:point.clientY,top:scrollY<2,sheet:modal.open}
},{passive:true})
document.addEventListener('touchmove',e=>{
 if(!mobileTouch||e.touches.length!==1)return
 const dy=e.touches[0].clientY-mobileTouch.y,dx=e.touches[0].clientX-mobileTouch.x
 if(!mobileTouch.sheet&&mobileTouch.top&&dy>32&&dy>2*Math.abs(dx))mobileHint(dy>95?'Release to refresh':'Pull to refresh')
},{passive:true})
document.addEventListener('touchcancel',()=>{mobileTouch=null;if(!mobileRefreshing)mobileHint('')},{passive:true})
document.addEventListener('touchend',e=>{
 const t=mobileTouch;mobileTouch=null
 if(!t)return
 mobileHint('')
 if(e.touches.length)return
 const dx=e.changedTouches[0].clientX-t.x,dy=e.changedTouches[0].clientY-t.y
 if(t.sheet){if(modal.open&&dy>85&&Math.abs(dx)<45&&!modal.querySelector('form'))closeModal();return}
 if(modal.open)return
 if(t.top&&dy>95&&dy>2*Math.abs(dx))return mobileRefresh()
 if(Math.abs(dx)<90||Math.abs(dy)>34)return
 const pages=Object.keys(primaryNav),i=pages.indexOf(page),next=pages[i+(dx>0?-1:1)]
 if(i>=0&&next)navigate(next)
},{passive:true})
document.addEventListener('focusin',e=>{
 const el=e.target
 if(!matchMedia('(max-width:760px)').matches||!el.matches('input:not([type=checkbox],[type=radio]),textarea'))return
 setTimeout(()=>{if(document.activeElement===el)el.scrollIntoView({block:'nearest'})},310)
})
function mobileKeyboard(){
 const v=window.visualViewport
 if(!v)return
 document.documentElement.style.setProperty('--mbVisible',Math.round(v.height)+'px')
 document.body.classList.toggle('mbKeyboard',v.height<window.innerHeight*.75&&!!document.activeElement?.matches('input,textarea'))
}
window.visualViewport?.addEventListener('resize',mobileKeyboard)
mobileKeyboard()
