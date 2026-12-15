import { z } from 'zod';
import {explanationSchema,explanationErrors,type MotionTiming} from './motion';
export * from './motion';
import {videoThemeSchema,type VideoTheme} from './theme';
export * from './theme';
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const shortText = z.string().trim().min(1).max(28);
const base = {
  id, revision: z.number().int().positive(), title: shortText,
  eyebrow: z.string().max(50).optional(),
  narration: z.array(z.string().min(1).max(30).refine(s=>Boolean(s.trim()),"Narration must contain text")).min(1).max(30),
  claimIds: z.array(id).default([]),
};
export const sceneSchema = z.discriminatedUnion('layout', [
  z.object({...base,layout:z.literal('explainer'),...explanationSchema.shape}),
  z.object({ ...base, layout: z.literal('title'), subtitle: z.string().max(120), bullets: z.array(z.string().max(36)).max(3) }),
  z.object({ ...base, layout: z.literal('screenshot'), assetId: id, caption: z.string().max(100) }),
  z.object({ ...base, layout: z.literal('code'), filename: z.string().max(80), code: z.array(z.string().max(92).refine(line => [...line].reduce((n,c) => n + (c.charCodeAt(0)>255?2:1),0)<=106, 'Code line is too wide')).min(1).max(13), highlightLines: z.array(z.number().int().min(1).max(13)).default([]) }),
  z.object({ ...base, layout: z.literal('diagram'), nodes: z.array(z.object({ id, label: z.string().max(16), detail: z.string().max(24) })).min(2).max(4), note: z.string().max(100) }),
]);
export const storyboardSchema = z.object({
  visualQuality:z.enum(['model','mixed','source-fallback']).optional(),recoveredSceneIds:z.array(id).max(20).optional(),
  visualWarnings:z.array(z.string().max(220)).max(40).optional(),
  schemaVersion: z.literal(1), revision: z.number().int().positive(),
  theme:videoThemeSchema.optional(),
  title: z.string().min(1).max(80), language: z.enum(['zh-CN','en-US']),
  audience: z.string().min(1).max(200), targetDurationSeconds: z.number().min(10).max(180),
  project: z.object({name:z.string().max(80), version:z.string().max(60), kind:z.enum(['local-demo','repository']), repositoryUrl:z.string().url().optional(), commitSha:z.string().regex(/^[a-f0-9]{40}$/).optional()}),
  sources: z.array(z.object({id, path:z.string().min(1), startLine:z.number().int().positive(), endLine:z.number().int().positive(), url:z.string().url().optional()})),
  claims: z.array(z.object({id,text:z.string().min(1),kind:z.enum(['fact','inference']),sourceIds:z.array(id).min(1)})),
  assets: z.array(z.object({id,path:z.string().min(1),description:z.string().min(1),license:z.string().min(1),origin:z.enum(['repository','user']).optional(),mediaRole:z.enum(['project','third-party','unknown']).optional(),roleReason:z.string().optional(),referenceContext:z.string().optional(),mediaType:z.enum(['image','video']).optional(),durationSeconds:z.number().positive().max(12.1).optional(),posterPath:z.string().optional(),sourceUrl:z.string().url().optional(),sourcePath:z.string().optional(),sourceCommitSha:z.string().regex(/^[a-f0-9]{40}$/).optional(),sourceDocument:z.object({path:z.string(),line:z.number().int().positive()}).optional()})),
  scenes:z.array(sceneSchema).min(1).max(20),
}).superRefine((value,ctx)=>{
  const duplicate=(items:{id:string}[],label:string)=>{if(new Set(items.map(x=>x.id)).size!==items.length)ctx.addIssue({code:'custom',message:`Duplicate ${label} ID`});};
  duplicate(value.scenes,'scene');duplicate(value.assets,'asset');duplicate(value.sources,'source');duplicate(value.claims,'claim');
  const sourceIds=new Set(value.sources.map(x=>x.id)), claimIds=new Set(value.claims.map(x=>x.id)),assetIds=new Set(value.assets.map(x=>x.id));
  for(const source of value.sources)if(source.endLine<source.startLine)ctx.addIssue({code:'custom',message:'Invalid source lines'});
  for(const claim of value.claims)for(const ref of claim.sourceIds)if(!sourceIds.has(ref))ctx.addIssue({code:'custom',message:`Missing source ${ref}`});
  for(const asset of value.assets){if(asset.mediaType==='video'&&(!asset.durationSeconds||!asset.posterPath))ctx.addIssue({code:'custom',message:'Video asset requires duration and poster'});if(asset.origin==='repository'&&(!asset.sourceUrl||!asset.sourcePath||asset.sourceCommitSha!==value.project.commitSha))ctx.addIssue({code:'custom',message:'Repository asset must match the fixed project commit'});}
  for(const scene of value.scenes){
    for(const ref of scene.claimIds)if(!claimIds.has(ref))ctx.addIssue({code:'custom',message:`Missing claim ${ref}`});
    if(scene.layout==='explainer'){
     if(scene.mode==='document'&&scene.pages?.length!==scene.beats.length)ctx.addIssue({code:'custom',message:'Document motion requires one bound source page per beat'});
     for(const [i,page] of (scene.pages??[]).entries()){const beat=scene.beats[i],claim=value.claims.find(c=>c.id===beat?.claimId),source=value.sources.find(s=>s.id===page.sourceId);if(!claim?.sourceIds.includes(page.sourceId)||!source||source.url!==page.url||page.focusLine<source.startLine||page.focusLine>source.endLine||page.focusLine<page.startLine||page.focusLine>=page.startLine+page.lines.length)ctx.addIssue({code:'custom',message:'Source page must match the beat citation'});}
     for(const error of explanationErrors(scene,scene.narration.join(''),scene.claimIds))ctx.addIssue({code:'custom',message:error});}
    if(sceneAssetIds(scene).some(id=>!assetIds.has(id)))ctx.addIssue({code:'custom',message:`Missing asset ${sceneAssetIds(scene).join(",")}`});
    if(scene.layout==='code'&&scene.highlightLines.some(n=>n>scene.code.length))ctx.addIssue({code:'custom',message:'Code highlight exceeds line count'});
  }
  if(value.project.kind==='repository'&&(!value.project.repositoryUrl||!value.project.commitSha))ctx.addIssue({code:'custom',message:'Repository projects require URL and fixed commit SHA'});
});
export type Storyboard=z.infer<typeof storyboardSchema>;
export type Scene=z.infer<typeof sceneSchema>;
export function sceneAssetIds(scene:Scene){return scene.layout==='screenshot'?[scene.assetId]:scene.layout==='explainer'&&scene.insert?[scene.insert.assetId]:[];}
export interface Caption { text:string; startFrame:number; endFrame:number }
export interface PreparedScene { motion?:MotionTiming; scene:Scene; startFrame:number; durationInFrames:number; audioPath:string; imagePath?:string; imageLabel?:string; videoPath?:string; visualDurationSeconds?:number; captions:Caption[] }
export interface Manifest { theme?:VideoTheme; schemaVersion:1; title:string; revision:number; fps:number; width:number; height:number; durationInFrames:number; scenes:PreparedScene[]; provenanceLabel:string }

export * from './budget';

// Caption boundaries retain spaces so the speech text stays identical after schema parsing.
export function splitNarration(text:string):string[]{
 const chunks:string[]=[];let rest=text;
 while(rest){if(rest.length<=30){chunks.push(rest);break;}let end=30;for(let i=29;i>=12;i--)if(/[，。！？；,.!?;]/.test(rest[i])){end=i+1;break;}chunks.push(rest.slice(0,end));rest=rest.slice(end);}
 return chunks.filter(Boolean);
}
