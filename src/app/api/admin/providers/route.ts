import { getD1 } from "@/lib/d1";
import { getCurrentUser } from "@/lib/auth";
export const dynamic="force-dynamic";
export const revalidate=0;
type ProviderRow={id:string;category:"vps"|"cloud_phone";name:string;adapter_key:string;mode:"self_hosted"|"third_party";secret_ref:string|null;config_json:string;active:number;created_at:string};
async function admin(request:Request){const user=await getCurrentUser(request);return user?.role==="admin"?user:null;}
export async function GET(request:Request){
 const user=await admin(request);if(!user)return Response.json({error:"需要管理員權限。"},{status:403});
 try{const rows=await getD1().prepare("SELECT id,category,name,adapter_key,mode,secret_ref,config_json,active,created_at FROM providers ORDER BY created_at DESC").all<ProviderRow>();return Response.json({providers:rows.results.map(x=>({...x,config:(()=>{try{return JSON.parse(x.config_json)}catch{return {}}})(),config_json:undefined}))},{headers:{"Cache-Control":"no-store"}});}catch(error){console.error("Provider admin list failed",error instanceof Error?error.message:String(error));return Response.json({error:"無法讀取供應商設定。"},{status:503});}
}
export async function POST(request:Request){
 const user=await admin(request);if(!user)return Response.json({error:"需要管理員權限。"},{status:403});
 try{
  const body=await request.json() as Record<string,unknown>;
  const {id,category,name,adapterKey,mode,secretRef,config}=body;
  if(typeof id!=="string"||!/^[a-zA-Z0-9_-]{2,64}$/.test(id)||!(category==="vps"||category==="cloud_phone")||typeof name!=="string"||!name.trim()||name.length>100||typeof adapterKey!=="string"||!/^[a-zA-Z0-9_-]{2,64}$/.test(adapterKey)||!(mode==="self_hosted"||mode==="third_party")||(secretRef!==null&&secretRef!==undefined&&(typeof secretRef!=="string"||!/^([A-Z][A-Z0-9_]{2,63})$/.test(secretRef)))||(config!==undefined&&(typeof config!=="object"||config===null||Array.isArray(config))))return Response.json({error:"供應商資料格式錯誤。請檢查名稱、類型、介接代碼與 Secret 名稱。"},{status:400});
  const safeConfig=JSON.stringify(config??{});
  if(safeConfig.length>4000)return Response.json({error:"供應商設定內容不可超過 4,000 字元。"},{status:400});
  const db=getD1();
  await db.prepare("INSERT INTO providers (id,category,name,adapter_key,mode,secret_ref,config_json,active) VALUES (?,?,?,?,?,?,?,0) ON CONFLICT(id) DO UPDATE SET category=excluded.category,name=excluded.name,adapter_key=excluded.adapter_key,mode=excluded.mode,secret_ref=excluded.secret_ref,config_json=excluded.config_json,active=0").bind(id,category,name.trim(),adapterKey,mode,secretRef??null,safeConfig).run();
  await db.prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (lower(hex(randomblob(16))),?,?,?,?,?)").bind(user.id,"provider.upsert","provider",id,JSON.stringify({category,mode,adapterKey,secretRef:secretRef??null,active:false})).run();
  return Response.json({ok:true,message:"供應商設定已儲存。為安全起見，新設定預設停用；請先完成 API Secret 與 Adapter 實作及測試。"} ,{headers:{"Cache-Control":"no-store"}});
 }catch(error){console.error("Provider admin save failed",error instanceof Error?error.message:String(error));return Response.json({error:"供應商設定儲存失敗。"},{status:503});}
}
