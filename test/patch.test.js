import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createCreator,createQueue} from '../sdk.js'
import {setImmediate as tick} from 'node:timers/promises'

const env={GROQ_API_KEY:randomUUID(),MISTRAL_API_KEY:randomUUID(),REPLICATE_API_TOKEN:randomUUID(),STABILITY_API_KEY:randomUUID()}
const input={tool:'book',provider:'groq',brief:'first'}
const image={tool:'pixel',provider:'replicate',brief:'test'}
const reply=()=>Response.json({choices:[{message:{content:'ok'}}]})
const sse=data=>new Response(data,{headers:{'content-type':'text/event-stream'}})

test('invalid image presets never reserve budget',async t=>{
  const calls=t.mock.method(globalThis,'fetch',reply)
  const c=createCreator({env,limitUSD:1})
  for(const provider of ['stability','replicate'])
    await assert.rejects(c.generate({...image,provider,model:'wrong',estimateUSD:1}),{code:'input'})
  assert.equal(c.usage().requests,0)
  assert.equal(calls.mock.callCount(),0)
})
test('an empty remote ID cannot start a paid prediction',async t=>{
  const calls=t.mock.method(globalThis,'fetch',reply)
  await assert.rejects(createCreator({env}).generate(image,{remote:''}),{code:'input'})
  assert.equal(calls.mock.callCount(),0)
})
test('reject unknown fields before they can enter job history',t=>{
  t.mock.method(globalThis,'fetch',reply)
  const q=createQueue(createCreator({env}))
  assert.throws(()=>q.submit({...input,apiKey:randomUUID()}),{code:'input'})
  assert.equal(q.list().length,0)
})
test('reject an explicit blank model instead of charging for a default',async t=>{
  const calls=t.mock.method(globalThis,'fetch',reply)
  await assert.rejects(createCreator({env}).generate({...input,model:''}),{code:'input'})
  assert.equal(calls.mock.callCount(),0)
})
test('fallback sends only the original brief authorized by the caller',async t=>{
  const request={...input}
  let sent
  t.mock.method(globalThis,'fetch',async (url,o)=>{
    if(url.includes('groq.com'))return new Response('',{status:403})
    sent=JSON.parse(o.body).messages[0].content
    return reply()
  })
  await createCreator({env}).generate(request,{fallback:{provider:'mistral'},approveFallback(){request.brief='changed';return true}})
  assert(sent.endsWith('first'))
})
test('an aborted request cannot return success or start fallback',async t=>{
  const controller=new AbortController()
  const calls=t.mock.method(globalThis,'fetch',async()=>{controller.abort();return reply()})
  await assert.rejects(createCreator({env}).generate(input,{signal:controller.signal,fallback:{provider:'mistral'},approveFallback:()=>true}),{code:'cancelled'})
  assert.equal(calls.mock.callCount(),1)
})
test('queue retries cannot be double submitted',async t=>{
  const calls=t.mock.method(globalThis,'fetch',async()=>new Response('',{status:403}))
  const q=createQueue(createCreator({env}))
  const id=q.submit(input)
  await tick()
  const next=q.resume(id,true)
  assert.throws(()=>q.resume(id,true),{code:'busy'})
  await tick()
  assert.equal(q.read(next).state,'failed')
  assert.equal(calls.mock.callCount(),2)
})
test('remote terminal failure allows an explicitly approved fresh request',async t=>{
  let posts=0
  t.mock.method(globalThis,'fetch',async(url,o)=>{
    if(o.method==='POST'){posts++;return Response.json({id:'job'})}
    return Response.json({status:'failed'})
  })
  const q=createQueue(createCreator({env}))
  const id=q.submit(image)
  await tick()
  assert.equal(q.read(id).hasRemote,false)
  q.resume(id,true)
  await tick()
  assert.equal(posts,2)
})
test('parse SSE text blocks and terminal event at EOF',async t=>{
  t.mock.method(globalThis,'fetch',async()=>sse('data: {"choices":[{"delta":{"content":[{"type":"text","text":"ok"}]}}]}\r\n\r\ndata: [DONE]'))
  let text=''
  const result=await createCreator({env}).generate(input,{onDelta:s=>{text+=s}})
  assert.equal(result.text,'ok')
  assert.equal(text,'ok')
})
test('a failed provider response cannot masquerade as a completed draft',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({status:'failed',output_text:'unfinished'}))
  await assert.rejects(createCreator({env}).generate(input),{code:'failed'})
})
test('valid microdollar budgets do not lose a unit to floating point',async t=>{
  t.mock.method(globalThis,'fetch',reply)
  const c=createCreator({env,limitUSD:0.000249})
  await c.generate({...input,estimateUSD:0.000249})
  assert.equal(c.usage().reservedUSD,0.000249)
})
