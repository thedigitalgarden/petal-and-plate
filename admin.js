import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
const URL="https://vullziifxwzesobbgxzj.supabase.co";
const KEY="sb_publishable_Zaw_XhuOqQ8LRCwH7b-E-w_e7yqn-IK";
const supabase=createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id);
let applications=[];
let publishedRecipes=[];
let editingPublishedId=null;
function node(tag,cls,txt){const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el;}
function message(txt,error=false){$("adminMessage").textContent=txt;$("adminMessage").dataset.state=error?"error":"success";$("adminMessage").hidden=!txt;}
function busy(button,on,label){button.disabled=on;if(on){button.dataset.old=button.textContent;button.textContent=label||"Please wait…";}else if(button.dataset.old){button.textContent=button.dataset.old;delete button.dataset.old;}}
async function checkSession(){
 const {data:{session}}=await supabase.auth.getSession();
 if(!session){location.replace("admin-login.html");return;}
 const {data,error}=await supabase.rpc("is_admin");
 if(error||data!==true){await supabase.auth.signOut();location.replace("admin-login.html?unauthorized=1");return;}
 $("adminDashboard").hidden=false;
 $("adminSignedInAs").textContent=session.user.email||"Administrator";
 await Promise.all([loadSupportTickets(),loadApplications(),loadSubmissions(),loadPublishedRecipes()]);
}
$("adminLogout").addEventListener("click",async()=>{
 await supabase.auth.signOut();
 location.replace("admin-login.html?loggedout=1");
});
document.querySelectorAll("[data-admin-tab]").forEach(btn=>btn.addEventListener("click",()=>{const tab=btn.dataset.adminTab;$("adminSupportTickets").hidden=tab!=="support";$("adminApplications").hidden=tab!=="applications";$("adminSubmissions").hidden=tab!=="submissions";$("adminIngredients").hidden=tab!=="ingredients";$("adminRecipes").hidden=tab!=="recipes";document.querySelectorAll("[data-admin-tab]").forEach(b=>b.setAttribute("aria-pressed",String(b===btn)));if(tab==="support")loadSupportTickets();if(tab==="applications")loadApplications();if(tab==="submissions")loadSubmissions();if(tab==="ingredients")loadIngredientEntries();if(tab==="recipes")loadPublishedRecipes();}));

$("adminAddRecipe").addEventListener("click",()=>{document.querySelector('[data-admin-tab="recipes"]')?.click();$("publishedRecipeForm").scrollIntoView({behavior:"smooth",block:"start"});$("publishedTitle").focus({preventScroll:true});});
document.querySelectorAll("[data-copy-target]").forEach(button=>button.addEventListener("click",async()=>{const field=$(button.dataset.copyTarget);if(!field)return;if(!field.value){message("There is nothing to copy yet.",true);return;}try{await navigator.clipboard.writeText(field.value);message((button.dataset.copyTarget==="publishedIngredients"?"Ingredients":"Instructions")+" copied.");}catch(error){field.focus();field.select();message("Text selected. Press Ctrl+C to copy it.");}}));
async function loadSupportTickets(){
 const list=$("supportTicketList");
 list.replaceChildren(node("p","muted","Loading support tickets…"));
 const {data,error}=await supabase.from("community_messages").select("id,name,email,topic,subject,message,related_url,status,created_at").order("created_at",{ascending:false});
 list.replaceChildren();
 if(error){list.append(node("p","","Could not load support tickets: "+error.message));return;}
 if(!data?.length){list.append(node("p","muted","No support tickets yet. New requests will appear here."));return;}
 for(const item of data){
  const card=node("article","admin-card"),head=node("div","admin-card-head");
  head.append(node("h3","",item.subject||"Support request"),node("span","admin-status",item.status||"new"));
  card.append(head,node("p","admin-note",(item.name||"Visitor")+" · "+(item.email||"No email")+" · "+(item.topic||"general").replaceAll("_"," ")+" · "+new Date(item.created_at).toLocaleString()));
  card.append(node("p","",item.message||""));
  if(item.related_url){const link=node("a","admin-mail","Open related link");link.href=item.related_url;link.target="_blank";link.rel="noopener noreferrer";card.append(link);}
  const reply=node("a","button button-dark button-small","Reply by email");
  reply.href="mailto:"+encodeURIComponent(item.email||"")+"?subject="+encodeURIComponent("Re: "+(item.subject||"Support request"))+"&body="+encodeURIComponent("Hello "+(item.name||"there")+",\\n\\nThank you for contacting Petal & Plate.\\n\\n");
  if(!item.email){reply.removeAttribute("href");reply.setAttribute("aria-disabled","true");}
  card.append(reply);
  const select=node("select","");
  for(const [value,label] of [["new","New"],["in_progress","In progress"],["resolved","Resolved"],["closed","Closed"]]){const option=node("option","",label);option.value=value;option.selected=(item.status||"new")===value;select.append(option);}
  select.addEventListener("change",async()=>{const {error:updateError}=await supabase.from("community_messages").update({status:select.value}).eq("id",item.id);if(updateError){message("Could not update ticket: "+updateError.message,true);select.value=item.status||"new";return;}item.status=select.value;head.querySelector(".admin-status").textContent=select.value;message("Ticket status updated.");});
  card.append(select);list.append(card);
 }
}

