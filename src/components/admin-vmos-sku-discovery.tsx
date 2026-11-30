"use client";
import {useMemo,useState} from "react";
type Result={ok:boolean;connected:boolean;message:string;android13?:unknown;android15?:unknown};
type Sku={name:string;goodId:string|null;model:string|null;countryCodes:string[];countryNames:string[];raw:Record<string,unknown>};
function collect(value:unknown,out:Sku[],seen:Set<object>){
 if(!value||typeof value!=="object")return;
 if(seen.has(value as object))return;seen.add(value as object);
 if(Array.isArray(value)){for(const item of value)collect(item,out,seen);return;}
 const o=value as Record<string,unknown>;
 if(typeof o.configName==="string"){
  const countryList=Array.isArray(o.countryList)?o.countryList as Record<string,unknown>[]:[];
  const codes=countryList.map(x=>x.armCountryCode).filter((x):x is string=>typeof x==="string");
  const names=countryList.map(x=>x.armCountryMsg).filter((x):x is string=>typeof x==="string");
  const id=o.goodId??o.goodsId??o.good_id;
  out.push({name:o.configName,goodId:typeof id==="string"||typeof id==="number"?String(id):null,model:typeof o.configModel==="string"?o.configModel:null,countryCodes:[...new Set(codes)],countryNames:[...new Set(names)],raw:o});
 }
 for(const [key,child] of Object.entries(o)){if(key!=="countryList")collect(child,out,seen);}
}
function parseSkus(value:unknown){const out:Sku[]=[];collect(value,out,new Set());return out;}
function SkuList({title,data}:{title:string;data:unknown}){
 const skus=useMemo(()=>parseSkus(data),[data]);
 return <div className="min-w-0"><div className="mb-2 flex items-center justify-between gap-2"><h3 className="font-bold">{title}</h3><span className="text-xs text-slate-500">{skus.length} 個規格</span></div>{skus.length===0?<div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">回傳資料中未找到 configName 欄位的 SKU 項目；請展開原始資料核對，系統不會自行猜測 SKU ID。</div>:<div className="grid gap-2 sm:grid-cols-2">{skus.map((sku,i)=><details key={sku.name+"-"+i} className="rounded-lg border border-slate-200 p-3"><summary className="cursor-pointer text-sm font-semibold">{sku.name}<span className="ml-2 text-xs font-normal text-slate-500">{sku.model||"型號未提供"}</span></summary><dl className="mt-3 grid grid-cols-[90px_1fr] gap-x-2 gap-y-1 text-xs"><dt className="text-slate-500">供應商 goodId</dt><dd className="break-all font-mono">{sku.goodId||"API 未提供，不能建立採購對應"}</dd><dt className="text-slate-500">可用地區</dt><dd>{sku.countryNames.length?sku.countryNames.join("、"):sku.countryCodes.join(", ")||"未提供"}</dd><dt className="text-slate-500">地區代碼</dt><dd>{sku.countryCodes.join(", ")||"未提供"}</dd></dl><details className="mt-3"><summary className="cursor-pointer text-xs text-blue-700">查看此 SKU 原始欄位</summary><pre className="mt-2 max-h-64 overflow-auto rounded bg-slate-50 p-2 text-[11px] leading-5">{JSON.stringify(sku.raw,null,2)}</pre></details></details>)}</div>}<details className="mt-3"><summary className="cursor-pointer text-xs font-semibold text-slate-600">查看完整 API 回傳 JSON</summary><pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-slate-50 p-3 text-xs leading-5">{JSON.stringify(data,null,2)}</pre></details></div>;
}
export default function AdminVmosSkuDiscovery(){
 const [loading,setLoading]=useState(false),[result,setResult]=useState<Result|null>(null);
 async function discover(){setLoading(true);setResult(null);try{const r=await fetch("/api/admin/providers/vmos/test",{method:"POST",cache:"no-store"});const d=await r.json() as Result;if(!r.ok||!d.ok)throw new Error(d.message||"VMOS SKU 查詢失敗");setResult(d);}catch(e){setResult({ok:false,connected:false,message:e instanceof Error?e.message:"VMOS API 查詢失敗"});}finally{setLoading(false);}}
 return <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold text-blue-600">VMOS API · 唯讀操作</p><h2 className="mt-1 text-2xl font-black text-slate-900">VMOS SKU 規格目錄</h2><p className="mt-2 text-sm text-slate-500">解析供應商回傳的型號、goodId 與可用地區，作為後續商品綁定依據；不建立設備、不扣款、不寫入商品。</p></div><button type="button" onClick={()=>void discover()} disabled={loading} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{loading?"查詢中…":"重新同步 VMOS SKU"}</button></div>
 {result&&<div className="mt-5 rounded-xl border border-slate-200 p-4"><p role="status" className={result.ok?"text-sm font-semibold text-green-700":"text-sm font-semibold text-red-700"}>{result.message}</p>{result.ok&&<div className="mt-4 grid gap-5 lg:grid-cols-2"><SkuList title="Android 13" data={result.android13}/><SkuList title="Android 15" data={result.android15}/></div>}</div>}
 <p className="mt-4 rounded-lg bg-blue-50 p-3 text-xs leading-6 text-blue-800">安全規則：只有供應商明確回傳 goodId 的項目才具備後續採購對應所需的識別碼；沒有 goodId 的項目只展示、不允許猜測或自動上架。完成 SKU 與 CloudNest 方案核對後，才會進入啟用流程。</p></section>;
}
