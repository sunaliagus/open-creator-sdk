import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createCreator,configured} from '../sdk.js'

const reply=()=>Response.json({choices:[{message:{content:'done'}}],usage:{prompt_tokens:2,completion_tokens:4}})

test('pollinations is free, keyless and opt-out',async t=>{
  assert.ok(configured({}).includes('pollinations'))
  assert.ok(!configured({POLLINATIONS_FREE:'0'}).includes('pollinations'))
  const seen=[]
  t.mock.method(globalThis,'fetch',async(url,o)=>{seen.push([url,o]);return reply()})
  // A zero session cap still allows the free provider.
  const c=createCreator({env:{},limitUSD:0})
  assert.equal((await c.generate({tool:'lyric',provider:'pollinations',brief:'a song'})).text,'done')
  assert.equal(seen[0][0],'https://text.pollinations.ai/openai')
  assert.equal(seen[0][1].headers.Authorization,undefined)
  assert.equal(c.usage().reservedUSD,0)
})

test('pollinations image uses only its fixed free origin',async t=>{
  const seen=[]
  t.mock.method(globalThis,'fetch',async url=>{seen.push(url);return new Response(Buffer.from('89504e470d0a1a0a','hex'))})
  const c=createCreator({env:{}})
  const r=await c.generate({tool:'pixel',provider:'pollinations',brief:'a blue mug'})
  assert.match(r.url,/^data:image\/png/)
  assert.ok(seen[0].startsWith('https://image.pollinations.ai/prompt/a%20blue%20mug?model=flux'))
  await assert.rejects(c.generate({tool:'pixel',provider:'pollinations',brief:'x'.repeat(1801)}),{code:'input'})
})

test('together serves text and the free FLUX image model',async t=>{
  const key=randomUUID(),seen=[]
  t.mock.method(globalThis,'fetch',async(url,o)=>{
    seen.push([url,o])
    return url.includes('/images/')?Response.json({data:[{url:'https://example.org/i.png'}]}):reply()
  })
  const c=createCreator({env:{TOGETHER_API_KEY:key}})
  assert.equal((await c.generate({tool:'rank',provider:'together',brief:'seo'})).text,'done')
  assert.equal((await c.generate({tool:'pixel',provider:'together',brief:'mug'})).type,'image')
  assert.ok(seen.every(([url,o])=>url.startsWith('https://api.together.xyz/v1/')&&o.headers.Authorization==='Bearer '+key))
  assert.match(seen[1][1].body,/FLUX\.1-schnell-Free/)
})

test('fal image and video poll the queue until completion',async t=>{
  const key=randomUUID(),seen=[]
  t.mock.method(globalThis,'fetch',async(url,o)=>{
    seen.push([url,o])
    if(o.method==='POST')return Response.json({request_id:'req-1',
      status_url:'https://queue.fal.run/fal-ai/flux/schnell/requests/req-1/status',
      response_url:'https://queue.fal.run/fal-ai/flux/schnell/requests/req-1'})
    if(url.endsWith('/status'))return Response.json({status:'COMPLETED'})
    return Response.json({images:[{url:'https://example.org/i.png'}],video:{url:'https://example.org/v.mp4'}})
  })
  const c=createCreator({env:{FAL_KEY:key}})
  assert.equal((await c.generate({tool:'pixel',provider:'fal',brief:'mug'})).type,'image')
  assert.equal((await c.generate({tool:'reel',provider:'fal',brief:'boat'})).type,'video')
  assert.ok(seen.every(([url,o])=>url.startsWith('https://queue.fal.run/')&&o.headers.Authorization==='Key '+key))
  assert.deepEqual((await c.testConnection('fal')).source,'preset')
})

test('fal refuses poll URLs outside its queue origin',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({request_id:'req-1',
    status_url:'https://evil.example/status',response_url:'https://evil.example/result'}))
  const c=createCreator({env:{FAL_KEY:randomUUID()}})
  await assert.rejects(c.generate({tool:'pixel',provider:'fal',brief:'mug'}),{code:'failed'})
})

test('fal resume rebuilds queue URLs from the model without a new POST',async t=>{
  let posts=0
  t.mock.method(globalThis,'fetch',async(url,o)=>{
    if(o.method==='POST')posts++
    if(url.endsWith('/status'))return Response.json({status:'COMPLETED'})
    return Response.json({video:{url:'https://example.org/v.mp4'}})
  })
  const c=createCreator({env:{FAL_KEY:randomUUID()}})
  const r=await c.generate({tool:'reel',provider:'fal',brief:'boat'},{remote:'req-9'})
  assert.equal(r.type,'video')
  assert.equal(posts,0)
})

test('replicate video uses the prediction flow with its preset',async t=>{
  const seen=[]
  t.mock.method(globalThis,'fetch',async(url,o)=>{
    seen.push([url,o])
    return o.method==='POST'?Response.json({id:'pred-1'}):Response.json({status:'succeeded',output:'https://example.org/v.mp4'})
  })
  const c=createCreator({env:{REPLICATE_API_TOKEN:randomUUID()}})
  assert.equal((await c.generate({tool:'reel',provider:'replicate',brief:'boat'})).type,'video')
  assert.ok(seen[0][0].includes('/models/minimax/video-01/predictions'))
  await assert.rejects(c.generate({tool:'reel',provider:'replicate',brief:'boat',model:'wrong/model'}),{code:'input'})
})