async function loadApplications(){const list=$("applicationList");list.replaceChildren(node("p","muted","Loading applications…"));const {data,error}=await supabase.from("volunteer_applications").select("id,full_name,email,interests,message,status,created_at").order("created_at",{ascending:false});if(error){list.replaceChildren(node("p","","Could not load applications: "+error.message));return;}applications=data||[];renderApplications();}
function renderApplications(){const stats=$("applicationStats"),list=$("applicationList");stats.replaceChildren();for(const [label,count] of [["Total",applications.length],["Pending",applications.filter(x=>x.status==="pending").length],["Reviewed",applications.filter(x=>x.status==="reviewed").length],["Accepted",applications.filter(x=>x.status==="accepted").length]]){const card=node("div","admin-stat");card.append(node("strong","",String(count)),node("span","",label));stats.append(card);}const q=$("applicationSearch").value.trim().toLowerCase(),status=$("applicationStatusFilter").value;const rows=applications.filter(x=>(status==="all"||x.status===status)&&(!q||[x.full_name,x.email,x.interests,x.message].filter(Boolean).join(" ").toLowerCase().includes(q)));list.replaceChildren();if(!rows.length){list.append(node("p","muted",applications.length?"No applications match your filters.":"No applications have been received yet."));return;}for(const x of rows){const card=node("article","admin-card");const head=node("div","admin-card-head");head.append(node("h3","",x.full_name),node("span","admin-status",x.status));card.append(head);const mail=node("a","admin-mail",x.email);mail.href="mailto:"+encodeURIComponent(x.email)+"?subject="+encodeURIComponent("Petal & Plate volunteer application");card.append(mail,node("p","","Interested in: "+x.interests));if(x.message)card.append(node("p","",x.message));card.append(node("p","admin-note","Received "+(x.created_at?new Date(x.created_at).toLocaleString():"date unavailable")));const actions=node("div","admin-actions");for(const [label,next] of [["Mark reviewed","reviewed"],["Accept","accepted"],["Decline","declined"]]){const b=node("button","button button-outline button-small",label);b.type="button";b.disabled=x.status===next;b.addEventListener("click",()=>updateStatus(x.id,next));actions.append(b);}card.append(actions);list.append(card);}}
async function updateStatus(id,status){const {error}=await supabase.from("volunteer_applications").update({status}).eq("id",id);if(error){message("Could not update application: "+error.message,true);return;}message("Application marked "+status+".");await loadApplications();}
async function loadSubmissions(){
 const list=$("submissionList");
 list.replaceChildren(node("p","muted","Loading recipe submissions…"));
 const {data,error}=await supabase.from("recipe_submissions").select("id,volunteer_id,submitter_name,submitter_email,title,description,source_name,source_url,status,admin_notes,created_at,ingredients,instructions,category,cuisine,difficulty,prep_minutes,cook_minutes,servings,tags,attribution_confirmed").order("created_at",{ascending:false});
 if(error){list.replaceChildren(node("p","","Could not load submissions: "+error.message));return;}
 list.replaceChildren();
 if(!data?.length){list.append(node("p","muted","No recipe suggestions yet. Visitor and volunteer submissions will appear here."));return;}
 for(const x of data){
  const card=node("article","admin-card"),head=node("div","admin-card-head");
  head.append(node("h3","",x.title),node("span","admin-status",x.status));
  card.append(head);
  const who=x.submitter_name|| (x.volunteer_id?"Volunteer contributor":"Website visitor");
  card.append(node("p","admin-note",who+" · "+(x.created_at?new Date(x.created_at).toLocaleString():"date unavailable")));
  if(x.submitter_email){const mail=node("a","admin-mail",x.submitter_email);mail.href="mailto:"+encodeURIComponent(x.submitter_email)+"?subject="+encodeURIComponent("Your Petal & Plate recipe submission");card.append(mail);}
  if(x.description)card.append(node("p","",x.description));
  const meta=[x.category,x.cuisine,x.difficulty,x.prep_minutes!=null?"Prep "+x.prep_minutes+" min":null,x.cook_minutes!=null?"Cook "+x.cook_minutes+" min":null,x.servings?"Serves "+x.servings:null].filter(Boolean).join(" · ");
  if(meta)card.append(node("p","admin-note",meta));
  if(x.source_name||x.source_url){const src=node("p","", [x.source_name,x.source_url].filter(Boolean).join(" · "));card.append(src);}
  if(x.source_url){const sourceLink=node("a","admin-mail","Open original recipe");sourceLink.href=x.source_url;sourceLink.target="_blank";sourceLink.rel="noopener noreferrer";card.append(sourceLink);}
  if(x.ingredients)card.append(node("p","","Ingredients / outline: "+x.ingredients));
  if(x.instructions)card.append(node("p","","Preparation notes: "+x.instructions));
  if(x.tags?.length)card.append(node("p","admin-note","Tags: "+x.tags.join(", ")));
  card.append(node("p","admin-note",x.attribution_confirmed?"Submitter confirmed source and sharing permissions.":"Attribution confirmation not recorded."));
  if(x.admin_notes)card.append(node("p","","Previous review note: "+x.admin_notes));
  const actions=node("div","admin-actions");
  for(const [label,next] of [["Approve","approved"],["Request changes","changes_requested"],["Reject","rejected"]]){
   const b=node("button","button button-outline button-small",label);b.type="button";b.addEventListener("click",async()=>{
    const note=window.prompt("Add an optional review note:");if(note===null)return;
    const {error:reviewError}=await supabase.rpc("review_submission",{p_submission_id:x.id,p_status:next,p_admin_notes:note.trim()||null});
    if(reviewError){message("Could not save review: "+reviewError.message,true);return;}
    message("Submission marked "+next.replaceAll("_"," ")+". You can add an approved recipe to the collection from Manage recipes.");await loadSubmissions();
   });actions.append(b);
  }
  card.append(actions);list.append(card);
 }
}


