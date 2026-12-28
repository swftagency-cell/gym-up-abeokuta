'use strict'
// Clip references stay local. Re-resolve the visible catalogue on each open.
const showSaved=()=>state.savedClips||[]
function showAffinity(m){
 const clips=creatorInfo().clips||[]
 return clips.some(c=>c.owner===m.id&&showSaved().includes('c'+c.id))?12:0
}
function showList(){
 const allowed=new Set(members().map(m=>m.id))
 const creators=(creatorInfo().clips||[]).flatMap(c=>{
  const m=pgMove(c.exercise)
  if(!m||!techniques[m.name]||!allowed.has(c.owner)||!creatorPage(c.owner).verified||linked('mute',c.owner))return []
  return [{m,owner:c.owner,key:'c'+c.id,src:'/api/coach-clip/'+encodeURIComponent(c.id)}]
 }).sort((a,b)=>Number(linked('follow',b.owner))-Number(linked('follow',a.owner))||peopleRank(member(b.owner))-peopleRank(member(a.owner)))
 const upcoming=new Set(state.trainingWeek?.days.filter(d=>!d.completed&&d.date>=key()).flatMap(d=>d.moves.map(m=>m.name)))
 const library=exercises.filter(m=>techniques[m.name]).map(m=>({m,key:'m'+m.id,src:filmPath(m.id)}))
 library.sort((a,b)=>Number(upcoming.has(b.m.name))-Number(upcoming.has(a.m.name)))
 return creators.concat(library)
}
function showProfile(id){
 const list=showList().filter(x=>x.owner===id)
 return list.length?btn('show11Open:'+list[0].key,I('Play',15,true)+' Watch '+labelCount(list.length,'clip'),'pill wide'):''
}
function showTray(){
 if(!['For you','Saved','Following'].includes(feed))return ''
 const list=showList().filter(x=>feed==='Saved'?showSaved().includes(x.key):feed==='Following'?x.owner&&linked('follow',x.owner):true)
 if(!list.length)return ''
 return '<section class="gTray"><div class="between"><b>'+(feed==='Saved'?'Saved clips':'Movement clips')+'</b>'+
 btn('show11Open:'+list[0].key,'Watch all '+I('ChevronRight',14),'text')+'</div><div class="gRail">'+list.slice(0,6).map(({key,m,owner})=>
 btn('show11Open:'+key,(owner?avatar(owner):'<img loading="lazy" alt="" src="demos/'+techniques[m.name][0]+'.jpg">')+
 I('Play',14,true)+'<b>'+E(m.name)+'</b><small>'+E(owner?member(owner).name:m.muscle)+'</small>','gStill')).join('')+'</div></section>'
}
let reel=[]
function showClip(selected,open=false){
 const all=showList()
 if(open)reel=all.filter(x=>x.key===selected||(feed==='Saved'?showSaved().includes(x.key):feed==='Following'?x.owner&&linked('follow',x.owner):true)).map(x=>x.key)
 const list=reel.map(k=>all.find(x=>x.key===k)).filter(Boolean)
 const index=list.findIndex(x=>x.key===selected)
 if(index<0)return toast('This clip is unavailable')
 const {m,owner,src}=list[index],saved=showSaved().includes(selected)
 const post=owner&&visiblePosts().find(x=>x.owner===owner&&sharedRoutine(x)?.day.moves.some(y=>y.name===m.name))
 const [file,cue,speed]=techniques[m.name]
 const step=delta=>'show11Next:'+list[(index+delta+list.length)%list.length].key
 dialog('Movement clips',`<section class="gPlayer">
 <div class="between">${owner?btn('xperson:'+owner,avatar(owner)+E(member(owner).name),'text'): '<b>Gym Up · Technique</b>'}
 ${owner?follow(owner):'<small>'+E(m.kit)+'</small>'}</div>
 <video controls muted loop playsinline preload="none" src="${E(src)}" ${owner?'':'poster="demos/'+file+'.jpg"'} aria-label="${E(m.name)}"></video>
 <div class="between"><h2>${E(m.name)}</h2>${btn('show11Save:'+selected,I('Bookmark',19,saved),'pill',saved?'Unsave clip':'Save clip')}</div>
 <p>${E(cue)}</p>
 <div class="gControls">${list.length>1?circle(step(-1),'ChevronDown','Previous clip','gPrev'):''}
 ${post?btn('levelTry:'+post.id,'Try workout','primary orange'):btn('movement:'+m.id,'Exercise details','primary orange')}
 ${list.length>1?circle(step(1),'ChevronDown','Next clip'):''}</div>
 <div class="between"><small>${index+1} / ${list.length}</small>
 ${btn('show11Invite:'+m.id,I('Users',15)+' Train together','text')}</div></section>`)
 const panel=$('.gPlayer'),video=panel.querySelector('video')
 if(!owner)video.defaultPlaybackRate=video.playbackRate=speed||1
 if(profileOptions().motion&&mobileMotion()&&!profileOptions().dataSaver&&!navigator.connection?.saveData&&!document.hidden)video.play().catch(()=>{})
 let y
 panel.ontouchstart=e=>{y=e.touches.length===1?e.touches[0].clientY:null}
 panel.ontouchend=e=>{
  const dy=e.changedTouches[0].clientY-y
  if(y!=null&&Math.abs(dy)>66&&list.length>1&&(modal.scrollHeight<=modal.clientHeight+2||e.target===video))showClip(list[(index+(dy<0?1:-1)+list.length)%list.length].key)
 }
 video.onerror=()=>{if(video.isConnected)video.replaceWith(Object.assign(document.createElement('p'),{textContent:'Clip unavailable. Try again when connected.'}))}
}
function showCard(){
 const logs=jWeeks(),mins=sum(logs,'mins')
 dialog('Share progress','<canvas class="gCard" width="900" height="900" role="img" aria-label="Last 7 days, '+logs.length+' sessions and '+mins+' minutes"></canvas>'+
 note('Your image includes only the dates, training minutes and session count.')+btn('show11Export','Share or save image','primary wide orange')+btn('socialWeek','Create a progress post','text wide'))
 const c=$('.gCard').getContext('2d')
 c.fillStyle='#181a18';c.fillRect(0,0,900,900)
 c.fillStyle='#ff682b'
 for(let i=0;i<3;i++){
  const x=64+i*34
  c.beginPath();c.moveTo(x,108);c.lineTo(x+24,56);c.lineTo(x+49,56);c.lineTo(x+25,108);c.fill()
 }
 function line(text,y,size,color='#fafaf6'){
  c.fillStyle=color;c.font='bold '+size+'px system-ui, sans-serif';c.fillText(text,64,y,770)
 }
 line('GYM UP    /    7 DAYS',202,29)
 line(number(mins),414,186)
 line('minutes  ·  '+labelCount(logs.length,'session'),488,48,'#ff895a')
 const values=Array.from({length:7},(_,i)=>sum(logs.filter(w=>w.day===key(i-6)),'mins'))
 values.forEach((v,i)=>{
  const h=Math.max(6,170*v/Math.max(1,...values))
  c.fillStyle=v?'#ff682b':'#646760';c.fillRect(64+i*113,730-h,94,h)
 })
 line(key(-6)+'   —   '+key(),826,32,'#d5d6ce')
}
function showAction(a,id){
 if(a==='show11Card')return showCard()
 if(a==='show11Export')return jShare(false,$('.gCard'),'week-'+key()).catch(failHub)
 if(a==='show11Open'||a==='show11Next')return showClip(id,a==='show11Open')
 if(a==='show11Save'){
  const list=showSaved(),saved=list.includes(id)
  state.savedClips=saved?list.filter(k=>k!==id):[id,...list].slice(0,150)
  save();render()
  const b=$('.gPlayer [data-do^="show11Save"]')
  b.innerHTML=I('Bookmark',19,!saved);b.setAttribute('aria-label',saved?'Save clip':'Unsave clip')
  return toast(saved?'Removed from saved clips':'Saved to Discover on this device')
 }
 if(a==='show11Invite'){
  const rooms=rpRooms().filter(r=>r.joined)
  return dialog('Train together',note(E(exercises[+id].name)+' · Choose a chat to draft an invitation. You can edit it before sending.')+
   rooms.map(r=>btn('show11Draft:'+id+'.'+r.id,E(rpName(r)),'pill wide')).join('')+
   btn('rpHome','Training partners','primary wide')+btn('ccHome','Explore challenges','text wide'))
 }
 if(a==='show11Draft'){
  const [i,room]=id.split('.')
  return rpChat(room).then(()=>{
   const form=$('#rpMessage')
   if(form?.dataset.id===room&&!form.elements.body.value)form.elements.body.value='Want to try '+exercises[+i].name+' together this week?'
  }).catch(failHub)
 }
}
