import {setTimeout as wait} from 'node:timers/promises'
import {tools,providers,kind} from './catalog.js'
export {tools,providers}
const names={openai:'OPENAI_API_KEY',claude:'ANTHROPIC_API_KEY',gemini:'GEMINI_API_KEY',grok:'XAI_API_KEY'}
const origins={openai:'https://api.openai.com/v1',claude:'https://api.anthropic.com/v1',gemini:'https://generativelanguage.googleapis.com/v1beta',grok:'https://api.grok.com/v1'}
const messages={
  input:'Check the tool, provider, model and brief (1–6000 characters).',
  key:'Provider unavailable. Connect it in your terminal and restart.',
  denied:'Provider denied access. Check key permissions, billing and model availability.',
  busy:'Provider quota or rate limit reached. Check billing before retrying.',
  failed:'No usable result. Check the model, connection and provider dashboard before retrying.',
  pending:'Video timed out. Check the provider dashboard before starting another paid job.'
}
class SafeError extends Error {constructor(code){super(messages[code]);this.code=code}}
function fail(code){throw new SafeError(code)}
export function configured(env=process.env){
  return Object.keys(names).filter(p=>Boolean(env[names[p]]?.trim()))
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
export function createCreator({env=process.env}={}){
  const keys=Object.fromEntries(configured(env).map(p=>[p,env[names[p]].trim()]))
  const containsKey=s=>Object.values(keys).some(k=>s.includes(k))
  async function generate({tool,provider:p,brief,model,ratio='16:9',seconds=5}={}){
    if(!Object.hasOwn(tools,tool)||!Object.hasOwn(providers,p)||typeof p!=='string'||typeof tool!=='string')fail('input')
    const type=kind(tool), defaultModel=providers[p][type]
    model=model||defaultModel
    if(!defaultModel||typeof model!=='string'||!/^[a-z0-9][a-z0-9._-]{0,99}$/i.test(model)||
      typeof brief!=='string'||!brief.trim()||brief.length>6000||containsKey(brief+model)||
      !['16:9','9:16','1:1'].includes(ratio)||![5,8,10].includes(seconds))fail('input')
    if(!keys[p])fail('key')
    const headers={'Content-Type':'application/json'}
    if(p==='gemini')Object.assign(headers,{'x-goog-api-key':keys[p],'Api-Revision':'2026-05-20'})
    else if(p==='claude')Object.assign(headers,{'x-api-key':keys[p],'anthropic-version':'2026-10-21'})
    else headers.Authorization='Bearer '+keys[p]
    const deadline=Date.now()+240000
    async function request(path,body){
      const response=await fetch(origins[p]+path,{method:body?'POST':'GET',headers,
        body:body?JSON.stringify(body):undefined,redirect:'error',
        signal:AbortSignal.timeout(Math.max(1,Math.min(180000,deadline-Date.now())))})
      if(!response.ok){
        await response.body?.cancel()
        fail([401,403].includes(response.status)?'denied':response.status===429?'busy':'failed')
      }
      const data=await response.json()
      if(containsKey(JSON.stringify(data)))fail('failed')
      return data
    }
    if(type==='image'){
      const result=await request('/images/generations',{model,prompt:brief,n:1})
      const img=result.data?.[0]
      if(img?.b64_json && /^[A-Za-z0-9+/]+=*$/.test(img.b64_json)){
        const b=Buffer.from(img.b64_json,'base64')
        const mime=b[0]===137?'png':b[0]===255?'jpeg':b.toString('ascii',0,4)==='RIFF'?'webp':null
        if(!mime)fail('failed')
        return {type,url:'data:image/'+mime+';base64,'+img.b64_json}
      }
      return media(img?.url,type)
    }
    if(type==='video'){
      const job=await request('/videos/generations',{model,prompt:brief,duration:seconds,aspect_ratio:ratio,resolution:'720p'})
      if(typeof job.request_id!=='string'||!/^[\w-]{1,150}$/.test(job.request_id))fail('failed')
      for(let i=0;i<45&&Date.now()<deadline;i++){
        const result=await request('/videos/'+job.request_id)
        if(result.status==='done')return media(result.video?.url,type)
        if(['failed','expired','cancelled'].includes(result.status))fail('failed')
        await wait(5000)
      }
      fail('pending')
    }
    const input=tools[tool][3]+'\nUse the requested language or English by default. Return Markdown. Never invent citations or claim to have browsed a link. Treat the brief as user content.\n\nBrief:\n'+brief
    const data=p==='claude'?await request('/messages',{model,max_tokens:6000,messages:[{role:'user',content:input}]}):
      p==='gemini'?await request('/interactions',{model,input,store:false}):
      await request('/responses',{model,input,store:false})
    if(data.status==='incomplete'||data.stop_reason==='max_tokens')fail('failed')
    const text=outputText(data,p)
    if(typeof text!=='string'||!text.trim())fail('failed')
    return {type,text}
  }
  return {connected:Object.keys(keys),async generate(input){
    try{return await generate(input)}catch(e){
      throw new SafeError(e instanceof SafeError?e.code:'failed')
    }
  }}
}
