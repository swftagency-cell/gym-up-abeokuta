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
function restoreProgress(old,cloud){
 const result={...initial(false),...old}
 mergePrefs(result,cloud||{})
 pending=localRead('outbox',[])
 for(const op of pending){
  if(op.kind==='prefs'){mergePrefs(result,op.changes);continue}
  const list=result[op.kind]
  if(op.remove)result[op.kind]=list.filter(row=>row.serverId!==op.remove&&(!op.idem||op.idem!==row.idem))
  else if(!list.some(row=>row.idem===op.entry.idem))list.unshift(op.entry)
 }
 previousPrefs=syncedPrefs(result)
 localStorage.setItem(deviceKey('logs'),JSON.stringify(result))
 return result
}
function save(){
 localStorage.setItem(deviceKey('logs'),JSON.stringify(state))
 if(!hub.signed)return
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
 if(!el){el=document.createElement('button');el.id='syncNotice';el.onclick=()=>flushProgress();document.body.append(el)}
 el.hidden=!hub.signed||!pending.length||!syncFailure
 el.textContent=syncFailure+' · Retry'
 const status=document.getElementById('cloudStatus')
 if(status)status.textContent=pending.length?(syncFailure||'Saving…'):'Activity synced'
}
function recordRequest(op){
 if(op.kind==='prefs')return ['/api/update',{op:'preferences',changes:op.changes}]
 const workout=op.kind==='workouts',url=workout?'/api/workouts':'/api/nutrition/meals'
 if(op.remove)return [url+'/'+encodeURIComponent(op.remove),null]
 const e=op.entry, common={clientIdempotencyKey:e.idem,day:e.day}
 if(workout)return [url,{...common,title:e.title,category:e.category||'Strength',durationMin:e.mins,setLog:e.setLog,programmeId:e.programmeId,programmeDay:e.programmeDay}]
 return [url,{...common,mealType:(e.slot||'Lunch').toUpperCase(),source:op.source,userConfirmed:true,
  items:e.items||[{name:e.name,quantity:1,unitLabel:e.grams?e.grams+' g':'1 serving',caloriesKcal:e.kcal,proteinG:e.p||0,carbsG:e.c||0,fatG:e.f||0}]}]
}
async function flushProgress(){
 if(sending||!hub.signed)return
 sending=true;syncFailure='';progressStatus()
 try{
  while(pending.length){
   const op=pending[0],[url,data]=recordRequest(op)
   const r=await gymFetch(url,{method:data?'POST':'DELETE',headers:{'Content-Type':'application/json',Accept:'application/json','X-Gym-Profile':scope},
    body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(15000)})
   if(!r.ok&&!(op.remove&&r.status===404))throw Error(r.status===401?'Sign in again to sync':'Changes waiting to sync')
   if(op.entry){
    const d=await r.json(),id=d.workout?.id||d.mealLog?.id
    if(!id)throw Error('Waiting for confirmation')
    const row=state[op.kind].find(e=>e.idem===op.entry.idem)
    if(row)row.serverId=id
    if(op.entry.programmeId){
     await sync()
     if(appReady&&!modal.open&&['Today','Workouts'].includes(page))render()
    }
    for(const next of pending)if(next.remove&&next.idem===op.entry.idem)next.remove=id
    localStorage.setItem(deviceKey('logs'),JSON.stringify(state))
   }
   pending.shift();localStorage.setItem(deviceKey('outbox'),JSON.stringify(pending))
  }
 }catch(e){syncFailure=e.message.startsWith('Sign in')?e.message:'Saved here · Sync pending'}
 finally{sending=false;progressStatus()}
}
window.addEventListener('online',()=>flushProgress())
