import { bigLadder } from "./ladder.js";

const $ = id => document.getElementById(id);
const ladder = bigLadder($("big"), () => {});
ladder.best(0);
document.querySelectorAll("#big .g").forEach(g => {
  g.removeAttribute("tabindex");
  g.removeAttribute("role");
  g.style.cursor = "default";
});
const value = id => $(id).value.trim();
const money = () => {
  const s = value("buy").replace(",", ".");
  return !s ? 0 : /^\d*\.?\d*$/.test(s) ? Number(s) : NaN;
};
let imageReady = false;
function preview() {
  const n = money();
  const ok = Number.isFinite(n) && n >= 0 && n <= 20;
  $("ct").textContent = ok ? "about " + +(n + 0.015).toFixed(3) + " SOL" : "Check first buy";
  $("cb").textContent = ok ? n + " SOL" : "0 to 20 SOL";
  $("pn").textContent = (value("name") || "Your coin") + " starts here";
  ladder.them(2400, value("name") || "Yours");
}
$("form").addEventListener("input", e => {
  if (e.target.id === "sym") $("sym").value = $("sym").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  $("msg").textContent = "";
  preview();
});
$("pk").onclick = () => $("file").click();
$("file").onchange = async () => {
  const f = $("file").files[0];
  if (!f) return;
  $("file").value = "";
  $("pi").hidden = true;
  imageReady = false;
  if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type) || f.size > 12e6) {
    $("msg").textContent = "Choose a PNG, JPG, GIF or WebP under 12 MB.";
    return;
  }
  try {
    const im = await createImageBitmap(f);
    const s = Math.min(im.width, im.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 512, 512);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(im, (im.width-s)/2, (im.height-s)/2, s,s,0,0,512,512);
    im.close();
    let q = 0.92, pic;
    do { pic = canvas.toDataURL("image/jpeg", q); q -= 0.08; } while (pic.length > 380000 && q > .3);
    $("pi").src = pic;
    $("pi").hidden = false;
    imageReady = true;
    $("msg").textContent = "";
  } catch { $("msg").textContent = "That picture couldn't be read. Try another one."; }
};
$("form").onsubmit = e => {
  e.preventDefault();
  const invalid = (id,msg) => { $(id).focus(); $("msg").textContent = msg; };
  if (!imageReady) return invalid("pk","Choose a picture first.");
  if (!value("name")) return invalid("name", "Give your coin a name first.");
  if (new TextEncoder().encode(value("name")).length > 24) return invalid("name","Shorten the name to 24 bytes.");
  if (!value("sym")) return invalid("sym", "It needs a ticker.");
  if (!(money() >= 0 && money() <= 20)) return invalid("buy","The first buy can be 0 to 20 SOL.");
  $("wls").textContent = value("name") + " · " + value("sym") + " · " + $("ct").textContent + " including " + $("cb").textContent + " for your first buy.";
  $("wl").showModal();
};
$("wx").onclick = () => $("wl").close();
preview();
