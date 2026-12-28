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
  if (!currentUser || settingPassword) return;
  const { data, error } = await supabase.rpc("is_admin");
  isAdmin = !error && data === true;
  $("signedInAs").textContent = currentUser.email || "Signed in";
  $("adminArea").hidden = !isAdmin;
  $("applicationsArea").hidden = !isAdmin;
  await loadSubmissions();
  if (isAdmin) await loadApplications();
}

async function loadSubmissions() {
  const list = $("submissionList");
  list.replaceChildren(element("p", "muted", "Loading submissions…"));
  const { data, error } = await supabase
    .from("recipe_submissions")
    .select("id,volunteer_id,title,description,source_name,source_url,status,admin_notes,created_at,updated_at,ingredients,instructions")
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
    if (item.volunteer_id === currentUser.id && (item.status === "pending" || item.status === "changes_requested")) {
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

async function loadApplications() {
  const list = $("applicationList");
  if (!list) return;
  list.replaceChildren(element("p", "muted", "Loading applications…"));
  const { data, error } = await supabase
    .from("volunteer_applications")
    .select("id,full_name,email,interests,message,status,created_at")
    .order("created_at", { ascending: false });
  if (error) {
    list.replaceChildren(element("p", "muted", "Could not load applications: " + error.message));
    return;
  }
  list.replaceChildren();
  if (!data.length) {
    list.append(element("p", "muted", "No volunteer applications yet."));
    return;
  }
  for (const item of data) {
    const card = element("article", "submission-card");
    const head = element("div", "submission-head");
    head.append(element("h3", "", item.full_name));
    head.append(element("span", "submission-status", item.status.replaceAll("_", " ")));
    card.append(head);
    const email = element("a", "submission-source", item.email);
    email.href = "mailto:" + item.email;
    card.append(email);
    card.append(element("p", "", "Interested in: " + item.interests));
    if (item.message) card.append(element("p", "", item.message));
    card.append(element("p", "muted", "Received " + dateLabel(item.created_at)));
    const actions = element("div", "review-actions");
    for (const [label, status] of [["Mark reviewed", "reviewed"], ["Accept", "accepted"], ["Decline", "declined"]]) {
      const button = element("button", "button button-outline button-small", label);
      button.type = "button";
      button.addEventListener("click", () => updateApplicationStatus(item.id, status));
      actions.append(button);
    }
    card.append(actions);
    list.append(card);
  }
}

async function updateApplicationStatus(id, status) {
  const { error } = await supabase
    .from("volunteer_applications")
    .update({ status })
    .eq("id", id);
  if (error) return showMessage("Could not update application: " + error.message, true);
  showMessage("Application marked " + status + ".");
  await loadApplications();
}

function openEdit(item) {
  $("submissionId").value = item.id;
  $("submissionTitle").value = item.title || "";
  $("submissionDescription").value = item.description || "";
  $("submissionIngredients").value = item.ingredients || "";
  $("submissionInstructions").value = item.instructions || "";
  $("submissionCreator").value = item.source_name || "";
  $("submissionUrl").value = item.source_url || "";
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
  showMessage("You are signed in.");
});

$("resetPassword").addEventListener("click", async () => {
  const email = $("loginEmail").value.trim();
  if (!email) return showMessage("Enter your invited email address first.", true);
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: location.origin + location.pathname
  });
  showMessage(error ? error.message : "If password reset is available for that account, an email will be sent.");
});

$("logoutButton").addEventListener("click", async () => {
  await supabase.auth.signOut();
  currentUser = null;
  isAdmin = false;
  dashboard.hidden = true;
  authPanel.hidden = false;
  showMessage("You have signed out.");
});

$("submissionForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentUser) return showMessage("Please sign in again.", true);
  const button = $("submissionSubmit");
  setBusy(button, true, "Saving…");
  const id = $("submissionId").value;
  const values = {
    p_title: $("submissionTitle").value.trim(),
    p_description: $("submissionDescription").value.trim() || null,
    p_ingredients: $("submissionIngredients").value.trim() || null,
    p_instructions: $("submissionInstructions").value.trim() || null,
    p_source_name: $("submissionCreator").value.trim() || null,
    p_source_url: $("submissionUrl").value.trim() || null
  };
  let error;
  if (id) {
    ({ error } = await supabase.rpc("edit_own_submission", {
      p_submission_id: id, ...values
    }));
  } else {
    ({ error } = await supabase.from("recipe_submissions").insert({
      volunteer_id: currentUser.id,
      title: values.p_title,
      description: values.p_description,
      ingredients: values.p_ingredients,
      instructions: values.p_instructions,
      source_name: values.p_source_name,
      source_url: values.p_source_url
    }));
  }
  setBusy(button, false);
  if (error) return showMessage(error.message, true);
  $("submissionForm").reset();
  $("submissionId").value = "";
  $("submissionFormHeading").textContent = "Suggest a recipe";
  $("submissionSubmit").textContent = "Send for review";
  showMessage("Your submission has been saved.");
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
