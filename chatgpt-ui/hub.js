'use strict'
const E=escapeHTML, cash=n=>'₦'+number(n), own=id=>!!id&&id===hub.me
const categories=['Plans','Equipment','Accessories','Apparel','Supplements']
const demos=[
 ['ada','Ada Okafor','Coach','Strength for beginners. Short sessions with dumbbells and a bench.','ada'],
 ['wale','Wale Adebayo','Creator','Bodyweight training, pull-ups and outdoor sessions in Abeokuta.','wale'],
 ['forge','Forge Fitness','Gym owner','Oke-Ilewo, Abeokuta. Studio equipment, apparel and community events.','gym0']
].map(([id,name,role,bio,pic])=>({id,name,role,bio,pic,demo:true}))
const products=[
 ['foundation','Strong Foundations','Plans',12500,'ada','adaPlan','Four weeks of full-body training for beginners. Three sessions a week, with a pair of dumbbells and a bench.','4 weeks · Beginner · 30 minutes per session','Week 1 · Learn the movements\nA · Goblet squat, floor press and supported row. Two sets of 8 each.\nB · Hip bridge, seated press and dead bug. Two sets of 8 each.\nC · Step-up, incline push-up and farmer carry. Two rounds.\nWeek 2 · Repeat A, B and C with 10 reps where comfortable.\nWeek 3 · Add one set if you feel ready.\nWeek 4 · Repeat the sessions and record the weights you used.'],
 ['loops','Resistance band set','Accessories',14500,'ada','bands','Three woven loops in light, medium and firm resistance. Includes a mesh carry pouch.','Pickup in Ibara · 7-day returns on unused sets'],
 ['iron','Cast iron kettlebell','Equipment',32000,'forge','bell','A 12 kg cast iron kettlebell with a wide handle and a flat base. Matte black finish.','Forge Fitness pickup · Inspect before collection'],
 ['pull','Pull-up Progression','Plans',8500,'wale','walePlan','Six weeks of structured pulling sessions. For intermediate trainees with a pull-up bar and bands.','6 weeks · Intermediate · 2 days per week','Weeks 1–2 · Active hangs and band-assisted rows. Three easy sets each.\nWeeks 3–4 · Assisted pull-ups and rows, three sets of five.\nWeeks 5–6 · Practice controlled single reps, then repeat assisted rows.'],
 ['bottle','Insulated shaker','Accessories',9000,'wale','bottle','Matte orange stainless steel shaker with a flip lid and a 650 ml capacity.','Pickup in Ibara · Unopened returns within 7 days'],
 ['bag','Studio duffel','Accessories',28500,'forge','duffel','A lightweight 35 L duffel with a separate shoe pocket and adjustable shoulder strap.','Forge Fitness pickup · 7-day returns if unused'],
 ['top','Training tee','Apparel',16000,'wale','tee','Relaxed fit, black cotton jersey. Size M with a dropped shoulder.','Ibara pickup · Exchanges within 7 days'],
 ['whey','Whey protein powder','Supplements',48000,'forge','whey','Illustrative packaging for a supplement listing. Unavailable for sale.','Review required · No ordering']
].map(([id,title,category,price,owner,pic,description,terms,content])=>({id,title,category,price,owner,pic,description,terms,content,stock:content?null:8,status:id==='whey'?'Review':'Listed',demo:true}))
const examples=[
 {id:'start',owner:'ada',body:'When I started lifting, I kept changing my routine. What helped was sticking with the same three sessions for a month. Here’s how I structure them now.',listing:'foundation',pic:'adaPlan',demo:true},
 {id:'sat',owner:'forge',body:'Saturday crew check-in. Would you rather start with a group run or a strength circuit?',pic:'squad',demo:true},
 {id:'bar',owner:'wale',body:'First pull-up or first set of ten? Tell me what you’re working towards this month.',listing:'pull',demo:true}
]
const freshShop=()=>({saved:[],orders:[],links:[],comments:[],drafts:[],done:{},hidden:[]})
let localShop=freshShop()
function persist(){localStorage.setItem(deviceKey('shop'),JSON.stringify(localShop))}
function clearLocalShop(){localShop=freshShop();persist()}
let hub={members:[],posts:[],items:[],comments:[],orders:[],links:[],messages:[],hidden:[],gyms:[],foods:[]},loaded=false,offline=false,category='All',term='',orderBy='Featured',feed='For you',savedOnly=false,studio=false,working=false

