export type Provider = 'openai'|'claude'|'gemini'|'grok'|'deepseek'|'openrouter'|'mistral'|'groq'|'ollama'|'elevenlabs'|'stability'|'replicate'|'together'|'fal'|'pollinations'
export type Template = 'rank'|'story'|'lyric'|'book'|'affiliate'|'pixel'|'reel'
export type Tool = Template|'speech'
export type Environment = Record<string,string|undefined>
export const tools: Record<Template,[string,string,string,string]>
export const providers: Record<Provider,Partial<Record<'text'|'image'|'video'|'speech',string>>>
export function configured(env?:Environment): Provider[]
export interface Pricing {
  inputPerMillion?:number
  outputPerMillion?:number
  outputTokens?:number
  fixedUSD?:number
}
export function estimate(brief:string, pricing?:Pricing): number|null
export interface Target {provider:Provider; model?:string; estimateUSD?:number}
export interface Input extends Target {
  tool:Tool
  brief:string
  voice?:string
  ratio?:'16:9'|'9:16'|'1:1'
  seconds?:5|8|10
}
export interface Usage {input:number;output:number;total:number}
export type Result = {type:'text';text:string;usage?:Usage}|{type:'image'|'video'|'audio';url:string}
export interface Catalog {provider:Provider;models:string[];source:'catalog'|'preset'}
export interface Options {
  signal?:AbortSignal
  onDelta?:(chunk:string)=>void
  onJob?:(id:string)=>void
  remote?:string
  fallback?:Target
  approveFallback?:(request:{from:Provider;to:Provider;model?:string;estimateUSD?:number})=>boolean|Promise<boolean>
}
export interface Creator {
  connected:Provider[]
  testConnection(provider:Provider,options?:{signal?:AbortSignal}):Promise<Catalog>
  discover(provider:Provider,options?:{signal?:AbortSignal}):Promise<Catalog>
  generate(input:Input,options?:Options):Promise<Result>
  usage():Usage & {requests:number;reservedUSD:number;limitUSD:number|null}
  setLimit(usd:number):void
  checkContent(value:unknown):number
}
export function createCreator(options?:{env?:Environment;limitUSD?:number}):Creator
export interface Job {
  id:string
  state:'queued'|'running'|'done'|'failed'|'cancelled'
  provider:Provider
  tool:Tool
  model?:string
  error?:string
  hasRemote:boolean
  canResume:boolean
}
export interface Queue {
  submit(input:Input):string
  read(id:string):Job & {input:Input;result?:Result;partial:string}
  list():Job[]
  cancel(id:string):void
  resume(id:string,approved:boolean):string
  clear():void
}
export function createQueue(client:Creator):Queue
