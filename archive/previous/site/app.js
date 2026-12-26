import { bigLadder, closeUp, example, usd, num, solTxt, at, RUNGS } from "./ladder.js";
const CA = "4MXBHE2wsq96Yb8AWfTALkBnj61SrU69dKJQFNm5pump", $ = s => document.querySelector(s), put = (el, v) => { if (el.textContent !== v) el.textContent = v; }, html = (el, v) => { if (el._h !== v) { el._h = v; el.innerHTML = v; } }, tx = s => `https://solscan.io/tx/${s}`, acc = a => `https://solscan.io/account/${a}`, short = m => m.slice(0, 4) + "…" + m.slice(-4), full = v => Math.round(v).toLocaleString("en-US"), pct = v => v >= 10 ? v.toFixed(1) + "%" : v.toFixed(2) + "%";
const copyText = () => innerWidth <= 640 ? "Copy address" : "Copy " + short(d.mint || CA), away = (el, v) => put(el, v > 0 ? (v >= 10 ? v.toFixed(0) : v.toFixed(1)) + "% " + (el.id === "nbd" ? "below" : "above") + " now" : "");
const ago = t => { const s = Math.max(0, Math.round((d.now - t) / 1000)); return s < 60 ? s + "s ago" : s < 3600 ? Math.floor(s / 60) + "m ago" : s < 86400 ? Math.floor(s / 3600) + "h ago" : Math.floor(s / 86400) + "d ago"; }, when = t => new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
let d = JSON.parse($("#d0").textContent), skew = d.now - Date.now(), range = "1h", chart = null, mine = 0, sel = null, shown = 10, seen = null, capNow = 0, tween = 0, lost = 0;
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
  $("#note").hidden = !d.paper; const x = $("#xl"); x.hidden = !d.x; if (d.x) x.href = d.x; const ca = $("#ca"); ca.hidden = false; if (!ca.dataset.busy) put(ca, copyText()); const buy = $("#buy"); buy.hidden = !d.live; if (d.live) buy.href = "https://pump.fun/coin/" + d.mint; $("#gone").hidden = !(d.burned > 0); if (d.burned > 0) { put($("#gn"), num(d.burned) + " coins"); put($("#gp"), pct(d.burned / 1e7) + " of all coins"); } put($("#ft"), d.mint || CA); big.best(d.live ? d.best : -1);
  if (!d.live) { $("#cap").className = "soon"; put($("#cap"), "How it trades"); put($("#where"), "An example. The real climb starts at launch."); $("#tabs").hidden = true; put($("#nb"), "10% down"); put($("#nbt"), "Then again at 20, 30 and 40% under the high."); put($("#nf"), "Every rung up"); put($("#nft"), "Everything it bought is burned, forever."); draw(chart ||= example()); }
  else {
    if (chart?.example) chart = null; $("#tabs").hidden = false; $("#cap").className = ""; showCap(d.cap); const left = RUNGS - 1 - d.on; put($("#where"), d.on < 0 ? "One rung from the start of the ladder" : left ? `Market cap, on rung ${d.on + 1} of ${RUNGS}${d.best === 5 ? ". Hit $122K on Axiom" : ""}` : "It made it"); big.you(d.cap);
    const b = d.waiting.find(w => !w.done), nr = Math.min(RUNGS - 1, d.on + 1); if (d.busy?.k === "buy") { put($("#nb"), "Buying now"); html($("#nbt"), `<a href="${tx(d.busy.sig)}" target="_blank" rel="noopener">Follow it on Solscan</a>`); } else { put($("#nb"), usd(b.usd)); html($("#nbt"), `${b.down}% under the ${usd(d.high)} high. ${b.spend >= .003 ? `Spends ${solTxt(b.spend)} SOL.` : "Waiting for more fees to come in."}`); }
    if (d.busy?.k === "burn") { put($("#nf"), "Burning now"); html($("#nft"), `<a href="${tx(d.busy.sig)}" target="_blank" rel="noopener">Follow it on Solscan</a>`); } else { put($("#nf"), usd(at(nr))); html($("#nft"), d.held >= 1 ? `The next rung up. Burns the ${num(d.held)} coins it holds, ${pct(d.held / 1e7)} of all coins.` : "The next rung up. Burns whatever it buys before then."); }
    away($("#nbd"), d.busy?.k === "buy" ? 0 : (1 - b.usd / d.cap) * 100); away($("#nfd"), d.busy?.k === "burn" ? 0 : (at(nr) / d.cap - 1) * 100);
    if (chart) { const L = chart.line, t = Math.floor((d.capAt || d.now) / 1000); if (!L.length || t > L.at(-1)[0]) L.push([t, d.cap]); else L[L.length - 1][1] = d.cap; draw({ ...chart, waiting: d.waiting, burn: d.held >= 1 ? `burn ${num(d.held)}` : "next burn" }); }
  }
  detail(); trades(); if (mine) bag(); put($("#p1"), solTxt(d.ready || 0)); put($("#p2"), full(d.held || 0)); put($("#p3"), d.live ? full(d.supply) : "1,000,000,000"); $("#go").disabled = !d.live || d.paper || busy;
   if (!d.live) put($("#say"), "There is something to check once Ladder is live."); else if (d.paper) put($("#say"), "Switched off in the rehearsal: there is no real wallet yet."); else if (/once Ladder/.test($("#say").textContent)) put($("#say"), "");
  html($("#wl"), d.live ? [d.engine && `<a href="${acc(d.engine)}" target="_blank" rel="noopener">The wallet</a>`, `<a href="https://solscan.io/token/${d.mint}" target="_blank" rel="noopener">The coin</a>`, `<a href="https://pump.fun/coin/${d.mint}" target="_blank" rel="noopener">pump.fun</a>`].filter(Boolean).join("") : "");
}

