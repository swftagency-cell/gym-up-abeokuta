'use strict'
// Only these training fields travel to the account. Device preferences and Health imports stay here.
let previousPrefs={},pending=[],sending=false,syncFailure=''
const selectValues=(obj,fields)=>Object.fromEntries(fields.filter(k=>obj?.[k]!=null).map(k=>[k,obj[k]]))
function syncedPrefs(s){
 const personal=selectValues(s.personal,['focus','experience','steps','fullName','p','c','f','unit'])
 return {...selectValues(s,['name','onboarded','goal','cal','place','joined','start']),personal}
}
function diffPrefs(a,b){
 const changed={}
 for(const k of Object.keys(b)){
  if(k==='personal'){
   const sub=diffPrefs(a[k]||{},b[k])
   if(Object.keys(sub).length)changed[k]=sub
  }else if(a[k]!==b[k])changed[k]=b[k]
 }
 return changed
}
function mergePrefs(target,changes){
 const personal={...target.personal,...changes.personal}
 Object.assign(target,changes,{personal})
}
const savedFields=['trainingWeek','usualMeals']
let libraryBefore={}
function rememberLibrary(s){
 libraryBefore=Object.fromEntries(savedFields.map(k=>[k,JSON.stringify(s[k])]))
}
function queueLibrary(field,value,base){
 pending.push({kind:'library',field,revision:crypto.randomUUID(),base:base||null,value:structuredClone(value)})
 localStorage.setItem(deviceKey('outbox'),JSON.stringify(pending))
}
function trackLibrary(){
 for(const field of savedFields){
  if(state[field]===undefined||JSON.stringify(state[field])===libraryBefore[field])continue
  const prior=pending.filter(x=>x.field===field).at(-1)
  queueLibrary(field,state[field],prior?.revision||state.libraryVersions?.[field])
 }
 rememberLibrary(state)
 if(pending.length)flushProgress()
}
function libraryConflict(){
 const op=pending[0]
 if(!op?.conflict)return flushProgress()
 const desc=v=>op.field==='trainingWeek'?v.settings.focus+' · '+v.days.length+' sessions · '+pretty(v.start):v.length+' meals · '+v.slice(0,2).map(m=>m.title).join(', ')
 dialog('Choose a version',note('Your '+(op.field==='trainingWeek'?'week':'meal collection')+' also changed on another device. This choice replaces one version. Logged activity is unchanged.')+
  accountAlert('This device',desc(state[op.field]))+btn('acctSelect:local','Keep this device’s version','pill wide')+
  accountAlert('Account',desc(op.conflict.value))+btn('acctSelect:cloud','Use account version','primary wide'))
}
function resolveLibrary(choice){
 const {field,conflict}=pending[0]
 const previous=choice==='cloud'?state[field]:conflict.value
 if(previous!=null)localStorage.setItem(deviceKey('previousLibrary'),JSON.stringify({field,value:previous}))
 pending=pending.filter(x=>x.field!==field)
 state.libraryVersions={...state.libraryVersions,[field]:conflict.version}
 if(choice==='cloud')state[field]=conflict.value
 else queueLibrary(field,state[field],conflict.version)
 localStorage.setItem(deviceKey('outbox'),JSON.stringify(pending))
 rememberLibrary(state);commit('Version selected');flushProgress()
}
function restoreProgress(old,cloud){
 const result={...initial(false),...old}
 mergePrefs(result,cloud||{})
 pending=localRead('outbox',[])
 for(const k of savedFields){
  if(old?.[k]!==undefined&&!old.libraryVersions?.[k]&&!pending.some(x=>x.field===k)&&JSON.stringify(old[k])!==JSON.stringify(cloud?.[k])&&(k!=='usualMeals'||old[k].length))queueLibrary(k,old[k],null)
 }
 for(const op of pending){
  if(op.kind==='library'){result[op.field]=op.value;continue}
  if(op.kind==='prefs'){mergePrefs(result,op.changes);continue}
  const list=result[op.kind]
  if(op.remove)result[op.kind]=list.filter(row=>row.serverId!==op.remove&&(!op.idem||op.idem!==row.idem))
  else if(!list.some(row=>row.idem===op.entry.idem))list.unshift(op.entry)
 }
 rememberLibrary(result)
 previousPrefs=syncedPrefs(result)
 localStorage.setItem(deviceKey('logs'),JSON.stringify(result))
 return result
}
function save(){
 if(appReady)syncPhone()
 rememberActiveTab()
 localStorage.setItem(deviceKey('logs'),JSON.stringify(state))
 if(!hub.signed)return
 trackLibrary()
 const next=syncedPrefs(state),changes=diffPrefs(previousPrefs,next)
 if(Object.keys(changes).length)enqueue({kind:'prefs',changes})
 previousPrefs=next
}
function enqueue(op){
 if(!hub.signed)return
 pending.push(op)
 localStorage.setItem(deviceKey('outbox'),JSON.stringify(pending))
 flushProgress()
}
function saveEntry(kind,entry,source){
 if(!hub.signed)return
 entry.idem=crypto.randomUUID()
 enqueue({kind,entry,source})
}
function removeEntry(kind,row){
 if(!hub.signed||!row)return
 if(row.serverId||row.idem)enqueue({kind,remove:row.serverId||'pending',idem:row.idem})
}
function progressStatus(){
 let el=document.getElementById('syncNotice')
 if(!el){el=document.createElement('button');el.id='syncNotice';el.onclick=()=>pending[0]?.conflict?libraryConflict():flushProgress();document.body.append(el)}
 el.hidden=!hub.signed||!pending.length||!syncFailure
 el.textContent=pending[0]?.conflict?'Two versions · Review':syncFailure+' · Retry'
 const status=document.getElementById('cloudStatus')
 if(status)status.textContent=syncLabel()
 const summary=document.querySelector('[data-do="levelSync"] small')
 if(summary)summary.textContent=syncLabel()
}
function recordRequest(op){
 if(op.kind==='library')return ['/api/update',{op:'control',intent:'library',field:op.field,value:op.value,revision:op.revision,base:op.base}]
 if(op.kind==='prefs')return ['/api/update',{op:'preferences',changes:op.changes}]
 const workout=op.kind==='workouts',url=workout?'/api/workouts':'/api/nutrition/meals'
 if(op.remove)return [url+'/'+encodeURIComponent(op.remove),null]
 const e=op.entry, common={clientIdempotencyKey:e.idem,day:e.day}
 if(workout)return [url,{...common,title:e.title,category:e.category||'Strength',durationMin:e.mins,setLog:e.setLog,programmeId:e.programmeId,programmeDay:e.programmeDay}]
 return [url,{...common,mealType:(e.slot||'Lunch').toUpperCase(),source:op.source,userConfirmed:true,
  items:e.items||[{name:e.name,quantity:1,unitLabel:e.grams?e.grams+' g':'1 serving',caloriesKcal:e.kcal,proteinG:e.p||0,carbsG:e.c||0,fatG:e.f||0}]}]
}
let reconnectTimer=null,retryInterval=5000
async function flushProgress(){
 if(sending||!hub.signed)return
 if(!navigator.onLine){syncFailure=pending.length?'Saved here · Sync pending':'';progressStatus();return}
 clearTimeout(reconnectTimer);sending=true;syncFailure='';progressStatus()
 try{
  while(pending.length){
   const op=pending[0],[url,data]=recordRequest(op)
   if(op.conflict){syncFailure='Choose a version';break}
   const r=await gymFetch(url,{method:data?'POST':'DELETE',headers:{'Content-Type':'application/json',Accept:'application/json','X-Gym-Profile':scope},
    body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(15000)})
   if(op.kind==='library'&&r.status===409){
    op.conflict=await r.json()
    localStorage.setItem(deviceKey('outbox'),JSON.stringify(pending))
    syncFailure='Choose a version';break
   }
   if(!r.ok&&!(op.remove&&r.status===404))throw Error(r.status===401?'Sign in again to sync':'Changes waiting to sync')
   if(op.kind==='library'){
    state.libraryVersions={...state.libraryVersions,[op.field]:op.revision}
    localStorage.setItem(deviceKey('logs'),JSON.stringify(state))
   }
   if(op.entry){
    const d=await r.json(),id=d.workout?.id||d.mealLog?.id
    if(!id)throw Error('Waiting for confirmation')
    const row=state[op.kind].find(e=>e.idem===op.entry.idem)
    if(row)row.serverId=id
    if(op.entry.programmeId||op.kind==='workouts'&&hub.circles?.some(c=>c.mine)){
     await sync()
     if(appReady&&!modal.open&&['Today','Workouts'].includes(page))render()
    }
    for(const next of pending)if(next.remove&&next.idem===op.entry.idem)next.remove=id
    localStorage.setItem(deviceKey('logs'),JSON.stringify(state))
   }
   if(op.remove&&op.kind==='workouts'&&hub.circles?.some(c=>c.mine))await sync()
   pending.shift();localStorage.setItem(deviceKey('outbox'),JSON.stringify(pending))
  }
 }catch(e){syncFailure=e.message.startsWith('Sign in')?e.message:'Saved here · Sync pending'}
 finally{
  sending=false;progressStatus()
  if(!pending.length)retryInterval=5000
  if(navigator.onLine&&pending.length&&syncFailure==='Saved here · Sync pending'){
   reconnectTimer=setTimeout(flushProgress,retryInterval)
   retryInterval=Math.min(retryInterval*2,120000)
  }
 }
}
window.addEventListener('online',()=>flushProgress())
