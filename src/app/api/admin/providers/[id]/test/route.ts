import { getD1 } from "@/lib/d1";
import { getCurrentUser } from "@/lib/auth";
import { getProvider } from "@/lib/providers/registry";
import type { ProviderCategory } from "@/lib/providers/types";
import { getCloudflareContext } from "@opennextjs/cloudflare";
export const dynamic="force-dynamic";
export const revalidate=0;
type Row={id:string;category:ProviderCategory;name:string;adapter_key:string;secret_ref:string|null;active:number};
export async function POST(request:Request,context:{params:Promise<{id:string}>}){
 const user=await getCurrentUser(request);
 if(!user||user.role!=="admin")return Response.json({error:"需要管理員權限。"},{status:403});
 try{
  const {id}=await context.params;
  const row=await getD1().prepare("SELECT id,category,name,adapter_key,secret_ref,active FROM providers WHERE id=?").bind(id).first<Row>();
  if(!row)return Response.json({error:"找不到供應商設定。"},{status:404});
  if(!row.secret_ref)return Response.json({ok:false,ready:false,message:"尚未設定 Cloudflare Secret 名稱。"},{status:200,headers:{"Cache-Control":"no-store"}});
  const env=getCloudflareContext().env as unknown as Record<string,unknown>;
  if(typeof env[row.secret_ref]!=="string"||!(env[row.secret_ref] as string).length)return Response.json({ok:false,ready:false,message:"Cloudflare Secret 尚未設定或未綁定此 Worker。"},{status:200,headers:{"Cache-Control":"no-store"}});
  try{getProvider(row.adapter_key,row.category);}catch{return Response.json({ok:false,ready:false,message:"Secret 已存在，但此 Adapter 尚未實作或註冊；目前不會呼叫供應商，也不能開通設備。"},{status:200,headers:{"Cache-Control":"no-store"}});}
  if(row.active!==1)return Response.json({ok:false,ready:false,message:"Adapter 已註冊，但供應商目前停用。"},{status:200,headers:{"Cache-Control":"no-store"}});
  return Response.json({ok:true,ready:true,message:"Adapter 與 Secret 設定存在。尚需執行供應商專屬連線測試後才能確認 API 可用。"},{headers:{"Cache-Control":"no-store"}});
 }catch(error){console.error("Provider readiness check failed",error instanceof Error?error.message:String(error));return Response.json({error:"供應商檢查失敗。"},{status:503,headers:{"Cache-Control":"no-store"}});
 }
}
