import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://vullziifxwzesobbgxzj.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Zaw_XhuOqQ8LRCwH7b-E-w_e7yqn-IK';
const STORE = 'petalPlate.v2';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (id) => document.getElementById(id);
const PERSONAL_KEYS = ['saved', 'collections', 'plans', 'shopping', 'pantry', 'journal', 'recent'];
let currentUser = null;
let syncTimer = null;
let activeHydration = null;
let syncing = false;
let syncFailed = false;
let volunteerMember = false;
const HOME_URL = 'https://thedigitalgarden.github.io/petal-and-plate/';

function readLocal() {
  try { return JSON.parse(localStorage.getItem(STORE) || '{}'); }
  catch { return {}; }
}
function personalData(source) {
  const result = {};
  PERSONAL_KEYS.forEach((key) => { result[key] = source[key] ?? (key === 'plans' ? {} : []); });
  return result;
}
function notifyAccount(message) { const node = $('profileSyncStatus'); if (node) node.textContent = message; }
function setMessage(message, state) {
  const node = $('accountMessage');
  if (!node) return;
  node.textContent = message || '';
  if (state) node.dataset.state = state;
  else delete node.dataset.state;
}
function setMode(mode) {
  const signup = mode === 'signup';
  const recovery = mode === 'recovery';
  $('accountSignupForm').hidden = !signup;
  $('accountSigninForm').hidden = signup || recovery;
  $('accountRecoveryForm').hidden = !recovery;
  $('accountDialogTitle').textContent = signup ? 'Create your account' : (recovery ? 'Choose a new password' : 'Welcome back');
  $('accountModeSignup').hidden = recovery;
  $('accountModeSignin').hidden = recovery;
  $('accountModeSignup').className = 'button ' + (signup ? 'button-dark' : 'button-outline');
  $('accountModeSignin').className = 'button ' + (!signup && !recovery ? 'button-dark' : 'button-outline');
  $('accountModeSignup').setAttribute('aria-pressed', String(signup));
  $('accountModeSignin').setAttribute('aria-pressed', String(!signup && !recovery));
  setMessage('');
}
function openAccount(mode = 'signup') {
  setMode(mode);
  if (!$('accountDialog').open) $('accountDialog').showModal();
}
function renderProfile() {
  const signedIn = Boolean(currentUser);
  $('profileSignedOut').hidden = signedIn;
  $('profileSignedIn').hidden = !signedIn;
  if (!signedIn) return;
  $('profileEmail').textContent = currentUser.email || 'Signed-in member';
  const badge = $('profileRoleBadge');
  if (badge) badge.hidden = !volunteerMember;
  const data = readLocal();
  const stats = [
    ['saved', (data.saved || []).length, 'Saved recipes'],
    ['collections', (data.collections || []).length, 'Collections'],
    ['plans', Object.keys(data.plans || {}).length, 'Planned meals'],
    ['pantry', (data.pantry || []).length, 'Pantry items']
  ];
  $('profileStats').innerHTML = stats.map((item) => '<div class="profile-stat"><strong>' + item[1] + '</strong><span>' + item[2] + '</span></div>').join('');
}
function mergePersonal(remote) {
  const local = readLocal();
  const merged = { ...local };
  PERSONAL_KEYS.forEach((key) => { merged[key] = remote[key] ?? (key === 'plans' ? {} : []); });
  return merged;
}
async function hydrate(user) {
  if (!user) {
    currentUser = null;
    volunteerMember = false;
    renderProfile();
    return;
  }
  if (activeHydration === user.id) return;
  activeHydration = user.id;
  currentUser = user;
  renderProfile();
  try {
    const { data: row, error } = await supabase.from('member_spaces')
      .select('data').eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    if (row && row.data) {
      const merged = mergePersonal(row.data);
      const next = JSON.stringify(merged);
      if (localStorage.getItem(STORE) !== next) {
        localStorage.setItem(STORE, next);
        location.reload();
        return;
      }
    } else {
      const initial = personalData(readLocal());
      const { error: insertError } = await supabase.from('member_spaces')
        .upsert({ user_id: user.id, data: initial, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (insertError) throw insertError;
    }
    const { data: volunteerRow, error: volunteerError } = await supabase.from('volunteer_profiles').select('id').eq('id', user.id).maybeSingle();
    volunteerMember = !volunteerError && !!volunteerRow;
    $('profileSyncStatus').textContent = 'Your personal kitchen is connected to your account.';
    renderProfile();
  } catch (error) {
    console.error('Could not load the member space', error);
    volunteerMember = false;
    $('profileSyncStatus').textContent = 'Cloud sync could not start. Your current browser copy is still available; please try refreshing.';
  } finally {
    activeHydration = null;
  }
}
async function syncNow() {
  if (!currentUser) return true;
  if (syncing) return false;
  syncing = true;
  $('profileSyncStatus').textContent = 'Saving your personal kitchen…';
  try {
    const { error } = await supabase.from('member_spaces').upsert({
      user_id: currentUser.id,
      data: personalData(readLocal()),
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' });
    if (error) throw error;
    $('profileSyncStatus').textContent = 'Your personal kitchen is saved to your account.';
    syncFailed = false;
    return true;
  } catch (error) {
    console.error('Member space sync failed', error);
    syncFailed = true;
    $('profileSyncStatus').textContent = 'Could not sync just now. Your changes remain in this browser; try again shortly.';
    return false;
  } finally {
    syncing = false;
  }
}
function queueSync() {
  if (!currentUser) return;
  clearTimeout(syncTimer);
  $('profileSyncStatus').textContent = 'Changes waiting to sync…';
  syncTimer = setTimeout(syncNow, 900);
}
async function signOut() {
  clearTimeout(syncTimer);
  const saved = await syncNow();
  if (!saved) {
    setMessage('Your latest changes could not be saved. Please try “Save my latest changes” again before signing out.');
    return;
  }
  const { error } = await supabase.auth.signOut();
  if (error) { setMessage(error.message); return; }
  currentUser = null;
  volunteerMember = false;
  localStorage.removeItem(STORE);
  renderProfile();
  location.reload();
}

$('accountModeSignup').addEventListener('click', () => setMode('signup'));
$('accountModeSignin').addEventListener('click', () => setMode('signin'));
$('openAccountDialog').addEventListener('click', () => openAccount('signup'));
$('myProfileButton').addEventListener('click', () => { document.getElementById('view-profile')?.scrollIntoView({block:'start'}); });
$('welcomeAccount').addEventListener('click', () => {
  const welcome = $('welcomeDialog');
  if (welcome && welcome.open) welcome.close();
  sessionStorage.setItem('petalPlate.welcomeDismissed', 'yes');
  openAccount('signup');
});
$('profileSignOut').addEventListener('click', signOut);
$('profileSyncNow').addEventListener('click', syncNow);
$('accountSignupForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = $('accountSignupEmail').value.trim();
  const password = $('accountSignupPassword').value;
  if (password.length < 8) { setMessage('Please use a password with at least 8 characters.'); return; }
  if (password !== $('accountSignupConfirm').value) {
    setMessage('Those passwords do not match.');
    return;
  }
  const button = event.currentTarget.querySelector('button[type="submit"]');
  if (button.disabled) return;
  button.disabled = true;
  setMessage('Creating your account…');
  try {
    const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: HOME_URL } });
    if (error) throw error;
    if (data.session && data.user) {
      await hydrate(data.user);
      setMessage('Your account is ready. Welcome to your kitchen!', 'success');
      $('accountDialog').close();
      renderProfile();
    } else {
      setMessage('Check your email for the confirmation link. Once confirmed, come back and sign in.', 'success');
      setMode('signin');
      $('accountSigninEmail').value = email;
    }
  } catch (error) {
    const raw = (error.message || '').toLowerCase();
    const friendly = raw.includes('already registered') || raw.includes('already exists') ? 'An account may already exist for this email. Try signing in or use Forgot password.' : raw.includes('signup is disabled') || raw.includes('signups not allowed') ? 'New accounts are currently turned off in the project settings. Please try again later.' : raw.includes('password') ? 'Please check your password and try again. Use at least 8 characters.' : raw.includes('email') ? 'Please check the email address and try again.' : (error.message || 'We could not create your account. Please try again.');
    setMessage(friendly);
  } finally {
    button.disabled = false;
  }
});
$('accountSigninForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  setMessage('Signing in…');
  try {
    if (button.disabled) return;
    const { data, error } = await supabase.auth.signInWithPassword({
      email: $('accountSigninEmail').value.trim(),
      password: $('accountSigninPassword').value
    });
    if (error) throw error;
    if (data.user) await hydrate(data.user);
    $('accountDialog').close();
    renderProfile();
    setMessage('');
    if (data.user) location.reload();
  } catch (error) {
    const raw = (error.message || '').toLowerCase();
    setMessage(raw.includes('invalid login credentials') ? 'That email and password combination was not recognised. Check your details or reset your password.' : raw.includes('email not confirmed') ? 'Please confirm your email using the link we sent, then sign in.' : (error.message || 'We could not sign you in. Check your details and try again.'));
  } finally {
    button.disabled = false;
  }
});
$('accountForgotPassword').addEventListener('click', async () => {
  const email = $('accountSigninEmail').value.trim();
  if (!email) { setMessage('Enter your email address first, then choose Forgot password.'); return; }
  setMessage('Sending password reset email…');
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: HOME_URL });
  setMessage(error ? error.message : 'If an account exists for that address, a password reset email will arrive shortly.', error ? undefined : 'success');
});
$('accountRecoveryForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const password = $('accountRecoveryPassword').value;
  if (password !== $('accountRecoveryConfirm').value) { setMessage('Those passwords do not match.'); return; }
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  setMessage('Updating your password…');
  try {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    $('accountDialog').close();
    setMessage('');
    notifyAccount('Your password has been updated.');
    setMode('signin');
  } catch (error) {
    setMessage(error.message || 'Could not update your password.');
  } finally {
    button.disabled = false;
  }
});
window.addEventListener('petal:data-changed', queueSync);
supabase.auth.onAuthStateChange((event, session) => {
  setTimeout(() => {
    if (event === 'SIGNED_OUT') { volunteerMember = false; }
    if (event === 'PASSWORD_RECOVERY') {
      setMode('recovery');
      if (!$('accountDialog').open) $('accountDialog').showModal();
    }
    hydrate(session?.user || null);
  }, 0);
});
const { data: sessionData } = await supabase.auth.getSession();
if (sessionData.session?.user) await hydrate(sessionData.session.user);
else renderProfile();
