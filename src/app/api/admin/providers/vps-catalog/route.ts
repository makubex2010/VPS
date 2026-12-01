import {getCurrentUser} from "@/lib/auth";
import {getD1} from "@/lib/d1";
export const dynamic="force-dynamic";
export const revalidate=0;
type Row={catalog_type:string;catalog_key:string;region_code:string|null;display_name:string;price_raw:number|null;price_currency:string|null;data_json:string;fetched_at:string};
export async function GET(request:Request){
 const user=await getCurrentUser(request);
 if(user?.role!=="admin")return Response.json({error:"需要管理員權限。"},{status:403,headers:{"Cache-Control":"no-store"}});
 const providerId=new URL(request.url).searchParams.get("providerId");
 if(!providerId||!/^[A-Za-z0-9_-]{2,64}$/.test(providerId))return Response.json({error:"供應商識別碼格式錯誤。"},{status:400});
 try{
  const provider=await getD1().prepare("SELECT id,category,adapter_key FROM providers WHERE id=?").bind(providerId).first<{id:string;category:string;adapter_key:string}>();
  if(!provider||provider.category!=="vps"||!["vultr","lightnode","ovhcloud","digitalocean"].includes(provider.adapter_key))return Response.json({error:"找不到 VPS 供應商。"},{status:404});
  const result=await getD1().prepare("SELECT catalog_type,catalog_key,region_code,display_name,price_raw,price_currency,data_json,fetched_at FROM provider_vps_catalog_snapshots WHERE provider_id=? AND available=1 ORDER BY catalog_type,display_name").bind(providerId).all<Row>();
  return Response.json({provider:provider.adapter_key,catalog:result.results.map(r=>{let data:unknown={};try{data=JSON.parse(r.data_json)}catch{}return {...r,data,data_json:undefined};}),lastSyncedAt:result.results.reduce((latest,r)=>r.fetched_at>latest?r.fetched_at:latest,"")},{headers:{"Cache-Control":"no-store"}});
 }catch(error){console.error("VPS catalog read failed",error instanceof Error?error.message:String(error));return Response.json({error:"讀取供應商目錄快取失敗，請確認已套用 Migration 0015。"},{status:503});}
}
