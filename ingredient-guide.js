import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
const supabase=createClient("https://vullziifxwzesobbgxzj.supabase.co","sb_publishable_Zaw_XhuOqQ8LRCwH7b-E-w_e7yqn-IK");
const $=id=>document.getElementById(id);let entries=[];
function addText(parent,tag,text,cls){const el=document.createElement(tag);if(cls)el.className=cls;el.textContent=text;parent.append(el);return el;}
function render(){
 const query=$("ingredientSearch").value.trim().toLowerCase(),category=$("ingredientCategory").value;
 const rows=entries.filter(x=>(!category||x.category===category)&&(!query||[x.ingredient_name,x.category,x.description,x.flavor_profile,x.texture,x.common_uses,x.dietary_notes,x.storage_notes,...(x.substitutes||[]).flatMap(s=>[s.name,s.ratio,s.notes])].filter(Boolean).join(" ").toLowerCase().includes(query)));
 const list=$("ingredientResults");list.replaceChildren();$("guideCount").textContent=rows.length+" ingredient"+(rows.length===1?"":"s")+" found";
 if(!rows.length){addText(list,"div","No ingredients match that search yet. Try another name or check back as the guide grows.","guide-empty");return;}
 for(const x of rows){
  const card=document.createElement("article");card.className="guide-card";addText(card,"div",x.category||"Ingredient","guide-meta");addText(card,"h2",x.ingredient_name);
  if(x.description)addText(card,"p",x.description);
  for(const [heading,value] of [["Flavour profile",x.flavor_profile],["Texture",x.texture],["Common uses",x.common_uses],["Dietary notes",x.dietary_notes],["Storage",x.storage_notes]])if(value){addText(card,"h3",heading);addText(card,"p",value);}
  if(x.substitutes?.length){addText(card,"h3","Alternatives & substitutes");const ul=document.createElement("ul");for(const s of x.substitutes){const li=document.createElement("li");li.textContent=[s.name,s.ratio,s.notes].filter(Boolean).join(" — ");ul.append(li);}card.append(ul);}
  if(x.source_url){const link=document.createElement("a");link.href=x.source_url;link.target="_blank";link.rel="noopener noreferrer";link.textContent="View research source ↗";link.className="text-button";card.append(link);}
  list.append(card);
 }
}
async function init(){const {data,error}=await supabase.from("ingredient_entries").select("ingredient_name,category,description,flavor_profile,texture,common_uses,substitutes,dietary_notes,storage_notes,source_url").eq("status","approved").order("ingredient_name");
 if(error){$("ingredientResults").replaceChildren();addText($("ingredientResults"),"div","The Ingredient Guide could not load right now. Please try again later.","guide-empty");return;}
 entries=data||[];const categories=[...new Set(entries.map(x=>x.category).filter(Boolean))].sort();for(const c of categories){const o=document.createElement("option");o.value=c;o.textContent=c;$("ingredientCategory").append(o);}render();}
$("ingredientSearch").addEventListener("input",render);$("ingredientCategory").addEventListener("change",render);init();