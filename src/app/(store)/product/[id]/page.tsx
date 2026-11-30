"use client";
import {useEffect,useState} from "react";
import {notFound,useParams} from "next/navigation";
import {products,formatTwd,rentalTerms,type RentalTerm} from "@/lib/catalog";
type Plan={id:string;term_unit:"day"|RentalTerm;term_count:number;price_twd:number};
export default function ProductDetail(){
 const params=useParams<{id:string}>();const p=products.find(x=>x.id===params.id);
 const [plans,setPlans]=useState<Plan[]>([]);
 useEffect(()=>{if(!p)return;let live=true;fetch("/api/products/"+p.id,{cache:"no-store"}).then(r=>r.json()).then(d=>{if(live&&Array.isArray(d.rental_plans))setPlans(d.rental_plans);}).catch(()=>{});return()=>{live=false;};},[p?.id]);
 if(!p)return notFound();
 const visiblePlans=p.category==="cloud_phone"
  ? plans.filter(x=>x.term_unit==="day"&&[30,90,365].includes(x.term_count)).sort((a,b)=>a.term_count-b.term_count)
  : rentalTerms.map(t=>({id:t.id,term_unit:t.id,term_count:1,price_twd:plans.find(x=>x.term_unit===t.id)?.price_twd??p.prices[t.id]}));
 return <section className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1.2fr_.8fr]">
  <div><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">{p.category==="vps"?"VPS 虛擬主機":"Android 雲手機"}</span><h1 className="mt-5 text-4xl font-black">{p.name}</h1><p className="mt-3 text-lg text-slate-500">{p.tagline}</p><p className="mt-6 leading-8 text-slate-600">{p.description}</p>
  <h2 className="mt-9 text-xl font-black">方案規格</h2><ul className="mt-4 grid gap-3">{p.specs.map(x=><li key={x} className="rounded-xl border border-slate-200 bg-white p-4 text-slate-700">{x}</li>)}</ul>
  {p.operatingSystems&&<div className="mt-9"><h2 className="text-xl font-black">選擇作業系統</h2><p className="mt-2 text-sm text-slate-500">實際可安裝版本依所選機房與供應商映像檔庫存為準。</p><div className="mt-4 grid gap-2 sm:grid-cols-2">{p.operatingSystems.map(os=><div key={os} className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700">{os}</div>)}</div><p className="mt-3 text-xs leading-5 text-slate-400">Windows Server 需確認供應商提供合法授權及對應映像檔；未確認庫存的版本不保證可立即開通。</p></div>}
  </div>
  <aside className="h-fit rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"><h2 className="text-xl font-black">選擇租期</h2><div className="mt-4 grid gap-3">{visiblePlans.length?visiblePlans.map(plan=><div key={plan.id} className="flex justify-between rounded-xl bg-slate-50 p-3 text-sm"><span>{p.category==="cloud_phone"?plan.term_count+" 天":rentalTerms.find(t=>t.id===plan.term_unit)?.label}</span><strong>{formatTwd(plan.price_twd)}</strong></div>):<p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">目前沒有可租用方案，請稍後再試。</p>}</div><p className="mt-4 text-xs leading-5 text-slate-400">雲手機租期依 VMOS 30／90／365 天方案；VPS 維持月／季／年租。價格以管理後台設定為準。</p><a href="/register" className="mt-5 block rounded-xl bg-blue-600 px-4 py-3 text-center font-bold text-white">註冊後開始租用</a></aside>
 </section>;
}
