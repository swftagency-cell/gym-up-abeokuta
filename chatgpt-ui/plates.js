'use strict'

// Portions have one basis. A gram-based entry never also multiplies by servings.
let plateDraft=null
const plateKeys=['caloriesKcal','proteinG','carbsG','fatG']
const plateLimits=[5000,300,600,300]
const plateNum=v=>Math.round(v*10)/10
function plateItem(it){
 const q=Number(it.quantity??1),mass=Number(it.grams||0)
 const base=mass>0?mass:1,portion=mass?Math.max(1,Math.round(base*q)):plateNum(q)
 return {name:String(it.name||'').trim().slice(0,110),label:String(it.unitLabel||'1 serving').slice(0,75),base,portion,
  grams:mass>0,values:plateKeys.map(k=>Number(it[k]))}
}
function plateFood(id,portion){
 const [name,kcal,p,c,f,g]=foods[id]
 return {name,base:100,portion:portion||+g||100,label:(+g||100)+' g serving',grams:true,values:[kcal,p,c,f]}
}
function plateCalc(row){
 const values=row.values.map((v,i)=>i?plateNum(v*row.portion/row.base):Math.round(v*row.portion/row.base))
 return {values,valid:!!row.name&&row.portion>0&&row.portion<=(row.grams?5000:25)&&values.every((v,i)=>Number.isFinite(v)&&v>=0&&v<=plateLimits[i])}
}
function plateSum(rows){
 const sums=[0,0,0,0]
 let valid=rows.length>0&&rows.length<=20
 const items=rows.map(row=>{
  const {values,valid:ok}=plateCalc(row)
  valid=valid&&ok
  values.forEach((v,i)=>sums[i]+=v)
  return {name:row.name,quantity:1,unitLabel:row.grams?row.portion+' g':(row.portion+' × '+row.label).slice(0,80),
    ...Object.fromEntries(plateKeys.map((k,i)=>[k,values[i]]))}
 })
 const [kcal,p,c,f]=sums.map(plateNum)
 return {valid,items,kcal,p,c,f}
}
function plateStart(rows,via,source='LOCAL_LIBRARY',image='',missing=[],extra={}){
 plateDraft={basis:rows.map(x=>x.portion),flags:[],...extra,rows,via,source,image,missing,slot:defaultMealSlot(),save:false,title:''}
 plateView()
}
function plateStats(){
 const s=plateSum(plateDraft.rows)
 $('#plateEnergy').innerHTML=`<strong>${s.valid?'≈ '+number(s.kcal):'—'}</strong> kcal`
 $('#plateMacros').textContent=s.valid?`${s.p}g protein · ${s.c}g carbs · ${s.f}g fat`:plateDraft.rows.length?'Check portion sizes before saving.':'Add a food to begin.'
 $('#plateConfirm').disabled=!s.valid
 plateDraft.rows.forEach((row,i)=>{
  const {values,valid}=plateCalc(row)
  $('#part'+i).textContent=valid?values[0]+' kcal':'Check amount'
 })
}
function plateView(){
 const p=plateDraft
 const row=(r,i)=>`<article class="foodPart"><div class="between">
 ${btn('dishChange:'+i,E(r.name)+I('ChevronDown',15),'dishName','Replace '+E(r.name))}${circle('dishRemove:'+i,'X','Remove '+E(r.name))}</div>
 ${p.flags[i]?pgTag(E(p.flags[i])):''}
 <small>${r.grams?'Reference · ':''}${E(r.label)}</small>
 <div class="portionControls">${btn('dishLess:'+i,'−','round','Reduce '+E(r.name))}
 <input type="number" required inputmode="${r.grams?'numeric':'decimal'}" data-portion="${i}" aria-label="${E(r.name)} in ${r.grams?'grams':'servings'}" min="${r.grams?1:0.1}" step="${r.grams?1:0.1}" max="${r.grams?5000:25}" value="${r.portion}">
 <small>${r.grams?'g':'serv.'}</small>${btn('dishMore:'+i,'+','round','Increase '+E(r.name))}<b id="part${i}"></b></div>
 <div class="dishFactors">${[.5,1,1.5,2].map((n,k)=>btn('dishFactor:'+i+'_'+n,['½','1×','1½','2×'][k],'','Set '+E(r.name)+' to '+n+' times original portion')).join('')}${btn('dishAdjust:'+i,'Edit macros','text')}</div></article>`
 dialog(p.batch?'Recipe ingredients':'Review meal',`<form id="plateReview">
 <div class="plateSummary"><div>${pgTag(E(p.via))}<div id="plateEnergy"></div></div>${p.image?'<img alt="Your plate" src="'+p.image+'">':''}<small aria-live="polite" id="plateMacros"></small></div>
 ${p.label?note('Compare each number and serving size with the packaging before logging.'):''}
 ${p.undo?btn('dishUndo','Undo re-scan','text wide'):''}
 ${p.image.startsWith('data:image/')&&!p.label&&!(mobileDisconnected()||profileOptions().localAI)?`<details class="dishAgain"><summary>Correct &amp; re-scan</summary>
 <label>What should change?<input id="dishCorrection" maxlength="240" placeholder="This is boli, not dodo. Add the fish."></label>
 <small>Send this photo and correction to Gemini through Gym Up. A new estimate replaces your edits. You can undo it.</small>
 ${btn('dishRetry','Re-scan with Gemini','pill wide')}</details>`:''}
 ${p.missing.length?note('Check for missing items · '+E(p.missing.join(', '))):''}
 ${p.rows.length>1?'<div class="gRow"><b>'+labelCount(p.rows.length,'item')+'</b><small>Adjust each portion below</small></div>':''}
 ${p.rows.map(row).join('')}
 ${p.rows.length<20?btn('dishAdd',I('Plus',16)+'Add food','pill wide'):''}
 ${p.batch?'':slotSelectHtml(p.slot)}
 ${p.batch?'':btn('kit11Save',I('Bookmark',15)+' Save as a recipe','text wide')}
 <div ${p.batch?'hidden':''}>
 <label class="opt"><input id="savePlate" type="checkbox" ${p.save?'checked':''}>${hub.signed?'Save to my usual meals':'Save as a usual meal on this device'}</label>
 <div id="plateNickname" ${p.save?'':'hidden'}>${input('Meal name','mealTitle',p.title,'maxlength="45" placeholder="My usual lunch"')}</div>
 </div>
 ${note('Estimates vary by recipe. Check the foods and amounts before logging. Photos are excluded from your log.')}
 <button type="submit" id="plateConfirm" class="primary orange wide">${p.batch?'Calculate servings':'Confirm & log meal'}</button>
 ${btn('scan','Start over','wide text')}</form>`)
 plateStats()
}
function plateChoices(query){
 const norm=v=>v.toLowerCase().replace(/[^a-z0-9]/g,'')
 const needle=norm(query)
 const alias=new Map((hub.foods||[]).map(f=>[f.name.toLowerCase(),f.aliases||'']))
 const matches=Object.entries(foods).filter(([id,r])=>norm(r[0]+' '+id+' '+(r[6]||'')+' '+(alias.get(r[0].toLowerCase())||'')).includes(needle))
 .sort((a,b)=>Number(norm(b[1][0]).startsWith(needle))-Number(norm(a[1][0]).startsWith(needle))||a[1][0].localeCompare(b[1][0]))
 return matches.map(([id,r])=>btn('dishPick:'+id,'<span>'+E(r[0])+'</span><small>'+number(r[1])+' kcal / 100 g</small>','dishOption')).join('')||empty('No matches. Add the details from the label below.')
}
function dishSearch(index){
 plateDraft.index=index
 dialog(index<0?'Add food':'Replace food',btn('dishBack',I('ChevronLeft',15)+'Review meal','text')+
 '<label>Search foods<input id="dishQuery" type="search" placeholder="Jollof, suya, plantain…"></label><small>Includes 27 foods from FAO/INFOODS Western Africa 2019 · per 100 g</small><div id="dishMatches">'+plateChoices('')+'</div>'+btn('dishManual','Enter nutrition manually','pill wide'))
}
function dishSaved(){
 dialog('Usual meals',note(hub.signed?'Saved to your account. Review portions each time.':'Saved privately on this device. Review portions each time.')+((state.usualMeals||[]).map((p,i)=>listItem('Utensils',p.title,p.rows.length+' foods · '+plateSum(p.rows).kcal+' kcal',circle('dishReuse:'+i,'Plus','Review '+E(p.title))+circle('dishForget:'+i,'Trash2','Forget '+E(p.title)))).join('')||empty('Select “Save as a usual meal” on your next review.'))+btn('scan','Scan food','primary wide'))
}
function dishPut(row){
 const i=plateDraft.index
 if(i<0){plateDraft.rows.push(row);plateDraft.basis.push(row.portion)}
 else {plateDraft.rows[i]=row;plateDraft.basis[i]=row.portion;plateDraft.flags[i]=''}
 plateView()
}
function scanComponents(id){
 return (id==='bowl'?['jollof','chicken','avo']:[id]).map(x=>plateFood(x))
}
function dishAction(a,id){
 const i=+id,p=plateDraft
 if(a==='dishSaved')return dishSaved()
 if(a==='dishReuse'){
  const saved=state.usualMeals[i]
  return plateStart(structuredClone(saved.rows),'Usual meal','MANUAL')
 }
 if(a==='dishForget'){state.usualMeals.splice(i,1);save();return dishSaved()}
 if(a==='dishCandidates'){
  const rows=Array.from(modal.querySelectorAll('[name=candidate]:checked'),el=>plateFood(el.value))
  if(!rows.length)return toast('Select a food or choose other foods')
  return plateStart(rows,'On-device suggestions','LOCAL_LIBRARY',$('.scanFrame img')?.src||'',[],{flags:rows.map(()=>'Selected match · Verify portion')})
 }
 if(a==='dishPhoto')return plateStart([],'Manual review','MANUAL',$('.scanFrame img')?.src||'')
 if(a==='dishBuild')return plateStart([],'Build a plate')
 if(a==='dishText')return analyzeHintOnly($('#scanHint').value.trim())
 if(a==='dishSample')return plateStart(['jollof','chicken','avo'].map(x=>plateFood(x)),'Example · editable portions','LOCAL_LIBRARY','images/meal.webp')
 if(a==='dishLocal')return plateStart(scanComponents(id),'On-device suggestion','LOCAL_LIBRARY',$('.scanFrame img')?.src)
 if(!p)return
 if(a==='dishRetry')return task(dishRetry)
 if(a==='dishUndo'){plateDraft=p.undo;return plateView()}
 if(a==='dishAdjust')return dishAdjust(i)
 if(a==='dishFactor'){
  const [index,factor]=id.split('_').map(Number),r=p.rows[index]
  r.portion=r.grams?Math.max(1,Math.round(p.basis[index]*factor)):Math.max(.1,plateNum(p.basis[index]*factor))
  $('[data-portion="'+index+'"]').value=r.portion
  plateStats();return
 }
 if(a==='dishBack')return plateView()
 if(a==='dishPick')return dishPut(plateFood(id))
 if(a==='dishChange'||a==='dishAdd')return dishSearch(a==='dishAdd'?-1:i)
 if(a==='dishManual')return dialog('Add one serving',`<form id="dishForm">${input('Food','name',$('#dishQuery')?.value||'','required maxlength="100"')}
 ${['Calories','Protein (g)','Carbs (g)','Fat (g)'].map((n,k)=>input(n,'n'+k,'','type="number" min="0" step="0.1" required max="'+plateLimits[k]+'"')).join('')}
 ${submit('Add to plate')}${btn('dishBack','Cancel','text wide')}</form>`)
 if(a==='dishRemove'){p.rows.splice(i,1);p.basis.splice(i,1);p.flags.splice(i,1);return plateView()}
 const r=p.rows[i]
 if(!r)return
 const step=r.grams?25:.5
 r.portion=plateNum(Math.max(r.grams?1:.1,Math.min(r.grams?5000:25,r.portion+(a==='dishMore'?step:-step))))
 $('[data-portion="'+i+'"]').value=r.portion
 plateStats()
}
document.addEventListener('input',({target:t})=>{
 if(t.id==='dishQuery')$('#dishMatches').innerHTML=plateChoices(t.value)
 if(t.form?.id!=='plateReview'||!plateDraft)return
 if(t.dataset.portion!=null){plateDraft.rows[+t.dataset.portion].portion=+t.value;plateStats()}
 if(t.name==='slot')plateDraft.slot=t.value
 if(t.name==='mealTitle')plateDraft.title=t.value
 if(t.id==='savePlate'){plateDraft.save=t.checked;$('#plateNickname').hidden=!t.checked}
})
function plateLog(f){
 const p=plateDraft
 if(!p)return
 const {valid,...total}=plateSum(p.rows)
 if(!valid)return toast('Check the quantities first')
 const name=p.rows.map(x=>x.name).join(' + ')
 if(p.batch)return recipeEditor()
 if(p.save){
  const title=f.mealTitle?.trim()||name.slice(0,45)
  state.usualMeals=[{title,rows:structuredClone(p.rows)},...(state.usualMeals||[]).filter(r=>r.title!==title)].slice(0,24)
 }
 const entry={name,day:key(),slot:f.slot,...total}
 state.meals.unshift(entry);syncMealToBackend(entry,p.source)
 plateDraft=null;commit(total.kcal+' kcal · Meal logged')
}
function scannerHome(label=false){
 labelScan=label&&!(mobileDisconnected()||profileOptions().localAI)
 stopCamera();cloudPhoto=false;plateHint='';plateDraft=null
 dialog('Scan food',`<div class="plateStart">
 ${!(mobileDisconnected()||profileOptions().localAI)?`<div class="segments scanTabs">${btn('plateMode','Meal',labelScan?'':'chosen')}${btn('labelMode','Nutrition label',labelScan?'chosen':'')}</div>`:''}
 ${labelScan?note('Fill the frame with the nutrition panel. Use clear light and show the serving size.'):('<div class="scanFrame still">'+photo('meal')+'</div>')}
 ${(mobileDisconnected()||profileOptions().localAI)?note(mobileDisconnected()?'Offline · Describe a meal or use saved foods. Photo and label estimates need a connection.':'Local tools only · Cloud estimates are off in Settings.'):labelScan?note('Selecting a label photo sends it to Gym Up and Google Gemini for reading. Photos are excluded from your log.'):`<label class="visionChoice"><input id="cloudPhoto" type="checkbox"><span>Use Gemini for this photo<small>Share the photo and any description with Gym Up and Google. Otherwise your photo stays here.</small></span></label>`}
 ${mobileDisconnected()?'':`<div class="fields">${btn('camera',I('Camera',18)+'Camera','primary wide orange')}${btn('upload',I('ImagePlus',18)+'Upload','primary wide')}</div>`}
 <input hidden style="display:none" id="upload" type="file" accept="image/*">
 ${labelScan?'':`
 <label>Describe a meal<input id="scanHint" maxlength="240" placeholder="200 g jollof rice, chicken and dodo"></label>
 <small>${(mobileDisconnected()||profileOptions().localAI)?'Matches foods on this device.':'Text estimates send this description to Gym Up and may use Gemini.'}</small>
 ${btn('dishText',I('Sparkle',16)+'Estimate from text','pill wide')}`}
 <div class="fields">${btn('barcode',I('ScanBarcode',16)+'Barcode','pill wide')}${btn('dishSaved',I('Bookmark',16)+'Usual meals','pill wide')}</div>
 <div class="fields">${btn('dishBuild','Build a plate','text wide')}${btn('dishSample','Try example','text wide')}</div></div>`)
}

