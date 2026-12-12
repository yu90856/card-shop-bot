import {chromium} from 'playwright-core';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';

const ROOT=path.dirname(fileURLToPath(import.meta.url));
// Load ./.env if present (KEY=VALUE lines; real environment variables take precedence).
try{
  for(const line of fs.readFileSync(path.join(ROOT,'.env'),'utf8').split(/\r?\n/)){
    const m=line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if(m&&process.env[m[1]]===undefined)process.env[m[1]]=m[2].replace(/^(['"])(.*)\1$/,'$2');
  }
}catch{}

// Profile location: PROFILE_DIR (default <repo>/profiles); login profile = PROFILE_DIR/bot-profile unless PROFILE is set.
export const PROFILE_DIR=path.resolve(ROOT,process.env.PROFILE_DIR||'profiles');
export const PROFILE=process.env.PROFILE?path.resolve(ROOT,process.env.PROFILE):path.join(PROFILE_DIR,'bot-profile');
export const workerProfile=i=>path.join(PROFILE_DIR,`bot-w${i}`);

// Chrome executable: CHROME_PATH, else first existing common location (Linux / macOS).
function chromePath(){
  if(process.env.CHROME_PATH)return process.env.CHROME_PATH;
  const c=['/opt/google/chrome/chrome','/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser','/snap/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',path.join(process.env.HOME||'','Applications/Google Chrome.app/Contents/MacOS/Google Chrome')];
  return c.find(p=>fs.existsSync(p));
}

export async function launch(headless=true,profile=PROFILE){
  const args=['--no-sandbox','--disable-dev-shm-usage','--password-store=basic','--disable-quic','--enable-unsafe-swiftshader'];
  // Optional proxy: set PROXY_SERVER (e.g. http://host:port). Unset = no proxy.
  if(process.env.PROXY_SERVER)args.push(`--proxy-server=${process.env.PROXY_SERVER}`,'--proxy-bypass-list=<-loopback>');
  const executablePath=chromePath();
  if(!executablePath)throw new Error('Chrome not found. Install Google Chrome or set CHROME_PATH.');
  fs.mkdirSync(profile,{recursive:true});
  return chromium.launchPersistentContext(profile,{
    executablePath,headless,args,
    viewport:{width:1280,height:900}});
}
