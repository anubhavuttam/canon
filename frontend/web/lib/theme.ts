/** Where the visitor's light/dark choice is kept: "light" or "dark". No entry means "follow the system setting". */
export const THEME_KEY = "canon-theme";

/**
 * Runs in <head> before the page paints, so it never flashes the wrong theme: the saved choice,
 * else the system setting. With no saved choice it keeps following the system as that changes.
 * Storage can be blocked (some private modes); then it just follows the system.
 */
export const THEME_SCRIPT = `(function(){var k=${JSON.stringify(THEME_KEY)},d=document.documentElement,m=matchMedia("(prefers-color-scheme: dark)");function s(){try{return localStorage.getItem(k)}catch(e){return null}}function a(){var v=s();d.classList.toggle("dark",v==="dark"||(v!=="light"&&m.matches))}a();m.addEventListener("change",a)})()`;
