const $=id=>document.getElementById(id);
const form=$("adminLoginForm"),message=$("adminLoginMessage"),button=$("adminLoginButton");
let supabase=null;
function say(text,state="error"){message.textContent=text;message.dataset.state=state;message.hidden=false;}
function setBusy(busy,label){button.disabled=busy;button.textContent=busy?label:"Sign in securely ↗";}
async function getClient(){
 if(supabase)return supabase;
 const {createClient}=await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
 supabase=createClient("https://vullziifxwzesobbgxzj.supabase.co","sb_publishable_Zaw_XhuOqQ8LRCwH7b-E-w_e7yqn-IK",{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 return supabase;
}
async function routeExistingSession(){
 try{
  const client=await getClient();
  const {data:{session},error}=await client.auth.getSession();
  if(error)throw error;
  if(!session)return;
  const {data,error:permissionError}=await client.rpc("is_admin");
  if(permissionError)throw permissionError;
  if(data===true)location.replace("index.html");
  else await client.auth.signOut();
 }catch(error){say("Could not verify your sign-in: "+(error?.message||"Please refresh and try again."));}
}
form.addEventListener("submit",async event=>{
 event.preventDefault();
 if(button.disabled)return;
 setBusy(true,"Connecting…");say("Connecting securely to administrator sign-in…","success");
 try{
  const client=await getClient();
  const {data,error}=await client.auth.signInWithPassword({email:$("adminEmail").value.trim(),password:$("adminPassword").value});
  if(error)throw error;
  if(!data?.session)throw new Error("Sign-in did not create a session. Please try again.");
  say("Checking administrator access…","success");
  const {data:isAdmin,error:permissionError}=await client.rpc("is_admin");
  if(permissionError)throw permissionError;
  if(isAdmin!==true){await client.auth.signOut();throw new Error("This account is not authorised for administrator access.");}
  $("adminPassword").value="";
  say("Access confirmed. Taking you to the homepage…","success");
  location.assign("index.html");
 }catch(error){
  say(error?.message||"Sign-in failed. Please try again.");
  setBusy(false);
 }
});
$("adminReset").addEventListener("click",async()=>{
 const email=$("adminEmail").value.trim();
 if(!email){say("Enter your administrator email address first.");return;}
 try{
  const client=await getClient();
  const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
  if(error)throw error;
  say("If password reset is enabled, a reset email will be sent.","success");
 }catch(error){say(error?.message||"Could not request a password reset.");}
});
const params=new URLSearchParams(location.search);
if(params.has("unauthorized"))say("That account does not have administrator permissions.");
else if(params.has("loggedout"))say("You have been signed out.","success");
routeExistingSession();
