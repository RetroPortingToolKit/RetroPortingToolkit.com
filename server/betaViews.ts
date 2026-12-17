import { randomB64Url } from "./crypto";
import { challenge } from "./betaSecurity";
import type { Env } from "./env";

const escapeHtml = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");

// Titles, paths and file names come from the portal's allowlists. Never
// interpolate form fields, LaunchOps responses or fragment data into HTML.
function page(title: string, content: string, script = "", status = 200, turnstile = false) {
  const nonce = randomB64Url();
  const csp = `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'${turnstile ? "; frame-src https://challenges.cloudflare.com" : ""}`;
  title = escapeHtml(title);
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
button+button{margin-top:.5em}button:hover{background:#d0ffac}button:disabled{opacity:.55;cursor:wait}a{color:#b4f88e;text-underline-offset:.22em}
.file{padding:1em 0;border-top:1px solid #323d4e}.file a{overflow-wrap:anywhere}output{display:block;color:#c4f6a9;overflow-wrap:anywhere;margin-top:.8em}
#ticket,#code{font:700 1.5rem monospace;letter-spacing:.1em}footer{font-size:.9em;color:#98a6bd}
</style></head><body><main>
<header><a href="/">Retro Porting Toolkit</a><span>Private beta</span></header>
<h1>${title}</h1>${content}
<footer><a href="/beta/privacy">Beta privacy policy</a> · Keep your invite, codes and builds private. Use only game data you legally own.</footer>
</main>${turnstile ? `<script nonce="${nonce}" src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>` : ""}${script ? `<script nonce="${nonce}">${script}</script>` : ""}</body></html>`, {
    status, headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": csp, "cache-control": "no-store" },
  });
}

// Keep the Origin header for same-origin CSRF checks while sending no Referer.
const browserPost = `
function submitHere(path, body, headers = {}) {
  return fetch(path, { method:"POST", mode:"same-origin", referrer:"", referrerPolicy:"same-origin",
    redirect:"manual", body, headers });
}`;

const helpers = `
${browserPost}
const byId = id => document.getElementById(id);
async function post(path, data) {
  const form = data instanceof FormData;
  const response = await submitHere(path, form ? data : JSON.stringify(data),
    form ? {} : {"content-type":"application/json"});
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(response.status === 429 ? "rate_limit" : "rejected");
  return result;
}`;

export function claimPage(game?: string, title = "Beta access", activeHash?: string) {
  const endpoint = game ? "/beta/" + game + "/claim" : "/claim";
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
${activeHash && game ? `
// A fragment is invisible to the server. Compare locally without redeeming another invite.
if (!token) location.replace("/beta/${game}");
else crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)).then(bytes => {
  const hash = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
  if (hash === "${activeHash}") location.replace("/beta/${game}");
});` : ""}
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
    if (result.path) return location.replace(result.path);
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
  source?: string;
  growth?: { referralsRemaining?: number; pmfEligible?: boolean };
  notice?: string;
  status?: number;
  staging: boolean;
  build?: string;
  files?: { name: string; size: number }[];
}

export async function portalPage({ title, path, notice, status, staging, build, files, source = "", growth }: Portal, env: Env) {
  const siteKey = env.TURNSTILE_SITE_KEY;
  const controls = async (action: string) => `
<input type="hidden" name="challenge" value="${await challenge(env, path + "/" + action)}">
<div hidden><label>Leave blank<input name="website" tabindex="-1" autocomplete="off"></label></div>
${siteKey ? `<div class="cf-turnstile" data-sitekey="${escapeHtml(siteKey)}" data-action="${action}"></div>` : ""}`;
  if (build) build = escapeHtml(build);
  const intro = (notice ? `<p class="notice" role="status">${escapeHtml(notice)}</p>` : "") +
    (staging ? `<p>Builds staging soon. ${build ? "Your access is ready. Check back here for downloads." : "Join the waitlist or claim your invite now."}</p>` : "");
  if (!build) return page(title, `${intro}
<div class="grid"><section><h2>Enter Invite Code</h2>
<form method="post" action="${path}/unlock">
${await controls("unlock")}
<label>Invite code<input name="code" type="password" autocomplete="one-time-code" maxlength="256" required></label>
<button>Unlock downloads</button></form>
<p>Got a personal link? Open it directly to claim access and enable pairing. <a href="${path}/claim">Already claimed?</a></p>
</section><section><h2>Join Beta Waitlist</h2>
<form method="post" action="${path}/waitlist">
${await controls("waitlist")}
<input type="hidden" name="source" value="${escapeHtml(source)}">
<label>Email<input type="email" name="email" autocomplete="email" maxlength="254" required></label>
<label>Operating system<select name="platform" required><option value="">Select your OS</option>
<option value="macos">macOS</option><option value="windows">Windows</option><option value="linux">Linux</option></select></label>
<label>Controller or keyboard<input name="controller" maxlength="200" required></label>
<label>Which game discs do you legally own?<textarea name="discs" rows="2" maxlength="500" required></textarea></label>
<p>List titles only. No ROMs or disc uploads. We’ll email you if a spot opens.</p>
<label>What's the #1 thing you want to test or see fixed? (optional)<input name="qualifier" maxlength="400"></label>
<button>Join waitlist</button></form></section></div>`, `
${browserPost}
for (const form of document.querySelectorAll("main form")) {
  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector("button");
    button.disabled = true;
    const message = document.createElement("output");
    form.append(message);
    try {
      const result = await submitHere(form.action, new FormData(form));
      if (result.type === "opaqueredirect") return location.replace("${path}");
      if (result.ok) {
        form.reset();
        message.textContent = await result.text();
        return;
      }
      message.textContent = result.status === 401 ? "Invitation not accepted." :
        result.status === 429 ? "Too many attempts. Please wait and try again." : "Could not submit. Check your details.";
    } catch {
      message.textContent = "Could not submit.";
    }
    const reload = document.createElement("a");
    reload.href = location.pathname;
    reload.textContent = " Reload for a new form.";
    message.append(reload);
  };
}`, status, !!siteKey);

  const count = growth?.referralsRemaining ?? 0;
  const invite = count > 0 ? `<section><h2>Invite a friend</h2>
