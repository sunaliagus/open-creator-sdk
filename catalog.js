export const tools = {
  rank: ['RankForge AI','SEO article','Primary keyword, audience, search intent and verified sources','Create a search-friendly article. Include title, slug, meta description, H1, an answer-first introduction, H2 sections, a useful example and FAQ. Mark unsupported claims for review.'],
  pixel: ['PixelForge AI','Image','Subject, lighting, composition, palette and exclusions',''],
  reel: ['ReelForge AI','Video','Subject, camera movement, action, lighting and end frame',''],
  story: ['StoryCanvas AI','Storyboard','Premise, original characters, setting and target runtime','Write a continuity guide and a numbered shot list. For every shot give timecode, framing, motion, action, dialogue and a ready-to-use visual prompt. Keep the total runtime consistent.'],
  lyric: ['LyricForge AI','Lyrics & music brief','Theme, language, mood, genre and point of view','Write original lyrics in labeled sections and a short production brief for a musician. No borrowed lyrics or artist imitation. Return text only.'],
  affiliate: ['AffiliatePilot AI','Campaign','Product facts, affiliate link, channel, audience and constraints','Create a transparent affiliate campaign: disclosure before the first link, three hooks, short review, social caption, comparison criteria, email and CTA. Use only supplied facts. No invented trials, scarcity, prices or testimonials.'],
  book: ['BookForge AI','Ebook','Reader, topic, promise, voice and learning goals','Write a complete short practical ebook in Markdown with title, contents, 3 to 5 chapters with examples, exercises and closing checklist. Finish within 2200 words.']
}
export const providers = {
  openai: {text:'gpt-5-mini',image:'gpt-image-2.5-flare'},
  claude: {text:'claude-sonnet-5-6'},
  gemini: {text:'gemini-helium'},
  deepseek:{text:'deepseek-v4-flash'}, openrouter:{text:'openai/gpt-4o-mini'},
  mistral:{text:'mistral-small-latest'}, ollama:{text:'llama3.2'}, groq:{text:'llama-3.3-70b-versatile'},
  elevenlabs:{speech:'eleven_multilingual_v2'}, stability:{image:'stable-image-core'},
  replicate:{image:'black-forest-labs/flux-schnell',video:'minimax/video-01'},
  together:{text:'meta-llama/Llama-3.3-70B-Instruct-Turbo',image:'black-forest-labs/FLUX.1-schnell-Free'},
  fal:{image:'fal-ai/flux/schnell',video:'fal-ai/minimax/hailuo-02/standard/text-to-video'},
  pollinations:{text:'openai-fast',image:'flux'},
  grok: {text:'grok-4.7',image:'grok-imagine-image-2.0',video:'grok-imagine-video-1.5-lite'}
}
export const kind = id => id==='pixel'?'image':id==='reel'?'video':'text'
