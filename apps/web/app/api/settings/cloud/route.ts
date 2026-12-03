import { cloudStatus,saveCloudSettings } from '@reporeel/studio';
import { projectRoot } from '../../../../server/repositories';
import { handle,json,jsonBody } from '../../../../server/studio';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:Request){return handle(request,async()=>json(await cloudStatus(await projectRoot())));}
export async function PUT(request:Request){return handle(request,async()=>json(await saveCloudSettings(await projectRoot(),await jsonBody(request))));}
