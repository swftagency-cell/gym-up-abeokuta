// Run with node scripts/test-discover.cjs. Uses only synthetic profiles and posts.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict')
const day=86400000,now=Date.now()
const profile={experience:'Beginner',focus:'Build strength'}
const posts=[
 {owner:'Jo',id:'1',audience:'Competitive',body:'Technique',created:now},
 {owner:'Lara',id:'2',audience:'Beginner',body:'Technique',created:now-day},
 {owner:'Dee',id:'3',audience:'Everyone',body:'Walk',created:now-2*day,progress:{kind:'week'}}
]
const actions={bookmark:['3'],follow:['Jo']}
const ctx=vm.createContext({state:{workouts:[]},prefs:()=>profile,visiblePosts:()=>posts,member:()=>({}),own:()=>false,
 linked:(kind,id)=>actions[kind]?.includes(id),feed:'For you'})
vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../chatgpt-ui/discover.js'),'utf8'),ctx)
const order=()=>ctx.discoverPosts().map(p=>p.id).join()
assert.equal(order(),'1,2,3')
actions.follow=[]
assert.equal(order(),'2,1,3')
profile.experience='Competitive'
assert.equal(order(),'1,2,3')
ctx.feed='Following'
assert.equal(order(),'')
actions.follow=['Lara']
assert.equal(order(),'2')
ctx.feed='Saved'
assert.equal(order(),'3')
ctx.feed='Latest'
assert.equal(order(),'1,2,3')
ctx.feed='Progress'
assert.equal(order(),'3')
for(const [i,n] of [0,3,10,25,50,100,200,365].entries()){
 ctx.state.workouts=Array.from({length:n},(_,d)=>({day:String(d)}))
 if(n)ctx.state.workouts.push({day:'0'})
 assert.equal(vm.runInContext('currentRank()',ctx),i+1)
}
console.log('Experience, following, feed filters and all eight training badges passed')

const counts=[]
Object.assign(ctx,{window:{addEventListener(){}},scope:'sample',hub:{signed:true},offline:false,appReady:true,page:'Workouts',
 androidPort:null,bridge:()=>false,localRead:()=>false,controlHeaders:()=>({}),fetch:async(url,options)=>counts.push(JSON.parse(options.body))})
for(const file of ['desk','beta'])vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../chatgpt-ui/'+file+'.js'),'utf8'),ctx)
const range=vm.runInContext("deskRange('2027-01-01',14)",ctx)
assert.equal(range[0],'2026-12-19')
assert.equal(range.at(-1),'2027-01-01')
const events=[{subject:'profile',day:range[3],total:'4'},{subject:'other',day:range[3],total:'20'}]
assert.equal(ctx.deskSeries({events},range,'profile').join(),ctx.deskSeries({days:{[range[3]]:4}},range).join())
ctx.betaPage()
assert.equal(counts.length,0)
ctx.localRead=()=>true
ctx.betaPage()
ctx.betaPage()
ctx.betaSignal('arbitrary message')
ctx.offline=true
ctx.betaSignal('media')
assert.deepEqual(counts.map(c=>c.metric),['ready','train'])
assert.deepEqual(Object.keys(counts[0]).sort(),['intent','metric','op','platform'])
console.log('Analytics dates, sparse charts, opt-in, event limits and offline suppression passed')
