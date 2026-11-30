import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getD1 } from "@/lib/d1";
export const dynamic="force-dynamic";
export const revalidate=0;
const PASSWORD_ITERATIONS=100000;
export async function GET(){
  const checks:{sessionSecretConfigured:boolean;sessionSecretLengthValid:boolean;databaseBindingAvailable:boolean;usersTableAvailable:boolean;requiredUserColumns:string[];missingUserColumns:string[];pbkdf2Available:boolean;pbkdf2Iterations:number;hmacAvailable:boolean}={
    sessionSecretConfigured:false,sessionSecretLengthValid:false,databaseBindingAvailable:false,usersTableAvailable:false,
    requiredUserColumns:["id","email","password_hash","display_name","role","status"],missingUserColumns:[],pbkdf2Available:false,pbkdf2Iterations:PASSWORD_ITERATIONS,hmacAvailable:false
  };
  try{
    const {env}=getCloudflareContext();
    const secret=(env as unknown as {SESSION_SECRET?:string}).SESSION_SECRET;
    checks.sessionSecretConfigured=typeof secret==="string"&&secret.length>0;
    checks.sessionSecretLengthValid=typeof secret==="string"&&secret.length>=32;
    if(checks.sessionSecretLengthValid){
      const hkey=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
      await crypto.subtle.sign("HMAC",hkey,new TextEncoder().encode("cloudnest-diagnostic"));
      checks.hmacAvailable=true;
    }
  }catch{}
  try{
    const salt=crypto.getRandomValues(new Uint8Array(16));
    const key=await crypto.subtle.importKey("raw",new TextEncoder().encode("diagnostic-only"),"PBKDF2",false,["deriveBits"]);
    await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations:PASSWORD_ITERATIONS,hash:"SHA-256"},key,256);
    checks.pbkdf2Available=true;
  }catch{}
  try{
    const db=getD1();checks.databaseBindingAvailable=true;
    const result=await db.prepare("PRAGMA table_info(users)").all<{name:string}>();
    const columns=result.results.map(row=>row.name);
    checks.usersTableAvailable=columns.length>0;
    checks.missingUserColumns=checks.requiredUserColumns.filter(name=>!columns.includes(name));
  }catch{checks.databaseBindingAvailable=false;}
  const ok=checks.sessionSecretConfigured&&checks.sessionSecretLengthValid&&checks.databaseBindingAvailable&&checks.usersTableAvailable&&checks.missingUserColumns.length===0&&checks.pbkdf2Available&&checks.hmacAvailable;
  return Response.json({ok,checks,checked_at:new Date().toISOString()},{status:ok?200:503,headers:{"Cache-Control":"no-store"}});
}
