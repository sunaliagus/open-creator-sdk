import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createCreator} from '../sdk.js'
import {studio} from '../studio.js'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
const key=randomUUID()
const env=Object.fromEntries(['OPENAI','ANTHROPIC','GEMINI','XAI'].map(n=>[n+'_API_KEY',key]))
const creator=createCreator({env})
const base={tool:'rank',provider:'openai',brief:'A guide to local trails'}
const answer={output:[{content:[{type:'output_text',text:'Hello'}]}]}
const cases={
  openai:['api.openai.com','Authorization',answer],
  claude:['api.anthropic.com','x-api-key',{content:[{type:'text',text:'Hello'}]}],
  gemini:['generativelanguage.googleapis.com','x-goog-api-key',{steps:[{type:'model_output',content:[{type:'text',text:'Hello'}]}]}],
  grok:['api.grok.com','Authorization',answer]
}
for(const [provider,[host,header,body]] of Object.entries(cases)){
  test(provider+' sends authentication only in headers',async t=>{
    let seen
    t.mock.method(globalThis,'fetch',async(url,opt)=>{seen={url,opt};return Response.json(body)})
    const result=await creator.generate({...base,provider})
    assert.equal(result.text,'Hello')
    assert.equal(new URL(seen.url).hostname,host)
    assert.ok(seen.opt.headers[header].includes(key))
    assert.ok(!(seen.url+seen.opt.body).includes(key))
    assert.equal(seen.opt.redirect,'error')
  })
}
for(const tool of ['story','lyric','affiliate','book']){
  test(tool+' produces a text response',async t=>{
    t.mock.method(globalThis,'fetch',async()=>Response.json(answer))
    assert.deepEqual(await creator.generate({...base,tool}),{type:'text',text:'Hello'})
  })
}
for(const status of [400,401,403,429,500]){
  test('provider error '+status+' omits credentials',async t=>{
    t.mock.method(globalThis,'fetch',async()=>new Response(key,{status}))
    await assert.rejects(creator.generate(base),e=>!e.stack.includes(key)&&!e.cause)
  })
}
test('transport errors do not leak upstream messages',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{throw Error(key)})
  await assert.rejects(creator.generate(base),e=>!e.stack.includes(key))
})
test('provider echo is rejected',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({output_text:key}))
  await assert.rejects(creator.generate(base),{code:'failed'})
})
test('no configuration never calls a provider',async t=>{
  const fn=t.mock.method(globalThis,'fetch',async()=>{})
  await assert.rejects(createCreator({env:{}}).generate(base),{code:'key'})
  assert.equal(fn.mock.callCount(),0)
})
for(const fields of [{provider:'__proto__'},{tool:'constructor'},{brief:key},{brief:' '},{brief:'x'.repeat(6001)},{model:'https://example.org'},{tool:'reel'},{tool:'pixel',provider:'claude'}]){
  test('rejects invalid '+Object.keys(fields).join('/'),async t=>{
    const fn=t.mock.method(globalThis,'fetch',async()=>{})
    await assert.rejects(creator.generate({...base,...fields}),{code:'input'})
    assert.equal(fn.mock.callCount(),0)
  })
}
test('base64 image response',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({data:[{b64_json:'iVBORw0KGgo='}]}))
  assert.match((await creator.generate({...base,tool:'pixel'})).url,/^data:image\/png/)
})
test('remote image requires HTTPS',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({data:[{url:'javascript:alert(1)'}]}))
  await assert.rejects(creator.generate({...base,tool:'pixel',provider:'grok'}))
})
test('polls the same host for video status',async t=>{
  const seen=[]
  t.mock.method(globalThis,'fetch',async url=>{
    seen.push(url)
    return Response.json(seen.length===1?{request_id:'job-1'}:{status:'done',video:{url:'https://example.org/demo.mp4'}})
  })
  assert.equal((await creator.generate({...base,tool:'reel',provider:'grok'})).type,'video')
  assert.deepEqual(seen,['https://api.grok.com/v1/videos/generations','https://api.grok.com/v1/videos/job-1'])
})
test('config and browser assets are free of secrets',async t=>{
  const server=studio(creator).listen(0,'127.0.0.1')
  t.after(()=>server.close())
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  for(const path of ['/','/config','/app.js','/style.css']){
    const r=await fetch(origin+path)
    assert.equal(r.status,200)
    const text=await r.text()
    assert.ok(!text.includes(key))
    assert.equal(r.headers.get('cache-control'),'no-store')
  }
  for(const path of ['/.env','/studio.js','/sdk.js','/config?secret=x'])assert.equal((await fetch(origin+path)).status,404)
  const send=(site,obj)=>fetch(origin+'/generate',{method:'POST',headers:{origin:site,'X-Studio':'1','Content-Type':'application/json'},body:JSON.stringify(obj)})
  assert.equal((await send('https://example.org',base)).status,403)
  assert.equal((await send(origin,{...base,apiKey:key})).status,400)
  assert.equal((await send(origin,{...base,brief:'a'.repeat(33000)})).status,413)
  const bad=await send(origin,{...base,brief:key})
  assert.equal(bad.status,400)
  assert.ok(!(await bad.text()).includes(key))
})
test('client does not use persistent storage or inject result HTML',()=>{
  assert.doesNotMatch(readFileSync('web/app.js','utf8'),/innerHTML|localStorage|sessionStorage|indexedDB/)
})
