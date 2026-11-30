import { getD1 } from "@/lib/d1";
import { getCurrentUser } from "@/lib/auth";
export const dynamic="force-dynamic";
export const revalidate=0;
type CountRow={count:number};
type RentalRow={id:string;product_name:string;category:"vps"|"cloud_phone";status:string;hostname:string|null;started_at:string|null;expires_at:string|null};
type OrderRow={id:string;status:string;total_twd:number;created_at:string;item_count:number};
type NoticeRow={id:string;title:string;body:string;read_at:string|null;created_at:string};
export async function GET(request:Request){
 const user=await getCurrentUser(request);
 if(!user)return Response.json({error:"請先登入會員帳號。",authenticated:false},{status:401,headers:{"Cache-Control":"no-store"}});
 try{
  const db=getD1();
  const [rentalCount,activeCount,orderCount,unreadCount,rentals,orders,notifications]=await Promise.all([
   db.prepare("SELECT COUNT(*) AS count FROM rental_instances ri JOIN order_items oi ON oi.id=ri.order_item_id JOIN orders o ON o.id=oi.order_id WHERE o.user_id=?").bind(user.id).first<CountRow>(),
   db.prepare("SELECT COUNT(*) AS count FROM rental_instances ri JOIN order_items oi ON oi.id=ri.order_item_id JOIN orders o ON o.id=oi.order_id WHERE o.user_id=? AND ri.status IN ('running','provisioning')").bind(user.id).first<CountRow>(),
   db.prepare("SELECT COUNT(*) AS count FROM orders WHERE user_id=?").bind(user.id).first<CountRow>(),
   db.prepare("SELECT COUNT(*) AS count FROM notifications WHERE user_id=? AND read_at IS NULL").bind(user.id).first<CountRow>(),
   db.prepare("SELECT ri.id,p.name AS product_name,p.category,ri.status,ri.hostname,ri.started_at,ri.expires_at FROM rental_instances ri JOIN order_items oi ON oi.id=ri.order_item_id JOIN orders o ON o.id=oi.order_id JOIN products p ON p.id=oi.product_id WHERE o.user_id=? ORDER BY ri.created_at DESC LIMIT 6").bind(user.id).all<RentalRow>(),
   db.prepare("SELECT o.id,o.status,o.total_twd,o.created_at,COUNT(oi.id) AS item_count FROM orders o LEFT JOIN order_items oi ON oi.order_id=o.id WHERE o.user_id=? GROUP BY o.id ORDER BY o.created_at DESC LIMIT 6").bind(user.id).all<OrderRow>(),
   db.prepare("SELECT id,title,body,read_at,created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 5").bind(user.id).all<NoticeRow>()
  ]);
  return Response.json({authenticated:true,user,stats:{rentals:rentalCount?.count??0,activeRentals:activeCount?.count??0,orders:orderCount?.count??0,unreadNotifications:unreadCount?.count??0},rentals:rentals.results,orders:orders.results,notifications:notifications.results},{headers:{"Cache-Control":"no-store"}});
 }catch(error){
  console.error("CloudNest member overview failed",error instanceof Error?error.message:String(error));
  return Response.json({error:"會員資料暫時無法載入，請稍後重新整理。",authenticated:true},{status:503,headers:{"Cache-Control":"no-store"}});
 }
}
