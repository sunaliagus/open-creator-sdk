import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {setImmediate as tick} from 'node:timers/promises'
import {createCreator,createQueue,estimate} from '../sdk.js'
import {studio} from '../studio.js'
import {once} from 'node:events'

const env={GROQ_API_KEY:randomUUID(),MISTRAL_API_KEY:randomUUID(),REPLICATE_API_TOKEN:randomUUID()}
const input={provider:'groq',tool:'rank',brief:'one'}
const ok=()=>Response.json({choices:[{message:{content:'ok'}}]})
const event=content=>'data: '+JSON.stringify({choices:[{delta:{content}}]})+'\n\n'
const stream=body=>new Response(body,{headers:{'content-type':'text/event-stream'}})
const fallback={fallback:{provider:'mistral'},approveFallback:()=>true}

test('a successful retry closes the original retry action',async t=>{
  let n=0
  t.mock.method(globalThis,'fetch',async()=>n++?ok():new Response('',{status:403}))
  const q=createQueue(createCreator({env}))
  const id=q.submit(input)
  await tick()
  const next=q.resume(id,true)
  await tick()
  assert.equal(q.read(next).state,'done')
  assert.throws(()=>q.resume(id,true),{code:'input'})
  assert.equal(q.read(id).canResume,false)
  assert.equal(n,2)
})
test('older history cannot fork a new paid retry chain',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('',{status:403}))
  const q=createQueue(createCreator({env}))
  const first=q.submit(input)
  await tick()
  const second=q.resume(first,true)
  await tick()
  q.resume(second,true)
  assert.throws(()=>q.resume(first,true),{code:'input'})
})
test('partial stream failure never concatenates two providers',async t=>{
  let text=''
  const calls=t.mock.method(globalThis,'fetch',async url=>url.includes('groq.com')?
    stream(event('start')+'data: {"error":{}}\n'):stream(event('other')+'data: [DONE]\n'))
  await assert.rejects(createCreator({env}).generate(input,{...fallback,onDelta:s=>text+=s}),{code:'failed'})
  assert.equal(text,'start')
  assert.equal(calls.mock.callCount(),1)
})
test('cancellation stops already-buffered streaming events',async t=>{
  const controller=new AbortController()
  t.mock.method(globalThis,'fetch',async()=>stream(event('first')+event('second')+'data: [DONE]\n'))
  let text=''
  await assert.rejects(createCreator({env}).generate(input,{signal:controller.signal,onDelta:s=>{text+=s;controller.abort()}}),{code:'cancelled'})
  assert.equal(text,'first')
})
test('the terminal SSE marker stops subsequent events',async t=>{
  t.mock.method(globalThis,'fetch',async()=>stream(event('first')+'data: [DONE]\n\n'+event('trailing')))
  const result=await createCreator({env}).generate(input,{onDelta(){}})
  assert.equal(result.text,'first')
})
test('a key containing JSON escapes cannot be saved in job history',t=>{
  t.mock.method(globalThis,'fetch',ok)
  const key=randomUUID()+'\\'+randomUUID()
  const q=createQueue(createCreator({env:{...env,MISTRAL_API_KEY:key}}))
  assert.throws(()=>q.submit({...input,brief:key}),{code:'input'})
  assert.equal(q.list().length,0)
})
test('invalid callback options fail before billing',async t=>{
  const fn=t.mock.method(globalThis,'fetch',ok)
  const c=createCreator({env})
  for(const name of ['onDelta','onJob','approveFallback'])
    await assert.rejects(c.generate(input,{[name]:true}),{code:'input'})
  assert.equal(fn.mock.callCount(),0)
  assert.equal(c.usage().requests,0)
})
test('reject cost overflow',()=>{
  assert.throws(()=>estimate('example',{inputPerMillion:Number.MAX_VALUE,outputPerMillion:1}),{code:'input'})
})
test('session cap configured at startup cannot be disabled from Studio',async t=>{
  const client=createCreator({env,limitUSD:0.1})
  const server=studio(client).listen(0,'127.0.0.1')
  t.after(()=>server.close())
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  const change=amount=>fetch(origin+'/limit',{method:'POST',headers:{origin,'content-type':'application/json','x-studio':'1'},body:JSON.stringify({amount})})
  assert.equal((await change(0.03)).status,200)
  assert.equal((await change(0.2)).status,400)
  assert.equal((await change(null)).status,400)
  assert.equal(client.usage().limitUSD,0.03)
  assert.equal((await change(0.1)).status,200)
})
test('async delta failures are caught and never trigger another submission',async t=>{
  const calls=t.mock.method(globalThis,'fetch',async()=>stream(event('first')+'data: [DONE]\n'))
  const onDelta=async()=>{await tick();throw Error('callback failed')}
  await assert.rejects(createCreator({env}).generate(input,{...fallback,onDelta}),{code:'failed'})
  assert.equal(calls.mock.callCount(),1)
})
test('an accepted prediction cannot start fallback after a polling failure',async t=>{
  const calls=t.mock.method(globalThis,'fetch',async(url,o)=>o.method==='POST'?Response.json({id:'job'}):new Response('',{status:403}))
  const approval=t.mock.fn(()=>true)
  await assert.rejects(createCreator({env}).generate({tool:'pixel',provider:'replicate',brief:'test'},
    {fallback:{provider:'stability'},approveFallback:approval}),{code:'denied'})
  assert.equal(approval.mock.callCount(),0)
  assert.equal(calls.mock.callCount(),2)
})
test('job callback must finish before polling and cannot leak its error',async t=>{
  const calls=t.mock.method(globalThis,'fetch',async()=>Response.json({id:'job'}))
  await assert.rejects(createCreator({env}).generate({tool:'pixel',provider:'replicate',brief:'test'},
    {onJob:async()=>{await tick();throw Error('private details')}}),e=>e.code==='failed'&&!e.message.includes('private details'))
  assert.equal(calls.mock.callCount(),1)
})
