import { randomB64Url } from "./crypto";

// Titles, paths and file names come from the portal's allowlists. Never
// interpolate form fields, LaunchOps responses or fragment data into HTML.
function page(title: string, content: string, script = "", status = 200) {
  const nonce = randomB64Url();
  const csp = `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`;
  return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${title} · Private beta · Retro Porting Toolkit</title>
<style nonce="${nonce}">
*{box-sizing:border-box}body{margin:0;background:#0b0e14;color:#f5f7fc;font:16px/1.55 system-ui,sans-serif;color-scheme:dark}
main{max-width:980px;margin:auto;padding:clamp(18px,5vw,52px) 20px}
header,.file{display:flex;align-items:center;justify-content:space-between;gap:.8rem;flex-wrap:wrap}
header{border-bottom:1px solid #323947;padding-bottom:18px;font-weight:700}
header a{color:inherit;text-decoration:none}span,small{color:#aff782;font:700 .8rem/1.5 monospace;letter-spacing:.09em;text-transform:uppercase}
h1{font-size:clamp(2.5rem,7vw,5rem);letter-spacing:-.055em;line-height:1;margin:.8em 0 .45em}
h2{font-size:1.32rem;margin:0 0 .8em;line-height:1.25}p,ol{color:#bbc5d6}ol{padding-left:1.3em}li+li{margin-top:.6em}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,350px),1fr));gap:18px;align-items:start}
section,.notice{background:#151b25;border:1px solid #323d4e;padding:clamp(18px,3vw,30px);border-radius:14px;margin-bottom:18px}
section>:last-child{margin-bottom:0}.notice{color:#e3f9cb;border-color:#526849}
label{display:block;margin:1em 0;font-weight:550}input,select,textarea,button{display:block;width:100%;font:inherit;border-radius:7px;padding:.65em .8em}
input,select,textarea{border:1px solid #505d71;background:#0c1017;color:inherit;margin-top:.35em}
textarea{resize:vertical}button{background:#aff782;color:#101905;border:0;cursor:pointer;font-weight:750}
button:hover{background:#d0ffac}button:disabled{opacity:.55;cursor:wait}a{color:#b4f88e;text-underline-offset:.22em}
.file{padding:1em 0;border-top:1px solid #323d4e}.file a{overflow-wrap:anywhere}output{display:block;color:#c4f6a9;overflow-wrap:anywhere;margin-top:.8em}
#ticket,#code{font:700 1.5rem monospace;letter-spacing:.1em}footer{font-size:.9em;color:#98a6bd}
</style></head><body><main>
<header><a href="/">Retro Porting Toolkit</a><span>Private beta</span></header>
<h1>${title}</h1>${content}
<footer>Keep your invite, codes and builds private. Use only game data you legally own.</footer>
</main>${script ? `<script nonce="${nonce}">${script}</script>` : ""}</body></html>`, {
    status, headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": csp, "cache-control": "no-store" },
  });
}

const helpers = `
const byId = id => document.getElementById(id);
async function post(path, data) {
  const form = data instanceof FormData;
  const response = await fetch(path, {
    method:"POST", headers:form ? {} : {"content-type":"application/json"},
    body:form ? data : JSON.stringify(data)
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.error);
  return result;
}`;

export function claimPage(game?: string, title = "Beta access") {
  const endpoint = game ? "/api/beta/" + game + "/client/claim" : "/claim";
  return page(title, `
<section><h2>Claim your invitation</h2>
<p id="info">Continue to accept your personal invitation. If you receive a store code, save it now. It is shown only once.</p>
<button id="claim">Claim invite</button><output id="code"></output>
<div id="connect" hidden><p>Connect this browser to open downloads for your game. It counts as a paired client for this invitation. Reporting stays off.</p>
<button id="open">Connect browser and open downloads</button></div>
<output id="message"></output></section>`, `
let token = location.hash.slice(1);
history.replaceState(null, "", location.pathname);
${helpers}
function connected() {
  byId("claim").hidden = true;
  byId("connect").hidden = false;
}
if (!token) {
  connected();
  byId("info").textContent = "Already claimed? Connect below. Otherwise open the full link from your invitation.";
}
byId("claim").onclick = async function() {
  this.disabled = true;
  try {
    const result = await post("${endpoint}", {token});
    token = "";
    connected();
    byId("code").textContent = result.code || "";
    byId("info").textContent = result.code ? "Save this code before leaving." : "Invitation claimed.";
  } catch {
    this.disabled = false;
    byId("info").textContent = "Could not claim access. Check your link or request a fresh invitation.";
  }
};
byId("open").onclick = async function() {
  this.disabled = true;
  try {
    const result = await post("/claim?connect", {});
    location.replace(result.path);
  } catch {
    this.disabled = false;
    byId("message").textContent = "Could not connect. Check your invitation or try again in ten minutes.";
  }
};`);
}

interface Portal {
  title: string;
  path: string;
  notice?: string;
  status?: number;
  staging: boolean;
  build?: string;
  files?: { name: string; size: number }[];
}

export function portalPage({ title, path, notice, status, staging, build, files }: Portal) {
  const intro = (notice ? `<p class="notice" role="status">${notice}</p>` : "") +
    (staging ? `<p>Builds staging soon. ${build ? "Your access is ready. Check back here for downloads." : "Join the waitlist or claim your invite now."}</p>` : "");
  if (!build) return page(title, `${intro}
<div class="grid"><section><h2>Enter Invite Code</h2>
<form method="post" action="${path}/unlock">
<label>Invite code<input name="code" type="password" autocomplete="one-time-code" maxlength="256" required></label>
<button>Unlock downloads</button></form>
<p>Got a personal link? Open it directly to claim access and enable pairing. <a href="${path}/claim">Already claimed?</a></p>
</section><section><h2>Join Beta Waitlist</h2>
<form method="post" action="${path}/waitlist">
<label>Email<input type="email" name="email" autocomplete="email" maxlength="254" required></label>
<label>Operating system<select name="platform" required><option value="">Select your OS</option>
<option value="macos">macOS</option><option value="windows">Windows</option><option value="linux">Linux</option></select></label>
<label>Controller or keyboard<input name="controller" maxlength="200" required></label>
<label>Which game discs do you legally own?<textarea name="discs" rows="2" maxlength="500" required></textarea></label>
<p>List titles only. No ROMs or disc uploads. We’ll email you if a spot opens.</p>
<button>Join waitlist</button></form></section></div>`, "", status);

  const links = files?.map(({ name, size }) => `<div class="file"><a href="${path}/files/${name}" download>${name}</a>
<small>${size < 1048576 ? size + " B" : (size / 1048576).toFixed(1) + " MiB"}</small></div>`).join("");
  return page(title, `${intro}
<section><h2>Downloads · ${build}</h2>${links || "No files available yet."}</section>
<div class="grid"><div><section><h2>Quick start</h2>
<ol><li>Download the archive for your OS and processor. Check its SHA-256 against SHA256SUMS when available.</li>
<li>Extract the entire archive into a new folder and launch ${title}.</li>
<li>Import your own game data locally, then check your controls before the first race.</li></ol></section>
<section><h2>Pair your game</h2>
<p>Claim your personal link in this browser first. Enter the code in the game within ten minutes. Reporting starts off.</p>
<button id="pair">Get 10-char Pairing Code</button><output id="ticket"></output><output id="help"></output></section></div>
<section><h2>Report Bug / Feedback</h2>
<form id="report" method="post" enctype="multipart/form-data" action="${path}/feedback">
<label>Type<select name="category"><option value="bug">Bug</option><option value="feature">Suggestion</option></select></label>
<label>Summary<input name="summary" required maxlength="200"></label>
<label>Steps, platform and what happened<textarea name="details" rows="4" maxlength="8000"></textarea></label>
<label>Diagnostics (optional)<input type="file" name="diagnostics" accept=".json,application/json"></label>
<p>JSON only, up to 64 KiB. We keep event types, known error signatures, timings and counts. Leave private details out of your report.</p>
<button>Send feedback</button><output id="receipt"></output></form></section></div>`, `
${helpers}
byId("pair").onclick = async function() {
  this.disabled = true;
  byId("ticket").textContent = byId("help").textContent = "";
  try {
    const result = await post("${path}/pair-ticket", {});
    byId("ticket").textContent = result.ticket;
  } catch (error) {
    byId("help").textContent = error.message === "ticket_limit" ? "Wait ten minutes and try again." :
      "Open your personal claim link in this browser. An invite code alone only unlocks downloads.";
  }
  this.disabled = false;
};
byId("report").onsubmit = async function(event) {
  event.preventDefault();
  const button = this.querySelector("button");
  button.disabled = true;
  try {
    const result = await post(this.action, new FormData(this));
    byId("receipt").textContent = result.attachmentStored === false ?
      "Report received. The diagnostics could not be stored." : "Thanks! Your report was received.";
    this.reset();
  } catch {
    byId("receipt").textContent = "Could not send. Check the form, JSON records and your session, then retry.";
  }
  button.disabled = false;
};`);
}
