import { getD1 } from "@/lib/d1";
import { paymentEnv, verifyEcpay } from "@/lib/payments/gateways";
export const dynamic="force-dynamic";
export const revalidate=0;
export async function POST(request:Request){
 try{
  const env=paymentEnv(),key=env.ECPAY_HASH_KEY,iv=env.ECPAY_HASH_IV;
  if(!env.PAYMENT_SANDBOX||env.PAYMENT_SANDBOX!=="true"||!key||!iv)return new Response("0|CONFIG_ERROR",{status:503});
  const form=await request.formData(),fields:Record<string,string>={};
  form.forEach((v,k)=>{if(typeof v==="string")fields[k]=v;});
  if(!await verifyEcpay(fields,key,iv))return new Response("0|CHECK_MAC_VALUE_ERROR",{status:400});
  if(fields.RtnCode!=="1"||!fields.MerchantTradeNo||!/^\d+$/.test(fields.TradeAmt||""))return new Response("1|OK");
  const db=getD1(),amount=Number(fields.TradeAmt),trade=fields.MerchantTradeNo;
  const payment=await db.prepare("SELECT id,order_id,amount_twd,status FROM payments WHERE provider='ecpay' AND merchant_trade_no=?").bind(trade).first<{id:string;order_id:string;amount_twd:number;status:string}>();
  if(!payment||payment.amount_twd!==amount)return new Response("0|ORDER_NOT_FOUND_OR_AMOUNT_MISMATCH",{status:400});
  await db.batch([
   db.prepare("INSERT OR IGNORE INTO payment_events (id,provider,event_key,order_id,payload_json) VALUES (?,'ecpay',?,?,?)").bind(crypto.randomUUID(),trade,payment.order_id,JSON.stringify({RtnCode:fields.RtnCode,TradeNo:fields.TradeNo,TradeAmt:amount})),
   db.prepare("UPDATE payments SET status='paid',provider_trade_no=?,paid_at=CURRENT_TIMESTAMP,raw_event_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").bind(fields.TradeNo||trade,JSON.stringify(fields),payment.id),
   db.prepare("UPDATE orders SET status='provisioning',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending_payment'").bind(payment.order_id),
   db.prepare("INSERT OR IGNORE INTO provisioning_jobs (id,order_id,rental_instance_id,status) SELECT ?,oi.order_id,ri.id,'queued' FROM order_items oi JOIN rental_instances ri ON ri.order_item_id=oi.id WHERE oi.order_id=? ORDER BY oi.rowid LIMIT 1").bind(crypto.randomUUID(),payment.order_id)
  ]);
  return new Response("1|OK",{headers:{"Content-Type":"text/plain; charset=utf-8"}});
 }catch(e){console.error("ECPay callback failed",e instanceof Error?e.message:String(e));return new Response("0|SERVER_ERROR",{status:500});}
}
