"use client";
import {useEffect,useState} from "react";
import {notFound,useParams} from "next/navigation";
import {products,formatTwd,rentalTerms,type RentalTerm} from "@/lib/catalog";
type Plan={id:string;term_unit:RentalTerm;term_count:number;price_twd:number};
export default function ProductDetail(){
 const params=useParams<{id:string}>();const p=products.find(x=>x.id===params.id);
 const [plans,setPlans]=useState<Plan[]>([]);
 useEffect(()=>{if(!p)return;let live=true;fetch("/api/products/"+p.id,{cache:"no-store"}).then(r=>r.json()).then(d=>{if(live&&Array.isArray(d.rental_plans))setPlans(d.rental_plans);}).catch(()=>{});return()=>{live=false;};},[p?.id]);
 if(!p)return notFound();
 const price=(term:RentalTerm)=>plans.find(x=>x.term_unit===term)?.price_twd??p.prices[term];
 return <section className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1.2fr_.8fr]">
  <div><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">{p.category==="vps"?"VPS 虛擬主機":"Android 雲手機"}</span><h1 className="mt-5 text-4xl font-black">{p.name}</h1><p className="mt-3 text-lg text-slate-500">{p.tagline}</p><p className="mt-6 leading-8 text-slate-600">{p.description}</p>
  <h2 className="mt-9 text-xl font-black">方案規格</h2><ul className="mt-4 grid gap-3">{p.specs.map(x=><li key={x} className="rounded-xl border border-slate-200 bg-white p-4 text-slate-700">{x}</li>)}</ul>
  {p.operatingSystems&&<div className="mt-9"><h2 className="text-xl font-black">選擇作業系統</h2><p className="mt-2 text-sm text-slate-500">實際可安裝版本依所選機房與供應商映像檔庫存為準。</p><div className="mt-4 grid gap-2 sm:grid-cols-2">{p.operatingSystems.map(os=><div key={os} className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700">{os}</div>)}</div><p className="mt-3 text-xs leading-5 text-slate-400">Windows Server 需確認供應商提供合法授權及對應映像檔；未確認庫存的版本不保證可立即開通。</p></div>}
  </div>
  <aside className="h-fit rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"><h2 className="text-xl font-black">選擇租期</h2><div className="mt-4 grid gap-3">{rentalTerms.map(t=><div key={t.id} className="flex justify-between rounded-xl bg-slate-50 p-3 text-sm"><span>{t.label}</span><strong>{formatTwd(price(t.id))}</strong></div>)}</div><p className="mt-4 text-xs leading-5 text-slate-400">價格由 CloudNest 管理後台設定，以下單時顯示的有效價格為準。</p><a href="/register" className="mt-5 block rounded-xl bg-blue-600 px-4 py-3 text-center font-bold text-white">註冊後開始租用</a></aside>
 </section>;
}
