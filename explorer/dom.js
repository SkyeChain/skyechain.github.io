// Everything a node reports is untrusted, so it only ever reaches the page as text nodes.
"use strict";
const RARITY = ["Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythic"];
const REALM = ["Verdant", "Hollow", "Ember", "Frost", "Skye"];
const RANK = ["F", "E", "D", "C", "B", "A", "S", "SS", "SSS"];
const FACES = ["Knight", "Ranger", "Mage"];
const LABEL = { asset: "for sale", start: "starts at", buyout: "buy now", seconds: "for" };

function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) e.setAttribute(k, v);
  e.append(...kids.flat().filter((k) => k !== null && k !== undefined));
  return e;
}
const num = (n) => Number(n).toLocaleString("en-US");
const link = (to, text) => el("a", { href: "#/" + to }, String(text));
const player = (p) => p ? link("player/" + p.address, p.name || p.address.slice(0, 12)) : "unknown";
const blockLink = (h) => link("block/" + h, num(h));
const some = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + "s"}`;

function span(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return some(s, "second");
  if (s < 5400) return some(Math.round(s / 60), "minute");
  if (s < 129600) return some(Math.round(s / 3600), "hour");
  return some(Math.round(s / 86400), "day");
}
const when = (ms) => el("time", { datetime: new Date(ms).toISOString(), title: new Date(ms).toLocaleString() },
  ms > Date.now() ? "in " + span(ms - Date.now()) : span(Date.now() - ms) + " ago");

/** An item or a hero, with its picture from the game. */
function thing(a) {
  if (a.gone) return el("span", { class: "thing dim" }, `No. ${num(a.id)}, no longer exists`);
  if (a.item) {
    const art = a.type.toLowerCase(), plus = a.plus ? ` +${a.plus}` : "";
    return el("span", { class: "thing" },
      el("span", { class: `item ${art} col-${Number(a.rarity)} row-${Number(a.realm)}`, "aria-hidden": "true" }),
      el("span", {}, el("span", { class: `rarity-${Number(a.rarity)}` }, a.item + plus), el("br"),
        el("small", { class: "dim" }, `${RARITY[a.rarity]} ${art}, ${num(a.power)} power`)));
  }
  if (a.good) {
    // The sheet starts with the first material, after five kinds of shards.
    const i = a.number - 5;
    return el("span", { class: "thing" },
      i >= 0 ? el("span", { class: `good col-${i % 6} row-${Math.floor(i / 6)}`, "aria-hidden": "true" }) : null,
      el("span", {}, el("span", { class: `rarity-${Number(a.rarity)}` }, a.good), el("br"), el("small", { class: "dim" }, `A crate of ${num(a.count)}`)));
  }
  const face = FACES.indexOf(a.hero);
  return el("span", { class: "thing" },
    face >= 0 ? el("span", { class: `portrait face-${face}`, "aria-hidden": "true" })
      : el("img", { class: "portrait", src: `../art/portrait_${a.hero.toLowerCase()}.png`, alt: "", width: 48, height: 48 }),
    el("span", {}, el("span", { class: `rank-${RANK.indexOf(a.rank)}` }, `${a.hero} [${a.rank}]`), el("br"),
      el("small", { class: "dim" }, `Level ${num(a.level)}, ${num(a.power)} power${a.gear.length ? `, ${some(a.gear.length, "piece")} of gear` : ""}`)));
}
const things = (list) => el("ul", { class: "things" }, list.map((a) => el("li", {}, thing(a))));

/** Any value in an action: a player, an item or hero, a list of them, or plain text. */
function value(key, v) {
  if (Array.isArray(v)) return v.length ? v.map(thing) : "nothing";
  if (v && typeof v === "object") return "address" in v ? player(v) : thing(v);
  if (key === "seconds") return span(v * 1000);
  return typeof v === "number" ? num(v) : String(v);
}
function details(d) {
  const out = [];
  for (const [k, v] of Object.entries(d)) {
    if (v === null) continue;
    out.push(el("div", {}, el("span", { class: "dim" }, (LABEL[k] || k.replaceAll("_", " ")) + " "), value(k, v)));
  }
  return out;
}

function table(name, heads, rows) {
  return el("table", { class: "stack" }, el("caption", { class: "hidden" }, name),
    el("thead", {}, el("tr", {}, heads.map((h) => el("th", { scope: "col" }, h)))),
    el("tbody", {}, rows.map((r) => el("tr", {}, r.map((c, i) => el("td", { "data-label": heads[i] }, c))))));
}
const pairs = (all) => el("dl", { class: "pairs" }, all.map(([k, v, long]) =>
  el("div", long ? { class: "long" } : {}, el("dt", {}, k), el("dd", long ? { class: "hash" } : {}, v))));
const note = (...text) => el("p", { class: "dim" }, ...text);
