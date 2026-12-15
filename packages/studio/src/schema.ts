import { z } from 'zod';
import type { Storyboard,VideoTheme,ScriptBudget } from '@reporeel/storyboard';
export class StudioError extends Error{constructor(public code:string,message:string,public status=400){super(message);}}
export const uuid=z.string().uuid();
export const optionsSchema=z.object({audience:z.enum(['beginner','developer','stakeholder']).default('developer'),targetDurationSeconds:z.union([z.literal(30),z.literal(60),z.literal(90)]).default(60)}).strict();
export type Options=z.infer<typeof optionsSchema>;
export const outlineSchema=z.object({fallbackReason:z.string().max(250).optional(),title:z.string().trim().min(1).max(80),points:z.array(z.object({id:z.string().regex(/^[a-z0-9_-]{1,40}$/),kind:z.enum(['intro','purpose','usage','code','workflow','dependency','limits']),title:z.string().trim().min(1).max(28),summary:z.string().trim().min(1).max(400),claimIds:z.array(z.string()).max(5),screenText:z.string().max(120).optional(),bullets:z.array(z.string().max(36)).max(3).optional()}).strict()).min(3).max(8)}).strict();
export type Outline=z.infer<typeof outlineSchema>;
export type StudioAsset=Storyboard['assets'][number]&{width:number;height:number;sha256:string;createdAt:string};
export interface Draft {automationNotes?:string[];theme?:VideoTheme;schemaVersion:1;id:string;repositoryJobId:string;revision:number;options:Options;outline:Outline;board:Storyboard|null;createdAt:string;updatedAt:string;generationMode:'evidence-template'|'evidence-fallback'|'qwen-plus';storyboardMode?:'qwen-plus'|'template'}
export interface Head {revision:number;approvedRevision:number|null;renderIds:string[]}
export interface RenderJob{id:string;projectId:string;revision:number;state:'queued'|'preparing'|'rendering'|'verifying'|'completed'|'failed';message:string;progress:number;createdAt:string;finishedAt?:string;errorCode?:string;durationSeconds?:number;isStale?:boolean}
export interface Evidence {id:string;text:string;kind:'fact'|'inference';citations:{path:string;url:string;startLine:number;endLine:number;quote:string}[]}
export interface ProjectView {scriptBudget:ScriptBudget;draft:Draft;approved:boolean;assets:(StudioAsset&{url:string;posterUrl?:string})[];mediaWarnings?:string[];evidence:Evidence[];renders:RenderJob[]}
export const editSchema=z.discriminatedUnion('action',[
 z.object({action:z.literal('duration'),expectedRevision:z.number().int().positive(),targetDurationSeconds:optionsSchema.shape.targetDurationSeconds.removeDefault()}).strict(),
 z.object({action:z.literal('outline'),expectedRevision:z.number().int().positive(),outline:outlineSchema}).strict(),
 z.object({action:z.literal('scenes'),expectedRevision:z.number().int().positive(),scenes:z.array(z.unknown()).min(1).max(20)}).strict(),
]);
export type Edit=z.infer<typeof editSchema>;
