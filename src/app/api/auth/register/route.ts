import { getD1 } from "@/lib/d1";
import { createSessionCookie,hashPassword } from "@/lib/auth";
export const dynamic="force-dynamic";
export async function POST(request:Request){
  try{
    const body=await request.json() as {displayName?:unknown;email?:unknown;password?:unknown};
    const displayName=typeof body.displayName==="string"?body.displayName.trim():"";
    const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
    const password=typeof body.password==="string"?body.password:"";
    if(displayName.length<1||displayName.length>40)return Response.json({error:"顯示名稱需為 1 至 40 個字元。"},{status:400});
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return Response.json({error:"請輸入有效的電子郵件地址。"},{status:400});
    if(password.length<12||password.length>128)return Response.json({error:"密碼長度必須為 12 至 128 個字元。"},{status:400});
    const db=getD1();const existing=await db.prepare("SELECT id FROM users WHERE email=?").bind(email).first<{id:string}>();
    if(existing)return Response.json({error:"此電子郵件已經註冊。"},{status:409});
    const id=crypto.randomUUID();const passwordHash=await hashPassword(password);
    await db.prepare("INSERT INTO users (id,email,password_hash,display_name,role,status) VALUES (?,?,?,?,'member','active')").bind(id,email,passwordHash,displayName).run();
    const cookie=await createSessionCookie(id);
    return Response.json({ok:true,user:{id,email,displayName,role:"member"}},{status:201,headers:{"Set-Cookie":cookie,"Cache-Control":"no-store"}});
  }catch{return Response.json({error:"註冊暫時無法完成，請確認 SESSION_SECRET 與 D1 設定。"},{status:503});}
}
