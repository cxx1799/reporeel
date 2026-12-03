import { NextResponse } from 'next/server';
import { RepositoryError } from '@reporeel/repository';
import { getJob,downloadReport,localRequest } from '../../../../server/repositories';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:Request,context:{params:Promise<{id:string}>}){
 try{
  localRequest(request);const {id}=await context.params;
  if(new URL(request.url).searchParams.get('format')==='markdown')return new Response(await downloadReport(id),{headers:{'Content-Type':'text/plain; charset=utf-8','Content-Disposition':'attachment; filename="repository-analysis.md"','Cache-Control':'no-store'}});
  return NextResponse.json(await getJob(id),{headers:{'Cache-Control':'no-store'}});
 }catch(error){const known=error instanceof RepositoryError;return NextResponse.json({error:{code:known?error.code:'INTERNAL',message:known?error.message:'无法读取分析结果。'}},{status:known?error.status:500});}
}
