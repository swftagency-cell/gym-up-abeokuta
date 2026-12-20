'use strict'
// Editable pilot food library (per-100 g values) + PHP backend Nigerian food library + AI Photo & Barcode scanning.
// [name, kcal, protein, carbohydrate, fat, suggested portion in grams]
const foods={
 jollof:['Jollof rice',165,3.5,28,5.2,220],chicken:['Grilled chicken',165,31,0,3.6,130],bowl:['Jollof, chicken & avocado',170,12,18,6,400],
 rice:['White rice, cooked',130,2.7,28,.3,200],plantain:['Fried plantain (Dodo)',238,1.5,38,9.4,100],beans:['Stewed honey beans (Ewa)',143,7,21,3.4,220],yam:['Boiled yam',119,1.5,28,.2,180],
 egg:['Boiled egg',155,13,1,11,50],avo:['Avocado',160,2,9,15,75],oats:['Oatmeal, cooked',71,2.5,12,1.5,250],fish:['Grilled tilapia / Titus',190,20,.5,12,130],beef:['Beef Suya (grilled)',237,23,5.4,13.3,120],moimoi:['Moi moi (steamed bean pudding)',140,7.2,15,5.7,160],egusi:['Egusi soup',189,7.8,5,15.3,150],eba:['Eba (garri swallow)',144,.6,34.4,.2,250],amala:['Amala (yam flour swallow)',132,1.4,30.8,.2,250],ewedu:['Ewedu & Gbegiri combo',81,4.2,9.4,2.8,180],efo:['Efo Riro (vegetable soup)',120,5.7,6,8,150],akara:['Akara (fried bean cakes)',225,8.8,19.2,12.5,120],boli:['Roasted plantain (Boli)',140,1.3,33.3,.4,150],indomie:['Indomie noodles + egg',150,5.2,17.7,6.3,260],zobo:['Zobo hibiscus drink',17,.1,4.2,0,500],salad:['Mixed vegetable salad',28,1,5,.4,130],
 924:['Guacamole',150,2,8,13,60],925:['Clear soup',15,2,1,.3,240],926:['Hot pot',110,9,5,6,300],927:['Trifle',180,3,26,7,120],928:['Ice cream',207,3.5,24,11,100],929:['Ice pop',80,0,20,0,70],
 930:['Bread',265,9,49,3,60],931:['Bagel',250,10,49,2,95],932:['Pretzel',380,10,80,3,50],933:['Cheeseburger',300,16,25,15,180],934:['Hot dog',290,10,24,18,130],935:['Mashed potatoes',110,2,17,4,180],936:['Cabbage',25,1,6,.1,100],937:['Broccoli',34,3,7,.4,100],938:['Cauliflower',25,2,5,.3,100],939:['Zucchini',17,1,3,.3,100],940:['Spaghetti squash',31,1,7,.6,120],941:['Acorn squash',40,1,10,.1,120],942:['Butternut squash',45,1,12,.1,120],943:['Cucumber',15,.7,4,.1,100],944:['Artichoke',47,3,11,.2,100],945:['Bell pepper',31,1,6,.3,120],947:['Mushroom',22,3,3,.3,80],948:['Apple',52,.3,14,.2,180],949:['Strawberry',32,.7,8,.3,150],950:['Orange',47,1,12,.1,140],951:['Lemon',29,1,9,.3,60],952:['Fig',74,.8,19,.3,50],953:['Pineapple',50,.5,13,.1,150],954:['Banana',89,1,23,.3,118],955:['Jackfruit',95,2,23,.6,120],956:['Custard apple',101,2,25,.6,100],957:['Pomegranate',83,2,19,1,100],959:['Pasta carbonara',190,8,24,7,230],960:['Chocolate syrup',279,2,66,1,20],962:['Meatloaf',220,16,8,14,150],963:['Pizza',266,11,33,10,110],964:['Pot pie',220,6,23,12,200],965:['Burrito',206,7,32,5,200],967:['Espresso',9,0,2,0,30],987:['Corn',96,3,21,1.5,100]
}
const sampleBarcodes=[
 ['6151100001012','Indomie + Egg'],
 ['6151100020105','Gala Roll'],
 ['6151100050331','Maltina 330ml'],
 ['5449000000996','Coca-Cola 500ml'],
 ['5010029000016','Rolled Oats']
]
let cloudPhoto=false,plateHint=''
let camera=null,modelPromise,scanId=0,lastAiPlate=null,barcodeTimer=null

