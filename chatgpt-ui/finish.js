'use strict'
// Entry, navigation, local preferences, 4-step survey, standalone PHP Auth, and Gym Owner / Admin Desk.
let appReady=false,scope='guest',draft=null,stage=0,destination='',flowReturn='',startedNative=false,authMode='login'
const navTitles={Today:'Today',Workouts:'Train',Nutrition:'Food',Dashboard:'Progress',Discover:'Gyms',Community:'Discover',Creators:'People',Marketplace:'Marketplace',Settings:'Settings'}
const primaryNav={Today:'Today',Workouts:'Train',Community:'Discover',Nutrition:'Food',Dashboard:'Progress'}
const deviceKey=k=>scope==='guest'&&k==='logs'?'gymup:v1':scope==='guest'&&k==='shop'?'gymup:shop':'gymup:'+scope+':'+k
const localRead=(k,def)=>{try{return JSON.parse(localStorage.getItem(deviceKey(k))||'null')??def}catch{return def}}
const isEntry=()=>page==='SignIn'||page==='Setup'
const profileOptions=()=>({start:'Today',motion:true,partners:true,food:true,training:true,community:true,gyms:true,creator:true,orders:true,...state.options})
function applyOptions(){document.documentElement.classList.toggle('stillUI',!profileOptions().motion)}
const logo=()=>'<div class="brand"><img src="mark.svg" alt="">GYM UP</div>'
const goBack=()=>btn('uback',I('ChevronLeft',17)+'Back','text')
const signOut=()=>btn('usignout',I('LogOut',18)+' Sign out','exitAccount')
function defaultScreen(){return Object.hasOwn(pages,profileOptions().start)?profileOptions().start:'Today'}
function readRoute(){
 let name=location.hash.slice(1).split('/')[0]
 if(name==='Progress')return 'Dashboard'
 return Object.hasOwn(navTitles,name)||['Setup','SignIn'].includes(name)?name:defaultScreen()
}
function replaceRoute(name){history.replaceState(null,'',location.pathname+'#'+name)}
async function refreshSharedPages(){
 if(!['Marketplace','Creators','Community','Workouts','Today','Discover'].includes(page)||working||modal.open||!appReady)return
 await sync()
 if(['Marketplace','Creators','Community','Workouts','Today','Discover'].includes(page)&&!working&&!modal.open&&!document.activeElement?.matches('input,textarea,select'))render()
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshSharedPages()})
function openScreen(name){
 if(name==='Workouts'&&location.hash==='#Workouts/programmes')trainFilter.view='Programmes'
 closeModal();page=name;week=0;studio=false
 applyOptions();render();mobileEntrance()
 if((Date.now()-lastFeedAt>10000||location.hash.includes('/post/'))&&['Marketplace','Community','Creators','Workouts','Today','Discover'].includes(name))refreshSharedPages()
 window.scrollTo(0,0)
 if(!isEntry()){
  if(!startedNative&&bridge()){startedNative=true;deviceSend('ready');syncPhone();if(smartPhone())deviceSend('routeReady')}
  openDeepLink();clubLink()
 }
}
function navigate(name,replace=false){
 if(!Object.hasOwn(navTitles,name))return
 if(!state.onboarded)return startSurvey()
 if(replace)replaceRoute(name)
 changePage(name)
 openScreen(name)
}
function route(){
 if(!appReady)return
 const n=readRoute()
 if(n==='SignIn'){openScreen('SignIn');return}
 if(n==='Setup'||!state.onboarded){
  if(!state.onboarded&&n!=='Setup'&&!localRead('setup',null)){
   destination=location.hash.slice(1);openScreen('SignIn');return
  }
  return startSurvey()
 }
 openScreen(n)
}
window.addEventListener('hashchange',route)
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})

