(() => {
'use strict';
const $ = id => document.getElementById(id);
const CATEGORIES = ['Breakfast','Lunch','Dinner','Desserts','Snacks','Drinks','Baking','Appetizers','Sides','Sauces and Condiments','Other'];
const STORE = 'petalPlate.v2';
const API = 'https://script.google.com/macros/s/AKfycbxgSXekk3Z_Fh5YsxRHhgd-mn1lpMAS5Wv5p-gecV9pOlZTjdlMmHrdWseKdIbcu_i9/exec';
const TOKEN_KEY = 'petalPlate.adminToken';
const empty = () => ({recipes:[],saved:[],collections:[],plans:{},shopping:[],pantry:[],journal:[],recent:[]});
let data = load();
let adminToken = sessionStorage.getItem(TOKEN_KEY) || '';
let apiPending = null;
let currentView = 'discover';
let plannerOffset = 0;
let currentDetail = null;
let toastTimer;
function load(){try{const raw=localStorage.getItem(STORE);if(!raw)return empty();const d=JSON.parse(raw);return {...empty(),...d};}catch(e){console.warn('Petal & Plate data could not be read',e);return empty();}}
function save(){try{localStorage.setItem(STORE,JSON.stringify(data));window.dispatchEvent(new CustomEvent('petal:data-changed'));return true;}catch(e){notify('Could not save. Your browser storage may be full; export a backup.');return false;}}
function uid(){return 'pp-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function safeUrl(s){try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)?u.href:'';}catch{return '';}}
function notify(msg){const t=$('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2600);}
function emptyState(title,desc,action='new-recipe',label='Add your first recipe'){const button=action==='new-recipe'&&!adminToken?'':'<button class="button button-dark" data-action="'+action+'">'+esc(label)+'</button>';return '<div class="empty-state"><div class="empty-mark">✳</div><h3>'+esc(title)+'</h3><p>'+esc(desc)+'</p>'+button+'</div>';}
function minutes(r){return (Number(r.prep)||0)+(Number(r.cook)||0);}
function categoryOptions(){return CATEGORIES.map(c=>'<option>'+esc(c)+'</option>').join('');}
function init(){
  setupApiBridge();setAdminUI();
  $('adminLoginButton').addEventListener('click',()=>{location.href='admin-login.html';});
  $('welcomeAdminLogin').addEventListener('click',()=>{location.href='admin-login.html';});
  const adminLogoutButton=$('adminLogoutButton');
  if(adminLogoutButton)adminLogoutButton.addEventListener('click',()=>{adminToken='';sessionStorage.removeItem(TOKEN_KEY);setAdminUI();notify('You are logged out.');});
  $('adminLoginForm').addEventListener('submit',loginAdmin);
  // Install click handling before rendering anything, so a render error cannot disable controls.
  document.addEventListener('click',handleClick,true);
  // Close dialog controls directly as a reliable fallback to delegated click handling.
  document.querySelectorAll('dialog [data-close]').forEach(button=>button.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();const dialog=button.closest('dialog');if(dialog&&dialog.open)dialog.close();}));
  $('categoryFilter').insertAdjacentHTML('beforeend',categoryOptions());
  $('recipeCategory').innerHTML=categoryOptions();
  $('categoryStrip').innerHTML='<button class="category-chip active" data-category="">All recipes</button>'+CATEGORIES.map(c=>'<button class="category-chip" data-category="'+esc(c)+'">'+esc(c)+'</button>').join('');
  document.addEventListener('change',handleChange);
  renderAll();loadCloudRecipes();window.addEventListener('petal:published-recipe-added',loadPublishedRecipes);window.addEventListener('petal:published-recipe-updated',loadPublishedRecipes);
  $('searchInput').addEventListener('input',renderRecipes);if($('pantrySearch'))$('pantrySearch').addEventListener('input',renderPantry);
  ['categoryFilter','difficultyFilter','timeFilter','sortFilter','cuisineFilter','dietFilter'].forEach(id=>{const el=$(id);if(el)el.addEventListener('change',renderRecipes);});
  $('clearFilters').addEventListener('click',()=>{$('searchInput').value='';$('categoryFilter').value='';$('difficultyFilter').value='';$('timeFilter').value='';if($('cuisineFilter'))$('cuisineFilter').value='';if($('dietFilter'))$('dietFilter').value='';$('sortFilter').value='newest';document.querySelectorAll('.category-chip').forEach(x=>x.classList.toggle('active',!x.dataset.category));renderRecipes();});
  $('recipeForm').addEventListener('submit',submitRecipe);
  $('shoppingForm').addEventListener('submit',addShopping);
  $('pantryForm').addEventListener('submit',addPantry);
  $('backupFile').addEventListener('change',restoreBackup);
  $('prevWeek').addEventListener('click',()=>{plannerOffset--;renderPlanner();});
  $('nextWeek').addEventListener('click',()=>{plannerOffset++;renderPlanner();});
  const themeToggle=$('themeToggle');
  const applyTheme=theme=>{
    const dark=theme==='dark';
    document.documentElement.classList.toggle('dark-mode',dark);
    document.body.classList.toggle('dark-mode',dark);
    themeToggle.setAttribute('aria-pressed',String(dark));
    themeToggle.setAttribute('aria-label',dark?'Switch to light mode':'Switch to dark mode');
    themeToggle.title=dark?'Switch to light mode':'Switch to dark mode';
    const themeColor=document.querySelector('meta[name="theme-color"]');
    if(themeColor)themeColor.content=dark?'#211f1b':'#f7f4ed';
  };
  let savedTheme='light';
  try{savedTheme=localStorage.getItem('petalTheme')==='dark'?'dark':'light';}catch(e){}
  applyTheme(savedTheme);
  themeToggle.addEventListener('click',()=>{
    const next=document.documentElement.classList.contains('dark-mode')?'light':'dark';
    applyTheme(next);
    try{localStorage.setItem('petalTheme',next);}catch(e){notify('Your browser could not save the theme preference.');}
  });
  document.addEventListener('keydown',e=>{if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)){e.preventDefault();$('searchInput').focus();}if(e.key==='Escape')document.querySelectorAll('dialog[open]').forEach(d=>d.close());});
  if('serviceWorker' in navigator && location.protocol.startsWith('http'))navigator.serviceWorker.register('service-worker.js').catch(()=>{});
}
function warmApi(){
 // Wake the Apps Script web app while the administrator is opening the login dialog.
 const ping=new Image();
 ping.src=API+'?action=ping&_='+Date.now();
}
function setupApiBridge(){
 window.addEventListener('message',e=>{
  const p=apiPending;
  if(!p||!e.data||typeof e.data!=='object'||e.data.requestId!==p.requestId)return;
  apiPending=null;
  clearTimeout(p.timer);
  p.resolve(e.data);
 });
}
function apiPost(values){
 return new Promise((resolve,reject)=>{
  if(apiPending){reject(new Error('Please wait for the previous database request.'));return;}
  const requestId='pp-'+Date.now()+'-'+Math.random().toString(36).slice(2);
  const form=document.createElement('form');form.method='POST';form.action=API;form.target='apiFrame';form.style.display='none';
  Object.entries({...values,requestId}).forEach(([name,value])=>{const input=document.createElement('input');input.type='hidden';input.name=name;input.value=String(value??'');form.appendChild(input);});
  const timer=setTimeout(()=>{if(apiPending&&apiPending.requestId===requestId){apiPending=null;form.remove();reject(new Error('Database timed out. Please try again.'));}},30000);
  apiPending={resolve,reject,timer,requestId};
  document.body.appendChild(form);form.submit();form.remove();
 });
}
function loadCloudRecipes(){
 const callback='ppCallback'+Date.now()+Math.floor(Math.random()*10000),script=document.createElement('script');
 const timer=setTimeout(()=>{delete window[callback];script.remove();notify('Shared recipes could not load. Refresh and try again.');loadPublishedRecipes();},15000);
 window[callback]=result=>{clearTimeout(timer);delete window[callback];script.remove();if(result&&result.success&&Array.isArray(result.recipes)){data.recipes=result.recipes;renderAll();loadPublishedRecipes();}else{notify('The recipe database returned an error.');loadPublishedRecipes();}};
 script.onerror=()=>{clearTimeout(timer);delete window[callback];script.remove();console.warn('Legacy spreadsheet recipe feed could not load; trying published recipes.');loadPublishedRecipes();};
 script.src=API+'?callback='+callback+'&_='+Date.now();document.head.appendChild(script);
}
async function loadPublishedRecipes(){
 const key='sb_publishable_Zaw_XhuOqQ8LRCwH7b-E-w_e7yqn-IK';
 const url='https://vullziifxwzesobbgxzj.supabase.co/rest/v1/published_recipes?select=id,title,description,ingredients,steps,creator,source,category,cuisine,difficulty,prep,cook,servings,serving_size,tags,photo_url,published_at&order=published_at.desc';
 try{
  const response=await fetch(url,{method:'GET',headers:{apikey:key,Authorization:'Bearer '+key,Accept:'application/json'},cache:'no-store'});
  if(!response.ok)throw new Error('Recipe service returned HTTP '+response.status);
  const rows=await response.json();
  if(!Array.isArray(rows))throw new Error('Recipe service returned an unexpected response.');
  const additions=rows.map(r=>({id:'published-'+r.id,title:r.title,category:r.category||'Other',cuisine:r.cuisine||'',difficulty:r.difficulty||'',prep:r.prep||0,cook:r.cook||0,servings:r.servings||null,servingSize:r.serving_size||"",tags:r.tags||[],description:r.description||'',ingredients:Array.isArray(r.ingredients)?r.ingredients:[],steps:Array.isArray(r.steps)?r.steps:[],creator:r.creator||'',platform:'Community contributor',source:r.source||'',notes:'',diet:'',allergens:'',created:r.published_at?new Date(r.published_at).getTime():Date.now(),updated:r.published_at?new Date(r.published_at).getTime():Date.now(),photo:r.photo_url||'',cooked:0,history:[]}));
  // Merge legacy spreadsheet recipes and Supabase publications by normalized title.
  // Prefer the published Supabase record so a recipe copied into both sources appears once.
  const mergedByTitle=new Map();
  for(const recipe of data.recipes){
    const titleKey=String(recipe.title||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
    if(!titleKey)continue;
    if(!mergedByTitle.has(titleKey))mergedByTitle.set(titleKey,recipe);
  }
  for(const recipe of additions){
    const titleKey=String(recipe.title||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
    if(titleKey)mergedByTitle.set(titleKey,recipe);
  }
  data.recipes=[...mergedByTitle.values()];
  if($('cuisineFilter')){const cuisines=[...new Set(additions.map(x=>x.cuisine).filter(Boolean))].sort();$('cuisineFilter').innerHTML='<option value="">All cuisines</option>'+cuisines.map(x=>'<option>'+esc(x)+'</option>').join('');}
  renderAll();
  const requestedSlug=new URLSearchParams(location.search).get('slug');
  if(requestedSlug){
    const recipe=additions.find(item=>recipeSlug(item)===requestedSlug);
    document.body.classList.add('recipe-page');
    if(recipe){updateRecipeSEO(recipe);openDetail(recipe.id);}
    else{document.title='Recipe not found | Petal & Plate';notify('That recipe link could not be found. Please browse the recipe collection.');}
  }
  if(!additions.length&&!data.recipes.length)notify('No published recipes were returned. Please check the shared recipe spreadsheet.');
 }catch(error){
  console.error('Community recipes could not be loaded:',error);
  if(!data.recipes.length)notify('Recipes could not load. Please refresh in a moment.');
 }
}
function setAdminUI(){
 const isAdmin=typeof adminToken==='string'&&adminToken.trim().length>0;
 document.querySelectorAll('[data-admin-only]').forEach(el=>{el.hidden=!isAdmin;el.setAttribute('aria-hidden',String(!isAdmin));});
 $('adminLoginButton').hidden=isAdmin;const adminLogoutButton=$('adminLogoutButton');if(adminLogoutButton)adminLogoutButton.hidden=!isAdmin;
 const addButton=$('headerAddRecipeButton');if(addButton){addButton.hidden=!isAdmin;addButton.disabled=!isAdmin;}
 document.body.classList.toggle('admin-mode',isAdmin);
}
async function loginAdmin(e){
 e.preventDefault();
 const submit=e.currentTarget.querySelector('button[type="submit"]');
 const originalLabel=submit?submit.textContent:'Log in';
 if(submit){submit.disabled=true;submit.textContent='Signing in…';}
 $('adminLoginError').textContent='Connecting securely…';
 $('adminLoginForm').setAttribute('aria-busy','true');
 try{
  const result=await apiPost({action:'login',password:$('adminPassword').value});
  if(!result.success)throw new Error(result.error||'Incorrect password.');
  if(typeof result.token!=='string'||!result.token.trim())throw new Error('The database did not return an administrator session. Please try again.');
  adminToken=result.token;
  sessionStorage.setItem(TOKEN_KEY,adminToken);
  $('adminPassword').value='';
  $('adminLoginError').textContent='';
  $('adminDialog').close();
  setAdminUI();
  notify('Hi Admin! You are signed in.');
 }catch(err){
  $('adminLoginError').textContent=err.message||'Could not log in. Please try again.';
 }finally{
  if(submit){submit.disabled=false;submit.textContent=originalLabel;}
  $('adminLoginForm').removeAttribute('aria-busy');
 }
}
async function saveCloudRecipe(recipe){
 const result=await apiPost({action:'save',token:adminToken,recipe:JSON.stringify(recipe)});
 if(!result.success){if((result.error||'').toLowerCase().includes('session')){adminToken='';sessionStorage.removeItem(TOKEN_KEY);setAdminUI();}throw new Error(result.error||'Recipe could not be saved.');}
}
function handleClick(e){
 const nav=e.target.closest('[data-view]');if(nav){if(nav.dataset.view==='admin'){location.href='admin-login.html';return;}showView(nav.dataset.view);return;}
 const action=e.target.closest('[data-action]');if(action){runAction(action.dataset.action,action);return;}
 const cat=e.target.closest('[data-category]');if(cat){$('categoryFilter').value=cat.dataset.category;document.querySelectorAll('.category-chip').forEach(x=>x.classList.toggle('active',x===cat));renderRecipes();return;}
 const close=e.target.closest('[data-close]');if(close){close.closest('dialog').close();return;}
 const open=e.target.closest('[data-open-recipe]');if(open){openDetail(open.dataset.openRecipe);return;}
 const share=e.target.closest('[data-share]');if(share){shareRecipe(share.dataset.recipe,share.dataset.share);return;}
 const fav=e.target.closest('[data-fav]');if(fav){toggleFavorite(fav.dataset.fav);return;}
 const shoppingEdit=e.target.closest('[data-edit-shopping]');if(shoppingEdit){editShoppingItem(shoppingEdit.dataset.editShopping);return;}
 const del=e.target.closest('[data-delete-recipe]');if(del){deleteRecipe(del.dataset.deleteRecipe);return;}
 const edit=e.target.closest('[data-edit-recipe]');if(edit){editRecipe(edit.dataset.editRecipe);return;}
 const add=e.target.closest('[data-add-plan]');if(add){addPlanMeal(add.dataset.addPlan,add.dataset.slot);return;}
 const rm=e.target.closest('[data-remove-plan]');if(rm){delete data.plans[rm.dataset.removePlan];save();renderPlanner();return;}
 const shop=e.target.closest('[data-shop-recipe]');if(shop){addRecipeIngredientsToShopping(shop.dataset.shopRecipe);return;}
 const cook=e.target.closest('[data-cook-recipe]');if(cook){cookingMode(cook.dataset.cookRecipe);return;}
 const jdel=e.target.closest('[data-delete-journal]');if(jdel){data.journal=data.journal.filter(x=>x.id!==jdel.dataset.deleteJournal);save();renderJournal();return;}
 const cdel=e.target.closest('[data-delete-collection]');if(cdel){if(confirm('Delete this collection? Recipes themselves will not be deleted.')){data.collections=data.collections.filter(x=>x.id!==cdel.dataset.deleteCollection);save();renderCollections();}return;}
 const cadd=e.target.closest('[data-collection-add]');if(cadd){addRecipeToCollection(cadd.dataset.collectionAdd);return;}
}
function handleChange(e){
 if(e.target.matches('[data-shopping-check]')){const item=data.shopping.find(x=>x.id===e.target.dataset.shoppingCheck);if(item){item.done=e.target.checked;save();renderShopping();}}
 if(e.target.matches('[data-pantry-delete]')){data.pantry=data.pantry.filter(x=>x.id!==e.target.dataset.pantryDelete);save();renderPantry();}
 if(e.target.matches('[data-plan-select]')){const key=e.target.dataset.planSelect,val=e.target.value;if(val){data.plans[key]=val;}else{delete data.plans[key];}save();renderPlanner();}
 if(e.target.matches('[data-collection-select]')){const recipe=data.recipes.find(r=>r.id===currentDetail);if(recipe){const cid=e.target.value;if(cid&&!data.collections.find(c=>c.id===cid).recipeIds.includes(recipe.id))data.collections.find(c=>c.id===cid).recipeIds.push(recipe.id);save();notify('Collection updated');}}
}
function showView(name){currentView=name;document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id==='view-'+name));document.querySelectorAll('.nav-link').forEach(v=>v.classList.toggle('active',v.dataset.view===name));$('hero').style.display=name==='discover'?'grid':'none';if(name==='discover')renderRecipes();if(name==='saved')renderSaved();if(name==='collections')renderCollections();if(name==='planner')renderPlanner();if(name==='shopping')renderShopping();if(name==='pantry')renderPantry();if(name==='journal')renderJournal();window.scrollTo({top:0,behavior:'smooth'});}
function renderAll(){renderRecipes();renderSaved();renderCollections();renderPlanner();renderShopping();renderPantry();renderJournal();}
function matches(r){
 const q=$('searchInput').value.trim().toLowerCase(),cat=$('categoryFilter').value,diff=$('difficultyFilter').value,time=Number($('timeFilter').value),cuisine=$('cuisineFilter')?.value||'',diet=$('dietFilter')?.value||'';
 const hay=[r.title,r.description,r.cuisine,r.creator,r.source,r.platform,...(r.tags||[]),...(r.ingredients||[])].join(' ').toLowerCase();
 const tagText=(r.tags||[]).join(' ').toLowerCase();
 return (!q||hay.includes(q))&&(!cat||r.category===cat)&&(!diff||r.difficulty===diff)&&(!time||!minutes(r)||minutes(r)<=time)&&(!cuisine||r.cuisine===cuisine)&&(!diet||tagText.includes(diet.toLowerCase()));
}
function renderRecipes(){let list=data.recipes.filter(matches);const sort=$('sortFilter').value;list.sort((a,b)=>sort==='az'?a.title.localeCompare(b.title):sort==='updated'?(b.updated||0)-(a.updated||0):sort==='rating'?(b.rating||0)-(a.rating||0):sort==='cooked'?(b.cooked||0)-(a.cooked||0):(b.created||0)-(a.created||0));$('recipeCount').textContent=list.length;$('recipeGrid').innerHTML=list.length?list.map(recipeCard).join(''):emptyState(data.recipes.length?'No recipes match those filters':'Your recipe garden is waiting to bloom.','Add a recipe you love, or save an idea from a creator you follow. Nothing has been pre-filled here — this collection belongs to you.');}
function recipeCard(r){const publishedId=String(r.id).startsWith('published-')?String(r.id).slice(10):'';return '<article class="recipe-card"><div class="recipe-photo" '+(r.photo?'style="background-image:url('+esc(r.photo)+')"':'')+'>'+(r.photo?'':'<span class="photo-empty">✳</span>')+'</div><div class="recipe-card-body"><p class="eyebrow">'+esc(r.category)+(r.cuisine?' · '+esc(r.cuisine):'')+'</p><h3>'+esc(r.title)+'</h3><p>'+esc(r.description||'A recipe kept in your personal collection.')+'</p><div class="card-meta"><span>◷ '+(minutes(r)?minutes(r)+' min':'Time not set')+'</span><span>'+esc(r.difficulty||'Difficulty not set')+'</span>'+(r.rating?' <span>★ '+r.rating+'/5</span>':'')+'</div><div class="card-actions">'+(publishedId?'<button type="button" data-home-edit-recipe="'+esc(publishedId)+'" data-home-admin-only hidden>Edit recipe</button>':'')+(publishedId&&!isAlcoholRecipe(r)?'<a class="text-button" href="'+esc(recipeShareUrl(r))+'">Individual page ↗</a>':'')+'<button data-open-recipe="'+r.id+'">View recipe →</button><button class="heart" aria-label="Toggle favourite" data-fav="'+r.id+'">'+(data.saved.includes(r.id)?'♥':'♡')+'</button></div></div></article>';}
function renderSaved(){const list=data.recipes.filter(r=>data.saved.includes(r.id));$('savedGrid').innerHTML=list.length?list.map(recipeCard).join(''):emptyState('Keep the good ones close.','Tap the heart on any recipe to save it here.');}
function isAlcoholRecipe(recipe){return /\b(gin|vodka|rum|tequila|mezcal|liqueur|prosecco|wine|beer|whisky|whiskey|bourbon|brandy|vermouth)\b/i.test((recipe.ingredients||[]).join(' '));}
function shareRecipe(id,kind){
 const recipe=data.recipes.find(item=>item.id===id);if(!recipe)return;if(isAlcoholRecipe(recipe)){notify('Sharing is not available for this recipe.');return;}
 const url=recipeShareUrl(recipe),text=recipe.title+' — Petal & Plate';
 if(kind==='copy'){if(navigator.clipboard?.writeText){navigator.clipboard.writeText(url).then(()=>notify('Recipe link copied!')).catch(()=>notify('Copy was unavailable in this browser.'));}else notify('Copy is unavailable in this browser.');return;}
 const target=kind==='whatsapp'?'https://wa.me/?text='+encodeURIComponent(text+' '+url):'https://www.pinterest.com/pin/create/button/?url='+encodeURIComponent(url)+'&description='+encodeURIComponent(text)+'&media='+encodeURIComponent(recipe.photo||'');
 window.open(target,'_blank','noopener,noreferrer');
}
function toggleFavorite(id){data.saved=data.saved.includes(id)?data.saved.filter(x=>x!==id):[...data.saved,id];save();renderRecipes();renderSaved();if(currentDetail===id){const b=$('detailContent').querySelector('[data-fav]');if(b)b.textContent=data.saved.includes(id)?'♥ Saved':'♡ Save';}}
function compressPhoto(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(new Error('Could not read that image.'));reader.onload=()=>{const img=new Image();img.onerror=()=>reject(new Error('That image could not be opened.'));img.onload=()=>{try{let width=img.naturalWidth,height=img.naturalHeight;const maxSide=900;if(width>maxSide||height>maxSide){const scale=maxSide/Math.max(width,height);width=Math.round(width*scale);height=Math.round(height*scale);}const canvas=document.createElement('canvas');for(let attempt=0;attempt<5;attempt++){canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,width,height);ctx.drawImage(img,0,0,width,height);const quality=[0.72,0.62,0.52,0.42,0.32][attempt];const result=canvas.toDataURL('image/jpeg',quality);if(result.length<36000){resolve(result);return;}width=Math.max(280,Math.round(width*0.82));height=Math.max(280,Math.round(height*0.82));}reject(new Error('That photo is too detailed to store. Try a smaller image.'));}catch(err){reject(err);}};img.src=reader.result;};reader.readAsDataURL(file);});}
async function submitRecipe(e){e.preventDefault();if(!adminToken){notify('Please log in as the administrator first.');$('recipeDialog').close();$('adminDialog').showModal();return;}const id=$('recipeId').value,old=data.recipes.find(r=>r.id===id);const file=$('recipePhoto').files[0];const base={id:id||uid(),title:$('recipeTitle').value.trim(),category:$('recipeCategory').value,cuisine:$('recipeCuisine').value.trim(),difficulty:$('recipeDifficulty').value,rating:Number($('recipeRating').value)||null,prep:Number($('recipePrep').value)||0,cook:Number($('recipeCook').value)||0,servings:Number($('recipeServings').value)||null,tags:$('recipeTags').value.split(',').map(x=>x.trim()).filter(Boolean),description:$('recipeDescription').value.trim(),ingredients:$('recipeIngredients').value.split('\n').map(x=>x.trim()).filter(Boolean),steps:$('recipeSteps').value.split('\n').map(x=>x.trim()).filter(Boolean),creator:$('recipeCreator').value.trim(),platform:$('recipePlatform').value,source:safeUrl($('recipeSource').value),notes:$('recipeNotes').value.trim(),diet:$('recipeDiet').value.trim(),allergens:$('recipeAllergens').value.trim(),created:old?.created||Date.now(),updated:Date.now(),photo:old?.photo||'',cooked:old?.cooked||0,history:old?.history||[]};if(!base.title||!base.ingredients.length||!base.steps.length){notify('Please add a title, ingredients and instructions.');return;}const commit=async photo=>{base.photo=photo||base.photo;if(old)base.history=[...(old.history||[]),{at:old.updated||Date.now(),title:old.title,notes:old.notes,steps:old.steps}].slice(-10);try{await saveCloudRecipe(base);if(old)data.recipes=data.recipes.map(r=>r.id===id?base:r);else data.recipes.unshift(base);save();$('recipeDialog').close();$('recipeForm').reset();$('recipeId').value='';notify(old?'Recipe updated':'Recipe saved to the shared collection');renderRecipes();openDetail(base.id);}catch(err){notify(err.message||'Could not save the recipe.');}};if(file){if(file.size>8000000){notify('Choose an image under 8 MB.');return;}compressPhoto(file).then(photo=>commit(photo)).catch(err=>notify(err.message||'Could not prepare that image.'));}else commit(base.photo);}
function editRecipe(id){if($('detailDialog').open)$('detailDialog').close();const r=data.recipes.find(x=>x.id===id);if(!r)return;$('recipeId').value=id;$('recipeDialogTitle').textContent='Edit recipe';$('recipeTitle').value=r.title;$('recipeCategory').value=r.category;$('recipeCuisine').value=r.cuisine||'';$('recipeDifficulty').value=r.difficulty||'';$('recipeRating').value=r.rating||'';$('recipePrep').value=r.prep||'';$('recipeCook').value=r.cook||'';$('recipeServings').value=r.servings||'';$('recipeTags').value=(r.tags||[]).join(', ');$('recipeDescription').value=r.description||'';$('recipeIngredients').value=(r.ingredients||[]).join('\n');$('recipeSteps').value=(r.steps||[]).join('\n');$('recipeCreator').value=r.creator||'';$('recipePlatform').value=r.platform||'';$('recipeSource').value=r.source||'';$('recipeNotes').value=r.notes||'';$('recipeDiet').value=r.diet||'';$('recipeAllergens').value=r.allergens||'';$('recipePhoto').value='';$('recipeDialog').showModal();}
async function deleteRecipe(id){const r=data.recipes.find(x=>x.id===id);if(!adminToken){notify('Administrator login required.');return;}if(!r||!confirm('Delete “'+r.title+'” from the shared collection? This cannot be undone unless you have a backup.'))return;try{const result=await apiPost({action:'delete',token:adminToken,id});if(!result.success)throw new Error(result.error||'Could not delete recipe.');}catch(err){notify(err.message||'Could not delete recipe.');return;}data.recipes=data.recipes.filter(x=>x.id!==id);data.saved=data.saved.filter(x=>x!==id);Object.keys(data.plans).forEach(k=>{if(data.plans[k]===id)delete data.plans[k];});data.collections.forEach(c=>c.recipeIds=c.recipeIds.filter(x=>x!==id));save();$('detailDialog').close();renderAll();notify('Recipe deleted');}
function recipeSlug(r){const raw=String(r.title||'recipe').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,72);const uuid=String(r.id||'').replace(/^published-/,'');return raw+'--'+uuid.slice(0,8);}
const STATIC_RECIPE_IDS=new Set(["55d9ce4d-45ad-4aa3-ada8-1dee59222146","d3a858b9-5dcb-463f-b4e2-7154eb62d80c","f138ba1d-e9d2-4f8e-b699-faf3a5d59477","a62cfd50-69f2-4b6c-8b58-57c246e0fff4","96c65e93-4ca8-48a2-9f73-49efc9de43d6","b0d5ae98-8c00-46f0-9c4e-26085c358f73","740d2f84-d947-4ae6-970e-83f942c2f67b","b2330306-2d2e-4d3a-9ab3-eabbe0ff9113","f55829ea-64b0-4bc5-922e-7f86ce4a57a5","46f847a2-1a15-4d09-aa34-750678722610","ac58197a-d0dd-42cc-a41d-b4f7c0fc288a","379208ce-c5b9-496a-bee2-70b7cfa70852","6dc14303-94d8-41d0-b2b8-5d367477aaa0"]);
function recipeShareUrl(r){if(!String(r.id).startsWith('published-'))return new URL('/petal-and-plate/',location.origin).href;const uuid=String(r.id).slice(10);if(STATIC_RECIPE_IDS.has(uuid))return new URL('/petal-and-plate/recipes/'+recipeSlug(r)+'/',location.origin).href;const url=new URL('/petal-and-plate/recipe.html',location.origin);url.searchParams.set('slug',recipeSlug(r));return url.href;}
function updateRecipeSEO(r){
 const pageUrl=recipeShareUrl(r),title=r.title+' | Petal & Plate',description=(r.description||'Discover '+r.title+' on Petal & Plate.').slice(0,300);
 document.title=title;
 const setMeta=(selector,attr,value)=>{let node=document.head.querySelector(selector);if(!node){node=document.createElement('meta');if(selector.includes('property='))node.setAttribute('property',selector.match(/property="([^"]+)/)[1]);else node.setAttribute('name',selector.match(/name="([^"]+)/)[1]);document.head.appendChild(node);}node.setAttribute(attr,value);};
 setMeta('meta[name="description"]','content',description);setMeta('meta[property="og:title"]','content',title);setMeta('meta[property="og:description"]','content',description);setMeta('meta[property="og:url"]','content',pageUrl);setMeta('meta[property="og:type"]','content','article');if(r.photo)setMeta('meta[property="og:image"]','content',r.photo);
 let canonical=document.querySelector('link[rel="canonical"]');if(!canonical){canonical=document.createElement('link');canonical.rel='canonical';document.head.appendChild(canonical);}canonical.href=pageUrl;
 const iso=n=>'PT'+Math.max(0,Number(n)||0)+'M';
 const schema={'@context':'https://schema.org','@type':'Recipe',name:r.title,description,image:r.photo?[r.photo]:undefined,author:r.creator?{'@type':'Person',name:r.creator}:undefined,recipeCuisine:r.cuisine||undefined,recipeCategory:r.category||undefined,prepTime:iso(r.prep),cookTime:iso(r.cook),totalTime:iso(minutes(r)),recipeYield:r.servings?String(r.servings):undefined,recipeIngredient:r.ingredients||[],recipeInstructions:(r.steps||[]).map((step,index)=>({'@type':'HowToStep',position:index+1,text:step})),url:pageUrl};
 let script=document.getElementById('recipe-jsonld');if(!script){script=document.createElement('script');script.type='application/ld+json';script.id='recipe-jsonld';document.head.appendChild(script);}script.textContent=JSON.stringify(schema);
}
function openDetail(id){
 const r=data.recipes.find(x=>x.id===id);if(!r)return;
 currentDetail=id;data.recent=[id,...data.recent.filter(x=>x!==id)].slice(0,20);save();
 const photo=r.photo?'<div class="recipe-detail-hero" style="background-image:url(\''+esc(r.photo)+'\')"></div>':'<div class="recipe-detail-hero recipe-detail-no-photo"><span>✳</span></div>';
 const total=minutes(r);
 const tags=(r.tags||[]).filter(Boolean);
 const ingredients=(r.ingredients||[]).map((x,i)=>'<label class="recipe-ingredient"><input type="checkbox"><span>'+esc(x)+'</span></label>').join('');
 const steps=(r.steps||[]).map((x,i)=>'<li class="recipe-step"><span class="recipe-step-number">'+String(i+1).padStart(2,'0')+'</span><p>'+esc(x)+'</p></li>').join('');
 const section=(id,title,subtitle,body,open=false)=>'<details class="recipe-accordion" '+(open?'open':'')+'><summary><span><strong>'+title+'</strong><small>'+subtitle+'</small></span><span class="recipe-accordion-mark" aria-hidden="true">＋</span></summary><div class="recipe-accordion-body">'+body+'</div></details>';
 const creator=(r.creator||r.platform||r.source)?'<div class="recipe-source-line"><span>RECIPE CREDIT</span><p>'+esc(r.creator||'Creator not specified')+(r.platform?' · '+esc(r.platform):'')+(r.source?' · <a href="'+esc(r.source)+'" target="_blank" rel="noopener">View original source ↗</a>':'')+'</p></div>':'';
 const meta=[r.cuisine?'Cuisine: '+esc(r.cuisine):'',r.rating?'Rating: '+esc(r.rating)+'/5':'',r.difficulty?'Difficulty: '+esc(r.difficulty):''].filter(Boolean).join(' · ');
 const notes=r.notes?section('notes','Kitchen notes','Extra tips and notes','<p class="recipe-detail-copy">'+esc(r.notes)+'</p>'):'';
 const diet=r.diet?section('diet','Dietary information','Dietary labels','<p class="recipe-detail-copy">'+esc(r.diet)+'</p>'):'';
 const allergens=r.allergens?section('allergens','Allergen information','Please review before serving','<p class="recipe-detail-copy">'+esc(r.allergens)+'</p>'):'';
 const extra=meta||tags.length?section('details','Recipe details','Cuisine, rating and tags','<div class="recipe-detail-copy">'+(meta?'<p>'+meta+'</p>':'')+(tags.length?'<div class="recipe-detail-tags">'+tags.map(t=>'<span>'+esc(t)+'</span>').join('')+'</div>':'')+'</div>'):'';
 $('detailContent').innerHTML='<div class="recipe-detail">'+photo+'<div class="recipe-detail-heading"><p class="eyebrow">'+esc(r.category||'Recipe')+'</p><h2 class="detail-title">'+esc(r.title)+'</h2><p class="detail-description">'+esc(r.description||'A lovely recipe to add to your collection.')+'</p><div class="recipe-detail-stats">'+(r.prep?'<span><small>PREP</small><strong>'+esc(r.prep)+' min</strong></span>':'')+(r.cook?'<span><small>COOK</small><strong>'+esc(r.cook)+' min</strong></span>':'')+(total?'<span><small>TOTAL</small><strong>'+total+' min</strong></span>':'')+(r.servings?'<span><small>SERVES</small><strong>'+esc(r.servings)+'</strong></span>':'')+(r.servingSize?'<span><small>SERVING SIZE</small><strong>'+esc(r.servingSize)+'</strong></span>':'')+(r.difficulty?'<span><small>LEVEL</small><strong>'+esc(r.difficulty)+'</strong></span>':'')+'</div></div><div class="recipe-detail-sections">'+section('ingredients','Ingredients',(r.ingredients||[]).length+' items','<div class="recipe-ingredients-list">'+(ingredients||'<p class="recipe-detail-copy">No ingredients have been added.</p>')+'</div>',true)+section('method','Method',(r.steps||[]).length+' steps','<ol class="recipe-method-list">'+(steps||'<li class="recipe-detail-copy">No instructions have been added.</li>')+'</ol>',true)+notes+diet+allergens+extra+'</div>'+creator+'<div class="detail-tools"><button data-fav="'+r.id+'">'+(data.saved.includes(r.id)?'♥ Saved':'♡ Save recipe')+'</button><button data-edit-recipe="'+r.id+'">Edit</button><button data-delete-recipe="'+r.id+'">Delete</button><button data-shop-recipe="'+r.id+'">Add ingredients to list</button><button data-cook-recipe="'+r.id+'">Cooking mode</button><button data-action="print-recipe">Print</button><button data-collection-add="'+r.id+'">Add to collection</button></div><div class="recipe-share" aria-label="Share this recipe"'+(isAlcoholRecipe(r)?' hidden':'')+'><span>SHARE THIS RECIPE</span><button type="button" data-share="whatsapp" data-recipe="'+r.id+'">WhatsApp</button><button type="button" data-share="pinterest" data-recipe="'+r.id+'">Pinterest</button><button type="button" data-share="copy" data-recipe="'+r.id+'">Copy link</button></div></div>';
 $('detailDialog').showModal();
}
function renderCollections(){$('collectionGrid').innerHTML=data.collections.length?data.collections.map(c=>'<article class="collection-card"><p class="eyebrow">PERSONAL COLLECTION · '+c.recipeIds.length+' RECIPES</p><h3>'+esc(c.name)+'</h3><p>'+esc(c.description||'A little gathering of recipes.')+'</p><button class="text-button" data-action="view-collection" data-id="'+c.id+'">View collection →</button><button class="text-button" data-delete-collection="'+c.id+'">Delete</button></article>').join(''):emptyState('A collection of your own.','Create a collection to group recipes by season, occasion, mood or anything you like.','new-collection','Create a collection');}
function addCollection(){generic('New collection','Gather recipes together','<form class="generic-form" id="collectionCreate"><input id="collectionName" required placeholder="Collection name"><textarea id="collectionDesc" placeholder="A short description (optional)"></textarea><button class="button button-dark">Create collection</button></form>');$('collectionCreate').onsubmit=e=>{e.preventDefault();data.collections.push({id:uid(),name:$('collectionName').value.trim(),description:$('collectionDesc').value.trim(),recipeIds:[]});save();$('genericDialog').close();renderCollections();notify('Collection created');};}
function addRecipeToCollection(recipeId){if($('detailDialog').open)$('detailDialog').close();if(!data.collections.length){notify('Create a collection first.');return;}generic('Add to collection','Choose where it belongs','<div class="generic-form">'+data.collections.map(c=>'<button class="button button-outline" data-pick-collection="'+c.id+'">'+esc(c.name)+'</button>').join('')+'</div>');document.querySelectorAll('[data-pick-collection]').forEach(b=>b.onclick=()=>{const c=data.collections.find(x=>x.id===b.dataset.pickCollection);if(!c.recipeIds.includes(recipeId))c.recipeIds.push(recipeId);save();$('genericDialog').close();notify('Added to '+c.name);});}
function renderPlanner(){const base=new Date();base.setDate(base.getDate()-((base.getDay()+6)%7)+plannerOffset*7);const end=new Date(base);end.setDate(base.getDate()+6);$('weekLabel').textContent=base.toLocaleDateString(undefined,{month:'short',day:'numeric'})+' — '+end.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});const slots=['Breakfast','Lunch','Dinner','Snack'];let out='';for(let i=0;i<7;i++){const day=new Date(base);day.setDate(base.getDate()+i);const key=day.toISOString().slice(0,10);out+='<article class="planner-day '+(key===new Date().toISOString().slice(0,10)?'today':'')+'"><h3>'+day.toLocaleDateString(undefined,{weekday:'short'})+'</h3><p class="day-date">'+day.toLocaleDateString(undefined,{month:'short',day:'numeric'})+'</p>'+slots.map(s=>{const k=key+'|'+s;const chosen=data.plans[k]||'';return '<div class="meal-slot"><label>'+s+'</label><select data-plan-select="'+k+'"><option value="">＋ Add a recipe</option>'+data.recipes.map(r=>'<option value="'+r.id+'" '+(chosen===r.id?'selected':'')+'>'+esc(r.title)+'</option>').join('')+'</select></div>';}).join('')+'</article>';}$('plannerGrid').innerHTML=out;}
function addPlanMeal(){showView('planner');notify('Choose a recipe from a day and meal slot.');}
function renderShopping(){const groups={};data.shopping.forEach(x=>(groups[x.category||'Other']??=[]).push(x));$('shoppingList').innerHTML=Object.keys(groups).length?Object.entries(groups).map(([name,items])=>'<section class="shopping-group"><h3>'+esc(name)+'</h3>'+items.map(x=>'<label class="shopping-item '+(x.done?'done':'')+'"><input type="checkbox" data-shopping-check="'+x.id+'" '+(x.done?'checked':'')+'><span>'+esc(x.name)+'</span><small class="qty">'+esc(x.qty||'')+'</small><button type="button" data-edit-shopping="'+x.id+'" aria-label="Edit item">Edit</button><button type="button" data-remove-shopping="'+x.id+'" aria-label="Remove item">×</button></label>').join('')+'</section>').join(''):'<div class="empty-state"><div class="empty-mark">✳</div><h3>Your list is a blank page.</h3><p>Add an item above, or send ingredients over from one of your saved recipes.</p></div>';}
function addShopping(e){e.preventDefault();data.shopping.push({id:uid(),name:$('shoppingName').value.trim(),category:$('shoppingCategory').value,qty:$('shoppingQty').value.trim(),done:false});save();e.target.reset();renderShopping();}
function editShoppingItem(id){const item=data.shopping.find(x=>x.id===id);if(!item)return;const name=prompt('Edit shopping item',item.name);if(name===null)return;const clean=name.trim();if(!clean){notify('Item name cannot be empty.');return;}item.name=clean;const qty=prompt('Update quantity (optional)',item.qty||'');if(qty!==null)item.qty=qty.trim();save();renderShopping();notify('Shopping item updated');}
function addRecipeIngredientsToShopping(id){const r=data.recipes.find(x=>x.id===id);if(!r)return;r.ingredients.forEach(name=>data.shopping.push({id:uid(),name,category:'Other',qty:'',done:false,source:r.title}));save();renderShopping();notify('Ingredients added to your shopping list');}
function renderPantry(){const query=($('pantrySearch')?.value||'').trim().toLowerCase();const now=new Date();const soon=new Date();soon.setDate(now.getDate()+5);const exp=data.pantry.filter(x=>x.expiry&&new Date(x.expiry)<=soon);$('pantryAlerts').innerHTML=exp.length?'Use soon: '+exp.map(x=>esc(x.name)).join(', '):'';const visible=data.pantry.filter(x=>!query||[x.name,x.qty].join(' ').toLowerCase().includes(query));$('pantryList').innerHTML=visible.length?visible.map(x=>'<div class="simple-row"><strong>'+esc(x.name)+'</strong><small>'+esc(x.qty||'Quantity not set')+(x.expiry?' · Best before '+esc(x.expiry):'')+'</small><button data-pantry-delete="'+x.id+'">Remove</button></div>').join(''):emptyState(data.pantry.length?'No pantry items match your search.':'A fresh start for your pantry.','Add ingredients you already have and keep an eye on dates.');}
function addPantry(e){e.preventDefault();data.pantry.push({id:uid(),name:$('pantryName').value.trim(),qty:$('pantryQty').value.trim(),expiry:$('pantryExpiry').value});save();e.target.reset();renderPantry();}
function renderJournal(){const cooked=data.journal.length;$('journalSummary').innerHTML='<div class="summary-stat"><strong>'+cooked+'</strong><span>Journal entries</span></div><div class="summary-stat"><strong>'+data.recipes.length+'</strong><span>Recipes collected</span></div>'; $('journalList').innerHTML=data.journal.length?[...data.journal].sort((a,b)=>b.date.localeCompare(a.date)).map(x=>'<article class="journal-entry"><p class="eyebrow">'+esc(x.date)+'</p><h3>'+esc(x.recipe)+'</h3><p>'+esc(x.notes)+'</p><button class="text-button" data-delete-journal="'+x.id+'">Delete entry</button></article>').join(''):emptyState('Little notes, lovely memories.','Record what you cooked, what you changed, and what you would do next time.','new-entry','Write your first entry');}
function addJournal(){generic('Cooking journal','A note from your kitchen','<form class="generic-form" id="journalForm"><input id="journalDate" type="date" value="'+new Date().toISOString().slice(0,10)+'" required><select id="journalRecipe">'+data.recipes.map(r=>'<option>'+esc(r.title)+'</option>').join('')+'</select><textarea id="journalNotes" required placeholder="What went well? What did you change?"></textarea><button class="button button-dark">Save journal entry</button></form>');$('journalForm').onsubmit=e=>{e.preventDefault();data.journal.push({id:uid(),date:$('journalDate').value,recipe:$('journalRecipe').value,notes:$('journalNotes').value});const r=data.recipes.find(x=>x.title===$('journalRecipe').value);if(r)r.cooked=(r.cooked||0)+1;save();$('genericDialog').close();renderJournal();notify('Journal entry saved');};}
function generic(eyebrow,title,html){$('genericEyebrow').textContent=eyebrow;$('genericTitle').textContent=title;$('genericContent').innerHTML=html;$('genericDialog').showModal();}
function cookingMode(id){const r=data.recipes.find(x=>x.id===id);if(!r)return;const steps=Array.isArray(r.steps)?r.steps:[];if(!steps.length){notify('This recipe has no instructions yet.');return;}let step=0;const draw=()=>{generic('Cooking mode','Step '+(step+1)+' of '+steps.length,'<div class="generic-form"><p style="font:26px var(--serif);line-height:1.5">'+esc(steps[step])+'</p><div class="inline-actions"><button class="button button-outline" id="cookPrev" '+(step===0?'disabled':'')+'>← Previous</button><button class="button button-dark" id="cookNext">'+(step===steps.length-1?'Finish':'Next step →')+'</button></div><div style="height:4px;background:var(--line)"><div style="height:4px;background:var(--rose);width:'+((step+1)/steps.length*100)+'%"></div></div></div>');$('cookPrev').onclick=()=>{step=Math.max(0,step-1);draw();};$('cookNext').onclick=()=>{if(step<steps.length-1){step++;draw();}else{$('genericDialog').close();notify('Happy cooking!');}};};draw();}
function exportData(){const blob=new Blob([JSON.stringify({format:'petal-and-plate-backup',version:2,exportedAt:new Date().toISOString(),data},null,2)],{type:'application/json'});download(blob,'petal-and-plate-backup-'+new Date().toISOString().slice(0,10)+'.json');}
function restoreBackup(e){const f=e.target.files[0];if(!f)return;const reader=new FileReader();reader.onload=()=>{try{const parsed=JSON.parse(reader.result);const incoming=parsed.data||parsed;if(!Array.isArray(incoming.recipes)||!confirm('Restore this backup? It will replace the data currently stored in this browser. Export your current data first if you want to keep it.'))return;data={...empty(),...incoming};save();renderAll();notify('Backup restored');}catch{notify('That backup file could not be read.');}e.target.value='';};reader.readAsText(f);}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);}
function printRecipe(){window.print();}
function runAction(action,el){switch(action){case'new-recipe':if(!adminToken){notify('Please log in as the administrator to add recipes.');$('adminDialog').showModal();break;}$('recipeId').value='';$('recipeForm').reset();$('recipeDialogTitle').textContent='Add a recipe';$('recipeDialog').showModal();break;case'surprise':if(!data.recipes.length){notify('Add a recipe first — your collection is empty.');break;}openDetail(data.recipes[Math.floor(Math.random()*data.recipes.length)].id);break;case'export':exportData();break;case'import':$('backupFile').click();break;case'new-collection':addCollection();break;case'new-entry':if(!data.recipes.length){notify('Add a recipe before writing a cooking entry.');break;}addJournal();break;case'plan-to-shopping':Object.entries(data.plans).forEach(([k,id])=>{const r=data.recipes.find(x=>x.id===id);if(r)r.ingredients.forEach(name=>data.shopping.push({id:uid(),name,category:'Other',qty:'',done:false,source:r.title}));});save();showView('shopping');notify('Planned recipe ingredients added');break;case'print-shopping':window.print();break;case'clear-completed':data.shopping=data.shopping.filter(x=>!x.done);save();renderShopping();break;case'about-storage':generic('Your data, your choice','How your recipe garden is stored','<p class="muted">Shared recipes are loaded from the Petal & Plate Google Sheets database. Personal lists and preferences are kept in this browser. Administrator access is required to change the shared recipe collection.</p>');break;case'print-recipe':printRecipe();break;case'view-collection':viewCollection(el.dataset.id);break;}}
function viewCollection(id){const c=data.collections.find(x=>x.id===id);if(!c)return;const list=data.recipes.filter(r=>c.recipeIds.includes(r.id));generic('Personal collection',c.name,list.length?'<div class="recipe-grid">'+list.map(recipeCard).join('')+'</div>': '<p class="muted">This collection is empty. Open a recipe and choose “Add to collection”.</p>');}
function restoreShoppingRemove(e){const b=e.target.closest('[data-remove-shopping]');if(b){data.shopping=data.shopping.filter(x=>x.id!==b.dataset.removeShopping);save();renderShopping();}}
document.addEventListener('click',restoreShoppingRemove);
function printShopping(){window.print();}
function cookingStepTimer(){ }
init();
})();