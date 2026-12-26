// SAP ürün ağacı: dosya okuma, sütun tanıma ve kalem ayrıştırma.
// Kalem: s seviye, p kalem no, t kalem tipi, n bileşen no, a tanım, m miktar, b birim, k üretici kodu, mk marka
// arama için: küçük harf, Türkçe harfler sadeleşir
const sade = (s) => s.toLocaleLowerCase('tr').replace(/[ıİşğçöüâ]/g, (c) => ({ 'ı': 'i', 'ş': 's', 'ğ': 'g', 'ç': 'c', 'ö': 'o', 'ü': 'u', 'â': 'a' })[c] || c);
const ALANLAR = [
  ['ust', 'Üst malzeme no', ['ust malzeme', 'ust malzeme no', 'ana malzeme', 'mamul', 'mamul kodu', 'urun agaci malzemesi', 'header material', 'parent material', 'parent', 'matnr']],
  ['ustad', 'Üst malzeme adı', ['ust malzeme adi', 'ust malzeme tanimi', 'mamul adi', 'mamul tanimi', 'parent description']],
  ['kay', 'Kayıt ayıracı', ['kayit']],
  ['s', 'Seviye', ['seviye', 'patlatma seviyesi', 'kademe', 'level', 'explosion level', 'bom level', 'stufe', 'auflosungsstufe', 'stufe']],
  ['p', 'Kalem no', ['kalem', 'kalem no', 'kalem numarasi', 'poz', 'poz no', 'pozisyon', 'item', 'item number', 'item no', 'position', 'pos', 'posnr', 'positionsnummer']],
  ['t', 'Kalem tipi', ['kalem tipi', 'kti', 'item category', 'ict', 'itm cat', 'postp', 'positionstyp']],
  ['n', 'Bileşen no', ['bilesen', 'bilesen no', 'bilesen numarasi', 'bilesen kodu', 'malzeme', 'malzeme no', 'malzeme numarasi', 'malzeme kodu', 'stok kodu', 'component', 'component number', 'material', 'material number', 'komponente', 'komponentennummer', 'idnrk']],
  ['a', 'Tanım', ['tanim', 'bilesen tanimi', 'malzeme tanimi', 'malzeme kisa metni', 'nesne kisa metni', 'nesne tanimi', 'kisa metin', 'aciklama', 'malzeme adi', 'stok adi', 'urun', 'urun adi', 'component description', 'object description', 'material description', 'description', 'objektkurztext', 'bezeichnung', 'materialkurztext', 'ojtxp', 'maktx']],
  ['m', 'Miktar', ['miktar', 'bilesen miktari', 'adet', 'component quantity', 'comp qty', 'comp qty cun', 'comp qty bun', 'quantity', 'qty', 'menge', 'komponentenmenge', 'mnglg', 'mngko']],
  ['b', 'Birim', ['birim', 'olcu birimi', 'bilesen olcu birimi', 'temel olcu birimi', 'ob', 'unit', 'un', 'uom', 'base unit of measure', 'component unit', 'meins', 'mengeneinheit', 'me']],
  ['mk', 'Marka', ['marka', 'uretici', 'uretici adi', 'manufacturer', 'brand', 'hersteller']],
  ['k', 'Sipariş kodu', ['siparis kodu', 'uretici kodu', 'uretici parca no', 'uretici parca numarasi', 'manufacturer part number', 'mpn', 'mfrpn', 'order code', 'herstellerteilenummer']]
];
const duzAd = (s) => sade(String(s)).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const alnum = (s) => sade(String(s ?? '')).replace(/[^a-z0-9]/g, '');
const dolu = (v) => v !== '' && v !== null && v !== undefined;

// metin dosyaları: SAP'nin .xls uzantılı düz metin çıktısı, csv, txt
function metinCoz(u8) {
  if (u8[0] === 0xff && u8[1] === 0xfe) return new TextDecoder('utf-16le').decode(u8); if (u8[0] === 0xfe && u8[1] === 0xff) return new TextDecoder('utf-16be').decode(u8);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { return new TextDecoder('windows-1254').decode(u8); }
}
function metinTablo(t) {
  t = t.replace(/^\ufeff/, ''); const ilk = t.split(/\r?\n/).filter((s) => s.trim() && !/^[-|\s]+$/.test(s)).slice(0, 40), say = (c) => ilk.reduce((n, s) => n + s.split(c).length - 1, 0), sirala = ['\t', ';', '|', ','].map((c) => [c, say(c)]);
  const ay = (sirala.find((x) => x[1] >= ilk.length * 1.5) || sirala.sort((a, b) => b[1] - a[1])[0])[0], R = []; let r = [], h = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { h += '"'; i++; } else q = false; } else h += c; } else if (c === '"' && !h.trim()) { q = true; h = ''; } else if (c === ay) { r.push(h.trim()); h = ''; } else if (c === '\n') { r.push(h.trim()); R.push(r); r = []; h = ''; } else if (c !== '\r') h += c; }
  if (h || r.length) { r.push(h.trim()); R.push(r); }
  return R.filter((s) => s.some((c) => c && !/^-+$/.test(c)));
}
const ikiliMi = (u8) => (u8[0] === 0x50 && u8[1] === 0x4b) || (u8[0] === 0xd0 && u8[1] === 0xcf);

