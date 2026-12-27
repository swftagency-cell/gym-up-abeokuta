// Synthetic records only. Run with node scripts/test-health.cjs.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict')
const src=name=>fs.readFileSync(path.join(__dirname,'../chatgpt-ui',name+'.js'),'utf8')
const replies=[]
const ctx=vm.createContext({self:{},postMessage:m=>replies.push(m),TextDecoder,DecompressionStream})
vm.runInContext(src('health-reader'),ctx)
const file=(content)=>Object.assign(new Blob([content]),{name:'export.xml'})
const parse=async content=>{
 replies.length=0
 await ctx.self.onmessage({data:{from:'2026-05-01',to:'2026-05-10',file:file(content)}})
 return replies.at(-1)
}
;(async()=>{
 const workout='<Workout startDate="2026-05-10 05:00:00 +0100" endDate="2026-05-10 05:40:00 +0100"/>'
 const result=await parse(`<HealthData>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" value="HKCategoryValueSleepAnalysisInBed" startDate="2026-05-09 21:00:00 +0100" endDate="2026-05-10 08:00:00 +0100"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" value="HKCategoryValueSleepAnalysisAsleepCore" startDate="2026-05-09 23:00:00 +0100" endDate="2026-05-10 02:00:00 +0100"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" value="HKCategoryValueSleepAnalysisAsleepDeep" startDate="2026-05-10 01:00:00 +0100" endDate="2026-05-10 04:00:00 +0100"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" value="HKCategoryValueSleepAnalysisAwake" startDate="2026-05-10 04:00:00 +0100" endDate="2026-05-10 04:15:00 +0100"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" value="HKCategoryValueSleepAnalysisAsleepREM" startDate="2026-05-10 04:15:00 +0100" endDate="2026-05-10 06:00:00 +0100"/>
 <Record type="HKQuantityTypeIdentifierHeartRate" unit="count/min" value="72" startDate="2026-05-10 09:00:00 +0100"/>
 <Record type="HKQuantityTypeIdentifierHeartRate" unit="count/min" value="80" startDate="2026-05-10 10:00:00 +0100"/>
 <Record type="HKQuantityTypeIdentifierHeartRate" unit="count/min" value="91" startDate="2025-10-10 10:00:00 +0100"/>
 ${workout}${workout}</HealthData>`)
 assert.deepEqual({...result.days['2026-05-10']},{sleep:405,heart:76,sessions:1})
 assert.equal(Object.keys(result.days).length,1)
 assert((await parse('<HealthData></HealthData>')).error)
 assert((await parse('bad')).error)
 const state={workouts:[],options:{},health:{days:{}}},key=(d=0)=>'2026-05-'+String(20+d).padStart(2,'0')
 const model=vm.createContext({state,key,healthData:()=>state.health})
 vm.runInContext(src('mobile').split('let mobileLock')[0],model)
 vm.runInContext(src('coach').split('function coachProgress')[0],model)
 vm.runInContext(src('recovery').split('let androidPort')[0],model)
 const r=()=>model.readiness()
 assert.equal(r().has,false)
 state.health.days[key()]={sleep:300,heart:73}
 for(let i=-3;i<0;i++)state.health.days[key(i)]={sleep:450}
 assert.equal(r().pace,'Steady')
 state.options.healthCoach=true
 assert.equal(r().pace,'Light')
 assert.equal(r().usual,450)
 delete state.health.days[key()]
 assert.equal(r().pace,'Steady')
 state.health.days[key()]={sessions:1}
 assert.equal(r().pace,'Light')
 assert.equal(r().current,0)
 state.workouts=[{day:key(),mins:35,category:'Strength'}]
 assert.equal(r().current,35)
 assert.equal(r().pace,'Recovery')
 state.options.healthCoach=false
 state.workouts=[{day:key(-9),mins:45},{day:key(-3),mins:110}]
 assert.equal(r().pace,'Light')
 assert.equal(r().before,45)
 state.checkIn={day:key(),sore:1,region:'Upper body',energy:2,sleep:2,stress:1,drive:1}
 assert.equal(r().area,'Lower body')
 state.checkIn.sore=0
 assert.equal(r().pace,'Recovery')
 assert.equal(r().area,null)
 console.log('Health imports, overnight overlap, missing data, opt-in, effort and regional suggestions passed')
})().catch(e=>{console.error(e);process.exitCode=1})
