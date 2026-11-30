import { getD1 } from "@/lib/d1";
import { getCurrentUser } from "@/lib/auth";
import { callbackBase, ecpayCheckMac, encryptNewebpay, newebpayTradeSha, paymentEnv, requireSandbox, tradeNo } from "@/lib/payments/gateways";
export const dynamic="force-dynamic";
export const revalidate=0;
type Order={id:string;user_id:string;status:string;total_twd:number;currency:string};
export async function POST(request:Request){
 const user=await getCurrentUser(request);
 if(!user)return Response.json({error:"請先登入。"},{status:401});
 const origin=request.headers.get("Origin");
 if(origin&&origin!==new URL(request.url).origin)return Response.json({error:"來源驗證失敗。"},{status:403});
 try{
  const body=await request.json() as {orderId?:unknown;provider?:unknown};
  if(typeof body.orderId!=="string"||!["ecpay","newebpay"].includes(String(body.provider)))return Response.json({error:"訂單或金流參數錯誤。"},{status:400});
  const provider=body.provider as "ecpay"|"newebpay";
  const env=requireSandbox();
  const db=getD1();
  const order=await db.prepare("SELECT id,user_id,status,total_twd,currency FROM orders WHERE id=? AND user_id=?").bind(body.orderId,user.id).first<Order>();
  if(!order)return Response.json({error:"找不到此訂單。"},{status:404});
  if(order.status!=="pending_payment"||order.currency!=="TWD"||!Number.isInteger(order.total_twd)||order.total_twd<1)return Response.json({error:"此訂單目前不能付款。"},{status:409});
  const merchantNo=tradeNo(),now=Math.floor(Date.now()/1000),base=callbackBase(request);
  let action="",fields:Record<string,string>={},tradeSha="";
  if(provider==="ecpay"){
   const mid=env.ECPAY_MERCHANT_ID,key=env.ECPAY_HASH_KEY,iv=env.ECPAY_HASH_IV;
   if(!mid||!key||!iv)throw new Error("ECPay 測試 Secret 未完整設定。");
   action="https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5";
   const date=new Intl.DateTimeFormat("zh-TW",{timeZone:"Asia/Taipei",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).format(new Date()).replaceAll("-","/").replaceAll(".","/");
   fields={MerchantID:mid,MerchantTradeNo:merchantNo,MerchantTradeDate:date,PaymentType:"aio",TotalAmount:String(order.total_twd),TradeDesc:"CloudNest租用服務",ItemName:"CloudNest租用訂單",ReturnURL:base+"/api/payments/ecpay/notify",OrderResultURL:base+"/payment/result",ClientBackURL:base+"/dashboard",ChoosePayment:"ALL",EncryptType:"1"};
   fields.CheckMacValue=await ecpayCheckMac(fields,key,iv);
  }else{
   const mid=env.NEWEBPAY_MERCHANT_ID,key=env.NEWEBPAY_HASH_KEY,iv=env.NEWEBPAY_HASH_IV;
   if(!mid||!key||!iv)throw new Error("NewebPay 測試 Secret 未完整設定。");
   action="https://ccore.newebpay.com/MPG/mpg_gateway";
   const info={MerchantID:mid,RespondType:"JSON",TimeStamp:String(now),Version:"2.0",MerchantOrderNo:merchantNo,Amt:String(order.total_twd),ItemDesc:"CloudNest租用服務",Email:user.email,LoginType:"0",NotifyURL:base+"/api/payments/newebpay/notify",ReturnURL:base+"/payment/result",ClientBackURL:base+"/dashboard"};
   const encrypted=await encryptNewebpay(info,key,iv);
   tradeSha=await newebpayTradeSha(encrypted,key,iv);
   fields={MerchantID:mid,TradeInfo:encrypted,TradeSha:tradeSha,Version:"2.0"};
  }
  const paymentId=crypto.randomUUID();
  await db.prepare("INSERT INTO payments (id,order_id,provider,provider_trade_no,merchant_trade_no,amount_twd,status,payment_url) VALUES (?,?,?,?,?,?,'pending',?)")
   .bind(paymentId,order.id,provider,merchantNo,merchantNo,order.total_twd,action).run();
  return Response.json({ok:true,sandbox:true,provider,action,method:"POST",fields,merchantTradeNo:merchantNo,message:"已建立測試付款資料，請以表單 POST 導向金流測試頁；此流程不會使用正式環境。"}, {headers:{"Cache-Control":"no-store"}});
 }catch(e){console.error("Payment initiation failed",e instanceof Error?e.message:String(e));return Response.json({error:e instanceof Error?e.message:"建立付款失敗。"}, {status:503,headers:{"Cache-Control":"no-store"}});}
}