// ---------- your browser asks Solana itself ----------
let busy = false; const RPC = "https://solana-rpc.publicnode.com"; async function ask(method, params) { for (let i = 0; i < 6; i++) { try { const j = await (await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json(); if (j.result !== undefined) return j.result; } catch { /* busy: ask again */ } await new Promise(r => setTimeout(r, 400 * 2 ** i)); } throw new Error("busy"); }
$("#go").addEventListener("click", async () => {
  if (busy) return; busy = true; $("#go").disabled = true; put($("#say"), "Asking Solana…"); try {
    const o = { encoding: "base64", commitment: "confirmed", dataSlice: { offset: 0, length: 0 } }, u64 = (b, i) => Number(new DataView(b.buffer).getBigUint64(i, true)) / 1e6, bin = a => Uint8Array.from(atob(a.data[0]), c => c.charCodeAt(0));
    const [w, t] = await Promise.all([ask("getMultipleAccounts", [[d.engine], o]), ask("getMultipleAccounts", [[d.account, d.mint], { encoding: "base64", commitment: "confirmed", dataSlice: { offset: 0, length: 72 } }])]);
    const sol = Math.max(0, (w.value[0]?.lamports || 0) / 1e9 - .02), held = t.value[0] ? u64(bin(t.value[0]), 64) : 0, supply = u64(bin(t.value[1]), 36);  put($("#s1"), solTxt(sol)); put($("#s2"), full(held)); put($("#s3"), full(supply));
    const same = Math.abs(sol - d.ready) < .002 && Math.abs(held - d.held) < 1 && Math.abs(supply - d.supply) < 1; put($("#say"), same ? "All three match." : "Current on-chain balances differ from this snapshot.");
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
    if (!pair) put(out, "No market cap available on DEX Screener."); else { const p = Math.floor(Math.log2(c.cap / at(0)) + 1e-9), left = Math.log2(1e9 / c.cap); put(out, `DEX Screener · ${c.name} is at ${usd(c.cap)}${p < 0 ? ", just under the first rung" : p >= RUNGS - 1 ? ", at the top of the ladder" : `, on rung ${p + 1}`}. ${left <= 0 ? "" : left < 1 ? "Less than one doubling to $1B." : `It has to double ${Math.ceil(left)} times to reach $1B.`}`); big.them(c.cap, c.name); if (innerWidth <= 860) $("#big").scrollIntoView({ block: "center" }); else if ($("#big").getBoundingClientRect().bottom < 200) $("#big").scrollIntoView({ block: "center" }); } }
  catch { put(out, "That didn't go through. Try again."); } btn.disabled = false;
});
// ---------- what the burns did for your share: the browser works out the wallet's coin account itself and reads only that one from Solana ----------
const A58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz", P = 2n ** 255n - 19n, D = 37095705934669439343138083508754565189542113879843219016388785533085940283555n;
const un58 = s => { let n = 0n; for (const c of s) n = n * 58n + BigInt(A58.indexOf(c)); const b = new Uint8Array(32); for (let i = 31; i >= 0; i--) { b[i] = Number(n & 255n); n >>= 8n; } return n ? null : b; }, to58 = b => { let n = 0n, s = ""; for (const x of b) n = n << 8n | BigInt(x); for (; n; n /= 58n) s = A58[Number(n % 58n)] + s; for (const x of b) { if (x) break; s = "1" + s; } return s; };
const curve = b => { let y = 0n; for (let i = 31; i >= 0; i--) y = y << 8n | BigInt(i === 31 ? b[i] & 127 : b[i]); let a = (y * y - 1n) * (D * y % P * y + 1n) % P, r = 1n; if (!a) return true; for (let e = (P - 1n) / 2n; e; e >>= 1n, a = a * a % P) if (e & 1n) r = r * a % P; return r === 1n; }; // a real public key? coin accounts never are
async function coinAccount(owner) { const prog = un58("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"), coins = un58("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"), mint = un58(d.mint), tail = new TextEncoder().encode("ProgramDerivedAddress"); for (let bump = 255; bump >= 0; bump--) { const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array([...owner, ...coins, ...mint, bump, ...prog, ...tail]))); if (!curve(h)) return to58(h); } }
const share = v => v >= 10 ? v.toFixed(2) + "%" : v >= .01 ? v.toFixed(3) + "%" : v >= .0001 ? v.toFixed(5) + "%" : "under 0.0001%";
function bag() { $("#br").hidden = !mine; if (!mine) return; put($("#b1"), full(mine)); put($("#b2"), share(mine / d.supply * 100)); put($("#b3"), share(mine / (d.supply + d.burned) * 100)); $("#bs").className = "big"; put($("#bs"), `Ladder's burns made this share ${pct(d.burned / d.supply * 100)} bigger, without buying a single coin.`); }
const told = v => { mine = 0; bag(); $("#bs").className = ""; put($("#bs"), v); };
$("#bf").addEventListener("submit", async e => {
  e.preventDefault(); const m = ($("#bi").value.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/) || [""])[0], key = m && un58(m), btn = $("#bf button"); if (!key) return told("Paste a Solana wallet address first."); if (!d.live) return told("There is something to check once Ladder is live."); btn.disabled = true; told("Asking Solana…");
  try { const r = await ask("getMultipleAccounts", [[await coinAccount(key)], { encoding: "base64", commitment: "confirmed", dataSlice: { offset: 64, length: 8 } }]), a = r.value[0], n = a ? Number(new DataView(Uint8Array.from(atob(a.data[0]), c => c.charCodeAt(0)).buffer).getBigUint64(0, true)) / 1e6 : 0; if (n >= 1) { mine = n; bag(); } else told("No Ladder found in this wallet."); }
  catch { told("Solana's free reader is busy. Try again in a moment."); } btn.disabled = false;
});
$("#ca").addEventListener("click", async () => { const b = $("#ca"); b.dataset.busy = 1; let ok = false; try { await navigator.clipboard.writeText(d.mint || CA); ok = true; } catch { const t = document.createElement("textarea"); t.value = d.mint || CA; t.style.cssText = "position:fixed;opacity:0"; document.body.append(t); t.select(); try { ok = document.execCommand("copy"); } catch { /* not allowed */ } t.remove(); } put(b, ok ? "Copied" : short(d.mint || CA)); setTimeout(() => { delete b.dataset.busy; put(b, copyText()); }, 1400); });
$("#more").addEventListener("click", () => { shown = 40; trades(); });
for (const b of document.querySelectorAll("#tabs button")) b.addEventListener("click", () => { range = b.dataset.r; for (const x of document.querySelectorAll("#tabs button")) x.setAttribute("aria-pressed", x === b); line(); });