function loadDevice(){
 scope=hub.scope||(hub.signed?hub.me||'signed':'guest')
 const serverState=hub.signed&&hub.savedState?hub.savedState:null
 const old=localRead('logs',null)
 state=hub.signed?restoreProgress(old,hub.localOnly?old:serverState):(old||initial(false))
 if(!serverState&&old?.seed&&!old.personal&&!old.onboarded&&old.name==='Tobi'&&old.goal===5&&old.cal===2400&&old.workouts?.length===9&&old.meals?.length===3){
  const fixture=initial(true)
  const shift=(Date.parse(old.start)-Date.parse(fixture.start))/86400000
  const shifted=rows=>rows.map(r=>({...r,day:new Date(Date.parse(r.day)+shift*86400000).toISOString().slice(0,10)}))
  if(Number.isInteger(shift)&&JSON.stringify(old.workouts)===JSON.stringify(shifted(fixture.workouts))&&JSON.stringify(old.meals)===JSON.stringify(shifted(fixture.meals))){
   state={...old,workouts:[],meals:[],seed:false,joined:false,name:'Athlete',start:key()}
  }
 }
 if(!old&&!serverState?.name)state.name=hub.userName?hub.userName.split(' ')[0]:'Athlete'
 if(state.personal?.experience==='Getting started')state.personal.experience='New to training'
 restoreArea()
 // Old numeric bookmarks cannot be safely matched after reordering branches.
 if(state.saved.some(x=>typeof x==='number')||Object.keys(state.visits).some(x=>/^\d+$/.test(x))){
  state.legacyGymChoices={saved:state.saved,visits:state.visits}
  state.saved=state.saved.filter(x=>typeof x==='string')
  state.visits=Object.fromEntries(Object.entries(state.visits).filter(([x])=>!/^\d+$/.test(x)))
 }
 localShop=localRead('shop',freshShop())
 slide=state.session?.dayPlan?0:state.session?.plan??recommendation({...prefs(),place:state.place})
 applyOptions()
}

async function launch(){
 await sync();restoreActiveTab();mobileCatalogue();loadDevice()
 if(state.checkIn?.day!==key())delete state.checkIn
 betaStartupTime=performance.now();appReady=true;document.body.classList.remove('booting');finishSplash();window.syncGymChrome?.()
 if(hub.signed){mobileReconcile();save();flushProgress()}
 if(location.hash.startsWith('#Recover/')){
  const [,token,mail]=location.hash.split('/')
  replaceRoute('SignIn');openScreen('SignIn')
  if(mail&&token)recoveryForm(token,decodeURIComponent(mail))
  return
 }
 if(new URLSearchParams(location.search).has('checkout')){
  const id=new URLSearchParams(location.search).get('checkout')
  replaceRoute('Marketplace')
  if(hub.signed&&order(id)){openScreen('Marketplace');hubAction('xverify',id);return}
 }
 let requested=readRoute()
 if(requested==='SignIn'){openScreen('SignIn');return}
 if(!state.onboarded){
  destination=location.hash.slice(1)
  if(['Setup','SignIn'].includes(requested))destination=''
  if(localRead('setup',null)||requested==='Setup'||(hub.signed&&!state.onboarded))startSurvey()
  else openScreen('SignIn')
 }else route()
}

function headerView(){
 document.title='Gym Up — '+navTitles[page]
 const current=['Discover','Marketplace','Creators'].includes(page)?'Community':page
 window.updateGymHeader?.(navTitles[page],Object.keys(primaryNav).indexOf(current))
 const nav=$('header nav'),account=$('#account')
 // Keep the five buttons and the decoded profile image mounted across renders.
 if(!nav.childElementCount){
  nav.innerHTML=Object.entries(primaryNav).map(([name,label])=>btn('nav:'+name,I(name==='Community'?'Compass':pages[name],18)+'<span>'+label+'</span><span class="short">'+label+'</span>','',label)).join('')
 }
 for(const tab of nav.children){
  const active=tab.dataset.do==='nav:'+current
  tab.classList.toggle('active',active)
  if(active)tab.setAttribute('aria-current','page')
  else tab.removeAttribute('aria-current')
 }
 if(!account.childElementCount){
  account.innerHTML=circle('nav:Marketplace','ShoppingBag','Marketplace')+circle('alerts','Bell','Notifications')+btn('umenu',I('ChevronDown',16),'profile','Account menu')
 }
 account.querySelector('[data-do="alerts"]').classList.toggle('new',hasUpdates())
 const profile=account.querySelector('.profile'),face=profile.querySelector('.avatar')
 const template=document.createElement('template')
 template.innerHTML=privateAvatar()
 const next=template.content.firstElementChild
 if(next.matches('img'))next.loading='eager'
 if(!face)profile.prepend(next)
 else if(!face.isEqualNode(next))face.replaceWith(next)
}

const tile=(a,icon,title,detail='')=>btn(a,`<span class="menuIcon">${I(icon,19)}</span><span>${title}${detail?`<small>${E(detail)}</small>`:''}</span>${I('ChevronRight',17)}`,'menuRow')
const canOpenDesk=()=>hub.signed&&['GYM_STAFF','OPERATOR'].includes(hub.userRole)

