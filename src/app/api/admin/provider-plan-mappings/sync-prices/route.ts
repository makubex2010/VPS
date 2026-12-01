import {getCurrentUser} from "@/lib/auth";
import {getD1} from "@/lib/d1";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {VmosCloudClient} from "@/lib/providers/vmos/client";
export const dynamic="force-dynamic";
export const revalidate=0;
type Mapping={id:string;provider_id:string;provider_name:string;provider_sku_id:string;provider_product_id:string|null;provider_config_id:string|null;country_code:string|null;android_version:string;provider_term_days:number};
type Obj=Record<string,unknown>;
function obj(v:unknown):Obj|null{return v&&typeof v==="object"&&!Array.isArray(v)?v as Obj:null;}
function id(v:unknown):string{return typeof v==="string"||typeof v==="number"?String(v):"";}
function num(v:unknown):number|null{return typeof v==="number"&&Number.isFinite(v)?v:null;}
export async function POST(request:Request){
 const context=getCloudflareContext();
 const env=context.env as unknown as {VMOS_ACCESS_KEY?:string;VMOS_SECRET_KEY?:string;CRON_SECRET?:string};
 const user=await getCurrentUser(request);
 const isCron=!!env.CRON_SECRET&&request.headers.get("Authorization")==="Bearer "+env.CRON_SECRET;
 if(user?.role!=="admin"&&!isCron)return Response.json({error:"需要管理員權限。"},{status:403,headers:{"Cache-Control":"no-store"}});
 try{
  if(!env.VMOS_ACCESS_KEY||!env.VMOS_SECRET_KEY)return Response.json({error:"尚未設定 VMOS_ACCESS_KEY / VMOS_SECRET_KEY。"},{status:409,headers:{"Cache-Control":"no-store"}});
  const db=getD1();
  const rows=await db.prepare("SELECT m.id,m.provider_id,v.name AS provider_name,m.provider_sku_id,m.provider_product_id,m.provider_config_id,m.country_code,m.android_version,m.provider_term_days FROM provider_plan_mappings m JOIN providers v ON v.id=m.provider_id WHERE lower(v.name) LIKE '%vmos%'").all<Mapping>();
  if(!rows.results.length)return Response.json({ok:true,updated:0,skipped:0,message:"目前沒有 VMOS SKU 對應，請先建立 SKU 對應。"},{headers:{"Cache-Control":"no-store"}});
  const client=new VmosCloudClient(env.VMOS_ACCESS_KEY,env.VMOS_SECRET_KEY);
  const versions=[...new Set(rows.results.map(m=>m.android_version.replace(/^Android/i,"")).filter(v=>/^10$|^1[2-7]$/.test(v)))];
  const catalog=new Map<string,unknown>();
  await Promise.all(versions.map(async version=>{const response=await client.listSkus(Number(version));catalog.set(version,response.data);}));
  let updated=0,skipped=0;
  const now=new Date().toISOString();
  for(const m of rows.results){
   const root=obj(catalog.get(m.android_version.replace(/^Android/i,"")));
   const series=Array.isArray(root?.configs)?root!.configs:[];
   let quote:number|null=null,source:string|null=null;
   for(const configValue of series){
    const config=obj(configValue);if(!config)continue;
    if(id(root?.goodId)!==String(m.provider_product_id??"")||id(config.configId)!==String(m.provider_config_id??""))continue;
    const countries=Array.isArray(config.countryList)?config.countryList.map(obj).filter((x):x is Obj=>!!x):[];
    if(m.country_code&&!countries.some(c=>id(c.armCountryCode).toUpperCase()===m.country_code!.toUpperCase()))continue;
    const packages=Array.isArray(config.goodTimes)?config.goodTimes.map(obj).filter((x):x is Obj=>!!x):[];
    const pkg=packages.find(p=>id(p.id)===m.provider_sku_id&&num(p.goodTime)!==null&&num(p.goodTime)!/1440===m.provider_term_days);
    if(!pkg)continue;
    quote=num(pkg.currentPrice);source=quote!==null?"currentPrice":null;
    if(quote===null){quote=num(pkg.goodPrice);source=quote!==null?"goodPrice":null;}
    break;
   }
   if(quote===null||source===null){skipped++;continue;}
   await db.prepare("UPDATE provider_plan_mappings SET provider_price_raw=?,provider_price_source=?,provider_price_synced_at=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(quote,source,now,m.id).run();
   updated++;
  }
  await db.prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (lower(hex(randomblob(16))),?,'provider.vmos.price_sync','provider','vmos-cloud-phone',?)").bind(user?.id??null,JSON.stringify({updated,skipped,versions,quoteUnit:"unconfirmed"})).run();
  return Response.json({ok:true,updated,skipped,syncedAt:now,warning:"已更新 API 原始報價；VMOS 文件未明確標示報價幣別及最小單位，因此不會自動換算或覆寫內部成本。"}, {headers:{"Cache-Control":"no-store"}});
 }catch(e){console.error("VMOS price sync failed",e instanceof Error?e.message:String(e));return Response.json({error:e instanceof Error?e.message:"VMOS 報價同步失敗。"},{status:502,headers:{"Cache-Control":"no-store"}});}
}
