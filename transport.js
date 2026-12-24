import {setTimeout as sleep} from 'node:timers/promises'
import {registry,auth,altOrigins} from './registry.js'
const reasons={
  input:'Invalid tool, model, brief or options.',
  local:'Local Ollama requires a local model. Select an installed model without a cloud tag.',
  filtered:'The provider filtered this request. Review your brief before trying again.',
  key:'Provider not configured. Check your local settings.',
  denied:'Access denied. Check the key, role, model and billing.',
  busy:'Rate limit or quota reached. Review usage before retrying.',
  failed:'No usable result. Verify model access and service status before retrying.',
  terminal:'Remote job ended without output. Review billing before submitting a new request.',
  pending:'Remote job pending. Resume to poll the same job.',
  cancelled:'Stopped locally. A provider may still finish and bill an accepted request.',
  ceiling:'The Studio limit cannot exceed the server maximum. Enter a value at or below that maximum.',
  limit:'Budget exceeded or cost unknown. Set a positive request allowance and check your session cap.',
  timeout:'Timeout. Check provider usage before starting a new paid request.'
}
export class SafeError extends Error {constructor(code){super(reasons[code]);this.code=code}}
export function fail(code){throw new SafeError(code)}
export async function protect(fn,signal){
  try{return await fn()}catch(e){
    if(signal?.aborted)fail(signal.reason?.name==='TimeoutError'?'timeout':'cancelled')
    if(e instanceof SafeError)fail(e.code)
    fail(e?.name==='AbortError'?'cancelled':e?.name==='TimeoutError'?'timeout':'failed')
  }
}
// Apply the same terminal checks to JSON responses and incremental events.
export function checkReply(data){
  const reason=data.choices?.[0]?.finish_reason??data.delta?.stop_reason??data.stop_reason
  if(['content_filter','safety','refusal'].includes(reason)||data.error?.code==='content_filter')fail('filtered')
  if(data.error||['error','length','max_tokens'].includes(reason)||
    ['failed','incomplete','cancelled','canceled','expired'].includes(data.status))fail('failed')
}
export function transport(p,key,signal,guard){
  return async function request(path,body,options={}){
    const headers=auth(p,key)
    const form=body instanceof FormData
    if(body&&!form)headers['Content-Type']='application/json'
    if(options.accept)headers.Accept=options.accept
    let url=registry[p][1]+path
    if(path.startsWith('https://')){
      const origin=new URL(path).origin
      if(origin!==new URL(registry[p][1]).origin&&!(altOrigins[p]||[]).includes(origin))fail('failed')
      url=path
    }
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
      signal.throwIfAborted()
      if(!r.ok){
        await r.body?.cancel()
        if(!body&&attempt<2&&[502,503,504].includes(r.status)){
          await sleep(300*2**attempt,undefined,{signal});continue
        }
        fail([401,403].includes(r.status)?'denied':r.status===429?'busy':'failed')
      }
      if(options.stream&&r.headers.get('content-type')?.toLowerCase().includes('text/event-stream'))
        return stream(r.body,options.stream,guard,signal)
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
      signal.throwIfAborted()
      return data
    }
  }
}
async function* linesOf(body){
  const decoder=new TextDecoder('utf-8',{fatal:true})
  let rest=''
  for await(const chunk of body){
    rest+=decoder.decode(chunk,{stream:true})
    const lines=rest.split(/\r\n|\r|\n/)
    rest=lines.pop()
    if(rest.length>4000000)fail('failed')
    yield* lines
  }
  rest+=decoder.decode()
  if(rest)yield rest
}
async function stream(body,emit,guard,signal){
  let full='',sent=0,usage,done=false
  for await(const line of linesOf(body)){
    signal.throwIfAborted()
    if(!line.startsWith('data:'))continue
    const raw=line.slice(5).trim()
    if(raw==='[DONE]'){done=true;break}
    if(!raw)continue
    const event=JSON.parse(raw)
    checkReply(event)
    if(event.response)checkReply(event.response)
    if(['response.failed','response.incomplete','response.cancelled','error'].includes(event.type))fail('failed')
    if(event.type==='response.completed'||event.type==='message_stop')done=true
    const content=event.choices?.[0]?.delta?.content??(event.type==='response.output_text.delta'?event.delta:event.delta?.text)
    const delta=Array.isArray(content)?content.filter(c=>c?.type==='text').map(c=>c.text).join(''):content
    const sample=event.usage||event.message?.usage||event.response?.usage
    if(sample)usage={...usage,...sample}
    if(typeof delta==='string'&&delta){
      full+=delta
      if(full.length>2000000)fail('failed')
      // Hold back potential credential prefixes across network events.
      const end=sent+guard(full.slice(sent),true)
      if(end>sent){await emit(full.slice(sent,end));sent=end}
    }
    if(done)break
  }
  signal.throwIfAborted()
  if(!done||!full.trim())fail('failed')
  guard(full)
  if(sent<full.length)await emit(full.slice(sent))
  return {output_text:full,usage}
}