function menuSheet(){
 const places=[['Discover','MapPin','Gyms'],['Marketplace','ShoppingBag','Marketplace'],['Creators','Users','People'],['Settings','Settings','Settings']]
 dialog('Menu',`<div class="sheetBody">
 ${btn('nav:Dashboard',privateAvatar()+`<span><strong>${E(privateName())}</strong><small>${hub.signed?E(hub.userEmail||'Signed in'):'Guest on this device'}</small></span>`+I('ChevronRight',18),'personSummary')}
 <div class="quickAppearance">${themeControl()}</div>
 <div class="menuTiles">${places.map(([d,ic,t])=>btn('nav:'+d,I(ic,21)+t,page===d?'here':'')).join('')}</div>
 ${hub.userRole==='OPERATOR'?tile('udesk','ShieldCheck','Admin & Moderation Desk','Review listings and reports'):''}
 ${tile('brDesk','Building2',hub.userRole==='OPERATOR'?'Branch approvals':'Gym desk')}${tile('brAttendance','CalendarDays','My attendance')}${tile('pgStudio','Layers','Creator Studio')}${tile('xorders','Package','My orders')}${tile('xstudio','Store','Seller studio')}${tile('pHealth','HeartPulse','Health connections')}${tile('uhelp','CircleHelp','Help & privacy')}
 ${hub.signed?signOut():btn('uauth',I('LogIn',17)+'Sign in or switch role','primary wide')}</div>`)
 modal.classList.add('sheet')
}

function hasUpdates(){return !ccQuiet()&&inboxRows().some(x=>!x.read)}
function ordersToken(){return allOrders().map(o=>o.id+o.status).join(',')+'-'+(hub.messages||[]).length}
function showUpdates(){
 inboxTab='All';drawInbox()
 if(hub.signed)task(async()=>{await sync();if(modal.querySelector('.clubAlert')||$('#modalTitle')?.textContent==='Notifications'){headerView();drawInbox()}})
}
const toggleOption=(k,title,detail)=>`<label class="toggleRow"><span>${title}<small>${detail}</small></span><input type="checkbox" role="switch" data-pref="${k}" ${profileOptions()[k]?'checked':''}></label>`

