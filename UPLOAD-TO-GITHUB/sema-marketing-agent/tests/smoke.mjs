import {readFile,writeFile,unlink} from 'node:fs/promises';
import {build} from 'esbuild';
import {randomUUID} from 'node:crypto';
const name='tests/.smoke-'+randomUUID();
try{
 const src=await readFile('src/main.jsx','utf8');
 const test=src.replace("./workspace.jsx","../src/workspace.jsx").replace("./reactbits/","../src/reactbits/").replace("./chat.jsx","../src/chat.jsx").replace("./fx.jsx","../src/fx.jsx").replace("./cursor.jsx","../src/cursor.jsx").replace("./auth.js","../src/auth.js").replace("./api.js","../src/api.js").replace("import './style.css';","").replace("import './motion.css';","").replace("createRoot(document.getElementById('root')).render(<><App/><Chat/><GlobalFx/><CursorLayer/></>);",`
 import {renderToStaticMarkup} from 'react-dom/server';
 import assert from 'node:assert/strict';
 import {modules,computeMoney} from '../src/workspace.jsx';
 assert.deepEqual(computeMoney(4500,2500,20000),{valid:true,contribution:2000,margin:2000/4500*100,breakEven:10});
 assert.equal(computeMoney(100,200,20000).breakEven,null);
 const routes={'/':'Small Business.','/about':'Meet','/features':'Everything You Need','/how-it-works':'From idea','/solutions':'Big Ideas.','/pricing':'Start for free.','/team':'Meet the Minds','/faq':'Got Questions?','/contact':'Let’s talk.','/login':'Welcome back','/signup':'Create your Sema account','/privacy':'Privacy notice','/terms':'Preview terms','/playground':'Tell Sema what you sell.','/saved':'Your marketing plans.'};
 for(const [route,needle] of Object.entries(routes)){
   globalThis.location={hash:'#'+route};
   const html=renderToStaticMarkup(<App/>);
   assert.ok(html.includes(needle),route+' missing '+needle);
   assert.ok(html.includes('Main navigation'),route+' navigation missing');
   const art={'/how-it-works':'how','/solutions':'solutions','/pricing':'pricing','/team':'team','/faq':'faq','/contact':'contact','/login':'login','/signup':'signup'};
   if(art[route])assert.ok(html.includes('/assets/'+art[route]+'.png'),route+' artwork missing');
   if(route==='/faq')assert.ok(html.includes('aria-expanded="true"'));
   if(route==='/contact')assert.ok(html.includes('Open email draft'));
   if(route==='/solutions')assert.ok(html.includes('industry='));
   if(route==='/signup'){ for(const p of ['Google','Facebook','GitHub','GitLab'])assert.ok(html.includes(p)); assert.ok(html.includes('or continue with')); }
   if(route==='/login'||route==='/signup')assert.ok(html.includes('Continue without an account'));
   console.log('PASS',route);
 }
 for(const [id,title] of modules){
   globalThis.location={hash:'#/app/'+id};
   const html=renderToStaticMarkup(<App/>);
   assert.ok(html.includes(title.replace('&','&amp;')),id);
   assert.ok(html.includes('LIVE AI'),id);
   console.log('PASS /app/'+id);
 }
 for(const [title,desc,id] of features){
   globalThis.location={hash:'#/feature/'+id};
   const html=renderToStaticMarkup(<App/>);
   assert.ok(html.includes(title.replace('&','&amp;')),id);
   if(id==='money'){assert.ok(html.includes('USD 15'));assert.ok(html.includes('Sales to cover adverts'));assert.ok(html.includes('>10<'));}
   console.log('PASS /feature/'+id);
 }
 `);
 await writeFile(name+'.jsx',test);
 await build({entryPoints:[name+'.jsx'],bundle:true,jsx:'automatic',loader:{'.css':'empty'},platform:'node',format:'cjs',outfile:name+'.cjs'});
 await import(new URL('../'+name+'.cjs',import.meta.url));
}finally{await unlink(name+'.jsx').catch(()=>{});await unlink(name+'.cjs').catch(()=>{});}
