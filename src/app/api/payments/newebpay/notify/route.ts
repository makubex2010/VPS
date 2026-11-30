import { getD1 } from "@/lib/d1";
import { decryptNewebpay, newebpayTradeSha, paymentEnv } from "@/lib/payments/gateways";
export const dynamic="force-dynamic";
export const revalidate=0;
export async function POST(request:Request){
 try{
  const env=paymentEnv(),key=env.NEWEBPAY_HASH_KEY,iv=env.NEWEBPAY_HASH_IV;
  if(env.PAYMENT_SANDBOX!=="true"||!key||!iv)return new Response("CONFIG_ERROR",{status:503});
  const form=await request.formData(),tradeInfo=String(form.get("TradeInfo")||""),tradeSha=String(form.get("TradeSha")||"");
  if(!tradeInfo||!tradeSha)return new Response("INVALID_CALLBACK",{status:400});
  const expected=await newebpayTradeSha(tradeInfo,key,iv);
  if(expected.toLowerCase()!==tradeSha.toLowerCase())return new Response("TRADE_SHA_ERROR",{status:400});
  const info=await decryptNewebpay(tradeInfo,key,iv);
  const merchantOrderNo=info.get("MerchantOrderNo")||"",amount=Number(info.get("Amt")),status=info.get("Status")||"",respondCode=info.get("RespondCode")||"";
  if(status!=="SUCCESS"||respondCode!=="00"||!merchantOrderNo||!Number.isSafeInteger(amount))return new Response("1|OK");
  const db=getD1(),payment=await db.prepare("SELECT id,order_id,amount_twd,status FROM payments WHERE provider='newebpay' AND merchant_trade_no=?").bind(merchantOrderNo).first<{id:string;order_id:string;amount_twd:number;status:string}>();
  if(!payment||payment.amount_twd!==amount)return new Response("ORDER_NOT_FOUND_OR_AMOUNT_MISMATCH",{status:400});
  const payload=Object.fromEntries(info.entries());
  await db.batch([
   db.prepare("INSERT OR IGNORE INTO payment_events (id,provider,event_key,order_id,payload_json) VALUES (?,'newebpay',?,?,?)").bind(crypto.randomUUID(),merchantOrderNo,payment.order_id,JSON.stringify(payload)),
   db.prepare("UPDATE payments SET status='paid',provider_trade_no=?,paid_at=CURRENT_TIMESTAMP,raw_event_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").bind(info.get("TradeNo")||merchantOrderNo,JSON.stringify(payload),payment.id),
   db.prepare("UPDATE orders SET status='provisioning',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending_payment'").bind(payment.order_id),
   db.prepare("INSERT OR IGNORE INTO provisioning_jobs (id,order_id,rental_instance_id,status) SELECT ?,oi.order_id,ri.id,'queued' FROM order_items oi JOIN rental_instances ri ON ri.order_item_id=oi.id WHERE oi.order_id=? ORDER BY oi.rowid LIMIT 1").bind(crypto.randomUUID(),payment.order_id)
  ]);
  return new Response("1|OK",{headers:{"Content-Type":"text/plain; charset=utf-8"}});
 }catch(e){console.error("NewebPay callback failed",e instanceof Error?e.message:String(e));return new Response("ERROR",{status:500});}
}
