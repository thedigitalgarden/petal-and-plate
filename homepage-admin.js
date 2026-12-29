import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabase = createClient(
  "https://vullziifxwzesobbgxzj.supabase.co",
  "sb_publishable_Zaw_XhuOqQ8LRCwH7b-E-w_e7yqn-IK",
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
);
const SHEETS_SYNC_URL = "https://script.google.com/macros/s/AKfycbxPg-nmeu8MhqibYx4Mg9oG3k4Pv2sYSd9hUPN4bdeD-ofYp5gOFF-QwRUcYuoxAGAwvg/exec";
const VOLUNTEER_SYNC_URL = "https://script.google.com/macros/s/AKfycbysDjb5DgxU3f6LBDRgWbj1gQdYldl-Mbqr4RZpxChqPCNmv7WBm8ar1eYLhTP2Q0Pj/exec";

async function requestSpreadsheetSync() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Administrator session is unavailable.");
  const body = new URLSearchParams({ access_token: session.access_token });
  // Google Apps Script is a cross-origin form endpoint. no-cors lets the
  // browser send the simple POST without requiring Google to provide CORS headers.
  await fetch(SHEETS_SYNC_URL, {
    method: "POST",
    mode: "no-cors",
    body
  });
}

async function requestVolunteerSpreadsheetSync(recipe) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Administrator session is unavailable.");
  if (!recipe?.title) throw new Error("The new recipe title is missing.");
  const body = new URLSearchParams({
    access_token: session.access_token,
    recipe_id: recipe.id || "",
    title: recipe.title,
    published_at: recipe.published_at || new Date().toISOString()
  });
  await fetch(VOLUNTEER_SYNC_URL, {
    method: "POST",
    mode: "no-cors",
    body
  });
}

const $ = id => document.getElementById(id);
const dialog = $("homepageAdminRecipeDialog");
const form = $("homepageAdminRecipeForm");
const message = $("homeRecipeMessage");
const publishButton = $("homeRecipePublish");
const photoInput = $("homeRecipePhotoFile");
const photoPreview = $("homeRecipePhotoPreview");
const photoPreviewImage = $("homeRecipePhotoPreviewImage");
let photoPreviewUrl = null;
let adminSession = false;
let editingRecipeId = null;
let editingPhotoUrl = null;

