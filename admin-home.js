import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
const URL="https://vullziifxwzesobbgxzj.supabase.co";
const KEY="sb_publishable_Zaw_XhuOqQ8LRCwH7b-E-w_e7yqn-IK";
const supabase=createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const DECISION_EMAIL_TEMPLATE_ID = "template_ouyfpdr"; // Replace with the dedicated decision-notification template ID.
const EMAILJS_SERVICE_ID = "service_9k33enn";
const EMAILJS_PUBLIC_KEY = "tIRZa8VNe9qPRmdrk";
const $=id=>document.getElementById(id);
let applications=[];
function node(tag,cls,txt){const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el;}
function message(txt,error=false){$("adminMessage").textContent=txt;$("adminMessage").dataset.state=error?"error":"success";$("adminMessage").hidden=!txt;}
function busy(button,on,label){button.disabled=on;if(on){button.dataset.old=button.textContent;button.textContent=label||"Please wait…";}else if(button.dataset.old){button.textContent=button.dataset.old;delete button.dataset.old;}}
async function checkSession(){const {data:{session}}=await supabase.auth.getSession();const nav=document.querySelector('[data-view="admin"]');if(!session){$("adminLogin").hidden=false;$("adminDashboard").hidden=true;if(nav)nav.textContent="Admin sign in";return;}const {data,error:adminCheckError}=await supabase.rpc("is_admin");if(adminCheckError||data!==true){$("adminLogin").hidden=false;$("adminDashboard").hidden=true;$("adminLoginMessage").textContent="This account is not authorised for administrator access.";return;}$("adminLogin").hidden=true;$("adminDashboard").hidden=false;if(nav)nav.textContent="Admin dashboard";$("adminSignedInAs").textContent=session.user.email||"Administrator";document.querySelectorAll(".view").forEach(view=>view.classList.toggle("active",view.id==="view-admin"));document.querySelectorAll(".nav-link").forEach(link=>link.classList.toggle("active",link.dataset.view==="admin"));const hero=document.getElementById("hero");if(hero)hero.style.display="none";window.scrollTo({top:0,behavior:"auto"});const supportTab=document.querySelector('[data-admin-tab="support"]');if(supportTab)supportTab.click();await Promise.all([loadApplications(),loadSubmissions(),loadTasks()]);}
$("hubLoginForm").addEventListener("submit",async e=>{e.preventDefault();const b=$("hubLoginButton");busy(b,true,"Signing in…");$("adminLoginMessage").textContent="";const {error}=await supabase.auth.signInWithPassword({email:$("adminEmail").value.trim(),password:$("hubAdminPassword").value});busy(b,false);if(error){$("adminLoginMessage").textContent=error.message;return;} $("hubAdminPassword").value="";await checkSession();});
$("adminReset").addEventListener("click",async()=>{const email=$("adminEmail").value.trim();if(!email){$("adminLoginMessage").textContent="Enter your administrator email first.";return;}const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});$("adminLoginMessage").textContent=error?error.message:"If password reset is enabled for this account, an email will be sent.";});
$("adminLogout").addEventListener("click",async()=>{await supabase.auth.signOut();applications=[];await checkSession();});
document.querySelectorAll("[data-admin-tab]").forEach(btn=>btn.addEventListener("click",()=>{const tab=btn.dataset.adminTab;$("adminApplications").hidden=tab!=="applications";$("adminSubmissions").hidden=tab!=="submissions";$("adminTasks").hidden=tab!=="tasks";$("adminSupportTickets").hidden=tab!=="support";$("adminCommunity").hidden=tab!=="community";document.querySelectorAll("[data-admin-tab]").forEach(b=>b.setAttribute("aria-pressed",String(b===btn)));if(tab==="tasks")loadTasks();if(tab==="support")loadSupportTickets();if(tab==="community")loadCommunity();}));
async function loadApplications(){const list=$("applicationList");list.replaceChildren(node("p","muted","Loading applications…"));const {data,error}=await supabase.from("volunteer_applications").select("id,full_name,email,interests,message,status,created_at").order("created_at",{ascending:false});if(error){list.replaceChildren(node("p","","Could not load applications: "+error.message));return;}applications=data||[];renderApplications();}
function renderApplications(){const stats=$("applicationStats"),list=$("applicationList");stats.replaceChildren();for(const [label,count] of [["Total",applications.length],["Pending",applications.filter(x=>x.status==="pending").length],["Reviewed",applications.filter(x=>x.status==="reviewed").length],["Accepted",applications.filter(x=>x.status==="accepted").length]]){const card=node("div","admin-stat");card.append(node("strong","",String(count)),node("span","",label));stats.append(card);}const q=$("applicationSearch").value.trim().toLowerCase(),status=$("applicationStatusFilter").value;const rows=applications.filter(x=>(status==="all"||x.status===status)&&(!q||[x.full_name,x.email,x.interests,x.message].filter(Boolean).join(" ").toLowerCase().includes(q)));list.replaceChildren();if(!rows.length){list.append(node("p","muted",applications.length?"No applications match your filters.":"No applications have been received yet."));return;}for(const x of rows){const card=node("article","admin-card");const head=node("div","admin-card-head");head.append(node("h3","",x.full_name),node("span","admin-status",x.status));card.append(head);const mail=node("a","admin-mail",x.email);mail.href="mailto:"+encodeURIComponent(x.email)+"?subject="+encodeURIComponent("Petal & Plate volunteer application");card.append(mail,node("p","","Interested in: "+x.interests));if(x.message)card.append(node("p","",x.message));card.append(node("p","admin-note","Received "+(x.created_at?new Date(x.created_at).toLocaleString():"date unavailable")));const actions=node("div","admin-actions");for(const [label,next] of [["Mark reviewed","reviewed"],["Accept","accepted"],["Decline","declined"]]){const b=node("button","button button-outline button-small",label);b.type="button";b.disabled=x.status===next;b.addEventListener("click",()=>{if((next==="accepted"||next==="declined")&&!window.confirm("Are you sure you want to "+next+" this application?"))return;updateStatus(x.id,next);});actions.append(b);}if(x.status==="accepted"){const invite=node("button","button button-outline button-small","Send volunteer invitation");invite.type="button";invite.addEventListener("click",async()=>{if(!window.confirm("Send a volunteer account invitation to "+x.email+"?"))return;invite.disabled=true;const {data,error}=await supabase.functions.invoke("volunteer-invite",{body:{email:x.email,displayName:x.full_name}});invite.disabled=false;if(error||!data?.ok){message(data?.error||error?.message||"Invitation could not be sent.",true);return;}message("Volunteer invitation sent to "+x.email+".");});actions.append(invite);}if(x.status==="accepted"||x.status==="declined"){const retry=node("a","button button-outline button-small","Email applicant");retry.title="Open a pre-filled email if automatic notifications are not configured or need a retry.";retry.href="mailto:"+encodeURIComponent(x.email)+"?subject="+encodeURIComponent("Your Petal & Plate volunteer application update")+"&body="+encodeURIComponent("Hello "+x.full_name+",\n\n"+(x.status==="accepted"?"We’re pleased to let you know that your Petal & Plate volunteer application has been accepted. We’ll be in touch with next steps.":"Thank you for your interest in helping Petal & Plate. We’re unable to offer you a volunteer place at this time, but we appreciate you taking the time to apply.")+"\n\nThe Petal & Plate team");actions.append(retry);}card.append(actions);list.append(card);}}
async function updateStatus(id,status){const applicant=applications.find(x=>x.id===id);const {error}=await supabase.from("volunteer_applications").update({status}).eq("id",id);if(error){message("Could not update application: "+error.message,true);return;}if((status==="accepted"||status==="declined")&&applicant){if(!DECISION_EMAIL_TEMPLATE_ID||DECISION_EMAIL_TEMPLATE_ID==="ADD_YOUR_NEW_EMAILJS_TEMPLATE_ID"){message("Application marked "+status+". Email notification is not configured yet; use the applicant email link to contact them for now.");}else{try{const mod=await import("https://cdn.jsdelivr.net/npm/@emailjs/browser@4/+esm");const emailjs=mod.default||mod;await emailjs.send(EMAILJS_SERVICE_ID,DECISION_EMAIL_TEMPLATE_ID,{to_email:applicant.email,email:applicant.email,full_name:applicant.full_name,status:status,decision:status==="accepted"?"accepted":"declined",message:status==="accepted"?"We’re pleased to let you know that your Petal & Plate volunteer application has been accepted. We’ll be in touch with next steps.":"Thank you for your interest in helping Petal & Plate. We’re unable to offer you a volunteer place at this time, but we appreciate you taking the time to apply."},{publicKey:EMAILJS_PUBLIC_KEY});message("Application marked "+status+" and an email was sent to "+applicant.email+".");}catch(emailError){message("Application marked "+status+", but the notification email failed to send. Please contact the applicant manually.",true);}}}else{message("Application marked "+status+".");}await loadApplications();}
async function loadTasks(){
  const list=$("adminTaskList");
  list.replaceChildren(node("p","muted","Loading tasks…"));
  const {data,error}=await supabase.from("volunteer_tasks").select("id,title,description,category,status,assigned_to,due_date,created_at").order("created_at",{ascending:false});
  if(error){list.replaceChildren(node("p","","Could not load tasks: "+error.message));return;}
  list.replaceChildren();
  if(!data?.length){list.append(node("p","muted","No tasks have been created yet."));return;}
  for(const task of data){
    const card=node("article","admin-card"),head=node("div","admin-card-head");
    head.append(node("h3","",task.title),node("span","admin-status",task.status.replaceAll("_"," ")));
    card.append(head);
    card.append(node("p","admin-note",[task.category,task.due_date?"Due "+new Date(task.due_date+"T00:00:00").toLocaleDateString():"No due date",task.assigned_to?"Claimed by a volunteer":"Unclaimed"].join(" · ")));
    if(task.description)card.append(node("p","",task.description));
    const actions=node("div","admin-actions");
    if(task.status!=="cancelled"&&task.status!=="completed"){
      const cancel=node("button","button button-outline button-small","Cancel task");
      cancel.type="button";cancel.addEventListener("click",async()=>{
        if(!window.confirm("Cancel this volunteer task?"))return;
        const {error:e}=await supabase.from("volunteer_tasks").update({status:"cancelled",updated_at:new Date().toISOString()}).eq("id",task.id);
        if(e){message("Could not cancel task: "+e.message,true);return;}
        message("Task cancelled.");await loadTasks();
      });actions.append(cancel);
    }
    if(task.status==="cancelled"){
      const reopen=node("button","button button-outline button-small","Reopen task");
      reopen.type="button";reopen.addEventListener("click",async()=>{
        const {error:e}=await supabase.from("volunteer_tasks").update({status:"open",assigned_to:null,updated_at:new Date().toISOString()}).eq("id",task.id);
        if(e){message("Could not reopen task: "+e.message,true);return;}
        message("Task reopened.");await loadTasks();
      });actions.append(reopen);
    }
    if(actions.childElementCount)card.append(actions);
    list.append(card);
  }
}
$("adminTaskForm").addEventListener("submit",async event=>{
  event.preventDefault();
  const button=event.currentTarget.querySelector('button[type="submit"]');
  busy(button,true,"Creating…");
  const {data:{user},error:userError}=await supabase.auth.getUser();
  if(userError||!user){busy(button,false);message("Please sign in again.",true);return;}
  const {error}=await supabase.from("volunteer_tasks").insert({
    title:$("adminTaskTitle").value.trim(),
    category:$("adminTaskCategory").value,
    description:$("adminTaskDescription").value.trim()||null,
    due_date:$("adminTaskDue").value||null,
    created_by:user.id
  });
  busy(button,false);
  if(error){message("Could not create task: "+error.message,true);return;}
  $("adminTaskForm").reset();message("Volunteer task created.");await loadTasks();
});
async function loadSubmissions(){const list=$("submissionList");list.replaceChildren(node("p","muted","Loading recipe submissions…"));const {data,error}=await supabase.from("recipe_submissions").select("id,volunteer_id,title,description,source_name,source_url,status,admin_notes,created_at,ingredients,instructions,category,cuisine,difficulty,prep_minutes,cook_minutes,servings,tags,photo_url,attribution_confirmed").neq("status","draft").order("created_at",{ascending:false});if(error){list.replaceChildren(node("p","","Could not load submissions: "+error.message));return;}list.replaceChildren();if(!data?.length){list.append(node("p","muted","No recipe suggestions yet."));return;}for(const x of data){const card=node("article","admin-card"),head=node("div","admin-card-head");head.append(node("h3","",x.title),node("span","admin-status",x.status));card.append(head);card.append(node("p","admin-note","Submitted "+(x.created_at?new Date(x.created_at).toLocaleString():"")));if(x.description)card.append(node("p","",x.description));if(x.category||x.cuisine||x.prep_minutes!=null||x.cook_minutes!=null||x.servings){card.append(node("p","admin-note",[x.category,x.cuisine,x.difficulty,x.prep_minutes!=null?"Prep "+x.prep_minutes+"m":"",x.cook_minutes!=null?"Cook "+x.cook_minutes+"m":"",x.servings?x.servings+" servings":""].filter(Boolean).join(" · ")));}if(x.tags?.length)card.append(node("p","admin-note","Tags: "+x.tags.join(", ")));if(x.source_name||x.source_url){const src=node("p","", [x.source_name,x.source_url].filter(Boolean).join(" · "));card.append(src);}if(x.photo_url){const photo=node("a","admin-mail","Open contributor photo");photo.href=x.photo_url;photo.target="_blank";photo.rel="noopener noreferrer";const image=node("img","");image.src=x.photo_url;image.alt="Contributor-submitted recipe photo";image.loading="lazy";image.style.cssText="display:block;max-width:320px;max-height:220px;object-fit:cover;margin-top:10px";card.append(photo,image);}card.append(node("p","admin-note",x.attribution_confirmed?"Source and sharing permission confirmed by contributor":"Permission confirmation not recorded"));if(x.ingredients)card.append(node("p","","Ingredients/notes: "+x.ingredients));if(x.instructions)card.append(node("p","","Instructions/summary: "+x.instructions));if(x.admin_notes)card.append(node("p","","Previous review note: "+x.admin_notes));const actions=node("div","admin-actions");for(const [label,next] of [["Approve","approved"],["Request changes","changes_requested"],["Reject","rejected"]]){const b=node("button","button button-outline button-small",label);b.type="button";b.addEventListener("click",async()=>{const note=window.prompt("Add an optional note for the volunteer:");if(note===null)return;const {error}=await supabase.rpc("review_submission",{p_submission_id:x.id,p_status:next,p_admin_notes:note.trim()||null});if(error){message("Could not save review: "+error.message,true);return;}message("Recipe review updated. Approval does not automatically publish the recipe.");await loadSubmissions();});actions.append(b);}card.append(actions);list.append(card);}}