function localDescription(text){
 const rows=[],missing=[]
 const aliases={egg:['egg','boiled egg','eyin'],jollof:['jollof','jollof rice','party rice'],moimoi:['moi moi','moin moin'],plantain:['plantain','dodo','fried plantain'],chicken:['chicken','grilled chicken'],fish:['fish','grilled fish'],beef:['beef suya','suya'],rice:['rice','white rice'],beans:['beans','ewa']}
 for(const raw of text.split(/[,;+&]|\b(?:and|with|plus)\b/i).map(x=>x.trim()).filter(Boolean)){
  const t=raw.toLowerCase().replace(/^half (?:a |an )/,'half ').replace(/^(half|one|two|three|four|five|six)\b/,x=>({half:'0.5',one:1,two:2,three:3,four:4,five:5,six:6})[x])
  const mass=t.match(/\b(\d+(?:\.\d+)?)\s*(kg|g|grams?)\b/)
  const count=!mass&&t.match(/^(\d+(?:\.\d+)?)\s*(?:(?:cooking )?(spoon|piece|serving|ball|slice|wrap|ladle)s?\s+)?(?:of )?/)
  const name=norm(t.replace(mass?.[0]||count?.[0]||'','')).replace(/\b(egg|plantain|banana|orange|apple)s\b/g,'$1')
  const db=(hub.foods||[]).find(f=>[f.name,f.name.split('(')[0],...(f.aliases||'').split(',')].some(a=>name&&norm(a)===name))
  const id=Object.keys(aliases).find(id=>aliases[id].includes(name))||Object.keys(foods).find(id=>[norm(id),norm(foods[id][0].split('(')[0]),...(foods[id][6]||'').split(',').map(norm)].includes(name))
  const useDb=db&&(!id||count?.[2]||!aliases[id])
  const row=useDb?{name:db.name,base:100,portion:db.grams,label:db.servingLabel,grams:true,values:[db.kcal100,db.p100,db.c100,db.f100].map(Number)}:id&&plateFood(id)
  if(!row||!name||rows.length>=20){missing.push(raw);continue}
  const unit=count?.[2],basis=row.label.toLowerCase()
  if(unit&&!['piece','serving'].includes(unit)&&!basis.includes(unit)){missing.push(raw);continue}
  if(mass)row.portion=Math.round(+mass[1]*(mass[2]==='kg'?1000:1))
  else if(count){
   const pieces=!useDb||unit==='serving'?1:+(basis.match(/^(\d+)\s/)?.[1]||1)
   row.portion=Math.round(row.portion*Number(count[1])/pieces)
  }
  if(plateCalc(row).valid)rows.push(row);else missing.push(raw)
 }
 return {rows,missing}
}
function estimatePlate(ai,image='',label=false){
 const flags=ai.items.map(x=>label?'Check the printed column':x.certainty==='LOW'?'Uncertain match · Check food':x.certainty==='HIGH'?'Likely match · Verify amount':x.certainty==='MEDIUM'?'Possible match · Check portion':'Estimated · Check portion')
 const via=label?'Gemini · Label':ai.mode==='GEMINI_LIVE'?'Gemini · '+(image?'Photo':'Description'):'Catalogue · Description'
 const missing=Array.isArray(ai.unmatched)?ai.unmatched.slice():[]
 if(ai.partial)missing.push('Some estimates were incomplete')
 plateStart(ai.items.map(plateItem),via,image&&ai.mode==='GEMINI_LIVE'?'AI_PHOTO':'LOCAL_LIBRARY',image,missing,{flags,label})
}
function dishAdjust(i){
 const r=plateDraft.rows[i],calc=plateCalc(r)
 if(!calc.valid)return toast('Check the amount first')
 dialog('Correct nutrition',`<form id="dishEdit" data-id="${i}">${note('Enter totals for '+r.portion+(r.grams?' g':' servings')+'. Future portion changes scale from these values.')}
 ${input('Food','name',r.name,'required maxlength="100"')}
 <div class="fields">${['Calories','Protein (g)','Carbs (g)','Fat (g)'].map((n,k)=>input(n,'n'+k,calc.values[k],'type="number" min="0" step="0.1" required max="'+plateLimits[k]+'"')).join('')}</div>
 ${submit('Update food')}${btn('dishBack','Cancel','text wide')}</form>`)
}
function dishUpdate(i,f){
 const p=plateDraft,r=p.rows[i]
 r.name=f.name.trim();r.label=r.grams?r.portion+' g · Adjusted':'1 serving · Adjusted'
 r.base=r.grams?r.portion:1
 r.values=plateKeys.map((_,k)=>Number(f['n'+k])/(r.grams?1:r.portion))
 p.flags[i]='';p.basis[i]=r.portion
 plateView()
}
async function dishRetry(){
 const p=plateDraft,t=$('#dishCorrection'),hint=t.value.trim()
 if(!hint)return t.focus()
 if(!p.image.startsWith('data:image/')||(mobileDisconnected()||profileOptions().localAI)||p.label)return
 const r=await gymFetch('/api/nutrition/scan-photo',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({imageBase64:p.image,mimeType:'image/jpeg',mealHint:hint})}).catch(()=>null)
 const ai=r?.ok?await r.json():null
 if(!t.isConnected||p!==plateDraft)return
 if(!ai?.items?.length||ai.mode!=='GEMINI_LIVE')return toast('Could not re-scan. Your edits are intact.')
 const before=plateDraft
 estimatePlate(ai,p.image)
 Object.assign(plateDraft,{slot:before.slot,save:before.save,title:before.title,undo:{...before,undo:null}})
 plateView()
}