function setMessage(text, state = "error") {
  message.textContent = text;
  message.dataset.state = state;
}
function clearPhotoPreview() {
  if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
  photoPreviewUrl = null;
  if (photoPreviewImage) photoPreviewImage.removeAttribute("src");
  if (photoPreview) photoPreview.hidden = true;
}
photoInput?.addEventListener("change", () => {
  clearPhotoPreview();
  const file = photoInput.files?.[0];
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    photoInput.value = "";
    setMessage("Choose a JPG, PNG or WebP image.", "error");
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    photoInput.value = "";
    setMessage("That image is over 5 MB. Please choose a smaller photo.", "error");
    return;
  }
  photoPreviewUrl = URL.createObjectURL(file);
  photoPreviewImage.src = photoPreviewUrl;
  photoPreview.hidden = false;
  setMessage("Photo ready to upload.", "success");
});
const adminVisibilityObserver = new MutationObserver(() => {
  document.querySelectorAll("[data-home-admin-only]").forEach(el => {
    el.hidden = !adminSession;
    el.setAttribute("aria-hidden", String(!adminSession));
  });
});
adminVisibilityObserver.observe(document.body, { childList: true, subtree: true });
function setAdminState(isAdmin) {
  adminSession = isAdmin;
  document.querySelectorAll("[data-home-admin-only]").forEach(el => {
    el.hidden = !isAdmin;
    el.setAttribute("aria-hidden", String(!isAdmin));
  });
  const signIn = $("adminLoginButton");
  if (signIn) signIn.hidden = isAdmin;
  document.querySelectorAll("[data-home-admin-signin]").forEach(el => { el.hidden = isAdmin; });
}
async function verifyAdmin() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session) {
    setAdminState(false);
    return false;
  }
  const { data, error: permissionError } = await supabase.rpc("is_admin");
  const allowed = !permissionError && data === true;
  setAdminState(allowed);
  if (!allowed) await supabase.auth.signOut();
  return allowed;
}
function resetRecipeEditor() {
  editingRecipeId = null;
  editingPhotoUrl = null;
  form.reset();
  clearPhotoPreview();
  form.querySelector("h2").textContent = "Add a recipe";
  publishButton.textContent = editingRecipeId ? "Save changes" : "Publish recipe";
  const intro = document.querySelector(".home-recipe-intro");
  if (intro) intro.textContent = "Add a thoughtfully prepared recipe to the Petal & Plate collection. Your entry will be published to the public recipe library.";
}
function openRecipeEditor(row) {
  resetRecipeEditor();
  editingRecipeId = row.id;
  editingPhotoUrl = row.photo_url || null;
  form.querySelector("h2").textContent = "Edit recipe";
  publishButton.textContent = "Save changes";
  const intro = document.querySelector(".home-recipe-intro");
  if (intro) intro.textContent = "Update this recipe in the public Petal & Plate collection.";
  $("homeRecipeTitle").value = row.title || "";
  $("homeRecipeCategory").value = row.category || "Other";
  $("homeRecipeCuisine").value = row.cuisine || "";
  $("homeRecipeDifficulty").value = row.difficulty || "";
  $("homeRecipeDescription").value = row.description || "";
  $("homeRecipePrep").value = row.prep ?? "";
  $("homeRecipeCook").value = row.cook ?? "";
  $("homeRecipeServings").value = row.servings ?? "";
  $("homeRecipeServingSize").value = row.serving_size || "";
  const tags = new Set(row.tags || []);
  Array.from($("homeRecipeTags").options).forEach(option => { option.selected = tags.has(option.value); });
  $("homeRecipeIngredients").value = Array.isArray(row.ingredients) ? row.ingredients.join("\n") : "";
  $("homeRecipeSteps").value = Array.isArray(row.steps) ? row.steps.join("\n") : "";
  $("homeRecipeCreator").value = row.creator || "";
  $("homeRecipeSource").value = row.source || "";
  if (editingPhotoUrl) {
    photoPreviewImage.src = editingPhotoUrl;
    photoPreview.hidden = false;
    photoPreview.querySelector("span").textContent = "Current display photo — choose a new file to replace it.";
  }
  message.textContent = "";
  dialog.showModal();
  $("homeRecipeTitle").focus();
}
document.querySelectorAll("[data-home-admin-add]").forEach(button => {
  button.addEventListener("click", async () => {
    if (!await verifyAdmin()) {
      location.href = "admin-login.html";
      return;
    }
    resetRecipeEditor();
    message.textContent = "";
    dialog.showModal();
    $("homeRecipeTitle").focus();
  });
});
document.addEventListener("click", async event => {
  const button = event.target.closest("[data-home-edit-recipe]");
  if (!button) return;
  if (!await verifyAdmin()) {
    location.href = "admin-login.html";
    return;
  }
  const id = button.dataset.homeEditRecipe;
  const { data, error } = await supabase.from("published_recipes")
    .select("id,title,description,ingredients,steps,creator,source,category,cuisine,difficulty,prep,cook,servings,serving_size,tags,photo_url")
    .eq("id", id).single();
  if (error || !data) {
    setMessage(error?.message || "Could not load this recipe for editing.");
    return;
  }
  openRecipeEditor(data);
});
document.querySelectorAll("[data-home-recipe-close]").forEach(button => {
  button.addEventListener("click", () => dialog.close());
});
$("homeAdminLogoutButton")?.addEventListener("click", async () => {
  await supabase.auth.signOut();
  setAdminState(false);
  location.reload();
});
form.addEventListener("submit", async event => {
  event.preventDefault();
  if (publishButton.disabled) return;
  publishButton.disabled = true;
  publishButton.textContent = editingRecipeId ? "Saving…" : "Publishing…";
  try {
    if (!await verifyAdmin()) throw new Error("Your administrator session has expired. Please sign in again.");
    const ingredients = $("homeRecipeIngredients").value.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    const steps = $("homeRecipeSteps").value.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    if (!ingredients.length || !steps.length) throw new Error("Add at least one ingredient and one instruction step.");
    const selectedTags = Array.from($("homeRecipeTags").selectedOptions, option => option.value);
    const payload = {
      title: $("homeRecipeTitle").value.trim(),
      description: $("homeRecipeDescription").value.trim() || null,
      ingredients,
      steps,
      creator: $("homeRecipeCreator").value.trim() || null,
      source: $("homeRecipeSource").value.trim(),
      category: $("homeRecipeCategory").value,
      cuisine: $("homeRecipeCuisine").value || null,
      difficulty: $("homeRecipeDifficulty").value || null,
      prep: $("homeRecipePrep").value === "" ? null : Number($("homeRecipePrep").value),
      cook: $("homeRecipeCook").value === "" ? null : Number($("homeRecipeCook").value),
      servings: $("homeRecipeServings").value === "" ? null : Number($("homeRecipeServings").value),
      serving_size: $("homeRecipeServingSize").value.trim() || null,
      photo_url: editingPhotoUrl,
      tags: selectedTags
    };
    const selectedPhoto = photoInput?.files?.[0];
    if (selectedPhoto) {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user?.id) throw new Error("Your administrator session has expired. Please sign in again.");
      const extension = selectedPhoto.type === "image/png" ? "png" : selectedPhoto.type === "image/webp" ? "webp" : "jpg";
      const photoPath = session.user.id + "/" + crypto.randomUUID() + "." + extension;
      const { error: uploadError } = await supabase.storage.from("recipe-photos").upload(photoPath, selectedPhoto, {
        contentType: selectedPhoto.type,
        cacheControl: "31536000",
        upsert: false
      });
      if (uploadError) throw new Error("Photo upload failed: " + uploadError.message);
      const { data: publicPhoto } = supabase.storage.from("recipe-photos").getPublicUrl(photoPath);
      payload.photo_url = publicPhoto.publicUrl;
    }
    let newlyPublishedRecipe = null;
    if (editingRecipeId) {
      const { data, error } = await supabase.from("published_recipes")
        .update(payload).eq("id", editingRecipeId).select("id").single();
      if (error) throw error;
      if (!data) throw new Error("The recipe was not updated. Please check your administrator access.");
      setMessage("Recipe updated successfully.", "success");
      window.dispatchEvent(new CustomEvent("petal:published-recipe-updated"));
    } else {
      const { data, error } = await supabase.from("published_recipes")
        .insert(payload).select("id,title,published_at").single();
      if (error) throw error;
      newlyPublishedRecipe = data;
      setMessage("Recipe published successfully.", "success");
      window.dispatchEvent(new CustomEvent("petal:published-recipe-added"));
    }
    const syncTasks = [requestSpreadsheetSync()];
    if (newlyPublishedRecipe) {
      syncTasks.push(requestVolunteerSpreadsheetSync(newlyPublishedRecipe));
    }
    const syncResults = await Promise.allSettled(syncTasks);
    const failedSyncs = syncResults.filter(result => result.status === "rejected");
    if (failedSyncs.length) {
      console.error("Spreadsheet sync request(s) failed:", failedSyncs);
      setMessage("Recipe saved, but one or more spreadsheet sync requests could not be sent. Check the Apps Script deployments.", "error");
    } else {
      setMessage("Recipe saved. Both spreadsheets have been sent sync requests.", "success");
    }
    setTimeout(() => {
      dialog.close();
      resetRecipeEditor();
    }, 700);
  } catch (error) {
    setMessage(error?.message || "Could not publish the recipe. Please try again.");
  } finally {
    publishButton.disabled = false;
    publishButton.textContent = "Publish recipe";
  }
});
supabase.auth.onAuthStateChange(() => { setTimeout(() => { verifyAdmin().catch(() => setAdminState(false)); }, 0); });
verifyAdmin().catch(() => setAdminState(false));
