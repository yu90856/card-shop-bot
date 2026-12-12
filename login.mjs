// login.mjs — open a HEADED browser on the bot profile so the user can sign in themselves.
// Never asks for or handles passwords. Close the browser window (or press Enter in the terminal) when done.
// Usage: node login.mjs [--profile dir]      Headless server without a display: xvfb-run is not enough for the user to see it;
//        use a desktop/VNC session, or sign in on another machine and copy that profile's "Default/" folder.
import {launch,PROFILE} from './common.mjs';
const A=process.argv.slice(2),i=A.indexOf('--profile');
const profile=i>=0?A[i+1]:PROFILE;
const URL='https://survival.vinciworld.xyz/campaign';
const ctx=await launch(false,profile);
const page=ctx.pages()[0]||await ctx.newPage();
await page.goto(URL,{waitUntil:'domcontentloaded'}).catch(()=>{});
console.log('Profile:',profile);
console.log('請在打開的瀏覽器視窗中自己登入遊戲，完成後關閉視窗或在這裡按 Enter。');
console.log('Sign in yourself in the opened browser window, then close it or press Enter here.');
await Promise.race([new Promise(r=>ctx.on('close',r)),new Promise(r=>process.stdin.once('data',r))]);
await ctx.close().catch(()=>{});
console.log('Done. Next: node bot.mjs --runs 1 --speed 60   (test one run)');
process.exit(0);
