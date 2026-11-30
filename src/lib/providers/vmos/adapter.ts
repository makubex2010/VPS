import {getCloudflareContext} from "@opennextjs/cloudflare";
import {getProvider,listProviderKeys,registerProvider} from "@/lib/providers/registry";
import type {ComputeProviderAdapter} from "@/lib/providers/types";
import {VmosCloudClient} from "@/lib/providers/vmos/client";

function client(){const env=getCloudflareContext().env as unknown as {VMOS_ACCESS_KEY?:string;VMOS_SECRET_KEY?:string};if(!env.VMOS_ACCESS_KEY||!env.VMOS_SECRET_KEY)throw new Error("VMOS API Secret 尚未設定。");return new VmosCloudClient(env.VMOS_ACCESS_KEY,env.VMOS_SECRET_KEY);}
const adapter:ComputeProviderAdapter={
 key:"vmos-cloud",category:"cloud_phone",
 async provision(){throw new Error("VMOS 新購必須經過已付款訂單佇列，不可直接呼叫一般 Provision Adapter。");},
 async getStatus(instanceId){const result=await client().listDevices(instanceId);const rows=Array.isArray(result.data)?result.data as Array<{padCode?:string;status?:number;cvmStatus?:number}>:[];const device=rows.find(x=>x.padCode===instanceId);if(!device)return "unknown";if(device.cvmStatus===104)return "error";if(device.status===1)return "running";if(device.status===2)return "stopped";return "unknown";},
 async start(){throw new Error("此 VMOS 訂閱型雲手機不支援透過 OpenAPI 開機；計時設備需使用獨立計時 API。");},
 async stop(){throw new Error("此 VMOS 訂閱型雲手機不支援透過 OpenAPI 關機；計時設備需使用獨立計時 API。");},
 async reboot(instanceId){await client().restart(instanceId);},
 async terminate(){throw new Error("此 VMOS 訂閱設備不可透過一般終止 API 刪除；請在 VMOS 控制台處理。");}
};
export function ensureVmosProviderRegistered(){if(!listProviderKeys().includes(adapter.key))registerProvider(adapter);return getProvider(adapter.key,"cloud_phone");}
