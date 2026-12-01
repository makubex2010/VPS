import {getCurrentUser} from "@/lib/auth";
import {getD1} from "@/lib/d1";
import {getCloudflareContext} from "@opennextjs/cloudflare";
export const dynamic="force-dynamic";
export const revalidate=0;
type Row={id:string;provider_price_raw:number|null;provider_price_source:string|null;provider_price_currency:string|null;provider_price_unit_multiplier:number;target_margin_bps:number;provider_price_synced_at:string|null;price_twd:number};
type Fx={date:string;base:string;quote:string;rate:number};
async function getRate(currency:string):Promise<Fx>{
 if(currency==="TWD")return {date:new Date().toISOString().slice(0,10),base:"TWD",quote:"TWD",rate:1};
 const response=await fetch("https://api.frankfurter.dev/v2/rate/"+encodeURIComponent(currency)+"/TWD",{headers:{Accept:"application/json"},signal:AbortSignal.timeout(10000),cache:"no-store"});
 if(!response.ok)throw new Error("無法取得 "+currency+"/TWD 匯率（HTTP "+response.status+"）。");
 const data=await response.json() as Partial<Fx>;
 if(typeof data.rate!=="number"||!Number.isFinite(data.rate)||data.rate<=0||typeof data.date!=="string")throw new Error(currency+"/TWD 匯率回傳格式錯誤。");
 return data as Fx;
}
export async function POST(request:Request){
 const env=getCloudflareContext().env as unknown as {CRON_SECRET?:string};
 const user=await getCurrentUser(request);
 const isCron=!!env.CRON_SECRET&&request.headers.get("Authorization")==="Bearer "+env.CRON_SECRET;
 if(user?.role!=="admin"&&!isCron)return Response.json({error:"需要管理員權限。"},{status:403,headers:{"Cache-Control":"no-store"}});
 try{
  const db=getD1();
  const result=await db.prepare("SELECT m.id,m.provider_price_raw,m.provider_price_source,m.provider_price_currency,m.provider_price_unit_multiplier,m.target_margin_bps,m.provider_price_synced_at,r.price_twd FROM provider_plan_mappings m JOIN rental_plans r ON r.id=m.plan_id WHERE m.provider_price_raw IS NOT NULL").all<Row>();
  const rows=result.results;
  const configured=rows.filter(x=>!!x.provider_price_currency&&x.provider_price_unit_multiplier>0);
  const unconfigured=rows.length-configured.length;
  const currencies=[...new Set(configured.map(x=>x.provider_price_currency!))];
  const rates=new Map<string,Fx>();
  const errors:string[]=[];
  await Promise.all(currencies.map(async c=>{try{rates.set(c,await getRate(c));}catch(e){errors.push(c+": "+(e instanceof Error?e.message:"匯率取得失敗"));}}));
  let updated=0,belowCost=0;
  for(const row of configured){
   const currency=row.provider_price_currency!;
   const fx=rates.get(currency);
   if(!fx){errors.push(row.id+": 缺少匯率");continue;}
   const normalized=row.provider_price_raw!*row.provider_price_unit_multiplier;
   const cost=Math.ceil(normalized*fx.rate);
   const margin=Math.min(9000,Math.max(0,row.target_margin_bps));
   const profit=row.price_twd-cost;
   if(profit<0)belowCost++;
   await db.prepare("UPDATE provider_plan_mappings SET provider_cost_twd=?,provider_fx_rate=?,provider_fx_date=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(cost,fx.rate,fx.date,row.id).run();
   await db.prepare("INSERT INTO provider_price_history (id,mapping_id,provider_price_raw,provider_price_source,quote_currency,unit_multiplier,fx_rate,fx_date,cost_twd) VALUES (?,?,?,?,?,?,?,?,?)").bind(crypto.randomUUID().replaceAll("-",""),row.id,row.provider_price_raw,row.provider_price_source||"API",currency,row.provider_price_unit_multiplier,fx.rate,fx.date,cost).run();
   updated++;
  }
  await db.prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (lower(hex(randomblob(16))),?,'provider.cost.recalculate','provider','all',?)").bind(user?.id??null,JSON.stringify({updated,unconfigured,belowCost,currencies,source:"Frankfurter v2",errors})).run();
  return Response.json({ok:true,updated,unconfigured,belowCost,currencies,errors,warning:"台幣成本為供應商原始報價 × 管理員設定的單位倍率 × 最新參考匯率，採無條件進位。建議售價只供參考，不會自動改動前台售價。"}, {headers:{"Cache-Control":"no-store"}});
 }catch(e){console.error("Provider cost recalculation failed",e instanceof Error?e.message:String(e));return Response.json({error:e instanceof Error?e.message:"成本換算失敗。請確認報價幣別與匯率服務。"},{status:502,headers:{"Cache-Control":"no-store"}});}
}