function settingsPage(){
 const o=profileOptions(),p=prefs()
 return head(I('Settings',15)+'My account','Settings',btn('nav:Dashboard',I('ChartSpline',17)+'Progress','pill'))+
 `<div class="settingsLayout">
 <div class="settingStack"><section class="card settingGroup"><div class="settingAccount">${privateAvatar()}<div><h2>${E(privateName())}</h2><small>${hub.signed?E(hub.userEmail)+' · <span id="cloudStatus">'+E(syncLabel())+'</span>':'Guest profile · This device'}</small></div>${circle('pEdit','Pencil','Edit private profile')}</div>
 ${tile('levelSync','RefreshCw','Storage & sync',syncLabel())}
 ${hub.signed?tile('acctHome','ShieldCheck','Privacy & security','Password, devices and profile visibility'):tile('acctReview','ShieldCheck','Privacy review','Health, AI and device permissions')}
 ${tile('xmember','UserRound',hub.me?'Community profile':hub.signed?'Create community profile':'Sign in for community',hub.me?'Manage profile details':'For posting, following and selling')}
 ${canOpenDesk()?tile('udesk','ShieldCheck',hub.userRole==='OPERATOR'?'Admin & Moderation Desk':'Gym Owner Desk','Confirm gym visits & review listings'):''}
 ${hub.showDemoRoster?tile('uauth','UserRoundCog','Switch demo account'):''}
 ${hub.signed?signOut():btn('uauth',I('LogIn',17)+'Sign in or create account','primary wide')}</section>
 <section class="card settingGroup"><h2>Training & health</h2>
 ${tile('levelRank','Trophy','Training badge',rankTitle())}
 ${tile('levelPick','SlidersHorizontal','Training experience',p.experience+' · Private')}
 ${tile('uquiz','ListChecks','Training preferences',(state.place||'Gym')+' · '+p.focus)}
 ${tile('pGoals','Target','Fitness & nutrition goals',state.goal+' sessions per week · '+number(state.cal)+' kcal daily')}
 ${tile('pEdit','Scale','Body details & units',p.unit==='kg'?'Kilograms':'Pounds')}
 ${tile('pHealth','HeartPulse','Health connections',healthData()?nativeData?deviceName()+' active':'Imported on this device':'Apple Health and Health Connect')}</section></div>
 <div class="settingStack preferences"><section class="card settingGroup lookSettings"><h2>Appearance</h2>
 ${themeControl()}
 ${tile('lookWidgets','PanelsTopLeft','Today widgets',todayWidgets().enabled.length+' visible · Choose and arrange cards')}
 ${toggleOption('motion','Motion effects','Animate charts, the logo and page transitions.')}</section>
 <section class="card settingGroup"><h2>App preferences</h2>
 <label class="landingChoice">Open Gym Up on<select id="landingChoice">${Object.keys(pages).map(x=>`<option value="${x}" ${x===o.start?'selected':''}>${navTitles[x]}</option>`).join('')}</select></label>
 </section>
 <section class="card settingGroup"><h2>In-app notifications</h2>
 ${tile('rpSettings','Clock3','Schedule reminders',state.reminders?rhythmSummary(rpDefaults()):'Training, meals and quiet hours')}
 ${toggleOption('partners','Training partners','Group messages, invitations and shared sessions.')}
 ${toggleOption('food','Meal reminders','Show scheduled meals in the bell.')}
 ${toggleOption('training','Training updates','Show workouts and challenges in the bell menu.')}
 ${toggleOption('gyms','Gyms','Visits, branch decisions and announcements.')}
 ${toggleOption('community','Community','New followers and replies to your posts.')}
 ${toggleOption('creator','Creator','Programme enrolments, ratings and completions.')}
 ${toggleOption('orders','Marketplace updates','Show order activity in the bell menu.')}</section>
 <section class="card settingGroup"><h2>Data & offline</h2>
 ${bridge()?tile('rcLock','LockKeyhole','App lock',lockDetail()):''}
 ${tile('mbInstall','Smartphone','Gym Up on your device',installed()?'Using app view':'Add to Home Screen')}
 ${tile('acctOffline','Download','Offline library','Plans, demos, data saver and sync')}
 ${navigator.vibrate?toggleOption('haptic','Vibration','A short pulse when you complete a set.') : ''}
 ${hub.signed?tile('acctRefresh','RefreshCw','Sync now','Send changes and load your latest account data'):''}</section>
 <section class="card settingGroup"><h2>Support & data</h2>${tile('acctBeta','MessageCircle','Gym Up beta','Test features, report problems and read replies')}${hub.userRole==='OPERATOR'?tile('acctDesk','ShieldCheck','Feedback inbox','Open beta reports'):''}${tile('uhelp','ShieldCheck','Help & privacy') }${tile('export','Download','Export personal data',hub.signed?'Workouts, meals, preferences and orders':'Download your local fitness records as JSON') }${tile('reset','Trash2','Clear local data','Remove this profile’s data from this device')}</section></div>
 </div>`
}

function authModal(mode=authMode){
 authMode=mode
 const isLogin=mode==='login'
 const demos=[
  ['femi@gymup.ng','Femi Ogunleye','Member · Abeokuta'],
  ['ada@gymup.ng','Ada Okafor','Coach & Seller'],
  ['forge@gymup.ng','Forge Fitness','Gym Owner Desk'],
  ['ops@gymup.ng','Pilot Ops','Admin & Moderation']
 ]
 dialog(isLogin?'Sign in to Gym Up':'Create your account',`
  <div class="authTabs">
   ${btn('utab:login','Sign in',isLogin?'picked':'')}
   ${btn('utab:register','Create account',!isLogin?'picked':'')}
  </div>
  <form id="${isLogin?'u-login':'u-register'}">
   ${!isLogin?input('Full name','displayName','','required minlength="2" maxlength="60" placeholder="e.g. Tobi Adeyemi"'):''}
   ${input('Email address','email','','required type="email" autocomplete="email" placeholder="you@example.com"')}
   ${input('Password','password','',isLogin?'required type="password" autocomplete="current-password"':'required type="password" minlength="10" maxlength="72" autocomplete="new-password" placeholder="At least 10 characters"')}
   <label class="opt" style="margin:10px 0"><input type="checkbox" name="remember"><span>Keep me signed in for 14 days<small>Use only on a personal device.</small></span></label>
   ${!isLogin?`<label class="opt" style="margin:10px 0"><input type="checkbox" name="adult" required><span>I am 18 or older and accept the Gym Up privacy notice.</span></label>`:''}
   ${!isLogin?'<details class="note"><summary>Read the privacy notice</summary>'+privacyCopy+'</details>':hub.recoveryAvailable?btn('uforgot','Forgot password?','text wide'):note('Password reset by email is currently unavailable.')}
   ${submit(isLogin?'Sign in':'Create account & start')}
  </form>
  ${hub.showDemoRoster===true?`<div class="demoRoster">
   <small class="caption">Local preview accounts</small>
   <div class="demoGrid">
    ${demos.map(([em,nm,rl])=>`<button type="button" class="demoCard" data-do="udemo:${em}"><b>${E(nm)}</b><small>${E(rl)}</small></button>`).join('')}
   </div>
  </div>`:''}`)
}