function mergeBackendFoods(list){
 if(!Array.isArray(list))return
 const existingNames=new Set(Object.values(foods).map(v=>v[0].toLowerCase()))
 for(const item of list){
  if(!item?.key||!item?.name)continue
  if(!existingNames.has(item.name.toLowerCase())){
   foods[item.key]=[item.name,item.kcal100,item.p100,item.c100,item.f100,item.grams]
   existingNames.add(item.name.toLowerCase())
  }
 }
}

function defaultMealSlot(){
 const h=new Date().getHours()
 return h<11?'Breakfast':h<16?'Lunch':h<21?'Dinner':'Snack'
}

function stopCamera(){
 if(barcodeTimer){clearInterval(barcodeTimer);barcodeTimer=null}
 camera?.getTracks().forEach(t=>t.stop());camera=null;scanId++
}

function loadNet(){
 if(!modelPromise)modelPromise=(window.tf?Promise.resolve():new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='tf.min.js';script.onload=resolve;script.onerror=reject;document.head.append(script)
 })).then(async()=>{await tf.setBackend('cpu');await tf.ready();const [base,refs]=await Promise.all([tf.loadLayersModel('model/model.json'),gymFetch('model/foods.json').then(r=>r.json())])
 const net=tf.model({inputs:base.inputs,outputs:[base.outputs[0],base.getLayer('global_average_pooling2d_1').output]})
 return {net,refs}}).catch(e=>{modelPromise=null;throw e})
 return modelPromise
}

function histogram(rgb){
 const hist=Array(125).fill(0)
 for(let i=0;i<rgb.length;i+=3){
  const index=Math.floor(rgb[i]/52)*25+Math.floor(rgb[i+1]/52)*5+Math.floor(rgb[i+2]/52)
  hist[index]++
 }
 return hist.map(x=>Math.sqrt(3*x/rgb.length))
}

function syncMealToBackend(meal,source='LOCAL_LIBRARY'){
 saveEntry('meals',meal,source)
}

function scanAction(a,arg){
 if(a==='suggest'){
  const el=$('#portion select[name="food"]');if(!el)return
  el.value=arg;el.dispatchEvent(new Event('input',{bubbles:true}))
  el.closest('form').scrollIntoView({block:'nearest'});return
 }
 if(a==='grams'){
  const gInput=$('#portion input[name="grams"]');if(!gInput)return
  gInput.value=arg;gInput.dispatchEvent(new Event('input',{bubbles:true}));return
 }
 if(a==='logplate'){
  if(!lastAiPlate?.items?.length)return
  const slot=$('#portion select[name="slot"]')?.value||defaultMealSlot()
  let totalKcal=0
  for(const item of lastAiPlate.items){
   const m={
    name:item.name,
    kcal:Math.round(item.caloriesKcal*(item.quantity||1)),
    p:Math.round(item.proteinG*(item.quantity||1)),
    c:Math.round(item.carbsG*(item.quantity||1)),
    f:Math.round(item.fatG*(item.quantity||1)),
    slot,
    day:key()
   }
   totalKcal+=m.kcal
   state.meals.unshift(m)
   syncMealToBackend(m,'AI_PHOTO')
  }
  lastAiPlate=null
  commit(totalKcal+' kcal plate logged');return
 }
 if(a==='aihint'){
  const hint=$('#scanHint')?.value?.trim()
  if(!hint){toast('Enter dishes on your plate first, or tap Try sample bowl');return}
  analyzeHintOnly(hint);return
 }
 if(a==='barcode'){
  openBarcodeDialog();return
 }
 if(a==='bcam'){
  startBarcodeCamera();return
 }
 if(a==='bcode'){
  lookupBarcode(arg);return
 }
 if(a==='sample'){const img=$('.scanFrame img');if(img?.naturalWidth)analyze(img);return}
 if(a==='scan'){
  lastAiPlate=null;cloudPhoto=false;plateHint=''
  stopCamera()
  dialog('Scan food',`<div class="scanFrame">${photo('meal')}</div>
  ${note('Choose a photo or scan a barcode. Check portions before logging.')}
  <label class="visionChoice"><input id="cloudPhoto" type="checkbox"><span>Use AI for this photo<small>Send a cropped photo and optional hint to Gym Up and Google Gemini. Leave off to scan on this device.</small></span></label>
  <div class="fields">${btn('camera',I('Camera')+'Use camera','primary orange wide')}${btn('barcode',I('ScanBarcode')+'Scan barcode','primary wide')}</div>
  ${uploadButton()}
  <label style="margin-top:10px">Meal description (optional)<input id="scanHint" placeholder="e.g. Amala, ewedu, grilled fish — or Jollof, chicken, dodo"></label>
  <small>Estimating from text shares your description with Gym Up and may use Gemini.</small><div class="between">${btn('aihint',I('Sparkle',16)+'Estimate from hint','text wide')}${btn('sample','Try sample bowl','text wide')}</div>
  ${btn('food','Browse food library','wide text')}`)
 }else if(a==='upload')$('#upload').click()
 else if(a==='camera')startCamera()
 else if(a==='capture'){if($('video')?.videoWidth)analyze($('video'))}
 else if(a==='food'){stopCamera();dialog('Add food',foodForm('')+'<div class="between">'+btn('scan',I('ScanLine')+'Scan photo','wide text')+btn('barcode',I('ScanBarcode')+'Scan barcode','wide text')+'</div>')}
 else if(a==='custom'){
  dialog('Custom food',`<form id="manual">${slotSelectHtml()}${input('Food name','name','','required maxlength="70"')}${input('Calories in this serving','kcal','','required type="number" min="0" max="99999"')}<div class="fields">${['Protein','Carbs','Fat'].map(n=>input(n+' (g)',n[0].toLowerCase(),0,'type="number" min="0" max="9999" step="any"')).join('')}</div>${submit('Log food')}</form>`)
 }
}

