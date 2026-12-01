import {getCurrentUser} from "@/lib/auth";
import {getD1} from "@/lib/d1";
export const dynamic="force-dynamic";
export const revalidate=0;
type Mapping={id:string;provider_price_raw:number;provider_price_currency:string;provider_price_unit_multiplier:number};
type Fx={date:string;rate:number};
async function getRate(currency:string):Promise<Fx>{
 if(currency==="TWD")return {date:new Date().toISOString().slice(0,10),rate:1};
 const response=await fetch("https://api.frankfurter.dev/v2/rate/"+encodeURIComponent(currency)+"/TWD",{headers:{Accept:"application/json"},signal:AbortSignal.timeout(12000),cache:"no-store"});
 if(!response.ok)throw new Error("無法取得 "+currency+"／TWD 匯率（HTTP "+response.status+"）。");
 const data=await response.json() as {date?:unknown;rate?:unknown};
 if(typeof data.rate!=="number"||!Number.isFinite(data.rate)||data.rate<=0||typeof data.date!=="string")throw new Error(currency+"／TWD 匯率資料格式錯誤。");
 return {date:data.date,rate:data.rate};
}
/** Admin-triggered reference FX refresh and VPS supplier-cost calculation. No provider purchase calls. */
export async function POST(request:Request){
 const user=await getCurrentUser(request);
 if(user?.role!=="admin")return Response.json({error:"需要管理員權限。"},{status:403,headers:{"Cache-Control":"no-store"}});
 try{
  const db=getD1();
  const result=await db.prepare("SELECT id,provider_price_raw,provider_price_currency,provider_price_unit_multiplier FROM provider_vps_plan_mappings WHERE active=1 AND provider_price_raw IS NOT NULL AND provider_price_unit_multiplier>0 AND provider_price_currency IS NOT NULL").all<Mapping>();
  const rows=result.results;
  if(!rows.length)return Response.json({ok:true,updated:0,skipped:0,message:"沒有可換算的啟用中 VPS SKU。請先填寫供應商報價、幣別及大於 0 的報價單位倍率。"}, {headers:{"Cache-Control":"no-store"}});
  const currencies=[...new Set(rows.map(x=>x.provider_price_currency))];
  const rates=new Map<string,Fx>();
  for(const currency of currencies)rates.set(currency,await getRate(currency));
  const statements=[];
  let updated=0;
  for(const row of rows){
   const fx=rates.get(row.provider_price_currency);
   if(!fx)continue;
   const cost=Math.round(row.provider_price_raw*row.provider_price_unit_multiplier*fx.rate*100);
   if(!Number.isSafeInteger(cost)||cost<0)throw new Error("VPS 成本計算超出安全範圍，已停止本次同步。");
   statements.push(db.prepare("UPDATE provider_vps_plan_mappings SET provider_cost_twd=?,provider_fx_rate=?,provider_fx_date=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(cost,fx.rate,fx.date,row.id));
   statements.push(db.prepare("INSERT INTO provider_vps_price_history (id,mapping_id,provider_price_raw,quote_currency,unit_multiplier,fx_rate,fx_date,cost_twd) VALUES (?,?,?,?,?,?,?,?)").bind("vpsfx_"+crypto.randomUUID().replaceAll("-",""),row.id,row.provider_price_raw,row.provider_price_currency,row.provider_price_unit_multiplier,fx.rate,fx.date,cost));
   updated++;
  }
  if(statements.length)await db.batch(statements);
  await db.prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (lower(hex(randomblob(16))),?,'provider.vps_cost.fx_sync','provider_vps_plan_mapping','bulk',?)").bind(user.id,JSON.stringify({updated,currencies,source:"Frankfurter",readOnlyProviderCatalog:true})).run();
  return Response.json({ok:true,updated,skipped:0,currencies:[...rates.entries()].map(([currency,fx])=>({currency,rate:fx.rate,date:fx.date})),source:"Frankfurter",message:"VPS 供應商成本及匯率換算完成。匯率為參考匯率，請另計銀行手續費、稅費及供應商帳戶實際扣款差額。"}, {headers:{"Cache-Control":"no-store"}});
 }catch(error){
  console.error("VPS supplier FX sync failed",error instanceof Error?error.message:String(error));
  return Response.json({ok:false,error:error instanceof Error?error.message:"VPS 成本換算失敗。"}, {status:502,headers:{"Cache-Control":"no-store"}});
 }
}
