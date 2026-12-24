import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createCreator,createQueue,estimate} from '../sdk.js'
import {registry} from '../registry.js'
import {studio} from '../studio.js'
const env=Object.fromEntries(Object.entries(registry).map(([p,[k]])=>[k,p==='ollama'?'1':randomUUID()]))
const input={tool:'book',provider:'groq',brief:'test'}
const success=()=>Response.json({choices:[{message:{content:'done'}}],usage:{prompt_tokens:2,completion_tokens:4}})
for(const [provider,[name,base]] of Object.entries(registry)){
  test(provider+' uses only its own credential and fixed origin',async t=>{
    const requests=[]
    t.mock.method(globalThis,'fetch',async(url,o)=>{
      requests.push([url,o])
      if(['stability','replicate'].includes(provider))return Response.json({id:'account'})
      if(o.method==='GET')return Response.json({data:[{id:'one'},{id:'../unsafe'},{id:'one'}]})
      return success()
    })
    const c=createCreator({env})
    const r=await c.testConnection(provider)
    if(r.source==='catalog')assert.deepEqual(r.models,['one'])
    if(['groq','deepseek','mistral','openrouter','ollama','together','pollinations'].includes(provider)){
      assert.equal((await c.generate({...input,provider})).text,'done')
      assert.equal(c.usage().total,6)
    }
    for(const [url,o] of requests){
      assert(url.startsWith(base+'/'))
      assert.equal(o.redirect,'error')
      for(const [k,key] of Object.entries(env)){
        if(['OLLAMA_LOCAL','POLLINATIONS_FREE'].includes(k))continue
        assert(!url.includes(key)&&!String(o.body).includes(key))
        assert.equal(JSON.stringify(o.headers).includes(key),name===k)
      }
    }
  })
}
test('transient reads retry once on recovery, paid writes never replay',async t=>{
  let n=0
  t.mock.method(globalThis,'fetch',async()=>++n===2?Response.json({data:[]}):new Response('',{status:503}))
  const c=createCreator({env})
  await c.discover('groq')
  await assert.rejects(c.generate(input))
  assert.equal(n,3)
})
test('fallback needs fresh explicit consent and separate allowance',async t=>{
  let calls=0
  t.mock.method(globalThis,'fetch',async url=>{calls++;return url.includes('mistral.ai')?success():new Response('',{status:403})})
  const c=createCreator({env,limitUSD:0.03})
  const q={...input,estimateUSD:0.01}
  const fallback={provider:'mistral',estimateUSD:0.01}
  await assert.rejects(c.generate(q,{fallback}))
  assert.equal(calls,1)
  await c.generate(q,{fallback,approveFallback:({to})=>to==='mistral'})
  assert.equal(c.usage().reservedUSD,0.03)
  await assert.rejects(c.generate(q),{code:'limit'})
  await assert.rejects(c.generate(input),{code:'limit'})
  assert.equal(calls,3)
  assert.equal(estimate('abcd',{inputPerMillion:2,outputPerMillion:1,outputTokens:8}),0.00001)
})
test('stream fragments, token accounting and split credential rejection',async t=>{
  const chunks=[]
  let pieces=['ok',' yes']
  t.mock.method(globalThis,'fetch',async()=>new Response(pieces.map(content=>'data: '+JSON.stringify({choices:[{delta:{content}}]})+'\n\n').join('')+'data: {"usage":{"prompt_tokens":1,"completion_tokens":2}}\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}}))
  const c=createCreator({env}),opts={onDelta:s=>chunks.push(s)}
  assert.equal((await c.generate(input,opts)).usage.total,3)
  assert.equal(chunks.join(''),'ok yes')
  pieces=[env.OPENAI_API_KEY.slice(0,10),env.OPENAI_API_KEY.slice(10)]
  await assert.rejects(c.generate(input,opts))
  assert.equal(chunks.join(''),'ok yes')
})
test('media headers and binary validation',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(url.includes('elevenlabs')?'ID3x':Buffer.from('89504e470d0a1a0a','hex')))
  const c=createCreator({env})
  for(const [provider,tool,type] of [['stability','pixel','image'],['elevenlabs','speech','audio']]){
    assert.equal((await c.generate({...input,provider,tool})).type,type)
  }
})
test('queue cancellation, history and remote resume without second POST',async t=>{
  let submitted=0,reads=0
  t.mock.method(globalThis,'fetch',async(url,o)=>{
    if(o.method==='POST'){submitted++;return Response.json({id:'remote'})}
    return ++reads===1?new Response('',{status:403}):Response.json({status:'succeeded',output:['https://example.org/i']})
  })
  const q=createQueue(createCreator({env}))
  const first=q.submit({...input,provider:'replicate',tool:'pixel'})
  const second=q.submit(input)
  q.cancel(second)
  await wait(20)
  assert.equal(q.read(second).state,'cancelled')
  assert.equal(q.read(first).state,'failed')
  assert.throws(()=>q.resume(first,false))
  const next=q.resume(first,true)
  await wait(20)
  assert.equal(q.read(next).result.type,'image')
  assert.equal(submitted,1)
  q.clear()
  assert.equal(q.list().length,0)
})
test('draft isolation and origin checks on loopback',async t=>{
  const server=studio(createCreator({env}))
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const origin='http://127.0.0.1:'+server.address().port
  const post=(path,body={},source=origin)=>fetch(origin+'/'+path,{method:'POST',headers:{origin:source,'x-studio':'1','content-type':'application/json'},body:JSON.stringify(body)})
  assert.equal((await post('draft',input,'https://example.org')).status,403)
  assert.equal((await post('draft',{...input,brief:env.XAI_API_KEY})).status,400)
  await post('draft',input)
  assert.deepEqual(await (await post('drafts')).json(),{book:'test'})
  await post('clear')
  assert.deepEqual(await (await post('drafts')).json(),{})
})
test('standalone demo contains a valid offline script',()=>{
  execFileSync(process.execPath,['preview.js'])
  const script=readFileSync('dist/index.html','utf8').match(/<script type="module">([\s\S]+?)<\/script>/)[1]
  assert.doesNotMatch(script,/fetch\s*\(/)
  execFileSync(process.execPath,['--input-type=module','--check'],{input:script})
})
