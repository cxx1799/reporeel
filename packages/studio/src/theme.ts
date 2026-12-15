import {createHash} from 'node:crypto';import {z} from 'zod';import fs from 'node:fs/promises';import path from 'node:path';import sharp from 'sharp';
import {GithubClient,repositoryTree,discoverBranding,isProjectLogoPath,type Snapshot} from '@reporeel/repository';
import {createVideoTheme,defaultVideoTheme,toHsl,hsl,type VideoTheme} from '@reporeel/storyboard';
import type {StudioAsset} from './schema';
type ColorSignal={color:string;weight:number;path:string;url?:string;method:'style'|'logo'|'image'};
function usable(hex:string){const c=toHsl(hex);return c.s>.16&&c.l>.1&&c.l<.9;}
export function styleColors(text:string):{color:string;weight:number}[]{
 const found:{color:string;weight:number}[]=[];
 const normalize=(raw:string)=>{if(/^#[a-f0-9]{3}$/i.test(raw))return '#'+raw.slice(1).split('').map(c=>c+c).join('');if(/^#[a-f0-9]{6}$/i.test(raw))return raw.toLowerCase();const m=raw.match(/^(?:hsl\()?\s*([\d.]+)[ ,]+([\d.]+)%[ ,]+([\d.]+)%/i);if(m&&Number(m[2])<=100&&Number(m[3])<=100)return hsl(Number(m[1]),Number(m[2])/100,Number(m[3])/100);return;};
 // Parse literal color declarations only. No CSS/JS evaluation, URL resolution or SVG rendering.
 const declaration=/(?:--)?((?:color[-_])?(?:brand|primary|accent|theme)(?:[-_]?color)?(?:[-_][a-z0-9]+)?)["']?\s*[:=]\s*["']?\s*(#[a-f0-9]{3,8}\b|(?:hsl\()?\s*[\d.]+[ ,]+[\d.]+%[ ,]+[\d.]+%\)?)/gi;
 for(const m of text.matchAll(declaration)){const color=normalize(m[2]);if(color)found.push({color,weight:/brand|primary/i.test(m[1])?100:70});}
 return found.slice(0,32);
}
export function svgColors(text:string){const neutral:{color:string;weight:number}[]=[];const found:{color:string;weight:number}[]=[];for(const m of text.matchAll(/(?:fill|stroke|stop-color)\s*(?:=\s*["']|:\s*)(#[a-f0-9]{6}\b|#[a-f0-9]{3}\b)/gi)){let color=m[1].toLowerCase();if(color.length===4)color='#'+color.slice(1).split('').map(c=>c+c).join('');if(usable(color))found.push({color,weight:1});else neutral.push({color,weight:1});}return (found.length?found:neutral).slice(0,128);}
async function imageColors(input:Buffer|string,includeNeutral=false){
 const {data,info}=await sharp(input,{limitInputPixels:16_000_000}).resize(80,80,{fit:'inside'}).ensureAlpha().raw().toBuffer({resolveWithObject:true});const bins=new Map<string,number>(),neutrals=new Map<string,number>();
 for(let i=0;i<data.length;i+=info.channels){if(data[i+3]<200)continue;const hex='#'+[data[i],data[i+1],data[i+2]].map(v=>((v&0xe0)+16).toString(16).padStart(2,'0')).join('');if(usable(hex))bins.set(hex,(bins.get(hex)??0)+1);else if(toHsl(hex).l<.85)neutrals.set(hex,(neutrals.get(hex)??0)+1);}
 return [...(bins.size?bins:includeNeutral?neutrals:bins)].filter(([,count])=>count>=8).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([color,count])=>({color,weight:count/(info.width*info.height)}));
}
export async function inferRepositoryTheme(root:string,snapshot:Snapshot,assets:StudioAsset[],options:{allowNetwork?:boolean;client?:GithubClient}={}):Promise<VideoTheme>{
 const signals:ColorSignal[]=[],client=options.client??new GithubClient();const repo=snapshot.repository;
 const sourceUrl=(p:string)=>`${repo.url}/blob/${repo.commitSha}/${p.split('/').map(encodeURIComponent).join('/')}`;
 for(const doc of snapshot.documents.filter(d=>/\.(css|scss|sass)$|tailwind\.config\.[cm]?[jt]s$/i.test(d.path)))for(const c of styleColors(doc.text))signals.push({...c,path:doc.path,url:doc.url,method:'style'});
 const cache=path.join(root,'storage/branding-cache',createHash('sha256').update(`${repo.owner}/${repo.name}:${repo.commitSha}`).digest('hex')+'.json');
 const candidateSchema=z.array(z.object({path:z.string().min(1).max(1000),kind:z.enum(['style','logo'])}).strict()).max(4);
 let candidates=snapshot.brandingCandidates??[];
 if(options.allowNetwork&&!snapshot.brandingCandidates){
  try{candidates=candidateSchema.parse(JSON.parse(await fs.readFile(cache,'utf8')));}catch{
   try{const inventory=await repositoryTree(client,`/repos/${repo.owner}/${repo.name}`,repo.commitSha,Date.now()+40000);candidates=discoverBranding(inventory.tree,repo.name);await fs.mkdir(path.dirname(cache),{recursive:true});await fs.writeFile(cache,JSON.stringify(candidates));}catch{}
  }
 }

 if(options.allowNetwork){for(const item of candidates){
  if(item.kind==='logo'&&!isProjectLogoPath(item.path,repo.name))continue;
  if(snapshot.documents.some(d=>d.path===item.path)||item.path.startsWith('/')||item.path.includes('\\')||item.path.split('/').some(p=>!p||p==='.'||p==='..'))continue;
  try{const buffer=await client.bytes(`https://raw.githubusercontent.com/${repo.owner}/${repo.name}/${repo.commitSha}/${item.path.split('/').map(encodeURIComponent).join('/')}`,200000);let colors:{color:string;weight:number}[];
   if(item.kind==='style')colors=styleColors(new TextDecoder('utf-8',{fatal:true}).decode(buffer));
   else if(/\.svg$/i.test(item.path))colors=svgColors(new TextDecoder('utf-8',{fatal:true}).decode(buffer)).map(c=>({...c,weight:35}));
   else colors=(await imageColors(buffer,true)).map(c=>({...c,weight:60+30*c.weight}));
   for(const c of colors)signals.push({...c,path:item.path,url:sourceUrl(item.path),method:item.kind});
  }catch{/* Optional branding input cannot block project creation. */}
 }}
 for(const asset of assets.filter(a=>a.origin==='repository'&&a.mediaRole==='project'&&a.sourceCommitSha===repo.commitSha).slice(0,6)){
  try{const requested=path.resolve(root,asset.posterPath??asset.path);const resolved=await fs.realpath(requested),base=await fs.realpath(root);if(!resolved.startsWith(base+path.sep))continue;for(const c of await imageColors(resolved))signals.push({...c,weight:c.weight*(asset.sourceDocument?12:2),path:asset.sourcePath??asset.path,url:asset.sourceUrl,method:'image'});}catch{}
 }
 if(!signals.length)return structuredClone(defaultVideoTheme);
 // Aggregate nearby hues so antialiasing and gradients do not each compete as separate brands.
 const strongest=signals.some(c=>c.method==='style')?'style':signals.some(c=>c.method==='logo')?'logo':'image';
 const groups=new Map<number,{score:number;signals:ColorSignal[]}>();for(const c of signals.filter(c=>c.method===strongest)){const hue=toHsl(c.color);const key=hue.s<.12?-1:Math.round(hue.h/15)%24;const group=groups.get(key)??{score:0,signals:[]};group.score+=c.weight;group.signals.push(c);groups.set(key,group);}
 const winner=[...groups.values()].sort((a,b)=>b.score-a.score)[0];const seed=winner.signals.sort((a,b)=>b.weight-a.weight)[0];const sources=winner.signals.filter((c,i,all)=>all.findIndex(x=>x.path===c.path)===i).slice(0,4).map(c=>({path:c.path,...(c.url?{url:c.url}:{})}));
 return createVideoTheme(seed.color,seed.method,sources);
}
