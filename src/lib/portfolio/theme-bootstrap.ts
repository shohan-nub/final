import { defaultThemeColors, localThemeStorageKey, themeVariables } from "./theme";

// Apply a validated development palette before the public page paints.
export const localThemeBootstrap = `(()=>{try{
  if(!["localhost","127.0.0.1","[::1]"].includes(location.hostname))return;
  const c=JSON.parse(localStorage.getItem(${JSON.stringify(localThemeStorageKey)})),v=${JSON.stringify(themeVariables)};
  const keys=Object.keys(v);
  if(!c||!keys.every(k=>typeof c[k]==="string"&&c[k].length===7&&/^#[0-9a-f]{6}$/i.test(c[k])))return;
  const d=document.documentElement,b=${JSON.stringify(defaultThemeColors)};
  for(const k of keys)d.style.setProperty(v[k],c[k]);
  d.toggleAttribute("data-og-theme",c.design==="og");
  d.toggleAttribute("data-custom-site-theme",keys.some(k=>c[k].toLowerCase()!==b[k]));
  const dark=hex=>{const rgb=[1,3,5].map(i=>{const n=parseInt(hex.slice(i,i+2),16)/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4});return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]<.18;};
  d.toggleAttribute("data-dark-site-theme",dark(c.backgroundColor));
  d.style.setProperty("--theme-on-secondary",dark(c.secondaryColor)?"#fff":"#000");
}catch{}})();`;
