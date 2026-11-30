"use client";
import {useEffect,useState} from "react";
import {useRouter} from "next/navigation";
const links=[["VPS 主機","/vps"],["雲手機","/cloud-phone"],["租借方案","/pricing"],["服務支援","/support"]];
type Session={authenticated:boolean;user?:{display_name?:string;role?:string}};
export function SiteHeader(){
 const [session,setSession]=useState<Session|null>(null);const router=useRouter();
 useEffect(()=>{let alive=true;fetch("/api/auth/me",{cache:"no-store"}).then(r=>r.json()).then(v=>{if(alive)setSession(v as Session)}).catch(()=>{if(alive)setSession({authenticated:false})});return()=>{alive=false}},[]);
 async function logout(){await fetch("/api/auth/logout",{method:"POST"});setSession({authenticated:false});router.replace("/");router.refresh();}
 return <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 text-slate-800 shadow-sm backdrop-blur"><div className="mx-auto flex max-w-[1440px] items-center justify-between gap-5 px-5 py-4"><a href="/" className="shrink-0 text-2xl font-black tracking-tight text-blue-700">CloudNest<span className="text-slate-400">.</span></a><nav className="hidden items-center gap-7 text-sm font-semibold text-slate-600 md:flex">{links.map(([label,href])=><a className="transition hover:text-blue-700" href={href} key={href}>{label}</a>)}</nav><div className="flex shrink-0 items-center gap-2">{session?.authenticated?<><span className="hidden max-w-36 truncate text-sm font-semibold text-slate-700 sm:inline">{session.user?.display_name||"會員"}</span><a href="/dashboard" className="rounded-xl px-3 py-2 text-sm font-bold text-blue-700 hover:bg-blue-50">會員中心</a><button onClick={()=>void logout()} className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50">登出</button></>:<><a href="/login" className="rounded-xl px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">登入</a><a href="/register" className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-blue-700">註冊</a></>}</div></div></header>
}
