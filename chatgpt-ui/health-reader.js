// A dedicated worker reads export.xml in bounded chunks. No network access.
'use strict'
const view=async(blob,start,n)=>new DataView(await blob.slice(start,start+n).arrayBuffer())
const requireOk=(condition,msg='Could not read this archive. Unzip it in Files and select export.xml.')=>{if(!condition)throw Error(msg)}
const crcTable=Uint32Array.from({length:256},(_,i)=>{let n=i;for(let j=0;j<8;j++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0})
async function dataStream(file){
 if(file.name.toLowerCase().endsWith('.xml'))return {stream:file.stream(),size:file.size}
 const n=Math.min(file.size,65557),tail=await view(file,file.size-n,n)
 let at=n-22
 while(at>=0&&tail.getUint32(at,true)!==0x06054b50)at--
 requireOk(at>=0)
 const count=tail.getUint16(at+10,true),len=tail.getUint32(at+12,true),offset=tail.getUint32(at+16,true)
 requireOk(len<32*1024*1024&&offset+len<=file.size&&count<65535)
 const index=await view(file,offset,len)
 let pos=0
 for(let i=0;i<count;i++){
 requireOk(pos+46<=len&&index.getUint32(pos,true)===0x02014b50)
 const nameLength=index.getUint16(pos+28,true),name=new TextDecoder().decode(new Uint8Array(index.buffer,pos+46,nameLength))
 if(/(^|\/)export\.xml$/i.test(name)){
 const dataPos=index.getUint32(pos+42,true),method=index.getUint16(pos+10,true),compressed=index.getUint32(pos+20,true),size=index.getUint32(pos+24,true),crc=index.getUint32(pos+16,true)
 const local=await view(file,dataPos,30)
 requireOk(local.getUint32(0,true)===0x04034b50&&[0,8].includes(method))
 const start=dataPos+30+local.getUint16(26,true)+local.getUint16(28,true)
 requireOk(start+compressed<=file.size&&size!==0xffffffff)
 let stream=file.slice(start,start+compressed).stream()
 if(method===8){try{stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))}catch{requireOk(false)}}
 return {stream,size,crc}
 }
 pos+=46+nameLength+index.getUint16(pos+30,true)+index.getUint16(pos+32,true)
 }
 throw Error('The ZIP has no export.xml. Select the original Apple Health export or the unzipped XML file.')
}
const types={
 HeartRate:['heart',{'count/min':1,bpm:1}],
 StepCount:['steps',{count:1}],
 ActiveEnergyBurned:['active',{kcal:1,kJ:1/4.184,Cal:1,cal:.001}],
 DistanceWalkingRunning:['distance',{km:1,mi:1.609344,m:.001}],
 AppleExerciseTime:['exercise',{min:1,s:1/60,hr:60}],
 BodyMass:['weight',{kg:1,lb:.45359237,g:.001,st:6.35029318}]
}
async function parse({file,from,to}){
 const {stream,size,crc}=await dataStream(file)
 requireOk(size>0&&size<=3000000000,'Use a non-empty export.xml file under 3 GB.')
 const reader=stream.getReader(),decoder=new TextDecoder(),totals=new Map()
 let partial='',bytes=0,current=0,hash=-1,start=false,end=false,previous=''
 const sleeps=[],workouts=new Set()
 const stampMs=s=>Date.parse(s?.replace(' ','T').replace(/ ([+-]\d\d)(\d\d)$/,'$1:$2'))
 function processTag(tag){
 const attrs=Object.create(null)
 for(const m of tag.matchAll(/(\w+)\s*=\s*"([^"]*)"/g))attrs[m[1]]=m[2]
 if(attrs.type==='HKCategoryTypeIdentifierSleepAnalysis'||tag.startsWith('<Workout ')){
  const a=stampMs(attrs.startDate),b=stampMs(attrs.endDate)
  if(!(b>a)||b-a>86400000)return
  if(attrs.type==='HKCategoryTypeIdentifierSleepAnalysis'){
   if(!/^HKCategoryValueSleepAnalysisAsleep(Unspecified|Core|Deep|REM)?$/.test(attrs.value))return
   const day=attrs.endDate.slice(0,10)
   if(day>=from&&day<=to)sleeps.push({a,b,day})
  }else{
   const day=attrs.startDate.slice(0,10),id=a+'-'+b
   if(day<from||day>to||workouts.has(id))return
   workouts.add(id)
   if(!totals.has(day))totals.set(day,{})
   const row=totals.get(day)
   row.sessions=(row.sessions||0)+1
  }
  return
 }
 const type=types[attrs.type?.replace(/^HKQuantityTypeIdentifier/,'')]
 if(!Array.isArray(type))return
 const day=attrs.startDate?.slice(0,10)
 if(!day||day<from||day>to||!/^\d{4}-\d\d-\d\d$/.test(day))return
 const [metric,units]=type,v=Number(attrs.value)*units[attrs.unit]
 if(!Number.isFinite(v)||v<0||v>1e7||(metric==='weight'&&v<=0))return
 const source=attrs.sourceName||'unknown',stamp=[day,source,metric,attrs.startDate,attrs.endDate,attrs.value].join('|')
 if(previous===stamp)return
 previous=stamp
 if(!totals.has(day))totals.set(day,{})
 const entry=totals.get(day)
 if(metric==='heart'){
  const h=entry.heart??={total:0,n:0}
  h.total+=v;h.n++;return
 }
 if(metric==='weight'){if(!entry.weight||attrs.startDate>entry.weight.time)entry.weight={v,time:attrs.startDate};return}
 const perSource=entry[metric]??=new Map()
 perSource.set(source,(perSource.get(source)||0)+v)
 }
 for(;;){
 const packet=await reader.read()
 if(packet.done)break
 const block=packet.value;bytes+=block.length;requireOk(bytes<=size)
 if(crc!==undefined)for(let i=0;i<block.length;i++)hash=(hash>>>8)^crcTable[(hash^block[i])&255]
 const text=partial+decoder.decode(block,{stream:true})
 if(!start&&/<HealthData(?:\s|>)/.test(text))start=true
 if(text.includes('</HealthData>'))end=true
 let cursor=0
 const tags=/<(?:Record|Workout)\s/g
 while(true){
 tags.lastIndex=cursor
 const i=tags.exec(text)?.index??-1
 if(i<0){partial=text.slice(Math.max(cursor,text.length-32));break}
 const j=text.indexOf('>',i+8)
 if(j<0){partial=text.slice(i);requireOk(partial.length<1048576,'Invalid XML record.');break}
 const tag=text.slice(i,j)
 if(tag.includes('HKQuantityTypeIdentifier')||tag.includes('HKCategoryTypeIdentifierSleepAnalysis')||tag.startsWith('<Workout '))processTag(tag)
 cursor=j+1
 }
 let pct=Math.floor(bytes/size*100)
 if(pct>current){current=pct;postMessage({pct})}
 }
 requireOk(bytes===size&&(crc===undefined||((hash^-1)>>>0)===crc),'Incomplete or damaged export. Try exporting again.')
 requireOk(start&&end,'Select an Apple Health export.xml or export.zip file.')
 // Join adjacent sleep stages into episodes and count overlapping device readings once.
 let episode
 const addSleep=()=>{
  if(!episode)return
  if(!totals.has(episode.day))totals.set(episode.day,{})
  const row=totals.get(episode.day)
  row.sleep=(row.sleep||0)+episode.ms
 }
 for(const s of sleeps.sort((x,y)=>x.a-y.a)){
  if(!episode||s.a-episode.b>3600000){addSleep();episode={...s,ms:s.b-s.a}}
  else if(s.b>episode.b){
   episode.ms+=s.b-Math.max(episode.b,s.a);episode.b=s.b;episode.day=s.day
  }
 }
 addSleep()
 const days={}
 let multiple=false
 for(const [day,entry] of totals){
 const row=days[day]={}
 for(const [k,v] of Object.entries(entry)){
 if(k==='sleep'){row[k]=Math.round(v/60000);continue}
 if(k==='heart'){row[k]=Math.round(v.total/v.n);continue}
 if(k==='sessions'){row[k]=v;continue}
 if(k==='weight'){row[k]=Math.round(v.v*100)/100;continue}
 if(v.size>1)multiple=true
 const max=Math.max(...v.values())
 row[k]=k==='distance'?Math.round(max*100)/100:Math.round(max)
 }
 }
 requireOk(Object.keys(days).length,'No supported measurements in the last 90 days. Try a newer export.')
 postMessage({days,multiple})
}
self.onmessage=e=>parse(e.data).catch(err=>postMessage({error:err.message||'Invalid export. Please try again.'}))

