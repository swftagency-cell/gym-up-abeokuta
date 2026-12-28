'use strict'

const specialties=['Strength','Bodybuilding','Running','Mobility','Nutrition','Calisthenics','General fitness']
const peopleFilter={role:'Everyone',topic:'All interests',query:''}
const peopleRoles=['Everyone','Creators','Coaches','Members','Gym owners','Following','Followers','Muted']
const isCreator=m=>['Coach','Creator'].includes(m.role)
const followsMe=id=>hub.me&&hub.links?.some(l=>l.kind==='follow'&&l.target===hub.me&&l.owner===id)
const labelCount=(n,label)=>number(n)+' '+label+(n===1?'':'s')
const publicRole=m=>[m.role,m.specialty].filter(Boolean).join(' · ')
const publicShop=id=>items().filter(x=>x.owner===id&&x.status==='Listed'&&!hidden(x.id))
const visiblePosts=()=>posts().filter(x=>!hidden(x.id)&&!linked('mute',x.owner))
const peopleRank=m=>showAffinity(m)+interestScore(m.specialty)+(isCreator(m)?10:0)+(m.specialty?2:0)+(m.photo||m.pic?1:0)+(m.bio?1:0)
const suggestedPeople=()=>members().filter(m=>!own(m.id)&&!linked('mute',m.id)&&!linked('follow',m.id)).sort((a,b)=>peopleRank(b)-peopleRank(a))
function profileCounts(m){
 const totals=[[m.followers||0,'Followers'],[m.following||0,'Following']]
 return '<div class="networkCounts">'+totals.map(([n,k])=>own(m.id)?btn('socialPeople:'+k,'<strong>'+number(n)+'</strong>'+(k==='Followers'&&n===1?'Follower':k),'text'):'<span><strong>'+number(n)+'</strong>'+(k==='Followers'&&n===1?'Follower':k)+'</span>').join('')+'</div>'
}
function creatorTile(m){
 const plans=publicShop(m.id).filter(x=>x.category==='Plans')
 const subtitle=[publicRole(m),followsMe(m.id)?'Follows you':''].filter(Boolean).join(' · ')
 return `<article class="card creatorTile">${person(m.id,subtitle)}
 <p>${E(m.bio||'')}</p><div class="between"><small>${labelCount(m.followers||0,'follower')}${plans.length?' · '+labelCount(plans.length,'plan'):''}</small>
 ${linked('mute',m.id)?btn('xmute:'+m.id,'Unmute','pill'):follow(m.id)}</div></article>`
}
function directory(){
 const {role,topic,query}=peopleFilter
 const results=members().filter(m=>{
  if((role==='Muted')!==linked('mute',m.id))return false
  if(role==='Following'&&!linked('follow',m.id)||role==='Followers'&&!followsMe(m.id))return false
  if(['Creators','Coaches','Members','Gym owners'].includes(role)&&m.role!==({Creators:'Creator',Coaches:'Coach',Members:'Member','Gym owners':'Gym owner'})[role])return false
  if(topic!=='All interests'&&topic!==m.specialty)return false
  return termsMatch([m.name,m.bio,m.specialty,m.role,...publicShop(m.id).map(x=>x.title)].join(' '),query)
 }).sort((a,b)=>peopleRank(b)-peopleRank(a)||(b.followers||0)-(a.followers||0))
 const filtered=role!=='Everyone'||topic!=='All interests'||query
 return `<div class="between libCount"><b>${labelCount(results.length,'profile')}</b>${filtered?btn('socialPeople:Everyone','Clear filters','text'):''}</div>`+
 (results.length?'<div class="creatorGrid">'+results.map(creatorTile).join('')+'</div>':`<div class="blank">${I('Users',30)}<h3>${filtered?'No matching profiles':'Be the first to join'}</h3>${filtered?btn('socialPeople:Everyone','Browse everyone','pill'):btn('xmember','Create community profile','primary')}</div>`)
}
function creators(){
 const select=(key,label,list)=>`<label class="libSelect ${peopleFilter[key]===list[0]?'':'selected'}"><select aria-label="${label}" data-people="${key}">${list.map(v=>'<option '+(peopleFilter[key]===v?'selected':'')+'>'+v+'</option>').join('')}</select>${I('ChevronDown',14)}</label>`
 return head('Discover','People',refresh()+circle(hub.me?'xperson:'+hub.me:'xmember','CircleUserRound','My community profile'))+exploreBar()+warning()+
 `<div class="peopleTools"><label class="search wideSearch">${I('Search',18)}<input id="peopleSearch" type="search" value="${E(peopleFilter.query)}" aria-label="Find people" placeholder="Search by name or interest"></label><div class="row">${select('role','Profile type',peopleRoles)}${select('topic','Training interest',['All interests',...specialties])}</div></div>
 <div id="peopleList" aria-live="polite">${directory()}</div>
 <div class="joinPeople">${I('UserRoundPlus',22)}<span>${hub.me?'Keep your community profile up to date.':'Coach, creator or training partner? Introduce yourself.'}</span>${btn('xmember',hub.me?'Edit profile':'Create profile','pill')}</div>`
}
document.addEventListener('change',({target:t})=>{
 if(t.dataset.people){
  peopleFilter[t.dataset.people]=t.value;t.parentElement.classList.toggle('selected',!!t.selectedIndex)
  $('#peopleList').innerHTML=directory()
 }
 if(t.id==='shareActivity')updateSharePreview()
})
function community(){
 const selected=discoverPosts()
 const people=suggestedPeople().slice(0,4),me=hub.me&&member(hub.me)
 const emptyFeed=feed==='Progress'?['Share a milestone','Add a workout or weekly summary to a post.','socialWeek','Share progress']:
  feed==='Following'?['Find your people','Follow athletes and coaches to see their updates here.','socialPeople:Everyone','Explore people']:
  feed==='Saved'?['Keep the good ones','Tap the bookmark on a post to save it here. Only you can see this list.','xfeed:For you','Explore posts']:
  ['Start the conversation','Tell the community what you’re training for.','xpost','Create a post']
 return head('Discover','Community',refresh()+btn('xpost',I('Plus',18)+'New post','primary tool','New post'))+exploreBar()+warning()+
 `<section class="socialGrid">
 <div class="socialMain">${circleBar()}
 ${showTray()}
 <div class="discoverTools">${btn(me?'xperson:'+me.id:'xmember',me?avatar(me.id):I('CircleUserRound',29),'myFace','My community profile')}
 ${btn('levelPick',I('SlidersHorizontal',16)+E(prefs().experience),'pickTraining','Training experience')}
 ${btn('show11Card',I('TrendingUp',17)+'Share progress','text')}</div>
 <div class="feedNav">${['For you','Following','Latest','Saved'].map(v=>btn('xfeed:'+v,v,v===feed?'current':'',v+' feed').replace('type="button"','type="button" aria-pressed="'+(v===feed)+'"')).join('')}${btn('levelProgress',I('Trophy',17),feed==='Progress'?'current':'','Milestones feed')}</div>
 ${feed==='Progress'?'<div class="between"><b>Milestones</b>'+btn('levelProgress','Clear','text')+'</div>':''}
 ${selected.map(postCard).join('')||`<div class="welcomeFeed">${photo('squad')}<div><h2>${emptyFeed[0]}</h2><p>${emptyFeed[1]}</p>${btn(emptyFeed[2],emptyFeed[3],'primary orange')}</div></div>`}
 </div><aside>
 <div class="card sideProfile">${me?person(me.id,publicRole(me),circle('xmember','Pencil','Edit profile'))+profileCounts(me):'<h2>Community profile</h2>'+note('Choose a public name and interests to follow people and post updates.')+btn('xmember','Set up profile','primary wide')}
 </div>
 <div class="card"><div class="between"><h2>People to meet</h2>${btn('socialPeople:Everyone','View all','text')}</div>
 ${people.map(m=>person(m.id,publicRole(m),follow(m.id))).join('')||note('Discover creators and find your next training partner.')}
 ${btn('socialPeople:Creators',I('Users',17)+'Find creators','pill wide')}</div>
 ${challenge()}</aside></section>`
}
function personPage(id){
 const m=member(id),shop=publicShop(id),mine=own(id),muted=linked('mute',id)
 const recent=visiblePosts().filter(x=>x.owner===id)
 if(!muted)creatorEvent('visit',id)
 dialog('Profile',`${muted?'':creatorBanner(m)}<div class="profileBanner">${avatar(id)}<h2>${E(m.name)}</h2>${profileRank(m)}<small>${E(publicRole(m))}${m.demo?' · Example profile':followsMe(id)?' · Follows you':''}</small><p>${E(m.bio||'')}</p>${profileCounts(m)}
 ${muted?'':follow(id)} ${btn('xcopy:profile/'+id,I('Share2',15)+'Share profile','pill')}</div>
 ${!muted&&!mine&&followsMe(id)?btn('rpNew:'+id,I('Users',16)+'Invite as training partner','primary wide'):''}
 ${muted?'':creatorBio(m)+showProfile(id)}
 ${!mine&&hub.me?btn('levelBlock:'+id,'Block member','text wide')+(followsMe(id)?btn('levelRemove:'+id,'Remove follower','text wide'):''):''}
 ${!mine?btn('xmute:'+id,muted?'Unmute member':'Mute member','text wide'):btn('xstudio','Open seller studio','primary wide')}
 ${shop.length&&!muted?'<h3>Storefront</h3>'+shop.map(x=>btn('xitem:'+x.id,visual(x)+`<span class="grow"><b>${E(x.title)}</b><small>${E(x.category)}</small></span>${cash(x.price)}`,'orderRow')).join(''):''}
 ${muted?'':pgProfile(id)}<h3>Recent posts</h3>${recent.map(x=>btn('xreply:'+x.id,`<span>${E(x.body)}</span>${progressCard(x.progress)}${x.photo||x.pic?visual(x,'storyPhoto'):''}<small>${dateLabel(x.created)} · ${labelCount(x.commentCount??replies(x.id).length,'comment')}</small>`,'profilePost socialUpdate')).join('')||empty(muted?'You muted this profile.':'No posts yet.')}`)
}
function progressCard(data){
 if(!data)return ''
 const week=data.kind==='week'
 return `<span class="resultCard">
 <svg viewBox="0 0 160 140" aria-hidden="true">${Array.from({length:11},(_,i)=>`<path d="M-12 ${145+i*6} C80 ${138+i*6} 34 ${12+i*6} 190 ${-9+i*7}"/>`).join('')}</svg>
 <span class="resultBrand">${I(week?'TrendingUp':'Dumbbell',16)} Gym Up &nbsp; / &nbsp; ${week?'7 days':E(data.category||'Workout')}</span>
 <strong>${week?labelCount(data.sessions,'session'):E(data.title)}</strong>
 <span>${number(data.minutes)} min${week?' of training':' completed'}</span></span>`
}
function sharedData(value){
 if(!value)return null
 if(value==='week'){
  const day=offset=>new Date(Date.now()+offset*86400000).toLocaleDateString('sv-SE',{timeZone:'Africa/Lagos'})
  const first=day(-6),today=day(0)
  const logs=state.workouts.filter(w=>w.serverId&&w.day>=first&&w.day<=today)
  return logs.length?{kind:'week',sessions:logs.length,minutes:sum(logs,'mins')}:null
 }
 const w=state.workouts.find(x=>x.serverId===value)
 return w?{kind:'workout',title:w.title,category:w.category||'Strength',minutes:+w.mins}:null
}
function updateSharePreview(){
 const value=$('#shareActivity').value,summary=sharedData(value)
 $('#sharePreview').innerHTML=progressCard(summary)+(summary?note('Your set details, measurements and private notes stay private.'):'')
 $('#xpost').preview=summary
}
function newPost(workout){
 const ref=workout==='week'?'week':workout?String(state.workouts.indexOf(workout)):''
 if(offline||!hub.me)return publicProfile('','compose:'+ref)
 const active=items().filter(x=>own(x.owner)&&x.status==='Listed')
 const ready=state.workouts.filter(w=>w.serverId),week=sharedData('week')
 const selected=workout==='week'?(week?'week':ready[0]?.serverId):workout?.serverId
 if(workout&&!selected)return dialog('Share progress',note(ready.length||state.workouts.length?'Wait for your workout to sync, then try again.':'Log a workout to create a progress card.')+btn('nav:Workouts','Open training','primary wide'))
 dialog('Share an update',`<form id="xpost">${area(hub.profileHidden?'Private post':'Public post','body','',1000,1,'What happened in training today?')}
 ${ready.length?`<label>Progress card<select id="shareActivity"><option value="">No card</option>${week?'<option value="week">Last 7 days</option>':''}${ready.map(w=>'<option value="'+E(w.serverId)+'">'+E(w.title)+' · '+pretty(w.day)+' · '+w.mins+' min</option>').join('')}</select></label><div id="sharePreview"></div>`:''}
 ${routineOptions()}${choose('audience','Suggested for',['Everyone',...levels.map(x=>x[0])],'Everyone')}
 ${note('This tag helps people find your post. It doesn’t restrict who can see it.')}
 ${imageInput()}${active.length?`<label>Feature a listing<select name="listing"><option value="">None</option>${active.map(x=>`<option value="${x.id}">${E(x.title)}</option>`).join('')}</select></label>`:''}
 ${note(hub.profileHidden?'Only you can see this post until you make your community profile public.':'Anyone can see this post, including the photo and any card you attach.') }${submit('Publish post')}</form>`)
 if(ready.length){$('#shareActivity').value=selected||'';updateSharePreview()}
}
function sharePayload(form){
 if(!form.preview)return {}
 const {kind,...snapshot}=form.preview
 return kind==='week'?{weekPreview:snapshot}:{workoutId:$('#shareActivity').value,progressPreview:snapshot}
}
function socialAction(a,id){
 if(a==='socialWeek')return newPost('week')
 if(a==='socialPeople'){
  Object.assign(peopleFilter,{role:id,query:'',topic:'All interests'})
  navigate('Creators')
 }
}