function sutunTani(baslik) {
  const ad = baslik.map(duzAd), M = {}, kul = new Set();
  for (const tam of [true, false]) for (const [k, , es] of ALANLAR) { if (M[k] !== undefined) continue;
    const i = es.reduce((b, e) => b >= 0 ? b : ad.findIndex((x, j) => x && !kul.has(j) && (tam ? x === e : e.length > 4 && x.startsWith(e + ' '))), -1); if (i >= 0) { M[k] = i; kul.add(i); } }
  // "Malzeme" ile "Bileşen" birlikteyse Malzeme üst malzemedir
  if (M.ust === undefined && M.n !== undefined && /^(bilesen|component|komponente|idnrk)/.test(ad[M.n])) { const i = ad.findIndex((x, j) => !kul.has(j) && /^(malzeme|material)( no| numarasi| number)?$/.test(x)); if (i >= 0) M.ust = i; }
  if (M.n === undefined && M.ust !== undefined) { M.n = M.ust; delete M.ust; }
  return M;
}
function baslikBul(R) { let b = 0, u = 0; R.slice(0, 40).forEach((r, i) => { const n = Object.keys(sutunTani(r)).length; if (n > u) { u = n; b = i; } }); return b; }
// tablonun üstündeki "Malzeme: 100123" gibi satırlar
function ustBilgi(R, b) {
  const o = { no: '', ad: '', uy: '' }; const al = (re, k) => { for (const r of R.slice(0, b)) for (let i = 0; i < r.length; i++) { const m = re.exec(duzAd(r[i])); if (!m || o[k]) continue; const ay = String(r[i]).split(':'); const v = ay.length > 1 && ay[1].trim() ? ay[1].trim() : r.slice(i + 1).find(dolu); if (dolu(v)) { o[k] = String(v).trim(); return; } } };
  al(/^(ust malzeme|malzeme|material|mamul)( no| numarasi| kodu)?\b(?!.*(tanim|adi|description|metin))/, 'no'); al(/^(tanim|malzeme tanimi|malzeme adi|description|mamul adi|kisa metin)/, 'ad'); al(/^(uretim yeri|plant|werk)/, 'uy'); return o;
}
// "1.234,50", "1,000", "3.000" gibi yazılar. on: ondalık işareti ('' otomatik)
function ondalikBul(L) { const s = L.filter((v) => typeof v === 'string'); if (s.some((v) => /,\d+$/.test(v.trim()) && !/,\d{3},/.test(v) && !/,\d*\./.test(v))) return ','; return '.'; }
function sayiOku(v, on) {
  if (typeof v === 'number') return v; let s = String(v ?? '').replace(/[\s\u00a0]/g, ''); if (!s) return NaN; const eksi = /^-|-$/.test(s); s = s.replace(/-/g, '');
  s = on === ',' ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''); return /^\d*\.?\d+$|^\d+\.$/.test(s) ? (eksi ? -1 : 1) * parseFloat(s) : NaN;
}
const seviyeOku = (v) => { const m = /\d+/.exec(String(v ?? '')); return m ? +m[0] : NaN; };
const yazi = (v) => typeof v === 'number' ? (Number.isInteger(v) ? v.toFixed(0) : String(v)) : String(v ?? '').trim();
// satırları kayıtlara çevirir
function agacOku(R, b, M, on, ust) {
  const g = (r, k) => M[k] === undefined || M[k] < 0 ? '' : r[M[k]], S = R.slice(b + 1), K = new Map(), atla = []; on = on || ondalikBul(S.map((r) => g(r, 'm')));
  S.forEach((r, i) => {
    const n = yazi(g(r, 'n')), a = yazi(g(r, 'a')), ms = g(r, 'm'), m = sayiOku(ms, on); if (!n && !a) { if (r.some(dolu)) atla.push(b + i + 2); return; }
    if (M.n !== undefined && duzAd(n) === duzAd(R[b][M.n]) && n) return; // tekrar eden başlık
    if (!dolu(ms) && !n && !dolu(g(r, 'b'))) { atla.push(b + i + 2); return; } // toplam gibi satırlar
    const u = yazi(g(r, 'ust')) || ust.no, sv = seviyeOku(g(r, 's')); const kk = yazi(g(r, 'kay')) + '|' + u; if (!K.has(kk)) K.set(kk, { no: u, ad: yazi(g(r, 'ustad')) || (u === ust.no ? ust.ad : ''), uy: ust.uy, kalem: [] }); const kay = K.get(kk);
    if (sv === 0) { if (!kay.no) kay.no = n; if (!kay.ad) kay.ad = a; return; }
    const o = { s: sv > 0 ? sv : 1, p: yazi(g(r, 'p')), t: yazi(g(r, 't')).toUpperCase() || 'L', n, a, m: isNaN(m) ? 1 : m, b: yazi(g(r, 'b')).toUpperCase() || 'ADT' }; if (isNaN(m)) o.sup = 1;
    for (const k of ['k', 'mk']) { const v = yazi(g(r, k)); if (v) o[k] = v; } kay.kalem.push(o);
  });
  const L = [...K.values()].filter((k) => k.kalem.length); L.forEach((k) => { const en = Math.min(...k.kalem.map((c) => c.s)); k.kalem.forEach((c, i) => { c.s -= en - 1; if (!c.p) c.p = String((i + 1) * 10).padStart(4, '0'); }); }); return { L, atla, on };
}
const yaprak = (K, i) => !(K[i + 1] && K[i + 1].s > K[i].s);
const altVar = (K, i) => !yaprak(K, i);
// yaprak kalemlerin toplam adedi
function yaprakAdet(K, carp) { const y = []; return K.map((c, i) => { y.length = Math.max(0, c.s - 1); const ust = y.reduce((a, b) => a * (b || 1), 1); y[c.s - 1] = c.m; return yaprak(K, i) ? { c, m: carp ? c.m * ust : c.m } : null; }).filter(Boolean); }
if (typeof module !== 'undefined') module.exports = { ALANLAR, metinCoz, metinTablo, sutunTani, baslikBul, ustBilgi, agacOku, sayiOku, yaprakAdet, duzAd };
