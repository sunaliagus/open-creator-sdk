const $=id=>document.getElementById(id)
// BEGIN LOCAL
const config=await (await fetch('/config')).json()
async function api(path,body={}){
  const r=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Studio':'1'},body:JSON.stringify(body)})
  const data=await r.json()
  if(!r.ok)throw Error(data.error)
  return data
}
// END LOCAL
const {tools,providers,connected,kinds}=config
const live=connected.length>0
const names={openai:'OpenAI',claude:'Claude',gemini:'Gemini',grok:'Grok',deepseek:'DeepSeek',mistral:'Mistral',groq:'Groq',openrouter:'OpenRouter',ollama:'Ollama',replicate:'Replicate',stability:'Stability AI',elevenlabs:'ElevenLabs · Speech',together:'Together AI',fal:'fal.ai',pollinations:'Pollinations'}
const freeNote={pollinations:'Free, no key',ollama:'Local, free',groq:'Free tier',openrouter:'Free models available',together:'Free FLUX image model'}
const examples={
  rank:'An article about growing basil on a balcony for first-time gardeners. Target keyword: balcony basil care.',
  pixel:'A cobalt blue ceramic mug on sand-colored linen. Soft window light, editorial product photo, square crop.',
  reel:'A paper boat travels along a rain puddle. Start at water level, gently follow the boat, end on reflected sunlight.',
  story:'A 15-second film about a bicycle courier returning a forgotten sketchbook. Three shots, one bright yellow bicycle.',
  lyric:'A hopeful English folk song about returning to your hometown after ten years. A quiet opening and a memorable refrain.',
  affiliate:'A fictional reusable travel mug, 350 ml, screw lid, $18. Audience: train commuters. Channel: email. Use [LINK] as the affiliate URL.',
  book:'A short field guide to street photography for beginners using a phone. Include practical composition exercises.'
}
let id,output
const drafts=new Map()
const textTools={rank:'SEO article',affiliate:'Affiliate campaign',book:'Ebook',story:'Storyboard',lyric:'Lyrics and production brief'}
function preview(brief){
  const sections={
    rank:['Search intent','Title and description','Reader question','Practical steps','Claims to verify','FAQ'],
    story:['Continuity and setting','Shot 1 · Establishing frame','Shot 2 · Action and camera','Shot 3 · Closing image'],
    lyric:['Verse 1','Chorus','Verse 2','Bridge','Production brief for a musician'],
    book:['Title and reader promise','Contents','Chapter 1 · Foundations','Chapter 2 · Worked example','Chapter 3 · Practice','Checklist'],
    affiliate:['Affiliate disclosure','Product evidence','Three hooks','Email','Social caption','Call to action']
  }
  if(id==='pixel'||id==='reel')return {type:'text',text:'Local production brief · No media generated\n\n'+brief+
    (id==='pixel'?'\n\nReview composition, color, lighting and subject clarity.':'\n\nFrame: '+$('ratio').value+' · '+$('seconds').value+' seconds · 720p\nCheck opening frame, motion and ending.') }
  return {type:'text',text:'# '+textTools[id]+' · Local outline\n\n'+brief+'\n\n'+sections[id].map(s=>'## '+s+'\n\n[Add draft here]').join('\n\n')}
}
function show(message){
  output=null
  $('result').textContent=message
  $('copy').disabled=$('print').disabled=$('save').disabled=true
}
function render(data){
  show('')
  output=data
  if(data.type==='text'){
    $('result').textContent=data.text
    $('copy').disabled=$('print').disabled=$('save').disabled=false
    return
  }
  const element=document.createElement(data.type==='image'?'img':data.type)
  if(data.type!=='image')element.controls=true
  else element.alt='Generated image'
  if(data.url.startsWith('data:'))element.src=data.url
  else {
    const load=document.createElement('button')
    load.textContent='Load from '+new URL(data.url).hostname
    element.hidden=true
    load.onclick=()=>{element.src=data.url;element.hidden=false;load.remove()}
    $('result').append(load)
  }
  const link=document.createElement('a')
  link.href=data.url
  link.rel='noopener noreferrer'
  if(data.url.startsWith('data:')){
    link.download=data.type+'.'+data.url.split('/')[1].split(';')[0]
    link.textContent='Download media'
  }else{
    link.target='_blank'
    link.textContent='Open media to save · Temporary link'
  }
  $('result').append(element,link)
}
const feedback=s=>$('feedback').textContent=s
const active=()=>$('provider').value
const models=new Map()
let preferred='',watch='',lastJobs='',lastLimit,revision=0
function chooseProvider(model){
  const p=active()
  $('modelBox').hidden=!p
  $('model').disabled=!p
  $('voiceBox').hidden=p!=='elevenlabs'
  $('voice').required=p==='elevenlabs'
  $('voice').disabled=p!=='elevenlabs'
  $('model').value=model||providers[p]?.[kinds[id]]||''
  $('models').replaceChildren(new Option('Select a discovered model…',''))
  for(const item of models.get(p)||[])$('models').add(new Option(item,item))
  $('models').hidden=!models.get(p)?.length
  $('access').textContent=models.has(p)?'Catalog loaded. Model permissions and output type may vary.':''
  const ready=!p||connected.includes(p)
  $('probe').disabled=!ready
  $('keyGuide').classList.toggle('attention',!!p&&!ready)
  $('notice').textContent=!p?'Preview only. This builds a local template, with no AI request. Free real generation: choose Pollinations in the local Studio.'
    :!ready?names[p]+' is not connected yet. Follow the API key guide below the button: create a key, connect it locally, then reopen Studio.'
    :p==='pollinations'?'Free generation, no API key. Only Pollinations receives the brief. Quality and rate limits vary.'
    :'Only '+names[p]+' receives the brief. Provider charges may apply.'
  if(p==='openrouter')$('notice').textContent+=' OpenRouter forwards prompts to its upstream services.'
  if(p==='ollama')$('notice').textContent='Select a locally installed model. Cloud tags are blocked. For local-only processing, disable cloud features in Ollama too.'
  if(p==='elevenlabs')$('notice').textContent='Reads the brief aloud using ElevenLabs text to speech. No music synthesis.'
  $('run').textContent=!p?'Build preview':connected.includes(p)?'Queue '+kinds[id]:'Connect API key to generate'
  resetPrice()
}
function resetPrice(){
  for(const field of ['cost','inRate','outRate'])$(field).value=''
}
function syncOutput(){
  const d=drafts.get(id)
  if(d?.output&&d.origin===active())render(d.output)
  else show(active()?'Ready for a live request.':'Write a brief or use the example. This mode produces a template.')
}
function select(tool){
  if(id)drafts.set(id,{...drafts.get(id),brief:$('brief').value,model:$('model').value,provider:active(),cost:$('cost').value,inRate:$('inRate').value,outRate:$('outRate').value,tokens:$('tokens').value})
  id=tool
  watch=''
  revision++
  feedback('')
  const [title,category,hint]=tools[id]
  $('title').textContent=title
  $('category').textContent=category.toUpperCase()
  $('brief').placeholder=hint
  $('brief').value=drafts.get(id)?.brief||''
  $('calculator').hidden=id!=='affiliate'
  for(const field of $('calculator').querySelectorAll('input'))field.disabled=id!=='affiliate'
  $('music').hidden=id!=='lyric'
  if(id!=='lyric')$('player').pause()
  $('video').hidden=id!=='reel'
  for(const b of $('tabs').children)b.setAttribute('aria-pressed',String(b.dataset.id===id))
  $('provider').replaceChildren(new Option('Local preview · Free',''))
  for(const [key,caps] of Object.entries(providers)){
    if(!caps[kinds[id]])continue
    const option=new Option(names[key]+(freeNote[key]?' · '+freeNote[key]:'')+(connected.includes(key)?'':' · Connect first'),key)
    $('provider').add(option)
  }
  const old=drafts.get(id)
  const pick=old?.provider??preferred
  if(pick&&providers[pick]?.[kinds[id]]&&connected.includes(pick))$('provider').value=pick
  chooseProvider(old?.model)
  if(old?.provider===active())for(const k of ['cost','inRate','outRate','tokens'])$(k).value=old[k]??''
  else $('tokens').value='1500'
  syncOutput()
}
if(connected.includes('elevenlabs')){
  tools.speech=['Speech','Text to speech','Enter the words to narrate']
  kinds.speech='speech'
  examples.speech='Welcome to Open Creator Studio.'
}
for(const [i,[key,info]] of Object.entries(Object.entries(tools))){
  const b=document.createElement('button'),n=document.createElement('span')
  n.textContent=String(Number(i)+1).padStart(2,'0')
  b.append(n,info[0])
  b.dataset.id=key
  b.onclick=()=>select(key)
  $('tabs').append(b)
}
$('status').textContent=live?connected.length+' configured (Pollinations is free, no key). Test a connection before live use.':'Preview only · No AI requests on this page. Run the local Studio for free Pollinations generation or connect your own API key.'
$('help').onclick=()=>$('guide').showModal()
$('close').onclick=()=>$('guide').close()
$('provider').onchange=()=>{
  preferred=active();revision++;watch='';feedback('');chooseProvider();syncOutput()
}
$('example').onclick=()=>{$('brief').value=examples[id];$('brief').focus();saveDraft()}
$('models').onchange=()=>{
  if($('models').value&&$('models').value!==$('model').value){
    $('model').value=$('models').value
    resetPrice()
  }
}
$('model').oninput=()=>{$('models').value='';resetPrice()}
for(const k of ['tokens','inRate','outRate','seconds','ratio','voice'])$(k).oninput=()=>{$('cost').value=''}
$('probe').onclick=async()=>{
  const p=active(),rev=revision
  $('access').textContent='Checking…'
  try{
    const data=await api('test',{provider:p})
    models.set(p,data.models)
    if(active()!==p||revision!==rev)return
    const prior=$('model').value
    const costs=['cost','inRate','outRate'].map(id=>$(id).value)
    chooseProvider(prior)
    ;['cost','inRate','outRate'].forEach((id,i)=>$(id).value=costs[i])
    $('access').textContent='Connected · '+data.models.length+(data.source==='preset'?' supported preset':' catalog entries')+'. Generation access may differ.'
  }catch(e){if(active()===p&&revision===rev)$('access').textContent=e.message}
}
$('calc').onclick=()=>{
  const numbers=['inRate','outRate','tokens'].map(k=>$(k).value.trim()?Number($(k).value):NaN)
  if(!numbers.every(n=>Number.isFinite(n)&&n>=0))return feedback('Enter both rates and the output token count.')
  const [a,b,n]=numbers
  $('cost').value=((Math.ceil(new TextEncoder().encode($('brief').value).length/4)*a+n*b)/1e6).toFixed(6)
  feedback('Approximation from brief length and your rates. Add a margin for instructions and variable output.')
}
const timers=new Map()
function saveDraft(){
  $('cost').value=''
  if(!live)return
  const tool=id,brief=$('brief').value
  clearTimeout(timers.get(tool))
  timers.set(tool,setTimeout(()=>api('draft',{tool,brief}).catch(()=>feedback('Draft could not be saved.')),250))
}
$('brief').oninput=saveDraft
function remember(data,p){
  drafts.set(id,{...drafts.get(id),output:data,origin:p})
  render(data)
}
$('composer').onsubmit=async e=>{
  e.preventDefault()
  const provider=active(),brief=$('brief').value.trim()
  if(!brief)return feedback('Enter a brief first.')
  if(!provider){
    feedback('Local template · No AI request')
    return remember(id==='speech'?{type:'text',text:'Local narration draft\n\n'+brief}:preview(brief),'')
  }
  if(!connected.includes(provider)){
    feedback(names[provider]+' is not connected yet. Create and connect your API key first — see the guide below.')
    $('keyGuide').classList.add('attention')
    $('keyGuide').scrollIntoView({behavior:'smooth',block:'center'})
    $('guide').showModal()
    return
  }
  const model=$('model').value,amount=$('cost').value.trim()
  const estimateUSD=amount?Number(amount):undefined
  if(amount&&(!Number.isFinite(estimateUSD)||estimateUSD<0))return feedback('Check your USD estimate.')
  if(provider==='ollama'&&/(?:-|:)cloud(?::latest)?$/i.test(model))return feedback('Choose an installed local Ollama model without a cloud tag.')
  if(!confirm('Send this brief to '+names[provider]+' using '+model+'? '+(['pollinations','ollama'].includes(provider)?'Free provider, no charge.':'Estimated USD: '+(amount||'unknown')+'. Charges may apply.')))return
  const rev=revision
  $('run').disabled=true
  try{
    const input={tool:id,provider,model,brief,estimateUSD}
    if(id==='speech')input.voice=$('voice').value
    if(id==='reel'){input.ratio=$('ratio').value;input.seconds=Number($('seconds').value)}
    const job=await api('submit',input)
    if(rev===revision){watch=job.id;feedback('Queued. You can switch tools or view session history.')}
  }catch(e){feedback(e.message)}
  finally{$('run').disabled=false}
}
function button(label,fn){
  const b=document.createElement('button')
  b.textContent=label
  b.onclick=async()=>{
    b.disabled=true
    try{await fn()}catch(e){feedback(e.message)}finally{b.disabled=false}
  }
  return b
}
async function loadJob(j,fallback){
  const rev=++revision
  const item=await api('read',{id:j.id})
  if(rev!==revision)return
  const previous=item.tool===id?$('brief').value:drafts.get(item.tool)?.brief
  if(previous&&previous!==item.input.brief&&!confirm('Replace this tool’s current brief with the saved job brief?'))return
  select(item.tool)
  $('brief').value=item.input.brief
  saveDraft()
  $('provider').value=item.provider
  chooseProvider(item.model)
  for(const name of ['ratio','seconds','voice'])if(item.input[name])$(name).value=item.input[name]
  if(item.input.estimateUSD!=null)$('cost').value=item.input.estimateUSD
  syncOutput()
  if(fallback){
    $('provider').value=''
    preferred=''
    chooseProvider()
    show('Choose another provider and confirm a new request. No data has been sent.')
    $('provider').focus()
  }else if(item.result)remember(item.result,item.provider)
  else{watch=j.id;feedback(item.error||item.state)}
}
async function poll(){
  try{
    const watchedAtStart=watch
    const {jobs,usage,ceiling}=await api('status')
    $('meter').textContent=usage.requests+' submissions · '+usage.total+' reported tokens · $'+usage.reservedUSD+' reserved · '+(usage.limitUSD==null?'No cap':'$'+usage.limitUSD+' estimate cap')
    if(ceiling!=null)$('meter').textContent+=' · Server maximum $'+ceiling
    if(lastLimit!==usage.limitUSD){$('limit').value=usage.limitUSD??'';lastLimit=usage.limitUSD}
    if(lastJobs!==JSON.stringify(jobs)){
      lastJobs=JSON.stringify(jobs)
      $('history').replaceChildren()
      for(const j of jobs){
        const row=document.createElement('div'),title=document.createElement('span')
        row.className='line'
        title.textContent=tools[j.tool][0]+' · '+names[j.provider]+' · '+j.state
        row.append(title,button('View',()=>loadJob(j)))
        if(['running','queued'].includes(j.state))row.append(button('Cancel',()=>api('cancel',{id:j.id})))
        if(j.canResume)row.append(button(j.hasRemote?'Resume':'Retry',async()=>{
          if(!confirm(j.hasRemote?'Poll the same remote job?':'Submit a new request to '+names[j.provider]+'? This may incur another charge.'))return
          const next=await api('resume',{id:j.id,confirmed:true})
          if(j.tool===id&&j.provider===active())watch=next.id
        }),button('Switch provider',()=>loadJob(j,true)))
        $('history').append(row)
      }
    }
    if(watch&&watchedAtStart===watch){
      const key=watch
      if(!jobs.some(j=>j.id===key)){
        if(watch===key){watch='';syncOutput();feedback('Job no longer available.')}
        return
      }
      const job=await api('read',{id:key})
      if(watch!==key)return
      if(job.state==='done'){remember(job.result,job.provider);feedback('Completed · '+names[job.provider]);watch=''}
      else if(job.error||job.state==='cancelled'){
        syncOutput();feedback(job.error||job.state);watch=''
      }else if(job.partial){show(job.partial);feedback('Streaming…')}
    }
  }catch{feedback('Session unavailable. Check the local server and job history.')}
  finally{setTimeout(poll,watch?400:1800)}
}
$('budget').onclick=async()=>{
  const value=$('limit').value.trim(),amount=value?Number(value):null
  if(value&&(!Number.isFinite(amount)||amount<0))return feedback('Enter a non-negative USD limit.')
  try{await api('limit',{amount});feedback('Session limit updated.')}catch(e){feedback(e.message)}
}
$('clear').onclick=async()=>{
  if(!confirm('Clear saved briefs, finished jobs and visible results?'))return
  for(const t of timers.values())clearTimeout(t)
  revision++
  watch=''
  try{await api('clear');drafts.clear();$('brief').value='';resetPrice();show('Cleared.');feedback('')}catch(e){feedback(e.message)}
}
$('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(output.text);$('copy').textContent='Copied'}
  catch{$('copy').textContent='Copy manually'}
  setTimeout(()=>$('copy').textContent='Copy',1800)
}
$('save').onclick=()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([output.text],{type:'text/markdown'}))
  a.download=id+'.md'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
$('print').onclick=()=>window.print()
function estimate(){
  const [price,rate,sales,spend]=['price','rate','sales','spend'].map(k=>$(k).valueAsNumber)
  const commission=price*rate/100*sales
  $('returns').textContent=Number.isFinite(commission-spend)&&Math.min(price,rate,sales,spend)>=0&&rate<=100&&Number.isInteger(sales)
    ? 'Commission '+commission.toFixed(2)+' · Net '+(commission-spend).toFixed(2)+' · ROI '+(spend?((commission-spend)/spend*100).toFixed(1)+'%':'N/A')
    :'Check all four values.'
}
$('calculator').oninput=estimate
estimate()
$('audioFile').onchange=()=>{
  const player=$('player')
  if(player.src)URL.revokeObjectURL(player.src)
  player.removeAttribute('src')
  const file=$('audioFile').files[0]
  player.hidden=!file
  if(file)player.src=URL.createObjectURL(file)
}
if(live){
  $('jobs').hidden=false
  try{for(const [k,brief] of Object.entries(await api('drafts')))drafts.set(k,{brief})}catch{feedback('Draft recovery unavailable.')}
  poll()
}
select('rank')
