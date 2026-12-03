import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { FileStudio,localExecutor,StudioError,byteRange } from '@reporeel/studio';
import { RepositoryError } from '@reporeel/repository';
import { localRequest,projectRoot } from './repositories';
const shared=globalThis as typeof globalThis&{repoReelStudio?:Promise<FileStudio>};
export function studio(){return shared.repoReelStudio??=projectRoot().then(root=>new FileStudio(root,localExecutor(root)));}
export async function bodyBytes(request:Request,limit:number){const reader=request.body?.getReader();const chunks:Uint8Array[]=[];let size=0;if(reader)try{while(true){const item=await reader.read();if(item.done)break;size+=item.value.length;if(size>limit){await reader.cancel();throw new StudioError('BODY_LIMIT','上传内容超过大小限制。',413);}chunks.push(item.value);}}finally{reader.releaseLock();}return Buffer.concat(chunks);}
export async function jsonBody(request:Request){if(!request.headers.get('content-type')?.startsWith('application/json'))throw new StudioError('CONTENT_TYPE','请发送 JSON。',415);try{return JSON.parse((await bodyBytes(request,150000)).toString('utf8'));}catch(error){if(error instanceof StudioError)throw error;throw new StudioError('INVALID_JSON','输入格式无效。');}}
export async function handle(request:Request,fn:()=>Promise<Response>){try{localRequest(request);return await fn();}catch(error){const known=error instanceof StudioError||error instanceof RepositoryError;const message=known?error.message:error instanceof z.ZodError?'输入不符合要求，请检查标题长度、旁白分句或版本号。':'操作失败，请检查本机日志后重试。';return NextResponse.json({error:{code:known?error.code:error instanceof z.ZodError?'VALIDATION':'INTERNAL',message}},{status:known?error.status:error instanceof z.ZodError?422:500});}}
export const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'no-store'}});
export async function mediaResponse(request:Request,file:string,filename:string,mime:string,inline=false){const stat=await fs.stat(file);const range=byteRange(request.headers.get('range'),stat.size);if(!range)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${stat.size}`}});const headers:Record<string,string>={'Content-Type':mime,'Content-Length':String(range.end-range.start+1),'Accept-Ranges':'bytes','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Disposition':`${inline?'inline':'attachment'}; filename="${filename}"`};if(range.status===206)headers['Content-Range']=`bytes ${range.start}-${range.end}/${stat.size}`;const stream=Readable.toWeb(createReadStream(file,{start:range.start,end:range.end}));return new Response(stream as unknown as BodyInit,{status:range.status,headers});}
