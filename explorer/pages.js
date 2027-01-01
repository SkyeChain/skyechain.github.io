// One function per kind of page. Each gives the elements to show.
"use strict";
/** A list that grows with a button. `load(cursor)` gives [elements, next cursor]. */
function growing(load, label) {
  const box = el("div"), more = el("button", { type: "button" }, label), problem = el("p", { role: "alert" });
  let next = null;
  const step = async (first) => {
    more.disabled = true;
    try {
      const [part, cursor] = await load(next);
      problem.replaceChildren();
      box.append(...part);
      next = cursor;
      more.hidden = next === null;
    } catch (e) {
      if (first) throw e;
      problem.replaceChildren("The node did not answer. Try again.");
    }
    more.disabled = false;
  };
  more.addEventListener("click", () => step(false));
  return step(true).then(() => [box, problem, more]);
}

const blockRows = (blocks) => table("Blocks", ["Block", "Made", "By", "Actions", "Signatures"],
  blocks.map((b) => [blockLink(b.height), when(b.time), player(b.proposer), num(b.actions), num(b.signatures)]));
const actionRows = (list, dated) => table("Actions", [...(dated ? ["Block", "Made"] : []), "Player", "Action", "Details"],
  list.map((t) => [...(dated ? [blockLink(t.height), when(t.time)] : []), player(t.from), t.action, details(t.details)]));

function kept(first) {
  return first > 1 ? note(`This node has blocks from ${num(first)} on. Older ones were pruned, or it joined after them.`) : null;
}