async function loadIngredientEntries(){
 const list=$("ingredientAdminList");list.replaceChildren(node("p","muted","Loading ingredient research…"));
 const {data,error}=await supabase.from("ingredient_entries").select("*").order("created_at",{ascending:false});
 if(error){list.replaceChildren(node("p","","Could not load ingredient research: "+error.message));return;}
 list.replaceChildren();
 if(!data?.length){list.append(node("p","muted","No ingredient research has been submitted yet."));return;}
 for(const x of data){
  const card=node("article","admin-card"),head=node("div","admin-card-head");
  head.append(node("h3","",x.ingredient_name),node("span","admin-status",x.status.replaceAll("_"," ")));card.append(head);
  card.append(node("p","admin-note",(x.category||"Ingredient")+" · "+new Date(x.created_at).toLocaleString()));
  for(const [label,value] of [["Overview",x.description],["Flavour",x.flavor_profile],["Texture",x.texture],["Common uses",x.common_uses],["Dietary notes",x.dietary_notes],["Storage",x.storage_notes]])if(value)card.append(node("p","",label+": "+value));
  if(Array.isArray(x.substitutes)&&x.substitutes.length){card.append(node("p","","Alternatives:"));for(const sub of x.substitutes)card.append(node("p","", "• "+[sub.name,sub.ratio,sub.notes].filter(Boolean).join(" — ")));}
  if(x.source_name||x.source_url)card.append(node("p","admin-note","Source: "+[x.source_name,x.source_url].filter(Boolean).join(" · ")));
  if(x.admin_notes)card.append(node("p","admin-note","Review note: "+x.admin_notes));
  const actions=node("div","admin-actions");
  for(const [label,status] of [["Approve","approved"],["Request changes","changes_requested"],["Reject","rejected"]]){
   const b=node("button","button button-outline button-small",label);b.type="button";
   b.addEventListener("click",async()=>{const note=window.prompt("Optional note for the contributor:",x.admin_notes||"");if(note===null)return;const patch={status,admin_notes:note.trim()||null,updated_at:new Date().toISOString(),published_at:status==="approved"?(x.published_at||new Date().toISOString()):null};const {error:updateError}=await supabase.from("ingredient_entries").update(patch).eq("id",x.id);if(updateError){message("Could not update ingredient entry: "+updateError.message,true);return;}message("Ingredient entry marked "+status.replaceAll("_"," ")+".");await loadIngredientEntries();});
   actions.append(b);
  }
  card.append(actions);list.append(card);
 }
}
$("ingredientInviteForm").addEventListener("submit",async e=>{
 e.preventDefault();const button=$("ingredientInviteButton");busy(button,true,"Sending invitation…");
 const email=$("ingredientInviteEmail").value.trim(),displayName=$("ingredientInviteName").value.trim();
 const {data,error}=await supabase.functions.invoke("volunteer-invite",{body:{email,displayName}});
 busy(button,false);
 if(error||data?.error){message("Could not send invitation: "+(data?.error||error?.message||"Please try again."),true);return;}
 $("ingredientInviteForm").reset();message("Invitation sent to "+email+". They can set their own password from the email."); 
});
$("refreshIngredientEntries").addEventListener("click",loadIngredientEntries);

