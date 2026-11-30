"use client";
import { useEffect,useState } from "react";
type Payment={id:string;order_id:string;provider:string;provider_trade_no:string|null;merchant_trade_no:string|null;amount_twd:number;status:string;payment_url:string|null;paid_at:string|null;created_at:string;order_status:string;email:string;display_name:string};
type Stats={total:number;paid_amount:number;pending_count:number;failed_count:number};
export default function AdminPayments(){
 const [rows,setRows]=useState<Payment[]>([]),[stats,setStats]=useState<Stats>({total:0,paid_amount:0,pending_count:0,failed_count:0});
 const [status,setStatus]=useState("all"),[provider,setProvider]=useState("all"),[loading,setLoading]=useState(true),[error,setError]=useState("");
 async function load(){
  setLoading(true);setError("");
  try{const q=new URLSearchParams({status,provider,limit:"100"});const r=await fetch("/api/admin/payments?"+q,{cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error||"讀取失敗");setRows(d.payments||[]);setStats(d.stats||stats);}
  catch(e){setError(e instanceof Error?e.message:"讀取交易紀錄失敗");}finally{setLoading(false);}
 }
 useEffect(()=>{void load()},[status,provider]);
 const money=(v:number)=>new Intl.NumberFormat("zh-TW",{style:"currency",currency:"TWD",maximumFractionDigits:0}).format(v);
 const label=(v:string)=>({pending:"待付款",paid:"已付款",failed:"付款失敗",voided:"已取消"}[v]||v);
 return <section className="mx-auto max-w-7xl px-5 py-10">
  <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-bold text-blue-600">營運管理／金流</p><h1 className="mt-2 text-3xl font-black text-slate-900">交易與付款紀錄</h1><p className="mt-2 text-sm text-slate-500">僅顯示交易摘要；不公開金流密鑰或完整回呼原文。</p></div><button onClick={()=>void load()} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold">重新整理</button></div>
  <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
   {[["交易筆數",String(stats.total)],["已收款金額",money(stats.paid_amount)],["待付款",String(stats.pending_count)],["付款失敗",String(stats.failed_count)]].map(([k,v])=><div key={k} className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{k}</p><p className="mt-2 text-2xl font-black text-slate-900">{v}</p></div>)}
  </div>
  <div className="mt-7 flex flex-wrap gap-3"><label className="text-sm text-slate-600">付款狀態<select value={status} onChange={e=>setStatus(e.target.value)} className="ml-2 rounded-lg border border-slate-200 bg-white px-3 py-2"><option value="all">全部</option><option value="pending">待付款</option><option value="paid">已付款</option><option value="failed">付款失敗</option><option value="voided">已取消</option></select></label><label className="text-sm text-slate-600">金流渠道<select value={provider} onChange={e=>setProvider(e.target.value)} className="ml-2 rounded-lg border border-slate-200 bg-white px-3 py-2"><option value="all">全部渠道</option><option value="ecpay">綠界 ECPay</option><option value="newebpay">藍新 NewebPay</option></select></label></div>
  {error&&<p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
  <div className="mt-5 overflow-x-auto rounded-2xl border border-slate-200 bg-white"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr>{["建立時間","會員","訂單編號","金流","交易編號","金額","付款狀態","訂單狀態"].map(x=><th key={x} className="px-4 py-3 font-semibold">{x}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map(x=><tr key={x.id}><td className="px-4 py-3">{new Date(x.created_at.replace(" ","T")+"Z").toLocaleString("zh-TW")}</td><td className="px-4 py-3"><div className="font-semibold">{x.display_name}</div><div className="text-xs text-slate-500">{x.email}</div></td><td className="px-4 py-3 font-mono text-xs">{x.order_id.slice(0,12)}…</td><td className="px-4 py-3">{x.provider==="ecpay"?"綠界 ECPay":"藍新 NewebPay"}</td><td className="px-4 py-3 font-mono text-xs">{x.provider_trade_no||x.merchant_trade_no||"—"}</td><td className="px-4 py-3 font-semibold">{money(x.amount_twd)}</td><td className="px-4 py-3">{label(x.status)}</td><td className="px-4 py-3">{x.order_status}</td></tr>)}</tbody></table>{!loading&&rows.length===0&&<p className="p-10 text-center text-slate-500">目前沒有符合條件的交易紀錄。</p>}{loading&&<p className="p-10 text-center text-slate-500">正在讀取交易紀錄…</p>}</div>
  <p className="mt-4 text-xs text-slate-400">顯示最近 100 筆交易。此頁僅供查詢，不提供人工修改付款狀態，避免未經金流驗證的帳務變更。</p>
 </section>
}
