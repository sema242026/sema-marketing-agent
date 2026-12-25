// Email and password accounts through Supabase Auth. The anon key is public by design.
const BASE='https://pqpwjcjagdusvvwbcbdx.supabase.co/auth/v1';
const ANON='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBxcHdqY2phZ2R1c3Z2d2JjYmR4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgxNzY3MzIsImV4cCI6MjExMzc1MjczMn0.dP5pKmR3Tyx9pjlgUmSya3iqknqeseVGEqts9troo3U';
const KEY='sema-user';

async function call(path,body,token){
  let res;
  try{res=await fetch(BASE+path,{method:'POST',headers:{'Content-Type':'application/json',apikey:ANON,Authorization:'Bearer '+(token||ANON)},body:JSON.stringify(body||{})})}
  catch{throw new Error('No internet connection. Please try again.')}
  const data=await res.json().catch(()=>({}));
  if(res.ok)return data;
  const text=data.msg||data.error_description||data.message||'';
  if(/invalid login/i.test(text))throw new Error('Wrong email or password.');
  if(/not confirmed/i.test(text))throw new Error('Please confirm your email first. Open the link we sent you, then log in.');
  if(res.status===429)throw new Error('Too many tries. Please wait a few minutes and try again.');
  throw new Error(text||'That did not work. Please try again.');
}
export function currentUser(){try{return JSON.parse(localStorage.getItem(KEY)||sessionStorage.getItem(KEY))}catch{return null}}
function keep(data,remember){
  const user={email:data.user?.email,name:data.user?.user_metadata?.full_name||'',token:data.access_token};
  try{(remember?localStorage:sessionStorage).setItem(KEY,JSON.stringify(user))}catch{}
  return user;
}
export async function logIn(email,password,remember){return keep(await call('/token?grant_type=password',{email,password}),remember)}
// Returns the user when signed in straight away, or null when the email must be confirmed first.
export async function signUp(name,email,password){
  const data=await call('/signup?redirect_to='+encodeURIComponent(location.origin+'/'),{email,password,data:{full_name:name}});
  if(data.access_token)return keep(data,true);
  if(data.identities&&!data.identities.length)throw new Error('This email already has an account. Please log in.');
  return null;
}
export async function logOut(){
  const user=currentUser();
  try{localStorage.removeItem(KEY);sessionStorage.removeItem(KEY)}catch{}
  if(user?.token)await call('/logout',{},user.token).catch(()=>{});
}

// Sign in with another account (Google, GitHub...). Uses PKCE, so no token is ever put in the address bar.
const VERIFIER='sema-verifier';
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
// Providers added by hand in Supabase are not listed in its public settings, so list them here once set up.
const CUSTOM_READY=[];
export async function socialLogin(name,id){
  const notReady=name+' sign-in is not switched on yet. Please use your email and a password.';
  if(id.startsWith('custom:')){if(!CUSTOM_READY.includes(id))throw new Error(notReady)}
  else{
    let settings;
    try{settings=await (await fetch(BASE+'/settings',{headers:{apikey:ANON}})).json()}catch{throw new Error('No internet connection. Please try again.')}
    if(!settings.external?.[id])throw new Error(notReady);
  }
  const verifier=b64(crypto.getRandomValues(new Uint8Array(32)));
  sessionStorage.setItem(VERIFIER,verifier);
  const challenge=b64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
  location.assign(BASE+'/authorize?'+new URLSearchParams({provider:id,redirect_to:location.origin+'/',code_challenge:challenge,code_challenge_method:'s256'}));
}
// Runs once when the site opens: finishes the sign-in if we just came back from the other service.
export async function finishSocial(){
  if(typeof location==='undefined')return;
  const params=new URLSearchParams(location.search),code=params.get('code'),failed=params.get('error_description');
  if(!code&&!failed)return;
  const verifier=sessionStorage.getItem(VERIFIER);
  sessionStorage.removeItem(VERIFIER);
  let next='#/login';
  if(code&&verifier){
    try{keep(await call('/token?grant_type=pkce',{auth_code:code,code_verifier:verifier}),true);next='#/app/dashboard'}catch{}
  }
  history.replaceState(null,'',location.pathname+next);
  dispatchEvent(new HashChangeEvent('hashchange'));
}
