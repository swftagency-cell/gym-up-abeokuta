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
 dialog('Privacy & security',accountAlert(info.email,info.verified?'Email verified':info.mail?'Email verification available':'Email delivery is not connected yet.')+
 (info.mail&&!info.verified?btn('acctVerify','Verify email','pill wide'):'')+
 (info.mail?tile('acctEmail','Mail','Change email','Confirm your new address with a code'):'')+
 tile('acctPassword','KeyRound','Change password','Signs out other devices')+
 tile('acctSessions','Smartphone','Signed-in devices',labelCount(info.devices.length,'session'))+
 (hub.me?tile('levelBlocked','Users','Blocked members',String(hub.blocked?.length||0)):'')+
 tile('acctPrivacy','Users','Community visibility',info.private?'Private':hub.me?'Public':'No community profile yet')+
 tile('acctData','ShieldCheck','AI & photo permissions','On this device')+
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
  password:['Change password',currentPass()+input('New password','password','',next)+input('Confirm new password','password_confirmation','',next)+note('Use 10 or more characters. Other devices will be signed out.'),'Save password'],
  email:['Change email',input('New email','email','','required type="email" autocomplete="email"')+currentPass()+note('We’ll send a code to the new address. Your current email stays active until you confirm.'),'Send code'],
  verify:['Verify email',note('Send a single-use code to '+E(deviceInfo?.email)+'?'),'Send code'],
  confirm:['Check your inbox',note('Enter the six-digit code within 10 minutes.')+input('Verification code','code','','required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code"'),'Confirm email'],
  confirmNew:['Confirm new email',note('Enter the code from the new address and confirm your password again.')+input('Verification code','code','','required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code"')+currentPass(),'Confirm change'],
  delete:['Delete account',accountAlert('This cannot be undone','Deletes your account, fitness logs, photos, listings and community posts. Other devices may retain local copies. Accounts with shared responsibilities or orders require a support review.')+btn('export','Download my data first','pill wide')+currentPass()+input('Type DELETE to confirm','confirmation','','pattern="DELETE" required autocomplete="off"'),'Permanently delete account']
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
 if(intent==='delete'&&pending.length)throw Error('Sync pending changes before deleting your account.')
 await control(intent==='confirmNew'?'confirm':intent,f)
 if(intent==='delete')return accountExit(true)
 if(intent==='verify'||intent==='email')return accountForm(intent==='email'?'confirmNew':'confirm')
 await sync()
 await accountHome()
 render();toast(intent==='password'?'Password updated':'Email verified')
}
function accountAction(a,arg){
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
