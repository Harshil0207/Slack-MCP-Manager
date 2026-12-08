/** Self-contained HTML for the in-app Slack settings window (no network, no dev server). */
export const SETTINGS_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>Slack settings</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin:0; padding:28px; background:#0b0b0f; color:#e8e8ee; font:14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif; }
  h1 { font-size:20px; margin:0 0 4px; }
  p.lead { color:#9a9aa8; margin:0 0 20px; }
  label { display:block; font-weight:600; margin:14px 0 4px; }
  input { width:100%; padding:9px 11px; border-radius:8px; border:1px solid #2c2c38; background:#14141b; color:inherit; font:inherit; }
  input:focus { outline:2px solid #6d5efc; border-color:transparent; }
  .hint { color:#8a8a99; font-size:12px; margin-top:3px; }
  code { background:#1c1c26; padding:1px 5px; border-radius:4px; font-size:12px; user-select:all; }
  details { margin-top:18px; border:1px solid #23232d; border-radius:8px; padding:10px 12px; }
  summary { cursor:pointer; font-weight:600; }
  .steps { background:#12121a; border:1px solid #23232d; border-radius:8px; padding:12px 16px; }
  .steps ol { margin:6px 0 0; padding-left:18px; } .steps li { margin:3px 0; }
  a { color:#8f84ff; }
  .row { display:flex; gap:10px; justify-content:flex-end; margin-top:22px; }
  button { padding:9px 18px; border-radius:8px; border:1px solid #2c2c38; background:#1a1a23; color:inherit; font:inherit; cursor:pointer; }
  button.primary { background:#6d5efc; border-color:#6d5efc; font-weight:600; }
  button:disabled { opacity:.6; cursor:default; }
  #msg { margin-top:14px; min-height:20px; } .err { color:#ff7b7b; } .ok { color:#6fe3a1; }
</style></head><body>
<h1>Connect your Slack app</h1>
<p class="lead">Enter your own Slack app credentials. They are stored only on this computer; the secret is encrypted with your system keychain.</p>

<div class="steps"><strong>Don't have a Slack app yet?</strong>
  <ol>
    <li>Open <a href="https://api.slack.com/apps" target="_blank">api.slack.com/apps</a> and choose <em>Create New App → From scratch</em>.</li>
    <li>Under <em>OAuth &amp; Permissions → Redirect URLs</em> add the redirect URL shown below.</li>
    <li>Add bot scopes <code>channels:read</code> <code>groups:read</code> <code>channels:history</code> <code>groups:history</code> <code>chat:write</code> <code>users:read</code> <code>team:read</code> and user scope <code>search:read</code>.</li>
    <li>Copy the <em>Client ID</em> and <em>Client Secret</em> from <em>Basic Information</em> into the fields below.</li>
  </ol></div>

<label for="clientId">Slack Client ID</label>
<input id="clientId" autocomplete="off" spellcheck="false" placeholder="1234567890.1234567890">
<label for="clientSecret">Slack Client Secret</label>
<input id="clientSecret" type="password" autocomplete="off" spellcheck="false">
<div class="hint" id="secretHint"></div>
<label for="redirectUri">Redirect URL</label>
<input id="redirectUri" autocomplete="off" spellcheck="false">
<div class="hint">Slack requires HTTPS. Keep the default and add this exact URL to your Slack app's Redirect URLs — the app handles it locally, nothing needs to be hosted.</div>

<div id="msg"></div>
<div class="row"><button id="cancel">Skip for now</button><button id="save" class="primary">Save</button></div>

<script>
  const $ = (id) => document.getElementById(id);
  const msg = (t, c) => { $('msg').textContent = t; $('msg').className = c || ''; };
  window.settingsApi.load().then((s) => {
    $('clientId').value = s.clientId;
    $('redirectUri').value = s.redirectUri;
    $('secretHint').textContent = s.hasSecret ? 'A secret is already saved. Leave blank to keep it.' : '';
    $('cancel').textContent = s.firstRun ? 'Skip for now' : 'Cancel';
  });
  $('cancel').onclick = () => window.settingsApi.cancel();
  $('save').onclick = async () => {
    $('save').disabled = true; msg('Saving…');
    const res = await window.settingsApi.save({
      clientId: $('clientId').value, clientSecret: $('clientSecret').value,
      redirectUri: $('redirectUri').value
    });
    if (!res.ok) { msg(res.error, 'err'); $('save').disabled = false; }
    else msg('Saved.', 'ok');
  };
</script></body></html>`;