const pages = {
  async ""() {
    const s = await get("/status");
    const figures = el("div"), latest = el("div");
    const show = (s, page) => {
      figures.replaceChildren(pairs([["Newest block", num(s.height)], ["Players", num(s.players)], ["Gold in the realm", num(s.supply)],
        ["Actions waiting", num(s.waiting)], ["State fingerprint", s.root, true]]));
      latest.replaceChildren(blockRows(page.blocks));
    };
    const first = await get("/blocks?limit=20");
    show(s, first);
    live = async () => {
      if (!status || latest.contains(document.activeElement)) return;
      const page = await get("/blocks?limit=20");
      if (status) show(status, page);
    };
    const older = first.before === null ? [] : [el("p", {}, link("before/" + first.before, "Show older blocks"))];
    return [figures, el("h2", {}, "Latest blocks"), latest, ...older, kept(first.first_block)];
  },
  async before(h) {
    if (!/^\d{1,15}$/.test(h)) return missing("That page", "The address is not a block height.");
    const p = await get("/blocks?limit=50&before=" + h);
    if (!p.blocks.length) return [...missing("Older blocks", "This node has none before ", num(h), "."), kept(p.first_block)];
    return [el("h2", {}, "Older blocks"), blockRows(p.blocks),
      p.before === null ? kept(p.first_block) : el("p", {}, link("before/" + p.before, "Show older blocks"))];
  },
  async block(h) {
    if (!/^\d{1,15}$/.test(h)) return missing("That block", "A block is found by its height, which is a whole number.");
    let b;
    try { b = await get("/blocks/" + h); } catch (e) {
      if (e.code !== 404) throw e;
      const s = await get("/status"), first = s.first_block ?? 1;
      if (Number(h) > s.height) return missing(`Block ${num(h)}`, `The newest block on this node is ${num(s.height)}.`);
      if (Number(h) < 1) return missing(`Block ${num(h)}`, "The first block has the height 1.");
      return missing(`Block ${num(h)}`, `This node has blocks ${num(first)} to ${num(s.height)}. Older ones were pruned, or it joined after them.`);
    }
    const actions = b.actions ? await growing(async (from) => {
      const p = from === null ? b : await get(`/blocks/${h}?from=${from}`);
      return [[actionRows(p.list, false)], p.next];
    }, "Show more actions") : [el("p", {}, "No player did anything in this block.")];
    return [el("h2", {}, `Block ${num(b.height)}`),
      pairs([["Made", new Date(b.time).toLocaleString()], ["By", player(b.proposer)], ["Signatures", num(b.signatures)], ["Round", num(b.round)],
        ["Proofs of cheating", num(b.evidence)], ["Block id", b.id, true], ["Previous block", b.previous, true], ["State before this block", b.root, true]]),
      el("p", {}, b.height > 1 ? link("block/" + (b.height - 1), "Previous block") : null, " ", link("block/" + (b.height + 1), "Next block")),
      el("h2", {}, some(b.actions, "action")), ...actions,
      note("Items and heroes are shown as they are now, not as they were in this block.")];
  },
  async player(who) {
    if (!/^[A-Za-z0-9_]{1,40}$/.test(who)) return missing("That player", "Names use letters, digits and underscores.");
    let p;
    try { p = await get("/players/" + who); } catch (e) {
      if (e.code !== 404) throw e;
      return missing("That player", "This node knows no player with the name or address ", el("code", {}, who), ".");
    }
    const at = "/players/" + p.address;
    const owned = (what) => growing(async (from) => {
      const l = await get(`${at}/${what}?from=${from || 0}`);
      return [[l.total ? things(l.list) : el("p", {}, `No ${what}.`)], l.next];
    }, `Show more ${what}`);
    const history = growing(async (before) => {
      const l = await get(`${at}/history${before === null ? "" : "?before=" + before}`);
      const end = l.before === null;
      return [[l.list.length ? actionRows(l.list, true) : null,
        note(end ? `Searched down to block ${num(l.searched_to)}, the oldest this node has.` : `Searched down to block ${num(l.searched_to)}.`)].filter(Boolean), l.before];
    }, "Search older blocks");
    const [heroes, items, past] = await Promise.all([owned("heroes"), owned("items"), history]);
    return [el("h2", {}, p.name),
      pairs([["Gold", num(p.gold)], ["Party power", num(p.power)], ["Level", num(p.level)], ["Hunting on stage", num(p.stage)], ["Highest stage", num(p.best)],
        ["Kills", num(p.kills)], ["Codex", `${some(p.monsters, "star")}, ${some(p.met, "hero", "heroes")}, ${some(p.designs, "design")}`], ["Talent points earned", num(p.points)], ["Summon tickets", num(p.tickets)], ["Staked gold", num(p.stake || 0)],
        ["Shards", p.shards.map((s) => `${s.realm} ${num(s.count)}`).join(", ")], ["Address", p.address, true]]),
      el("h2", {}, "Talents"),
      p.talents.length ? el("p", {}, p.talents.map((t) => `${t.talent} ${t.rank}/${t.of}`).join(", ")) : el("p", {}, "None yet."),
      el("h2", {}, "Materials and consumables"),
      p.goods.length ? el("p", {}, p.goods.map((g) => `${num(g.count)} ${g.good}`).join(", ")) : el("p", {}, "None."),
      el("h2", {}, "Party"), p.party.length ? things(p.party) : el("p", {}, "Nobody is in the party."),
      el("h2", {}, some(p.heroes, "hero", "heroes")), ...heroes,
      el("h2", {}, `${some(p.items, "item")} in the bag`), note("Gear that heroes wear is counted with them. Crates hold materials and consumables."), ...items,
      el("h2", {}, "Actions"), note("What this player signed, was sent or was offered. The ledger does not record results such as drops."), ...past];
  },
  async signers() {
    const s = await get("/signers");
    const need = Math.floor(2 * s.seats / 3) + 1;
    const state = (v) => v.banned ? el("span", { class: "bad" }, "Banned for signing twice")
      : v.resting ? el("span", { class: "bad" }, "Resting after being away")
        : v.votes === null ? "Invited, not signing yet"
          : v.missed ? el("span", {}, `Missed the last ${some(v.missed, "block")}`) : el("span", { class: "fine" }, "Signing");
    return [el("h2", {}, "Signers"),
      el("p", {}, s.open ? "Staking is open to everyone. Votes are weighted by stake."
        : `Signing is by invitation, one vote each. ${some(s.seats, "seat")} taken, and ${num(need)} must agree to change anything.`),
      table("Signers", ["Player", "State", "Votes", "Staked gold", "Blocks made"],
        s.signers.map((v) => [player(v.player), state(v), v.votes === null ? "0" : `${num(v.votes)} of ${num(s.total_votes)}`, num(v.stake || 0), num(v.blocks || 0)])),
      el("h2", {}, "Motions"),
      s.motions.length ? table("Motions", ["Motion", "Agreed", "Signers who agreed"],
        s.motions.map((m) => [m.player ? el("span", {}, m.motion + " ", player(m.player)) : m.motion, `${m.agreed.length} of ${need} needed`,
          el("span", {}, m.agreed.flatMap((a, i) => i ? [", ", player(a)] : [player(a)]))])) : el("p", {}, "Nothing is being voted on.")];
  },
  async market() {
    const list = (path, name, heads, row) => growing(async (after) => {
      const l = await get(path + (after === null ? "" : "?after=" + after));
      return [[l.list.length ? table(name, heads, l.list.map(row)) : el("p", {}, `There are no ${name.toLowerCase()} right now.`)], l.after];
    }, `Show more ${name.toLowerCase()}`);
    const side = (all, gold) => el("div", {}, all.map(thing), gold ? some(gold, "gold", "gold") : null, all.length || gold ? null : "Nothing");
    const [auctions, offers] = await Promise.all([
      list("/auctions", "Auctions", ["For sale", "Seller", "Highest bid", "Buy now", "Ends"], (a) => [thing(a.asset), player(a.seller),
        a.bidder ? el("span", {}, `${num(a.bid)} by `, player(a.bidder)) : `None, starts at ${num(a.start)}`, a.buyout === null ? "No" : num(a.buyout), when(a.ends)]),
      list("/offers", "Offers", ["From", "To", "Gives", "Wants", "Ends"], (o) => [player(o.from), o.to ? player(o.to) : "Anyone",
        side(o.give, o.give_gold), side(o.want, o.want_gold), when(o.ends)])]);
    return [el("h2", {}, "Auctions"), note("All prices are in game gold. Oldest listings first."), ...auctions, el("h2", {}, "Direct offers"), ...offers];
  },
  /** A number can be a height and a player's name, so both are tried. */
  async search(q) {
    const tries = [];
    if (/^\d{1,15}$/.test(q)) tries.push(["block/" + Number(q), "/blocks/" + Number(q), `Block ${num(q)}`]);
    if (/^[A-Za-z0-9_]{1,40}$/.test(q)) tries.push(["player/" + q, "/players/" + q, `Player ${q}`]);
    const found = (await Promise.all(tries.map(([to, path, name]) => get(path).then(() => [to, name], (e) => {
      if (e.code !== 404) throw e;
    })))).filter(Boolean);
    if (found.length === 1) { location.replace("#/" + found[0][0]); return []; }
    if (found.length) return [el("h2", {}, "Two matches"), el("ul", {}, found.map(([to, name]) => el("li", {}, link(to, name))))];
    // Says whether the height is too new or was pruned.
    if (tries.length === 2) return [...await pages.block(q), el("p", {}, "No player has that name either.")];
    return missing("That", "No block, player name or address on this node matches ", el("code", {}, q), ".");
  },
};