let recoveryDetails=null
function recoveryForm(token,email){
 recoveryDetails=token?{token,email}:null
 const fields=token?input('New password','password','','required type="password" minlength="10" maxlength="72" autocomplete="new-password"')+input('Confirm password','password_confirmation','','required type="password" minlength="10" maxlength="72" autocomplete="new-password"'):input('Email address','email','','required type="email" autocomplete="email"')
 dialog(token?'Choose a new password':'Reset password','<form id="u-recovery">'+fields+submit(token?'Save password':'Send reset link')+'</form>')
}
async function authSubmit(form,f){
 task(async()=>{
  if(form.id==='u-recovery'){
   const token=recoveryDetails
   const r=await gymFetch(token?'/api/auth/recover':'/api/auth/forgot',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({...f,...token})})
   if(!r.ok)throw Error((await r.json()).error||'Please try again later.')
   recoveryDetails=null
   if(token){location.replace('/#SignIn');location.reload();return}
   dialog('Check your email',note('If an account exists, a reset link will arrive shortly.')+btn('uauth','Back to sign in','primary wide'));return
  }
  const isLogin=form.id==='u-login'
  const url=isLogin?'/api/auth/login':'/api/auth/register'
  const payload=isLogin
   ?{email:f.email,password:f.password}
   :{email:f.email,password:f.password,displayName:f.displayName,isAdultConfirmed:!!f.adult}
  payload.remember=!!f.remember
  const res=await gymFetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
  const data=await res.json()
  if(!res.ok)throw Error(data.error||'Authentication failed.')
  closeModal()
  const next=destination||(!isEntry()&&page!=='Settings'?page:'')
  history.replaceState(null,'',location.pathname+location.search+(next?'#'+next:''))
  location.reload()
 })
}

function openDeskModal(){
 const visits=hub.incomingVisits||[]
 const mod=hub.moderation
 dialog(hub.userRole==='OPERATOR'?'Admin & Moderation Desk':'Gym Owner Desk',`
  ${note(hub.userRole==='OPERATOR'
   ?'Operator controls: verify NAFDAC-held supplements, triage community reports, and confirm gym visit bookings.'
   :'Manage incoming member visit bookings for your gym. Private member workouts and calorie logs remain strictly private.')}
  ${tile('brDesk','Building2','Branch approvals & visits','Check claims, manage branches and respond to visits')}
  ${mod?`
   ${creatorReview()}<details class="deskSection"><summary>Email recovery · ${hub.recoveryAvailable?'Enabled':'Off'}</summary>
   ${Object.entries(mod.emailChecks||{}).map(([name,ok])=>`<div class="item">${I(ok?'Check':'X',16)}${E(name)}</div>`).join('')}
   ${note('These checks cover configuration. Verify delivery in a test inbox before inviting members.')}</details>
   <div class="deskSection">
    <h3>Regulated Listings Held in Review (${mod.reviewItems.length})</h3>
    ${mod.reviewItems.length?mod.reviewItems.map(it=>`<div class="item"><div class="symbol">${I('Shield')}</div><div class="grow"><b>${E(it.title)}</b><small>${cash(it.price)} · ${E(it.category)} · Seller: ${E(member(it.owner).name)}</small></div><div class="deskActions">${btn('umod:'+it.id+'_Listed','Approve','miniBtn orange')}${btn('umod:'+it.id+'_Archived','Archive','miniBtn ghost')}</div></div>`).join(''):empty('No listings waiting for review.')}
   </div>
   <div class="deskSection">
    <h3>Open Community Reports (${mod.reports.length})</h3>
    ${mod.reports.length?mod.reports.map(r=>`<div class="item"><div class="symbol">${I('Flag')}</div><div class="grow"><b>${E(r.reason)}</b><small>${E(r.targetType)} · Reported by ${E(r.reporter)}</small><p class="copy">${E(r.preview||'Content unavailable')}</p></div><div class="deskActions">${btn('ureport:'+r.id+'_1','Hide content','miniBtn orange')}${btn('ureport:'+r.id+'_0','Dismiss','miniBtn ghost')}</div></div>`).join(''):empty('No open moderation reports.')}
    ${mod.history?.length?'<details><summary>Recent decisions</summary>'+mod.history.map(r=>note(E(r.target_type)+' · '+E(r.status)+' · '+dateLabel(r.updated_at))).join('')+'</details>':''}
   </div>`:''}`)
}

