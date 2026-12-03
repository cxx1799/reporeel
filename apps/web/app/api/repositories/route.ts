import { NextResponse } from 'next/server';
import { StudioError } from '@reporeel/studio';
import { RepositoryError } from '@reporeel/repository';
import { createJob,localRequest } from '../../../server/repositories';
export const runtime='nodejs';
export async function POST(request:Request){
 try{
  localRequest(request);
  if(!request.headers.get('content-type')?.startsWith('application/json'))throw new RepositoryError('CONTENT_TYPE','请发送 JSON。',415);
  const reader=request.body?.getReader();let size=0;const chunks:Uint8Array[]=[];
  if(reader)try{while(true){const x=await reader.read();if(x.done)break;size+=x.value.length;if(size>4096){await reader.cancel();throw new RepositoryError('TOO_LARGE','请求内容过大。',413);}chunks.push(x.value);}}finally{reader.releaseLock();}
  let input:unknown;try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new RepositoryError('INVALID_JSON','请求格式无效。');}
  if(!input||typeof input!=='object'||!('url' in input)||typeof input.url!=='string'||Object.keys(input).some(k=>k!=='url'))throw new RepositoryError('INVALID_INPUT','请只提供仓库 URL。');
  return NextResponse.json({job:await createJob(input.url)},{status:202,headers:{'Cache-Control':'no-store'}});
 }catch(error){const known=error instanceof RepositoryError||error instanceof StudioError;return NextResponse.json({error:{code:known?error.code:'INTERNAL',message:known?error.message:'无法启动分析。'}},{status:known?error.status:500});}
}
