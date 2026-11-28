import { getD1 } from "@/lib/d1";
import { createSessionCookie,verifyPassword } from "@/lib/auth";
export const dynamic="force-dynamic";
type User={id:string;email:string;display_name:string;password_hash:string;role:"member"|"admin"|"support";status:"active"|"suspended"|"pending"};
export async function POST(request:Request){
  try{
    const body=await request.json() as {email?:unknown;password?:unknown};
    const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
    const password=typeof body.password==="string"?body.password:"";
    if(!email||!password||email.length>254||password.length>128)return Response.json({error:"電子郵件或密碼錯誤。"},{status:401});
    const user=await getD1().prepare("SELECT id,email,display_name,password_hash,role,status FROM users WHERE email=?").bind(email).first<User>();
    if(!user||user.status!=="active"||!(await verifyPassword(password,user.password_hash)))return Response.json({error:"電子郵件或密碼錯誤。"},{status:401});
    const cookie=await createSessionCookie(user.id);
    return Response.json({ok:true,user:{id:user.id,email:user.email,displayName:user.display_name,role:user.role}},{headers:{"Set-Cookie":cookie,"Cache-Control":"no-store"}});
  }catch{return Response.json({error:"登入服務暫時無法使用，請稍後再試。"},{status:503});}
}
