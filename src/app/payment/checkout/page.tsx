import PaymentCheckout from "@/components/payment-checkout";
export const dynamic="force-dynamic";
export default async function PaymentCheckoutPage({searchParams}:{searchParams:Promise<{orderId?:string}>}){
 const params=await searchParams;
 const orderId=params.orderId||"";
 if(!/^[a-f0-9-]{36}$/i.test(orderId))return <main className="mx-auto max-w-xl px-5 py-16"><h1 className="text-2xl font-bold">找不到訂單</h1><p className="mt-3 text-slate-600">請從會員訂單頁重新選擇待付款訂單。</p></main>;
 return <PaymentCheckout orderId={orderId}/>;
}
