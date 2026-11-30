import { getD1 } from "@/lib/d1";
import { getCurrentUser } from "@/lib/auth";
export const dynamic="force-dynamic";
export async function PATCH(request:Request,context:{params:Promise<{id:string}>}){
 const user=await getCurrentUser(request);
 if(!user)return Response.json({error:"請先登入。"},{status:401,headers:{"Cache-Control":"no-store"}});
 try{
  const {id}=await context.params;
  if(!id||id.length>64)return Response.json({error:"通知編號無效。"},{status:400});
  const result=await getD1().prepare("UPDATE notifications SET read_at=COALESCE(read_at,CURRENT_TIMESTAMP) WHERE id=? AND user_id=?").bind(id,user.id).run();
  if(!result.meta||Number(result.meta.changes??0)<1)return Response.json({error:"找不到這則通知。"},{status:404});
  return Response.json({ok:true},{headers:{"Cache-Control":"no-store"}});
 }catch(error){console.error("CloudNest notification update failed",error instanceof Error?error.message:String(error));return Response.json({error:"通知狀態更新失敗。"},{status:503});}
}