function help(){
 dialog('Help & privacy',`<div class="helpText">${tile('acctNotice','ShieldCheck','Privacy notice','Data, permissions and your choices')}${tile('acctBeta','MessageCircle','Beta support','Report a problem or read a reply')}<h3>Where is my information?</h3>${note('In Guest mode, workouts, meals, goals and imported Apple Health data stay on this device. When signed in, your training profile, goals, weekly plan, workouts, meals and usual meals sync to your account. Apple Health imports, body measurements and private photos stay on this device.')}
 <h3>What does sign-in do?</h3>${note('Sign in unlocks cross-device backup, live gym visit bookings, community posts, follows, comments, Marketplace orders, and Seller studio.')}
 <h3>How does Scan & Track Calories work?</h3>${note('Optional AI photo analysis sends a cropped photo to Gym Up and Google Gemini. You can also scan on this device, search the food library or look up a barcode. Portion estimates are always reviewed by you before saving.')}
 <h3>How do I change my plan?</h3>${note('Open Settings, then Training preferences to update your answers. Fitness and nutrition goals are editable targets, not a medical prescription.')}
 <h3>How do health connections work?</h3>${note('Import an Apple Health snapshot locally or choose permissions in a compatible native Gym Up build. Live readings stay in memory.')}</div>`)
}

function resetDevice(){
 if(pending.length){toast('Sync pending changes before clearing this device.');return}
 if(mobilePass()?.scope===scope)localStorage.removeItem(mobilePassKey)
 sessionStorage.removeItem('gymup:active')
 if(bridge())deviceSend('reminders',{schedule:null})
 jClearPhotos();clearHealth();clearLocalShop()
 localStorage.removeItem(deviceKey('filmPaths'));localStorage.removeItem(deviceKey('programmeDraft'));localStorage.removeItem(deviceKey('browseArea'));localStorage.removeItem(deviceKey('logs'));localStorage.removeItem(deviceKey('setup'))
 if(hub.signed){location.reload();return}
 state=initial(false);state.name='Athlete';slide=0;series='mins';period=7;pickedDay=0
 destination='';flowReturn='';draft=null;startSurvey()
}

function uiAction(a,id){
 switch(a){
 case 'umenu':menuSheet();break
 case 'uhelp':help();break
 case 'uforgot':recoveryForm();break
 case 'uauth':authModal('login');break
 case 'utab':authModal(id);break
 case 'udemo':
  task(async()=>{
   const res=await gymFetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:id,demoSwitch:true})})
   if(!res.ok)throw Error('Could not switch demo account.')
   closeModal();location.hash='#Today';location.reload()
  });break
 case 'usignout':
  if(pending.length||state.session)return confirmAction('Sign out on this device?', 'Unfinished sessions and pending changes stay in this browser. Sign in with this account again to continue.','uconfirmedSignout','Sign out')
 case 'uconfirmedSignout':
  task(async()=>{
   const result=await gymFetch('/api/auth/logout',{method:'POST'})
   if(!result.ok)throw Error('Could not sign out. Please try again.')
   closeModal();accountExit()
  });break
 case 'udesk':hub.userRole==='OPERATOR'?openDeskModal():clubDesk();break
 case 'uvconfirm':
  task(async()=>{await update({op:'confirm_visit',id,status:'CONFIRMED'});openDeskModal();toast('Visit confirmed')});break
 case 'umod':{
  const [itemId,st]=id.split('_')
  task(async()=>{await update({op:'moderate_item',id:itemId,status:st});openDeskModal();render();toast('Listing '+st.toLowerCase())});break}
 case 'ureport':{
  const [repId,hideFlag]=id.split('_')
  task(async()=>{await update({op:'resolve_report',id:repId,hide:hideFlag==='1'});openDeskModal();render();toast('Report resolved')});break}
 case 'usignin':flowReturn=page;replaceRoute('SignIn');openScreen('SignIn');break
 case 'ucontinue':if(state.onboarded)navigate(flowReturn||defaultScreen(),true);else startSurvey();break
 case 'uquiz':flowReturn='Settings';startSurvey(true);break
 case 'uback':
  if(stage>0){stage--;saveSurvey();surveyContent()}
  else if(state.onboarded){dropSurvey();navigate('Settings',true)}
  else{replaceRoute('SignIn');openScreen('SignIn')}
  break
 case 'ucancel':dropSurvey();navigate('Settings',true);break
 case 'uoption':draft[optionKey()]=choices()[Number(id)][0];saveSurvey();updateChoices();break
 case 'uretry':location.reload();break
 }
}

