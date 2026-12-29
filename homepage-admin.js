import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabase = createClient(
  "https://vullziifxwzesobbgxzj.supabase.co",
  "sb_publishable_Zaw_XhuOqQ8LRCwH7b-E-w_e7yqn-IK",
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
);
const $ = id => document.getElementById(id);
const dialog = $("homepageAdminRecipeDialog");
const form = $("homepageAdminRecipeForm");
const message = $("homeRecipeMessage");
const publishButton = $("homeRecipePublish");
let adminSession = false;

function setMessage(text, state = "error") {
  message.textContent = text;
  message.dataset.state = state;
}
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
document.querySelectorAll("[data-home-admin-add]").forEach(button => {
  button.addEventListener("click", async () => {
    if (!await verifyAdmin()) {
      location.href = "admin-login.html";
      return;
    }
    message.textContent = "";
    form.reset();
    dialog.showModal();
    $("homeRecipeTitle").focus();
  });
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
  publishButton.textContent = "Publishing…";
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
      photo_url: $("homeRecipePhoto").value.trim() || null,
      tags: selectedTags
    };
    const { error } = await supabase.from("published_recipes").insert(payload);
    if (error) throw error;
    setMessage("Recipe published successfully.", "success");
    window.dispatchEvent(new CustomEvent("petal:published-recipe-added"));
    form.reset();
    setTimeout(() => dialog.close(), 700);
  } catch (error) {
    setMessage(error?.message || "Could not publish the recipe. Please try again.");
  } finally {
    publishButton.disabled = false;
    publishButton.textContent = "Publish recipe";
  }
});
supabase.auth.onAuthStateChange(() => { setTimeout(() => { verifyAdmin().catch(() => setAdminState(false)); }, 0); });
verifyAdmin().catch(() => setAdminState(false));