// ---------- the coins launched here: their address is always 32-44 letters and digits, everything else is escaped ----------
const safe = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
async function made() { try { const r = await fetch("./api/pad/list.json"); if (!r.ok) return; const l = (await r.json()).list.sort((a, b) => b.cap - a.cap).slice(0, 5); $("#made").hidden = !l.length; html($("#ml"), `<div class="mc hd"><span></span><span>Coin</span><span class="n">Market cap</span><span class="n">Buys</span><span class="n">Burns</span><span class="n">Burned</span></div>` + l.map(c => `<a class="mc" href="./c/${safe(c.mint)}/"><img src=".${safe(c.pic)}" alt="" loading="lazy" width="44" height="44"><b>${safe(c.name)}</b><span class="n m">${usd(c.cap)}</span><span class="n x">${full(c.buys)}</span><span class="n x">${full(c.burns)}</span><span class="n z"><i>${full(c.buys)} buy${c.buys === 1 ? "" : "s"}, ${full(c.burns)} burn${c.burns === 1 ? "" : "s"}, </i>${num(c.burned)}<i> burned</i></span></a>`).join("")); } catch { /* next time */ } }
made();

async function line() {
  const want = range;
  try {
    const r = await fetch("./api/line/" + want + ".json");
    if (!r.ok) throw Error("Snapshot unavailable");
    const data = await r.json();
    if (want === range) { chart = data; show(); }
  } catch {
    if (want === range) put($("#where"), "Chart unavailable. Select a range to retry.");
  }
}
show();
line();
