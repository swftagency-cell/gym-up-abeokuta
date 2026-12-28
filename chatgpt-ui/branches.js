'use strict'
Object.assign(icons,{
 QrCode:'<path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM14 14h3v3h4v4M14 20v1h2M21 13v1M12 3v2M3 12h2"/>',
 Columns2:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M12 4v16"/>',
 Megaphone:'<path d="M3 9h5l12-5v16L8 15H3zM8 9v6M5 15l2 6h3l-2-6"/>'
})

// The server only returns desk queues for managed branches and crew posts for members.
const club=()=>hub.branches||{}
const branch=id=>gymList().find(g=>g.id===id)
const manager=id=>club().managed?.includes(id)
const clubSelf=id=>club().mine?.[id]||{}
const clubInfo=id=>club().info?.[id]||{}
const clubDays=id=>club().visits?.[id]||[]
const clubToday=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Africa/Lagos'})
const clubName=id=>branch(id)?.name||'Gym'
const deskVisits=id=>(hub.incomingVisits||[]).filter(v=>v.gymId===id)
const clubPic=(g,cls='')=>clubInfo(g.id).photo?visual(clubInfo(g.id),cls):photo(g.pic||'gym0',cls)
const clubReviews=id=>club().reviews?.[id]||[]
const score=id=>{
 const rows=clubReviews(id)
 return rows.length?'★ '+(rows.reduce((n,r)=>n+Number(r.stars),0)/rows.length).toFixed(1)+' · '+labelCount(rows.length,'review'):'No reviews yet'
}
const verified=id=>`<span class="clubVerified">${I('BadgeCheck',16)} Verified · ${score(id)}</span>`
const clubWrap=body=>`<section class="club">${body}</section>`
const clubForm=(intent,id,content,label,ref='')=>`<form class="clubForm" data-branch="${id}" data-intent="${intent}" data-ref="${ref}">${content}${submit(label)}</form>`
const clubBack=(id,a='gym')=>btn(a+':'+id,I('ChevronLeft',16)+E(clubName(id)),'text')
const clubStat=items=>'<div class="clubStats">'+items.map(([v,label])=>`<div><b>${E(v)}</b><small>${label}</small></div>`).join('')+'</div>'
const clubSection=(name,body)=>`<details class="clubSection"><summary>${E(name)}</summary>${body}</details>`
const clubDate=(day=clubToday())=>input('Visit date','day',day,'type="date" required min="'+clubToday()+'"')
const clubBoard=id=>club().board?.[id]||[]
const branchStatus={PENDING:'Requested',CONFIRMED:'Confirmed',PROPOSED:'New date proposed',DECLINED:'Declined',VISITED:'Visited',LOCAL:'Reminder'}
let clubCompare=[],clubPrice='',clubFeature=''
let clubFiltersOpen=false
function clubFilter(g){
 return (!clubPrice||(g.price!=null&&g.price<=+clubPrice))&&(!clubFeature||g.amenities?.includes(clubFeature))
}
function clubTools(){
 const features=[...new Set(gymList().flatMap(g=>g.amenities||[]))].sort()
 return `<div class="branchTools">${btn('brCheckIn',I('QrCode',17)+'Check in','pill') }${btn('brAttendance',I('CalendarDays',17)+'Attendance','pill')}
 ${btn('brDesk',I('Building2',17)+'Gym desk','pill')}${btn('brCompare',I('Columns2',17)+'Compare'+(clubCompare.length?' · '+clubCompare.length:''),'pill')}</div>
 ${gymList().length?`<details id="clubRefine" ${clubFiltersOpen||clubPrice||clubFeature?'open':''}><summary>Price & facilities</summary><div class="clubPair clubFilters"><label>Maximum pass price (₦)<input id="clubPrice" type="number" min="0" placeholder="Any price" value="${E(clubPrice)}"></label>
 <label>Facilities<select id="clubFeature"><option value="">All facilities</option>${features.map(f=>`<option ${f===clubFeature?'selected':''}>${E(f)}</option>`).join('')}</select></label></div></details>`:''}`
}
document.addEventListener('toggle',e=>{if(e.target.id==='clubRefine'&&e.target.isConnected)clubFiltersOpen=e.target.open},true)
document.addEventListener('input',({target:t})=>{
 if(t.id==='clubFeature'||t.id==='clubPrice'){
  if(t.id==='clubFeature')clubFeature=t.value
  else clubPrice=t.value
  $('#gymCards').innerHTML=gymCards()
 }
})
function clubCompareView(){
 const gyms=clubCompare.map(branch).filter(Boolean)
 dialog('Compare gyms',clubWrap(gyms.length?`<div class="clubPair">${gyms.map(g=>`<div>${clubPic(g,'clubThumb')}<h3>${E(g.name)}</h3><small>${E(gymArea(g))}</small><b>${priceFor(g)}</b><p>${E(g.hours)}</p><p>${E([...g.equipment,...g.amenities].join(' · '))}</p><small>${score(g.id)}</small>${btn('gym:'+g.id,'View gym','pill')}</div>`).join('')}</div>`:empty('Select Compare on two gym cards to see their passes, facilities and hours together.')))
}
function branchProfile(g){
 const id=g.id,b=gymBookingFor(g),c=clubInfo(id),mine=clubSelf(id),seen=clubDays(id).length
 const reviews=clubReviews(id).map(r=>`<article><b>${r.stars} / 5 · ${E(r.name||'Member')}</b><p>${E(r.review)}</p></article>`).join('')
 const active=b&&['CONFIRMED','PENDING','PROPOSED','LOCAL'].includes(b.status)
 const booking=b?listItem('CalendarCheck',branchStatus[b.status]||b.status,pretty(b.day),b.status==='PROPOSED'?btn('brAccept:'+id,'Accept','pill'):''):''
 const profile=`${clubPic(g,'cover')}${verified(id)}<h3>${priceFor(g)}</h3><p>${E(g.features||'')}</p>
 ${listItem('MapPin',gymArea(g),g.address||g.area)}${listItem('Clock3',g.hours,[g.manager,g.contact].filter(Boolean).join(' · '))}
 ${(club().posts?.[id]||[]).filter(p=>p.announcement).slice(0,1).map(p=>clubNews(p,id)).join('')}
 ${g.isClosed?note('Temporarily closed'):btn('brCheckIn:'+id,I('QrCode',17)+'Check in at the gym','primary wide orange')}
 <div class="branchTools">${btn('brCrew:'+id,'Gym crew','pill') }${btn('brAttendance:'+id,'Attendance','pill')}${manager(id)?btn('brManage:'+id,'Manage','pill'):''}</div>
 ${mine.joined?btn('rpGyms','Find training partners','pill wide'):''}
 ${booking}${!g.isClosed?clubSection(hub.signed?'Request a trial visit':'Plan a visit',note(hub.signed?'The front desk will receive your name, date and note.':'Sign in to request a visit. Guest reminders stay on this device.')+`<form id="visit" data-id="${id}">${clubDate(active?b.day:key(1))}${input('Optional note for the desk','note','','maxlength="160"') }${submit(hub.signed?'Send request':'Save reminder')}</form>`):''}
 ${active?btn('unplan:'+id,'Cancel visit','text'):''}
 ${clubSection('Equipment & facilities',listItem('Dumbbell','Equipment',(g.equipment||[]).join(', ')||'Ask the gym')+listItem('Building2','Facilities',(g.amenities||[]).join(', ')||'Ask the gym')+(c.trainers?listItem('Users','Trainers',c.trainers):'')+(c.products?listItem('ShoppingBag','Available here',c.products):''))}
 ${clubSection('Visitor reviews',reviews+(seen&&!manager(id)?clubForm('review',id,choose('stars','Rating out of 5',['5','4','3','2','1'],String(mine.stars||5))+area('Public review','review',mine.review,280,1)+note('Your community name is shown if you have one.'),mine.stars?'Update review':'Publish review'):note('Only checked-in visitors can leave a review.')))}
 ${!manager(id)?btn('brClaim:'+id,'Claim this branch','text wide'):''}`
 dialog(E(g.name),clubWrap(profile))
 if(hub.signed&&!manager(id)&&!club().mine?.[id])clubRequest('view',id).catch(()=>{})
}
function clubClaim(id){
 const g=branch(id)
 dialog(g?'Claim branch':'List a gym',clubWrap(note('An operator checks your connection to the branch before you can manage visits. Submit each location separately.')+
 clubForm('claim',id,input('Branch name','name',g?.name||'','required maxlength="100"')+input('Neighbourhood, city and state','area',g?gymArea(g):'','required maxlength="120"')+input('Street address','address',g?.address||'','required maxlength="210"')+input('Public front desk contact','contact',g?.contact||'','required maxlength="120"')+area('Private verification details','evidence','',400,1,'Your role and an official business link or contact')+note('Only the operator sees your verification details. Leave out passwords and identity documents.'),'Request review')))
}
function clubDesk(){
 const admin=hub.userRole==='OPERATOR',managed=gymList().filter(g=>manager(g.id))
 const claims=(club().claims||[]).map(c=>`<article>${pgTag(E(c.status)+(c.gym_id?' · Existing branch':' · New listing'))}<h3>${E(c.name)}</h3><small>${E(c.address)} · ${E(c.area)}</small>
 ${admin?`<p>${E(c.display_name)} · ${E(c.email)}<br>${E(c.contact)}<br>${E(c.evidence)}</p>
 <div class="branchTools">${c.status==='pending'?btn('brApprove:'+c.id,'Approve','primary')+btn('brReject:'+c.id,'Decline','pill'):c.status==='approved'?btn('brRevoke:'+c.id,'Revoke access','text'):''}</div>`:''}</article>`).join('')
 dialog(admin?'Branch approvals':'Gym desk',clubWrap(
 (managed.length?'<h3>Manage branches</h3>'+managed.map(g=>tile('brManage:'+g.id,'Building2',E(g.name),gymArea(g)+' · '+labelCount(deskVisits(g.id).length,'visit'))).join(''):'')+
 (admin?note('Verify each applicant independently with the gym before granting access to bookings.'):note('Select an existing gym to claim it, or submit a new branch for review.'))+
 btn('brClaim',I('Plus',16)+'List a new branch','primary wide orange')+
 (claims?'<h3>'+ (admin?'Requests & access':'My requests')+'</h3>'+claims:'')+
 btn('nav:Discover','Browse gyms','text wide')))
}
function clubManage(id){
 const g=branch(id),stats=club().activity?.[id]||{},visits=deskVisits(id)
 if(!g||!manager(id))return clubDesk()
 dialog(E(g.name),clubWrap(btn('brDesk','All branches','text')+
 clubStat([[stats.viewers||0,'Visitors'],[stats.total||0,'Check-ins'],[stats.members||0,'Crew']])+
 note('Unique signed-in visitors · Check-ins this month')+
 btn('dsAttendance:'+id,I('TrendingUp',16)+' Attendance insights','pill wide')+
 btn('brCode:'+id,I('QrCode',17)+'Display check-in QR','primary orange wide')+
 `<div class="branchTools">${btn('brEdit:'+id,'Edit profile','pill')}${btn('brCrew:'+id,'Crew','pill')}${btn('gym:'+id,'Public view','pill')}</div>`+
 clubSection('Make an announcement',clubForm('announce',id,area('Public branch update','body','',500,1),'Publish'))+
 '<h3>Visit requests · '+visits.length+'</h3>'+
 (visits.map(v=>`<article>${pgTag(E(branchStatus[v.status])+' · '+pretty(v.day))}<b>${E(v.memberName)}</b><p>${E(v.note||'')}</p>
 <div class="branchTools">${v.status==='PENDING'?btn('brConfirm:'+id+'.'+v.id,'Confirm','primary'):''}${btn('brDate:'+id+'.'+v.id,'Reschedule','pill')}${btn('brDecline:'+id+'.'+v.id,'Decline','text')}</div></article>`).join('')||empty('No open requests for this branch.'))))
}
function clubEdit(id){
 const g=branch(id),c=clubInfo(id)
 dialog('Branch profile',clubWrap(clubBack(id,'brManage')+
 clubForm('edit',id,clubPic(g,'cover')+imageInput()+area('About the branch','description',g.features,500)+input('Hours','opening_hours',g.hours,'required maxlength="160"')+input('Desk contact','manager_contact',g.contact,'required maxlength="120"')+
 input('Equipment · comma separated','equipment',g.equipment.join(', '),'maxlength="400"')+input('Facilities · comma separated','amenities',g.amenities.join(', '),'maxlength="400"')+
 input('Trainers','trainers',c.trainers||'','maxlength="240"')+input('On-site products','products',c.products||'','maxlength="240"')+
 `<div class="clubPair">${input('Pass price (₦)','price',g.price??'','type="number" min="0" max="20000000"') }${input('Pass days','duration',g.passDays||30,'type="number" min="1" max="365" required')}</div>`+
 input('Monthly crew challenge','challenge',c.challenge||'Show up together','maxlength="80" required')+input('Target visits','target',c.target||12,'type="number" min="1" max="31" required')+
 `<label class="opt"><input type="checkbox" name="closed" value="1" ${g.isClosed?'checked':''}> Temporarily closed</label>`,'Save branch')))
}
function clubNews(p,id){
 return `<article>${pgTag(p.announcement?'Announcement':E(p.name||'Crew member'))}<p>${E(p.body)}</p><small>${dateLabel(p.created_at)}</small>${p.own||manager(id)?btn('brRemove:'+id+'.'+p.id,'Remove','text'):''}</article>`
}
function clubCrew(id){
 const me=clubSelf(id),c=clubInfo(id),days=clubDays(id).filter(d=>d.startsWith(clubToday().slice(0,7)))
 const news=club().posts?.[id]||[],visible=me.joined||manager(id)
 dialog('Gym crew',clubWrap(clubBack(id)+
 `<div class="clubHighlight">${pgTag('Monthly challenge')}<h2>${E(c.challenge||'Show up together')}</h2><p>${days.length} / ${c.target||12} visits this month</p>
 <progress value="${days.length}" max="${c.target||12}"></progress></div>`+
 (!me.joined?note('Join after your first check-in to see crew posts. Branch staff can moderate posts. Your attendance stays private unless you opt in.')+btn('brJoin:'+id,'Join crew','primary wide orange'):clubForm('post',id,area('Message the crew','body','',500,1,'Share a training update'),'Post to crew'))+
 (visible?clubSection('Monthly leaderboard',note('Only members who opt in share their public name and monthly count with this crew and its managers.')+(me.joined?btn('brRank:'+id,me.ranked?'Hide my count':'Show my count','pill'):'')+(clubBoard(id).map((r,i)=>listItem('Trophy',(i+1)+'. '+r.name,labelCount(r.total,'visit'))).join('')||empty('No shared counts yet.'))):'')+
 news.filter(p=>!p.author||!linked('mute',p.author)).map(p=>clubNews(p,id)).join('')+
 (me.joined?btn('brLeave:'+id,'Leave crew','wide text'):'')))
}
function clubSelect(heading,action){
 dialog(heading,clubWrap(note('Choose your branch.')+(gymList().map(g=>tile(action+':'+g.id,'MapPin',E(g.name),gymArea(g))).join('')||empty('No verified branches yet.'))+btn('brDesk','List a gym','text wide')))
}
function clubCheck(id,code=''){
 if(!branch(id))return clubSelect('Check in','brCheckIn')
 dialog('Check in',clubWrap(clubBack(id)+note('Scan the front desk QR with your phone camera, or enter its 10-character code here. Your check-in date stays private.')+
 clubForm('check',id,input('Front desk code','code',code,'required autocomplete="off" inputmode="text" maxlength="10" minlength="10" autocapitalize="characters"'),'Confirm check-in')))
}
let clubClock
function clubQR(id,code){
 const url=location.origin+location.pathname+'#Discover/check/'+id+'/'+code
 const qr=qrcode(0,'M');qr.addData(url);qr.make()
 dialog('Front desk',clubWrap(clubBack(id,'brManage')+`<div class="clubQR">${qr.createSvgTag(5,25)}<h2>${E(code)}</h2><p id="clubTime"></p></div>`+
 note('Members can use their phone camera or type this code. Generating another code replaces this one.')+btn('brCode:'+id,'Generate new code','primary wide')))
 const expires=Date.now()+300000
 clearInterval(clubClock)
 function tick(){
  const el=$('#clubTime')
  if(!el)return clearInterval(clubClock)
  const n=Math.ceil((expires-Date.now())/1000)
  if(n<=0){$('.clubQR').innerHTML=empty('Code expired.');clearInterval(clubClock)}
  else el.textContent='Expires in '+Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
 }
 tick();clubClock=setInterval(tick,1000)
}
function clubCalendar(id,offset=0){
 if(!branch(id))return clubSelect('Attendance','brAttendance')
 const now=clubToday(),date=new Date(now+'T12:00:00Z')
 date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+offset)
 const month=date.toISOString().slice(0,7),days=clubDays(id).filter(d=>d.startsWith(month))
 const count=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate(),goal=clubSelf(id).goal||12
 dialog('My attendance',clubWrap(clubBack(id)+
 `<div class="between">${circle('brMonth:'+id+'.'+(offset-1),'ChevronLeft','Previous month')}<b>${date.toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})}</b>${offset<0?circle('brMonth:'+id+'.'+(offset+1),'ChevronRight','Next month'):'<span></span>'}</div>
 <div class="clubCalendar">${[...'MTWTFSS'].map(x=>'<small>'+x+'</small>').join('')}${'<span></span>'.repeat((date.getUTCDay()+6)%7)}
 ${Array.from({length:count},(_,i)=>{const d=month+'-'+String(i+1).padStart(2,'0'),hit=days.includes(d);return `<span class="${hit?'hit':''} ${d===now?'current':''}" aria-label="${d}${hit?' checked in':''}">${i+1}</span>`}).join('')}</div>
 <h3>${labelCount(days.length,'visit')}${offset?'':' · Goal '+goal}</h3>`+
 (offset?'':`<progress value="${days.length}" max="${goal}"></progress>`+clubSection('Change personal goal',clubForm('goal',id,input('Monthly visits','goal',goal,'type="number" min="1" max="31" required'),'Save goal'))+
 (clubDays(id).includes(now)?note('Checked in today · Africa/Lagos'):btn('brCheckIn:'+id,'Check in','primary orange wide')))+btn('brCrew:'+id,'Open gym crew','pill wide')))
}
function clubLink(){
 const [,kind,id,code]=location.hash.split('/')
 if(kind==='check'&&branch(id)&&/^[a-f0-9]{10}$/i.test(code)){
  replaceRoute('Discover')
  if(hub.signed)clubCheck(id,code)
  else dialog('Sign in to check in',note('Sign in, then scan the front desk code again.')+btn('uauth','Sign in','primary wide'))
 }
}
async function clubRequest(intent,gymId,data={}){
 const res=await gymFetch('/api/update',{method:'POST',headers:{'Content-Type':'application/json','x-gym-up':'1','Accept':'application/json','X-Gym-Profile':scope},body:JSON.stringify({...data,op:'branch',gymId,intent})})
 const result=await res.json()
 if(!res.ok)throw Error(result.error||result.message||'Unable to update branch.')
 return result.id
}
function clubSave(intent,id,data={},file){
 return task(async()=>{
  if(file?.size)data.image=await picture(file)
  const result=await clubRequest(intent,id,data)
  if(intent==='code')return clubQR(id,result)
  await sync()
  if(offline)throw Error('Reconnect and refresh to check your changes.')
  render()
  if(['claim','approve','reject','revoke'].includes(intent))clubDesk()
  else if(['edit','visit','announce'].includes(intent))clubManage(id)
  else if(['check','goal'].includes(intent))clubCalendar(id)
  else if(['accept','review'].includes(intent))branchProfile(branch(id))
  else clubCrew(id)
  toast(({check:'Checked in today',claim:'Submitted for review',visit:'Visit updated',post:'Posted to crew',announce:'Announcement published'})[intent]||'Saved')
 })
}
function clubSubmit(form,data){
 const {intent,branch:id,ref}=form.dataset
 const file=data.file;delete data.file
 if(intent==='claim')data.gym_id=id||null
 if(intent==='edit')data.closed=data.closed||'0'
 if(intent==='visit'){data.id=ref;data.status='PROPOSED'}
 clubSave(intent,id,data,file)
}
function branchAction(a,arg=''){
 const [id,ref]=arg.split('.')
 if(a==='brCompare')return clubCompareView()
 if(a==='brPick'){
  if(!clubCompare.includes(id)&&clubCompare.length===2)clubCompare.shift()
  toggle(clubCompare,id);render()
  if(clubCompare.length===2)clubCompareView()
  return
 }
 if(a==='brCrew'&&!hub.signed)return clubCrew(id)
 if(!hub.signed)return uiAction('uauth')
 switch(a){
 case 'brDesk':return clubDesk()
 case 'brClaim':return clubClaim(id)
 case 'brManage':return clubManage(id)
 case 'brEdit':return clubEdit(id)
 case 'brAttendance':return clubCalendar(id)
 case 'brMonth':return clubCalendar(id,+ref)
 case 'brCheckIn':return clubCheck(id)
 case 'brCrew':return clubCrew(id)
 case 'brJoin':if(!hub.me)return publicProfile();return clubSave('join',id)
 case 'brCode':case 'brRank':case 'brLeave':return clubSave(a.slice(2).toLowerCase(),id)
 case 'brRemove':return confirmAction('Remove update?','This message will be removed from the branch.','brDelete:'+arg,'Remove')
 case 'brDelete':return clubSave('remove',id,{id:ref})
 case 'brAccept':return clubSave('accept',id,{id:hub.myVisits.find(v=>v.gymId===id).id,status:'CONFIRMED'})
 case 'brConfirm':return clubSave('visit',id,{id:ref,status:'CONFIRMED'})
 case 'brDecline':return confirmAction('Decline request?','The member will see the change in Notifications.','brDeny:'+arg,'Decline')
 case 'brDeny':return clubSave('visit',id,{id:ref,status:'DECLINED'})
 case 'brDate':return dialog('Suggest another day',clubForm('visit',id,clubDate(key(1)),'Send proposal',ref))
 case 'brApprove':case 'brReject':case 'brRevoke':{
  const verb=a.slice(2),c=club().claims.find(x=>x.id===id)
  return confirmAction(verb+' request?',E(c.email)+' · '+E(c.name)+(a==='brApprove'?'. Confirm you verified the applicant. This gives access to branch settings and visitor requests.':''),'brDecision:'+id+'.'+verb.toLowerCase(),verb)
 }
 case 'brDecision':return clubSave(ref,null,{id})
 }
}

