import fs from 'node:fs/promises';
import path from 'node:path';
import { arg,command,readJson,root,within,writeJson } from './common';
import type { Manifest } from '../src/schema';
import { toSrt } from '../src/timing';
const folder=await within(path.join(root,'storage'),arg('--job','m1'));
const manifest:Manifest=await readJson(path.join(folder,'manifest.json'));
const probe=JSON.parse(await command('ffprobe',['-v','error','-show_streams','-show_format','-of','json',path.join(folder,'video.mp4')]));
const video=probe.streams.find((s:{codec_type:string})=>s.codec_type==='video');
const audio=probe.streams.find((s:{codec_type:string})=>s.codec_type==='audio');
if(!video||!audio||video.width!==1920||video.height!==1080)throw new Error('Video or audio stream invalid');
if(Math.abs(Number(probe.format.duration)-manifest.durationInFrames/manifest.fps)>.15)throw new Error('Video duration mismatches timeline');
if(video.avg_frame_rate!=='30/1'||!['yuv420p','yuvj420p'].includes(video.pix_fmt))throw new Error('Unexpected frame rate or pixel format');
let expectedStart=0;
for(const item of manifest.scenes){
 if(item.startFrame!==expectedStart)throw new Error('Scene gap or overlap');
 let end=0;
 for(const caption of item.captions){
  if(caption.startFrame!==end||caption.endFrame<=caption.startFrame||caption.endFrame>item.durationInFrames)throw new Error('Invalid caption range');
  end=caption.endFrame;
 }
 const duration=Number((await command('ffprobe',['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',path.join(folder,'public',item.audioPath)])).trim());
 if(Math.abs(duration-end/manifest.fps)>.01)throw new Error(`Caption/audio mismatch for ${item.scene.id}`);
 expectedStart+=item.durationInFrames;
}
if(expectedStart!==manifest.durationInFrames)throw new Error('Incorrect total duration');
const cues=manifest.scenes.flatMap(s=>s.captions.map(c=>({...c,startFrame:c.startFrame+s.startFrame,endFrame:c.endFrame+s.startFrame})));
if(await fs.readFile(path.join(folder,'captions.srt'),'utf8')!==toSrt(cues))throw new Error('Subtitle file differs from audio timeline');
await command('ffmpeg',['-hide_banner','-loglevel','error','-xerror','-i',path.join(folder,'video.mp4'),'-f','null','-'],180000);
await writeJson(path.join(folder,'verification.json'),{passed:true,fullDecode:true,sceneCount:manifest.scenes.length,captionCount:cues.length,subtitleMatchesTimeline:true,audioMatchesCaptionBoundaries:true,durationSeconds:Number(probe.format.duration),width:video.width,height:video.height,frameRate:video.avg_frame_rate,pixelFormat:video.pix_fmt,colorRange:video.color_range,createdAt:new Date().toISOString()});
console.log('Verified full video decode, streams, scene continuity, actual audio durations and SRT boundaries.');
