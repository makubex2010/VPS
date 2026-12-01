const API_BASE = "https://api.digitalocean.com";
export class DigitalOceanApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); this.name = "DigitalOceanApiError"; }
}
export type DigitalOceanRegion = { slug:string; name?:string; available?:boolean; features?:string[]; sizes?:string[] };
export type DigitalOceanSize = { slug:string; memory?:number; vcpus?:number; disk?:number; transfer?:number; price_monthly?:number; price_hourly?:number; regions?:string[]; available?:boolean };
export type DigitalOceanImage = { id:number; name:string; distribution?:string; slug?:string|null; public?:boolean; type?:string; min_disk_size?:number; size_gigabytes?:number; regions?:string[] };
type DigitalOceanImagesResponse = { images?: DigitalOceanImage[]; links?: { pages?: { next?: string } } };

export class DigitalOceanClient {
  constructor(private readonly token:string, private readonly fetcher:typeof fetch=fetch) {
    if (!token || token.length < 20 || token.length > 4096 || /\s/.test(token)) throw new Error("DigitalOcean Personal Access Token 未設定或格式錯誤。");
  }
  private async get<T>(pathOrUrl:string):Promise<T> {
    let url:URL;
    try { url = new URL(pathOrUrl, API_BASE); } catch { throw new DigitalOceanApiError("DigitalOcean API 路徑格式錯誤。",0); }
    if (url.protocol !== "https:" || url.hostname !== "api.digitalocean.com") throw new DigitalOceanApiError("DigitalOcean API 僅允許官方 HTTPS 網域。",0);
    let response:Response;
    try {
      response = await this.fetcher(url,{method:"GET",headers:{Authorization:`Bearer ${this.token}`,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)});
    } catch { throw new DigitalOceanApiError("無法連線 DigitalOcean API，請檢查 Cloudflare Worker 出站連線。",0); }
    const raw=await response.text();
    if(!response.ok){
      if(response.status===401||response.status===403)throw new DigitalOceanApiError("DigitalOcean Token 驗證失敗或缺少必要 API 權限。",response.status);
      if(response.status===429)throw new DigitalOceanApiError("DigitalOcean API 已達請求頻率限制，請稍後重試。",429);
      throw new DigitalOceanApiError(`DigitalOcean API 回應錯誤（HTTP ${response.status}）。`,response.status);
    }
    if(raw.length>4_000_000)throw new DigitalOceanApiError("DigitalOcean API 回應超過 4 MB 安全上限。",response.status);
    try{return JSON.parse(raw) as T;}catch{throw new DigitalOceanApiError("DigitalOcean API 回傳格式不是有效 JSON。",response.status);}
  }
  async testConnection():Promise<void>{
    const result=await this.get<{account?:{uuid?:string;email?:string;status?:string}}>("/v2/account");
    if(!result?.account)throw new DigitalOceanApiError("DigitalOcean 未回傳帳戶資訊，請確認 Token。",502);
  }
  async listRegions():Promise<DigitalOceanRegion[]>{
    const result=await this.get<{regions?:DigitalOceanRegion[]}>("/v2/regions?per_page=200");
    return Array.isArray(result.regions)?result.regions:[];
  }
  async listSizes():Promise<DigitalOceanSize[]>{
    const result=await this.get<{sizes?:DigitalOceanSize[]}>("/v2/sizes?per_page=200");
    return Array.isArray(result.sizes)?result.sizes:[];
  }
  async listImages():Promise<DigitalOceanImage[]>{
    const all:DigitalOceanImage[]=[];
    let next:string|null="/v2/images?type=distribution&per_page=200&page=1";
    for(let page=0;next&&page<20;page++){
      const result: DigitalOceanImagesResponse = await this.get<DigitalOceanImagesResponse>(next);
      if(Array.isArray(result.images))all.push(...result.images);
      next=result.links?.pages?.next??null;
    }
    return all;
  }
}
