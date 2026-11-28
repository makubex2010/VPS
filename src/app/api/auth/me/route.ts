import {getCurrentUser} from "@/lib/auth";
export const dynamic="force-dynamic";
export async function GET(request:Request){const user=await getCurrentUser(request);return Response.json({authenticated:!!user,user},{headers:{"Cache-Control":"no-store"}});}
