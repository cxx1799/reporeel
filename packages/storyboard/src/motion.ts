import {z} from 'zod';
export const motionIconSchema=z.enum(['document','code','image','video','terminal','spark','check']);
export const explanationSchema=z.object({mode:z.enum(['flow','features']),beats:z.array(z.object({anchor:z.string().trim().min(1).max(40).regex(/[\p{L}\p{N}]/u,'锚点需要包含旁白文字'),label:z.string().trim().min(1).max(14),detail:z.string().max(48),icon:motionIconSchema,claimId:z.string().min(1).max(64)}).strict()).min(2).max(4),insert:z.object({assetId:z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),anchor:z.string().trim().min(1).max(40).regex(/[\p{L}\p{N}]/u,'锚点需要包含旁白文字'),caption:z.string().max(100).optional()}).strict().nullish()});
export type Explanation=z.infer<typeof explanationSchema>;
export const anchorText=(text:string)=>text.replace(/\s/g,'');
export function explanationErrors(plan:Explanation,narration:string,claimIds:string[]){const text=anchorText(narration),errors:string[]=[];let last=-1;for(const beat of plan.beats){const position=text.indexOf(anchorText(beat.anchor),last+1);if(position<0)errors.push('讲解动效锚点须按顺序对应旁白原文');else last=position;if(!claimIds.includes(beat.claimId))errors.push('讲解点缺少本镜头来源依据');}if(plan.insert&&text.indexOf(anchorText(plan.insert.anchor),last+1)<0)errors.push('演示切入锚点须在讲解点之后，并对应旁白原文');return errors;}
export interface MotionTiming{beatFrames:number[];insertFrame?:number;alignment:'word-timestamps'|'approximate'}
