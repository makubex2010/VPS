import { getCurrentUser } from "@/lib/auth";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { LightNodeClient } from "@/lib/providers/lightnode/client";
export const dynamic="force-dynamic";
export const revalidate=0;
/** Read-only credential check: lists regions only; never creates or modifies billable resources. */
export async function POST(request:Request){
 const user=await getCurrentUser(request);
 if(user?.role!=="admin")return Response.json({error:"需要管理員權限。"},{status:403,headers:{"Cache-Control":"no-store"}});
 try{
  const env=getCloudflareContext().env as unknown as {LIGHTNODE_API_TOKEN?:string};
  if(!env.LIGHTNODE_API_TOKEN)return Response.json({ok:false,connected:false,message:"尚未設定 LIGHTNODE_API_TOKEN。請先申請並加入 Cloudflare Worker Secret。"},{headers:{"Cache-Control":"no-store"}});
  const client=new LightNodeClient(env.LIGHTNODE_API_TOKEN);
  const result=await client.listRegions<{regions?:Array<{regionCode:string;regionName:string}>}>();
  const regions=result.regions||[];
  return Response.json({ok:true,connected:true,regionCount:regions.length,regions:regions.map(r=>({code:r.regionCode,name:r.regionName})),message:"LightNode API 認證成功。此測試僅查詢可用區域，沒有建立或變更任何主機。"}, {headers:{"Cache-Control":"no-store"}});
 }catch(e){console.error("LightNode read-only API check failed",e instanceof Error?e.message:String(e));return Response.json({ok:false,connected:false,message:e instanceof Error&&"status" in e&&e.status===401?"LightNode Token 無效或未啟用。":"無法連線 LightNode API，請確認 Token 狀態及網路設定。"}, {status:502,headers:{"Cache-Control":"no-store"}});
 }
}
