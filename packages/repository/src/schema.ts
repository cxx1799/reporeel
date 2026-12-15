import { z } from 'zod';
export class RepositoryError extends Error {
 constructor(public code:string,message:string,public status=400,public retryAt?:string){super(message);this.name='RepositoryError';}
}
export const limitsSchema=z.object({maxFiles:z.number().int().min(1).max(100).default(18),maxFileBytes:z.number().int().min(1024).max(200_000).default(200_000),maxTotalBytes:z.number().int().min(1024).max(2_000_000).default(2_000_000)});
export type Limits=z.infer<typeof limitsSchema>;
export const documentSchema=z.object({id:z.string(),path:z.string(),category:z.enum(['readme','config','docs','example','source']),url:z.string().url(),blobSha:z.string(),contentSha256:z.string(),bytes:z.number().int().nonnegative(),text:z.string(),lineCount:z.number().int().positive()});
export const snapshotSchema=z.object({schemaVersion:z.literal(1),collectedAt:z.string(),repository:z.object({owner:z.string(),name:z.string(),url:z.string().url(),commitSha:z.string().regex(/^[a-f0-9]{40}$/),requestedRef:z.string(),defaultBranch:z.string(),language:z.string().nullable(),description:z.string().nullable()}),limits:limitsSchema,documents:z.array(documentSchema),brandingCandidates:z.array(z.object({path:z.string(),kind:z.enum(['style','logo'])})).max(4).optional(),mediaCandidates:z.array(z.object({id:z.string().regex(/^repo_[a-f0-9]{20}$/),path:z.string(),mediaRole:z.enum(['project','third-party','unknown']).optional(),roleReason:z.string().optional(),referenceContext:z.string().optional(),kind:z.enum(['image','animation','video']),url:z.string().url(),bytes:z.number().nonnegative(),description:z.string().max(500),referencedBy:z.object({path:z.string(),line:z.number().int().positive()}).optional()})).max(12).optional(),coverage:z.object({treeComplete:z.boolean().optional(),treeFiles:z.number(),eligibleFiles:z.number(),selectedFiles:z.number(),collectedFiles:z.number(),totalBytes:z.number(),omitted:z.array(z.object({path:z.string(),reason:z.string()})),warnings:z.array(z.string())})});
export type SourceDocument=z.infer<typeof documentSchema>;
export type Snapshot=z.infer<typeof snapshotSchema>;
export const citationSchema=z.object({documentId:z.string(),startLine:z.number().int().positive(),endLine:z.number().int().positive(),quote:z.string().min(1).max(10000)}).strict();
export const observationCategorySchema=z.enum(['purpose','usage','dependency','api','structure','limitation']);
export const observationSchema=z.object({id:z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),kind:z.enum(['fact','inference']),category:observationCategorySchema,text:z.string().trim().min(1).max(1500),citations:z.array(citationSchema).min(1).max(5)}).strict();
export const analysisContentSchema=z.object({observations:z.array(observationSchema).min(1).max(40),unknowns:z.array(z.string().min(1).max(500)).min(1).max(12)}).strict();
export const analysisSchema=analysisContentSchema.extend({quality:z.enum(['complete','partial']).optional(),rejectedObservations:z.array(z.object({id:z.string().max(64),reason:z.string().max(250)})).max(40).optional(),schemaVersion:z.literal(1),repositoryUrl:z.string().url(),commitSha:z.string().regex(/^[a-f0-9]{40}$/),provider:z.enum(['extractive','openai-compatible']),model:z.string().optional(),createdAt:z.string(),reviewRequired:z.literal(true),warnings:z.array(z.string())});
export type Observation=z.infer<typeof observationSchema>;
export type Analysis=z.infer<typeof analysisSchema>;
export type Citation=z.infer<typeof citationSchema>;
export function validateCitations(input:unknown,snapshot:Snapshot){
 const parsed=analysisContentSchema.parse(input);
 if(new Set(parsed.observations.map(o=>o.id)).size!==parsed.observations.length)throw new RepositoryError('INVALID_ANALYSIS','分析中出现重复结论 ID。');
 for(const observation of parsed.observations)for(const citation of observation.citations){
  const doc=snapshot.documents.find(d=>d.id===citation.documentId);
  if(!doc||citation.endLine<citation.startLine||citation.endLine>doc.lineCount)throw new RepositoryError('INVALID_CITATION','分析引用了不存在的资料或行号。');
  const expected=doc.text.split('\n').slice(citation.startLine-1,citation.endLine).join('\n');
  if(expected.trim()!==citation.quote.trim())throw new RepositoryError('INVALID_QUOTE','分析引用与资料原文不一致。');
 }
 return parsed;
}

