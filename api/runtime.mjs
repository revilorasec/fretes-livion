import{fail}from'./policy.mjs';
export const bearer=req=>(req.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
export function authenticator(base,fetcher=fetch){return async req=>{
 const token=bearer(req);if(!token||token.startsWith('pin_'))fail('Autenticação Microsoft necessária.',401);
 const response=await fetcher(base+'/functions/v1/portal-api/context',{headers:{authorization:'Bearer '+token}});
 if(!response.ok)fail('Sessão inválida ou acesso bloqueado.',response.status===401?401:403);
 const ctx=await response.json();
 const graph=await fetcher('https://graph.microsoft.com/v1.0/me?$select=id,mail,userPrincipalName',{headers:{authorization:'Bearer '+token}});
 if(!graph.ok)fail('Autenticação Microsoft inválida.',401);const me=await graph.json();
 const validatedEmail=String(me.mail||me.userPrincipalName||'').trim().toLowerCase();if(!me.id||!validatedEmail)fail('Identidade Microsoft inválida.',401);
 return{...ctx,user:{...ctx.user,email:validatedEmail,microsoftId:me.id}};
}}
