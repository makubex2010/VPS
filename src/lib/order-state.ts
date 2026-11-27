export type OrderStatus="pending_payment"|"paid"|"provisioning"|"active"|"failed"|"expired"|"cancelled";
const transitions:Record<OrderStatus,OrderStatus[]>={pending_payment:["paid","cancelled"],paid:["provisioning","failed"],provisioning:["active","failed"],active:["expired","cancelled"],failed:[],expired:[],cancelled:[]};
export function canTransitionOrder(from:OrderStatus,to:OrderStatus){return transitions[from].includes(to);}
export function assertOrderTransition(from:OrderStatus,to:OrderStatus){if(!canTransitionOrder(from,to))throw new Error(`不允許的訂單狀態轉換：${from} → ${to}`);}
