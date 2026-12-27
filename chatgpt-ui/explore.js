'use strict'
// State / city / neighbourhood. Only public place names belong in this index.
const ngPlaces={
 Abia:'Umuahia|Aba',Adamawa:'Yola|Mubi',AkwaIbom:'Uyo|Eket',Anambra:'Awka|Onitsha|Nnewi',Bauchi:'Bauchi',Bayelsa:'Yenagoa',Benue:'Makurdi|Gboko',Borno:'Maiduguri',
 CrossRiver:'Calabar|Ikom',Delta:'Asaba|Warri|Sapele',Ebonyi:'Abakaliki',Edo:'Benin City|Ekpoma',Ekiti:'Ado-Ekiti',Enugu:'Enugu|Nsukka',
 FCT:'Abuja:Wuse,Wuse 2,Garki,Maitama,Gwarinpa,Jabi,Asokoro,Lugbe,Kubwa,Utako,Central Area|Gwagwalada|Kuje',
 Gombe:'Gombe',Imo:'Owerri|Orlu',Jigawa:'Dutse',Kaduna:'Kaduna|Zaria',Kano:'Kano:Nassarawa,Tarauni,Hotoro',Katsina:'Katsina',Kebbi:'Birnin Kebbi',Kogi:'Lokoja|Okene',Kwara:'Ilorin|Offa',
 Lagos:'Lagos:Lekki,Lekki Phase 1,Victoria Island,Ikoyi,Ajah,Sangotedo,Ikeja,Ikeja GRA,Yaba,Surulere,Magodo,Ojodu,Ogba,Alimosho,Gbagada,Festac,Maryland,Oshodi,Apapa,Ilupeju,Isolo,Agege,Ikorodu,Anthony,Ajegunle,Amuwo Odofin|Epe|Badagry',
 Nasarawa:'Lafia|Keffi|Karu',Niger:'Minna|Suleja|Bida',
 Ogun:'Abeokuta:Kuto,Ibara,Ibara GRA,Adigbe,Oke-Ilewo,Panseke,Omida,Lafenwa,Camp,Obantoko,Asero,Olomore,Ita Eko|Sagamu|Ijebu Ode|Ota|Ifo|Mowe|Ibafo|Ilaro',
 Ondo:'Akure|Ondo|Owo',Osun:'Osogbo|Ile-Ife|Ilesa',Oyo:'Ibadan:Bodija,Oluyole,Dugbe,Akobo,Ring Road,Challenge,Jericho,Mokola|Ogbomoso|Oyo',
 Plateau:'Jos',Rivers:'Port Harcourt:GRA,Trans Amadi,Rumuola,Woji,Choba,D-Line|Bonny',Sokoto:'Sokoto',Taraba:'Jalingo',Yobe:'Damaturu',Zamfara:'Gusau'
}
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const termsMatch=(s,q)=>norm(q).split(' ').every(t=>norm(s).includes(t))
const catalogue=[]
for(const [key,cities] of Object.entries(ngPlaces)){
 const region=key.replace(/([a-z])([A-Z])/g,'$1 $2')
 catalogue.push(region)
 for(const c of cities.split('|')){
  const [city,areas]=c.split(':'),label=city===region?city:city+', '+region
  if(city!==region)catalogue.push(label)
  if(areas)for(const a of areas.split(','))catalogue.push(a+', '+label)
 }
}
const defaultPlaces=['Abeokuta, Ogun','Lagos','Abuja, FCT','Ibadan, Oyo','Port Harcourt, Rivers','Kano','Enugu','Benin City, Edo']
function canonicalPlace(label){
 const text=String(label||'').trim()
 if(!text)return ''
 const parts=norm(text).replace(/ state$/,'')
 if(!parts)return text
 return catalogue.find(x=>norm(x)===parts)||catalogue.find(x=>norm(x.slice(0,x.lastIndexOf(',')))===parts&&x.includes(','))||catalogue.find(x=>norm(x.split(',')[0])===parts)||text
}
function gymArea(g){return canonicalPlace(g.locality||g.area)}
function inPlace(label){
 if(!browseArea)return true
 const v=norm(canonicalPlace(label)),k=norm(browseArea)
 return v===k||v.endsWith(' '+k)
}
let browseArea='',recentAreas=[],placeRows=[],shopMode='All',gymQuery=''
function restoreArea(){
 const saved=localRead('browseArea',{})
 browseArea=typeof saved?.label==='string'?saved.label:''
 recentAreas=Array.isArray(saved?.recent)?saved.recent.filter(x=>typeof x==='string').slice(0,3):[]
}
function selectArea(label){
 browseArea=label
 if(label)recentAreas=[label,...recentAreas.filter(a=>a!==label)].slice(0,3)
 try{localStorage.setItem(deviceKey('browseArea'),JSON.stringify({label,recent:recentAreas}))}catch{}
 closeModal();render()
}
function exploreBar(){
 return `<div class="exploreBar"><div class="segments">${[['Community','Feed'],['Creators','People'],['Discover','Gyms'],['Marketplace','Shop']].map(([id,name])=>btn('nav:'+id,name,page===id?'chosen':'',id==='Creators'?'People and creators':name)).join('')}</div>${['Community','Creators'].includes(page)?'':btn('region',I('MapPin',16)+'<span>'+E(browseArea||'All Nigeria')+'</span>'+I('ChevronDown',14),'locate','Change location, '+E(browseArea||'All Nigeria'))}</div>`
}
function placeOptions(q=''){
 const locations=[...new Set([...catalogue,...gymList().map(gymArea),...(hub.items||[]).map(x=>canonicalPlace(x.pickupArea))].filter(Boolean))]
 const query=new Map(Object.entries({'vi':'Victoria Island','f c t':'FCT','federal capital territory':'FCT','ph':'Port Harcourt','abuja fct':'Abuja','uyo akwa ibom':'Uyo'})).get(norm(q))||norm(q).replace(/ state$/,'')
 const matches=locations.filter(x=>termsMatch(x,query)||norm(x).replaceAll(' ','').includes(norm(query).replaceAll(' ','')))
 const rank=x=>norm(x)===norm(query)||norm(x.split(',')[0])===norm(query)?0:norm(x).startsWith(norm(query))?1:2
 matches.sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b))
 placeRows=[]
 function group(title,values){
  const rows=values.filter(x=>!placeRows.includes(x))
  if(!rows.length)return ''
  return `<h3>${E(title)}</h3>`+rows.map(x=>{
   const idx=placeRows.push(x)-1
   return btn('regionPick:'+idx,I('MapPin',17)+'<span>'+E(x.split(', ')[0])+'<small>'+E(x.split(', ').slice(1).join(', ')|| (x==='FCT'?'Federal Capital Territory':catalogue.includes(x)?'State':'Nigeria'))+'</small></span>'+(x===browseArea?I('Check',18):I('ChevronRight',15)),'placeOption')
  }).join('')
 }
 const all=btn('regionClear',I('Compass',18)+'<span>All Nigeria</span>'+(!browseArea?I('Check',18):''),'placeOption allPlaces')
 if(norm(q))return (['all nigeria','nigeria'].includes(norm(q))?all:group('Matching locations',matches))||empty('No area found. Try the nearest city or state.')+all
 return all+group('Recent',recentAreas)+group('Popular locations',defaultPlaces)+group('All locations',matches)
}
function chooseArea(){
 dialog('Choose location',`<label class="search wideSearch">${I('Search',18)}<input id="placeQuery" type="search" autocomplete="off" aria-label="Search locations" placeholder="Area, city or state"></label><div id="placeList">${placeOptions()}</div>`)
 $('#placeQuery').focus()
}
function fulfillment(x){
 if(x.category==='Plans')return 'Digital · All Nigeria'
 return [x.pickupArea?'Pickup · '+x.pickupArea:'',x.shipsNationwide?'Nationwide delivery':''].filter(Boolean).join(' · ')||'Location unconfirmed'
}
function shopMatches(x){
 if(shopMode==='Pickup')return x.category!=='Plans'&&x.pickupArea&&inPlace(x.pickupArea)
 if(shopMode==='Delivery')return x.category!=='Plans'&&x.shipsNationwide
 return !browseArea||x.category==='Plans'||x.shipsNationwide||inPlace(x.pickupArea)
}
function shopDelivery(){
 return `<div class="deliveryModes">${['All','Pickup','Delivery'].map(x=>btn('delivery:'+x,x==='All'?'All options':x,x===shopMode?'chosen':'')).join('')}</div>`
}
function saleArea(x){
 return `<div id="saleArea"><label>Public pickup area<input name="pickupArea" list="towns" autocomplete="off" maxlength="120" placeholder="e.g. Yaba, Lagos" value="${E(x.pickupArea||'')}"></label><datalist id="towns">${catalogue.map(t=>'<option value="'+E(t)+'"></option>').join('')}</datalist>${note('Use a neighbourhood or city. Keep your street address private.')}<label class="opt"><input type="checkbox" value="1" name="shipsNationwide" ${x.shipsNationwide?'checked':''}><span>I deliver across Nigeria</span></label></div>`
}
function priceFor(g){
 if(g.price==null)return 'Ask gym for price'
 return '₦'+number(g.price)+(g.passDays===1?' / day':g.passDays?' / '+g.passDays+' days':'')
}
function gymCards(){
 const matching=gymList().filter(g=>clubFilter(g)&&inPlace(gymArea(g))&&(!displaySaved||state.saved.includes(g.id))&&(gymFilter==='All'||g.type===gymFilter)&&termsMatch([g.name,g.area,g.locality,g.address,g.features,...(g.amenities||[]),...(g.equipment||[])].join(' '),gymQuery))
 if(!matching.length&&(clubPrice||clubFeature))return empty('No gyms match these filters.')+btn('resetGyms','Clear filters','pill')
 if(!matching.length)return `<div class="blank locationBlank">${I('MapPin',30)}<h3>${displaySaved?'No saved gyms here':gymQuery||gymFilter!=='All'?'No matching gyms':'No verified gyms here yet'}</h3><p>${E(browseArea||'All Nigeria')}</p>${btn('resetGyms',displaySaved||gymQuery||gymFilter!=='All'?'Clear filters':browseArea?'View all Nigeria':'Browse workouts','pill')}</div>`
 return `<section class="three">${matching.map(g=>{
  const id=E(g.id),booking=gymBookingFor(g)
  const cta=g.isClosed?'Closed':booking?(branchStatus[booking.status]||'Visit')+' · '+pretty(booking.day):'View gym'
  return `<div class="card gym">${btn('gym:'+id,clubPic(g)+'<span><strong>'+E(g.name)+'</strong><small>'+I('MapPin',15)+E(gymArea(g))+'</small></span>','local')}${verified(id)}<div class="between"><b>${priceFor(g)}</b>${btn('save:'+id,I('Bookmark',19,state.saved.includes(g.id)),'round','Toggle bookmark for '+E(g.name))}</div>${btn('gym:'+id,cta,'primary wide')}${btn('brPick:'+id,clubCompare.includes(g.id)?'Remove from comparison':'Compare','wide text')}</div>`
 }).join('')}</section>`
}
function discover(){
 return head('Gym directory','Find gyms',btn('saved',I('Bookmark',18,displaySaved)+'Saved','primary '+(displaySaved?'orange':''),'Saved gyms'))+exploreBar()+clubTools()+
 `<div class="gymTools"><label class="search wideSearch">${I('Search',18)}<input id="gymQuery" type="search" placeholder="Gym or equipment" aria-label="Search gyms" value="${E(gymQuery)}"></label><div class="filters">${['All','Strength','Cardio','Classes'].map(t=>btn('filter:'+t,t,t===gymFilter?'active':'')).join('')}</div></div>${state.legacyGymChoices?note('Saved gyms and local reminders from the old directory need confirmation. Please save the branches you still use. ')+btn('ackGyms','Got it','text'):''}<div id="gymCards">${gymCards()}</div>`
}

