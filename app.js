import { bigLadder, closeUp, example, usd, num, solTxt, at, RUNGS } from "./ladder.js";
const CA = "4MXBHE2wsq96Yb8AWfTALkBnj61SrU69dKJQFNm5pump", $ = s => document.querySelector(s), put = (el, v) => { if (el.textContent !== v) el.textContent = v; }, html = (el, v) => { if (el._h !== v) { el._h = v; el.innerHTML = v; } }, tx = s => `https://solscan.io/tx/${s}`, acc = a => `https://solscan.io/account/${a}`, short = m => m.slice(0, 4) + "…" + m.slice(-4), full = v => Math.round(v).toLocaleString("en-US"), pct = v => v >= 10 ? v.toFixed(1) + "%" : v.toFixed(2) + "%";
const ago = t => { const s = Math.max(0, Math.round((d.now - t) / 1000)); return s < 60 ? s + "s ago" : s < 3600 ? Math.floor(s / 60) + "m ago" : s < 86400 ? Math.floor(s / 3600) + "h ago" : Math.floor(s / 86400) + "d ago"; }, when = t => new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
let d = JSON.parse($("#d0").textContent), range = "1h", chart = null, sel = null, shown = 10, seen = null, capNow = 0, tween = 0, lost = 0;
const big = bigLadder($("#big"), r => { sel = sel === r ? null : r; detail(); }), draw = closeUp($("#chart"));

// ---------- the market cap counts to its new value instead of jumping ----------
function showCap(v) { cancelAnimationFrame(tween); const a = capNow || v, t0 = performance.now(), step = t => { const k = Math.min(1, (t - t0) / 450); capNow = a + (v - a) * (1 - (1 - k) ** 3); put($("#cap"), "$" + full(capNow)); if (k < 1) tween = requestAnimationFrame(step); }; if (document.hidden || a === v) { capNow = v; put($("#cap"), "$" + full(v)); } else tween = requestAnimationFrame(step); }

