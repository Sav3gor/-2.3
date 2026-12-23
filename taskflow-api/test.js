import assert from 'node:assert/strict'
import worker from './src/index.js'
import * as api from '../my-app/src/services/taskflowApi.js'
const base = process.env.API_URL || 'http://localhost:8787'
const send = process.env.API_URL ? fetch : req => worker.fetch(req)
const origin = 'http://localhost:5173'
const post = '/tasks/validate'
const cases = [
 ['/health',200,{status:'ok'}], ['/tasks',200,{total:3}],
 ['/tasks?status=done',200,{total:1}], ['/tasks?q=kanban',200,{total:1}],
 ['/tasks/1',200,{data:{id:1}}], ['/tasks/999',404,{error:'Not Found'}],
 ['/tasks?status=invalid',422,'status'],
 [post,200,{valid:true,normalized:{title:'REST',status:'todo',priority:'medium'}},{title:' REST '}],
 [post,422,'title',{title:' '}], [post,400,{error:'Bad Request'},'{'],
 ['/tasks',405,{error:'Method Not Allowed'},null,'DELETE'],
 [post,204,{},null,'OPTIONS'],
 ['/tasks?priority=high',200,{total:1}], ['/tasks?priority=x',422,'priority'],
 ['/tasks?limit=1&offset=1',200,{total:3,data:[{id:2}]}],
 ['/tasks?limit=-1',422,'limit'], ['/tasks?offset=1.5',422,'offset'],
 ['/stats',200,{total:3,todo:1,progress:1,done:1}], ['/missing',404,{error:'Not Found'}],
 [post,422,'title',{title:'a'.repeat(121)}],
 [post,422,'description',{title:'a',description:'b'.repeat(501)}],
 [post,422,'status',{title:'a',status:'x'}], [post,422,'priority',{title:'a',priority:'x'}],
 [post,200,{valid:true},{title:'a'.repeat(120),description:'b'.repeat(500)}],
 [post,400,{error:'Bad Request'},[]],
 [post,403,{},null,'OPTIONS','https://example.org']
]
for (const [i,[path,code,expected,input,method=input?'POST':'GET',Origin=origin]] of cases.entries()) {
 const headers = {Origin}
 if (input) headers['Content-Type']='application/json'
 if (method==='OPTIONS') Object.assign(headers,{'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type'})
 const body = input ? typeof input==='string'?input:JSON.stringify(input) : undefined
 const r = await send(new Request(base+'/api'+path,{method,headers,body}))
 assert.equal(r.status,code,path)
 assert.equal(r.headers.get('Access-Control-Allow-Origin'),code===403?null:origin)
 if (code===204) assert.match(r.headers.get('Access-Control-Allow-Methods'),/POST/)
 const data = code===204||code===403 ? {} : await r.json()
 if (typeof expected==='string') assert.ok(data.fields[expected])
 else assert.partialDeepStrictEqual(data,expected)
 console.log(String(i+1).padStart(2,'0'),method,'/api'+path,'->',r.status)
 if (i<5 || i===7 || i===8 || i===17) {
  if(body) console.log(body)
  console.log(JSON.stringify(data,null,2))
 }
 if(code===204) for(const [k,v] of r.headers) if(k.startsWith('access')) console.log(k,v)
}
globalThis.fetch=(url,options)=>send(new Request(url.replace('http://localhost:8787',base),options))
assert.equal((await api.getHealth()).status,'ok')
assert.equal((await api.getTask(1)).data.id,1)
assert.equal((await api.getTasks({search:'KANBAN',priority:'high',limit:1,offset:0})).data[0].id,2)
assert.equal((await api.validateTask({title:'Test'})).valid,true)
await assert.rejects(api.validateTask({title:''}),e=>e.status===422 && !!e.details.fields.title)
assert.equal((await api.getStats()).total,3)
globalThis.fetch=(_,opts)=>new Promise((resolve,reject)=>opts.signal.onabort=()=>reject(opts.signal.reason))
await assert.rejects(api.apiRequest('/api/health',{timeout:5}),/Перевищено/)
console.log('PASS: 26 cases + client and timeout checks')
