const BASE="https://openapi.lightnode.com";
export type LightNodeTask={asyncTaskUUID:string;ecsResourceUUID?:string};
export type LightNodeInstance={ecsResourceUUID:string;ecsStatus:string;publicIpAddress?:string;sysAccount?:string;regionCode?:string;instanceName?:string;cpu?:number;memory?:number;imageName?:string};
type Envelope<T>={success?:boolean;httpStatus?:number;message?:string;asyncTaskInfo?:T;instance?:LightNodeInstance;data?:T;regions?:Array<{regionCode:string;regionName:string;zones?:Array<{zoneCode:string;zoneName:string}>}>;packages?:T;images?:T;firewalls?:T;sshKeys?:T};
export class LightNodeApiError extends Error{constructor(message:string,readonly status:number){super(message);this.name="LightNodeApiError";}}
export class LightNodeClient{
 constructor(private readonly token:string,private readonly fetcher:typeof fetch=fetch){
  if(!token||token.trim().length<8)throw new Error("LightNode API Token 未設定或格式錯誤。");
 }
 private async request<T>(path:string,method:"GET"|"POST",body?:Record<string,unknown>,query?:Record<string,string>){
  const url=new URL(path,BASE);if(query)for(const [k,v] of Object.entries(query))url.searchParams.set(k,v);
  const response=await this.fetcher(url,{method,headers:{"x-open-token":this.token,"Accept":"application/json",...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
  const raw=await response.text();let parsed:Envelope<T>;
  try{parsed=JSON.parse(raw) as Envelope<T>}catch{throw new LightNodeApiError("LightNode 回傳非 JSON 回應。",response.status);}
  if(!response.ok||parsed.success===false)throw new LightNodeApiError(parsed.message||"LightNode API 請求失敗。",response.status);
  return parsed;
 }
 async listRegions<T=unknown>(){return this.request<T>("/region/list","GET");}
 async listPackages<T=unknown>(regionCode:string,zoneCode?:string){return this.request<T>("/package/list","GET",undefined,{regionCode,...(zoneCode?{zoneCode}:{})});}
 async listImages<T=unknown>(regionCode:string,page=1,pageSize=100){return this.request<T>("/image/list","GET",undefined,{regionCode,page:String(page),pageSize:String(pageSize),imageType:"System"});}
 async listFirewalls<T=unknown>(regionCode:string,page=1,pageSize=100){return this.request<T>("/firewall/list","GET",undefined,{regionCode,page:String(page),pageSize:String(pageSize)});}
 async listSshKeys<T=unknown>(page=1,pageSize=100){return this.request<T>("/sshkey/list","GET",undefined,{page:String(page),pageSize:String(pageSize)});}
 async listInstances<T=unknown>(regionCode="",zoneCode="",page=1,pageSize=100){return this.request<T>("/instance/list","GET",undefined,{regionCode,zoneCode,page:String(page),pageSize:String(pageSize)});}
 async createInstance(input:{packageCode:string;regionCode:string;zoneCode:string;instanceName:string;imageResourceUUID:string;firewallUUID:string;password?:string;sshKeyUUID?:string}){
  if(!/^[a-zA-Z0-9-]{1,64}$/.test(input.instanceName))throw new Error("主機名稱格式錯誤。");
  if(!input.packageCode||!input.regionCode||!input.zoneCode||!input.imageResourceUUID||!input.firewallUUID)throw new Error("LightNode 建立 VPS 所需的 SKU、區域、映像或防火牆設定不完整。");
  if(Boolean(input.password)===Boolean(input.sshKeyUUID))throw new Error("請且只選擇一種登入方式：密碼或 SSH 金鑰。");
  if(input.password&&!/^(?=.{8,30}$)(?=.*[A-Za-z])(?=.*\d)(?=.*[()~!@#$*\-+={}\[\]:;,.?\/]).*$/.test(input.password))throw new Error("LightNode 初始密碼須為 8–30 字元，包含英文字母、數字及指定特殊字元。");
  const result=await this.request<LightNodeTask>("/instance/create","POST",{packageConfig:{...input}});
  const task=result.asyncTaskInfo;
  if(!task?.asyncTaskUUID||!task.ecsResourceUUID)throw new Error("LightNode 未回傳預期的非同步任務及資源編號。");
  return task;
 }
 async getTask(asyncTaskUUID:string){const r=await this.request<{processResult:string;taskStatus:string}>("/asynctask/getResult","GET",undefined,{asyncTaskUUID});if(!r.asyncTaskInfo)throw new Error("LightNode 未回傳任務狀態。");return r.asyncTaskInfo;}
 async getInstance(ecsResourceUUID:string){const r=await this.request<unknown>("/instance/detail","GET",undefined,{ecsResourceUUID});if(!r.instance)throw new Error("LightNode 未回傳主機詳細資料。");return r.instance;}
 private async operation(path:string,ecsResourceUUID:string,extra:Record<string,unknown>={}){if(!/^ecs-[a-zA-Z0-9-]+$/.test(ecsResourceUUID))throw new Error("LightNode 主機資源編號格式錯誤。");return this.request<LightNodeTask>(path,"POST",{ecsResourceUUID,...extra});}
 start(ecsResourceUUID:string){return this.operation("/instance/start",ecsResourceUUID);}
 stop(ecsResourceUUID:string){return this.operation("/instance/stop",ecsResourceUUID,{forceStop:false});}
 reboot(ecsResourceUUID:string,regionCode:string){return this.operation("/instance/restart",ecsResourceUUID,{regionCode});}
 terminate(ecsResourceUUID:string){return this.operation("/instance/release",ecsResourceUUID);}
}
