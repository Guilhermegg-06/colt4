import { handle } from '../../server/api';
import type { Env } from '../../server/ports';
export const onRequest=({request,env}:{request:Request;env:Env})=>handle(request,env);
