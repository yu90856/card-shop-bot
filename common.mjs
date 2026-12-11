import {chromium} from 'playwright-core';
import fs from 'fs';
export const PROFILE_SRC='/home/box/chrome-profile/Fork-2';
export const PROFILE='/home/box/chrome-profile/bot-profile';
export async function launch(headless=true,profile=PROFILE){
  return chromium.launchPersistentContext(profile,{
    executablePath:'/opt/google/chrome/chrome',headless,
    args:['--no-sandbox','--disable-dev-shm-usage','--password-store=basic','--proxy-server=http://127.0.0.1:8791','--proxy-bypass-list=<-loopback>','--disable-quic','--enable-unsafe-swiftshader'],
    viewport:{width:1280,height:900}});
}