// Use real PHP database entities whenever online; fall back to offline fixtures only if disconnected
const members=()=>!offline&&Array.isArray(hub.members)?hub.members:demos
const member=id=>members().find(x=>x.id===id)||demos.find(x=>x.id===id)||{id,name:'Gym Up member',role:'Member'}
const items=()=>!offline&&Array.isArray(hub.items)?hub.items:products
const item=id=>items().find(x=>x.id===id)
const allOrders=()=>[...(hub.orders||[]),...localShop.orders],order=id=>allOrders().find(x=>x.id===id)
const posts=()=>!offline&&Array.isArray(hub.posts)?hub.posts:examples
const post=id=>posts().find(x=>x.id===id)
const links=()=>[...(hub.links||[]),...localShop.links]
const linked=(kind,id)=>links().some(l=>l.kind===kind&&l.target===id&&(l.owner==='local'||own(l.owner)))
const hidden=id=>(hub.hidden||[]).includes(id)||localShop.hidden.includes(id)
const dateLabel=t=>t?new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short'}):'Today'
const choose=(name,label,values,v)=>`<label>${label}<select name="${name}">${values.map(x=>`<option ${v===x?'selected':''}>${E(x)}</option>`).join('')}</select></label>`
const area=(label,name,value,max=900,min=0,hint='')=>`<label>${label}<textarea name="${name}" maxlength="${max}" ${min?'required minlength="'+min+'"':''} placeholder="${E(hint)}">${E(value||'')}</textarea></label>`
const imageInput=()=>`<label class="upload">${I('ImagePlus')}<span>Add a photo</span><input type="file" name="file" accept="image/*"></label><div class="selectedImage"></div>`
function visual(x,cls=''){return x.photo?`<img class="${cls}" src="/api/picture/${x.photo}" alt="" loading="lazy">`:x.pic?photo(x.pic,cls):x.image?`<img class="${cls}" src="${x.image}" alt="">`:`<span class="fallback ${cls}">${x.category?I(x.category==='Plans'?'BookOpen':'Package',34):E((x.name||'G').slice(0,1).toUpperCase())}</span>`}
const avatar=id=>visual(member(id),'avatar')
function person(id,sub,actionButton=''){
 let m=member(id)
 return `<div class="identity">${btn('xperson:'+id,avatar(id)+`<span><b>${E(m.name)}</b><small>${E(sub||m.role+(m.demo?' · Example':''))}</small></span>`,'person')}${actionButton}</div>`
}
const follow=id=>own(id)?btn('xmember','Edit profile','pill'):btn('xfollow:'+id,linked('follow',id)?'Following':'Follow','pill '+(linked('follow',id)?'':'accent'))
const refresh=()=>circle('xrefresh','RefreshCw','Refresh shared activity')
function changePage(next){
 if(next==='Marketplace'){studio=false;category='All';term='';savedOnly=false}
 if(next==='Community')feed='For you'
 if(location.hash!=='#'+next)history.pushState({},'','#'+next)
}
const signIn=()=>btn('uauth',I('LogIn')+'Sign in','primary wide')
function memberLink(){return hub.me?person(hub.me,'Community profile',btn('xmember','Edit','pill')):btn('xmember','Community profile','text')}
function requireMember(){if(hub.me)return true;publicProfile();return false}
function publicProfile(resumeId=''){
 if(offline)return dialog('Connection needed',note('Shared features need a connection to Gym Up. Your local logs and drafts are safe.')+btn('xrefresh','Try again','primary wide'))
 if(!hub.signed)return uiAction('uauth')
 const m=hub.me?member(hub.me):{name:hub.userName||privateName(),role:'Member',bio:''}
 dialog(hub.me?'Edit community profile':'Create community profile',`<form id="xmember" data-resume="${E(resumeId)}">${resumeId?note("Your listing is private. Save your profile to return to the draft and publish it."):""}${input('Display name','name',m.name||'','required minlength="2" maxlength="42"')}${choose('role','I’m here as a',['Member','Coach','Gym owner','Creator'],m.role||'Member')}${area('Bio','bio',m.bio,200)}${imageInput()}${note('Your display name, role, photo and bio will be public on Gym Up Abeokuta.')}${submit('Save profile')}</form>${btn('usignout',I('LogOut',17)+'Sign out','text wide')}`)
}
let requestNo=0
async function sync(){
 const ticket=++requestNo
 try{
  const response=await fetch('/api/feed',{cache:'no-store'})
  if(!response.ok)throw new Error()
  const data=await response.json()
  if(ticket===requestNo){
   if(typeof mergeBackendFoods==='function'&&data.foods)mergeBackendFoods(data.foods)
   if(appReady&&hub.scope&&hub.scope!==data.scope){location.reload();return}
   hub=data;offline=false
  }
 }catch{if(ticket===requestNo)offline=true}
 loaded=true
}
async function update(d){
 const res=await fetch('/api/update',{method:'POST',headers:{'Content-Type':'application/json','x-gym-up':'1','Accept':'application/json','X-Gym-Profile':scope},body:JSON.stringify(d)})
 const data=await res.json()
 if(!res.ok)throw Error(data.error||data.message||'Could not save changes.')
 await sync()
 return data.id
}
function finishHub(msg){closeModal();render();if(msg)toast(msg)}
function failHub(e){let message=e.message||'Please try again.';if(modal.open){modal.querySelector('.issue')?.remove();modal.insertAdjacentHTML('afterbegin',`<p class="issue" role="alert">${E(message)}</p>`);modal.scrollTop=0}else toast(message)}
async function task(work){if(working)return;working=true;document.body.classList.add('pending');try{await work()}catch(e){failHub(e)}finally{working=false;document.body.classList.remove('pending')}}
function homeShop(){return `<section class="crossroads">${btn('nav:Community',photo('squad')+'<span>Community<small>Meet training partners and coaches</small></span>'+I('ChevronRight'),'jump') }${btn('nav:Marketplace',photo('bands')+'<span>Marketplace<small>Shop training plans and gym gear</small></span>'+I('ChevronRight'),'jump')}</section>`}
const warning=()=>offline?`<div class="issue">Offline · Showing examples and local records. ${btn('xrefresh','Retry','text')}</div>`:''
function marketplace(){
 if(studio)return selling()
 if(!offline&&!items().some(x=>x.status==='Listed'))return head(I('Store',16)+'Gym Up shop','Marketplace',refresh()+btn('xorders',I('Package',17)+'Orders','pill tool')+btn('xstudio',I('Store',18)+'Seller studio','primary tool'))+'<section class="campaign firstListing">'+photo('adaPlan')+'<div><div class="tag">For coaches &amp; gym owners</div><h2>Sell on Gym Up</h2><p>Share your training plans or list fitness gear.</p>'+btn('xstudio','Open seller studio','primary orange')+'</div></section>'+(localShop.drafts.length?btn('xstudio','Private drafts ('+localShop.drafts.length+') · Open seller studio','pill wide'):empty('New listings will appear here.'))
 return head(I('Store',16)+'Gym Up shop','Marketplace',refresh()+btn('xorders',I('Package',17)+'Orders','pill tool')+btn('xstudio',I('Plus',18)+'Sell on Gym Up','primary tool'))+warning()+`<section class="shelf">
 ${item('foundation')?.status==='Listed'?`<div class="campaign">${photo('adaPlan')}<div><div class="tag">${I('Zap',16,true)} Creator spotlight</div><h2>Strong Foundations</h2><p>4 weeks with Ada Okafor · Beginner</p>${btn('xitem:foundation','Preview plan','primary orange')}</div></div>`:''}
 <div class="tools"><div class="tabs">${['All',...categories].map(c=>btn('xcategory:'+c,c,c===category?'picked':'')).join('')}</div><div class="searchTools"><label class="search">${I('Search',17)}<input type="search" placeholder="Search shop" aria-label="Search shop" id="shopSearch" value="${E(term)}"></label>${btn('xsaveOnly',I('Bookmark',18,savedOnly),'round '+(savedOnly?'accent':''),'Saved items')}${refresh()}</div></div>
 <div class="between shelfTitle"><h2 id="collection"></h2><select id="sort" aria-label="Sort products">${['Featured','Price low to high','Price high to low'].map(x=>`<option ${x===orderBy?'selected':''}>${x}</option>`).join('')}</select></div>
 <div id="goods" class="goods">${collection()}</div></section>`
}
function collection(){
 let rows=items().filter(x=>(x.status==='Listed'||(x.status==='Review'&&own(x.owner))||x.demo)&&!hidden(x.id)&&!linked('mute',x.owner)&&(!savedOnly||localShop.saved.includes(x.id))&&(category==='All'||x.category===category)&&[x.title,x.category,member(x.owner).name,x.description].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
 if(orderBy!=='Featured')rows.sort((a,b)=>(a.price-b.price)*(orderBy==='Price low to high'?1:-1))
 return rows.map(productCard).join('')||`<div class="blank">${I('ShoppingBag',30)}<h3>${savedOnly?'No saved matches':'No matches'}</h3>${btn('xclear','Show all products','pill')}</div>`
}
function shelfTitle(){if($('#collection'))$('#collection').textContent=savedOnly?'Saved items':category==='All'?'Explore the shop':category}
function productCard(x){
 return `<article class="product"><div class="shot">${btn('xitem:'+x.id,visual(x),'picButton','View '+E(x.title))}<span class="chip">${x.status==='Review'?'In review':x.category==='Plans'?'Workout plan':x.category}</span>${bookmark(x.id)}</div>
 <button type="button" class="prodTitle" data-do="xitem:${x.id}">${E(x.title)}</button>
 ${btn('xperson:'+x.owner,E(member(x.owner).name)+(x.demo?' · Example':''),'byline')}
 <div class="between"><strong>${cash(x.price)}</strong>${x.stock===0?'<small>Sold out</small>':circle('xitem:'+x.id,'Plus','View '+E(x.title))}</div></article>`
}
const bookmark=id=>btn('xbookmark:'+id,I('Bookmark',17,localShop.saved.includes(id)),'round bookmark','Save listing')
function detail(x){
 if(!x)return
 let mine=own(x.owner),review=x.status==='Review',bought=allOrders().find(o=>o.listing===x.id&&(o.demo||own(o.buyer))&&!['Cancelled','Declined'].includes(o.status))
 dialog('Listing details',`<div class="detail">${visual(x,'cover')}${bookmark(x.id)}</div><div class="between offer"><h2>${E(x.title)}</h2><b>${cash(x.price)}</b></div>${person(x.owner,null,follow(x.owner))}
 <p class="copy">${E(x.description)}</p>${listItem(x.category==='Plans'?'BookOpen':'Package',x.category==='Plans'?'Digital plan':review?'Review pending':x.stock+' in stock',x.terms)}
 ${x.demo?note('Offline example listing · Sign in when online for live ordering.'):''}
 ${mine?btn('xedit:'+x.id,'Manage listing','primary wide'):review?note('Supplement sales are held for NAFDAC regulatory verification before ordering opens.'):bought?btn('xorder:'+bought.id,'View order','primary wide'):x.stock===0?empty('Out of stock'):btn('xcheckout:'+x.id,x.demo?'Try sample checkout':'Request order','primary wide orange')}
 ${x.status==='Listed'?btn('xcopy:listing/'+x.id,I('Share2',15)+'Share listing','wide text'):''}${!mine&&!x.demo?btn('xflag:'+x.id,'Report listing','text wide'):''}`)
}
function checkout(x){
 if(!x.demo&&hub.requiresCheckout&&!hub.testCheckout){toast('Test checkout is not connected yet.');return}
 if(!x.demo&&!requireMember())return
 dialog(x.demo?'Sample checkout':'Review order',`<form id="xcheckout" data-id="${x.id}"><div class="orderRow">${visual(x)}<div><b>${E(x.title)}</b><small>${E(member(x.owner).name)}</small></div></div>
 ${x.category==='Plans'?'':input('Quantity','qty',1,'required type="number" min="1" max="'+Math.min(99,x.stock||1)+'"')}
 ${note(E(x.terms))}<div class="between subtotal"><b>Total</b><strong id="amount">${cash(x.price)}</strong></div>
 ${note(x.demo?'Offline sample order on this device.':'The seller accepts your order first. Paystack test mode uses simulated payments only.')}
 ${submit(x.demo?'Complete sample order':'Send order request')}</form>`)
}

function orderRow(o){return btn('xorder:'+o.id,`<span class="symbol">${I(o.category==='Plans'?'BookOpen':'Package')}</span><span class="grow"><b>${E(o.title)}</b><small>${o.demo?'Sample':E(member(own(o.seller)?o.buyer:o.seller).name)} · ${cash(o.price*o.qty)} · ${dateLabel(o.created)}</small></span><span class="pill">${o.status}</span>`,'orderRow')}
const purchases=()=>allOrders().filter(o=>o.demo||own(o.buyer))
const sales=()=>(hub.orders||[]).filter(o=>own(o.seller))
const library=()=>purchases().filter(o=>o.status==='Released'&&o.content)
function orderNotice(){return allOrders().length?listItem('ShoppingBag','Marketplace orders',purchases().length+' purchases · '+sales().length+' sales',circle('xorders','ChevronRight','Review orders')):''}
function planLibrary(){return `<div class="card library"><div class="between"><h2>My training plans</h2>${btn('xplans','Find plans','pill')}</div>${library().map(o=>btn('xread:'+o.id,visual(item(o.listing)||{category:'Plans'})+`<span class="grow"><b>${E(o.title)}</b><small>${E(member(o.seller).name)} · ${o.demo?'Sample · ':''}${(localShop.done[o.id]||[]).length} steps complete</small></span>`+I('ChevronRight'),'orderRow')).join('')||note('Plans released by creators appear here.')}</div>`}
function readPlan(o){
 const lines=(o.content||'').split(/\n+/).filter(s=>s.trim()),done=localShop.done[o.id]||[]
 dialog(E(o.title),person(o.seller)+note('Mark each step as you go. Your progress stays private.')+bar(100*done.length/Math.max(1,lines.length))+`<p class="note">${done.length} of ${lines.length} complete</p>`+lines.map((t,i)=>btn('xstep:'+o.id+'_'+i,I(done.includes(i)?'CircleCheck':'Plus',18)+E(t),'exercise step '+(done.includes(i)?'done':''))).join('')+btn('xrecord:'+o.id,'Log a session','primary wide orange'))
}
function orderDetails(o){
 if(!o)return
 let seller=own(o.seller),physical=o.category!=='Plans',choices=o.status==='Requested'?(seller?['Accepted','Declined']:['Cancelled']):o.status==='Accepted'?(seller?[physical?'Ready':'Released','Cancelled']:['Cancelled']):o.status==='Ready'&&!seller?['Collected']:[]
 const testing=!o.demo&&(hub.requiresCheckout||hub.testCheckout||o.checkoutStarted)
 if(testing&&o.status==='Accepted')choices=o.testPaid?(seller&&physical?['Ready']:[]):['Cancelled']
 const payButton=testing&&hub.testCheckout&&!seller&&!o.testPaid&&o.status==='Accepted'?btn('xpay:'+o.id,'Paystack test · '+cash(o.price*o.qty),'primary orange wide')+(o.checkoutStarted?btn('xverify:'+o.id,'Check test payment','text wide'):''):''
 const info={Requested:'Waiting for the seller to confirm availability.',Accepted:testing?(o.testPaid?'Test payment verified. Waiting for pickup preparation.':'Test checkout only. No money will move.'):'Waiting for payment arrangements.',Ready:'The seller has marked this ready for pickup.',Released:'Your plan is unlocked and available in Workouts.',Collected:'Collection confirmed.',Cancelled:'This order was cancelled.',Declined:'The seller declined this request.'}
 dialog(o.demo?'Sample order':'Order details',`<div class="statusline">${I('PackageCheck')} ${o.status}${o.paymentRef?' · '+E(o.paymentRef):''}</div><h3>${E(o.title)} · ${cash(o.price*o.qty)}</h3>${person(seller?o.buyer:o.seller,seller?'Buyer':'Seller')}${note(o.qty+' × '+cash(o.price)+' · '+E(o.terms))}${note(o.demo?'Example order on this device. No charge or collection.':info[o.status])}
 ${payButton}${o.testPaid?note('Paid in test mode · No funds transferred'):''}${o.status==='Released'&&o.content?btn('xread:'+o.id,'Open training plan','primary wide orange'):''}
 ${choices.map((c,i)=>btn('xstatus:'+o.id+'_'+c,({Accepted:'Accept request',Declined:'Decline',Cancelled:'Cancel order',Ready:'Mark ready for pickup',Collected:'Confirm collection',Released:'Release plan to buyer'})[c],i||c==='Cancelled'?'text wide':'primary wide')).join('')}
 ${o.demo?btn('xorders','All orders','text wide'):`<div class="between"><h3>Order messages</h3>${circle('xreloadOrder:'+o.id,'RefreshCw','Refresh order')}</div>${(hub.messages||[]).filter(m=>m.order_id===o.id).map(m=>`<div class="reply"><b>${own(m.owner)?'You':E(member(m.owner).name)}</b> ${E(m.body)}</div>`).join('')}
 <form id="xmessage" data-id="${o.id}">${input('Private to buyer and seller','body','','required maxlength="500" placeholder="Ask about this order…"')}${submit('Send message')}</form>`}`)
}
function selling(){
 let mine=(hub.items||[]).filter(x=>own(x.owner)),orders=sales()
 return head(btn('nav:Marketplace',I('ChevronLeft',16)+'Marketplace','text'),'Seller studio',refresh()+btn('xnew',I('Plus',18)+'New listing','primary tool'))+warning()+
 `<section class="two studio"><div><div class="card"><div class="between"><h2>Listings</h2>${btn('xmember',hub.me?'Edit profile':'Set up profile','pill')}</div>${[...localShop.drafts,...mine].map(x=>`<div class="orderRow">${visual(x)}<span class="grow"><b>${E(x.title)}</b><small>${cash(x.price)} · ${x.status==='Draft'?'Private draft · This device':x.status==='Listed'?'Public':x.status==='Review'?'Awaiting review':E(x.status)}${x.stock!==null?' · '+E(x.stock)+' in stock':''}</small></span>${x.status==='Draft'?btn('xedit:'+x.id,'Resume','pill accent'):circle('xedit:'+x.id,'Pencil','Edit listing')}${x.status==='Draft'?circle('xdrop:'+x.id,'Trash2','Delete draft'):x.status!=='Review'?circle('xarchive:'+x.id,x.status==='Listed'?'EyeOff':'Eye',x.status==='Listed'?'Pause listing':'Relist'):''}</div>`).join('')||`<div class="starter">${photo('duffel')}<h3>Open your storefront</h3>${note('Offer your first training plan or a product from your gym. Save a draft before publishing.') }${btn('xnew','Create listing','primary orange')}</div>`}</div></div>
 <div class="card"><h2>Sales</h2><div class="totals"><div><strong>${orders.filter(o=>o.status==='Requested').length}</strong>New requests</div><div><strong>${orders.filter(o=>['Released','Collected'].includes(o.status)).length}</strong>Fulfilled</div></div>${orders.map(orderRow).join('')||empty('Order requests will appear here.') }${note('Accept a request, coordinate payment in the private order thread and release the plan or arrange pickup.')}</div></section>`
}
function listingEditor(x={}){
 let live=x.status&&x.status!=='Draft',cat=x.category||'Plans'
 dialog(live?'Edit listing':x.id?'Review private draft':'New listing',`<form id="xitem" data-id="${x.id||''}">
 ${live?`<input type="hidden" name="category" value="${cat}"><div class="statusline">${cat}</div>`:choose('category','What are you selling?',categories,cat)}
 ${input('Title','title',x.title||'','required minlength="3" maxlength="60" placeholder="e.g. Four-week strength plan"')}
 <div class="fields">${input('Price (₦)','price',x.price||'','type="number" min="1" max="100000000" required')}<label id="quantity">Available stock<input name="stock" value="${x.stock??1}" min="1" max="9999" type="number"></label></div>
 ${area('Public description','description',x.description,900,12,'What’s included? Who is it for?')}
 ${area('Delivery and terms','terms',x.terms,400,5,'Access period or pickup area, timing and returns')}
 <div id="program">${area('Private plan · one step per line','content',x.content,10000,20,'Week 1 · Session A…\nWeek 1 · Session B…')}${note('Buyers see these instructions only after you release their order.')}</div>
 <div class="issue" id="regulated">Supplements are held for NAFDAC review. Include product registration, batch and expiry information. These listings stay gated until an operator approves them.</div>
 ${imageInput()}${x.photo||x.image?visual(x,'cover'):''}
 ${!live?btn('xdraft','Save private draft','pill wide'):''}
 ${note('Publish only original or licensed material. Sales are recorded in your Seller studio.')}
 ${submit('Publish listing')}</form>`)
 listingFields()
}
function listingFields(){
 const f=$('#xitem');if(!f)return
 const cat=f.elements.category.value,isPlan=cat==='Plans'
 $('#program').hidden=!isPlan;$('#quantity').hidden=isPlan;$('#regulated').hidden=cat!=='Supplements'
 f.elements.stock.disabled=isPlan;f.elements.stock.required=!isPlan;f.elements.content.disabled=!isPlan;f.elements.content.required=isPlan
 f.querySelector('[type=submit]').textContent=!hub.me?'Continue to profile':cat==='Supplements'?'Submit for review':item(f.dataset.id)?'Save changes':'Publish listing'
}
function community(){
 if(!offline&&!posts().length&&feed==='For you')return head(I('Users',17)+'Gym Up network','Community',refresh()+btn('xfeed:People','People','pill tool'))+'<section class="campaign firstListing">'+photo('squad')+'<div><div class="tag">Abeokuta · Community</div><h2>Start the crew</h2><p>Share your first workout or find a training partner.</p>'+btn('xpost','Write the first post','primary orange')+'</div></section>'
 return head(I('Users',17)+'Gym Up network','Community',refresh()+btn('xpost',I('Plus',18)+'New post','primary tool'))+warning()+
 `<section class="socialGrid"><div class="socialMain"><div class="tabs">${['For you','Following','People'].map(t=>btn('xfeed:'+t,t,t===feed?'picked':'')).join('')}</div>
 ${feed==='People'?`<div class="card"><label class="search">${I('Search',17)}<input id="peopleSearch" type="search" placeholder="Find a member, gym or coach"></label><div id="peopleList">${directory('')}</div></div>`:`<div class="card compose">${hub.me?avatar(hub.me):photo('tobi','avatar')}${btn('xpost','Share a training update…','composeBtn')}${circle('xpost','ImagePlus','Create a photo post')}</div>${posts().filter(x=>!hidden(x.id)&&!linked('mute',x.owner)&&(feed!=='Following'||linked('follow',x.owner))).map(postCard).join('')||`<div class="card starter"><h3>Your feed starts with people</h3>${note('Follow a member or creator to see their posts here.')}${btn('xfeed:People','Find people','primary')}</div>`}`}
 </div><aside><div class="card sideProfile">${hub.me?person(hub.me,null,circle('xmember','Pencil','Edit profile')):`<div class="between"><h2>Your profile</h2>${btn('xmember','Join','pill accent')}</div>`}
 <div class="totals"><div><strong>${links().filter(l=>l.kind==='follow'&&own(l.target)).length}</strong>Followers</div><div><strong>${members().filter(m=>linked('follow',m.id)).length}</strong>Following</div></div>${btn('xstudio',I('Store',17)+'Seller studio','pill wide')}</div>
 <div class="card"><div class="between"><h2>People to meet</h2>${btn('xfeed:People','View all','text')}</div>${members().filter(m=>!own(m.id)&&!linked('mute',m.id)).slice(0,3).map(m=>person(m.id,null,follow(m.id))).join('')}</div>${challenge()}</aside></section>`
}
function directory(t){return members().filter(m=>(m.name+' '+(m.bio||'')+' '+m.role).toLowerCase().includes(t.toLowerCase())).map(m=>person(m.id,null,linked('mute',m.id)?btn('xmute:'+m.id,'Unmute','pill'):follow(m.id))).join('')||empty('No matching members.')}
const replies=id=>[...(hub.comments||[]),...localShop.comments].filter(c=>c.post===id)
function postCard(x){
 let liked=linked('heart',x.id),attached=item(x.listing),isMine=own(x.owner)
 return `<article class="card story">${person(x.owner,dateLabel(x.created)+' · '+member(x.owner).role,isMine?circle('xdelete:'+x.id,'Trash2','Delete post'):follow(x.owner))}
 <p>${E(x.body)}</p>${x.pic||x.photo?visual(x,'storyPhoto'):''}
 ${attached&&attached.status==='Listed'?btn('xitem:'+attached.id,visual(attached)+`<span class="grow"><small>${attached.category==='Plans'?'Training plan':attached.category}</small><b>${E(attached.title)}</b></span><b>${cash(attached.price)}</b>`+I('ChevronRight',17),'orderRow attached'):''}
 <div class="between storyActions"><div class="row">${btn('xheart:'+x.id,I('Heart',19,liked)+links().filter(l=>l.kind==='heart'&&l.target===x.id).length,liked?'liked':'','Like update')}${btn('xreply:'+x.id,I('MessageCircle',18)+replies(x.id).length,'','View comments')}</div>${!isMine?btn('xflag:'+x.id,I('Flag',16),'text','Report or hide post'):''}</div>
 ${replies(x.id).slice(-2).map(commentHtml).join('')}</article>`
}
function commentHtml(c){return `<p class="reply"><b>${c.local?'You':E(member(c.owner).name)}</b> ${E(c.body)} ${own(c.owner)?btn('xunreply:'+c.id,I('Trash2',15),'text','Remove comment'):''}</p>`}
function thread(id){
 let x=post(id);if(!x)return
 dialog('Comments',person(x.owner)+`<p class="copy">${E(x.body)}</p>`+replies(id).map(commentHtml).join('')+`<form id="xreply" data-id="${id}">${input('Add a comment','body','','required maxlength="400"') }${x.demo?note('Offline example · Comments stay on this device.'):note('Comments are saved to the public community feed.') }${submit('Add comment')}</form>`)
}
function openDeepLink(){
 const [,type,id]=location.hash.slice(1).split('/')
 if(type==='profile'&&members().some(m=>m.id===id))personPage(id)
 if(type==='listing'&&item(id))detail(item(id))
}
function personPage(id){
 let m=member(id),shop=items().filter(x=>x.owner===id&&x.status==='Listed'&&!hidden(x.id))
 dialog('Profile',`<div class="profileBanner">${avatar(id)}<h2>${E(m.name)}</h2><small>${E(m.role)}${m.demo?' · Example profile':''}</small><p>${E(m.bio||'')}</p>${follow(id)} ${btn('xcopy:profile/'+id,I('Share2',15)+'Share profile','pill')}</div>
 ${shop.length?'<h3>Storefront</h3>'+shop.map(x=>btn('xitem:'+x.id,visual(x)+`<span class="grow"><b>${E(x.title)}</b><small>${x.category}</small></span>${cash(x.price)}`,'orderRow')).join(''):''}
 <h3>Updates</h3>${posts().filter(x=>x.owner===id&&!hidden(x.id)).map(x=>btn('xreply:'+x.id,E(x.body),'profilePost')).join('')||empty('No posts yet.')}
 ${!own(id)?btn('xmute:'+id,linked('mute',id)?'Unmute member':'Mute member','text wide'):btn('xstudio','Open seller studio','primary wide')}`)
}

function newPost(workout){
 if(!requireMember())return
 const active=(hub.items||[]).filter(x=>own(x.owner)&&x.status==='Listed')
 dialog('Share an update',`<form id="xpost">${area('Public post','body',workout?'I finished '+workout.title+' · '+workout.mins+' minutes.':'',1000,1,'What happened in training today?')}${imageInput()}
 ${active.length?`<label>Feature a listing<select name="listing"><option value="">No listing</option>${active.map(x=>`<option value="${x.id}">${E(x.title)}</option>`).join('')}</select></label>`:''}
 ${note('Anyone can see this post. Only share photos you have permission to publish.') }${submit('Publish post')}</form>`)
}
function hubAction(a,id){task(async()=>{
 const x=item(id),o=order(id)
 switch(a){
 case 'xcopy':{
  const url=location.origin+location.pathname+'#'+(id.startsWith('listing')?'Marketplace':'Community')+'/'+id
  try{await navigator.clipboard.writeText(url);const button=modal.querySelector('[data-do="xcopy:'+id+'"]');if(button)button.textContent='Link copied'}
  catch{dialog('Share link',input('Copy this link','link',url,'readonly'));modal.querySelector('input').select()}break}
 case 'xrefresh':await sync();finishHub(offline?'Connection unavailable':'Up to date');break
 case 'xcategory':category=id;render();document.querySelector('.tools .picked')?.scrollIntoView({block:'nearest',inline:'center'});break
 case 'xplans':action('nav','Marketplace');category='Plans';render();break
 case 'xfeed':feed=id;render();break
 case 'xperson':personPage(id);break
 case 'xmember':publicProfile();break
 case 'xpost':newPost();break
 case 'xshare':newPost(state.workouts[+id]);break
 case 'xreply':thread(id);break
 case 'xdelete':confirmAction('Delete this post?','It will disappear from the public feed.','xconfirmDelete:'+id,'Delete');break
 case 'xconfirmDelete':await update({op:'delete',id});finishHub('Post deleted');break
 case 'xunreply':await update({op:'unreply',id});finishHub('Comment removed');break
 case 'xflag':dialog('Report or hide',`<form id="xflag" data-id="${id}">${choose('reason','Reason',['Spam','Misleading claims','Abuse','Other'])}${note('This hides the item for you and records a report for operator review.')}${submit(post(id)?.demo?'Hide example':'Report and hide')}</form>`);break
 case 'xheart':case 'xfollow':case 'xmute':{
  let kind=a.slice(1),on=!linked(kind,id)
  if(!hub.signed||member(id).demo||post(id)?.demo){
   if(on)localShop.links.push({owner:'local',target:id,kind})
   else localShop.links=localShop.links.filter(l=>l.kind!==kind||l.target!==id)
   persist()
  }else{
   if(!requireMember())return
   await update({op:'link',id,kind,on})
  }
  let profileOpen=$('#modalTitle')?.textContent==='Profile'
  render();if(profileOpen&&kind==='follow')personPage(id);else if(modal.open&&kind==='follow'&&modal.querySelector('.offer'))detail(item(modal.querySelector('.bookmark').dataset.do.split(':')[1]));else if(kind!=='heart')closeModal()
  if(kind!=='heart')toast(kind==='mute'?on?'Member muted':'Member unmuted':on?'Following '+member(id).name:'Unfollowed')
  break}
 case 'xsaveOnly':savedOnly=!savedOnly;render();break
 case 'xclear':savedOnly=false;term='';category='All';render();break
 case 'xbookmark':toggle(localShop.saved,id);persist();render();if(modal.open)detail(x);break
 case 'xitem':detail(x);break
 case 'xcheckout':checkout(x);break
 case 'xstudio':closeModal();if(page!=='Marketplace')action('nav','Marketplace');studio=true;render();window.scrollTo(0,0);break
 case 'xnew':if(!hub.signed){publicProfile();return}listingEditor();break
 case 'xedit':listingEditor(x||localShop.drafts.find(z=>z.id===id));break
 case 'xarchive':await update({op:'archive',id});finishHub('Listing updated');break
 case 'xdrop':confirmAction('Delete draft?','This draft is only stored on this device.','xdropYes:'+id,'Delete');break
 case 'xdropYes':localShop.drafts=localShop.drafts.filter(z=>z.id!==id);persist();finishHub('Draft deleted');break
 case 'xdraft':{
  const form=$('#xitem');if(!form.reportValidity())return
  await saveDraft(form);finishHub('Private draft saved on this device');break}
 case 'xorders':await sync();render();dialog('Orders',`<h3>Purchases</h3>${purchases().map(orderRow).join('')||empty('No purchases yet.')}<h3>Sales</h3>${sales().map(orderRow).join('')||empty('No requests yet.')}${btn('xstudio','Seller studio','primary wide')}`);break
 case 'xpay':case 'xverify':{
  const r=await fetch('/api/checkout/'+encodeURIComponent(id)+(a==='xverify'?'/verify':''),{method:'POST',headers:{Accept:'application/json','X-Gym-Profile':scope}})
  if(!r.ok){orderDetails(o);throw Error(a==='xpay'?'Could not open test checkout. Try again.':'Payment not confirmed. Check again after checkout.')}
  if(a==='xpay'){location.assign((await r.json()).url);return}
  await sync();render();orderDetails(order(id));toast('Test payment verified');break
 }
 case 'xorder':orderDetails(o);break
 case 'xreloadOrder':await sync();orderDetails(order(id));break
 case 'xread':readPlan(o);break
 case 'xrecord':workoutForm(false);$('#log [name=title]').value=o.title;break
 case 'xstep':{const [oid,k]=id.split('_');toggle(localShop.done[oid]??=[],Number(k));persist();render();readPlan(order(oid));break}
 case 'xstatus':{let [,status]=id.split('_')
  confirmAction(status==='Released'?'Release this plan?':'Update order?',status==='Released'?'Confirm you received payment directly. The buyer will get access immediately.':'The order will be marked '+status.toLowerCase()+'.','xconfirmStatus:'+id,'Confirm');break}
 case 'xconfirmStatus':{let [oid,status]=id.split('_');await update({op:'status',id:oid,status});render();orderDetails(order(oid));break}
 }
})}
async function picture(file){
 if(!file?.size)return ''
 if(file.size>16e6)throw Error('Choose an image under 16 MB.')
 const bitmap=await createImageBitmap(file),canvas=document.createElement('canvas')
 let scale=Math.min(1,960/Math.max(bitmap.width,bitmap.height))
 for(let n=0;n<5;n++){
  canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale)
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
  let data=canvas.toDataURL('image/webp',.82)
  if(!data.startsWith('data:image/webp'))data=canvas.toDataURL('image/jpeg',.82)
  if(data.length<180000){bitmap.close();return data}
  scale*=.72
 }
 bitmap.close();throw Error('Please try a smaller photo.')
}
async function saveDraft(form){
 const {file,...d}=Object.fromEntries(new FormData(form))
 const id=form.dataset.id||crypto.randomUUID(),old=localShop.drafts.find(x=>x.id===id)
 const draft={...d,id,image:await picture(file)||old?.image||'',price:+d.price,stock:d.stock?+d.stock:null,status:'Draft'}
 localShop.drafts=[draft,...localShop.drafts.filter(x=>x.id!==id)];persist();form.dataset.id=id;return draft
}
function hubSubmit(form,f){task(async()=>{
 const id=form.dataset.id,x=item(id),{file,...values}=f
 switch(form.id){
 case 'xmember':{
  const resume=localShop.drafts.find(d=>d.id===form.dataset.resume)
  await update({op:'member',...values,image:await picture(file)})
  if(resume&&hub.me){render();listingEditor(resume);toast('Profile saved. Review your draft and publish when ready.')}
  else finishHub('Profile saved')
  break}
 case 'xpost':await update({op:'post',...values,image:await picture(file)});if(page!=='Community')action('nav','Community');feed='For you';finishHub('Update published');break
 case 'xflag':if(!hub.signed||post(id)?.demo){localShop.hidden.push(id);persist()}else{if(!requireMember())return;await update({op:'flag',id,...values})}finishHub('Reported and hidden');break
 case 'xreply':if(!hub.signed||post(id)?.demo){localShop.comments.push({local:true,body:f.body,post:id});persist()}else{if(!requireMember())return;await update({op:'reply',id,body:f.body})}finishHub('Comment added');break
 case 'xitem':{
  if(!hub.signed){publicProfile();return}
  const draft=x?null:await saveDraft(form)
  if(!hub.me){publicProfile(draft?.id);return}
  const savedId=await update({...values,id:x?.id,op:'item',image:draft?.image||await picture(file)})
  const saved=hub.items?.find(row=>row.id===savedId)
  if(draft){localShop.drafts=localShop.drafts.filter(z=>z.id!==draft.id);persist()}
  finishHub(!saved||offline?'Saved. Refresh Seller studio to check visibility.':saved.status==='Review'?'Awaiting review · Only you and reviewers can see this':saved.status==='Listed'?'Published · Visible to everyone':'Saved · Listing paused');break}
 case 'xcheckout':{
  const qty=+(f.qty||1)
  let oid
  if(x.demo){
   oid=crypto.randomUUID()
   localShop.orders.unshift({id:oid,seller:x.owner,category:x.category,price:x.price,qty,title:x.title,terms:x.terms,content:x.content,demo:true,listing:id,status:x.category==='Plans'?'Released':'Sample',created:Date.now()});persist()
  }else oid=await update({op:'request',id,price:x.price,version:x.created,qty})
  render();if(order(oid))orderDetails(order(oid));else finishHub('Order request sent');break}
 case 'xmessage':await update({op:'message',id,body:f.body});orderDetails(order(id));modal.scrollTop=modal.scrollHeight;break
 }
})}
document.addEventListener('input',e=>{
 const t=e.target
 if(t.id==='shopSearch'){term=t.value;$('#goods').innerHTML=collection()}
 if(t.id==='peopleSearch')$('#peopleList').innerHTML=directory(t.value)
 if(t.form?.id==='xcheckout'&&t.name==='qty')$('#amount').textContent=cash(item(t.form.dataset.id).price*Math.max(0,Number(t.value)))
})
document.addEventListener('change',async e=>{
 const t=e.target
 if(t.id==='sort'){orderBy=t.value;$('#goods').innerHTML=collection()}
 if(t.name==='category')listingFields()
 if(t.name==='file'&&t.files[0])try{let pic=await picture(t.files[0]);if($('.selectedImage'))$('.selectedImage').innerHTML=visual({image:pic},'cover')}catch(err){failHub(err)}
})