function slotSelectHtml(selected=defaultMealSlot()){
 return `<label>Meal slot<select name="slot">${['Breakfast','Lunch','Dinner','Snack'].map(s=>`<option value="${s}" ${s===selected?'selected':''}>${s}</option>`).join('')}</select></label>`
}

function uploadButton(){return btn('upload',I('ImagePlus')+'Upload photo','primary wide')+'<input hidden style="display:none" id="upload" type="file" accept="image/*">'}

async function openBarcodeDialog(){
 stopCamera()
 dialog('Scan barcode',`<div id="bcamBox"></div>
 ${note('Look up packaged Nigerian snacks, drinks, oats or groceries via Gym Up’s catalogue & Open Food Facts.')}
 <form id="barcodeForm">
  ${input('Barcode number','code','','required placeholder="e.g. 6151100001012"')}
  <div class="fields">${submit('Look up barcode')}${btn('bcam',I('Camera')+'Live camera','primary wide')}</div>
 </form>
 <div class="chipRow">${sampleBarcodes.map(([c,l])=>btn('bcode:'+c,I('ScanBarcode',14)+l,'chipBtn')).join('')}</div>
 <div id="barcodeResult"></div>
 ${btn('food','Search food library instead','wide text')}`)
}

async function startBarcodeCamera(){
 stopCamera();const id=scanId
 const box=$('#bcamBox');if(!box)return
 box.innerHTML='<div class="scanFrame"><video autoplay muted playsinline></video></div>'
 try{
  const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
  if(scanId!==id||!$('video')){stream.getTracks().forEach(t=>t.stop());return}
  camera=stream;$('video').srcObject=stream;await $('video').play()
  if('BarcodeDetector' in window){
   const detector=new window.BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e','code_128']})
   barcodeTimer=setInterval(async()=>{
    const v=$('video');if(!v||scanId!==id){clearInterval(barcodeTimer);return}
    try{
     const codes=await detector.detect(v)
     if(codes?.length&&codes[0].rawValue){
      const raw=codes[0].rawValue
      stopCamera();box.innerHTML=''
      const inp=$('#barcodeForm input[name="code"]');if(inp)inp.value=raw
      lookupBarcode(raw)
     }
    }catch{}
   },450)
  }else{
   toast('Enter the barcode digits below or tap a product chip')
  }
 }catch{
  stopCamera();box.innerHTML=note('Camera permission unavailable — enter the digits or tap a quick Nigerian product below.')
 }
}

