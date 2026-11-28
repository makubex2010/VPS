export type RentalTerm="day"|"month"|"quarter"|"year";
export const rentalTerms:{id:RentalTerm;label:string;unit:string}[]=[
  {id:"day",label:"日租",unit:"天"},
  {id:"month",label:"月租",unit:"個月"},
  {id:"quarter",label:"季租",unit:"季"},
  {id:"year",label:"年租",unit:"年"}
];
export const vpsOperatingSystems=[
  "Ubuntu 22.04 LTS","Ubuntu 24.04 LTS",
  "Debian 12","Debian 13",
  "AlmaLinux 9","Rocky Linux 9",
  "Windows Server 2019","Windows Server 2022","Windows Server 2025"
] as const;
export type Product={id:string;category:"vps"|"cloud_phone";name:string;tagline:string;description:string;region:string;specs:string[];operatingSystems?:readonly string[];prices:Record<RentalTerm,number>};
export const products:Product[]=[
{id:"vps-basic",category:"vps",name:"VPS 入門型",tagline:"適合網站、測試與輕量服務",description:"提供穩定的虛擬運算資源，適合個人專案與入門服務。",region:"台灣／依供應庫存",specs:["2 vCPU","4 GB RAM","60 GB SSD"],operatingSystems:vpsOperatingSystems,prices:{day:45,month:899,quarter:2499,year:8999}},
{id:"vps-pro",category:"vps",name:"VPS 進階型",tagline:"適合中型網站與常駐應用",description:"更充足的處理器與記憶體資源，適合多服務部署。",region:"台灣／依供應庫存",specs:["4 vCPU","8 GB RAM","120 GB NVMe"],operatingSystems:vpsOperatingSystems,prices:{day:89,month:1699,quarter:4799,year:16999}},
{id:"vps-performance",category:"vps",name:"VPS 高效型",tagline:"適合高負載工作與大型應用",description:"面向需要較高運算能力的工作負載，實際規格依供應商確認。",region:"多地區／依供應庫存",specs:["8 vCPU","16 GB RAM","240 GB NVMe"],operatingSystems:vpsOperatingSystems,prices:{day:169,month:3299,quarter:9299,year:32999}},
{id:"phone-standard",category:"cloud_phone",name:"雲手機標準型",tagline:"適合日常 Android 應用",description:"雲端 Android 設備租用方案，支援遠端管理能力（依供應商介接）。",region:"依供應商設備所在地",specs:["Android 雲端設備","獨立設備工作階段","遠端操作能力","設備狀態管理"],prices:{day:29,month:599,quarter:1599,year:5999}},
{id:"phone-pro",category:"cloud_phone",name:"雲手機進階型",tagline:"適合長時間與多工作階段使用",description:"提供較高設備資源的雲手機方案，規格以實際供應商回傳為準。",region:"依供應商設備所在地",specs:["進階 Android 設備","獨立設備工作階段","遠端操作能力","續租與到期管理"],prices:{day:55,month:1099,quarter:2999,year:10999}}
];
export const formatTwd=(n:number)=>new Intl.NumberFormat("zh-TW",{style:"currency",currency:"TWD",maximumFractionDigits:0}).format(n);
