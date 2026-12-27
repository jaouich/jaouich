// Pi Oasis: short numbers. From 1,000 up, zeros become letters: 1.5K, 2M, 3.2B, 4T, 5Qa, 6Qi, 7Sx, 8Sp, 9Oc, 10No, 11Dc ...
// Below 1,000 the number is shown as it is. Used by every screen (the same letters in English, Arabic and French).
(function (root) {
  const SUF = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
  function fmt(n, dec) {
    n = Number(n);
    if (!isFinite(n)) return n > 0 ? "∞" : n < 0 ? "-∞" : "0";
    const neg = n < 0 ? "-" : "", a = Math.abs(n), d = dec == null ? 2 : dec;
    if (a < 1000) return neg + (Math.round(a * 1000) / 1000).toString();
    let i = Math.min(SUF.length - 1, Math.floor(Math.log10(a) / 3)), v = a / Math.pow(1000, i);
    let s = (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toString();
    if (parseFloat(s) >= 1000 && i < SUF.length - 1) { i++; v = a / Math.pow(1000, i); s = (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toString(); }
    return neg + s + SUF[i];
  }
  const api = { fmt, SUF };
  root.Num = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : this);