function detail() { // what a rung has to say
  const r = sel, box = $("#rung"); big.select(sel); if (r === null) return html(box, d.live ? "<b>The whole climb</b>Black is climbed, grey is still to go. Click a rung to see its story." : "<b>The whole climb</b>20 rungs, each worth twice the one below. It turns black as the market cap climbs.");
  const x = d.reached?.[r], head = `<b>Rung ${r + 1}, ${usd(at(r))}</b>`; if (!x) { const n = d.live ? r - d.on : r + 1; return html(box, head + (d.live ? `Not climbed yet. ${r > d.on ? `${n} rung${n > 1 ? "s" : ""} above where it is now.` : ""}` : "Not climbed yet.")); }
  html(box, `${head}First climbed ${when(x.at)}${x.sig ? `, <a href="${tx(x.sig)}" target="_blank" rel="noopener">by this trade</a>` : ""}. ${x.n ? (x.last ? `<a href="${tx(x.last)}" target="_blank" rel="noopener">${num(x.burned)} coins</a>` : `${num(x.burned)} coins`) + " burned here." : ""}`);
}
function trades() {
  const l = d.moves || []; put($("#ts"), !d.live ? "Every buy and every burn will be listed here with its reason and its link on Solscan." : l.length ? `${d.buys} buy${d.buys === 1 ? "" : "s"} for ${solTxt(d.spent)} SOL and ${d.burns} burn${d.burns === 1 ? "" : "s"}, ${pct(d.burned / 1e7)} of all coins gone for good.` : "Nothing yet. The first buy comes 10% under the high.");
  const key = m => m.at + m.k; html($("#tb"), l.length ? `<div class="tr hd"><span>When</span><span></span><span>Why</span><span class="n">Coins</span><span class="n">SOL</span><span></span></div>` + l.slice(0, shown).map(m => `<div class="tr${seen && !seen.has(key(m)) ? " new" : ""}"><span class="t" data-t="${m.at}"></span><b class="k">${m.k === "buy" ? "Bought" : "Burned"}</b><span class="w">${m.k === "buy" ? `${m.down}% under the ${usd(m.high)} high` : `Climbed onto ${usd(at(m.rung))}`}</span><span class="n c">${num(m.n)}<i> coins</i></span><span class="n a">${m.k === "buy" ? solTxt(m.sol) + "<i> SOL</i>" : ""}</span><span class="n l">${m.sig ? `<a href="${tx(m.sig)}" target="_blank" rel="noopener">Solscan</a>` : ""}</span></div>`).join("") : d.live ? `<p class="none">Watching every trade.</p>` : "");
  seen ||= new Set(); for (const m of l) seen.add(key(m)); $("#more").hidden = l.length <= shown; for (const e of document.querySelectorAll("[data-t]")) put(e, ago(+e.dataset.t));
}
function show() {
  $("#note").hidden = !d.paper; const x = $("#xl"); x.hidden = !d.x; if (d.x) x.href = d.x; const ca = $("#ca"); ca.hidden = false; if (!ca.dataset.busy) put(ca, "Copy " + short(d.mint || CA)); put($("#ft"), d.mint || CA); big.best(d.live ? d.best : -1);
  if (!d.live) { $("#cap").className = "soon"; put($("#cap"), "How it trades"); put($("#where"), "An example. The real climb starts at launch."); $("#tabs").hidden = true; put($("#nb"), "10% down"); put($("#nbt"), "Then again at 20, 30 and 40% under the high."); put($("#nf"), "Every rung up"); put($("#nft"), "Everything it bought is burned, forever."); draw(chart ||= example()); }
  else {
    if (chart?.example) chart = null; $("#tabs").hidden = false; $("#cap").className = ""; showCap(d.cap); const left = RUNGS - 1 - d.on; put($("#where"), d.on < 0 ? "One rung from the start of the ladder" : left ? `Market cap, on rung ${d.on + 1} of ${RUNGS}` : "It made it"); big.you(d.cap);
    const b = d.waiting.find(w => !w.done), nr = Math.min(RUNGS - 1, d.on + 1); if (d.busy?.k === "buy") { put($("#nb"), "Buying now"); html($("#nbt"), `<a href="${tx(d.busy.sig)}" target="_blank" rel="noopener">Follow it on Solscan</a>`); } else { put($("#nb"), usd(b.usd)); html($("#nbt"), `${b.down}% under the ${usd(d.high)} high. ${b.spend >= .003 ? `Spends ${solTxt(b.spend)} SOL.` : "Waiting for more fees to come in."}`); }
    if (d.busy?.k === "burn") { put($("#nf"), "Burning now"); html($("#nft"), `<a href="${tx(d.busy.sig)}" target="_blank" rel="noopener">Follow it on Solscan</a>`); } else { put($("#nf"), usd(at(nr))); html($("#nft"), d.held >= 1 ? `The next rung up. Burns the ${num(d.held)} coins it holds, ${pct(d.held / 1e7)} of all coins.` : "The next rung up. Burns whatever it buys before then."); }
    if (chart) { const L = chart.line, t = Math.floor((d.capAt || d.now) / 1000); if (!L.length || t > L.at(-1)[0]) L.push([t, d.cap]); else L[L.length - 1][1] = d.cap; draw({ ...chart, waiting: d.waiting, burn: d.held >= 1 ? `burn ${num(d.held)}` : "next burn" }); }
  }
  detail(); trades(); put($("#p1"), solTxt(d.ready || 0)); put($("#p2"), full(d.held || 0)); put($("#p3"), d.live ? full(d.supply) : "1,000,000,000"); $("#go").disabled = !d.live || d.paper || busy;
   if (!d.live) put($("#say"), "There is something to check once Ladder is live."); else if (d.paper) put($("#say"), "Switched off in the rehearsal: there is no real wallet yet."); else if (/once Ladder/.test($("#say").textContent)) put($("#say"), "");
  html($("#wl"), d.live ? [d.engine && `<a href="${acc(d.engine)}" target="_blank" rel="noopener">The wallet</a>`, `<a href="https://solscan.io/token/${d.mint}" target="_blank" rel="noopener">The coin</a>`, `<a href="https://pump.fun/coin/${d.mint}" target="_blank" rel="noopener">pump.fun</a>`].filter(Boolean).join("") : "");
}

