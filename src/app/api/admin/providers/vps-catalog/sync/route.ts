import {getCurrentUser} from "@/lib/auth";
import {getD1} from "@/lib/d1";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {VultrClient} from "@/lib/providers/vultr/client";
import {LightNodeClient} from "@/lib/providers/lightnode/client";

export const dynamic="force-dynamic";
export const revalidate=0;
type Provider={id:string;category:string;adapter_key:string;secret_ref:string|null};
type CatalogRow={type:"region"|"plan"|"operating_system"|"package"|"image";key:string;region:string|null;name:string;price:number|null;currency:string|null;data:unknown};
type Obj=Record<string,unknown>;
function objectRows(value:unknown):Obj[]{return Array.isArray(value)?value.filter((x):x is Obj=>!!x&&typeof x==="object"&&!Array.isArray(x)):[];}
function str(value:unknown,fallback:string){return typeof value==="string"&&value.trim()?value.trim():fallback;}
function num(value:unknown):number|null{return typeof value==="number"&&Number.isFinite(value)&&value>=0?value:null;}
function pickKey(x:Obj,keys:string[],fallback:string){for(const k of keys){const v=x[k];if(typeof v==="string"||typeof v==="number")return String(v);}return fallback;}
async function saveCatalog(providerId:string,rows:CatalogRow[]){
 const db=getD1();
 const types=[...new Set(rows.map(x=>x.type))];
 for(const type of types)await db.prepare("UPDATE provider_vps_catalog_snapshots SET available=0 WHERE provider_id=? AND catalog_type=?").bind(providerId,type).run();
 const statements=rows.map(x=>db.prepare("INSERT INTO provider_vps_catalog_snapshots (id,provider_id,catalog_type,catalog_key,region_code,display_name,price_raw,price_currency,data_json,available,fetched_at) VALUES (?,?,?,?,?,?,?,?,?,1,CURRENT_TIMESTAMP) ON CONFLICT(provider_id,catalog_type,catalog_key) DO UPDATE SET region_code=excluded.region_code,display_name=excluded.display_name,price_raw=excluded.price_raw,price_currency=excluded.price_currency,data_json=excluded.data_json,available=1,fetched_at=CURRENT_TIMESTAMP").bind("vpscat_"+providerId+"_"+x.type+"_"+x.key,providerId,x.type,x.key,x.region,x.name,x.price,x.currency,JSON.stringify(x.data)));
 for(let i=0;i<statements.length;i+=80)await db.batch(statements.slice(i,i+80));
}
export async function POST(request:Request){
 const user=await getCurrentUser(request);
 if(user?.role!=="admin")return Response.json({error:"需要管理員權限。"},{status:403,headers:{"Cache-Control":"no-store"}});
 try{
  const body=await request.json().catch(()=>({})) as {providerId?:unknown};
  if(typeof body.providerId!=="string"||!/^[A-Za-z0-9_-]{2,64}$/.test(body.providerId))return Response.json({error:"供應商識別碼格式錯誤。"},{status:400});
  const provider=await getD1().prepare("SELECT id,category,adapter_key,secret_ref FROM providers WHERE id=?").bind(body.providerId).first<Provider>();
  if(!provider||provider.category!=="vps"||!["vultr","lightnode"].includes(provider.adapter_key))return Response.json({error:"此同步功能僅支援已設定的 Vultr 或 LightNode VPS 供應商。"},{status:404});
  const env=getCloudflareContext().env as unknown as Record<string,unknown>;
  let rows:CatalogRow[]=[];
  if(provider.adapter_key==="vultr"){
   if(!provider.secret_ref)return Response.json({error:"請先設定 Vultr API Secret 名稱。"},{status:409});
   const key=env[provider.secret_ref];if(typeof key!=="string")return Response.json({error:"Vultr Cloudflare Secret 尚未設定或未綁定 Worker。"},{status:409});
   const client=new VultrClient(key);
   const [regions,plans,oses]=await Promise.all([client.listRegions(),client.listPlans(),client.listOperatingSystems()]);
   rows.push(...regions.map(x=>({type:"region" as const,key:x.id,region:null,name:[x.city,x.country].filter(Boolean).join(", ")||x.id,price:null,currency:null,data:x})));
   rows.push(...plans.map(x=>({type:"plan" as const,key:x.id,region:null,name:x.id,price:num(x.monthly_cost),currency:"USD",data:x})));
   rows.push(...oses.map(x=>({type:"operating_system" as const,key:String(x.id),region:null,name:x.name,price:null,currency:null,data:x})));
  }else{
   const token=env.LIGHTNODE_API_TOKEN;
   if(typeof token!=="string"||!token)return Response.json({error:"尚未設定 LIGHTNODE_API_TOKEN。"},{status:409});
   const client=new LightNodeClient(token);
   const regionResult=await client.listRegions<{regions?:Obj[]}>();
   const regions=objectRows(regionResult.regions);
   rows.push(...regions.map(x=>({type:"region" as const,key:pickKey(x,["regionCode"],"unknown"),region:null,name:str(x.regionName,"未命名地區"),price:null,currency:null,data:x})));
   for(const region of regions){
    const code=pickKey(region,["regionCode"],"");
    if(!code)continue;
    const [packages,images]=await Promise.all([client.listPackages<Obj[]>(code),client.listImages<Obj[]>(code)]);
    rows.push(...objectRows(packages.packages).map(x=>({type:"package" as const,key:pickKey(x,["packageCode"],code+"_unknown"),region:code,name:pickKey(x,["packageName","packageCode"],"LightNode 套餐"),price:null,currency:null,data:x})));
    rows.push(...objectRows(images.images).map(x=>({type:"image" as const,key:pickKey(x,["imageResourceUUID"],code+"_image"),region:code,name:pickKey(x,["imageName","osVersionDetail","osVersion"],"LightNode 系統映像"),price:null,currency:null,data:x})));
   }
  }
  if(!rows.length)return Response.json({ok:true,updated:0,message:"供應商 API 沒有回傳可保存的目錄資料；原有快取未變更。"},{headers:{"Cache-Control":"no-store"}});
  await saveCatalog(provider.id,rows);
  await getD1().prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (lower(hex(randomblob(16))),?,'provider.vps_catalog.sync','provider',?,?)").bind(user.id,provider.id,JSON.stringify({adapter:provider.adapter_key,rows:rows.length,types:[...new Set(rows.map(x=>x.type))],readOnly:true})).run();
  return Response.json({ok:true,readOnly:true,updated:rows.length,counts:Object.fromEntries([...new Set(rows.map(x=>x.type))].map(t=>[t,rows.filter(x=>x.type===t).length])),message:"供應商目錄已同步並保存至 CloudNest。價格欄位僅保存 API 明確提供的報價；未提供的價格不會自行推算。此操作不會建立、採購或修改任何 VPS。"}, {headers:{"Cache-Control":"no-store"}});
 }catch(error){
  console.error("VPS provider catalog persistence failed",error instanceof Error?error.message:String(error));
  return Response.json({ok:false,error:error instanceof Error?error.message:"VPS 供應商目錄同步失敗。"}, {status:502,headers:{"Cache-Control":"no-store"}});
 }
}
