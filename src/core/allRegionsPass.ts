export type StoredAccessAccount = { accountId: string; recoveryCode: string }
export const STRIPE_LIVE_URL = (import.meta.env.VITE_STRIPE_LIVE_BFF_URL || '').replace(/\/$/, '')
export const STRIPE_LIVE_READY = import.meta.env.VITE_STRIPE_LIVE_CHECKOUT_ENABLED === 'true' && /^https:\/\//.test(STRIPE_LIVE_URL)
export const STRIPE_PENDING_KEY = 'izakaya2.accessgate.stripe-pending-order.v1'
export function readAccessAccount(): StoredAccessAccount | null {
  try {const a = JSON.parse(localStorage.getItem('izakaya2.accessgate.account.v1') || 'null') as Partial<StoredAccessAccount> | null; return a && typeof a.accountId === 'string' && typeof a.recoveryCode === 'string' ? {accountId:a.accountId,recoveryCode:a.recoveryCode} : null} catch {return null}
}
async function sha256(s:string):Promise<string>{return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(b=>b.toString(16).padStart(2,'0')).join('')}
async function scope(a:StoredAccessAccount, prefix:string){return sha256(prefix+':'+await sha256(a.recoveryCode))}
export async function stripeRequest<T>(path:'/stripe/checkout'|'/stripe/status',a:StoredAccessAccount,body:Record<string,unknown>):Promise<T>{
  if(!STRIPE_LIVE_READY)throw new Error('stripe_not_enabled')
  const proof=await scope(a,'stripe_checkout');const r=await fetch(STRIPE_LIVE_URL+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,accountId:a.accountId,proof})});const d=await r.json().catch(()=>({})) as T&{error?:string};if(!r.ok)throw new Error(d.error||`http_${r.status}`);return d
}
export async function verifyAllRegions(gateUrl:string,a:StoredAccessAccount,regionId:string):Promise<boolean>{
  if(!STRIPE_LIVE_READY||!gateUrl)return false
  const token=await scope(a,'all_regions_30d'); const r=await fetch(gateUrl+'/passes/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,regionId})});const d=await r.json().catch(()=>({})) as {ok?:boolean;pass?:{accountId?:string;sku?:string;regionId?:string;expiresAt?:string}};return r.ok&&d.ok===true&&d.pass?.accountId===a.accountId&&d.pass.sku==='all_regions_30d'&&d.pass.regionId==='*'&&Date.parse(d.pass.expiresAt||'')>Date.now()
}