document.addEventListener('change',e=>{
 const el=e.target
 if(!el.dataset.pref&&el.id!=='landingChoice')return
 const k=el.dataset.pref||'start'
 state.options={...profileOptions(),[k]:k==='start'?el.value:el.checked}
 if(k==='motion')localStorage.setItem('gymup:reduceMotion',el.checked?'0':'1')
 applyOptions();save();headerView();toast('Preference saved')
})

function entryView(){
 $('#account').replaceChildren()
 document.body.classList.add('entrance')
 document.title='Gym Up — '+(page==='Setup'?'Set up your profile':'Sign in')
 const welcome=page==='SignIn'
 main.innerHTML=`<div class="entryLayout ${welcome?'welcome':'intake'}">
 <div class="poster">${photo('welcome','runner')}<div class="posterTop">${logo()}${circle('uhelp','CircleHelp','Help & privacy')}</div>
 <div class="posterCopy"><div>Show up<em>.</em></div><div>Level up<em>.</em></div></div></div>
 <section class="entryRight"><div class="entryTop">${logo()}${btn('uhelp',I('CircleHelp',17)+'Help','text')}</div><div id="entryContent"></div>
 <div class="entryFoot">${btn('uhelp',I('LockKeyhole',14)+'Privacy & help','text')}</div></section></div>`
 if(welcome){
  const auth=hub.signed
   ?btn('ucontinue',state.onboarded?'Continue to Gym Up':'Set up my profile','primary authMain orange')
   :btn('uauth',I('LogIn',20)+'Sign in or create account','primary authMain orange')
  $('#entryContent').innerHTML=`<div class="welcomeBody"><div class="entryMark"><img src="mark.svg" alt=""></div><h1>${hub.signed?'Welcome back':'Welcome to Gym Up'}<em>.</em></h1>
  <p>${hub.signed?'Signed in as '+E(hub.userName||hub.userEmail)+'. '+(state.onboarded?'Pick up where you left off.':'A few quick questions will shape your training week.'):'Track your training, scan meals and find your fitness community across Nigeria.'}</p>
  ${offline?note('Shared features are offline. Continue as a guest or try again.'):''}
  ${offline?btn('uretry','Try again','primary authMain'):auth}
  ${hub.signed?signOut():`<div class="orLine">or</div>${btn('ucontinue',state.onboarded?'Resume guest profile':'Continue as guest','authMain alt')}
  <small>Guest activity stays on this device · Sign in to sync workouts and meals.</small>`}</div>`
 }else surveyContent()
}

