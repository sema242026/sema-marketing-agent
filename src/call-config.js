// "Call Sema" settings. Only PUBLIC keys and agent/assistant IDs belong here.
// Never put a private or secret API key in this file: everyone can read it.
// Vercel environment variables (VITE_...) override the empty values below.
const env=import.meta.env||{};
export const VAPI_PUBLIC_KEY=env.VITE_VAPI_PUBLIC_KEY||'';
export const VAPI_ASSISTANT_ID=env.VITE_VAPI_ASSISTANT_ID||''; // optional
export const RETELL_PUBLIC_KEY=env.VITE_RETELL_PUBLIC_KEY||'';
export const RETELL_AGENT_ID=env.VITE_RETELL_AGENT_ID||'';
const hasVapi=!!VAPI_PUBLIC_KEY, hasRetell=!!(RETELL_PUBLIC_KEY&&RETELL_AGENT_ID);
// Which service answers. Vapi first; set VITE_CALL_PROVIDER=retell to switch.
export const CALL_PROVIDER=env.VITE_CALL_PROVIDER==='retell'&&hasRetell?'retell':hasVapi?'vapi':hasRetell?'retell':'';
