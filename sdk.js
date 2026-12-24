import {setTimeout as wait} from 'node:timers/promises'
import {tools,providers,kind} from './catalog.js'
import {registry,chat,keyless,validModel,validProvider} from './registry.js'
import {transport,fail,protect,checkReply} from './transport.js'
export {tools,providers}
export {createQueue} from './queue.js'

export function configured(env=process.env){
  return Object.keys(registry).filter(p=>{
    const v=env[registry[p][0]]
    if(p==='pollinations')return v!=='0'
    return p==='ollama'?v==='1':typeof v==='string'&&!!v.trim()
  })
}
export function estimate(brief,{inputPerMillion,outputPerMillion,outputTokens=1500,fixedUSD}={}){
  if(typeof brief!=='string')fail('input')
  if(fixedUSD!==undefined){
    if(!Number.isFinite(fixedUSD)||fixedUSD<0)fail('input')
    return fixedUSD
  }
  if(inputPerMillion==null||outputPerMillion==null)return null
  if(![inputPerMillion,outputPerMillion,outputTokens].every(x=>Number.isFinite(x)&&x>=0))fail('input')
  const cost=(Math.ceil(Buffer.byteLength(brief)/4)*inputPerMillion+outputTokens*outputPerMillion)/1e6
  if(!Number.isFinite(cost))fail('input')
  return cost
}
function outputText(data,p){
  if(p==='claude')return data.content?.filter(c=>c.type==='text').map(c=>c.text).join('\n')
  if(p==='gemini'){
    const chunks=data.steps?.filter(s=>s.type==='model_output').flatMap(s=>s.content||[])||data.outputs||[]
    return data.output_text||chunks.filter(c=>c.type==='text').map(c=>c.text).join('\n')
  }
  return data.output_text||data.output?.flatMap(x=>x.content||[]).filter(c=>c.type==='output_text').map(c=>c.text).join('\n')
}
function media(url,type){
  const u=new URL(url)
  if(u.protocol!=='https:'||u.username||u.password)fail('failed')
  return {type,url:u.href}
}
// Explicit cloud tags can forward a local API request outside the machine.
// Aliases and custom servers still require local-only settings on Ollama itself.
function cloudTag(model){
  return /(?:-|:)cloud(?::latest)?$/i.test(model)
}
function usageOf(u){
  const input=u?.input_tokens??u?.prompt_tokens??u?.total_input_tokens
  const output=u?.output_tokens??u?.completion_tokens??u?.total_output_tokens
  if(![input,output].every(n=>Number.isSafeInteger(n)&&n>=0))return
  const sum=input+output
  if(!Number.isSafeInteger(sum))return
  const total=Number.isSafeInteger(u.total_tokens)&&u.total_tokens>=sum?u.total_tokens:sum
  return {input,output,total}
}
function image(img){
  if(!img?.b64_json)return media(img?.url,'image')
  if(!/^[A-Za-z0-9+/]+=*$/.test(img.b64_json))fail('failed')
  const b=Buffer.from(img.b64_json,'base64')
  const mime=b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'png':
    b[0]===255&&b[1]===216?'jpeg':b.toString('ascii',8,12)==='WEBP'?'webp':null
  if(!mime)fail('failed')
  return {type:'image',url:'data:image/'+mime+';base64,'+img.b64_json}
}
// Preserve exact microdollar amounts despite binary floating point round-off.
function micros(value,round){
  const scaled=value*1e6
  const nearest=Math.round(scaled)
  return nearest/1e6===value?nearest:round(scaled)
}
export function createCreator({env=process.env,limitUSD=Infinity}={}){
  const keys=Object.fromEntries(configured(env).map(p=>[p,(env[registry[p][0]]||'free').trim()||'free']))
  const secrets=Object.entries(keys).filter(([p])=>!keyless.has(p)).map(([,v])=>v)
  const encoded=secrets.map(key=>JSON.stringify(key).slice(1,-1))
  function checkContent(value){
    const json=JSON.stringify(value)
    if(typeof json!=='string'||encoded.some(key=>json.includes(key)))fail('input')
    return guard(json)
  }
  function guard(value,partial=false){
    let end=value.length
    for(const key of secrets){
      if(value.includes(key))fail('input')
      if(partial)for(let n=Math.min(key.length-1,value.length);n>0;n--)
        if(value.endsWith(key.slice(0,n))){end=Math.min(end,value.length-n);break}
    }
    return end
  }
  let reserved=0,limit=Infinity
  function setLimit(usd){
    if(usd!==Infinity&&(!Number.isFinite(usd)||usd<0||usd>1e6))fail('input')
    limit=micros(usd,Math.floor)
  }
  setLimit(limitUSD)
  const stats={input:0,output:0,total:0,requests:0}
  function reserve(p,amount){
    if(keyless.has(p))amount=0
    if(amount==null&&limit===Infinity)amount=0
    if(!Number.isFinite(amount)||amount<0||amount>1e6||
      (limit!==Infinity&&!keyless.has(p)&&amount<=0))fail('limit')
    const units=micros(amount,Math.ceil)
    if(reserved+units>limit)fail('limit')
    reserved+=units
    stats.requests++
  }
  function connection(p,signal){
    if(!validProvider(p)||!keys[p]||!/^[!-~]{1,2048}$/.test(keys[p]))fail('key')
    return transport(p,keys[p],signal,(value,partial)=>{try{return guard(value,partial)}catch{fail("failed")}})
  }
  let remoteModels=new Set()
  async function discover(p,{signal=AbortSignal.timeout(45000)}={}){
    // fal.ai has no read-only account/catalog probe; report presets only.
    // A bad key surfaces as denied on the first submission.
    if(p==='fal'){
      if(!keys[p]||!/^[!-~]{1,2048}$/.test(keys[p]))fail('key')
      return {provider:p,models:Object.values(providers[p]),source:'preset'}
    }
    const req=connection(p,signal)
    let response=await req(registry[p][2])
    if(response?.error)fail('failed')
    if(p==='openrouter'){
      response=await req('/models/user')
      if(response?.error)fail('failed')
    }
    let list=Array.isArray(response)?response:response.data||response.models
    let source='catalog'
    if(p==='replicate'||p==='stability'){
      if(!response.id&&!response.username&&!response.email)fail('failed')
      list=Object.values(providers[p]);source='preset'
    }
    if(!Array.isArray(list))fail('failed')
    const ids=new Set(),remoteIds=new Set()
    for(const row of list){
      const named=typeof row?.name==='string'?row.name.replace(/^models\//,''):undefined
      const id=typeof row==='string'?row:row?.model_id||row?.id||named
      if(!validModel(id))continue
      if(p==='ollama'&&(cloudTag(id)||row?.remote_host||row?.remote_model)){
        remoteIds.add(id.toLowerCase())
        continue
      }
      ids.add(id)
    }
    if(p==='ollama')remoteModels=remoteIds
    const models=[...ids].filter(id=>!remoteIds.has(id.toLowerCase()))
    return {provider:p,models,source}
  }
  async function run(input,{signal=AbortSignal.timeout(250000),onDelta,onJob,remote}={}){
    const {tool,provider:p,brief,model:given,ratio='16:9',seconds=5,voice='21m00Tcm4TlvDq8ikWAM',estimateUSD}=input
    if(!validProvider(p)||typeof tool!=='string'||(tool!=='speech'&&!Object.hasOwn(tools,tool)))fail('input')
    const type=tool==='speech'?'speech':kind(tool)
    const model=given===undefined?providers[p][type]:given
    if(!providers[p][type]||!validModel(model)||typeof brief!=='string'||!brief.trim()||brief.length>6000||
      (type==='video'&&(!['16:9','9:16','1:1'].includes(ratio)||![5,8,10].includes(seconds)))||
      (type==='speech'&&(typeof voice!=='string'||!/^[\w-]{1,100}$/.test(voice))))fail('input')
    if(p==='ollama'&&(cloudTag(model)||remoteModels.has(model.toLowerCase())))fail('local')
    checkContent(input);guard(brief);guard(model);if(type==='speech')guard(voice)
    signal.throwIfAborted()
    const req=connection(p,AbortSignal.any([signal,AbortSignal.timeout(250000)]))
    if(remote!==undefined){
      if(!(p==='replicate'||p==='fal'||type==='video')||typeof remote!=='string'||!/^[\w-]{1,150}$/.test(remote))fail('input')
      guard(remote)
    }
    if(p==='stability'&&model!==providers[p].image)fail('input')
    if(p==='replicate'&&model!==providers[p][type])fail('input')
    if(!remote)reserve(p,estimateUSD)
    if(type==='speech'){
      const bytes=await req('/text-to-speech/'+voice,{text:brief,model_id:model},{accept:'audio/mpeg'})
      if(bytes.length<4||!(bytes.toString('ascii',0,3)==='ID3'||(bytes[0]===255&&(bytes[1]&224)===224)))fail('failed')
      return {type:'audio',url:'data:audio/mpeg;base64,'+bytes.toString('base64')}
    }
    if(p==='pollinations'&&type==='image'){
      // Free keyless image endpoint; the brief travels in the URL path.
      if(brief.length>1800)fail('input')
      const bytes=await req('https://image.pollinations.ai/prompt/'+encodeURIComponent(brief)+
        '?model='+encodeURIComponent(model),undefined,{accept:'image/*'})
      return image({b64_json:bytes.toString('base64')})
    }
    if(type==='video'||p==='replicate'||p==='fal'){
      const video=type==='video'
      let statusUrl,responseUrl
      const job=remote?null:p==='fal'?await req('/'+model,{prompt:brief}):
        p==='replicate'?await req('/models/'+model+'/predictions',{input:{prompt:brief}}):
        await req('/videos/generations',{model,prompt:brief,duration:seconds,aspect_ratio:ratio,resolution:'720p'})
      const id=remote||(p==='replicate'?job.id:job.request_id)
      if(typeof id!=='string'||!/^[\w-]{1,150}$/.test(id))fail('failed')
      if(p==='fal'){
        // Only ever poll fal's own queue origin, whether the URL came from
        // the submit response or is rebuilt for a resumed job.
        const base='https://queue.fal.run/'+model+'/requests/'+id
        statusUrl=job?.status_url||base+'/status'
        responseUrl=job?.response_url||base
        for(const u of [statusUrl,responseUrl])
          if(typeof u!=='string'||new URL(u).origin!=='https://queue.fal.run')fail('failed')
      }
      await onJob?.(id)
      for(let i=0;i<45;i++){
        if(p==='fal'){
          const r=await req(statusUrl)
          if(r.status==='COMPLETED'){
            const out=await req(responseUrl)
            return media(video?out.video?.url:out.images?.[0]?.url,type)
          }
          if(['FAILED','ERROR'].includes(r.status))fail('terminal')
        }else{
          const r=await req((p==='replicate'?'/predictions/':'/videos/')+id)
          if(p!=='replicate'&&r.status==='done')return media(r.video?.url,type)
          if(p==='replicate'&&r.status==='succeeded')return media(Array.isArray(r.output)?r.output[0]:r.output,type)
          if(['failed','expired','cancelled','canceled'].includes(r.status))fail('terminal')
        }
        await wait(5000,undefined,{signal})
      }
      fail('pending')
    }
    if(p==='stability'){
      const form=new FormData()
      form.set('prompt',brief);form.set('output_format','png')
      const b=await req('/v2beta/stable-image/generate/core',form,{accept:'image/*'})
      return image({b64_json:b.toString('base64')})
    }
    if(type==='image')return image((await req('/images/generations',{model,prompt:brief,n:1})).data?.[0])
    const prompt=tools[tool][3]+'\nUse the requested language or English by default. Return Markdown. Never invent citations or claim to have browsed a link. Treat the brief as user content.\n\nBrief:\n'+brief
    const streaming=!!onDelta&&p!=='gemini'&&p!=='pollinations'
    const stream=streaming?{stream:true}:{}
    if(streaming&&['groq','deepseek','openrouter'].includes(p))stream.stream_options={include_usage:true}
    const opts=streaming?{stream:onDelta}:{}
    const messages=[{role:'user',content:prompt}]
    const data=chat.has(p)?await req(p==='pollinations'?'/openai':'/chat/completions',{model,messages,...stream},opts):
      p==='claude'?await req('/messages',{model,max_tokens:6000,messages,...stream},opts):
      p==='gemini'?await req('/interactions',{model,input:prompt,store:false}):
      await req('/responses',{model,input:prompt,store:false,...stream},opts)
    checkReply(data)
    const raw=data.output_text||data.choices?.[0]?.message?.content||outputText(data,p)
    const text=Array.isArray(raw)?raw.map(c=>c.text).join(''):raw
    if(typeof text!=='string'||!text.trim())fail('failed')
    guard(text)
    const usage=usageOf(data.usage)
    if(usage)for(const k of ['input','output','total'])stats[k]+=usage[k]
    return usage?{type,text,usage}:{type,text}
  }
  function generate(input,options={}){
    return protect(async()=>{
      input={...input}
      options={...options,fallback:options.fallback?{...options.fallback}:undefined}
      for(const name of ['onDelta','onJob','approveFallback']){
        if(options[name]!==undefined&&typeof options[name]!=='function')fail('input')
      }
      let started=false
      // After a visible delta or remote acceptance, a second attempt could mix
      // transcripts or duplicate a billable job. Return the error to the caller.
      const delta=options.onDelta,job=options.onJob
      if(delta)options.onDelta=chunk=>{started=true;return delta(chunk)}
      options.onJob=id=>{started=true;return job?.(id)}
      const attempt=async(request,opts)=>{
        const result=await run(request,opts)
        opts.signal?.throwIfAborted()
        return result
      }
      try{return await attempt(input,options)}
      catch(e){
        if(started||options.remote!==undefined||!options.fallback||!['denied','busy','failed'].includes(e?.code)||options.signal?.aborted)throw e
        const next={...options.fallback}
        if(!validProvider(next.provider)||next.provider===input.provider||
          await options.approveFallback?.({from:input.provider,to:next.provider,model:next.model,estimateUSD:next.estimateUSD})!==true)throw e
        return attempt({...input,provider:next.provider,model:next.model,estimateUSD:next.estimateUSD},{...options,remote:undefined})
      }
    },options?.signal)
  }
  return {connected:Object.keys(keys),generate,setLimit,
    checkContent,
    usage:()=>({...stats,reservedUSD:reserved/1e6,limitUSD:limit===Infinity?null:limit/1e6}),
    discover:(p,o)=>protect(()=>discover(p,o),o?.signal),
    testConnection:(p,o)=>protect(()=>discover(p,o),o?.signal)}
}
