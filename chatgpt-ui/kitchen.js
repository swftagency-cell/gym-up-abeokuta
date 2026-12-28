'use strict'
const kitchenIdeas=[
 ...jIdeas,
 {name:'Moi moi & boiled plantain',foods:['moimoi','wa225']},
 {name:'Fonio, chicken & okra',foods:['wa28','chicken','wa496']},
 {name:'Kenkey with fish',foods:['wa45','fish']},
 {name:'Pawpaw & oats',foods:['oats','wa602']},
 {name:'Sweet potato, egg & salad',foods:['wa249','egg','salad']},
 {name:'Brown beans & avocado',foods:['wa343','avo']},
 {name:'Watermelon & mango',foods:['wa612','wa595']},
 {name:'Yam & efo riro',foods:['yam','efo']}
]
function kitchenTargets(){
 const meals=todayMeals()
 return [state.cal,prefs().p,prefs().c,prefs().f].map((goal,i)=>Math.max(0,Math.round(Number(goal||0)-sum(meals,['kcal','p','c','f'][i]))))
}
function kitchenRank(left){
 const seen=state.meals.filter(m=>m.day>=key(-6)).map(m=>m.name)
 return kitchenIdeas.map((item,id)=>{
  const rows=item.foods.map(k=>plateFood(k)),s=plateSum(rows)
  const score=[s.kcal,s.p,s.c,s.f].reduce((n,v,i)=>{
   const fit=Math.min(v,left[i]),extra=Math.max(0,v-left[i])
   return n+(fit-2*extra)/[500,35,80,30][i]
  },0)-rows.filter(r=>seen.some(m=>m.includes(r.name))).length*.25
  return {...item,id,s,score}
 }).sort((a,b)=>b.score-a.score)
}
function recentPlates(){
 const history=new Map()
 for(const [i,m] of state.meals.entries()){
  const k=norm(m.name)
  if(!k)continue
  if(!history.has(k))history.set(k,{m,i,count:0})
  const row=history.get(k)
  if(m.day>row.m.day)Object.assign(row,{m,i})
  row.count++
 }
 return [...history.values()].sort((a,b)=>b.count-a.count||b.m.day.localeCompare(a.m.day))
}
function kitchenView(section='ideas'){
 const [k,p,c,f]=kitchenTargets(),ideas=kitchenRank([k,p,c,f])
 const book=state.cookbook||[]
 const body=section==='ideas'?
 `<div class="gSummary"><small>Remaining today</small><h3>${number(k)} kcal</h3><p>${p}g protein · ${c}g carbs · ${f}g fat</p></div>
 ${note(k?'Sorted by your remaining targets and recent meals. Portions are editable. Check ingredients for allergies.':'You’ve reached today’s calorie target. Browse ideas and choose portions yourself.')}
 ${ideas.map(x=>tile('kit11Idea:'+x.id,'Utensils',E(x.name),x.s.kcal+' kcal · '+x.s.p+'g protein')).join('')}`:
 section==='recipes'?btn('kit11New',I('Plus',16)+' New recipe','primary wide orange')+
 note('Recipes stay on this device. Save the batch, then log just your portion.')+
 book.map((r,i)=>tile('kit11Recipe:'+i,'Bookmark',E(r.name),labelCount(r.yield,'serving')+' · '+batchTotals(r.rows,r.yield).kcal+' kcal each')).join(''):
 (recentPlates().slice(0,30).map(({m,i,count})=>tile('kit11Repeat:'+i,'Clock3',E(m.name),count+'× · '+pretty(m.day)+' · '+m.kcal+' kcal')).join('')||empty('Your logged meals will appear here.'))
 dialog('My kitchen','<div class="gPanel"><div class="segments gTabs">'+['Ideas','Recipes','Frequent'].map(t=>btn('kit11Tab:'+t.toLowerCase(),t,t.toLowerCase()===section?'chosen':'')).join('')+'</div>'+body+'</div>')
}
function batchTotals(rows,yieldCount,servings=1){
 const total=plateSum(rows)
 return Object.fromEntries(['kcal','p','c','f'].map((k,i)=>[k,i?plateNum(total[k]*servings/yieldCount):Math.round(total[k]*servings/yieldCount)]))
}
function batchRow(recipe,servings){
 const batch=plateSum(recipe.rows)
 return {name:recipe.name,label:'1 serving',base:1,grams:false,portion:servings,values:[batch.kcal,batch.p,batch.c,batch.f].map(v=>v/recipe.yield)}
}
function recipeEditor(){
 const p=plateDraft
 if(!p||!plateSum(p.rows).valid)return toast('Check the ingredients first')
 const existing=state.cookbook?.find(x=>x.id===p.recipeId)
 dialog('Save recipe',`<form id="kitchenRecipe">
 ${input('Recipe name','title',existing?.name||p.title,'required maxlength="45" placeholder="Sunday rice"')}
 ${input('Servings in this batch','yield',existing?.yield||2,'type="number" min="1" max="50" step="1" required')}
 <div class="gSummary" aria-live="polite"></div>
 ${note('Includes all listed ingredients. Saving a recipe does not add a meal to your log.')}
 ${submit('Save recipe')}${btn('dishBack','Back to ingredients','text wide')}</form>`)
 const form=$('#kitchenRecipe')
 const preview=()=>{
  const n=+form.elements.yield.value,x=batchTotals(p.rows,n||1)
  $('.gSummary').innerHTML=form.elements.yield.validity.valid?'<small>Per serving · estimate</small><h3>'+number(x.kcal)+' kcal</h3><p>'+x.p+'g protein · '+x.c+'g carbs · '+x.f+'g fat</p>':'Choose 1 to 50 servings'
 }
 form.oninput=preview;preview()
}
function saveRecipe(f){
 const book=(state.cookbook??=[])
 const entry={name:f.title.trim(),id:plateDraft.recipeId||crypto.randomUUID(),yield:+f.yield,rows:structuredClone(plateDraft.rows)}
 const index=book.findIndex(x=>x.id===entry.id)
 if(index<0&&book.length>=40)return failHub(Error('Remove a recipe before adding another.'))
 if(index>=0)book[index]=entry
 else book.unshift(entry)
 plateDraft=null;save();recipeDetail(Math.max(0,index))
}
function recipeDetail(i){
 const r=state.cookbook[i]
 dialog(E(r.name),btn('kit11Tab:recipes',I('ChevronLeft',16)+' Recipes','text')+
 '<div class="gPanel">'+note(labelCount(r.yield,'serving')+' in the full batch')+
 r.rows.map(x=>'<div class="gRow"><b>'+E(x.name)+'</b><small>'+x.portion+(x.grams?' g':' servings')+'</small></div>').join('')+
 '<form id="recipePortion" data-id="'+i+'">'+input('Servings to review','amount',1,'type="number" min="0.1" max="25" step="0.1" required')+
 '<output class="gSummary"></output>'+submit('Review portion')+'</form>'+
 btn('kit11Edit:'+i,'Edit ingredients','text wide')+btn('kit11Remove:'+i,'Delete recipe','text wide accountDanger')+'</div>')
 const form=$('#recipePortion')
 form.oninput=()=>{
  const row=batchRow(r,+form.elements.amount.value),x=plateSum([row])
  form.querySelector('output').textContent=x.valid?x.kcal+' kcal · '+x.p+'g protein · '+x.c+'g carbs · '+x.f+'g fat':'Check the portion'
  form.querySelector('button').disabled=!x.valid
 }
 form.oninput()
}
function kitchenAction(a,id){
 if(a==='kit11Tab')return kitchenView(id)
 if(a==='kit11New')return plateStart([],'Recipe ingredients','MANUAL','',[],{batch:true})
 if(a==='kit11Save')return recipeEditor()
 if(a==='kit11Recipe')return recipeDetail(+id)
 if(a==='kit11Edit'){
  const r=state.cookbook[+id]
  return plateStart(structuredClone(r.rows),'Recipe ingredients','MANUAL','',[],{batch:true,recipeId:r.id})
 }
 if(a==='kit11Remove')return confirmAction('Delete recipe?','Previously logged servings will stay in your history.','kit11Erase:'+id,'Delete recipe')
 if(a==='kit11Erase'){state.cookbook.splice(+id,1);save();return kitchenView('recipes')}
 if(a==='kit11Idea')return plateStart(kitchenIdeas[+id].foods.map(k=>plateFood(k)),'Meal idea')
 if(a==='kit11Repeat'){
  const m=state.meals[+id]
  const rows=m.items?.length?m.items.map(plateItem):[]
  const fallback={name:m.name.slice(0,100),label:'Previous meal',base:1,portion:1,grams:false,values:[m.kcal,m.p,m.c,m.f].map(x=>Number(x||0))}
  return plateStart(plateSum(rows).valid?rows:[fallback],'Previous meal · Check portions','MANUAL')
 }
}
