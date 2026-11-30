import {getCurrentUser} from "@/lib/auth";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {VmosCloudClient} from "@/lib/providers/vmos/client";
export const dynamic="force-dynamic";
export const revalidate=0;
/** Read-only SKU discovery. This endpoint never purchases or renews devices. */
export async function POST(request:Request){
 const user=await getCurrentUser(request);
 if(user?.role!=="admin")return Response.json({error:"需要管理員權限。"},{status:403,headers:{"Cache-Control":"no-store"}});
 try{
  const env=getCloudflareContext().env as unknown as {VMOS_ACCESS_KEY?:string;VMOS_SECRET_KEY?:string};
  if(!env.VMOS_ACCESS_KEY||!env.VMOS_SECRET_KEY)return Response.json({ok:false,connected:false,message:"尚未設定 VMOS_ACCESS_KEY / VMOS_SECRET_KEY。請先在 Cloudflare Worker Secrets 設定。"},{headers:{"Cache-Control":"no-store"}});
  const client=new VmosCloudClient(env.VMOS_ACCESS_KEY,env.VMOS_SECRET_KEY);
  const [android13,android15]=await Promise.all([client.listSkus(13),client.listSkus(15)]);
  return Response.json({ok:true,connected:true,android13:android13.data,android15:android15.data,message:"VMOS API 認證成功。僅查詢 Android 13／15 SKU，沒有購買、續租或修改任何設備。"}, {headers:{"Cache-Control":"no-store"}});
 }catch(e){console.error("VMOS read-only API test failed",e instanceof Error?e.message:String(e));return Response.json({ok:false,connected:false,message:e instanceof Error?e.message:"VMOS API 連線失敗。"}, {status:502,headers:{"Cache-Control":"no-store"}});}
}
