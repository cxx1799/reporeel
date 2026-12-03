import { z } from 'zod';
import { handle,bodyBytes,json,studio } from '../../../../../server/studio';
export const runtime='nodejs';
export async function POST(request:Request,context:{params:Promise<{id:string}>}){return handle(request,async()=>{const revision=z.coerce.number().int().positive().parse(new URL(request.url).searchParams.get('revision'));return json(await (await studio()).upload((await context.params).id,revision,await bodyBytes(request,5000000),request.headers.get('content-type')??'',request.headers.get('x-asset-rights')==='confirmed'),201);});}
