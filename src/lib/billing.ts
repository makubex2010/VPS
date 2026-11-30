import type {RentalTerm} from "@/lib/catalog";
export function calculateExpiry(start:Date,term:"day"|RentalTerm,count=1):Date{
  if(!Number.isInteger(count)||count<1)throw new Error("租期數量必須是正整數");
  const result=new Date(start);
  if(term==="day")result.setDate(result.getDate()+count);
  if(term==="month")result.setMonth(result.getMonth()+count);
  if(term==="quarter")result.setMonth(result.getMonth()+count*3);
  if(term==="year")result.setFullYear(result.getFullYear()+count);
  return result;
}
