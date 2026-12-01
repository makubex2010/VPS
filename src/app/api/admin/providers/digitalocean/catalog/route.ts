import {getCurrentUser} from "@/lib/auth";
import {getD1} from "@/lib/d1";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {DigitalOceanClient} from "@/lib/providers/digitalocean/client";
export const dynamic="force-dynamic";
export const revalidate=0;
type Provider={id:string;category:string;adapter_key:string;secret_ref:string|null};
type Row={type:"region"|"plan"|"operating_system"|"package";key:string;region:string|null;name:string;price:number|null;currency:string|null;data:unknown};
export async function POST(request:Request){
 const user=await getCurrentUser(request);
 if(user?.role!=="admin")return Response.json({error:"需要管理員權限。"},{status:403,headers:{"Cache-Control":"no-store"}});
 try{
  const body=await request.json().catch(()=>({})) as {providerId?:unknown};
  const providerId=typeof body.providerId==="string"?body.providerId:"digitalocean-vps";
  if(!/^[A-Za-z0-9_-]{2,64}$/.test(providerId))return Response.json({error:"供應商識別碼格式錯誤。"},{status:400});
  const provider=await getD1().prepare("SELECT id,category,adapter_key,secret_ref FROM providers WHERE id=?").bind(providerId).first<Provider>();
  if(!provider||provider.category!=="vps"||provider.adapter_key!=="digitalocean")return Response.json({error:"找不到 DigitalOcean VPS 供應商。請先套用 Migration 0018。"},{status:404});
  if(!provider.secret_ref)return Response.json({error:"請先設定 DigitalOcean API Secret 名稱。"},{status:409});
  const env=getCloudflareContext().env as unknown as Record<string,unknown>;
  const token=env[provider.secret_ref];
  if(typeof token!=="string"||!token)return Response.json({error:`Cloudflare Secret ${provider.secret_ref} 尚未設定或未綁定此 Worker。`},{status:409});
  const client=new DigitalOceanClient(token);
  const [regions,sizes,images]=await Promise.all([client.listRegions(),client.listSizes(),client.listImages()]);
  const rows:Row[]=[
   ...regions.map(x=>({type:"region" as const,key:x.slug,region:null,name:x.name||x.slug,price:null,currency:null,data:x})),
   ...sizes.map(x=>({type:"plan" as const,key:x.slug,region:null,name:x.slug,price:typeof x.price_monthly==="number"?x.price_monthly:null,currency:"USD",data:{...x,price_hourly_usd:x.price_hourly??null,price_monthly_usd:x.price_monthly??null}})),
   ...sizes.flatMap(size=>(size.regions||[]).map(region=>({type:"package" as const,key:`${size.slug}:${region}`,region,name:`${size.slug} · ${region}`,price:typeof size.price_monthly==="number"?size.price_monthly:null,currency:"USD",data:{sizeSlug:size.slug,region,available:size.available!==false}}))),
   ...images.map(x=>({type:"operating_system" as const,key:String(x.id),region:null,name:x.name,price:null,currency:null,data:x}))
  ];
  if(!rows.length)return Response.json({ok:true,updated:0,message:"DigitalOcean API 沒有回傳目錄資料；原有快取未變更。"},{headers:{"Cache-Control":"no-store"}});
  const db=getD1();
  const types=[...new Set(rows.map(x=>x.type))];
  for(const type of types)await db.prepare("UPDATE provider_vps_catalog_snapshots SET available=0 WHERE provider_id=? AND catalog_type=?").bind(provider.id,type).run();
  for(let i=0;i<rows.length;i+=80){
   const batch=rows.slice(i,i+80).map(x=>db.prepare("INSERT INTO provider_vps_catalog_snapshots (id,provider_id,catalog_type,catalog_key,region_code,display_name,price_raw,price_currency,data_json,available,fetched_at) VALUES (?,?,?,?,?,?,?,?,?,1,CURRENT_TIMESTAMP) ON CONFLICT(provider_id,catalog_type,catalog_key) DO UPDATE SET region_code=excluded.region_code,display_name=excluded.display_name,price_raw=excluded.price_raw,price_currency=excluded.price_currency,data_json=excluded.data_json,available=1,fetched_at=CURRENT_TIMESTAMP").bind(`do_${provider.id}_${x.type}_${x.key}`,provider.id,x.type,x.key,x.region,x.name,x.price,x.currency,JSON.stringify(x.data)));
   await db.batch(batch);
  }
  await db.prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (lower(hex(randomblob(16))),?,?,?,?,?)").bind(user.id,"provider.digitalocean.catalog_sync","provider",provider.id,JSON.stringify({regions:regions.length,sizes:sizes.length,images:images.length,regionSizePairs:rows.filter(x=>x.type==="package").length,readOnly:true})).run();
  return Response.json({ok:true,readOnly:true,counts:{regions:regions.length,sizes:sizes.length,regionSizePairs:rows.filter(x=>x.type==="package").length,operatingSystems:images.length,currency:"USD"},sample:rows.filter(x=>x.type==="plan").slice(0,12).map(x=>({name:x.name,price:x.price,currency:x.currency})),message:`DigitalOcean 目錄同步完成：${regions.length} 個地區、${sizes.length} 個 Droplet 規格、${rows.filter(x=>x.type==="package").length} 個規格／地區組合、${images.length} 個系統映像。價格為 API 回傳的 USD 月租與時租；僅讀取資料，沒有建立 Droplet。`},{headers:{"Cache-Control":"no-store"}});
 }catch(error){
  console.error("DigitalOcean catalog sync failed",error instanceof Error?error.message:String(error));
  return Response.json({ok:false,error:error instanceof Error?error.message:"DigitalOcean 目錄同步失敗。"},{status:502,headers:{"Cache-Control":"no-store"}});
 }
}
