import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getD1 } from "@/lib/d1";

const encoder = new TextEncoder();
const COOKIE_NAME = "cloudnest_session";
const SESSION_SECONDS = 60 * 60 * 24 * 7;
// Cloudflare Workers limits PBKDF2 to 100,000 iterations.
const PASSWORD_ITERATIONS = 100000;
type UserRow = { id:string; email:string; display_name:string; role:"member"|"admin"|"support"; status:"active"|"suspended"|"pending" };
type SessionPayload = { sub:string; exp:number };

function toBase64Url(bytes:Uint8Array){let binary="";for(const byte of bytes)binary+=String.fromCharCode(byte);return btoa(binary).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");}
function fromBase64Url(value:string){const base=value.replace(/-/g,"+").replace(/_/g,"/");const binary=atob(base+"=".repeat((4-base.length%4)%4));return Uint8Array.from(binary,c=>c.charCodeAt(0));}
async function derivePasswordBits(password:string,salt:Uint8Array<ArrayBuffer>,iterations:number){const key=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveBits"]);return crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations,hash:"SHA-256"},key,256);}
async function hmacKey(){const {env}=getCloudflareContext();const secret=(env as unknown as {SESSION_SECRET?:string}).SESSION_SECRET;if(!secret||secret.length<32)throw new Error("SESSION_SECRET 尚未設定或長度不足 32 字元");return crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);}
export async function hashPassword(password:string){const salt=crypto.getRandomValues(new Uint8Array(16));const bits=await derivePasswordBits(password,salt,PASSWORD_ITERATIONS);return `pbkdf2-sha256$${PASSWORD_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(new Uint8Array(bits))}`;}
export async function verifyPassword(password:string,stored:string){const [scheme,rounds,saltText,hashText]=stored.split("$");if(scheme!=="pbkdf2-sha256"||!rounds||!saltText||!hashText)return false;const iterations=Number(rounds);if(!Number.isInteger(iterations)||iterations!==PASSWORD_ITERATIONS)return false;const bits=await derivePasswordBits(password,new Uint8Array(fromBase64Url(saltText)),iterations);const actual=new Uint8Array(bits),expected=fromBase64Url(hashText);if(actual.length!==expected.length)return false;let diff=0;for(let i=0;i<actual.length;i++)diff|=actual[i]^expected[i];return diff===0;}
export async function createSessionCookie(userId:string){const payload:SessionPayload={sub:userId,exp:Math.floor(Date.now()/1000)+SESSION_SECONDS};const body=toBase64Url(encoder.encode(JSON.stringify(payload)));const key=await hmacKey();const signature=await crypto.subtle.sign("HMAC",key,encoder.encode(body));return `${COOKIE_NAME}=${body}.${toBase64Url(new Uint8Array(signature))}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_SECONDS}`;}
export function clearSessionCookie(){return `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;}
export async function getCurrentUser(request:Request):Promise<Omit<UserRow,"status">|null>{try{const cookie=request.headers.get("Cookie")??"";const item=cookie.split(";").map(x=>x.trim()).find(x=>x.startsWith(COOKIE_NAME+"="));if(!item)return null;const token=item.slice(COOKIE_NAME.length+1);const [body,signature]=token.split(".");if(!body||!signature)return null;const key=await hmacKey();const valid=await crypto.subtle.verify("HMAC",key,fromBase64Url(signature),encoder.encode(body));if(!valid)return null;const payload=JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as SessionPayload;if(!payload.sub||payload.exp<Math.floor(Date.now()/1000))return null;const user=await getD1().prepare("SELECT id,email,display_name,role,status FROM users WHERE id=?").bind(payload.sub).first<UserRow>();if(!user||user.status!=="active")return null;return {id:user.id,email:user.email,display_name:user.display_name,role:user.role};}catch{return null;}}
