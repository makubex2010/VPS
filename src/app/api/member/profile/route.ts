import { getD1 } from "@/lib/d1";
import { getCurrentUser } from "@/lib/auth";
export const dynamic="force-dynamic";
type ProfileRow={display_name:string;phone:string|null;email:string};
export async function GET(request:Request){
 const user=await getCurrentUser(request);
 if(!user)return Response.json({error:"請先登入。"},{status:401,headers:{"Cache-Control":"no-store"}});
 try{
  const profile=await getD1().prepare("SELECT display_name,phone,email FROM users WHERE id=? AND status='active'").bind(user.id).first<ProfileRow>();
  if(!profile)return Response.json({error:"找不到會員資料。"},{status:404});
  return Response.json({profile},{headers:{"Cache-Control":"no-store"}});
 }catch(error){console.error("CloudNest profile read failed",error instanceof Error?error.message:String(error));return Response.json({error:"會員資料讀取失敗。"},{status:503});}
}
export async function PATCH(request:Request){
 const user=await getCurrentUser(request);
 if(!user)return Response.json({error:"請先登入。"},{status:401,headers:{"Cache-Control":"no-store"}});
 try{
  const body=await request.json() as {displayName?:unknown;phone?:unknown};
  const displayName=typeof body.displayName==="string"?body.displayName.trim():"";
  const phone=typeof body.phone==="string"?body.phone.trim():"";
  if(displayName.length<1||displayName.length>40)return Response.json({error:"顯示名稱需為 1 至 40 個字元。"},{status:400});
  if(phone.length>30||(phone&&!/^[+0-9()\-\s]{6,30}$/.test(phone)))return Response.json({error:"請輸入有效的電話號碼，最多 30 個字元。"},{status:400});
  await getD1().prepare("UPDATE users SET display_name=?,phone=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='active'").bind(displayName,phone||null,user.id).run();
  return Response.json({ok:true,profile:{display_name:displayName,phone:phone||null,email:user.email}},{headers:{"Cache-Control":"no-store"}});
 }catch(error){console.error("CloudNest profile update failed",error instanceof Error?error.message:String(error));return Response.json({error:"個人資料儲存失敗，請稍後再試。"},{status:503});}
}
