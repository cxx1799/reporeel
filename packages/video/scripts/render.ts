import fs from 'node:fs/promises';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { renderMedia,selectComposition } from '@remotion/renderer';
import { arg,command,readJson,root,within,writeJson } from './common';
import type { Manifest } from '../src/schema';
const started=performance.now();
const folder=await within(path.join(root,'storage'),arg('--job','m1'));
const manifest:Manifest=await readJson(path.join(folder,'manifest.json'));
const target=path.join(folder,'video.mp4');try{await fs.access(target);throw new Error('video.mp4 already exists; choose another job or remove it explicitly.');}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
const executable=process.env.BROWSER_EXECUTABLE??(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined);
const concurrency=Number(process.env.REPOREEL_RENDER_CONCURRENCY??'2');
if(!Number.isInteger(concurrency)||concurrency<1||concurrency>4)throw new Error('Render concurrency must be an integer between 1 and 4');
let peakRss=process.memoryUsage().rss;const interval=setInterval(()=>{peakRss=Math.max(peakRss,process.memoryUsage().rss);},250);
try{
 const serveUrl=await bundle({entryPoint:path.join(root,'packages/video/src/Root.tsx'),publicDir:path.join(folder,'public'),outDir:path.join(folder,'bundle'),onProgress:p=>{if(p===100)console.log('Video bundle ready');}});
 const inputProps={manifest};const composition=await selectComposition({serveUrl,id:'RepoReel',inputProps,browserExecutable:executable});
 let last=-1;
 await renderMedia({composition,serveUrl,inputProps,browserExecutable:executable,codec:'h264',audioCodec:'aac',pixelFormat:'yuv420p',crf:20,concurrency,timeoutInMilliseconds:90000,outputLocation:path.join(folder,'video.partial.mp4'),onProgress:({progress})=>{const bucket=Math.floor(progress*10);if(bucket!==last){console.log(`Render ${Math.round(progress*100)}%`);last=bucket;}}});
 const probe=JSON.parse(await command('ffprobe',['-v','error','-show_streams','-show_format','-of','json',path.join(folder,'video.partial.mp4')]));
 const video=probe.streams.find((s:{codec_type:string})=>s.codec_type==='video');const audio=probe.streams.find((s:{codec_type:string})=>s.codec_type==='audio');
 if(video?.width!==1920||video?.height!==1080||!audio||Math.abs(Number(probe.format.duration)-manifest.durationInFrames/manifest.fps)>.15)throw new Error('Rendered file failed media validation');
 await fs.rename(path.join(folder,'video.partial.mp4'),target);
 await writeJson(path.join(folder,'render-report.json'),{renderSeconds:(performance.now()-started)/1000,nodePeakRssBytes:peakRss,memoryScope:'Node process RSS only; external /usr/bin/time -l metrics are reported separately, not as aggregate simultaneous browser memory.',durationSeconds:Number(probe.format.duration),width:video.width,height:video.height,videoCodec:video.codec_name,pixelFormat:video.pix_fmt,colorRange:video.color_range,audioCodec:audio.codec_name,fps:video.avg_frame_rate,bytes:Number(probe.format.size),createdAt:new Date().toISOString()});
 console.log(`Validated video: ${target}`);
}finally{clearInterval(interval);}
