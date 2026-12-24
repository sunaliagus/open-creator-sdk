// Credential names, fixed hosts and read-only connection probes.
export const registry={
  openai:['OPENAI_API_KEY','https://api.openai.com/v1','/models'],
  claude:['ANTHROPIC_API_KEY','https://api.anthropic.com/v1','/models'],
  gemini:['GEMINI_API_KEY','https://generativelanguage.googleapis.com/v1beta','/models'],
  grok:['XAI_API_KEY','https://api.grok.com/v1','/models'],
  deepseek:['DEEPSEEK_API_KEY','https://api.deepseek.com','/models'],
  openrouter:['OPENROUTER_API_KEY','https://openrouter.ai/api/v1','/key'],
  mistral:['MISTRAL_API_KEY','https://api.mistral.ai/v1','/models'],
  groq:['GROQ_API_KEY','https://api.groq.com/openai/v1','/models'],
  ollama:['OLLAMA_LOCAL','http://127.0.0.1:11434/v1','/models'],
  elevenlabs:['ELEVENLABS_API_KEY','https://api.elevenlabs.io/v1','/models'],
  stability:['STABILITY_API_KEY','https://api.stability.ai','/v1/user/account'],
  replicate:['REPLICATE_API_TOKEN','https://api.replicate.com/v1','/account'],
  together:['TOGETHER_API_KEY','https://api.together.xyz/v1','/models'],
  fal:['FAL_KEY','https://queue.fal.run',''],
  pollinations:['POLLINATIONS_FREE','https://text.pollinations.ai','/models']
}
// Providers that never send a credential. Pollinations is free and keyless;
// set POLLINATIONS_FREE=0 to disable it. Ollama stays opt-in local.
export const keyless=new Set(['ollama','pollinations'])
// Extra fixed origins a provider may be contacted on (never user-supplied).
export const altOrigins={pollinations:['https://image.pollinations.ai']}
export const chat=new Set(['deepseek','openrouter','mistral','groq','ollama','together','pollinations'])
export const validModel=id=>typeof id==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.:+-]*(\/[a-zA-Z0-9][a-zA-Z0-9_.:+-]*)*$/.test(id)&&id.length<=160
export const validProvider=p=>typeof p==='string'&&Object.hasOwn(registry,p)
export function auth(p,k){
  if(p==='ollama'||p==='pollinations')return {}
  if(p==='fal')return {Authorization:'Key '+k}
  if(p==='claude')return {'x-api-key':k,'anthropic-version':'2026-10-21'}
  if(p==='gemini')return {'x-goog-api-key':k,'Api-Revision':'2026-05-20'}
  if(p==='elevenlabs')return {'xi-api-key':k}
  return {Authorization:'Bearer '+k}
}
