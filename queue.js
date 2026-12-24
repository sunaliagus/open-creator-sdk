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
          job.state=job.controller.signal.aborted?'cancelled':'failed'
          job.error=e instanceof SafeError?e.message:'Request failed.'
        }
        job.partial=''
      }
    }finally{active=false}
  }
  function get(id){if(!jobs.has(id))fail('input');return jobs.get(id)}
  function enqueue(input,remote){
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
    model:job.input.model,error:job.error,hasRemote:!!job.remote}}
  return {submit:input=>enqueue(input),list:()=>[...jobs.values()].map(details).reverse(),
    read(id){const j=get(id);return structuredClone({...details(j),input:j.input,result:j.result,partial:j.partial})},
    cancel(id){const j=get(id);if(['queued','running'].includes(j.state)){j.controller.abort();j.state='cancelled'}},
    resume(id,approved){const j=get(id);if(approved!==true||!['failed','cancelled'].includes(j.state))fail('input')
      return enqueue(j.input,j.remote)},
    clear(){for(const [id,j] of jobs)if(!['running','queued'].includes(j.state))jobs.delete(id)}
  }
}
