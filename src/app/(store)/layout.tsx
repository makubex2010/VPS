import {SiteHeader} from "@/components/site-header";
import {SiteFooter} from "@/components/site-footer";
export default function StoreLayout({children}:{children:React.ReactNode}){return <><SiteHeader/><main className="min-h-[65vh]">{children}</main><SiteFooter/></>}
