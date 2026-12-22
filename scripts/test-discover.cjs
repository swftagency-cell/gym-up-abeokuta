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