<p>Share each private link with one friend. Passes left <strong id="remaining">${count}</strong></p>
<button id="invite">Create private link</button><output id="inviteStatus"></output></section>` : "";
  const pmf = growth?.pmfEligible ? `<section><h2>How would you feel if you couldn't play this tomorrow?</h2>
<div id="rating"><label>What's #1 missing? (optional)<input id="missing" maxlength="500"></label>
<button value="very_disappointed">Very disappointed</button>
<button value="somewhat_disappointed">Somewhat</button>
<button value="not_disappointed">Not really</button></div><output id="ratingStatus"></output></section>` : "";
  const links = files?.map(({ name, size }) => `<div class="file"><a href="${path}/files/${escapeHtml(name)}" download>${escapeHtml(name)}</a>
<small>${size < 1048576 ? size + " B" : (size / 1048576).toFixed(1) + " MiB"}</small></div>`).join("");
  return page(title, `${intro}
<section><h2>Downloads · ${build}</h2>${links || "No files available yet."}</section>
${invite || pmf ? `<div class="grid">${invite}${pmf}</div>` : ""}
<div class="grid"><div><section><h2>Quick start</h2>
<ol><li>Download the archive for your OS and processor. Check its SHA-256 against SHA256SUMS when available.</li>
<li>Extract the entire archive into a new folder and launch ${escapeHtml(title)}.</li>
<li>Import your own game data locally, then check your controls before the first race.</li></ol></section>
<section><h2>Pair your game</h2>
<p>Claim your personal link in this browser first. Enter the code in the game within ten minutes. Reporting starts off.</p>
<button id="pair">Get 10-char Pairing Code</button><output id="ticket"></output><output id="help"></output></section></div>
<section><h2>Report Bug / Feedback</h2>
<form id="report" method="post" enctype="multipart/form-data" action="${path}/feedback">
${await controls("feedback")}
<label>Type<select name="category"><option value="bug">Bug</option><option value="feature">Suggestion</option></select></label>
<label>Summary<input name="summary" required maxlength="200"></label>
<label>Steps, platform and what happened<textarea name="details" rows="4" maxlength="8000"></textarea></label>
<label>Diagnostics (optional)<input type="file" name="diagnostics" accept=".json,application/json"></label>
<p>JSON only, up to 64 KiB. We keep event types, known error signatures, timings and counts. Leave private details out of your report.</p>
<button>Send feedback</button><output id="receipt"></output></form></section></div>`, `
${helpers}
byId("invite")?.addEventListener("click", async function() {
  this.disabled = true;
  const status = byId("inviteStatus");
  try {
    const result = await post("${path}/referrals", {});
    byId("remaining").textContent = result.remaining;
    const link = document.createElement("output");
    link.textContent = result.joinLink;
    status.before(link);
    status.textContent = "";
    if (!result.remaining) return this.remove();
  } catch {
    status.textContent = "Could not create a link. Please try again later.";
  }
  this.disabled = false;
});
const choices = document.querySelectorAll("#rating button");
for (const choice of choices) choice.addEventListener("click", async () => {
  for (const button of choices) button.disabled = true;
  try {
    await post("${path}/pmf", { score: choice.value, missing: byId("missing").value.trim() });
    byId("rating").remove();
    byId("ratingStatus").textContent = "Thanks for sharing.";
  } catch {
    byId("ratingStatus").textContent = "Could not send your answer. Please try again later.";
    for (const button of choices) button.disabled = false;
  }
});
byId("pair").onclick = async function() {
  this.disabled = true;
  byId("ticket").textContent = byId("help").textContent = "";
  try {
    const result = await post("${path}/pair-ticket", {});
    byId("ticket").textContent = result.ticket;
  } catch (error) {
    byId("help").textContent = error.message === "rate_limit" ? "Wait ten minutes and try again." :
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
    this.reset();
    byId("receipt").textContent = result.attachmentStored === false ?
      "Report received. The diagnostics could not be stored." : "Thanks! Your report was received.";
  } catch {
    byId("receipt").textContent = "Could not send. Check the form, JSON records and your session, then reload.";
  }
  const reload = document.createElement("a");
  reload.href = location.pathname;
  reload.textContent = " Reload for a new form.";
  byId("receipt").append(reload);
};`, status, !!siteKey);
}

export function privacyPage() {
  return page("Beta privacy", `
