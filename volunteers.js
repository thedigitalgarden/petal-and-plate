import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const SUPABASE_URL = "https://vullziifxwzesobbgxzj.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Zaw_XhuOqQ8LRCwH7b-E-w_e7yqn-IK";
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

const $ = (id) => document.getElementById(id);
const authPanel = $("volunteerAuth");
const dashboard = $("volunteerDashboard");
const message = $("portalMessage");
let currentUser = null;
let isAdmin = false;
const inviteSetup = $("inviteSetup");
let inviteFlow = new URLSearchParams(location.hash.replace(/^#/, "")).get("type") === "invite" || new URLSearchParams(location.hash.replace(/^#/, "")).get("type") === "recovery";

function showMessage(text, isError = false) {
  message.textContent = text;
  message.dataset.state = isError ? "error" : "success";
  message.hidden = !text;
}
function setBusy(button, busy, label) {
  button.disabled = busy;
  if (busy) {
    button.dataset.originalLabel = button.textContent;
    button.textContent = label || "Please wait…";
  } else if (button.dataset.originalLabel) {
    button.textContent = button.dataset.originalLabel;
    delete button.dataset.originalLabel;
  }
}
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function dateLabel(value) {
  return value ? new Date(value).toLocaleDateString(undefined, { year:"numeric", month:"short", day:"numeric" }) : "";
}

async function refreshSession() {
  const { data: { session } } = await supabase.auth.getSession();
  currentUser = session?.user || null;
  const settingPassword = inviteFlow && !!currentUser;
  inviteSetup.hidden = !settingPassword;
  authPanel.hidden = !!currentUser;
  dashboard.hidden = !currentUser || settingPassword;
  $("volunteerAccessDenied").hidden = true;
  if (!currentUser || settingPassword) return;
  isAdmin = false;
  $("signedInAs").textContent = currentUser.email || "Signed in";
  const approved = await ensureVolunteerProfile();
  if (!approved) {
    dashboard.hidden = true;
    $("volunteerAccessDenied").hidden = false;
    showMessage("This account does not have volunteer access yet. Volunteer workspaces are opened by invitation after an application is approved.", true);
    return;
  }
  await Promise.all([loadVolunteerTasks(), loadSubmissions(), loadIngredientEntries()]);
}

async function ensureVolunteerProfile() {
  const { data, error } = await supabase.from("volunteer_profiles")
    .select("id,display_name,role,bio,interests,availability,public_profile")
    .eq("id", currentUser.id).maybeSingle();
  if (error) { showMessage("Could not verify volunteer access: " + error.message, true); return false; }
  if (!data) return false;
  $("profileDisplayName").value = data.display_name || "";
  $("profileRole").value = data.role || "Recipe researcher";
  $("profileBio").value = data.bio || "";
  $("profileInterests").value = (data.interests || []).join(", ");
  $("profileAvailability").value = data.availability || "";
  $("profilePublic").checked = !!data.public_profile;
  return true;
}

$("volunteerProfileForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("profileSave"); setBusy(button, true, "Saving…");
  const interests = $("profileInterests").value.split(",").map(x => x.trim()).filter(Boolean).slice(0, 12);
  const { error } = await supabase.from("volunteer_profiles").upsert({
    id: currentUser.id,
    display_name: $("profileDisplayName").value.trim() || "Volunteer",
    role: $("profileRole").value,
    interests,
    availability: $("profileAvailability").value || null,
    bio: $("profileBio").value.trim() || null,
    public_profile: $("profilePublic").checked,
    updated_at: new Date().toISOString()
  }, { onConflict: "id" });
  setBusy(button, false);
  showMessage(error ? "Could not save profile: " + error.message : "Your contributor profile has been saved.", !!error);
});

async function loadVolunteerTasks() {
  const list = $("volunteerTaskList");
  list.replaceChildren(element("p", "muted", "Loading tasks…"));
  const { data, error } = await supabase.from("volunteer_tasks")
    .select("id,title,description,category,status,assigned_to,due_date")
    .order("due_date", { ascending: true, nullsFirst: false });
  if (error) { list.replaceChildren(element("p", "muted", "Could not load tasks: " + error.message)); return; }
  list.replaceChildren();
  if (!data?.length) { list.append(element("p", "muted", "There are no open or assigned tasks right now. Check back soon.")); return; }
  for (const task of data) {
    const card = element("article", "task-card");
    card.append(element("h3", "", task.title));
    card.append(element("p", "task-meta", [task.category, task.due_date ? "Due " + dateLabel(task.due_date) : "Flexible timing", task.status.replaceAll("_", " ")].join(" · ")));
    if (task.description) card.append(element("p", "", task.description));
    const actions = element("div", "task-actions");
    if (task.status === "open") {
      const claim = element("button", "button button-dark button-small", "Take this task");
      claim.type = "button"; claim.addEventListener("click", async () => {
        claim.disabled = true;
        const { error: claimError } = await supabase.rpc("claim_volunteer_task", { p_task_id: task.id });
        showMessage(claimError ? claimError.message : "Task added to your workspace.", !!claimError);
        await loadVolunteerTasks();
      });
      actions.append(claim);
    } else if (task.assigned_to === currentUser.id) {
      if (task.status === "claimed") {
        const start = element("button", "button button-outline button-small", "Start task");
        start.type = "button"; start.addEventListener("click", async () => { const { error: e } = await supabase.rpc("update_own_volunteer_task", { p_task_id: task.id, p_status: "in_progress" }); showMessage(e ? e.message : "Task marked in progress.", !!e); await loadVolunteerTasks(); }); actions.append(start);
      }
      if (task.status === "claimed" || task.status === "in_progress") {
        const done = element("button", "button button-dark button-small", "Mark complete");
        done.type = "button"; done.addEventListener("click", async () => { const { error: e } = await supabase.rpc("update_own_volunteer_task", { p_task_id: task.id, p_status: "completed" }); showMessage(e ? e.message : "Thank you — task marked complete.", !!e); await loadVolunteerTasks(); }); actions.append(done);
      }
    }
    if (actions.childElementCount) card.append(actions);
    list.append(card);
  }
}

async function loadSubmissions() {
  const list = $("submissionList");
  list.replaceChildren(element("p", "muted", "Loading submissions…"));
  const { data, error } = await supabase
    .from("recipe_submissions")
    .select("id,volunteer_id,title,description,source_name,source_url,status,admin_notes,created_at,updated_at,ingredients,instructions,category,cuisine,difficulty,prep_minutes,cook_minutes,servings,tags,photo_url,attribution_confirmed")
    .order("created_at", { ascending: false });
  if (error) {
    list.replaceChildren(element("p", "muted", "Could not load submissions: " + error.message));
    return;
  }
  list.replaceChildren();
  if (!data.length) {
    list.append(element("p", "muted", "No submissions yet. Your recipe suggestions will appear here."));
    return;
  }
  for (const item of data) {
    const card = element("article", "submission-card");
    const head = element("div", "submission-head");
    const title = element("h3", "", item.title);
    const status = element("span", "submission-status status-" + item.status, item.status.replaceAll("_", " "));
    head.append(title, status);
    card.append(head);
    card.append(element("p", "muted", "Submitted " + dateLabel(item.created_at)));
    if (item.description) card.append(element("p", "", item.description));
    if (item.source_name || item.source_url) {
      const source = element("p", "submission-source", [item.source_name, item.source_url].filter(Boolean).join(" · "));
      card.append(source);
    }
    if (item.admin_notes) card.append(element("p", "admin-note", "Review note: " + item.admin_notes));
    if (item.category || item.cuisine || item.prep_minutes || item.cook_minutes || item.servings) card.append(element("p", "submission-meta", [item.category,item.cuisine,item.prep_minutes != null ? "Prep " + item.prep_minutes + "m" : "",item.cook_minutes != null ? "Cook " + item.cook_minutes + "m" : "",item.servings ? item.servings + " servings" : ""].filter(Boolean).join(" · ")));
    if (item.tags?.length) card.append(element("p", "submission-meta", "Tags: " + item.tags.join(", ")));
    if (item.photo_url) { const link = element("a", "submission-source", "Open uploaded photo"); link.href = item.photo_url; link.target = "_blank"; link.rel = "noopener noreferrer"; const image = element("img", ""); image.src = item.photo_url; image.alt = "Contributor-submitted recipe photo"; image.loading = "lazy"; image.style.cssText = "display:block;width:100%;max-width:320px;max-height:220px;object-fit:cover;margin-top:10px"; card.append(link,image); }
    if (item.volunteer_id === currentUser.id && ["draft","pending","changes_requested"].includes(item.status)) {
      const edit = element("button", "button button-outline button-small", "Edit submission");
      edit.type = "button";
      edit.addEventListener("click", () => openEdit(item));
      card.append(edit);
    }
    if (isAdmin) {
      const actions = element("div", "review-actions");
      for (const [label, statusValue] of [["Approve","approved"],["Request changes","changes_requested"],["Reject","rejected"]]) {
        const button = element("button", "button button-outline button-small", label);
        button.type = "button";
        button.addEventListener("click", () => review(item.id, statusValue));
        actions.append(button);
      }
      card.append(actions);
    }
    list.append(card);
  }
}


function parseSubstitutes(value){
 return value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>{const parts=line.split("|").map(x=>x.trim());return {name:parts[0]||"",ratio:parts[1]||"",notes:parts.slice(2).join(" | ")||""};}).filter(x=>x.name);
}
function formatSubstitutes(items){return (items||[]).map(x=>[x.name,x.ratio,x.notes].filter(Boolean).join(" | ")).join("\n");}
async function loadIngredientEntries(){
 const list=$("ingredientSubmissionList");list.replaceChildren(element("p","muted","Loading your ingredient research…"));
 const {data,error}=await supabase.from("ingredient_entries").select("*").eq("volunteer_id",currentUser.id).order("created_at",{ascending:false});
 if(error){list.replaceChildren(element("p","","Could not load ingredient research: "+error.message));return;}
 list.replaceChildren();
 if(!data?.length){list.append(element("p","muted","You have not submitted any ingredient research yet."));return;}
 for(const item of data){
  const card=element("article","submission-card"),head=element("div","submission-head");
  head.append(element("h3","",item.ingredient_name),element("span","submission-status",item.status.replaceAll("_"," ")));card.append(head);
  if(item.description)card.append(element("p","",item.description));
  if(item.substitutes?.length){card.append(element("p","submission-meta","Alternatives: "+item.substitutes.map(s=>[s.name,s.ratio,s.notes].filter(Boolean).join(" — ")).join("; ")));}
  if(item.admin_notes)card.append(element("p","admin-note","Review note: "+item.admin_notes));
  card.append(element("p","submission-meta","Updated "+dateLabel(item.updated_at)));
  if(["draft","pending","changes_requested"].includes(item.status)){
   const edit=element("button","button button-outline button-small","Edit research");edit.type="button";edit.addEventListener("click",()=>openIngredientEdit(item));card.append(edit);
  }
  list.append(card);
 }
}
function openIngredientEdit(item){
 $("ingredientEntryId").value=item.id;$("ingredientName").value=item.ingredient_name||"";$("ingredientCategory").value=item.category||"";
 $("ingredientDescription").value=item.description||"";$("ingredientFlavor").value=item.flavor_profile||"";$("ingredientTexture").value=item.texture||"";
 $("ingredientUses").value=item.common_uses||"";$("ingredientSubstitutes").value=formatSubstitutes(item.substitutes);
 $("ingredientDietary").value=item.dietary_notes||"";$("ingredientStorage").value=item.storage_notes||"";
 $("ingredientSourceName").value=item.source_name||"";$("ingredientSourceUrl").value=item.source_url||"";
 $("ingredientFormHeading").textContent="Update ingredient research";$("ingredientSubmit").textContent="Send updated research";
 $("ingredientResearchForm").scrollIntoView({behavior:"smooth",block:"start"});
}
$("ingredientResearchForm").addEventListener("submit",async event=>{
 event.preventDefault();if(!currentUser)return showMessage("Please sign in again.",true);
 const intent=event.submitter?.value==="draft"?"draft":"pending";
 const substitutes=parseSubstitutes($("ingredientSubstitutes").value);
 if(!substitutes.length)return showMessage("Add at least one alternative or substitute.",true);
 const sourceUrl=$("ingredientSourceUrl").value.trim();
 if(!/^https?:\/\//i.test(sourceUrl))return showMessage("Please add a valid source link.",true);
 const button=event.submitter||$("ingredientSubmit");setBusy(button,true,intent==="draft"?"Saving draft…":"Sending for review…");
 const id=$("ingredientEntryId").value||null;
 const payload={volunteer_id:currentUser.id,ingredient_name:$("ingredientName").value.trim(),category:$("ingredientCategory").value.trim()||null,
 description:$("ingredientDescription").value.trim()||null,flavor_profile:$("ingredientFlavor").value.trim()||null,texture:$("ingredientTexture").value.trim()||null,
 common_uses:$("ingredientUses").value.trim()||null,substitutes,dietary_notes:$("ingredientDietary").value.trim()||null,
 storage_notes:$("ingredientStorage").value.trim()||null,source_name:$("ingredientSourceName").value.trim()||null,source_url:sourceUrl,
 status:intent,updated_at:new Date().toISOString()};
 const result=id?await supabase.from("ingredient_entries").update(payload).eq("id",id).select("id").maybeSingle():await supabase.from("ingredient_entries").insert(payload).select("id").single();
 setBusy(button,false);
 if(result.error){showMessage("Could not save ingredient research: "+result.error.message,true);return;}
 if(id&&!result.data){showMessage("No changes were saved. Refresh and try again.",true);return;}
 $("ingredientResearchForm").reset();$("ingredientEntryId").value="";$("ingredientFormHeading").textContent="Ingredient research";$("ingredientSubmit").textContent="Send for review";
 showMessage(intent==="draft"?"Your ingredient research draft is saved privately.":"Your ingredient research has been sent for review.");
 await loadIngredientEntries();
});

function openEdit(item) {
  $("submissionId").value = item.id;
  $("submissionTitle").value = item.title || "";
  $("submissionDescription").value = item.description || "";
  $("submissionIngredients").value = item.ingredients || "";
  $("submissionInstructions").value = item.instructions || "";
  $("submissionCreator").value = item.source_name || "";
  $("submissionUrl").value = item.source_url || "";
  $("submissionCategory").value = item.category || "";
  $("submissionCuisine").value = item.cuisine || "";
  $("submissionDifficulty").value = item.difficulty || "";
  $("submissionPrep").value = item.prep_minutes ?? "";
  $("submissionCook").value = item.cook_minutes ?? "";
  $("submissionServings").value = item.servings ?? "";
  $("submissionTags").value = (item.tags || []).join(", ");
  $("submissionPhotoUrl").value = item.photo_url || "";
  $("submissionPhotoFile").value = "";
  $("submissionAttribution").checked = !!item.attribution_confirmed;
  $("submissionFormHeading").textContent = "Update your submission";
  $("submissionSubmit").textContent = "Save changes";
  $("submissionForm").scrollIntoView({ behavior:"smooth", block:"start" });
}

$("inviteSetupForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const password = $("invitePassword").value;
  if (password !== $("invitePasswordConfirm").value) {
    return showMessage("The passwords do not match.", true);
  }
  const button = $("inviteSetupButton");
  setBusy(button, true, "Saving password…");
  const { error } = await supabase.auth.updateUser({ password });
  setBusy(button, false);
  if (error) return showMessage(error.message, true);
  $("inviteSetupForm").reset();
  history.replaceState(null, "", location.pathname + location.search);
  inviteFlow = false;
  showMessage("Your password is set. Your volunteer workspace is ready.");
  await refreshSession();
});

