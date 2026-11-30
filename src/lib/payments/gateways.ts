import { getCloudflareContext } from "@opennextjs/cloudflare";

export type Gateway = "ecpay" | "newebpay";
export type PaymentEnv = {
  PAYMENT_SANDBOX?: string;
  ECPAY_MERCHANT_ID?: string; ECPAY_HASH_KEY?: string; ECPAY_HASH_IV?: string;
  NEWEBPAY_MERCHANT_ID?: string; NEWEBPAY_HASH_KEY?: string; NEWEBPAY_HASH_IV?: string;
};
export function paymentEnv() {
  return getCloudflareContext().env as unknown as PaymentEnv;
}
export function requireSandbox() {
  const env=paymentEnv();
  if(env.PAYMENT_SANDBOX!=="true") throw new Error("PAYMENT_SANDBOX 必須設為 true，測試階段禁止送往正式金流。");
  return env;
}
export function tradeNo() {
  return ("CN"+Date.now().toString(36)+crypto.randomUUID().replace(/-/g,"").slice(0,8)).slice(0,20);
}
function hex(bytes:ArrayBuffer){return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("").toUpperCase();}
async function sha256(value:string){return hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)));}
export async function ecpayCheckMac(fields:Record<string,string>,key:string,iv:string){
  const sorted=Object.keys(fields).filter(k=>k!=="CheckMacValue").sort((a,b)=>a.toLowerCase().localeCompare(b.toLowerCase())).map(k=>k+"="+fields[k]).join("&");
  const encoded=encodeURIComponent("HashKey="+key+"&"+sorted+"&HashIV="+iv).toLowerCase()
    .replace(/%20/g,"+").replace(/%2d/g,"-").replace(/%5f/g,"_").replace(/%2e/g,".").replace(/%21/g,"!").replace(/%2a/g,"*").replace(/%28/g,"(").replace(/%29/g,")");
  return sha256(encoded);
}
export async function verifyEcpay(fields:Record<string,string>,key:string,iv:string){
  const got=fields.CheckMacValue||"";
  const expected=await ecpayCheckMac(fields,key,iv);
  return got.length===expected.length && got.toLowerCase()===expected.toLowerCase();
}
export async function encryptNewebpay(info:Record<string,string>,key:string,iv:string){
  const plain=new URLSearchParams(info).toString();
  const raw=new TextEncoder().encode(plain),pad=16-(raw.length%16),padded=new Uint8Array(raw.length+pad);
  padded.set(raw);padded.fill(pad,raw.length);
  const cryptoKey=await crypto.subtle.importKey("raw",new TextEncoder().encode(key),{name:"AES-CBC"},false,["encrypt"]);
  const encrypted=await crypto.subtle.encrypt({name:"AES-CBC",iv:new TextEncoder().encode(iv)},cryptoKey,padded);
  return [...new Uint8Array(encrypted)].map(x=>x.toString(16).padStart(2,"0")).join("").toUpperCase();
}
export async function decryptNewebpay(cipherHex:string,key:string,iv:string){
  if(!/^[0-9a-f]+$/i.test(cipherHex)||cipherHex.length%32!==0)throw new Error("藍新 TradeInfo 格式錯誤");
  const bytes=new Uint8Array(cipherHex.match(/.{2}/g)!.map(x=>parseInt(x,16)));
  const cryptoKey=await crypto.subtle.importKey("raw",new TextEncoder().encode(key),{name:"AES-CBC"},false,["decrypt"]);
  const plain=await crypto.subtle.decrypt({name:"AES-CBC",iv:new TextEncoder().encode(iv)},cryptoKey,bytes);
  const p=new Uint8Array(plain),pad=p[p.length-1];
  if(pad<1||pad>16)throw new Error("藍新解密填充驗證失敗");
  return new URLSearchParams(new TextDecoder().decode(p.slice(0,-pad)));
}
export async function newebpayTradeSha(tradeInfo:string,key:string,iv:string){
  return sha256("HashKey="+key+"&"+tradeInfo+"&HashIV="+iv);
}
export function callbackBase(request:Request){return new URL(request.url).origin;}