<section><h2>Your game data stays on your device</h2>
<p>This covers WipEout Forever and Ridge Racer Forever. We collect zero ROM bytes and zero disc contents.
We ask for titles only. Pairing does not upload game files, disc images, paths or raw logs.
Keep personal details, keys and game data out of text fields and diagnostics.</p>
<p>Our beta records contain zero raw IP addresses from connection headers. Cloudflare Workers must process
your IP to deliver requests and limit abuse. Cloudflare infrastructure and security logs may contain it.
We do not add it to tester records, forward it as a client field or send it to Siteverify.
If Turnstile is enabled, your browser contacts Cloudflare for a bot check, including network and browser signals.
We check the response token, hostname and action.</p></section>
<section><h2>What we receive and why</h2>
<p>The site Worker uses Cloudflare D1 for abuse prevention. It keeps a keyed digest of the address per action,
a count and an expiry, plus random used form IDs and keyed pairing ticket digests for up to ten minutes. Forms send a signed timestamp, ID, blank spam trap and
an optional Turnstile response. Limits reset after one minute or 15 minutes for failed unlocks.
Form IDs expire after two hours. Later requests clear expired rows.</p>
<p>The LaunchOps Worker keeps beta records in D1, including IDs, game and timestamps.</p>
<ul>
<li>Waitlist — email, operating system, controller or keyboard and disc titles, to select testers and send
invitations. We may also save the signup source from your link and your optional answer about what you want to test.
Signing up again can update your entry. We track invitation, access and delivery status.
When configured, MXroute SMTP handles recipient addresses and mail content, including invitation links and updates.</li>
<li>Friend referral passes — LaunchOps tracks passes you create, optional labels, redemptions and remaining
invites. Anyone with a private link can use it. Share it only with the intended friend.</li>
<li>Optional PMF ratings — we use your answer about losing access, any missing feature you describe and
the build when available to understand what matters to testers.</li>
<li>Access — your invite code or personal link token is checked against a hash. The link fragment is removed
from the address bar and submitted only when you click. Signed, secure, HTTP-only cookies last up to seven days
and hold access proofs for claims, pairing or downloads. Cookies may include a code or link hash, a signed session, expiry time and a browser credential. We track uses and revocations. A full archive download
can record the build, filename and time, linked to a tester for invite codes. Private R2 bucket
<code>forever-beta-builds</code> holds the release files.</li>
<li>Feedback — category, severity if supplied, summary, details, build, platform or client, report status
and links to your tester, installation or session where available. When enabled, Cloudflare Workers AI uses
report text, game, category, severity, platform and client for bug triage. We can save its summary and subsystem.
Configured team alerts may include report excerpts, ID, build, severity, platform and subsystem.</li>
<li>Optional diagnostics — portal uploads are parsed in memory. We keep only reconstructed events, never the
original file or filename. Private R2 bucket <code>launchops-attachments</code> stores attachments and diagnostic
bundles. Each bundle allows up to 200 records and 64 KiB of JSON. Records contain kind (open, background,
close, interrupted, hang, error or crash), optional registered error signature, elapsed or duration milliseconds
and count.</li></ul></section>
<section><h2>Optional in-game pairing</h2>
<p>A single-use ticket lasts ten minutes. Pairing creates an installation ID with platform, invite link,
game-specific credential hash and pairing time. Your client sends a ticket and credential hash to pair, then a bearer credential on authenticated requests. Connecting this browser also creates an installation. We check the credential
for access, updates and fix notices. We store consent choices, version and time. You can unpair to revoke access.</p>
<p>Journey reporting and automatic diagnostics both start off. With journey consent, batches of up to 50 events
(32 KiB) send session ID, build, sequence, event and receipt times, kind (open, milestone, background, close,
interrupted, crash or error), optional registered milestone, error signature and elapsed milliseconds.
Automatic diagnostics require separate consent. An explicit report can include a bundle even with that switch off.
Bundles include session, build and receipt time, with report ID for submitted bundles.</p></section>
<section><h2>Retention and deletion</h2>
<p>LaunchOps schedules hourly cleanup of journey events and automatic diagnostics after 30 days and
diagnostic bundles submitted through a paired client after 90 days. These timers do not cover waitlist,
access, delivery or feedback records. Attachments submitted with an invite code stay with the report.</p>
<p>To leave the beta or request deletion, email <a href="mailto:hello@retroportingtoolkit.com">hello@retroportingtoolkit.com</a>
from the waitlist address and name the game. Do not send your invite or pairing code. Once we verify the request,
we remove linked tester records, installations, reports and files. Anonymous spent-code records and fingerprints
remain to prevent reuse. Unpairing alone does not erase earlier reports.</p></section>`);
}
