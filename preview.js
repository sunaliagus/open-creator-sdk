// The static preview has no network adapter, credential fields or server calls.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {tools,providers,kind} from './catalog.js'
const config={tools,providers,connected:[],kinds:Object.fromEntries(Object.keys(tools).map(id=>[id,kind(id)]))}
const read=path=>readFileSync(path,'utf8')
const local=read('web/app.js').replace(/\/\/ BEGIN LOCAL[\s\S]*?\/\/ END LOCAL/,()=> 'const config='+JSON.stringify(config)+'; async function api(){throw Error("Preview only")}\\n')
if(/fetch\s*\(|<\/script/i.test(local))throw Error('Unexpected code in preview')
const html=read('web/index.html')
  .replace('<link rel="stylesheet" href="/style.css"><script type="module" src="/app.js"></script>',()=>'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; media-src blob:; base-uri \'none\'; form-action \'none\'"><style>'+read('web/style.css')+'</style>')
  .replace('Settings','Set up locally')
  .replace('</body>',()=>'<script type="module">'+local+'</script></body>')
mkdirSync('dist',{recursive:true})
writeFileSync('dist/index.html',html+'\n<!--\n'+read('LICENSE')+'-->\n')
