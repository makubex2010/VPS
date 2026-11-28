import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getD1 } from "@/lib/d1";
export const dynamic="force-dynamic";
export const revalidate=0;
export async function GET(){
  const checks:{sessionSecretConfigured:boolean;sessionSecretLengthValid:boolean;databaseBindingAvailable:boolean;usersTableAvailable:boolean;requiredUserColumns:string[];missingUserColumns:string[];error?:string}={
    sessionSecretConfigured:false,sessionSecretLengthValid:false,databaseBindingAvailable:false,usersTableAvailable:false,
    requiredUserColumns:["id","email","password_hash","display_name","role","status"],missingUserColumns:[]
  };
  try{
    const {env}=getCloudflareContext();
    const secret=(env as unknown as {SESSION_SECRET?:string}).SESSION_SECRET;
    checks.sessionSecretConfigured=typeof secret==="string"&&secret.length>0;
    checks.sessionSecretLengthValid=typeof secret==="string"&&secret.length>=32;
  }catch{checks.error="無法讀取 Worker 執行環境設定";}
  try{
    const db=getD1();checks.databaseBindingAvailable=true;
    const result=await db.prepare("PRAGMA table_info(users)").all<{name:string}>();
    const columns=result.results.map(row=>row.name);
    checks.usersTableAvailable=columns.length>0;
    checks.missingUserColumns=checks.requiredUserColumns.filter(name=>!columns.includes(name));
  }catch{checks.databaseBindingAvailable=false;}
  const ok=checks.sessionSecretConfigured&&checks.sessionSecretLengthValid&&checks.databaseBindingAvailable&&checks.usersTableAvailable&&checks.missingUserColumns.length===0;
  return Response.json({ok,checks,checked_at:new Date().toISOString()},{status:ok?200:503,headers:{"Cache-Control":"no-store"}});
}
