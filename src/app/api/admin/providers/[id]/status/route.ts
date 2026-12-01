import {getCurrentUser} from "@/lib/auth";
import {getD1} from "@/lib/d1";
import {getCloudflareContext} from "@opennextjs/cloudflare";
export const dynamic="force-dynamic";
export const revalidate=0;
export async function POST(request:Request,context:{params:Promise<{id:string}>}){
 const user=await getCurrentUser(request);if(user?.role!=="admin")return Response.json({error:"需要管理員權限。"},{status:403});
 try{
  const {id}=await context.params;const body=await request.json() as {active?:unknown};
  if(typeof body.active!=="boolean")return Response.json({error:"啟用狀態格式錯誤。"},{status:400});
  const provider=await getD1().prepare("SELECT id,category,adapter_key FROM providers WHERE id=?").bind(id).first<{id:string;category:string;adapter_key:string}>();
  if(!provider)return Response.json({error:"找不到供應商。"},{status:404});
  if(body.active&&provider.adapter_key==="proxmox")return Response.json({error:"Proxmox 目前僅完成唯讀連線檢查，VM 建立與生命週期 Adapter 尚未完成；為避免訂單誤觸發設備操作，暫時不可啟用。"},{status:409});
  if(body.active&&provider.adapter_key==="vultr")return Response.json({error:"Vultr 目前僅完成唯讀 API 與目錄整合，VPS 建立及生命週期 Adapter 尚未完成；為避免訂單誤觸發付費採購，暫時不可啟用。"},{status:409});
  if(body.active&&provider.adapter_key==="digitalocean")return Response.json({error:"DigitalOcean 目前僅完成唯讀 API 與目錄整合；Droplet 建立及生命週期 Adapter 尚未完成，暫時不可啟用自動販售，以避免產生未經確認的雲端費用。"},{status:409});
  if(body.active&&provider.adapter_key==="contabo")return Response.json({error:"Contabo 目前僅完成 OAuth2 與唯讀 VPS 清單測試；尚未完成建立、續租及生命週期 Adapter，暫時不可啟用自動販售。 "},{status:409});
  if(body.active){
   if(provider.id==="vmos-cloud-phone"||provider.adapter_key==="vmos-cloud"){
    const env=getCloudflareContext().env as unknown as {VMOS_ACCESS_KEY?:string;VMOS_SECRET_KEY?:string};
    if(!env.VMOS_ACCESS_KEY||!env.VMOS_SECRET_KEY)return Response.json({error:"請先在 Cloudflare Worker Secrets 設定 VMOS_ACCESS_KEY 與 VMOS_SECRET_KEY。"},{status:409});
    const mapping=await getD1().prepare("SELECT id FROM provider_plan_mappings WHERE provider_id=? AND active=1 LIMIT 1").bind(id).first<{id:string}>();
    if(!mapping)return Response.json({error:"請先建立並啟用至少一筆 VMOS SKU 對應，再啟用供應商。"},{status:409});
   }
  }
  await getD1().prepare("UPDATE providers SET active=? WHERE id=?").bind(body.active?1:0,id).run();
  await getD1().prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (lower(hex(randomblob(16))),?,?,?,?,?)").bind(user.id,body.active?"provider.enabled":"provider.disabled","provider",id,JSON.stringify({active:body.active})).run();
  return Response.json({ok:true,active:body.active,message:body.active?"供應商已啟用。":"供應商已停用。"},{headers:{"Cache-Control":"no-store"}});
 }catch(e){console.error("Provider status update failed",e instanceof Error?e.message:String(e));return Response.json({error:"更新供應商狀態失敗。"},{status:503});}
}
