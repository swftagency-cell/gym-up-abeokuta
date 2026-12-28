'use strict'
let deviceInfo=null
const controlHeaders=()=>({'Content-Type':'application/json','Accept':'application/json','X-Gym-Profile':scope})
async function control(intent,fields={}){
 const response=await gymFetch('/api/update',{method:'POST',headers:controlHeaders(),body:JSON.stringify({...fields,op:'control',intent})})
 const body=await response.json().catch(()=>({}))
 if(!response.ok)throw Error(response.status===401?'Sign in again to manage this account.':response.status>=500?'Service unavailable. Please try again later.':body.message||body.error||'Please try again.')
 return body
}
const accountReturn=()=>btn('acctHome',I('ChevronLeft',15)+'Privacy & security','text')
const accountAlert=(title,copy)=>'<div class="safeIntro"><b>'+E(title)+'</b><small>'+E(copy)+'</small></div>'
async function accountHome(){
 const info=deviceInfo=await control('status')
 dialog('Privacy & security','<div class="safeStatus">'+I('ShieldCheck',28)+'<div><b>'+E(info.email)+'</b><small>'+(info.verified?'Email verified':info.mail?'Verification available':'Email verification unavailable')+'</small></div></div>'+
 tile('acctReview','LockKeyhole','Privacy review','Health, visibility and device permissions')+
 '<h3 class="safeSection">Account access</h3>'+
 (info.mail&&!info.verified?btn('acctVerify','Verify email','pill wide'):'')+
 (info.mail?tile('acctEmail','Mail','Change email','Confirm your new address with a code'):'')+
 tile('acctPassword','KeyRound','Change password','Signs out other devices')+
 tile('acctSessions','Smartphone','Signed-in devices',labelCount(info.devices.length,'session'))+
 tile('acctEvents','Clock3','Security activity','Recent sign-ins and account changes')+
 '<h3 class="safeSection">Data & sharing</h3>'+
 (hub.me?tile('levelBlocked','Users','Blocked members',String(hub.blocked?.length||0)):'')+
 tile('acctPrivacy','Users','Community visibility',info.private?'Private':hub.me?'Public':'No community profile yet')+
 tile('acctNotice','ShieldCheck','Privacy notice','How Gym Up uses your data')+
 tile('export','Download','Download my data','Account and activity as JSON')+
 btn('acctRemove','Delete account','text wide accountDanger'))
}
function accountSessions(){
 const list=deviceInfo.devices.map((d,i)=>{
  const when=t=>new Date(t*1000).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
  return listItem('Smartphone',d.current?'This device':d.agent,(d.current?d.agent:'Last active '+when(d.seen))+' · Expires '+when(d.expires),
   d.current?'':btn('acctRevoke:'+i,'End','pill','End session on '+E(d.agent)))
 }).join('')
 dialog('Signed-in devices',accountReturn()+list+note('Device names are approximate. Ending a session prevents further account access when that device connects.')+
 (deviceInfo.devices.some(d=>!d.current)?btn('acctOthers','Sign out other devices','pill wide'):'')+
 btn('acctAll','Sign out everywhere','primary wide'))
}
function accountPermissions(){
 dialog('AI & photo permissions',accountAlert('Your choice, every time','Photos stay on this device unless you select Gemini for a scan. You can disable all Gemini requests here.')+
 toggleOption('localAI','Use local tools only','Keep photo matching, meal descriptions and coach suggestions on this device. Label reading is off.')+
 note('Manual entry and on-device workout suggestions still work. Barcode lookups use the online catalogue. Sharing an image in a community post is a separate action.')+
 (hub.signed?accountReturn():btn('close','Done','pill wide')))
}
const currentPass=()=>input('Current password','current','','required type="password" autocomplete="current-password"')
function accountForm(intent){
 const next='required type="password" minlength="10" maxlength="72" autocomplete="new-password"'
 const [title,fields,cta]={
  logoutOthers:['Sign out other devices',note('Keep this session and end all others. Offline copies can remain on those devices.')+currentPass(),'Sign out other devices'],
  password:['Change password',currentPass()+input('New password','password','',next)+input('Confirm new password','password_confirmation','',next)+note('Use 10 or more characters. Other devices will be signed out.'),'Save password'],
  email:['Change email',input('New email','email','','required type="email" autocomplete="email"')+currentPass()+note('We’ll send a code to the new address. Your current email stays active until you confirm.'),'Send code'],
  verify:['Verify email',note('Send a single-use code to '+E(deviceInfo?.email)+'?'),'Send code'],
  confirm:['Check your inbox',note('Enter the six-digit code within 10 minutes.')+input('Verification code','code','','required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code"'),'Confirm email'],
  confirmNew:['Confirm new email',note('Enter the code from the new address and confirm your password again.')+input('Verification code','code','','required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code"')+currentPass(),'Confirm change'],
  delete:['Delete account',accountAlert('This cannot be undone','Deletes your account, fitness logs, photos, listings and community posts. Other devices may retain local copies. Accounts with shared responsibilities or orders require a support review.')+btn('export','Download my data first','pill wide')+btn('acctFeedback','Need help deleting? Contact support','text wide')+currentPass()+input('Type DELETE to confirm','confirmation','','pattern="DELETE" required autocomplete="off"'),'Permanently delete account']
 }[intent]
 dialog(title,accountReturn()+'<form id="accountFields" data-intent="'+intent+'">'+fields+submit(cta)+'</form>')
}
function accountExit(clear=false){
 if(bridge()){deviceSend('reminders',{schedule:null});deviceSend('disconnect')}
 if(mobilePass()?.scope===scope)localStorage.removeItem(mobilePassKey)
 if(clear)jClearPhotos()
 if(clear)for(const k of Object.keys(localStorage))if(k.startsWith('gymup:'+scope+':'))localStorage.removeItem(k)
 sessionStorage.removeItem('gymup:active')
 localStorage.setItem('gymup:ended:'+scope,String(Date.now()))
 location.replace('/#SignIn');location.reload()
}
window.addEventListener('storage',e=>{
 if(hub.signed&&e.key==='gymup:ended:'+scope){sessionStorage.removeItem('gymup:active');location.reload()}
})
async function accountSubmit(intent,f){
 if(intent==='betaSubmit')f.platform=androidPort?'Android':bridge()?'iPhone':'Web'
 if(intent==='delete'&&pending.length)throw Error('Sync pending changes before deleting your account.')
 await control(intent==='confirmNew'?'confirm':intent,f)
 if(intent==='betaSubmit'||intent==='betaReply'){
  closeModal();toast(intent==='betaSubmit'?'Feedback sent · Check My feedback for replies':'Reply sent')
  return betaList(intent==='betaReply')
 }
 if(intent==='logoutOthers'){deviceInfo=await control('status');accountSessions();toast('Other sessions ended');return}
 if(intent==='delete')return accountExit(true)
 if(intent==='verify'||intent==='email')return accountForm(intent==='email'?'confirmNew':'confirm')
 await sync()
 await accountHome()
 render();toast(intent==='password'?'Password updated':'Email verified')
}
function accountAction(a,arg){
 if(a==='acctBeta')return betaHome()
 if(a==='acctTrials')return betaTrials()
 if(a==='acctNotice')return privacyNotice()
 if(a==='acctReview')return deviceReview()
 if(a==='acctData')return accountPermissions()
 if(a==='acctOffline')return openDownloads()
 if(a==='acctDownload'||a==='acctForget')return task(()=>storeFilm(+arg,a==='acctDownload'))
 if(a==='acctResolve')return libraryConflict()
 if(a==='acctSelect')return resolveLibrary(arg)
 if(a==='acctRefresh')return task(async()=>{
  await flushProgress()
  if(pending.length)return pending[0]?.conflict?libraryConflict():toast('Waiting for a connection')
  closeModal();location.reload()
 })
 if(!hub.signed)return uiAction('uauth')
 if(a==='acctFeedback')return betaCompose()
 if(a==='acctMine'||a==='acctDesk')return task(()=>betaList(a==='acctDesk'))
 if(a==='acctDiscard')return confirmAction('Delete this report?','Your message and any reply will be removed.','acctErase:'+arg,'Delete')
 if(a==='acctErase')return task(async()=>{await control('betaDelete',{ticket:betaRows[arg].ticket});await betaList()})
 if(a==='acctReply')return betaReply(arg)
 if(a==='acctOthers')return accountForm('logoutOthers')
 if(a==='acctEvents')return securityTimeline()
 if(a==='acctHome')return task(accountHome)
 if(a==='acctPassword'||a==='acctEmail'||a==='acctVerify')return accountForm(a.slice(4).toLowerCase())
 if(a==='acctRemove')return accountForm('delete')
 if(a==='acctSessions')return accountSessions()
 if(a==='acctRevoke')return confirmAction('End session?',E(deviceInfo.devices[+arg].agent)+' will need to sign in again.','acctEndDevice:'+arg,'End session')
 if(a==='acctEndDevice')return task(async()=>{
  await control('revoke',{device:deviceInfo.devices[+arg].id})
  deviceInfo=await control('status');accountSessions();toast('Device signed out')
 })
 if(a==='acctAll')return confirmAction('Sign out everywhere?','You will need to sign in again on this device too.','acctEnd','Sign out everywhere')
 if(a==='acctEnd')return task(async()=>{await control('logoutAll');accountExit()})
 if(a==='acctPrivacy'){
  const hidden=deviceInfo.private
  return dialog('Community visibility',accountReturn()+accountAlert(hidden?'Private':'Public','Private hides your community profile, posts and replies. Switching back to public reveals them again. Listings, programmes and gym activities have separate visibility. Existing copies may remain.')+
   note('Your personal workout history and food logs are private either way.')+
   btn('levelVisibility',hidden?'Make profile public':'Make profile private','primary wide'))
 }
 if(a==='acctVisibility')return task(async()=>{
  await control('privacy',{private:!deviceInfo.private})
  await sync();render();await accountHome();toast('Visibility updated')
 })
}