$("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("loginButton");
  setBusy(button, true, "Signing in…");
  showMessage("");
  const { error } = await supabase.auth.signInWithPassword({
    email: $("loginEmail").value.trim(),
    password: $("loginPassword").value
  });
  setBusy(button, false);
  if (error) return showMessage(error.message, true);
  $("loginPassword").value = "";
  await refreshSession();
  if ($("volunteerAccessDenied").hidden) showMessage("You are signed in.");
});

$("resetPassword").addEventListener("click", async () => {
  const email = $("loginEmail").value.trim();
  if (!email) return showMessage("Enter your invited email address first.", true);
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: location.origin + location.pathname
  });
  showMessage(error ? error.message : "If password reset is available for that account, an email will be sent.");
});

async function volunteerSignOut() {
  await supabase.auth.signOut();
  currentUser = null;
  isAdmin = false;
  dashboard.hidden = true;
  authPanel.hidden = false;
  $("volunteerAccessDenied").hidden = true;
  showMessage("You have signed out.");
}
$("logoutButton").addEventListener("click", volunteerSignOut);
$("deniedSignOut").addEventListener("click", volunteerSignOut);

$("submissionForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentUser) return showMessage("Please sign in again.", true);
  const intent = event.submitter?.value === "draft" ? "draft" : "pending";
  if (intent === "pending" && !$("submissionAttribution").checked) return showMessage("Please confirm the source and sharing permissions before sending this for review.", true);
  if (intent === "pending" && !$("submissionUrl").value.trim()) return showMessage("Please add the original recipe link before submitting for review.", true);
  const button = event.submitter || $("submissionSubmit");
  setBusy(button, true, intent === "draft" ? "Saving draft…" : "Sending…");
  const id = $("submissionId").value || null;
  const asInt = value => value === "" ? null : Number(value);
  let uploadedPhotoUrl = $("submissionPhotoUrl").value.trim() || null;
  const photoFile = $("submissionPhotoFile").files?.[0];
  let uploadedPhotoPath = null;
  if (photoFile) {
    if (!$("submissionAttribution").checked) { setBusy(button, false); return showMessage("Please confirm you have permission to publish this photo before uploading it.", true); }
    if (!["image/jpeg","image/png","image/webp"].includes(photoFile.type) || photoFile.size > 5 * 1024 * 1024) { setBusy(button, false); return showMessage("Choose a JPG, PNG or WebP image under 5 MB.", true); }
    uploadedPhotoPath = currentUser.id + "/" + crypto.randomUUID() + "-" + photoFile.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-90);
    const { error: uploadError } = await supabase.storage.from("recipe-photos").upload(uploadedPhotoPath, photoFile, { contentType: photoFile.type, upsert: false });
    if (uploadError) { setBusy(button, false); return showMessage("Photo upload failed: " + uploadError.message, true); }
    uploadedPhotoUrl = supabase.storage.from("recipe-photos").getPublicUrl(uploadedPhotoPath).data.publicUrl;
  }
  const values = {
    p_submission_id: id,
    p_title: $("submissionTitle").value.trim(),
    p_description: $("submissionDescription").value.trim() || null,
    p_ingredients: $("submissionIngredients").value.trim() || null,
    p_instructions: $("submissionInstructions").value.trim() || null,
    p_source_name: $("submissionCreator").value.trim() || null,
    p_source_url: $("submissionUrl").value.trim() || null,
    p_category: $("submissionCategory").value || null,
    p_cuisine: $("submissionCuisine").value.trim() || null,
    p_difficulty: $("submissionDifficulty").value || null,
    p_prep_minutes: asInt($("submissionPrep").value),
    p_cook_minutes: asInt($("submissionCook").value),
    p_servings: asInt($("submissionServings").value),
    p_tags: $("submissionTags").value.split(",").map(x => x.trim()).filter(Boolean).slice(0, 20),
    p_photo_url: uploadedPhotoUrl,
    p_attribution_confirmed: $("submissionAttribution").checked,
    p_status: intent
  };
  const { error } = await supabase.rpc("save_own_submission", values);
  setBusy(button, false);
  if (error) { if (uploadedPhotoPath) await supabase.storage.from("recipe-photos").remove([uploadedPhotoPath]); return showMessage(error.message, true); }
  $("submissionForm").reset();
  $("submissionId").value = "";
  $("submissionPhotoUrl").value = "";
  $("submissionFormHeading").textContent = "Suggest a recipe";
  $("submissionSubmit").textContent = "Send for review";
  showMessage(intent === "draft" ? "Your draft has been saved privately." : "Your recipe has been sent for review.");
  await loadSubmissions();
});

async function review(id, status) {
  const note = window.prompt(status === "approved" ? "Optional note for the volunteer:" : "Add a note explaining the review decision:");
  if (note === null) return;
  const { error } = await supabase.rpc("review_submission", {
    p_submission_id: id, p_status: status, p_admin_notes: note.trim() || null
  });
  if (error) return showMessage(error.message, true);
  showMessage("Review decision saved. Approval here does not automatically publish a recipe to the public website.");
  await loadSubmissions();
}

supabase.auth.onAuthStateChange((_event, session) => {
  currentUser = session?.user || null;
  queueMicrotask(() => refreshSession());
});

refreshSession().catch((error) => showMessage(error.message, true));
