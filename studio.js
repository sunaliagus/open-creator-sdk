import http from 'node:http'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {createCreator,tools,providers} from './sdk.js'
import {kind} from './catalog.js'

const assets=new Map(['index.html','app.js','style.css'].map(name=>[
  name==='index.html'?'/':'/'+name,
  [readFileSync(new URL('./web/'+name,import.meta.url)),name.endsWith('html')?'text/html':name.endsWith('css')?'text/css':'text/javascript']
]))
export function studio(client=createCreator()){
  let busy=false
  const server=http.createServer(async(req,res)=>{
    const host='127.0.0.1:'+server.address().port
    function send(code,obj){
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify(obj))
    }
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src data: https:; media-src blob: https:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    if(req.headers.host!==host)return send(403,{error:'Local use only.'})
    if(req.method==='GET'&&assets.has(req.url)){
      const [content,mime]=assets.get(req.url)
      res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'})
      return res.end(content)
    }
    if(req.method==='GET'&&req.url==='/config'){
      return send(200,{tools,providers,connected:client.connected,kinds:Object.fromEntries(Object.keys(tools).map(id=>[id,kind(id)]))})
    }
    if(req.method!=='POST'||req.url!=='/generate')return send(404,{error:'Unknown route.'})
    if(req.headers.origin!=='http://'+host||req.headers['x-studio']!=='1'||req.headers['content-type']!=='application/json')return send(403,{error:'Request blocked.'})
    if(busy)return send(409,{error:'Another generation is in progress.'})
    busy=true
    try{
      let raw=''
      req.setEncoding('utf8')
      for await(const chunk of req){
        raw+=chunk
        if(raw.length>32000)return send(413,{error:'Brief too large.'})
      }
      const input=JSON.parse(raw)
      if(!input||Object.keys(input).some(k=>!['tool','provider','brief','model','ratio','seconds'].includes(k)))
        return send(400,{error:'Unexpected input.'})
      const result=await client.generate(input)
      send(200,result)
    }catch(error){
      send(400,{error:['denied','busy','input','failed','key','pending'].includes(error?.code)?error.message:'Request failed.'})
    }finally{busy=false}
  })
  server.requestTimeout=30000
  return server
}

async function connect(){
  const {stdin,stdout}=process
  if(!stdin.isTTY||!stdout.isTTY)throw Error('Interactive terminal required')
  const env={}
  for(const name of ['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY','XAI_API_KEY']){
    stdout.write(name+' (hidden, Enter to skip): ')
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
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const mode=process.argv[2]||'--demo'
    if(!['--connect','--env','--demo'].includes(mode))throw Error()
    const env=mode==='--connect'?await connect():mode==='--env'?process.env:{}
    const app=studio(createCreator({env}))
    app.on('error',()=>{console.error('Local server failed to start.');process.exitCode=1})
    app.listen(0,'127.0.0.1',()=>console.log('Open http://127.0.0.1:'+app.address().port+'/ in your browser. Press Ctrl+C to stop.'))
  }catch{console.error('Use a local terminal: node studio.js --demo, --connect or --env.');process.exitCode=1}
}
