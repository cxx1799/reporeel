import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { command,root } from './common';
export interface SpeechProvider { name:string; synthesize(text:string,output:string):Promise<{cacheHit:boolean;providerChargeUsd:number|null}> }
export class MacOSSay implements SpeechProvider {
 name='macos-say';
 constructor(private voice='Tingting',private rate=185){}
 async synthesize(text:string,output:string){
  if(process.platform!=='darwin')throw new Error('macos-say requires macOS. Use --tts openai on other platforms.');
  const key=createHash('sha256').update(JSON.stringify({text,voice:this.voice,rate:this.rate,v:1})).digest('hex');
  const cache=path.join(root,'storage/tts-cache');await fs.mkdir(cache,{recursive:true});const cached=path.join(cache,`${key}.wav`);
  let cacheHit=false;try{await fs.access(cached);cacheHit=true;}catch{}
  if(!cacheHit){
   const input=path.join(cache,`${key}.txt`),aiff=path.join(cache,`${key}.aiff`),tmp=path.join(cache,`${key}.tmp.wav`);
   await fs.writeFile(input,text);
   try{await command('/usr/bin/say',['-v',this.voice,'-r',String(this.rate),'-f',input,'-o',aiff]);await command('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',aiff,'-ar','48000','-ac','1',tmp]);const duration=Number((await command('ffprobe',['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',tmp])).trim());if(!Number.isFinite(duration)||duration<=0)throw new Error('Speech service returned empty audio. Check voice availability and macOS service permissions.');await fs.rename(tmp,cached);}
   finally{await Promise.all([input,aiff,tmp].map(p=>fs.rm(p,{force:true})));}
  }
  await fs.copyFile(cached,output);return {cacheHit,providerChargeUsd:0};
 }
}
export class OpenAISpeech implements SpeechProvider {
 name='openai';
 async synthesize(text:string,output:string){
  const key=process.env.OPENAI_API_KEY;if(!key)throw new Error('OPENAI_API_KEY is required for --tts openai');
  const response=await fetch('https://api.openai.com/v1/audio/speech',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({model:process.env.TTS_MODEL??'tts-1',voice:process.env.TTS_VOICE??'alloy',input:text,response_format:'wav'}),signal:AbortSignal.timeout(60000)});
  if(!response.ok)throw new Error(`Speech provider returned HTTP ${response.status}; request not retried to avoid duplicate billing.`);
  await fs.writeFile(output,Buffer.from(await response.arrayBuffer()));return {cacheHit:false,providerChargeUsd:null};
 }
}