const focuses=[['Build strength','Dumbbell'],['Build muscle','BicepsFlexed'],['Improve endurance','Activity'],['Stay consistent','CalendarCheck'],['Improve mobility','PersonStanding'],['General fitness','HeartPulse']]
const levels=[
 ['New to training','Footprints','I’m learning the movements.'],
 ['Beginner','Dumbbell','I know the basics and want guidance.'],
 ['Intermediate','ChartNoAxesColumn','I train regularly and can follow a plan.'],
 ['Advanced','Layers','I adapt my own training blocks.'],
 ['Competitive','Trophy','I train for an event or sport.']
]
const venues=[['Gym','Building2','Weights, benches and machines'],['Home','House','Bodyweight exercises and simple equipment'],['Outdoors','Trees','Walking, running and open spaces']]
const choices=()=>[focuses,levels,venues,Array.from({length:7},(_,i)=>[i+1])][stage]
const optionKey=()=>['focus','experience','place','sessions'][stage]
function recommendation(x){
 if(x.focus==='Improve mobility')return 4
 if(x.place==='Outdoors'||x.focus==='Improve endurance'&&x.place!=='Home')return 2
 if(['New to training','Getting started'].includes(x.experience))return 3
 if(x.experience==='Beginner'||x.place==='Home')return 6
 if(x.experience==='Competitive'&&x.focus==='Stay consistent')return 5
 return x.focus==='Build muscle'?1:0
}
function saveSurvey(){
 if(!state.onboarded)localStorage.setItem(deviceKey('setup'),JSON.stringify({stage,draft,destination}))
}
function dropSurvey(){draft=null;stage=0;localStorage.removeItem(deviceKey('setup'))}
function startSurvey(revisit=false){
 let cached=!revisit&&!state.onboarded?localRead('setup',null):null
 stage=cached?.stage||0
 const p=prefs()
 draft=cached?.draft||{name:p.fullName||(hub.userName||(hub.me?member(hub.me).name:state.onboarded?privateName():'')),focus:p.fullName||state.onboarded?p.focus:'',experience:p.fullName||state.onboarded?p.experience:'',place:state.place||'',sessions:state.onboarded||p.fullName?Math.min(state.goal,7):3}
 if(draft.experience==='Getting started')draft.experience='New to training'
 if(cached?.destination)destination=cached.destination
 saveSurvey();replaceRoute('Setup');openScreen('Setup')
}
function surveyContent(){
 const questions=['What’s your goal?','What’s your experience level?','Where do you train?','How often will you train?']
 const hints=['Choose your main focus. You can change it anytime.','This is private. It guides your workouts and Discover feed.','Pick the place you use most often.','Choose a realistic number of sessions per week.']
 const selected=draft[optionKey()]
 const workout=plans[recommendation(draft)]
 $('#entryContent').innerHTML=`<div class="intakeBody">
 <div class="between stepTitle">${goBack()}<span>Step ${stage+1} of 4</span>${state.onboarded?btn('ucancel','Cancel','text'):''}</div>
 <div class="stepBars" aria-hidden="true">${[0,1,2,3].map(n=>`<i class="${n<=stage?'lit':''}"></i>`).join('')}</div>
 <form id="intake" class="qStep" data-step="${stage}">
 <h1>${questions[stage]}</h1><p>${hints[stage]}</p>
 ${stage===0?input('First name or nickname','nickname',draft.name,'required maxlength="42" autocomplete="given-name" placeholder="What should we call you?"'):''}
 <div class="answerSet step${stage}" role="group" aria-label="${questions[stage]}">${choices().map(([answer,icon,sub],i)=>`<button type="button" data-do="uoption:${i}" aria-pressed="${answer===selected}" class="choice">${icon?I(icon,21):''}<span>${answer}${sub?`<small>${sub}</small>`:''}</span>${sub?'<i></i>':''}</button>`).join('')}</div>
 ${stage===3?`<div class="planPreview">${photo(workout[2])}<div><small>Your first suggestion</small><b>${workout[0]} ${workout[1]}</b><small>${workout[3]} min · ${workout[4]}</small></div></div>
 <p class="reviewLine">${E(draft.focus)} · ${E(draft.place)} · <span id="daysSelected"></span></p>`:''}
 <button type="submit" class="primary orange authMain">${stage===3?(state.onboarded?'Save preferences':'Start training'):'Continue'}</button>
 </form></div>`
 updateChoices()
 if(matchMedia('(max-width: 760px)').matches)window.scrollTo(0,0)
}
function updateChoices(){
 let active=draft[optionKey()]
 document.querySelectorAll('.choice').forEach((el,i)=>el.setAttribute('aria-pressed',choices()[i][0]===active))
 $('#intake [type=submit]').disabled=!active||!draft.name.trim()
 if($('#daysSelected'))$('#daysSelected').textContent=draft.sessions+' session'+(draft.sessions===1?'':'s')+' per week'
}
document.addEventListener('input',e=>{
 if(e.target.name!=='nickname')return
 draft.name=e.target.value;updateChoices();saveSurvey()
})
function nextStep(){
 if(!draft.name.trim()||!draft[optionKey()])return
 if(stage<3){stage++;saveSurvey();surveyContent();return}
 const again=!!state.onboarded
 state.personal={...prefs(),fullName:draft.name.trim(),focus:draft.focus,experience:draft.experience}
 state.place=draft.place;state.name=draft.name.trim().split(' ')[0];state.goal=draft.sessions;state.onboarded=true
 slide=state.session?.dayPlan?0:state.session?.plan??recommendation(draft)
 save();dropSurvey()
 const target=again?'Settings':destination||'Today'
 destination='';flowReturn=''
 history.replaceState(null,'',location.pathname+'#'+target);route();toast(again?'Preferences saved':'Your dashboard is ready')
}
launch().catch(()=>{
 betaSignal('script')
 const splash=$('#boot')
 if(splash)splash.remove()
 document.body.classList.remove('booting')
 main.innerHTML='<section class="card launchIssue"><h2>Couldn’t open Gym Up</h2>'+note('Check your connection and browser storage, then try again.')+btn('uretry','Try again','primary')+'</section>'
})
