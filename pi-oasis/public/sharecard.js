// Draws the "my oasis" picture for sharing (loaded by share.js on demand). Nothing here promises a prize or income.
  // A picture of "my oasis" to post anywhere: name, dates and the invite link. Nothing here promises a prize or income.
window.__shareCard = async function (o, tracked) {
    const W = 1080, H = 1350, c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"), rtl = !!o.rtl; if (rtl) g.direction = "rtl";
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#0b3d2e"); bg.addColorStop(1, "#0b1a2e"); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const rg = g.createRadialGradient(W / 2, 520, 40, W / 2, 520, 620); rg.addColorStop(0, "rgba(245,197,66,.35)"); rg.addColorStop(1, "rgba(245,197,66,0)"); g.fillStyle = rg; g.fillRect(0, 0, W, H);
    g.textAlign = "center"; g.fillStyle = "#fff";
    g.font = "bold 150px system-ui, sans-serif"; g.fillText("🌴", W / 2, 260);
    g.font = "bold 70px system-ui, sans-serif"; g.fillText("Pi Oasis", W / 2, 370);
    g.fillStyle = "#f5c542"; g.font = "bold 84px system-ui, sans-serif"; g.fillText(o.name, W / 2, 560, 960);
    g.fillStyle = "#fff"; g.font = "bold 150px system-ui, sans-serif"; g.fillText(o.dates, W / 2, 780, 960);
    g.font = "52px system-ui, sans-serif"; g.fillStyle = "#e6e6e6"; g.fillText(o.datesLabel, W / 2, 860);
    if (o.tier) { g.fillStyle = "#f5c542"; g.font = "bold 56px system-ui, sans-serif"; g.fillText(o.tier, W / 2, 970, 960); }
    g.fillStyle = "#cfd8dc"; g.font = "40px system-ui, sans-serif"; g.fillText(o.line, W / 2, 1120, 960);
    g.fillStyle = "#f5c542"; g.font = "bold 40px system-ui, sans-serif"; g.fillText(o.link, W / 2, 1220, 1000);
    g.fillStyle = "#8aa"; g.font = "30px system-ui, sans-serif"; g.fillText(o.foot, W / 2, 1290, 1000);
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    const file = new File([blob], "pi-oasis.png", { type: "image/png" });
    tracked();
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { return await navigator.share({ files: [file], text: o.text, url: o.url }); } catch (e) { if (e && e.name === "AbortError") return; } }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "pi-oasis.png"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
