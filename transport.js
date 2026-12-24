import {setTimeout as sleep} from 'node:timers/promises'
import {registry,auth} from './registry.js'
const reasons={
  input:'Invalid tool, model, brief or options.',
  key:'Provider not configured. Check your local settings.',
  denied:'Access denied. Check the key, role, model and billing.',
  busy:'Rate limit or quota reached. Review usage before retrying.',
  failed:'No usable result. Verify model access and service status before retrying.',
  pending:'Remote job pending. Resume to poll the same job.',
  cancelled:'Stopped locally. A provider may still finish and bill an accepted request.',
  limit:'Budget exceeded or cost unknown. Set a positive request allowance and check your session cap.',
  timeout:'Timeout. Check provider usage before starting a new paid request.'
}
export class SafeError extends Error {constructor(code){super(reasons[code]);this.code=code}}
export function fail(code){throw new SafeError(code)}
export async function protect(fn){
  try{return await fn()}catch(e){throw new SafeError(e instanceof SafeError?e.code:e?.name==='AbortError'?'cancelled':e?.name==='TimeoutError'?'timeout':'failed')}
}
export function transport(p,key,signal,guard){
  return async function request(path,body,options={}){
    const headers=auth(p,key)
    const form=body instanceof FormData
    if(body&&!form)headers['Content-Type']='application/json'
    if(options.accept)headers.Accept=options.accept
    const url=registry[p][1]+path
    guard(url)
    for(let attempt=0;attempt<3;attempt++){
      signal.throwIfAborted()
      let r
      try{
        r=await fetch(url,{method:body?'POST':'GET',headers,redirect:'error',
          body:form?body:body?JSON.stringify(body):undefined,
          signal:AbortSignal.any([signal,AbortSignal.timeout(body?180000:12000)])})
      }catch(e){
        if(body||attempt===2||signal.aborted)throw e
        await sleep(300*2**attempt,undefined,{signal})
        continue
      }
      if(!r.ok){
        await r.body?.cancel()
        if(!body&&attempt<2&&[502,503,504].includes(r.status)){
          await sleep(300*2**attempt,undefined,{signal});continue
        }
        fail([401,403].includes(r.status)?'denied':r.status===429?'busy':'failed')
      }
      if(options.stream&&r.headers.get('content-type')?.includes('text/event-stream'))
        return stream(r.body,options.stream,guard)
      const binary=!!options.accept
      const limit=binary?24000000:32000000
      const chunks=[]
      let total=0
      for await(const chunk of r.body){
        if((total+=chunk.length)>limit)fail('failed')
        chunks.push(chunk)
      }
      const bytes=Buffer.concat(chunks)
      if(binary){guard(bytes);return bytes}
      const data=JSON.parse(bytes.toString())
      guard(JSON.stringify(data))
      return data
    }
  }
}
async function stream(body,emit,guard){
  const decoder=new TextDecoder()
  let buffer='',full='',sent=0,usage,done=false
  for await(const chunk of body){
    buffer+=decoder.decode(chunk,{stream:true})
    if(buffer.length>4000000)fail('failed')
    const lines=buffer.split('\n')
    buffer=lines.pop()
    for(const line of lines){
      if(!line.startsWith('data:'))continue
      const raw=line.slice(5).trim()
      if(raw==='[DONE]'){done=true;continue}
      if(!raw)continue
      const event=JSON.parse(raw)
      if(event.error||['response.failed','response.incomplete','error'].includes(event.type))fail('failed')
      if(event.type==='response.completed'||event.type==='message_stop')done=true
      if(event.choices?.[0]?.finish_reason==='length'||event.delta?.stop_reason==='max_tokens')fail('failed')
      const delta=event.choices?.[0]?.delta?.content??(event.type==='response.output_text.delta'?event.delta:event.delta?.text)
      const sample=event.usage||event.message?.usage||event.response?.usage
      if(sample)usage={...usage,...sample}
      if(typeof delta==='string'&&delta){
        full+=delta
        if(full.length>2000000)fail('failed')
        // Hold back potential credential prefixes across network events.
        const end=guard(full,true)
        if(end>sent){emit(full.slice(sent,end));sent=end}
      }
    }
  }
  if(!done||!full.trim())fail('failed')
  guard(full)
  if(sent<full.length)emit(full.slice(sent))
  return {output_text:full,usage}
}
