import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createCreator} from '../sdk.js'

const env={OLLAMA_LOCAL:'1',GROQ_API_KEY:randomUUID(),MISTRAL_API_KEY:randomUUID()}
const input={tool:'book',provider:'groq',brief:'sample'}
const reply=()=>Response.json({choices:[{message:{content:'answer'},finish_reason:'stop'}]})
const sse=events=>new Response(events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join('')+'data: [DONE]\n\n',
  {headers:{'content-type':'text/event-stream'}})

test('loopback model discovery omits explicit cloud tags',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({data:[{id:'small:latest'},{id:'large:cloud'},{id:'large:80b-cloud'}]}))
  assert.deepEqual((await createCreator({env}).discover('ollama')).models,['small:latest'])
})
test('local mode blocks cloud tags even when typed manually',async t=>{
  const calls=t.mock.method(globalThis,'fetch',reply)
  const c=createCreator({env,limitUSD:0})
  for(const model of ['demo:cloud','demo:8b-cloud','demo-cloud:latest','demo:CLOUD'])
    await assert.rejects(c.generate({...input,provider:'ollama',model}),{code:'local'})
  assert.equal(calls.mock.callCount(),0)
  assert.equal(c.usage().requests,0)
  await c.generate({...input,provider:'ollama',model:'demo:8b'})
  assert.equal(calls.mock.callCount(),1)
})
test('one malformed catalog row does not hide valid models',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({data:[null,{name:123},{id:'chat'}]}))
  assert.deepEqual((await createCreator({env}).discover('groq')).models,['chat'])
})
test('a provider error in a catalog response cannot pass Test Connection',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({error:{message:'error'},data:[]}))
  await assert.rejects(createCreator({env}).testConnection('groq'),{code:'failed'})
})
test('filtered text is not a successful answer or an invitation to retry elsewhere',async t=>{
  const calls=t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{finish_reason:'content_filter',message:{content:'partial'}}]}))
  await assert.rejects(createCreator({env}).generate(input,{fallback:{provider:'mistral'},approveFallback:()=>true}),{code:'filtered'})
  assert.equal(calls.mock.callCount(),1)
})
test('stream finish errors and filters never complete a partial draft',async t=>{
  const result=[{choices:[{delta:{content:'partial'}}]}]
  let reason
  t.mock.method(globalThis,'fetch',async()=>sse([...result,{choices:[{finish_reason:reason}]}]))
  for(reason of ['error','content_filter']){
    await assert.rejects(createCreator({env}).generate(input,{onDelta(){}}),{code:reason==='error'?'failed':'filtered'})
  }
})
test('stream metadata cannot report failure as success',async t=>{
  t.mock.method(globalThis,'fetch',async()=>sse([{type:'response.output_text.delta',delta:'partial'},
    {type:'response.completed',response:{status:'incomplete'}}]))
  await assert.rejects(createCreator({env}).generate(input,{onDelta(){}}),{code:'failed'})
})
test('token ledger preserves a larger provider total including overhead',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:'answer'}}],
    usage:{prompt_tokens:2,completion_tokens:3,total_tokens:9}}))
  const c=createCreator({env})
  assert.equal((await c.generate(input)).usage.total,9)
  assert.equal(c.usage().total,9)
})
test('a custom abort reason is sanitized and classified as cancellation',async t=>{
  const controller=new AbortController()
  const calls=t.mock.method(globalThis,'fetch',reply)
  controller.abort(new Error('private data'))
  await assert.rejects(createCreator({env}).generate(input,{signal:controller.signal}),e=>e.code==='cancelled'&&!e.message.includes('private data'))
  assert.equal(calls.mock.callCount(),0)
})
test('remote terminal errors stay terminal when the provider includes error details',async t=>{
  const client=createCreator({env:{REPLICATE_API_TOKEN:randomUUID()}})
  const calls=t.mock.method(globalThis,'fetch',async()=>Response.json({status:'failed',error:'private detail'}))
  await assert.rejects(client.generate({provider:'replicate',tool:'pixel',brief:'sample'},{remote:'job'}),
    e=>e.code==='terminal'&&!e.message.includes('private detail'))
  assert.equal(calls.mock.callCount(),1)
})
test('a known remote Ollama alias cannot be reentered by hand',async t=>{
  const client=createCreator({env})
  const calls=t.mock.method(globalThis,'fetch',async()=>Response.json({data:[{id:'alias',remote_host:'https://example.org'}]}))
  assert.deepEqual((await client.discover('ollama')).models,[])
  await assert.rejects(client.generate({...input,provider:'ollama',model:'alias'}),{code:'local'})
  assert.equal(calls.mock.callCount(),1)
})
