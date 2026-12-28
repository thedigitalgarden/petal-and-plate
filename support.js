import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
const URL="https://vullziifxwzesobbgxzj.supabase.co";
const KEY="sb_publishable_Zaw_XhuOqQ8LRCwH7b-E-w_e7yqn-IK";
const endpoint=URL+"/functions/v1/community-forms";
const $=id=>document.getElementById(id);
const supabase=createClient(URL,KEY);
function status(message,state){const n=$("supportStatus");n.textContent=message;n.dataset.state=state||"";}
$("supportForm").addEventListener("submit",async e=>{
 e.preventDefault();const form=e.currentTarget;const button=form.querySelector('button[type="submit"]');if(button.disabled)return;
 button.disabled=true;button.textContent="Sending…";status("Sending your request…");
 try{
  const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json","apikey":KEY},body:JSON.stringify({type:"contact",name:$("supportName").value.trim(),email:$("supportEmail").value.trim(),topic:$("supportTopic").value,subject:$("supportSubject").value.trim(),message:$("supportMessage").value.trim(),relatedUrl:$("supportUrl").value.trim(),website:$("supportWebsite").value})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok||!data.ok)throw new Error(data.error||"We couldn't send your request. Please try again.");
  form.reset();status("Your support request has been received. Thank you for getting in touch.","success");
 }catch(error){status(error.message||"We couldn't send your request. Please try again.","error");}
 finally{button.disabled=false;button.textContent="Send support request ↗";}
});
