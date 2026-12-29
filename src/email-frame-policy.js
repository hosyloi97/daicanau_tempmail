// Static, untrusted-email-free shell. Browser can request remote images only
// after explicit opt-in. Main app CSP is unchanged.
export const emailFramePolicy=(siteOrigin,remote=false)=>
 "default-src 'none'; script-src "+siteOrigin+"/email-sanitizer.js "+siteOrigin+"/email-frame-runtime.js; style-src 'unsafe-inline'; img-src data:"+(remote?' https:':'')+"; font-src 'none'; connect-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'; sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox";
