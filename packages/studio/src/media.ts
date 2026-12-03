import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { GithubClient,repositoryMediaCandidates,type Snapshot } from '@reporeel/repository';
import { command } from '../../video/scripts/common';
import type { StudioAsset } from './schema';
import {annotateAssets} from './media-policy';
export const MEDIA_LIMITS={maxAssets:6,maxFileBytes:10_000_000,maxTotalBytes:30_000_000,maxSeconds:12};
export async function collectMedia(root:string,folder:string,snapshot:Snapshot,existing:StudioAsset[]=[],client=new GithubClient()){
 existing=annotateAssets(snapshot,existing);const warnings:string[]=[],assets:StudioAsset[]=[];let received=0,blockedCount=0;const deadline=Date.now()+90000;
 let candidates;try{candidates=await repositoryMediaCandidates(snapshot,client);}catch{ return {assets,warnings:['素材目录暂时无法读取，可稍后重新收集；不影响脚本编辑。']};}
 for(const candidate of candidates){
  if(assets.length+existing.filter(a=>a.origin==='repository'&&a.mediaRole==='project').length>=MEDIA_LIMITS.maxAssets)break;
  if(candidate.mediaRole!=='project'){blockedCount++;continue;}
  const file=candidate.path,sha=snapshot.repository.commitSha;
  if(file.startsWith('/')||file.includes('\\')||file.split('/').some(p=>!p||p==='.'||p==='..')||!/^[-\w]+$/.test(snapshot.repository.owner)||!/^[-\w.]+$/.test(snapshot.repository.name))continue;
  const id='repo_'+createHash('sha256').update(`${sha}:${file}`).digest('hex').slice(0,20);if(existing.some(a=>a.id===id))continue;
  if(received>=MEDIA_LIMITS.maxTotalBytes||Date.now()>deadline){warnings.push('素材采集已达字节或时间上限，未遍历全部候选。');break;}
  const attemptLimit=Math.min(MEDIA_LIMITS.maxFileBytes,MEDIA_LIMITS.maxTotalBytes-received);
  const rawFile=path.join(folder,id+'.input'),output=path.join(folder,id+'.mp4'),poster=path.join(folder,id+'.png');
  try{
   const encoded=file.split('/').map(encodeURIComponent).join('/');
   const data=await client.bytes(`https://raw.githubusercontent.com/${snapshot.repository.owner}/${snapshot.repository.name}/${sha}/${encoded}`,attemptLimit);received+=data.length;
   const isVideo=/\.(mp4|webm)$/i.test(file);let width:number,height:number,animated=false,durationSeconds:number|undefined,webpFrames:{pages:number;delays:number[]}|undefined;
   if(isVideo){
    const mp4=data.length>12&&data.subarray(4,8).toString()==='ftyp',webm=data.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));if(!mp4&&!webm)throw new Error('not a supported video');
    await fs.writeFile(rawFile,data,{flag:'wx'});
    const probe=JSON.parse(await command('ffprobe',['-v','error','-protocol_whitelist','file,pipe','-show_streams','-show_format','-of','json',rawFile],15000));const stream=probe.streams.find((s:{codec_type:string})=>s.codec_type==='video');width=stream?.width;height=stream?.height;
    const seconds=Number(probe.format?.duration??stream?.duration);if(!Number.isFinite(seconds)||seconds<=0||seconds>120)throw new Error('video duration limit');durationSeconds=Math.min(seconds,MEDIA_LIMITS.maxSeconds);animated=true;
   }else{
    const info=await sharp(data,{limitInputPixels:16_000_000}).metadata();if(!['png','jpeg','webp','gif'].includes(info.format??''))throw new Error('unsupported image');width=info.width!;height=info.pageHeight??info.height!;animated=(info.pages??1)>1;
    if(animated){if(info.format==='webp')webpFrames={pages:info.pages!,delays:info.delay??[]};await fs.writeFile(rawFile,data,{flag:'wx'});durationSeconds=Math.min((info.delay??[]).reduce((a,b)=>a+b,0)/1000||MEDIA_LIMITS.maxSeconds,MEDIA_LIMITS.maxSeconds);}
    else await sharp(data,{limitInputPixels:16_000_000}).rotate().resize({width:1920,height:1080,fit:'inside',withoutEnlargement:true}).png().toFile(poster);
   }
   if(!width||!height||width<120||height<80||width*height>16_000_000)throw new Error('image dimensions outside limits');
   if(animated){
    let inputArgs=['-protocol_whitelist','file,pipe','-threads','1','-i',rawFile];let frameDir:string|undefined;
    try{if(webpFrames){
     if(webpFrames.pages>48||width*height*webpFrames.pages>96_000_000)throw new Error('animated WebP decoding limit');
     frameDir=await fs.mkdtemp(path.join(folder,id+'-frames-'));const entries:string[]=[];let elapsed=0,last='';
     for(let page=0;page<webpFrames.pages&&elapsed<MEDIA_LIMITS.maxSeconds;page++){const filename=`frame_${String(page).padStart(3,'0')}.png`;await sharp(data,{page,pages:1,limitInputPixels:16_000_000}).resize({width:1920,height:1080,fit:'inside',withoutEnlargement:true}).png().toFile(path.join(frameDir,filename));const seconds=Math.min(Math.max(.02,(webpFrames.delays[page]??100)/1000),MEDIA_LIMITS.maxSeconds-elapsed);entries.push(`file '${filename}'`,`duration ${seconds}`);elapsed+=seconds;last=filename;}
     entries.push(`file '${last}'`);const list=path.join(frameDir,'frames.txt');await fs.writeFile(list,entries.join('\n'));inputArgs=['-f','concat','-safe','1','-i',list];durationSeconds=elapsed;
    }
    await command('ffmpeg',['-hide_banner','-loglevel','error','-y',...inputArgs,'-t',String(durationSeconds),'-an','-sn','-dn','-vf','scale=1920:1080:force_original_aspect_ratio=decrease:force_divisible_by=2,fps=24,setsar=1','-frames:v','288','-c:v','libx264','-threads','1','-preset','fast','-pix_fmt','yuv420p','-movflags','+faststart',output],45000);
    }finally{if(frameDir)await fs.rm(frameDir,{recursive:true,force:true});}
    await command('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',output,'-frames:v','1',poster],15000);
    durationSeconds=Number((await command('ffprobe',['-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',output],10000)).trim());
   }
   const metadata=await sharp(poster).metadata();const normalized=await fs.readFile(animated?output:poster);
   assets.push({id,path:path.relative(root,animated?output:poster),description:candidate.description,license:'仓库公开素材，授权未自动确认；发布前核对原仓库及素材许可证。',width:metadata.width!,height:metadata.height!,sha256:createHash('sha256').update(normalized).digest('hex'),createdAt:new Date().toISOString(),origin:'repository',mediaRole:candidate.mediaRole,roleReason:candidate.roleReason,referenceContext:candidate.referenceContext,mediaType:animated?'video':'image',...(animated?{durationSeconds,posterPath:path.relative(root,poster)}:{}),sourceUrl:`${snapshot.repository.url}/blob/${sha}/${encoded}`,sourcePath:file,sourceCommitSha:sha,sourceDocument:candidate.referencedBy});
  }catch{received+=attemptLimit;warnings.push(`未使用 ${file}：读取、格式或资源限额检查未通过。`);await Promise.all([output,poster].map(p=>fs.rm(p,{force:true})));}
  finally{await fs.rm(rawFile,{force:true});}
 }
 if(blockedCount)warnings.push(`已排除 ${blockedCount} 份第三方或归属未确认的目录素材；可在素材库查看已有文件的归属说明。`);
 if(!assets.length&&!existing.length)warnings.push('当前限额范围内没有可用仓库素材，仍可上传图片或使用源码画面。外链、SVG、徽章和超限素材不会导入。');
 return {assets,warnings};
}