const securityNames={
 USER_REGISTERED:'Account created',SIGNED_IN:'Signed in',DATA_EXPORT_DOWNLOADED:'Data export requested',
 PASSWORD_CHANGED:'Password changed',PASSWORD_RESET:'Password reset',EMAIL_CHANGED:'Email changed',
 DEVICE_ENDED:'Device signed out',OTHERS_ENDED:'Other devices signed out',ALL_ENDED:'All devices signed out',
 PROFILE_PRIVATE:'Profile made private',PROFILE_PUBLIC:'Profile made public'
}
const safetyDate=t=>new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})
function securityTimeline(){
 dialog('Security activity',accountReturn()+note('Your latest 15 account events in local time.')+
  (deviceInfo.events?.map(e=>listItem('ShieldCheck',securityNames[e.action]||'Account updated',safetyDate(e.created_at))).join('')||empty('No recent account events.'))+
  btn('acctSessions','Review devices','pill wide'))
}
function deviceReview(){
 const health=nativeSelection().length,pass=mobilePass()
 dialog('Privacy review',(hub.signed?accountReturn():'')+
  accountAlert('On this device','Review what stays here, what syncs and what you share.')+
  tile('acctData','ShieldCheck','AI & photo permissions',profileOptions().localAI?'Local tools only':'Online tools available')+
  tile('pHealth','HeartPulse','Health connections',health?health+' metrics selected':healthData()?'Imported data on this device':'No readings selected')+
  tile('acctOffline','Download','Offline access',pass?.scope===scope&&pass?.until>Date.now()?'Trusted until '+safetyDate(pass.until):'No extended offline access')+
  (bridge()?tile('rcLock','LockKeyhole','App lock',lockDetail()):'')+
  (hub.signed?tile('acctPrivacy','Users','Community visibility',deviceInfo.private?'Private':hub.me?'Public':'No profile yet'):'')+
  tile('acctNotice','ShieldCheck','Privacy notice','Accounts, photos and data controls')+
  btn('reset','Clear local data','text wide accountDanger'))
}
const lockDetail=()=>window.gymUpLockEnabled===undefined?'Use biometrics or your phone passcode':window.gymUpLockEnabled?'On · Lock when leaving the app':'Off · Tap to protect this app'
window.gymUpLockState=on=>{
 window.gymUpLockEnabled=on
 if(page==='Settings')render()
 if($('#modalTitle')?.textContent==='Privacy review')deviceReview()
 toast(on?'App lock enabled':'App lock disabled')
}
const buildLabel=()=>window.gymUpBuild?'iPhone · '+E(window.gymUpBuild):androidPort?'Android preview':'Web · 11.2'
function betaHome(){
 dialog('Gym Up beta',`<div class="betaBrand"><img alt="" src="/mark.svg"><div><b>Gym Up</b><small>${buildLabel()}</small></div></div>`+
  (hub.signed?tile('bsOpt','ShieldCheck','Share diagnostics',betaEnabled()?'On for this device':'Off · Optional'):'')+
  (hub.userRole==='OPERATOR'?tile('bsOverview','TrendingUp','Beta overview','Usage and reliability · Last 7 days'):'')+
  tile('acctTrials','Dumbbell','Try the beta','Four quick checks on this device')+
  tile('acctFeedback','MessageCircle','Send feedback','Report a problem or suggest an improvement')+
  (hub.signed?tile('acctMine','MessageCircle','My feedback','Read replies or remove a report'):'')+
  (hub.userRole==='OPERATOR'?tile('acctDesk','ShieldCheck','Feedback inbox','Review and answer open reports'):'')+
  tile('uhelp','CircleHelp','Help & privacy','Support and account information')+
  '<a class="betaContact" href="mailto:zachkwiliams@gmail.com">zachkwiliams@gmail.com</a>')
}
function betaTrials(){
 const items=['Switch between Train and Food. Check your place is saved.','Log a meal and review its portions.','Schedule a reminder and try the test alert.','Review your connected devices and privacy choices.']
 const saved=localRead('betaChecks2',[])
 dialog('Try the beta',btn('acctBeta',I('ChevronLeft',15)+' Gym Up beta','text')+
  '<div class="betaSteps"><output aria-live="polite"></output><progress max="4"></progress>'+
  items.map((item,i)=>rpCheck('trial',saved.includes(i),item)).join('')+'</div>'+
  note('Your checklist stays on this device. Mark each step after testing it.')+btn('acctFeedback','Send feedback','primary wide orange'))
 const refresh=()=>{
  const checked=[...modal.querySelectorAll('[name=trial]')].flatMap((el,i)=>el.checked?[i]:[])
  $('.betaSteps output').textContent=checked.length+' of 4 checked'
  $('.betaSteps progress').value=checked.length
  localStorage.setItem(deviceKey('betaChecks2'),JSON.stringify(checked))
 }
 $('.betaSteps').onchange=refresh
 refresh()
}
function betaCompose(){
 dialog('Send feedback',btn('acctBeta',I('ChevronLeft',15)+' Gym Up beta','text')+
 '<form id="accountFields" data-intent="betaSubmit">'+choose('topic','Area',['Training','Food','Community','Account','Notifications','Marketplace','Gyms','Other'],'Other')+
 choose('impact','Impact',['Suggestion','Problem','Blocked'],'Problem')+
 area('What happened?','message','',600,8,'What did you expect and what did you see?')+
 note('Only your message, topic, impact and platform go to the support inbox. This report is linked to your account. Leave out passwords, health details and private information.')+submit('Send feedback')+'</form>')
}
let betaRows=[]
function betaReply(i){
 const row=betaRows[i]
 dialog('Reply to feedback',accountAlert(row.topic,row.message)+'<form id="accountFields" data-intent="betaReply"><input type="hidden" name="ticket" value="'+E(row.ticket)+'">'+area('Reply','reply','',600,4)+note('The member can read your reply under My feedback. Sending closes this report.')+submit('Send reply')+'</form>')
}
function privacyNotice(){
 dialog('Privacy notice','<div class="helpText">'+privacyCopy+'</div>')
}
async function prepareExport(){
 let data
 if(hub.signed){
  const response=await gymFetch('/api/account/export',{headers:controlHeaders(),cache:'no-store'})
  if(!response.ok)throw Error('Sign in again to export your account.')
  data=await response.json()
 }else data=state
 const file=new File([JSON.stringify(data,null,2)],'gym-up.json',{type:'application/json'})
 const share=!!bridge()&&navigator.canShare?.({files:[file]})
 dialog('Your export',accountAlert('Ready to save',hub.signed?'Includes account details, activity and feedback. Local Health imports and private photos are separate.':'Includes local records and any imported health data.')+note('Save this file somewhere private.')+'<button class="primary wide orange" id="savePrivate">'+(share?'Save or share file':'Download JSON')+'</button>')
 $('#savePrivate').onclick=async()=>{
  if(share){
   try{await navigator.share({files:[file]})}catch(e){if(e.name!=='AbortError')toast('Unable to share the export. Try your browser.');return}
  }else{
   const link=document.createElement('a')
   link.download=file.name;link.href=URL.createObjectURL(file);link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),5000)
  }
  if($('#savePrivate'))closeModal()
 }
}