let barcodeLookup=0
async function lookupBarcode(code){
 const clean=String(code||'').trim();if(!clean)return
 const target=$('#barcodeResult');if(!target)return
 const lookup=String(++barcodeLookup);target.dataset.lookup=lookup;target.innerHTML=note('Looking up '+escapeHTML(clean)+' in the catalogue…')
 try{
  const res=await gymFetch('/api/nutrition/scan-barcode?code='+encodeURIComponent(clean))
  const data=await res.json()
  if(!target.isConnected||target.dataset.lookup!==lookup)return
  if(!data.found||!data.item){
   if(target)target.innerHTML=note('No match found for barcode '+escapeHTML(clean)+'. Log it with Custom calories below.')+btn('custom','Enter custom calories','pill wide')
   return
  }
  const it=data.item
  dialog('Review scanned item',note(`Matched via ${data.source==='LOCAL_LIBRARY'?'Gym Up Nigerian Catalog':'Open Food Facts'} (${escapeHTML(it.unitLabel)}). Confirm calories and log.`)+
   `<form id="manual" data-source="BARCODE">${slotSelectHtml()}${input('Food name','name',it.name,'required maxlength="90"')}${input('Calories in this serving','kcal',it.caloriesKcal,'required type="number" min="0" max="99999"')}<div class="fields">${input('Protein (g)','p',Math.round(it.proteinG),'type="number" min="0" max="999" step="any"')}${input('Carbs (g)','c',Math.round(it.carbsG),'type="number" min="0" max="999" step="any"')}${input('Fat (g)','f',Math.round(it.fatG),'type="number" min="0" max="999" step="any"')}</div>${submit('Confirm & log food')}</form>`+
   btn('barcode','Scan another barcode','wide text'))
 }catch{
  if(target.isConnected&&target.dataset.lookup===lookup)target.innerHTML=note('Could not reach barcode service. Try Custom food.')
 }
}

async function analyzeHintOnly(hint){
 dialog('Estimating plate…',note('Matching "'+escapeHTML(hint)+'" against Gym Up’s food library…'))
 const waiting=$('#modalTitle')
 try{
  const res=await gymFetch('/api/nutrition/scan-photo',{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({mealHint:hint})
  })
  const ai=res.ok?await res.json():null
  if(!waiting.isConnected)return
  lastAiPlate=ai
  if(!ai?.items?.length){dialog('No match yet',note('Try a specific dish, or search and choose a portion below.')+foodForm('')+btn('scan','Try again','wide text'));return}
  dialog('Review AI meal estimate',renderAiPlateHtml(ai)+foodForm('')+btn('scan','Back to scanner','wide text'))
 }catch{
  if(!waiting.isConnected)return
  dialog('Add food',foodForm(''))
 }
}

function renderAiPlateHtml(ai){
 if(!ai?.items?.length)return ''
 const total=ai.items.reduce((s,x)=>s+Math.round(x.caloriesKcal*(x.quantity||1)),0)
 return `<div class="aiPlateBox">
  <div class="plateHeader"><b>${I('Sparkle',16)} ${ai.mode==='GEMINI_LIVE'?'Gemini Vision Plate':'Nigerian Plate Estimate'}</b><span class="plateBadge">${total} kcal</span></div>
  <div class="aiPlateRows">${ai.items.map(x=>`<div class="aiPlateRow"><span><b>${escapeHTML(x.name)}</b> <small style="color:var(--muted)">· ${escapeHTML(x.unitLabel)}</small></span><b>${Math.round(x.caloriesKcal*(x.quantity||1))} kcal</b></div>`).join('')}</div>
  ${btn('logplate',I('Check',17)+'Confirm & log full plate ('+total+' kcal)','primary orange wide')}
  <small style="display:block;margin-top:8px;color:var(--muted);font-size:.78rem">${escapeHTML(ai.disclaimer||'Estimates only — adjust or log single dish below.')}</small>
 </div>`
}

