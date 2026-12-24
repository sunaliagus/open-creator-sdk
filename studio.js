import http from 'node:http'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {createCreator,tools,providers,createQueue} from './sdk.js'
import {registry} from './registry.js'
import {SafeError,fail} from './transport.js'
import {kind} from './catalog.js'
const assets=new Map(['index.html','app.js','style.css'].map(name=>[
  name==='index.html'?'/':'/'+name,
  [readFileSync(new URL('./web/'+name,import.meta.url)),name.endsWith('html')?'text/html':name.endsWith('css')?'text/css':'text/javascript']
]))
export function studio(client=createCreator()){
  const jobs=createQueue(client),drafts=new Map()
  const ceiling=client.usage().limitUSD
  const server=http.createServer(async(req,res)=>{
    const port=server.address()?.port
    const host='127.0.0.1:'+port
    function send(code,obj){
      if(res.destroyed)return
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify(obj))
    }
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src data: https:; media-src blob: data: https:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    if(req.headers.host!==host)return send(403,{error:'Use the exact local address.'})
    if(req.method==='GET'&&assets.has(req.url)){
      const [content,mime]=assets.get(req.url)
      res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'})
      return res.end(content)
    }
    if(req.method==='GET'&&req.url==='/config')
      return send(200,{tools,providers,connected:client.connected,kinds:Object.fromEntries(Object.keys(tools).map(id=>[id,kind(id)]))})
    if(req.method!=='POST')return send(404,{error:'Unknown route.'})
    if(req.headers.origin!=='http://'+host||req.headers['x-studio']!=='1'||req.headers['content-type']!=='application/json')return send(403,{error:'Request blocked.'})
    try{
      let raw=''
      req.setEncoding('utf8')
      for await(const chunk of req){
        raw+=chunk
        if(raw.length>32000)return send(413,{error:'Brief too large.'})
      }
      const input=JSON.parse(raw)
      if(!input||typeof input!=='object'||Array.isArray(input))fail('input')
      client.checkContent(input)
      const {tool,id}=input
      switch(req.url){
        case '/test': return send(200,await client.testConnection(input.provider))
        case '/limit': {
          const amount=input.amount===null?Infinity:input.amount
          if(ceiling!==null&&amount>ceiling)fail('ceiling')
          client.setLimit(amount)
          return send(200,client.usage())
        }
        case '/status': return send(200,{jobs:jobs.list(),usage:client.usage(),ceiling})
        case '/read': return send(200,jobs.read(id))
        case '/cancel': jobs.cancel(id);return send(200,{ok:true})
        case '/resume': return send(200,{id:jobs.resume(id,input.confirmed)})
        case '/clear': jobs.clear();drafts.clear();return send(200,{ok:true})
        case '/drafts': return send(200,Object.fromEntries(drafts))
        case '/draft':
          if(typeof tool!=='string'||(!Object.hasOwn(tools,tool)&&tool!=='speech')||typeof input.brief!=='string'||input.brief.length>6000)fail('input')
          drafts.set(tool,input.brief)
          return send(200,{ok:true})
        case '/generate':
        case '/submit':
          if(typeof tool!=='string'||(!Object.hasOwn(tools,tool)&&tool!=='speech')||!client.connected.includes(input.provider))fail('input')
          if(Object.keys(input).some(k=>!['tool','provider','brief','model','ratio','seconds','estimateUSD','voice'].includes(k)))fail('input')
          if(req.url==='/generate')return send(200,await client.generate(input))
          return send(202,{id:jobs.submit(input)})
        default:return send(404,{error:'Unknown route.'})
      }
    }catch(error){
      send(400,{error:error instanceof SafeError?error.message:'Request failed.'})
    }
  })
  server.requestTimeout=30000
  return server
}
async function connect(){
  const {stdin,stdout}=process
  if(!stdin.isTTY||!stdout.isTTY)throw Error('Interactive terminal required')
  const env={}
  for(const [name] of Object.values(registry)){
    if(name==='POLLINATIONS_FREE')continue // free keyless provider, nothing to enter
    stdout.write(name==='OLLAMA_LOCAL'?'Enable local Ollama? (1 or Enter to skip): ':name+' (hidden, Enter to skip): ')
    const secret=await new Promise(resolve=>{
      let value=''
      stdin.setRawMode(true)
      stdin.resume()
      function input(bytes){
        for(const c of bytes.toString()){
          if(c==='\x03') {stdin.setRawMode(false);process.exit(130)}
          if(c==='\r'||c==='\n'){
            stdin.off('data',input)
            stdin.setRawMode(false)
            stdin.pause()
            stdout.write('\n')
            return resolve(value.trim())
          }
          if(c==='\b'||c==='\x7f')value=value.slice(0,-1)
          else if(c>=' '&&c<='~'&&value.length<2048)value+=c
        }
      }
      stdin.on('data',input)
    })
    if(secret)env[name]=secret
  }
  return env
}
async function readPipe(){
  let s=''
  for await(const chunk of process.stdin){
    s+=chunk
    if(s.length>64000)throw Error()
  }
  return JSON.parse(s)
}
async function start(){
  const mode=process.argv[2]||'--demo'
  if(!['--connect','--env','--demo','--desktop','--probe','--container'].includes(mode))throw Error()
  const container=mode==='--container'
  const env=mode==='--connect'?await connect():mode==='--env'||container?process.env:
    ['--desktop','--probe'].includes(mode)?await readPipe():{}
  if(container)for(const [name] of Object.values(registry)){
    if(env[name+'_FILE'])env[name]=readFileSync(env[name+'_FILE'],'utf8').trim()
  }
  const client=createCreator({env,limitUSD:env.CREATOR_LIMIT_USD?Number(env.CREATOR_LIMIT_USD):Infinity})
  if(mode==='--probe'){
    try{
      const d=await client.testConnection(process.argv[3])
      console.log(JSON.stringify({count:d.models.length,source:d.source}))
    }catch(e){console.log(JSON.stringify({error:e instanceof SafeError?e.message:'Probe failed.'}))}
    return
  }
  const app=studio(client)
  app.on('error',()=>{console.error('Local server failed to start.');process.exitCode=1})
  app.listen(container?4319:0,container?'0.0.0.0':'127.0.0.1',()=>console.log('Open http://127.0.0.1:'+app.address().port+'/ in your browser. Press Ctrl+C to stop.'))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  start().catch(()=>{console.error('Unable to start. Check the local configuration.');process.exitCode=1})
}
