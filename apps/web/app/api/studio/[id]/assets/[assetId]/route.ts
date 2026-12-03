import { handle,studio,mediaResponse } from '../../../../../../server/studio';
export const runtime='nodejs';
export async function GET(request:Request,context:{params:Promise<{id:string;assetId:string}>}){return handle(request,async()=>{const {id,assetId}=await context.params;const file=await (await studio()).assetFile(id,assetId,new URL(request.url).searchParams.get('poster')==='1');const video=file.endsWith('.mp4');return mediaResponse(request,file,video?'demo.mp4':'screenshot.png',video?'video/mp4':'image/png',true);});}