// Models select source ranges. The server can supply omitted quotes from the fixed snapshot;
// quotes that a model DOES provide must still match exactly and are never silently repaired.
const modelAnalysisContentSchema=analysisContentSchema.extend({unknowns:z.array(z.union([z.string().min(1).max(500),z.object({text:z.string().min(1).max(500)}).strict()])).min(1).max(12),observations:z.array(observationSchema.extend({citations:z.array(citationSchema.extend({quote:z.string().min(1).max(200000).optional()})).min(1).max(5)})).min(1).max(40)});
// Keep all selected complete lines. Splitting changes neither source coverage nor quote limits.
function splitSourceRange(documentId:string,lines:string[],startLine:number):Citation[]{
 const refs:Citation[]=[];let start=startLine,chunk:string[]=[];
 for(const [index,line] of lines.entries()){
  if(line.length>10000)throw new RepositoryError('CITATION_LINE_TOO_LONG','被引用的单行原文超过 10000 字符，无法按完整行保存。');
  if(chunk.length&&chunk.join('\n').length+1+line.length>10000){refs.push({documentId,startLine:start,endLine:startLine+index-1,quote:chunk.join('\n')});start=startLine+index;chunk=[];}
  chunk.push(line);
 }
 if(chunk.length)refs.push({documentId,startLine:start,endLine:startLine+lines.length-1,quote:chunk.join('\n')});
 return refs;
}
// Only explicit semantic aliases are accepted; arbitrary categories still fail schema validation.
export function normalizeModelCategories(input:unknown):unknown{
 if(!input||typeof input!=='object'||!Array.isArray((input as {observations?:unknown}).observations))return input;
 const data=input as Record<string,unknown>,aliases:Record<string,string>={workflow:'usage',philosophy:'purpose'};
 return {...data,observations:(data.observations as unknown[]).map(item=>{
  if(!item||typeof item!=='object'||Array.isArray(item))return item;
  const observation=item as Record<string,unknown>,category=observation.category;
  return typeof category==='string'&&Object.prototype.hasOwnProperty.call(aliases,category)?{...observation,category:aliases[category]}:item;
 })};
}
export function hydrateModelCitations(input:unknown,snapshot:Snapshot,visible:Map<string,number>){
 const parsed=modelAnalysisContentSchema.parse(normalizeModelCategories(input));
 return validateCitations({...parsed,unknowns:parsed.unknowns.map(item=>typeof item==='string'?item:item.text),observations:parsed.observations.map(observation=>{
  const citations=observation.citations.flatMap(ref=>{
   const doc=snapshot.documents.find(d=>d.id===ref.documentId);
   if(!doc||!visible.has(ref.documentId))throw new RepositoryError('INVALID_CITATION','模型引用了本次未发送的资料。');
   // The model may reverse the endpoints. Validate BOTH against the original visible window first.
   const startLine=Math.min(ref.startLine,ref.endLine),endLine=Math.max(ref.startLine,ref.endLine);
   if(endLine>doc.lineCount||endLine>visible.get(ref.documentId)!)throw new RepositoryError('INVALID_CITATION','模型引用超出本次实际发送的资料行范围；没有裁剪或猜补引用。');
   const lines=doc.text.split('\n').slice(startLine-1,endLine),quote=lines.join('\n');
   if(ref.quote!==undefined&&ref.quote.trim()!==quote.trim())throw new RepositoryError('INVALID_QUOTE','分析引用与资料原文不一致。');
   return splitSourceRange(ref.documentId,lines,startLine);
  });
  if(citations.length>5)throw new RepositoryError('CITATION_RANGE_TOO_WIDE','引用范围过大，拆分后超过单条结论的 5 条引用上限。');
  return {...observation,citations};
 })},snapshot);
}