function splitLines(value){return value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);}
function clearPublishedForm(){editingPublishedId=null;$("publishedRecipeForm").reset();$("publishedSave").textContent="Publish recipe";$("publishedCancel").hidden=true;}
function editPublishedRecipe(id){const r=publishedRecipes.find(x=>x.id===id);if(!r)return;editingPublishedId=id;$("publishedTitle").value=r.title||"";$("publishedCategory").value=r.category||"Other";$("publishedDescription").value=r.description||"";$("publishedCuisine").value=r.cuisine||"";$("publishedDifficulty").value=r.difficulty||"";$("publishedPrep").value=r.prep??"";$("publishedCook").value=r.cook??"";$("publishedServings").value=r.servings??"";$("publishedCreator").value=r.creator||"";$("publishedSource").value=r.source||"";$("publishedPhoto").value=r.photo_url||"";$("publishedTags").value=(r.tags||[]).join(", ");$("publishedIngredients").value=(r.ingredients||[]).join("\n");$("publishedSteps").value=(r.steps||[]).join("\n");$("publishedSave").textContent="Save changes";$("publishedCancel").hidden=false;$("publishedRecipeForm").scrollIntoView({behavior:"smooth",block:"start"});}
async function loadPublishedRecipes(){const list=$("publishedRecipeList");if(!list)return;list.replaceChildren(node("p","muted","Loading published recipes…"));const {data,error}=await supabase.from("published_recipes").select("id,title,description,ingredients,steps,creator,source,category,cuisine,difficulty,prep,cook,servings,tags,photo_url,published_at").order("published_at",{ascending:false});if(error){list.replaceChildren(node("p","","Could not load recipes: "+error.message));return;}publishedRecipes=data||[];list.replaceChildren();if(!publishedRecipes.length){list.append(node("p","muted","No recipes have been published yet. Add the first one above."));return;}for(const r of publishedRecipes){const card=node("article","admin-card"),head=node("div","admin-card-head");head.append(node("h3","",r.title),node("span","admin-status",r.category||"Recipe"));card.append(head);if(r.description)card.append(node("p","",r.description));card.append(node("p","admin-note",(r.ingredients||[]).length+" ingredients · "+(r.steps||[]).length+" steps"));const actions=node("div","admin-actions");const edit=node("button","button button-outline button-small","Edit");edit.type="button";edit.addEventListener("click",()=>editPublishedRecipe(r.id));const del=node("button","button button-outline button-small","Delete");del.type="button";del.addEventListener("click",async()=>{if(!window.confirm("Delete “"+r.title+"” from the public recipe collection?"))return;const {error:deleteError}=await supabase.from("published_recipes").delete().eq("id",r.id);if(deleteError){message("Could not delete recipe: "+deleteError.message,true);return;}message("Recipe deleted.");if(editingPublishedId===r.id)clearPublishedForm();await loadPublishedRecipes();});actions.append(edit,del);card.append(actions);list.append(card);}}
$("publishedRecipeForm").addEventListener("submit",async e=>{e.preventDefault();const button=$("publishedSave");busy(button,true,editingPublishedId?"Saving…":"Publishing…");const payload={submission_id:null,title:$("publishedTitle").value.trim(),description:$("publishedDescription").value.trim()||null,ingredients:splitLines($("publishedIngredients").value),steps:splitLines($("publishedSteps").value),creator:$("publishedCreator").value.trim()||null,source:$("publishedSource").value.trim(),category:$("publishedCategory").value,cuisine:$("publishedCuisine").value.trim()||null,difficulty:$("publishedDifficulty").value||null,prep:$("publishedPrep").value?Number($("publishedPrep").value):null,cook:$("publishedCook").value?Number($("publishedCook").value):null,servings:$("publishedServings").value?Number($("publishedServings").value):null,tags:$("publishedTags").value.split(",").map(x=>x.trim()).filter(Boolean),photo_url:$("publishedPhoto").value.trim()||null};const result=editingPublishedId?await supabase.from("published_recipes").update(payload).eq("id",editingPublishedId).select("id").maybeSingle():await supabase.from("published_recipes").insert(payload).select("id").single();busy(button,false);if(result.error){message("Could not save recipe: "+result.error.message,true);return;}if(editingPublishedId&&!result.data){message("No recipe was updated. Refresh and try again.",true);return;}message(editingPublishedId?"Recipe updated successfully.":"Recipe published successfully.");clearPublishedForm();await loadPublishedRecipes();});
$("publishedCancel").addEventListener("click",clearPublishedForm);
$("refreshPublishedRecipes").addEventListener("click",loadPublishedRecipes);

$("applicationSearch").addEventListener("input",renderApplications);$("applicationStatusFilter").addEventListener("change",renderApplications);$("refreshApplications").addEventListener("click",loadApplications);$("refreshSubmissions").addEventListener("click",loadSubmissions);$("refreshSupportTickets").addEventListener("click",loadSupportTickets);
supabase.auth.onAuthStateChange((event)=>{if(event==="SIGNED_OUT")location.replace("admin-login.html");});
checkSession().catch(e=>message(e.message,true));
