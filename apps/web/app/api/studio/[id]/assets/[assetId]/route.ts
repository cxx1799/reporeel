import { handle,studio,mediaResponse } from '../../../../../../server/studio';
export const runtime='nodejs';
export async function GET(request:Request,context:{params:Promise<{id:string;assetId:string}>}){return handle(request,async()=>{const {id,assetId}=await context.params;return mediaResponse(request,await (await studio()).assetFile(id,assetId),'screenshot.png','image/png',true);});}
