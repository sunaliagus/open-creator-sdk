const $=id=>document.getElementById(id)
const {tools,providers,connected,kinds}=await (await fetch('/config')).json()
const examples={
  rank:'An article about growing basil on a balcony for first-time gardeners. Target keyword: balcony basil care.',
  pixel:'A cobalt blue ceramic mug on sand-colored linen. Soft window light, editorial product photo, square crop.',
  reel:'A paper boat travels along a rain puddle. Start at water level, gently follow the boat, end on reflected sunlight.',
  story:'A 15-second film about a bicycle courier returning a forgotten sketchbook. Three shots, one bright yellow bicycle.',
  lyric:'A hopeful English folk song about returning to your hometown after ten years. A quiet opening and a memorable refrain.',
  affiliate:'A fictional reusable travel mug, 350 ml, screw lid, $18. Audience: train commuters. Channel: email. Use [LINK] as the affiliate URL.',
  book:'A short field guide to street photography for beginners using a phone. Include practical composition exercises.'
}
let id,output,locked=false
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
  const element=document.createElement(data.type==='image'?'img':'video')
  if(data.type==='video')element.controls=true
  else element.alt='Generated image'
  element.src=data.url
  const link=document.createElement('a')
  link.href=data.url
  link.rel='noopener noreferrer'
  if(data.url.startsWith('data:')){
    link.download='pixel.'+data.url.split('/')[1].split(';')[0]
    link.textContent='Download image'
  }else{
    link.target='_blank'
    link.textContent='Open media to save · Temporary link'
  }
  $('result').append(element,link)
}
function changeProvider(){
  const p=$('provider').value
  $('modelBox').hidden=!p
  $('model').value=providers[p]?.[kinds[id]]||''
  $('notice').textContent=p?'Your brief goes to '+p+'. Provider usage may cost money.':'Local preview creates an outline or brief. No AI call or charge.'
  if(id==='lyric')$('notice').textContent+=' Text only. No recording is generated.'
  $('run').textContent=p?'Generate '+kinds[id]:'Build preview'
}
function select(tool){
  if(locked)return
  if(id)drafts.set(id,{brief:$('brief').value,output})
  id=tool
  const [title,category,hint]=tools[id]
  $('title').textContent=title
  $('category').textContent=category.toUpperCase()
  $('brief').placeholder=hint
  $('brief').value=drafts.get(id)?.brief||''
  $('calculator').hidden=id!=='affiliate'
  $('music').hidden=id!=='lyric'
  if(id!=='lyric')$('player').pause()
  $('video').hidden=id!=='reel'
  for(const b of $('tabs').children)b.setAttribute('aria-pressed',String(b.dataset.id===id))
  $('provider').replaceChildren(new Option('Local preview · Free',''))
  for(const [key,models] of Object.entries(providers)){
    if(!models[kinds[id]])continue
    const active=connected.includes(key)
    const option=new Option(({openai:'OpenAI',gemini:'Gemini',claude:'Claude',grok:'Grok'})[key]+(active?'':' · Connect first'),key)
    option.disabled=!active
    $('provider').add(option)
  }
  changeProvider()
  if(drafts.get(id)?.output)render(drafts.get(id).output)
  else show('Your '+category.toLowerCase()+' will appear here.\n\nStart with an example or write your own brief.')
}
for(const [i,[key,info]] of Object.entries(Object.entries(tools))){
  const b=document.createElement('button')
  const n=document.createElement('span')
  n.textContent=String(Number(i)+1).padStart(2,'0')
  b.append(n,info[0])
  b.dataset.id=key
  b.onclick=()=>select(key)
  $('tabs').append(b)
}
$('status').textContent=connected.length?connected.length+' provider(s) configured. Live access is verified on use.':'Preview mode. Connect a provider in your terminal to generate.'
$('help').onclick=()=>$('guide').showModal()
$('close').onclick=()=>$('guide').close()
$('example').onclick=()=>{$('brief').value=examples[id];$('brief').focus()}
$('provider').onchange=changeProvider
$('composer').onsubmit=async e=>{
  e.preventDefault()
  if(locked)return
  const provider=$('provider').value,brief=$('brief').value.trim()
  if(!brief)return show('Enter a brief first.')
  if(!provider)return render(preview(brief))
  if(!confirm('Send this brief to '+provider+' using '+$('model').value+'? This request can incur charges.'))return
  locked=true
  const controls=[...document.querySelectorAll('#tabs button,form button,form select,form input,form textarea')]
  controls.forEach(c=>c.disabled=true)
  show('Generating… Keep this tab open. Video may take several minutes.')
  try{
    const r=await fetch('/generate',{method:'POST',headers:{'Content-Type':'application/json','X-Studio':'1'},
      body:JSON.stringify({tool:id,provider,brief,model:$('model').value,seconds:Number($('seconds').value),ratio:$('ratio').value})})
    const data=await r.json()
    if(!r.ok)return show(data.error)
    render(data)
  }catch{show('Connection interrupted. Check provider usage before retrying.')}
  finally{locked=false;controls.forEach(c=>c.disabled=false)}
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
select('rank')
