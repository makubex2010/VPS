export type ProviderCategory="vps"|"cloud_phone";
export type ProvisionRequest={orderId:string;productId:string;region?:string;specifications:Record<string,string|number|boolean>};
export type ProvisionResult={providerInstanceId:string;status:"provisioning"|"running";hostname?:string;accessDetails?:Record<string,string>};
export interface ComputeProviderAdapter{readonly key:string;readonly category:ProviderCategory;provision(input:ProvisionRequest):Promise<ProvisionResult>;getStatus(instanceId:string):Promise<"running"|"stopped"|"error"|"unknown">;stop(instanceId:string):Promise<void>;start(instanceId:string):Promise<void>;reboot(instanceId:string):Promise<void>;terminate(instanceId:string):Promise<void>}
// 所有供應商金鑰應存放於 Cloudflare Secrets，不得寫入前端或版本控制。
// 未完成簽章驗證、冪等處理及供應商測試前，不可將付款事件直接觸發真實設備開通。
