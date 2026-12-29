# Daicanau Mail – Domain Bridge V2.2

This is the optional inbound connector for domain contributors, not the existing Daicanau Mail Worker. It runs in your own Cloudflare account. Never share an account-wide Cloudflare API token.

## Thiết lập / Setup

1. Sign into Daicanau Mail, open Add custom domain, create a request for a domain you control, and copy the one-time bridge secret. On My domains, copy the TXT name, TXT value and probe email.
2. In your own DNS zone add that TXT record (host `_daicanau` for the root domain; follow the exact supplied fully qualified name for a subdomain). Do not remove existing mail records. Use a dedicated mail domain or eligible subdomain and only enable Email Routing if compatible with the current DNS/MX arrangement.
3. Install Node.js LTS and extract this folder. In Windows PowerShell:

   ```powershell
   Copy-Item wrangler.toml.example wrangler.toml
   npm.cmd install
   npx.cmd wrangler login
   ```

   Edit the NEW bridge wrangler.toml: set DOMAIN to the contributed domain, and SERVICE_ORIGIN to https://mail.daicanau.site. Do not edit the main site's wrangler.toml. Check the Cloudflare account used before deploying.
4. Run:

   ```powershell
   npm.cmd run deploy
   npx.cmd wrangler secret put BRIDGE_SECRET
   ```

   Paste the generated secret when prompted. Never commit or send this secret to anyone. Re-deploying the secret may temporarily interrupt bridge delivery. On macOS/Linux use npm/npx instead of npm.cmd/npx.cmd.
5. In the contributor's account configure the contributed domain's Email Routing and direct the catch-all to the NEW bridge Worker. Do not change the existing daicanau.site Email Routing. Follow Cloudflare's UI and MX prerequisites; if the domain has an active mail service stop and use a dedicated domain instead.
6. From a separate genuine email account send a test message to the exact probe address. In My domains click Verify DNS and Refresh. Both DNS and test delivery must show as valid. The site administrator should send an independent test and approve manually. The domain is not available before approval.
7. Once approved create a temporary address on the new domain and confirm an actual email is received. To revoke or rotate the connector secret use My domains and update the same bridge Worker; old keys stop working.

Bridge receives only; no SMTP send, attachment downloads or delivery guarantee. It sends a bounded JSON message, signed with HMAC including timestamp and replay nonce, over HTTPS. A contributor controls their own routing and may have access to mail received by their domain. Keep the Worker and DNS under your control. The site stores the text body, bounded HTML body and attachment count. Upgrade the main Worker and its 0004 migration before deploying this bridge. Older bridges continue forwarding text-only messages. Existing bridge secrets and routing do not need to change.