// Notifications are derived from the signed-in feed. Only read markers are persisted locally.
function inboxRows(){
 const o=profileOptions(),rows=[],seen=new Set(state.noticeRead||[])
 const add=(kind,key,icon,title,sub,link)=>{
  if(o[kind])rows.push({kind,key,icon,title,sub,link,read:seen.has(key)})
 }
 rpNotices(add)
 ccNotices(add)
 for(const v of hub.myVisits||[])if(v.status!=='VISITED')add('gyms',v.id+v.day+v.status,'CalendarCheck',v.gymName,branchStatus[v.status]+' · '+pretty(v.day),'gym:'+v.gymId)
 for(const v of hub.incomingVisits||[])if(v.status==='PENDING')add('gyms',v.id+v.day+'desk','CalendarDays',v.gymName,'Visit requested · '+pretty(v.day),'brManage:'+v.gymId)
 for(const c of club().claims||[])add('gyms',c.id+c.status,'Building2',c.name,'Branch request · '+c.status,'brDesk')
 for(const g of gymList())if(clubSelf(g.id).joined||state.saved.includes(g.id)){
  for(const p of club().posts?.[g.id]||[])if(!p.own&&p.announcement)add('gyms',p.id,'Megaphone',g.name,p.body.slice(0,100),'brCrew:'+g.id)
 }
 for(const p of allProgrammes()){
  if(inProgress(p))add('training',p.id+'day'+p.mine.done+(p.mine.date||''),'Dumbbell',p.mine.plan.title,p.mine.plan.days[p.mine.done].title+(p.mine.date?' · '+pretty(p.mine.date):''),'pgOpen:'+p.id)
  if(p.stats?.total)add('creator',p.id+'joined'+p.stats.total+'done'+p.stats.finished+'stars'+p.stats.rating,'Users',(p.live||p.draft).title,p.stats.total+' joined · '+p.stats.finished+' finished'+(p.stats.rating?' · '+Number(p.stats.rating).toFixed(1)+' stars':''),'pgStudio')
 }
 if(hub.me){
  for(const l of hub.links||[])if(l.kind==='follow'&&l.target===hub.me&&!linked('mute',l.owner))add('community',l.id,'UserPlus',member(l.owner).name,'Followed you','xperson:'+l.owner)
  const mine=new Set((hub.posts||[]).filter(p=>p.owner===hub.me).map(p=>p.id))
  for(const c of [...(hub.comments||[])].reverse())if((mine.has(c.post)||c.replyTo===hub.me)&&c.owner!==hub.me&&!linked('mute',c.owner))add('community',c.id,'MessageCircle',member(c.owner).name,(c.replyTo===hub.me?'Replied · ':'Commented · ')+c.body.slice(0,85),'levelNotice:'+c.id)
 }
 if(allOrders().length)add('orders','orders'+ordersToken(),'ShoppingBag','Marketplace orders',purchases().length+' purchases · '+sales().length+' sales','xorders')
 if(!allProgrammes().some(inProgress)||state.session)add('training','training'+key()+(state.session?'active':''),'Dumbbell',state.session?'Resume your session':'Your next workout',state.session?sessionTitle(state.session):plans[slide].slice(0,2).join(' '),state.session?'resumeSession':'details:'+slide)
 if(state.joined)add('training','challenge'+key(),'Trophy','4-week consistency','View your progress','challenge')
 return rows.sort((a,b)=>Number(a.read)-Number(b.read))
}
let inboxList=[],inboxTab='All'
function drawInbox(){
 inboxList=inboxRows()
 const cats={partners:'Partners',food:'Meals',training:'Training',community:'Community',gyms:'Gyms',creator:'Creator',orders:'Marketplace'}
 const count=inboxList.filter(x=>!x.read).length
 const filters=['All',...Object.keys(cats).filter(k=>profileOptions()[k])]
 if(!filters.includes(inboxTab))inboxTab='All'
 dialog('Notifications',clubWrap(`<div class="between">${btn('rpSettings',I('Clock3',17)+' Reminders','text')}${count?pgTag(count+' unread'):''}${count?btn('bellAll','Mark all read','text'):''}</div>
 <div class="branchTools">${filters.map(t=>btn('bellFilter:'+t,cats[t]||t,'pill '+(inboxTab===t?'clubOn':''))).join('')}</div>`+
 (inboxList.map((x,i)=>inboxTab==='All'||inboxTab===x.kind?btn('bellItem:'+i,I(x.icon,18)+'<span><b>'+E(x.title)+'</b><small>'+E(x.sub)+'</small></span>'+(x.read?'':'<i aria-label="Unread"></i>'),'clubAlert'):'').join('')||empty('You’re all caught up.'))+
 btn('nav:Settings','Notification settings','wide text')))
}
function inboxAction(a,arg){
 if(a==='bellFilter'){inboxTab=arg;return drawInbox()}
 const next=a==='bellItem'?inboxList[+arg]:null
 state.noticeRead=[...new Set([...(state.noticeRead||[]),...(next?[next.key]:inboxList.map(x=>x.key))])].slice(-600)
 save();headerView()
 if(!next)return drawInbox()
 closeModal();action(...next.link.split(':'))
}
