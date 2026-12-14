export type Row=Record<string,unknown>;
export type Statement={text:string;values?:unknown[]};
export interface Database { batch(userId:string,statements:Statement[]):Promise<Row[][]> }
export interface ObjectStore {
  get(bucket:string,key:string):Promise<Response>;
  put(bucket:string,key:string,body:ArrayBuffer):Promise<void>;
  copy(from:string,to:string,key:string):Promise<void>;
  deleteMany(bucket:string,keys:string[]):Promise<void>;
}
export type Env={DATABASE_URL:string;NEON_AUTH_URL:string;S3_ENDPOINT:string;S3_REGION:string;S3_ACCESS_KEY_ID:string;S3_SECRET_ACCESS_KEY:string;APP_ORIGIN:string};
export class HttpError extends Error { constructor(readonly status:number,message:string){super(message);} }
