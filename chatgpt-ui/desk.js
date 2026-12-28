'use strict'
async function deskRequest(intent,fields={}){
 const res=await gymFetch('/api/update',{method:'POST',headers:controlHeaders(),body:JSON.stringify({...fields,op:'desk',intent})})
 const data=await res.json().catch(()=>({}))
 if(!res.ok)throw Error(res.status>=500?'Studio unavailable. Try again later.':data.message||data.error||'Refresh and try again.')
 return data
}
const deskTabs=(action,labels,active)=>'<div class="gTabs dsTabs">'+labels.map(([k,v])=>btn(action+':'+k,v,k===active?'chosen':'').replace('type="button"','type="button" aria-pressed="'+(active===k)+'"')).join('')+'</div>'
const deskMetrics=rows=>'<div class="dsMetrics">'+rows.map(([n,label])=>'<div><b>'+E(String(n))+'</b><small>'+E(label)+'</small></div>').join('')+'</div>'
const deskBack=(action,name)=>btn(action,I('ChevronLeft',15)+E(name),'text')
const deskRange=(end,n)=>Array.from({length:n},(_,i)=>{
 const d=new Date(end+'T12:00:00Z')
 d.setUTCDate(d.getUTCDate()+i+1-n)
 return d.toISOString().slice(0,10)
})
function deskSeries(data,days,subject){
 return days.map(day=>subject?Number(data.events.find(e=>e.day===day&&e.subject===subject)?.total||0):Number(data.days[day]||0))
}
const deskSum=xs=>xs.reduce((n,x)=>n+x,0)
function deskTrend(days,counts,label){
 const n=days.length/2,now=counts.slice(n),total=deskSum(now),last=deskSum(counts.slice(0,n)),delta=total-last
 const peak=Math.max(...now),first=days[n],end=days.at(-1)
 return `<div class="dsTrend">
 <small>${label} · ${pretty(first)} – ${pretty(end)}</small>
 <div><strong>${number(total)}</strong><span>${delta>0?'+':''}${delta} vs previous ${n} days</span></div>
 <div class="dsChart" aria-hidden="true">${now.map((v,i)=>'<i class="'+(v&&v===peak?'dsPeak':'')+'" style="height:'+Math.max(3,68*v/Math.max(1,peak))+'px"></i>').join('')}</div>
 <div><small>${pretty(first)}</small><small>${pretty(end)}</small></div></div>
 <details><summary>Daily breakdown</summary>${now.map((v,i)=>'<div class="dsLine"><span>'+pretty(days[i+n])+'</span><b>'+number(v)+'</b></div>').join('')}</details>`
}
let deskReport
async function deskLoad(id){
 const anchor=$('#modalTitle')
 const data=await deskRequest(id?'attendance':'insights',id?{id}:{})
 if(anchor&&!anchor.isConnected)return
 deskReport={data,id,scope}
 deskReportView('7')
}
function deskReportView(duration){
 if(deskReport?.scope!==scope)return
 const {data,id}=deskReport,n=+duration,days=deskRange(data.end,n*2)
 const tabs=deskTabs('dsRange',[['7','7 days'],['28','28 days']],duration)
 if(id){
  const counts=deskSeries(data,days),now=counts.slice(n),peak=Math.max(...now),stats=data.periods[n]
  return dialog('Attendance insights','<div class="dsPanel">'+deskBack('brManage:'+id,clubName(id))+tabs+
   deskTrend(days,counts,'Check-ins')+deskMetrics([[stats.visitors,'Unique visitors'],[stats.repeaters,'Visited twice or more'],[now.filter(Boolean).length,'Active days'],[peak?pretty(days[n+now.indexOf(peak)]):'—',now.filter(x=>x===peak).length>1&&peak?'First peak date':'Busiest date']])+
   note('Verified branch · One check-in per member per day, Lagos time. Repeat visitors are counted once.')+'</div>')
 }
 const plans=studioPlans().map(p=>{
  const starts=deskSeries(data,days,p.id),current=deskSum(starts.slice(n)),prior=deskSum(starts.slice(0,n))
  return {p,current,prior}
 }).sort((a,b)=>b.current-a.current||b.prior-a.prior)
 const sumField=k=>plans.reduce((s,{p})=>s+Number(p.stats?.[k]||0),0)
 const current=deskSum(plans.map(x=>x.current))
 const profile=creatorPage(hub.me)
 dialog('Studio insights','<div class="dsPanel">'+deskBack('pgStudio','Creator Studio')+tabs+
  deskTrend(days,deskSeries(data,days,'profile'),'Profile visits')+
  deskMetrics([[current,'Programme starts'],[sumField('saves'),'Saved now'],[sumField('active'),'Active now'],[sumField('finished'),'Completed']])+
  '<h3>Programme performance</h3>'+
  (plans.map(({p,current,prior})=>{
   const s=p.stats||{},joined=+s.active||0,base=joined+(+s.paused||0)+(+s.finished||0)
   return `<details><summary>${E((p.live||p.draft).title)}<small>${labelCount(current,'start')} · ${prior} previously</small></summary>
   ${deskMetrics([[base?Math.round(100*s.finished/base)+'%':'—','Completion'],[s.sessions||0,'Sessions done'],[s.paused||0,'Paused'],[s.ratings>0?Number(s.rating).toFixed(1)+' / 5':'—','Rating · '+(s.ratings||0)]])}
   ${note(labelCount(+s.active||0,'active enrolment')+' · '+(s.finished||0)+' finished · '+(s.saves||0)+' saved')}
   ${btn('pgEdit:'+p.id,'Edit programme','pill wide')}</details>`
  }).join('')||empty('Your programmes will appear here.'))+
  note('Visits and starts count once per member per day, per programme for starts. Lagos time. Completion is the share of enrolments finished across versions. Enrolment totals and ratings cover all time.')+
  tile('ccPage','BadgeCheck','Creator profile',profile.verified?'Reviewed by Gym Up':'View verification status')+btn('dsLegacy','Exercise insights','text wide')+'</div>')
}
function deskGoods(){
 return (hub.items||[]).filter(x=>own(x.owner)&&x.category!=='Plans'&&x.stock!=null)
}
function deskShortcuts(){
 const low=deskGoods().filter(x=>x.status==='Listed'&&x.stock<=3).length
 return '<div class="dsTools">'+btn('dsInventory:all',I('Package',16)+'Inventory'+(low?' · '+low:'') ,'pill')+
 btn('dsInbox:open',I('MessageCircle',16)+'Enquiries','pill')+btn('dsSales:open',I('ShoppingBag',16)+'Orders','pill')+'</div>'
}
function deskInventory(mode='all'){
 const goods=deskGoods().sort((x,y)=>x.stock-y.stock),selected=goods.filter(x=>mode==='all'||(mode==='low'?x.stock>0&&x.stock<=3:x.stock===0))
 dialog('Inventory','<section class="dsPanel">'+deskTabs('dsInventory',[['all','All'],['low','Low stock'],['out','Sold out']],mode)+
  note('Available units after reservations. Low stock means 1–3 units. Changing a count leaves review and listing status unchanged.')+
  (selected.map(x=>tile('dsStock:'+x.id,'Package',E(x.title),number(x.stock)+' left · '+E(x.status))).join('')||empty(goods.length?'No products in this filter.':'Physical products will appear here.'))+btn('xnew','New listing','primary wide')+'</section>')
}
function deskStock(id){
 const x=deskGoods().find(x=>x.id===id)
 if(!x)return deskInventory()
 dialog('Adjust stock',deskBack('dsInventory:all','Inventory')+accountAlert(x.title,x.stock+' available · '+x.status)+
  '<form id="dsForm" data-kind="stock" data-id="'+id+'"><input type="hidden" name="expected" value="'+x.stock+'">'+
  input('New available quantity','quantity',x.stock,'type="number" inputmode="numeric" min="0" max="9999" step="1" required')+
  note('Zero marks a public listing sold out. Existing orders stay reserved.')+submit('Save quantity')+'</form>')
}
function deskSales(mode){
 const groups={open:['Requested','Accepted','Ready'],done:['Collected','Released'],closed:['Declined','Cancelled']}
 dialog('Sales orders','<div class="dsPanel">'+deskTabs('dsSales',[['open','Open'],['done','Fulfilled'],['closed','Closed']],mode)+
  (sales().filter(x=>groups[mode].includes(x.status)).map(orderRow).join('')||empty('No orders in this group.'))+'</div>')
}
let deskQuestions=[]
async function deskInbox(mode,before){
 if(!hub.me)return publicProfile()
 const sent=mode==='sent',response=await deskRequest('questions',{box:sent?'sent':'received',open:mode==='open',before})
 deskQuestions=response.rows
 dialog('Enquiries','<div class="dsPanel">'+deskTabs('dsInbox',[['open','To reply'],['all','Received'],['sent','Sent']],mode)+
  (deskQuestions.map((q,i)=>`<article class="dsMessage"><div class="between"><small>${E(member(sent?q.seller:q.buyer).name)} · ${pretty(q.sent.slice(0,10))}</small>${btn('xperson:'+(sent?q.seller:q.buyer),'Profile','text')}</div>
  <h3>${E(q.title)}</h3><p>${E(q.question)}</p>
  ${q.answer?'<div><b>Seller reply</b><p>'+E(q.answer)+'</p></div>':sent?'<small>Awaiting seller</small>':btn('dsReply:'+i,'Reply','pill')}
  ${sent?btn('dsDelete:'+q.id,'Remove conversation','text wide'):''}</article>`).join('')||empty(mode==='open'?'You’re all caught up.':'No enquiries yet.'))+
  (response.more?btn('dsOlder:'+mode+'.'+deskQuestions.at(-1).id,'Earlier enquiries','pill wide'):'')+
  (before?btn('dsInbox:'+mode,'Back to latest','text wide'):'')+'</div>')
}
function deskWrite(id,question){
 if(!hub.me)return publicProfile()
 const title=question?.title||item(id)?.title
 if(!title)return
 dialog(question?'Reply to enquiry':'Ask seller',accountAlert(title,question?.question||'Only you and the seller can see this enquiry in Gym Up.')+
  '<form id="dsForm" data-id="'+id+'" data-kind="'+(question?'answer':'ask')+'">'+area(question?'Your reply':'Your question','body','',400,3)+
  note('Keep contact and payment details private. Enquiries are separate from orders. The buyer can remove this conversation.')+
  submit(question?'Send reply':'Send question')+'</form>'+btn('dsInbox:'+(question?'open':'sent'),'View enquiries','text wide'))
}
async function deskSubmit(kind,id,fields={}){
 await deskRequest(kind,{id,...fields})
 if(kind==='stock'){
  await sync();render();deskInventory()
  return toast(offline?'Saved. Refresh to see updated stock.':'Quantity updated')
 }
 await deskInbox(kind==='answer'?'open':'sent')
 toast(kind==='ask'?'Question sent':kind==='answer'?'Reply sent':'Conversation removed')
}
function deskAction(a,id){
 switch(a){
 case 'dsInsights':return task(()=>deskLoad())
 case 'dsAttendance':return task(()=>deskLoad(id))
 case 'dsRange':return deskReportView(id)
 case 'dsLegacy':return creatorInsights()
 case 'dsInventory':return deskInventory(id)
 case 'dsStock':return deskStock(id)
 case 'dsSales':return deskSales(id)
 case 'dsAsk':return deskWrite(id)
 case 'dsReply':return deskWrite(deskQuestions[id].id,deskQuestions[id])
 case 'dsInbox':return task(()=>deskInbox(id))
 case 'dsOlder':return task(()=>deskInbox(...id.split('.')))
 case 'dsDelete':return confirmAction('Remove conversation?','This removes your question and the seller’s reply for both of you.','dsRemove:'+id,'Remove conversation')
 case 'dsRemove':return task(()=>deskSubmit('removeQuestion',id))
 }
}