// Index references existing routine positions to preserve active sessions.
const movementTags={
 'Dumbbell row':'Back • Dumbbells • pull lats bent over',
 'Bench press':'Chest • Barbell • push pecs gym bench',
 'Shoulder press':'Shoulders • Dumbbells • push overhead delts',
 'Lat pulldown':'Back • Machine • pull lats cable pull down',
 'Biceps curl':'Arms • Dumbbells • bicep pull hammer',
 'Triceps extension':'Arms • Dumbbells • tricep push',
 'Push-up':'Chest • Bodyweight • pushup arms push ups',
 'Reverse fly':'Shoulders • Dumbbells • rear delts back',
 'Goblet squat':'Legs • Dumbbells • quads glutes',
 'Reverse lunge':'Legs • Bodyweight • glutes quads',
 'Hip thrust':'Glutes • Bench • hips',
 'Romanian deadlift':'Legs • Dumbbells • hamstrings glutes rdl hinge',
 'Calf raise':'Legs • Bodyweight • calves',
 'Step-up':'Legs • Step • glutes quads stepup',
 'Warm-up walk':'Cardio • Bodyweight • walking outdoors',
 'Easy jog':'Cardio • Bodyweight • running outdoors',
 'Brisk walk':'Cardio • Bodyweight • walking outdoors',
 'Steady run':'Cardio • Bodyweight • running outdoors',
 'Cool-down walk':'Cardio • Bodyweight • walking outdoors',
 'Chair squat':'Legs • Chair • quads glutes',
 'Wall push-up':'Chest • Bodyweight • pushup arms push ups',
 'Glute bridge':'Glutes • Bodyweight • hips glute floor',
 'Bird dog':'Core • Bodyweight • abs balance back',
 'Standing calf raise':'Legs • Bodyweight • calves',
 'Shoulder rolls':'Shoulders • Bodyweight • flexibility',
 'Cat-cow':'Back • Bodyweight • spine flexibility mobility',
 'Seated rotations':'Core • Bodyweight • torso mobility',
 'Hip circles':'Glutes • Bodyweight • hips flexibility',
 'Ankle circles':'Legs • Bodyweight • ankles mobility'
}
const exercises=Object.entries(movementTags).map(([name,tags],id)=>{
 const [muscle,kit,aliases]=tags.split(' • ')
 return {id,name,muscle,kit,aliases,links:plans.flatMap((p,i)=>p[5].includes(name)?[i]:[])}
})
const planEquipment=['Gym','Gym','No equipment','Chair','No equipment','Dumbbells','No equipment','Dumbbells']
const trainFilter={view:'Workouts',query:'',limit:'Any length',kit:'Equipment',level:'Level',saved:false}
function trainingMatch(v,q){
 const clean=t=>norm(t).replace(/(\d+)\s*(minutes?|mins?|m)\b/g,'$1 min').replace(/(\d+)min/g,'$1 min').replace(/s\b/g,'')
 return termsMatch(clean(v),clean(q))||clean(v).replaceAll(' ','').includes(clean(q).replaceAll(' ',''))
}
const workoutKey=i=>'plan-'+norm(plans[i].slice(0,2).join(' ')).replaceAll(' ','-')
function workoutRows(){
 const f=trainFilter,showExercises=f.view==='Exercises'
 const fits=i=> (f.limit==='Any length'||plans[i][3]<=parseInt(f.limit))&&(f.level==='Level'||plans[i][4]===f.level)
 const suggested=recommendation({...prefs(),place:state.place})
 const entries=showExercises?exercises.filter(m=>{
  const kit=m.kit==='Bodyweight'?'No equipment':m.kit
  return m.links.some(fits)&&(f.kit==='Equipment'||f.kit===kit||(f.kit==='Gym'&&['Barbell','Machine','Bench','Step'].includes(kit)))&&trainingMatch([m.name,m.muscle,m.kit,m.aliases,kit].join(' '),f.query)
 }).map(exerciseCard):plans.map((p,i)=>i).sort((a,b)=>Number(b===suggested)-Number(a===suggested)).flatMap(i=>{
  const [a,b,pic,min,level,moves]=plans[i]
  const equipment=planEquipment[i],saved=state.routines?.includes(workoutKey(i))
  const keywords=[a,b,min+' min',level,equipment,equipment==='Gym'?'strength':'home',...moves,...moves.map(x=>movementTags[x])].join(' ')
  if(!fits(i)||(f.saved&&!saved)||(f.kit!=='Equipment'&&f.kit!==equipment)||!trainingMatch(keywords,f.query))return []
  return [`<div class="routineCard">${btn('details:'+i,photo(pic)+'<span><small>'+(i===suggested?'For you · ':'')+equipment+' · '+level+'</small><strong>'+a+' '+b+'</strong><small>'+I('Clock3',15)+min+' min <i></i>'+moves.length+' exercises</small></span>','local plan')}${circle('keepPlan:'+i,'Bookmark',(saved?'Unsave ':'Save ')+a+' '+b,'keepPlan'+(saved?' kept':''))}</div>`]
 })
 return `<div class="between libCount"><b>${entries.length} ${showExercises?'exercise':'workout'}${entries.length===1?'':'s'}</b>${libActive()?btn('libReset','Clear filters','text'):''}</div>`+(entries.length?'<section class="'+(showExercises?'moveList':'three')+'">'+entries.join('')+'</section>':'<div class="blank">'+I(f.saved?'Bookmark':'Search',30)+'<h3>'+(f.saved?'No saved workouts here':'No matches yet')+'</h3>'+btn('libReset','Browse all '+f.view.toLowerCase(),'pill')+'</div>')
}
const libActive=()=>trainFilter.saved||trainFilter.query||trainFilter.limit!=='Any length'||trainFilter.level!=='Level'||trainFilter.kit!=='Equipment'
function librarySelect(key,values){
 return `<label class="libSelect ${trainFilter[key]===values[0]?'':'selected'}"><select aria-label="${values[0]}" data-lib="${key}">${values.map(x=>'<option '+(trainFilter[key]===x?'selected':'')+'>'+x+'</option>').join('')}</select>${I('ChevronDown',14)}</label>`
}
function workouts(){
 const f=trainFilter
 return head('Training library','Train',logButton())+'<div class="mbTools">'+mobilePrompt()+btn('acctOffline',I('Download',16)+'Offline','pill')+'</div>'+coachTile()+plannerTile()+
 (state.session?btn('resumeSession',I('Play',16,true)+'Resume '+E(sessionTitle(state.session))+I('ChevronRight',16),'resumeTraining'):'')+
 `<div class="trainBar"><div class="segments">${['Workouts','Exercises','Muscle map','Programmes'].map(v=>btn('libView:'+v,v,f.view===v?'chosen':'')).join('')}</div>${f.view==='Programmes'?'</div>'+pgShelf():f.view==='Muscle map'?'<small>Tap a muscle to find exercises</small></div><div id="workoutRows" aria-live="polite">'+mapPanel()+'</div>':`<label class="search wideSearch">${I('Search',18)}<input type="search" aria-label="Search training library" id="libQuery" placeholder="Workout, exercise or muscle" value="${E(f.query)}"></label></div>
 <div class="libFilters">${librarySelect('kit',['Equipment','No equipment','Dumbbells','Gym','Chair'])}${librarySelect('limit',['Any length','15 min or less','20 min or less','30 min or less'])}${librarySelect('level',['Level','Beginner','Intermediate'])}${f.view==='Workouts'?btn('libSaved',I('Bookmark',16,f.saved)+'<span>Saved</span>','libSave '+(f.saved?'selected':''),'Saved workouts'):''}</div>
 <div id="workoutRows" aria-live="polite">${workoutRows()}</div>`}
 ${planLibrary()}<section class="two"><div class="card weekly">${activity()}</div><div class="card"><h2>Workout history</h2>${historyRows()}</div></section>`
}
function movementView(m){showFilm(m.name)}
document.addEventListener('input',({target:t})=>{
 if(t.id==='libQuery'){trainFilter.query=t.value;$('#workoutRows').innerHTML=workoutRows()}
 if(t.id==='placeQuery'){const rows=$('#placeList');rows.innerHTML=placeOptions(t.value);rows.scrollTop=0}
 if(t.id==='gymQuery'){gymQuery=t.value;$('#gymCards').innerHTML=gymCards()}
})
document.addEventListener('change',({target:t})=>{
 if(t.dataset.lib){trainFilter[t.dataset.lib]=t.value;t.parentElement.classList.toggle('selected',!!t.selectedIndex);$('#workoutRows').innerHTML=workoutRows()}
})