async function loadSupportTickets(){
 const messages=$("supportTicketList");
 messages.replaceChildren(node("p","muted","Loading support tickets…"));
 const {data,error}=await supabase.from("community_messages").select("id,name,email,topic,subject,message,related_url,status,created_at").order("created_at",{ascending:false});
 messages.replaceChildren();
 if(error){messages.append(node("p","","Could not load support tickets: "+error.message));return;}
 if(!data?.length){messages.append(node("p","muted","No support tickets yet. New requests will appear here."));return;}
 for(const item of data){
  const card=node("article","admin-card"),head=node("div","admin-card-head");
  head.append(node("h3","",item.subject||"Support request"),node("span","admin-status",item.status||"new"));card.append(head);
  card.append(node("p","admin-note",(item.name||"Visitor")+" · "+(item.email||"No email")+" · "+(item.topic||"general").replaceAll("_"," ")+" · "+new Date(item.created_at).toLocaleString()));
  card.append(node("p","",item.message));
  if(item.related_url){const link=node("a","admin-mail","Open related link");link.href=item.related_url;link.target="_blank";link.rel="noopener noreferrer";card.append(link);}
  const reply=node("a","button button-dark button-small","Reply by email");
  const replyBody="Hello "+(item.name||"there")+",\n\nThank you for contacting Petal & Plate.\n\n";
  reply.href="mailto:"+encodeURIComponent(item.email||"")+"?subject="+encodeURIComponent("Re: "+(item.subject||"Support request"))+"&body="+encodeURIComponent(replyBody);
  if(!item.email){reply.removeAttribute("href");reply.setAttribute("aria-disabled","true");}
  card.append(reply);
  const select=node("select","");
  for(const [v,l] of [["new","New"],["in_progress","In progress"],["resolved","Resolved"],["closed","Closed"]]){const o=node("option","",l);o.value=v;o.selected=item.status===v;select.append(o);}
  select.addEventListener("change",async()=>{const {error}=await supabase.from("community_messages").update({status:select.value}).eq("id",item.id);if(error){message("Could not update ticket: "+error.message,true);select.value=item.status;}else{item.status=select.value;head.querySelector(".admin-status").textContent=select.value;message("Ticket status updated.");}});
  card.append(select);messages.append(card);
 }
}
async function loadCommunity(){
 const subs=$("newsletterAdminList");
 subs.replaceChildren(node("p","muted","Loading subscribers…"));
 const {data,error}=await supabase.from("newsletter_subscribers").select("id,email,status,consent_at,created_at").order("created_at",{ascending:false});
 newsletterRows=data||[];
 if(error)subs.replaceChildren(node("p","","Could not load subscribers: "+error.message));
 else if(!newsletterRows.length)subs.replaceChildren(node("p","muted","No newsletter subscriptions yet."));
 else{subs.replaceChildren();for(const item of newsletterRows){const p=node("p","admin-note",item.email+" · "+item.status+" · consent "+new Date(item.consent_at).toLocaleDateString());subs.append(p);}}
}
let newsletterRows=[];
$("volunteerInviteForm").addEventListener("submit",async e=>{
 e.preventDefault();const b=e.currentTarget.querySelector('button[type="submit"]');busy(b,true,"Sending invitation…");
 const {data,error}=await supabase.functions.invoke("volunteer-invite",{body:{email:$("inviteVolunteerEmail").value.trim(),displayName:$("inviteVolunteerName").value.trim()}});
 busy(b,false);
 if(error||!data?.ok){message(data?.error||error?.message||"Could not send invitation.",true);return;}
 $("volunteerInviteForm").reset();message("Invitation sent to "+data.email+". They can set their password using the email invitation.");await loadApplications();
});
$("exportNewsletter").addEventListener("click",()=>{
 const rows=[["Email","Status","Consent date"],...newsletterRows.map(x=>[x.email,x.status,x.consent_at])];
 const csv=rows.map(row=>row.map(v=>'"'+String(v??"").replaceAll('"','""')+'"').join(",")).join("\\n");
 const url=window.URL.createObjectURL(new Blob([csv],{type:"text/csv"}));const a=node("a","");a.href=url;a.download="petal-and-plate-newsletter-subscribers.csv";a.click();window.URL.revokeObjectURL(url);
});
$("refreshSupportTickets").addEventListener("click",loadSupportTickets);$("refreshCommunity").addEventListener("click",loadCommunity);
\n$("applicationSearch").addEventListener("input",renderApplications);$("applicationStatusFilter").addEventListener("change",renderApplications);$("refreshApplications").addEventListener("click",loadApplications);$("refreshSubmissions").addEventListener("click",loadSubmissions);$("refreshTasks").addEventListener("click",loadTasks);
supabase.auth.onAuthStateChange(()=>queueMicrotask(()=>checkSession()));
checkSession().then(()=>{const nav=document.querySelector('[data-view="admin"]');if(nav)nav.textContent=$("adminDashboard").hidden?"Admin sign in":"Admin dashboard";}).catch(e=>message(e.message,true));
