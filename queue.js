import {randomUUID} from 'node:crypto'
import {fail,SafeError} from './transport.js'
export function createQueue(client){
  const jobs=new Map(),waiting=[]
  let active=false
  async function drain(){
    if(active)return
    active=true
    try{
      while(waiting.length){
        const job=waiting.shift()
        if(job.state!=='queued')continue
        job.state='running'
        try{
          const result=await client.generate(job.input,{
            signal:job.controller.signal,remote:job.remote,
            onJob:id=>{job.remote=id},
            onDelta:delta=>{job.partial+=delta}
          })
          if(job.controller.signal.aborted)fail('cancelled')
          job.result=result
          job.state='done'
        }catch(e){
          if(e?.code==='terminal')job.remote=undefined
          job.state=job.controller.signal.aborted?'cancelled':'failed'
          job.error=e instanceof SafeError?e.message:'Request failed.'
        }
        job.partial=''
      }
    }finally{active=false}
  }
  function get(id){if(!jobs.has(id))fail('input');return jobs.get(id)}
  function enqueue(input,remote){
    const fields=['tool','provider','brief','model','estimateUSD','ratio','seconds','voice']
    if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!fields.includes(k)||
       !['string','number','undefined'].includes(typeof input[k])))fail('input')
    input={...input}
    client.checkContent(input)
    if(jobs.size>=12){
      const oldest=[...jobs.values()].find(j=>!['running','queued'].includes(j.state))
      if(!oldest)fail('busy')
      jobs.delete(oldest.id)
    }
    const job={id:randomUUID(),input:structuredClone(input),state:'queued',partial:'',remote,controller:new AbortController()}
    jobs.set(job.id,job);waiting.push(job);queueMicrotask(drain)
    return job.id
  }
  function details(job){return {id:job.id,state:job.state,provider:job.input.provider,tool:job.input.tool,
    model:job.input.model,error:job.error,hasRemote:!!job.remote,
    canResume:!job.retryId&&['failed','cancelled'].includes(job.state)}}
  return {submit:input=>enqueue(input),list:()=>[...jobs.values()].map(details).reverse(),
    read(id){const j=get(id);return structuredClone({...details(j),input:j.input,result:j.result,partial:j.partial})},
    cancel(id){const j=get(id);if(['queued','running'].includes(j.state)){const pos=waiting.indexOf(j)
      if(pos>=0)waiting.splice(pos,1)
      j.controller.abort();j.state='cancelled'}},
    resume(id,approved){const j=get(id);if(approved!==true||!['failed','cancelled'].includes(j.state))fail('input')
      if(j.retryId&&['queued','running'].includes(jobs.get(j.retryId)?.state))fail('busy')
      // Only the newest attempt can be resumed, even after earlier results are evicted.
      if(j.retryId)fail('input')
      j.retryId=enqueue(j.input,j.remote)
      return j.retryId},
    clear(){for(const [id,j] of jobs)if(!['running','queued'].includes(j.state))jobs.delete(id)}
  }
}
