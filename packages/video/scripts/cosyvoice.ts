import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { cloudPost,type CloudSettings } from '../../studio/src/cloud';
import { command } from './common';
import type { Caption } from '@reporeel/storyboard';
const wordSchema=z.object({text:z.string().min(1).max(100),begin_index:z.number().int().nonnegative(),end_index:z.number().int().positive(),begin_time:z.number().nonnegative(),end_time:z.number().positive()});
type Word=z.infer<typeof wordSchema>;
export interface SpeechData{pcm:Buffer;words:Word[];requestId?:string}
// HTTP SSE transport: PCM chunks are appended in order, never fetched from arbitrary audio URLs.
export async function readSpeechStream(response:Response):Promise<SpeechData>{
 if(!response.body||!response.headers.get('content-type')?.includes('text/event-stream'))throw new Error('CosyVoice did not return an SSE audio stream');
 const reader=response.body.getReader(),decoder=new TextDecoder(),chunks:Buffer[]=[],words=new Map<string,Word>();let pending='',bytes=0,wireBytes=0,stopped=false,requestId:string|undefined;
 function event(block:string){const data=block.split('\n').filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trim()).join('\n');if(!data||data==='[DONE]')return;const value=JSON.parse(data);if(value.code)throw new Error('CosyVoice stream returned a provider error; not retried');const output=value.output;if(!output)throw new Error('Invalid CosyVoice event');if(typeof value.request_id==='string')requestId=value.request_id.slice(0,128);if(output.audio?.data){const chunk=Buffer.from(output.audio.data,'base64');bytes+=chunk.length;if(bytes>12_000_000)throw new Error('Speech audio limit exceeded');chunks.push(chunk);}for(const raw of output.sentence?.words??[]){const word=wordSchema.parse(raw);if(word.end_time<=word.begin_time)throw new Error('Invalid speech timestamps');words.set(`${output.sentence.index}:${word.begin_index}:${word.end_index}`,word);}if(output.finish_reason==='stop')stopped=true;}
 try{while(!stopped){const {done,value}=await reader.read();if(done)break;wireBytes+=value.length;if(wireBytes>24_000_000)throw new Error('Speech response limit exceeded');pending+=decoder.decode(value,{stream:true}).replace(/\r/g,'');let end:number;while((end=pending.indexOf('\n\n'))>=0){const block=pending.slice(0,end);pending=pending.slice(end+2);event(block);}if(pending.length>20_000_000)throw new Error('Speech event limit exceeded');}pending+=decoder.decode();if(pending.trim())event(pending);}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 if(!stopped||!bytes||bytes%2||!words.size)throw new Error('Incomplete speech or missing word timestamps; no estimated alignment used');
 const result=[...words.values()].sort((a,b)=>a.begin_time-b.begin_time);let end=0;for(const word of result){if(word.begin_time<end-20||word.end_time>bytes/48+150)throw new Error('Speech timestamps do not match PCM duration');end=word.end_time;}
 return {pcm:Buffer.concat(chunks),words:result,requestId};
}
export function speechCaptions(words:Word[],frames:number,fps=30):Caption[]{
 const groups:{text:string;start:number}[]=[];let group:{text:string;start:number}|undefined;
 for(const word of words){if(word.text.length>30)throw new Error('Speech subtitle word exceeds layout limit');if(!group||group.text.length+word.text.length>30||/[。！？.!?]$/.test(group.text)){group={text:word.text,start:Math.floor(word.begin_time/1000*fps)};groups.push(group);}else group.text+=word.text;}
 if(!groups.length||groups.length>frames)throw new Error('Missing subtitle timing');
 const result:Caption[]=[];let cursor=0;for(let i=0;i<groups.length;i++){const end=i===groups.length-1?frames:Math.max(cursor+1,Math.min(frames-(groups.length-i-1),groups[i+1].start));result.push({text:groups[i].text,startFrame:cursor,endFrame:end});cursor=end;}return result;
}
export class CosyVoiceSpeech{
 name='aliyun-cosyvoice-v3-flash';
 constructor(private root:string,private settings:CloudSettings,private fetcher:typeof fetch=fetch){}
 async synthesizeScene(text:string,output:string){
  const spec={model:'cosyvoice-v3-flash',input:{text,voice:this.settings.voice,format:'pcm',sample_rate:24000,rate:this.settings.rate,word_timestamp_enabled:true}};
  // Scope the cache to the configured account without storing the key.
  const hash=createHash('sha256').update(JSON.stringify({spec,account:createHash('sha256').update(this.settings.apiKey).digest('hex'),version:1})).digest('hex');const cache=path.join(this.root,'storage/tts-cache/cosyvoice');await fs.mkdir(cache,{recursive:true});const cached=path.join(cache,hash+'.wav'),meta=cached+'.json';let data:{words:Word[];requestId?:string};let cacheHit=false;
  try{data=JSON.parse(await fs.readFile(meta,'utf8'));data.words.forEach(w=>wordSchema.parse(w));await fs.access(cached);cacheHit=true;}catch{
   const response=await cloudPost(this.settings,'/api/v1/services/audio/tts/SpeechSynthesizer',spec,true,this.fetcher);const speech=await readSpeechStream(response);const pcm=cached+'.pcm',tmp=cached+'.tmp.wav';try{await fs.writeFile(pcm,speech.pcm);await command('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','s16le','-ar','24000','-ac','1','-i',pcm,'-ar','48000',tmp]);await fs.rename(tmp,cached);data={words:speech.words,requestId:speech.requestId};await fs.writeFile(meta,JSON.stringify(data));}finally{await fs.rm(pcm,{force:true});await fs.rm(tmp,{force:true});}
  }
  await fs.copyFile(cached,output);return {cacheHit,words:data.words,requestId:data.requestId,providerChargeUsd:null};
 }
}
