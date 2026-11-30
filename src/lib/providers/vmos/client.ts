const BASE_URL="https://api.vmoscloud.com";
const PREFIX="/vcpcloud/api/padApi";
export type VmosResponse<T=unknown>={code:number;msg:string;ts?:number;data:T;traceId?:string};
export class VmosApiError extends Error{constructor(message:string,readonly code:number,readonly traceId?:string){super(message);this.name="VmosApiError";}}
/** VMOS OpenAPI V2: SHA256(SK + unixSeconds + path + exactBodyOrQuery). */
export class VmosCloudClient{
 constructor(private readonly accessKey:string,private readonly secretKey:string,private readonly fetcher:typeof fetch=fetch){if(!accessKey||!secretKey)throw new Error("VMOS Access Key / Secret Key 尚未設定。");}
 private async sign(ts:string,path:string,payload:string){const bytes=new TextEncoder().encode(this.secretKey+ts+path+payload);const digest=await crypto.subtle.digest("SHA-256",bytes);return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");}
 private async request<T>(method:"GET"|"POST",endpoint:string,params?:Record<string,string|number|boolean>){
  const path=PREFIX+endpoint;let payload="";
  if(method==="GET"&&params){payload=new URLSearchParams(Object.entries(params).map(([k,v])=>[k,String(v)])).toString();}
  if(method==="POST"&&params)payload=JSON.stringify(params);
  const ts=Math.floor(Date.now()/1000).toString(),signature=await this.sign(ts,path,payload);
  const response=await this.fetcher(BASE_URL+path+(method==="GET"&&payload?"?"+payload:""),{method,headers:{"X-Access-Key":this.accessKey,"X-Timestamp":ts,"X-Sign":signature,"Accept":"application/json",...(method==="POST"?{"Content-Type":"application/json"}:{})},...(method==="POST"?{body:payload}:{}),signal:AbortSignal.timeout(15000)});
  const raw=await response.text();let result:VmosResponse<T>;
  try{result=JSON.parse(raw) as VmosResponse<T>}catch{throw new VmosApiError("VMOS API 回傳非 JSON 格式。",response.status);}
  if(!response.ok||result.code!==200)throw new VmosApiError(result.msg||"VMOS API 請求失敗。",result.code??response.status,result.traceId);
  return result;
 }
 /** Read-only SKU catalogue query. No device is purchased. */
 listSkus(androidVersion=13,goodIds?:string){return this.request("GET","/getCloudGoodList",{androidVersion,...(goodIds?{goodIds}:{})});}
 /** Read-only device list query. */
 listDevices(padCode?:string){return this.request("POST","/userPadList",padCode?{padCode}:{});}
 /** Idempotent purchase/renewal. Caller must only invoke after verified payment and a durable provisioning-job claim. */
 createOrder(input:{customOrderNo:string;goodId:number;goodNum:1;androidVersionName:string;countryCode:string;autoRenew:false}){if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(input.customOrderNo))throw new Error("VMOS customOrderNo 格式錯誤。");if(!Number.isInteger(input.goodId)||input.goodId<=0||input.goodNum!==1||!/^Android(10|1[2-7])$/.test(input.androidVersionName)||!/^[A-Z]{2}$/.test(input.countryCode)||input.autoRenew!==false)throw new Error("VMOS 購買參數不符合安全限制。");return this.request("POST","/createMoneyOrder",input);}
 queryOrder(customOrderNo:string){if(!customOrderNo||customOrderNo.length>64)throw new Error("VMOS customOrderNo 格式錯誤。");return this.request("GET","/getOrderByCustomOrderNo",{customOrderNo});}
 deviceDetail(padCode:string){return this.request("POST","/padInfo",{padCode});}
 restart(padCode:string){return this.request("POST","/restart",{padCode});}
 reset(padCode:string){return this.request("POST","/reset",{padCode});}
}
