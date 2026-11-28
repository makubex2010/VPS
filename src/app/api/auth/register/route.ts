import { getD1 } from "@/lib/d1";
import { createSessionCookie,hashPassword } from "@/lib/auth";
export const dynamic="force-dynamic";
export async function POST(request:Request){
  let stage="request";
  try{
    const body=await request.json() as {displayName?:unknown;email?:unknown;password?:unknown};
    const displayName=typeof body.displayName==="string"?body.displayName.trim():"";
    const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
    const password=typeof body.password==="string"?body.password:"";
    if(displayName.length<1||displayName.length>40)return Response.json({error:"顯示名稱需為 1 至 40 個字元。"},{status:400});
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return Response.json({error:"請輸入有效的電子郵件地址。"},{status:400});
    if(password.length<6||password.length>12)return Response.json({error:"密碼長度必須為 6 至 12 個字元。"},{status:400});
    stage="database_read";
    const db=getD1();const existing=await db.prepare("SELECT id FROM users WHERE email=?").bind(email).first<{id:string}>();
    if(existing)return Response.json({error:"此電子郵件已經註冊。"},{status:409});
    stage="password_hash";
    const id=crypto.randomUUID();const passwordHash=await hashPassword(password);
    stage="database_insert";
    await db.prepare("INSERT INTO users (id,email,password_hash,display_name,role,status) VALUES (?,?,?,?,'member','active')").bind(id,email,passwordHash,displayName).run();
    stage="session_cookie";
    const cookie=await createSessionCookie(id);
    return Response.json({ok:true,user:{id,email,displayName,role:"member"}},{status:201,headers:{"Set-Cookie":cookie,"Cache-Control":"no-store"}});
  }catch(error){
    console.error("CloudNest registration failed",{stage,error:error instanceof Error?error.message:String(error)});
    const message=stage==="session_cookie"?"會員資料已建立，但登入 Session 設定失敗。請檢查 Cloudflare 的 SESSION_SECRET。":stage==="database_read"||stage==="database_insert"?"資料庫操作失敗。請檢查 D1 綁定及 users 資料表結構。":"註冊服務暫時無法完成，請稍後再試。";
    return Response.json({error:message,stage},{status:503,headers:{"Cache-Control":"no-store"}});
  }
}