// ---------- your browser asks Solana itself ----------
let busy = false; const RPC = "https://solana-rpc.publicnode.com"; async function ask(method, params) { for (let i = 0; i < 6; i++) { try { const j = await (await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json(); if (j.result !== undefined) return j.result; } catch { /* busy: ask again */ } await new Promise(r => setTimeout(r, 400 * 2 ** i)); } throw new Error("busy"); }
$("#go").addEventListener("click", async () => {
  if (busy) return; busy = true; $("#go").disabled = true; put($("#say"), "Asking Solana…"); try {
    const o = { encoding: "base64", commitment: "confirmed", dataSlice: { offset: 0, length: 0 } }, u64 = (b, i) => Number(new DataView(b.buffer).getBigUint64(i, true)) / 1e6, bin = a => Uint8Array.from(atob(a.data[0]), c => c.charCodeAt(0));
    const [w, t] = await Promise.all([ask("getMultipleAccounts", [[d.engine], o]), ask("getMultipleAccounts", [[d.account, d.mint], { encoding: "base64", commitment: "confirmed", dataSlice: { offset: 0, length: 72 } }])]);
    const sol = Math.max(0, (w.value[0]?.lamports || 0) / 1e9 - .02), held = t.value[0] ? u64(bin(t.value[0]), 64) : 0, supply = u64(bin(t.value[1]), 36); put($("#s1"), solTxt(sol)); put($("#s2"), full(held)); put($("#s3"), full(supply));
    const same = Math.abs(sol - d.ready) < .002 && Math.abs(held - d.held) < 1 && Math.abs(supply - d.supply) < 1; put($("#say"), same ? "All three match." : "Current on-chain values differ from the archived snapshot.");
  } catch { put($("#say"), "Solana's free reader is busy. Try again in a moment."); } busy = false; $("#go").disabled = !d.live || d.paper; put($("#go"), "Ask again");
});
// ---------- where is your coin? ----------
$("#ff").addEventListener("submit", async e => {
  e.preventDefault(); const m = ($("#fi").value.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/) || [""])[0], out = $("#fr"), btn = $("#ff button"); if (!m) return put(out, "Paste the coin's address first."); btn.disabled = true; put(out, "Reading it from Solana…");
  try { const r = await fetch("https://api.dexscreener.com/tokens/v1/solana/" + m, {signal: AbortSignal.timeout(12000)});
    if (!r.ok) throw Error("Lookup failed");
    const pairs = (await r.json()).filter(p => p.chainId === "solana" && p.baseToken?.address === m && Number.isFinite(p.marketCap) && p.marketCap > 0);
    const pair = pairs.sort((a,b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0];
    const c = {cap: pair?.marketCap, name: pair?.baseToken?.name || short(m)};
    if (!pair) put(out, "No market cap available on DEX Screener."); else { const p = Math.floor(Math.log2(c.cap / at(0)) + 1e-9), left = Math.log2(1e9 / c.cap); put(out, `DEX Screener ? ${c.name} is at ${usd(c.cap)}${p < 0 ? ", just under the first rung" : p >= RUNGS - 1 ? ", at the top of the ladder" : `, on rung ${p + 1}`}. ${left <= 0 ? "" : left < 1 ? "Less than one doubling to $1B." : `It has to double ${Math.ceil(left)} times to reach $1B.`}`); big.them(c.cap, c.name); if (innerWidth <= 860) $("#big").scrollIntoView({ block: "center" }); else if ($("#big").getBoundingClientRect().bottom < 200) $("#big").scrollIntoView({ block: "center" }); } }
  catch { put(out, "That didn't go through. Try again."); } btn.disabled = false;
});
$("#ca").addEventListener("click", async () => { const b = $("#ca"); b.dataset.busy = 1; let ok = false; try { await navigator.clipboard.writeText(d.mint || CA); ok = true; } catch { const t = document.createElement("textarea"); t.value = d.mint || CA; t.style.cssText = "position:fixed;opacity:0"; document.body.append(t); t.select(); try { ok = document.execCommand("copy"); } catch { /* not allowed */ } t.remove(); } put(b, ok ? "Copied" : short(d.mint || CA)); setTimeout(() => { delete b.dataset.busy; put(b, "Copy " + short(d.mint || CA)); }, 1400); });
$("#more").addEventListener("click", () => { shown = 40; trades(); });
for (const b of document.querySelectorAll("#tabs button")) b.addEventListener("click", () => { range = b.dataset.r; for (const x of document.querySelectorAll("#tabs button")) x.setAttribute("aria-pressed", x === b); line(); });

// Static Pages uses the same captured time for all three ranges.
async function line() {
  const want = range;
  try {
    const r = await fetch("./snapshots/api/line-" + want + ".json");
    if (!r.ok) throw Error("Missing snapshot");
    const data = await r.json();
    if (range === want) { chart = data; show(); }
  } catch {
    if (range === want) put($("#where"), "Chart unavailable. Select a range to retry.");
  }
}
show();
line();
