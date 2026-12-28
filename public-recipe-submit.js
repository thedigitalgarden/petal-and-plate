import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
const supabase=createClient("https://vullziifxwzesobbgxzj.supabase.co","sb_publishable_Zaw_XhuOqQ8LRCwH7b-E-w_e7yqn-IK");
const $=id=>document.getElementById(id);
const form=$("publicRecipeForm"),button=$("publicSubmitButton"),message=$("submitMessage");
function showMessage(text,state){message.textContent=text;message.dataset.state=state;message.hidden=false;}
function optionalNumber(id){const v=$(id).value;return v===""?null:Number(v);}
form.addEventListener("submit",async event=>{
 event.preventDefault();
 if(!form.reportValidity())return;
 button.disabled=true;button.textContent="Sending for review…";message.hidden=true;
 const payload={
  volunteer_id:null,
  title:$("publicTitle").value.trim(),
  description:$("publicDescription").value.trim()||null,
  ingredients:$("publicIngredients").value.trim()||null,
  instructions:$("publicInstructions").value.trim()||null,
  source_name:$("publicCreator").value.trim()||null,
  source_url:$("publicSource").value.trim(),
  status:"pending",
  category:$("publicCategory").value,
  cuisine:$("publicCuisine").value.trim()||null,
  difficulty:$("publicDifficulty").value||null,
  prep_minutes:optionalNumber("publicPrep"),
  cook_minutes:optionalNumber("publicCook"),
  servings:optionalNumber("publicServings"),
  tags:$("publicTags").value.split(",").map(x=>x.trim()).filter(Boolean),
  attribution_confirmed:$("publicAttribution").checked,
  submitter_name:$("publicName").value.trim(),
  submitter_email:$("publicEmail").value.trim()
 };
 const {error}=await supabase.from("recipe_submissions").insert(payload);
 button.disabled=false;button.textContent="Send recipe for review ↗";
 if(error){showMessage("We couldn't send your recipe just now. Please check your details and try again. ("+error.message+")","error");return;}
 form.reset();
 showMessage("Thank you! Your recipe has been sent for review. It will not appear on the site unless it is approved and added by the administrator.","success");
});