function captureChoices(){
 cloudPhoto=!!$('#cloudPhoto')?.checked
 plateHint=$('#scanHint')?.value?.trim()||''
}
async function startCamera(){
 captureChoices()
 stopCamera();let id=scanId
 dialog('Scan food','<div class="scanFrame"><video autoplay muted playsinline></video></div>'+btn('capture',I('Aperture')+'Capture food','primary orange wide')+uploadButton())
 try{
  const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
  if(scanId!==id||!$('video')){stream.getTracks().forEach(t=>t.stop());return}
  camera=stream;$('video').srcObject=stream;await $('video').play()
 }catch(e){if(id===scanId){stopCamera();dialog('Camera unavailable',note('Allow camera access in your browser settings or choose a photo from your device.')+uploadButton()+btn('food','Add manually','text wide'))}}
}

document.addEventListener('change',async e=>{
 if(e.target.id!=='upload'||!e.target.files[0])return
 const file=e.target.files[0],img=new Image(),url=URL.createObjectURL(file);stopCamera();const id=scanId
 try{img.src=url;await img.decode();if(id===scanId)await analyze(img)}
 catch{if(id===scanId)dialog('Unable to read photo',note('Try a JPEG, PNG or WebP photo.')+uploadButton()+btn('food','Add manually','text wide'))}
 finally{URL.revokeObjectURL(url)}
})

async function analyze(img){
 if($('#cloudPhoto'))captureChoices()
 const hintVal=plateHint,allowCloud=cloudPhoto
 cloudPhoto=false;plateHint=''
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),w=img.videoWidth||img.naturalWidth,h=img.videoHeight||img.naturalHeight,d=Math.min(w,h)
 canvas.width=canvas.height=448;ctx.drawImage(img,(w-d)/2,(h-d)/2,d,d,0,0,448,448)
 const dataUrl=canvas.toDataURL('image/jpeg',.85)
 stopCamera();const id=scanId
 dialog('Scanning food…',`<div class="scanFrame"><img alt="Your food" src="${dataUrl}"></div><div id="match">${inlineLoader()}${note('Looking for a match…')}${btn('food','Add manually','text wide')}</div>`)

 // Run PHP Backend AI Vision / Nigerian Meal Engine in parallel with on-device TF.js MobileNet
 const aiPromise=!allowCloud?Promise.resolve(null):gymFetch('/api/nutrition/scan-photo',{
  method:'POST',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({imageBase64:dataUrl,mimeType:'image/jpeg',mealHint:hintVal||undefined})
 }).then(r=>r.ok?r.json():null).catch(()=>null)

 let match='',message='',suggestions=[]
 try{
  const {net,refs}=await loadNet();if(scanId!==id)return
  const [scores,vec,colors]=tf.tidy(()=>{
   const pixels=tf.image.resizeBilinear(tf.browser.fromPixels(canvas),[224,224],true)
   const [prediction,features]=net.predict(pixels.toFloat().div(127.5).sub(1).expandDims())
   return [prediction.dataSync(),features.dataSync(),histogram(pixels.dataSync())]
  })
  const sorted=Array.from(scores.keys()).sort((a,b)=>scores[b]-scores[a])
  const norm=Math.hypot(...vec)||1
  const local=refs.map(([rid,v,h])=>{
   const similarity=v.reduce((sum,x,j)=>sum+x*vec[j],0)/(norm*10000)
   const color=h.reduce((sum,x,j)=>sum+x*colors[j],0)
   return {id:rid,score:similarity*.85+color*.15}
  }).sort((a,b)=>b.score-a.score)
  const best=local[0],hit=sorted[0]
  if(foods[hit]&&scores[hit]>.65&&best.score<.80)match=String(hit)
  else if(best.score>.76&&best.score-local.find(x=>x.id!==best.id).score>.065)match=best.id
  else if(best.score>.59){
   suggestions=[...new Set(local.filter(x=>x.score>best.score-.14).map(x=>x.id))].slice(0,3)
   message='Possible matches. Choose the closest dish and check the weight.'
  }else if(foods[hit]&&scores[hit]>.38)suggestions=[String(hit)]
  if(match)message='Possible match · '+foods[match][0]+'. Confirm the food and adjust the serving weight.'
  else if(suggestions.length)message=message||'Unsure about this food. Confirm the suggestion or pick a different dish.'
  else if(sorted.slice(0,4).some(x=>[923,809,659,813].includes(x))){message='This looks like a prepared meal. Confirm the plate below or log each dish.'}
  else message='No reliable match. Choose a food below.'
 }catch{message='Choose a food below to continue.'}

 const ai=await aiPromise
 if(scanId!==id||!$('#match'))return
 lastAiPlate=(ai&&(ai.mode==='GEMINI_LIVE'||hintVal||!match))?ai:null
 $('#modalTitle').textContent='Review scan';$('.scanFrame').classList.add('still')
 $('#match').innerHTML=(lastAiPlate?renderAiPlateHtml(lastAiPlate):'')+note(message)+'<div class="suggestions">'+suggestions.filter(x=>foods[x]).map(x=>btn('suggest:'+x,foods[x][0])).join('')+'</div>'+foodForm(match||'')+btn('scan','Scan again','wide text')
}

