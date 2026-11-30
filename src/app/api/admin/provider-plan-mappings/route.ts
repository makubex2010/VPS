import {getD1} from "@/lib/d1";
import {getCurrentUser} from "@/lib/auth";
export const dynamic="force-dynamic";
export const revalidate=0;
async function admin(request:Request){const u=await getCurrentUser(request);return u?.role==="admin"?u:null;}
type MappingRow={id:string;provider_id:string;provider_name:string;product_id:string;product_name:string;plan_id:string;term_unit:string;term_count:number;provider_sku_id:string;provider_product_id:string|null;provider_config_id:string|null;provider_region:string;country_code:string|null;android_version:string;provider_term_days:number;cost_minor:number;cost_currency:string;active:number;updated_at:string};
export async function GET(request:Request){
 if(!await admin(request))return Response.json({error:"需要管理員權限。"},{status:403,headers:{"Cache-Control":"no-store"}});
 try{const rows=await getD1().prepare("SELECT m.id,m.provider_id,v.name AS provider_name,m.product_id,p.name AS product_name,m.plan_id,r.term_unit,r.term_count,m.provider_sku_id,m.provider_product_id,m.provider_config_id,m.provider_region,m.country_code,m.android_version,m.provider_term_days,m.cost_minor,m.cost_currency,m.active,m.updated_at FROM provider_plan_mappings m JOIN providers v ON v.id=m.provider_id JOIN products p ON p.id=m.product_id JOIN rental_plans r ON r.id=m.plan_id ORDER BY p.name,r.term_unit,r.term_count").all<MappingRow>();return Response.json({mappings:rows.results},{headers:{"Cache-Control":"no-store"}});}catch(e){console.error("Provider mappings query failed",e instanceof Error?e.message:String(e));return Response.json({error:"無法讀取供應商 SKU 對應。請確認已套用 Migration 0007。"},{status:503});}
}
export async function POST(request:Request){
 const user=await admin(request);if(!user)return Response.json({error:"需要管理員權限。"},{status:403});
 try{
  const b=await request.json() as Record<string,unknown>;
  const {id,providerId,productId,planId,providerSkuId,providerProductId,providerConfigId,providerRegion,countryCode,androidVersion,providerTermDays,costMinor,costCurrency,active}=b;
  if(typeof id!=="string"||!/^[A-Za-z0-9_-]{2,64}$/.test(id)||typeof providerId!=="string"||typeof productId!=="string"||typeof planId!=="string"||typeof providerSkuId!=="string"||!providerSkuId.trim()||providerSkuId.length>100||typeof providerRegion!=="string"||!providerRegion.trim()||providerRegion.length>100||typeof androidVersion!=="string"||!/^Android(10|1[2-7])$/.test(androidVersion)||typeof providerTermDays!=="number"||!Number.isInteger(providerTermDays)||providerTermDays<1||Number(providerTermDays)>3650||typeof costMinor!=="number"||!Number.isSafeInteger(costMinor)||costMinor<0||typeof costCurrency!=="string"||!/^[A-Z]{3}$/.test(costCurrency)||typeof active!=="boolean"||(countryCode!==null&&countryCode!==undefined&&(typeof countryCode!=="string"||!/^[A-Z]{2}$/.test(countryCode))))return Response.json({error:"SKU 對應資料格式錯誤，請檢查供應商、商品、租期、SKU、區域、Android 版本與成本。"},{status:400});
  const db=getD1();
  const [provider,product,plan]=await Promise.all([
   db.prepare("SELECT id,name,category FROM providers WHERE id=?").bind(providerId).first<{id:string;name:string;category:string}>(),
   db.prepare("SELECT id,category FROM products WHERE id=?").bind(productId).first<{id:string;category:string}>(),
   db.prepare("SELECT id,product_id,term_unit,term_count FROM rental_plans WHERE id=?").bind(planId).first<{id:string;product_id:string;term_unit:string;term_count:number}>()
  ]);
  if(!provider||provider.category!=="cloud_phone"||!product||product.category!=="cloud_phone"||!plan||plan.product_id!==productId||plan.term_unit!=="day"||![30,90,365].includes(plan.term_count)||providerTermDays!==plan.term_count)return Response.json({error:"供應商對應必須是同一雲手機商品的 30、90 或 365 天方案，且供應商租期天數必須完全一致。"},{status:400});
  const isVmos=/vmos/i.test(provider.name);
  if(isVmos&&(!/^\d+$/.test(String(providerProductId??""))||!/^\d+$/.test(String(providerConfigId??""))||!/^\d+$/.test(providerSkuId.trim())))return Response.json({error:"VMOS 必須分別填入商品系列 ID、型號設定 ID 與租期套餐 ID，且均須為正整數。"},{status:400});
  if(!isVmos&&(providerProductId!==null&&providerProductId!==undefined||providerConfigId!==null&&providerConfigId!==undefined))return Response.json({error:"非 VMOS 供應商不可填入 VMOS 專用識別碼。"},{status:400});
  await db.prepare("INSERT INTO provider_plan_mappings (id,provider_id,product_id,plan_id,provider_sku_id,provider_product_id,provider_config_id,provider_region,country_code,android_version,provider_term_days,cost_minor,cost_currency,active) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(provider_id,plan_id) DO UPDATE SET id=excluded.id,product_id=excluded.product_id,provider_sku_id=excluded.provider_sku_id,provider_product_id=excluded.provider_product_id,provider_config_id=excluded.provider_config_id,provider_region=excluded.provider_region,country_code=excluded.country_code,android_version=excluded.android_version,provider_term_days=excluded.provider_term_days,cost_minor=excluded.cost_minor,cost_currency=excluded.cost_currency,active=excluded.active,updated_at=CURRENT_TIMESTAMP").bind(id,providerId,productId,planId,providerSkuId.trim(),providerProductId==null?null:String(providerProductId),providerConfigId==null?null:String(providerConfigId),providerRegion.trim(),countryCode??null,androidVersion,providerTermDays,costMinor,costCurrency,active?1:0).run();
  await db.prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (lower(hex(randomblob(16))),?,'provider.plan_mapping.upsert','provider_plan_mapping',?,?)").bind(user.id,id,JSON.stringify({providerId,productId,planId,providerProductId:providerProductId??null,providerConfigId:providerConfigId??null,providerPackageSkuId:providerSkuId,providerTermDays,active})).run();
  return Response.json({ok:true,message:active?"SKU 對應已啟用；租期與 VMOS 天數一致，此設定仍不會觸發設備採購。":"SKU 對應已儲存並停用。"}, {headers:{"Cache-Control":"no-store"}});
 }catch(e){console.error("Provider mapping save failed",e instanceof Error?e.message:String(e));return Response.json({error:"儲存 SKU 對應失敗。請確認沒有重複的供應商與租期設定。"},{status:503});}
}
