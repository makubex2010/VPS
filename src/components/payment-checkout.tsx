"use client";
import { useState } from "react";
export default function PaymentCheckout({orderId}:{orderId:string}){
 const [provider,setProvider]=useState<"ecpay"|"newebpay">("ecpay");
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function pay(){
  setBusy(true);setError("");
  try{
   const response=await fetch("/api/payments/create",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({orderId,provider})});
   const data=await response.json();
   if(!response.ok)throw new Error(data.error||"無法建立付款。");
   if(!data.sandbox||!data.action||!data.fields)throw new Error("金流回傳資料不完整。");
   const form=document.createElement("form");form.method="POST";form.action=data.action;form.acceptCharset="UTF-8";
   for(const [name,value] of Object.entries(data.fields as Record<string,string>)){const input=document.createElement("input");input.type="hidden";input.name=name;input.value=value;form.appendChild(input);}
   document.body.appendChild(form);form.submit();
  }catch(e){setError(e instanceof Error?e.message:"付款流程發生錯誤。");setBusy(false);}
 }
 return <main className="mx-auto max-w-xl px-5 py-14"><div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
  <p className="text-sm font-semibold text-blue-700">CLOUDNEST · 安全結帳</p><h1 className="mt-3 text-2xl font-bold text-slate-900">選擇付款方式</h1>
  <p className="mt-2 text-sm text-slate-500">訂單編號：{orderId}</p>
  <div className="mt-7 grid gap-3">
   <button type="button" onClick={()=>setProvider("ecpay")} className={`rounded-xl border p-4 text-left ${provider==="ecpay"?"border-blue-600 bg-blue-50":"border-slate-200"}`}><b>綠界 ECPay</b><p className="mt-1 text-xs text-slate-500">全方位金流測試環境</p></button>
   <button type="button" onClick={()=>setProvider("newebpay")} className={`rounded-xl border p-4 text-left ${provider==="newebpay"?"border-blue-600 bg-blue-50":"border-slate-200"}`}><b>藍新 NewebPay</b><p className="mt-1 text-xs text-slate-500">多功能收款 MPG 測試環境</p></button>
  </div>
  <div className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">目前僅連接測試環境，不會產生正式扣款。請使用金流商提供的測試帳號及測試付款資料。</div>
  {error&&<p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
  <button disabled={busy} onClick={pay} className="mt-6 w-full rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white disabled:opacity-50">{busy?"正在前往測試付款頁…":"前往測試付款"}</button>
 </div></main>
}
