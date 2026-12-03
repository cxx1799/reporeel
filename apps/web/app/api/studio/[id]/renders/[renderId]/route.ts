import { handle,json,studio } from '../../../../../../server/studio';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:Request,context:{params:Promise<{id:string;renderId:string}>}){return handle(request,async()=>{const {id,renderId}=await context.params;return json({job:await (await studio()).renderJob(id,renderId)});});}
