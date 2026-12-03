import { z } from 'zod';
import { optionsSchema } from '@reporeel/studio';
import { readRepositoryData } from '../../../server/repositories';
import { handle,jsonBody,json,studio } from '../../../server/studio';
export const runtime='nodejs';
export async function POST(request:Request){return handle(request,async()=>{const input=z.object({repositoryJobId:z.string().uuid(),options:optionsSchema}).strict().parse(await jsonBody(request));const {snapshot,analysis}=await readRepositoryData(input.repositoryJobId);return json(await (await studio()).create(input.repositoryJobId,snapshot,analysis,input.options),201);});}
