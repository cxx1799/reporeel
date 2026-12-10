import fs from 'node:fs/promises';
import path from 'node:path';
import { storyboardSchema,type Manifest } from '../src/schema';
import {motionTiming} from '../src/motion';
import {defaultVideoTheme,sceneAssetIds} from '@reporeel/storyboard';
import { FPS,secondsToFrames,toSrt } from '../src/timing';
import { arg,assertEmptyOutput,command,readJson,root,within,writeJson } from './common';
import { MacOSSay,OpenAISpeech } from './tts';
import { CosyVoiceSpeech,speechCaptions } from './cosyvoice';
import { readCloudSettings,requireCloud,paidTask,speechReserve,cloudSettingsSchema } from '../../studio/src/cloud';
const started=performance.now();
const input=await within(root,arg('--input','examples/storyboard.json'));
const output=path.resolve(root,arg('--out','storage/m1'));
if(!output.startsWith(path.join(root,'storage')+path.sep))throw new Error('Output must be a subdirectory of storage/');
const board=storyboardSchema.parse(await readJson(input));
// Resolve and verify all inputs before any paid speech request.
const assets=new Map<string,string>();
for(const asset of board.assets){if(asset.origin==='repository'&&asset.mediaRole!==undefined&&asset.mediaRole!=='project')throw new Error('Repository image ownership is unconfirmed. Recollect and review assets before paid speech.');const p=await within(root,asset.path);if(asset.mediaType==='video'){if(path.extname(p)!=='.mp4'||!asset.durationSeconds||!asset.posterPath)throw new Error('Invalid normalized video asset');await within(root,asset.posterPath);}else if(!['.png','.jpg','.jpeg','.webp'].includes(path.extname(p).toLowerCase()))throw new Error('Only normalized raster/video assets are supported');assets.set(asset.id,p);}
for(const source of board.sources){const p=await within(root,source.path);const lines=(await fs.readFile(p,'utf8')).split('\n');if(source.endLine>lines.length)throw new Error(`Source range exceeds ${source.path}`);}
for(const scene of board.scenes){if(scene.layout!=='explainer')continue;for(const page of scene.pages??[]){const source=board.sources.find(s=>s.id===page.sourceId)!;const content=(await fs.readFile(await within(root,source.path),'utf8')).split('\n');if(page.startLine+page.lines.length-1>content.length||JSON.stringify(content.slice(page.startLine-1,page.startLine-1+page.lines.length))!==JSON.stringify(page.lines))throw new Error('Source page differs from frozen source text');}}
const ttsName=arg('--tts','cosyvoice');
if(!['macos-say','openai','cosyvoice'].includes(ttsName))throw new Error('Unknown TTS provider');
const characters=board.scenes.flatMap(s=>s.narration).join('').length;
const maxChars=Number(arg('--max-characters','1200'));
if(!Number.isFinite(maxChars)||characters>maxChars)throw new Error('Speech character budget exceeded');
if(ttsName!=='macos-say'&&!process.argv.includes('--allow-paid-tts'))throw new Error('Paid TTS requires --allow-paid-tts; check provider prices before running.');
const rate=Number(arg('--rate','185'));
if(!Number.isFinite(rate)||rate<80||rate>300)throw new Error('Speech rate must be between 80 and 300');
const provider=ttsName==='macos-say'?new MacOSSay(arg('--voice','Tingting'),rate):new OpenAISpeech();
const cloud=ttsName==='cosyvoice'?requireCloud(process.env.REPOREEL_CLOUD_SETTINGS?cloudSettingsSchema.parse(JSON.parse(process.env.REPOREEL_CLOUD_SETTINGS)):await readCloudSettings(root)):null;
const cloudProvider=cloud?new CosyVoiceSpeech(root,cloud):null;
await assertEmptyOutput(output);
const publicDir=path.join(output,'public');await fs.mkdir(path.join(publicDir,'audio'),{recursive:true});await fs.mkdir(path.join(publicDir,'images'),{recursive:true});
const manifest:Manifest={theme:board.theme??defaultVideoTheme,schemaVersion:1,title:board.title,revision:board.revision,fps:FPS,width:1920,height:1080,durationInFrames:0,scenes:[],provenanceLabel:board.project.kind==='local-demo'?'本地项目开发预览 · 手写分镜':'基于固定版本资料 · 非实际运行录屏'};
let cacheHits=0;let charge:number|null=0;
const prepareScenes=async()=>{
for(const scene of board.scenes){
 console.log(`Preparing ${scene.id} (${scene.narration.length} cues)`);
 const captions=[];let words:{text:string;begin_time:number;end_time:number}[]|undefined;let cursor=0;const segments=[];
 if(cloudProvider){
 const raw=path.join(output,`${scene.id}-whole.wav`);const result=await cloudProvider.synthesizeScene(scene.narration.join(''),raw);cacheHits+=Number(result.cacheHit);charge=null;words=result.words;
 const seconds=Number((await command('ffprobe',['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',raw])).trim());
 cursor=secondsToFrames(seconds);captions.push(...speechCaptions(result.words,cursor));segments.push({file:raw,frames:cursor});
}else for(let i=0;i<scene.narration.length;i++){
  const outputAudio=path.join(output,`${scene.id}-${i}.wav`);const result=await provider.synthesize(scene.narration[i],outputAudio);cacheHits+=Number(result.cacheHit);charge=charge===null||result.providerChargeUsd===null?null:charge+result.providerChargeUsd;
  const seconds=Number((await command('ffprobe',['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',outputAudio])).trim());
  const frames=secondsToFrames(seconds);captions.push({text:scene.narration[i],startFrame:cursor,endFrame:cursor+frames});segments.push({file:outputAudio,frames});cursor+=frames;
 }
 const audioPath=`audio/${scene.id}.wav`;
 // Each cue is padded to its frame boundary, so caption and audio timings cannot drift.
 const filter=segments.map((s,i)=>`[${i}:a]aresample=48000,apad,atrim=duration=${s.frames/FPS},asetpts=PTS-STARTPTS[a${i}]`).join(';')+';'+segments.map((_,i)=>`[a${i}]`).join('')+`concat=n=${segments.length}:v=0:a=1[out]`;
 await command('ffmpeg',['-hide_banner','-loglevel','error','-y',...segments.flatMap(s=>['-i',s.file]),'-filter_complex',filter,'-map','[out]','-ar','48000','-ac','1',path.join(publicDir,audioPath)]);
 let imagePath:string|undefined,videoPath:string|undefined,visualDurationSeconds:number|undefined;let imageLabel:string|undefined;
 const assetId=sceneAssetIds(scene)[0];if(assetId){const source=assets.get(assetId)!,asset=board.assets.find(a=>a.id===assetId)!;imageLabel=asset.origin==='repository'?'仓库公开素材 · 非本次运行录屏':board.project.kind==='repository'?'用户提供图片 · 未验证对应功能':undefined;if(asset.mediaType==='video'){videoPath=`images/${assetId}.mp4`;imagePath=`images/${assetId}.png`;visualDurationSeconds=asset.durationSeconds;await fs.copyFile(source,path.join(publicDir,videoPath));await fs.copyFile(await within(root,asset.posterPath!),path.join(publicDir,imagePath));}else{imagePath=`images/${assetId}${path.extname(source)}`;await fs.copyFile(source,path.join(publicDir,imagePath));}}
 manifest.scenes.push({motion:motionTiming(scene,cursor,captions,words,FPS),scene,startFrame:manifest.durationInFrames,durationInFrames:cursor+12,audioPath,imagePath,imageLabel,videoPath,visualDurationSeconds,captions});manifest.durationInFrames+=cursor+12;
 await Promise.all(segments.map(s=>fs.rm(s.file)));
}
};
if(cloud)await paidTask(root,cloud,'speech',speechReserve(board.scenes.flatMap(s=>s.narration).join('')),prepareScenes);else await prepareScenes();
await writeJson(path.join(output,'manifest.json'),manifest);
await writeJson(path.join(output,'sources.json'),{project:board.project,revision:board.revision,theme:manifest.theme,sources:board.sources,claims:board.claims,assets:board.assets});
const cues=manifest.scenes.flatMap(s=>s.captions.map(c=>({...c,startFrame:c.startFrame+s.startFrame,endFrame:c.endFrame+s.startFrame})));
await fs.writeFile(path.join(output,'captions.srt'),toSrt(cues));
await writeJson(path.join(output,'prepare-report.json'),{provider:cloudProvider?.name??provider.name,characters,cacheHits,providerChargeUsd:charge,costNote:charge===null?'Check provider billing. Beijing CosyVoice reference price: CNY 1 / 10,000 characters; task uses a conservative reserve, not an actual charge.':'Local speech, no provider API charge; electricity and hardware excluded.',prepareSeconds:(performance.now()-started)/1000,durationSeconds:manifest.durationInFrames/FPS,targetSeconds:board.targetDurationSeconds,captionTiming:cloud?'Whole scene speech; provider word timestamps grouped into captions, gaps held to the next cue; measured PCM duration padded once to frame boundary.':'One synthesized utterance per caption; measured WAV durations rounded up to frame boundaries.',createdAt:new Date().toISOString()});
console.log(`Prepared ${(manifest.durationInFrames/FPS).toFixed(2)} seconds → ${path.relative(root,output)}`);
