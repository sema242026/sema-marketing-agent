# Sema Marketing Agent

"Sema, your AI marketing brain." Built by Group 14 for the Outskill AIAP C17 hackathon.

Tell Sema about a small business and get a strategy, a content calendar, post copy, ad scripts,
creative briefs and pictures. Type or talk. You review everything before posting.

## Parts
- Website: React and Vite (`src/`)
- Server: Supabase Edge Functions and database (`server/`), with Google Gemini for text
- Pictures: Cloudflare Workers AI, with Pollinations as backup
- Telegram bot with n8n for approve-then-post

## Run it
    npm install
    npm run dev

Secret keys are kept in Supabase, never in this code. The key in the website is Supabase's public key.
