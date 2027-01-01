// Which node is read, how it is doing, and which page is open.
"use strict";
const $ = (id) => document.getElementById(id);
const HERE = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;
const usual = document.querySelector("meta[name=skyechain-node]").content;
let node = usual;
try { node = localStorage.getItem("node") || usual; } catch { /* storage is off */ }
if (!HERE.test(node)) node = usual;

class Problem extends Error {
  constructor(code) { super(String(code)); this.code = code; }
}
async function get(path) {
  let r;
  try { r = await fetch(node + path, { signal: AbortSignal.timeout(12000), credentials: "omit", redirect: "error" }); }
  catch { throw new Problem(0); }
  if (!r.ok) throw new Problem(r.status);
  try { return await r.json(); } catch { throw new Problem(0); }
}

let status = null;
function say(cls, state, ...about) {
  $("source").className = "source " + cls;
  // Only on a change, or screen readers would repeat it every few seconds.
  if ($("state").textContent !== state) $("state").textContent = state;
  $("about").replaceChildren("Reading from ", HERE.test(node) ? el("code", {}, node) : "one of our nodes", ...about);
}
async function refresh() {
  const asked = node;
  let s = null;
  try { s = await get("/status"); } catch { /* shown below */ }
  if (asked !== node) return;
  const back = !status && s;
  status = s;
  if (!s) return say("off", "No node reachable.", ". Nothing on this page is up to date until a node answers.");
  const history = s.archive ? "It keeps every block it receives." : "It removes old blocks as new ones arrive.";
  const about = [`, realm ${s.realm}, network ${s.network.slice(0, 16)}, ${some(s.peers, "peer")}. This page only shows what that node reports. ${history}`];
  if (s.fault) say("off", `This node cannot follow the network. It stopped at block ${num(s.height)}.`, ...about);
  else if (!s.synced) say("wait", `Still syncing, or the realm is paused. This node's newest block is ${num(s.height)}, from ${span(Date.now() - s.time)} ago.`, ...about);
  else say("fine", "Connected and up to date.", ...about);
  return back;
}

function unreachable() {
  if (!HERE.test(node)) return [el("h2", {}, "No node reachable"), el("p", {}, "The node this page reads did not answer. The page tries again by itself.")];
  return [el("h2", {}, "No node reachable"),
    el("p", {}, "Nothing answered at ", el("code", {}, node), ". Start a node with its explorer port open, and this page connects by itself:"),
    el("pre", {}, el("code", {}, `target/release/skyechain-node --dir my-node --join HOST --api ${new URL(node).port || 80}`)),
    el("p", {}, el("a", { href: "../wiki/node.html#explorer" }, "Read how to run the explorer"))];
}
const missing = (what, ...why) => [el("h2", {}, `${what} was not found`), el("p", {}, ...why)];

let turn = 0, live = null;
async function show(focus) {
  const mine = ++turn;
  live = null;
  let [name = "", arg = ""] = (location.hash.startsWith("#/") ? location.hash.slice(2) : "").split("/");
  try { arg = decodeURIComponent(arg); } catch { /* looked up as typed */ }
  const tab = { signers: "#/signers", market: "#/market" }[name] || "#/";
  for (const a of document.querySelectorAll(".tabs a")) a.getAttribute("href") === tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  const view = $("view");
  view.setAttribute("aria-busy", "true");
  let out;
  try {
    out = Object.hasOwn(pages, name) ? await pages[name](arg) : missing("That page", "There is nothing at this address.");
  } catch (e) {
    if (!(e instanceof Problem)) console.error(e);
    out = e.code === 0 ? unreachable()
      : [el("h2", {}, "The node could not answer"), el("p", {}, e.code ? `It replied with error ${e.code}.` : "Its answer could not be read. The page and the node may be from different versions.")];
  }
  // Someone clicked on while this was loading.
  if (mine !== turn) return;
  view.removeAttribute("aria-busy");
  view.replaceChildren(...out.filter(Boolean));
  const title = view.querySelector("h2");
  if (focus && title) { title.tabIndex = -1; title.focus(); }
}

$("address").value = node;
$("node").addEventListener("submit", async (e) => {
  e.preventDefault();
  const wanted = $("address").value.trim().replace(/\/+$/, "");
  if (wanted !== usual && !HERE.test(wanted)) {
    $("address").setCustomValidity("This page may only read a node on this computer, such as http://127.0.0.1:26680");
    $("address").reportValidity();
    return;
  }
  node = wanted;
  try { localStorage.setItem("node", node); } catch { /* storage is off */ }
  status = null;
  await refresh();
  show(false);
});
$("address").addEventListener("input", () => $("address").setCustomValidity(""));
$("search").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = $("query").value.trim();
  const to = "#/search/" + encodeURIComponent(q);
  if (q && location.hash === to) show(true);
  else if (q) location.hash = to;
});
// "#main" is the skip link, not a page of the explorer.
addEventListener("hashchange", () => { if (/^(#\/|$)/.test(location.hash)) show(true); });

// A node of ours is paid for by the request, one on this computer is not.
const pause = () => HERE.test(node) ? 4000 : 12000;
async function tick() {
  if (!document.hidden) {
    const back = await refresh();
    if (back) show(false);
    else if (live) await live().catch(() => {});
  }
  setTimeout(tick, pause());
}
refresh().then(() => show(false)).then(() => setTimeout(tick, pause()));
