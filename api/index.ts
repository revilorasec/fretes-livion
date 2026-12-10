import{createHandler}from'./handler.mjs';
import{GraphStore}from'./graph-store.mjs';
import{fail}from'./policy.mjs';
import{authenticator,bearer}from'./runtime.mjs';
const base=Deno.env.get('SUPABASE_URL')!,key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
Deno.serve(createHandler({
 authenticate:authenticator(base),
 repository:(req:Request)=>new GraphStore(bearer(req)),
 audit:async(ctx:any,action:string,target:string,detail:any)=>{
  const response=await fetch(base+'/rest/v1/access_audit',{method:'POST',headers:{apikey:key,authorization:'Bearer '+key,'content-type':'application/json',Prefer:'return=minimal'},body:JSON.stringify({actor_email:ctx.user.email,action,target,detail})});
  if(!response.ok)fail('Auditoria indisponível; operação interrompida.',503);
 }
}));