function foodOptionsHtml(selectedId,filterText=''){
 const q=filterText.trim().toLowerCase()
 return Object.entries(foods)
  .filter(([k,v])=>!q||v[0].toLowerCase().includes(q)||k===selectedId)
  .sort((a,b)=>a[1][0].localeCompare(b[1][0]))
  .map(([x,v])=>`<option value="${x}" ${selectedId===x?'selected':''}>${escapeHTML(v[0])}</option>`)
  .join('')
}

function foodForm(id){
 return `<form id="portion">
  ${slotSelectHtml()}
  <label>Search Nigerian & everyday foods<input type="search" id="foodSearch" placeholder="Type Jollof, Amala, Egusi, Suya, Oats, Chicken…" autocomplete="off"></label>
  <label>Food<select required name="food"><option value="">Select a food</option>${foodOptionsHtml(id)}</select></label>
  ${input('Serving weight (g)','grams',foods[id]?.[5]||'','type="number" required min="1" max="10000"')}
  <div class="chipRow">${[['100','100g'],['150','150g spoon'],['250','250g wrap'],['350','350g plate']].map(([g,l])=>btn('grams:'+g,l,'chipBtn')).join('')}</div>
  <div id="estimate">${id&&foods[id]?preview(calculate(id,foods[id][5])):''}</div>
  ${submit('Log food')}
 </form>${btn('custom','Enter custom calories','wide text')}`
}

function calculate(id,g){
 let [name,...v]=foods[id]
 let [kcal,p,c,f]=v.map(n=>Math.round(n*g/100))
 return {name,kcal,p,c,f,grams:+g}
}

function preview(m){return `<div class="previewValues"><b>≈ ${number(m.kcal)} kcal</b><br><small>${m.p}g protein · ${m.c}g carbs · ${m.f}g fat</small></div>`}

document.addEventListener('input',e=>{
 if(e.target.id==='foodSearch'){
  const form=e.target.closest('form'),sel=form?.elements?.food;if(!sel)return
  const cur=sel.value
  sel.innerHTML='<option value="">Select a food</option>'+foodOptionsHtml(cur,e.target.value)
  const firstOpt=sel.querySelector('option[value]:not([value=""])')
  if(!firstOpt){form.elements.grams.value='';$('#estimate').textContent='No matching food. Try another name.';return}
  if(e.target.value.trim()&&firstOpt){
   sel.value=firstOpt.value
   form.elements.grams.value=foods[sel.value]?.[5]||''
   $('#estimate').innerHTML=preview(calculate(sel.value,+form.elements.grams.value))
  }
  return
 }
 if(e.target.form?.id!=='portion')return
 const f=e.target.form.elements,id=f.food.value
 if(e.target.name==='food')f.grams.value=foods[id]?.[5]||''
 $('#estimate').innerHTML=id&&foods[id]&&f.grams.validity.valid?preview(calculate(id,+f.grams.value)):''
})

function submitMeal(form,f){
 if(form.id==='barcodeForm'){lookupBarcode(f.code);return}
 const slot=f.slot||defaultMealSlot()
 const m=form.id==='portion'
  ?{...calculate(f.food,f.grams),slot}
  :{name:f.name,kcal:+f.kcal,p:Math.round(+f.p||0),c:Math.round(+f.c||0),f:Math.round(+f.f||0),slot}
 const entry={...m,day:key()}
 state.meals.unshift(entry)
 syncMealToBackend(entry,form.id==='portion'?'LOCAL_LIBRARY':form.dataset.source||'MANUAL')
 commit(m.kcal+' kcal logged')
}
window.addEventListener('pagehide',stopCamera)
