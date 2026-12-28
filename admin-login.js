import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
const supabase=createClient("https://vullziifxwzesobbgxzj.supabase.co","sb_publishable_Zaw_XhuOqQ8LRCwH7b-E-w_e7yqn-IK",{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id);
const message=$("adminLoginMessage"),button=$("adminLoginButton");
function say(text,state="error"){message.textContent=text;message.dataset.state=state;}
async function routeExistingSession(){
 const {data:{session}}=await supabase.auth.getSession();
 if(!session)return;
 const {data,error}=await supabase.rpc("is_admin");
 if(!error&&data===true)location.replace("admin.html");
 else await supabase.auth.signOut();
}
const params=new URLSearchParams(location.search);
if(params.has("unauthorized"))say("That account does not have administrator permissions.");
else if(params.has("loggedout"))say("You have been signed out.","success");
routeExistingSession();
$("adminLoginForm").addEventListener("submit",async event=>{
 event.preventDefault();button.disabled=true;button.textContent="Checking access…";say("");
 const {error}=await supabase.auth.signInWithPassword({email:$("adminEmail").value.trim(),password:$("adminPassword").value});
 if(error){say(error.message);button.disabled=false;button.textContent="Sign in securely ↗";return;}
 const {data,isError}=await supabase.rpc("is_admin");
 if(isError||data!==true){await supabase.auth.signOut();say("This account is not authorised for administrator access.");button.disabled=false;button.textContent="Sign in securely ↗";return;}
 $("adminPassword").value="";
 location.replace("admin.html");
});
$("adminReset").addEventListener("click",async()=>{
 const email=$("adminEmail").value.trim();
 if(!email){say("Enter your administrator email address first.");return;}
 const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
 say(error?error.message:"If password reset is enabled, a reset email will be sent.","success");
});
