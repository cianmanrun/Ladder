import { bigLadder, closeUp, usd, num, solTxt, at, RUNGS } from "./ladder.js";
const $ = s => document.querySelector(s), put = (el, v) => { if (el.textContent !== v) el.textContent = v; }, html = (el, v) => { if (el._h !== v) { el._h = v; el.innerHTML = v; } }, tx = s => `https://solscan.io/tx/${s}`, link = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`, full = v => Math.round(v).toLocaleString("en-US"), pct = v => v >= 10 ? v.toFixed(1) + "%" : v.toFixed(2) + "%", GAS = .008;
let d = JSON.parse($("#d0").textContent), skew = d.now - Date.now(), range = "1h", chart = null, sel = null, shown = 10, seen = null, capNow = 0, tween = 0, lost = 0, busy = false; const M = d.mint;
const ago = t => { const s = Math.max(0, Math.round((d.now - t) / 1000)); return s < 60 ? s + "s ago" : s < 3600 ? Math.floor(s / 60) + "m ago" : s < 86400 ? Math.floor(s / 3600) + "h ago" : Math.floor(s / 86400) + "d ago"; }, when = t => new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const big = bigLadder($("#big"), r => { sel = sel === r ? null : r; detail(); }), draw = closeUp($("#chart"));
{ const p = $("#pic"); p.src = "../.." + d.pic; put($("#name"), d.name); if (d.about) { put($("#about"), d.about); $("#about").hidden = false; } const m = $("#meta"); m.textContent = d.symbol; const a = (h, t) => { const e = document.createElement("a"); e.href = h; e.target = "_blank"; e.rel = "noopener"; e.textContent = t; m.append(e); }; a("https://pump.fun/coin/" + M, "pump.fun"); if (d.cx && /^https:\/\//i.test(d.cx)) a(d.cx, "X"); const b = document.createElement("button"); b.type = "button"; b.textContent = "Copy address"; b.addEventListener("click", async () => { let ok = false; try { await navigator.clipboard.writeText(M); ok = true; } catch { /* not allowed */ } b.textContent = ok ? "Copied" : M; if (ok) setTimeout(() => { b.textContent = "Copy address"; }, 1400); }); m.append(b); put($("#ft"), M); }
function showCap(v) { cancelAnimationFrame(tween); const a = capNow || v, t0 = performance.now(), step = t => { const k = Math.min(1, (t - t0) / 450); capNow = a + (v - a) * (1 - (1 - k) ** 3); put($("#cap"), "$" + full(capNow)); if (k < 1) tween = requestAnimationFrame(step); }; if (document.hidden || a === v) { capNow = v; put($("#cap"), "$" + full(v)); } else tween = requestAnimationFrame(step); }
function detail() {
  const r = sel, box = $("#rung"); big.select(sel); if (r === null) return html(box, "<b>The whole climb</b>Black is climbed, grey is still to go. Click a rung to see its story."); const x = d.reached?.[r], head = `<b>Rung ${r + 1}, ${usd(at(r))}</b>`; if (!x) { const n = r - d.on; return html(box, head + `Not climbed yet.${n > 0 ? ` ${n} rung${n > 1 ? "s" : ""} above where it is now.` : ""}`); }
  html(box, `${head}First climbed ${when(x.at)}. ${x.n ? link(tx(x.last), num(x.burned) + " coins") + " burned here." : ""}`);
}
function trades() {
  const l = d.moves; put($("#ts"), l.length ? `${d.buys} buy${d.buys === 1 ? "" : "s"} for ${solTxt(d.spent)} SOL and ${d.burns} burn${d.burns === 1 ? "" : "s"}, ${pct(d.burned / 1e7)} of all coins gone for good.` : "Nothing yet. It buys 10% under the high, once people have traded enough to earn it some fees."); const key = m => m.at + m.k;
  html($("#tb"), l.length ? `<div class="tr hd"><span>When</span><span></span><span>Why</span><span class="n">Coins</span><span class="n">SOL</span><span></span></div>` + l.slice(0, shown).map(m => `<div class="tr${seen && !seen.has(key(m)) ? " new" : ""}"><span class="t" data-t="${m.at}"></span><b class="k">${m.k === "buy" ? "Bought" : "Burned"}</b><span class="w">${m.k === "buy" ? `${m.down}% under the ${usd(m.high)} high` : `Climbed onto ${usd(at(m.rung))}`}</span><span class="n c">${num(m.n)}<i> coins</i></span><span class="n a">${m.k === "buy" ? solTxt(m.sol) + "<i> SOL</i>" : ""}</span><span class="n l">${link(tx(m.sig), "Solscan")}</span></div>`).join("") : `<p class="none">Watching every trade.</p>`);
  seen ||= new Set(); for (const m of l) seen.add(key(m)); $("#more").hidden = l.length <= shown; for (const e of document.querySelectorAll("[data-t]")) put(e, ago(+e.dataset.t));
}
function show() {
  const left = RUNGS - 1 - d.on; showCap(d.cap); put($("#where"), d.on < 0 ? "Market cap, just under the first rung" : left ? `Market cap, on rung ${d.on + 1} of ${RUNGS}` : "It made it"); big.best(d.best); if (d.cap) big.you(d.cap); const b = d.waiting.find(w => !w.done) || d.waiting[0], nr = Math.min(RUNGS - 1, d.on + 1), follow = s => link(tx(s), "Follow it on Solscan");
  if (d.busy?.k === "buy") { put($("#nb"), "Buying now"); html($("#nbt"), follow(d.busy.sig)); } else { put($("#nb"), usd(b.usd)); put($("#nbt"), `${Math.round(b.down)}% under the ${usd(d.high)} high. ${b.spend >= .003 ? `Spends ${solTxt(b.spend)} SOL.` : "Waiting for more fees to come in."}`); }
  if (d.busy?.k === "burn") { put($("#nf"), "Burning now"); html($("#nft"), follow(d.busy.sig)); } else { put($("#nf"), usd(at(nr))); put($("#nft"), d.held >= 1 ? `The next rung up. Burns the ${num(d.held)} coins it holds, ${pct(d.held / 1e7)} of all coins.` : "The next rung up. Burns whatever it buys before then."); }
  if (chart) { const L = chart.line, t = Math.floor(d.capAt / 1000); if (!L.length || t > L.at(-1)[0]) L.push([t, d.cap]); else L[L.length - 1][1] = d.cap; draw({ ...chart, waiting: d.waiting, burn: d.held >= 1 ? `burn ${num(d.held)}` : "next burn" }); }
  detail(); trades(); put($("#p1"), solTxt(d.ready)); put($("#p2"), full(d.held)); put($("#p3"), full(d.supply));
  html($("#wl"), link("https://solscan.io/account/" + d.wallet, "Its wallet") + link("https://solscan.io/token/" + M, "The coin") + (d.sig ? link(tx(d.sig), "The launch") : "") + `<span>${solTxt(d.fees)} SOL of fees collected, ${solTxt(d.toLadder)} of it sent to Ladder's market maker.</span>`);
}
// ---------- your browser asks Solana itself ----------
const RPC = "https://solana-rpc.publicnode.com"; async function ask(method, params) { for (let i = 0; i < 6; i++) { try { const j = await (await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json(); if (j.result !== undefined) return j.result; } catch { /* busy: ask again */ } await new Promise(r => setTimeout(r, 400 * 2 ** i)); } throw new Error("busy"); }
$("#go").addEventListener("click", async () => {
  if (busy) return; busy = true; $("#go").disabled = true; put($("#say"), "Asking Solana…"); try { const u64 = (b, i) => Number(new DataView(b.buffer).getBigUint64(i, true)) / 1e6, bin = a => Uint8Array.from(atob(a.data[0]), c => c.charCodeAt(0)), r = await ask("getMultipleAccounts", [[d.wallet, d.account, M], { encoding: "base64", commitment: "confirmed", dataSlice: { offset: 0, length: 72 } }]), sol = Math.max(0, (r.value[0]?.lamports || 0) / 1e9 - GAS), held = r.value[1] ? u64(bin(r.value[1]), 64) : 0, supply = u64(bin(r.value[2]), 36);  put($("#s1"), solTxt(sol)); put($("#s2"), full(held)); put($("#s3"), full(supply));
    put($("#say"), Math.abs(sol - d.ready) < .002 && Math.abs(held - d.held) < 1 && Math.abs(supply - d.supply) < 1 ? "All three match." : "Current on-chain balances differ from this snapshot."); } catch { put($("#say"), "Solana's free reader is busy. Try again in a moment."); } busy = false; $("#go").disabled = false; put($("#go"), "Ask again");
});
$("#more").addEventListener("click", () => { shown = 40; trades(); });
for (const b of document.querySelectorAll("#tabs button")) b.addEventListener("click", () => { range = b.dataset.r; for (const x of document.querySelectorAll("#tabs button")) x.setAttribute("aria-pressed", x === b); line(); });

async function line() {
  const want = range;
  try {
    const r = await fetch("../../api/pad/line/" + M + "/" + want + ".json");
    if (!r.ok) throw Error("Snapshot unavailable");
    const data = await r.json();
    if (want === range) { chart = data; show(); }
  } catch {
    if (want === range) put($("#where"), "Chart unavailable. Select a range to retry.");
  }
}
show();
line();
