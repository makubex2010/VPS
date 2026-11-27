import type {ComputeProviderAdapter,ProviderCategory} from "./types";
/** 供應商介接註冊表。預設不註冊任何可操作真實設備的 Adapter。 */
const adapters=new Map<string,ComputeProviderAdapter>();
export function registerProvider(adapter:ComputeProviderAdapter){if(adapters.has(adapter.key))throw new Error(`供應商 Adapter 已註冊：${adapter.key}`);adapters.set(adapter.key,adapter);}
export function getProvider(key:string,category:ProviderCategory){const adapter=adapters.get(key);if(!adapter||adapter.category!==category)throw new Error("找不到可用的設備供應商");return adapter;}
export function listProviderKeys(){return [...adapters.keys()];}
