import {z} from 'zod';
import {RepositoryError,hydrateModelCitations,type Snapshot,type Observation} from './schema';
export function parseModelJson(text:string):unknown{let value=text.replace(/^\uFEFF/,'').trim();const fenced=/^```(?:json)?\s*\n([\s\S]*?)\n```$/i.exec(value);if(fenced)value=fenced[1];return JSON.parse(value);}
export function reviewModelAnalysis(input:unknown,snapshot:Snapshot,visible:Map<string,number>){
 if(!input||typeof input!=='object'||!Array.isArray((input as any).observations))throw new RepositoryError('INVALID_ANALYSIS','模型没有返回可校验的结论列表。');
 const raw=input as any,observations:Observation[]=[],rejected:{id:string;reason:string}[]=[],notes:string[]=[],ids=new Set<string>();let reordered=0;
 for(const [i,value] of raw.observations.slice(0,40).entries()){
  let item=value;if(item&&typeof item==='object'){item={...item};if(typeof item.id!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(item.id)||ids.has(item.id)){let id=`obs_${i+1}`;while(ids.has(id))id+='_';item.id=id;notes.push('模型结论编号已由程序补齐或去重。');}}
  try{const result=hydrateModelCitations({observations:[item],unknowns:['需人工核对。']},snapshot,visible).observations[0];ids.add(result.id);
   if(result.category!==value.category)notes.push('模型自定义分类已按已知含义归一化。');
   for(const ref of item.citations)if(ref.startLine>ref.endLine)reordered++;
   if(result.category==='api'&&!result.citations.some(c=>snapshot.documents.find(d=>d.id===c.documentId)?.category==='source')){result.category='structure';notes.push('没有源码引用的 api 项已归为文档结构观察，未作为源码接口。');}
   observations.push(result);
  }catch(error){rejected.push({id:typeof item?.id==='string'?item.id.slice(0,64):`observation_${i+1}`,reason:error instanceof RepositoryError?error.message:error instanceof z.ZodError&&error.issues.some(i=>i.path.includes('category'))?'结论分类不符合已知格式。':'结论字段不符合格式。'});}
 }
 if(raw.observations.length>40)notes.push('超过本次结论数量上限的内容未采用。');
 if(!observations.length)throw new RepositoryError('INVALID_ANALYSIS','全部结论均未通过引用或格式校验，未保存为有效分析。');
 const unknowns=(Array.isArray(raw.unknowns)?raw.unknowns:[]).flatMap((v:unknown)=>{const text=typeof v==='string'?v:v&&typeof v==='object'&&Object.keys(v).length===1?(v as {text?:unknown}).text:undefined;return typeof text==='string'&&text.trim()&&text.length<=500?[text.trim()]:[];}).slice(0,12);
 if(!unknowns.length){unknowns.push('模型未给出有效未知项；资料仅为采样，且未运行代码，需继续核对功能与使用条件。');notes.push('缺少有效未知项，已加入程序定义的采样限制说明。');}
 if(reordered)notes.push(`模型有 ${reordered} 处引用起止行号倒置；两端均在原始发送范围内，已纠正顺序并逐行核对原文。`);
 if(rejected.length)notes.push(`部分可用：${rejected.length} 条不合格结论已排除，后续脚本仅能使用通过校验的结论。`);
 return {observations,unknowns,rejected,notes:[...new Set(notes)],quality:rejected.length?'partial' as const:'complete' as const};
}
