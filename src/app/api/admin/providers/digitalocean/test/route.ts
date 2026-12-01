import {getCurrentUser} from "@/lib/auth";
import {getD1} from "@/lib/d1";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {DigitalOceanClient} from "@/lib/providers/digitalocean/client";
export const dynamic="force-dynamic";
export const revalidate=0;
type Provider={id:string;category:string;adapter_key:string;secret_ref:string|null};
export async function POST(request:Request){
 const user=await getCurrentUser(request);
 if(user?.role!=="admin")return Response.json({error:"需要管理員權限。"},{status:403,headers:{"Cache-Control":"no-store"}});
 try{
  const body=await request.json().catch(()=>({})) as {providerId?:unknown};
  const providerId=typeof body.providerId==="string"?body.providerId:"digitalocean-vps";
  if(!/^[A-Za-z0-9_-]{2,64}$/.test(providerId))return Response.json({error:"供應商識別碼格式錯誤。"},{status:400});
  const provider=await getD1().prepare("SELECT id,category,adapter_key,secret_ref FROM providers WHERE id=?").bind(providerId).first<Provider>();
  if(!provider||provider.category!=="vps"||provider.adapter_key!=="digitalocean")return Response.json({error:"找不到 DigitalOcean VPS 供應商。請先套用 Migration 0018。"},{status:404});
  if(!provider.secret_ref)return Response.json({ok:false,ready:false,message:"請設定 Cloudflare Secret 名稱 DIGITALOCEAN_API_TOKEN。"},{headers:{"Cache-Control":"no-store"}});
  const env=getCloudflareContext().env as unknown as Record<string,unknown>;
  const token=env[provider.secret_ref];
  if(typeof token!=="string"||!token)return Response.json({ok:false,ready:false,message:`Cloudflare Secret ${provider.secret_ref} 尚未設定或未綁定此 Worker。`},{headers:{"Cache-Control":"no-store"}});
  await new DigitalOceanClient(token).testConnection();
  await getD1().prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (lower(hex(randomblob(16))),?,?,?,?,?)").bind(user.id,"provider.digitalocean.connection_test","provider",provider.id,JSON.stringify({success:true,readOnly:true})).run();
  return Response.json({ok:true,ready:true,readOnly:true,message:"DigitalOcean API Token 驗證成功。此測試僅讀取帳戶資訊，不會建立或修改 Droplet。"},{headers:{"Cache-Control":"no-store"}});
 }catch(error){
  console.error("DigitalOcean connection test failed",error instanceof Error?error.message:String(error));
  return Response.json({ok:false,ready:false,error:error instanceof Error?error.message:"DigitalOcean API 連線測試失敗。"},{status:502,headers:{"Cache-Control":"no-store"}});
 }
}