const privacyCopy="<h3>Who this is for</h3>\n<p>Gym Up is an adult fitness beta. You can use guest mode without an account. Guest logs stay on your device unless you choose an online feature or export a file.</p>\n<h3>Accounts and community</h3>\n<p>We store your name, email, goals, saved plans, meals and workouts to provide your account and sync progress. Sign-in records and device sessions help protect your account. We use Render for hosting and Supabase for storage. Visit requests go to the relevant gym and operators. Partner conversations are shared with participants. Posts, profiles and listings may be public. Making a profile private does not hide marketplace listings or remove copies others saved.</p>\n<h3>Health and photos</h3>\n<p>Health access is optional and read-only. Live readings stay in memory for progress and optional on-device training guidance. Imported health files are processed locally. Imported summaries, measurements and private progress photos stay on your device. We do not use Health readings for advertising. Disconnect in Progress and manage permissions in your phone’s Health settings.</p>\n<h3>Online tools</h3>\n<p>Online nutrition and coaching tools can send your descriptions, selected meal photos or training requests to Gym Up and Google Gemini. Choose local tools only in Privacy review to disable them. Barcode lookups use an online food catalogue. Shared posts and uploaded profile images are separate. If you enable web push, we store your subscription and schedule for that session.</p>\n<h3>Feedback and retention</h3><p>Optional diagnostics count page loads, sections opened and types of errors by platform and day. Requests use your signed-in account. Aggregate counts contain no member identifiers and are cleared beyond 28 days as new counts arrive. Manage sharing under Gym Up beta. Listing enquiries are shared with the buyer and seller. The buyer can remove the conversation.</p>\n<p>Account and activity records are kept while your account is active. Operators can read feedback and reply. You can delete reports under My feedback. Avoid including personal or health information. To export or delete your account, open Settings → Privacy &amp; security. Shared responsibilities and unresolved orders can require review. Security records and backup copies may remain after deletion. Clearing device data is separate from deleting your account.</p>\n<h3>Questions or requests</h3>\n<p>Email <a href=\"mailto:zachkwiliams@gmail.com\">zachkwiliams@gmail.com</a> for support or privacy requests. Sign in and open Settings → Gym Up beta → Send feedback. Select Account and check My feedback for a reply.</p>\n"
