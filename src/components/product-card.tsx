"use client";
import {useEffect,useState} from "react";
import type {Product,RentalTerm} from "@/lib/catalog";
import {formatTwd,rentalTerms} from "@/lib/catalog";
type ApiPlan={id:string;term_unit:RentalTerm;price_twd:number};
export function ProductCard({product}:{product:Product}){
 const [plans,setPlans]=useState<ApiPlan[]>([]);
 useEffect(()=>{let live=true;fetch("/api/products?category="+product.category,{cache:"no-store"}).then(r=>r.json()).then(d=>{if(live){const p=d.products?.find((x:{id:string})=>x.id===product.id);if(p)setPlans(p.rental_plans??[]);}}).catch(()=>{});return()=>{live=false;};},[product.id,product.category]);
 const monthly=plans.find(p=>p.term_unit==="month")?.price_twd??product.prices.month;
 return <article className="flex flex-col rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
  <div className="flex items-center justify-between"><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">{product.category==="vps"?"VPS 虛擬主機":"Android 雲手機"}</span><span className="text-xs text-slate-400">{product.region}</span></div>
  <h3 className="mt-5 text-xl font-black text-slate-900">{product.name}</h3><p className="mt-2 text-sm text-slate-500">{product.tagline}</p>
  <ul className="mt-5 grid gap-2 text-sm text-slate-600">{product.specs.map(s=><li key={s}>✓ {s}</li>)}</ul>
  {product.operatingSystems&&<div className="mt-4 rounded-2xl bg-slate-50 p-3"><div className="mb-2 text-xs font-bold text-slate-700">可選作業系統</div><div className="flex flex-wrap gap-1.5">{product.operatingSystems.map(os=><span key={os} className="rounded-full border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600">{os}</span>)}</div></div>}
  <div className="mt-6 border-t border-slate-100 pt-5"><div className="text-xs text-slate-500">月租價格</div><div className="mt-1 text-3xl font-black text-slate-900">{formatTwd(monthly)}<span className="text-sm font-medium text-slate-400"> / 月</span></div></div>
  <a href={`/product/${product.id}`} className="mt-5 rounded-xl bg-blue-600 px-4 py-3 text-center text-sm font-bold text-white hover:bg-blue-700">查看方案</a>
  <div className="mt-3 flex flex-wrap gap-2">{rentalTerms.map(t=><span key={t.id} className="rounded-full bg-slate-50 px-2.5 py-1 text-xs text-slate-500">{t.label}</span>)}</div>
 </article>;
}
