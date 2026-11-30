import { getD1 } from "@/lib/d1";
import { getCurrentUser,hashPassword,verifyPassword } from "@/lib/auth";
export const dynamic="force-dynamic";
type PasswordRow={password_hash:string};
export async function POST(request:Request){
 const user=await getCurrentUser(request);
 if(!user)return Response.json({error:"請先登入。"},{status:401,headers:{"Cache-Control":"no-store"}});
 try{
  const body=await request.json() as {currentPassword?:unknown;newPassword?:unknown;confirmPassword?:unknown};
  const currentPassword=typeof body.currentPassword==="string"?body.currentPassword:"";
  const newPassword=typeof body.newPassword==="string"?body.newPassword:"";
  const confirmPassword=typeof body.confirmPassword==="string"?body.confirmPassword:"";
  if(!currentPassword)return Response.json({error:"請輸入目前密碼。"},{status:400});
  if(newPassword.length<6||newPassword.length>12)return Response.json({error:"新密碼長度必須為 6 至 12 個字元。"},{status:400});
  if(newPassword!==confirmPassword)return Response.json({error:"兩次輸入的新密碼不一致。"},{status:400});
  if(currentPassword===newPassword)return Response.json({error:"新密碼不可與目前密碼相同。"},{status:400});
  const db=getD1();
  const row=await db.prepare("SELECT password_hash FROM users WHERE id=? AND status='active'").bind(user.id).first<PasswordRow>();
  if(!row||!(await verifyPassword(currentPassword,row.password_hash)))return Response.json({error:"目前密碼不正確。"},{status:400});
  const passwordHash=await hashPassword(newPassword);
  await db.prepare("UPDATE users SET password_hash=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='active'").bind(passwordHash,user.id).run();
  return Response.json({ok:true,message:"密碼已成功更新。"},{headers:{"Cache-Control":"no-store"}});
 }catch(error){console.error("CloudNest password change failed",error instanceof Error?error.message:String(error));return Response.json({error:"密碼更新失敗，請稍後再試。"},{status:503});}
}
