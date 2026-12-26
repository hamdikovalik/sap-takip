// Kayıtları cihazın veri tabanında (IndexedDB) tutar, dosya kaydetmeyi ve internetsiz açılışı sağlar. Hiçbir yere veri göndermez.
(() => {
  let ac; const dbAc = () => ac || (ac = new Promise((r, x) => { const q = indexedDB.open('sap-takip', 1); q.onupgradeneeded = () => q.result.createObjectStore('belge'); q.onsuccess = () => r(q.result); q.onerror = () => { ac = null; x(q.error); }; }));
  const islem = async (tur, f) => { const d = await dbAc(); return new Promise((r, x) => { const t = d.transaction('belge', tur), s = f(t.objectStore('belge')); t.oncomplete = () => r(s && s.result); t.onerror = t.onabort = () => x(t.error); }); };
  const dinle = new Set(), haber = (yol) => dinle.forEach((d) => { if (yol.startsWith(d.k + '/')) d.f(); });
  const snap = (yol, v) => ({ id: yol.split('/').pop(), exists: v !== undefined, data: () => v, metadata: { fromCache: false, hasPendingWrites: false } });
  const db = {
    doc: (yol) => ({ get: async () => snap(yol, await islem('readonly', (s) => s.get(yol))), set: async (v) => { await islem('readwrite', (s) => s.put(JSON.parse(JSON.stringify(v)), yol)); haber(yol); }, delete: async () => { await islem('readwrite', (s) => s.delete(yol)); haber(yol); } }),
    collection: (k) => ({ onSnapshot: (tamam, hata) => { const ara = IDBKeyRange.bound(k + '/', k + '/\uffff'); const f = async () => { try { const [a, v] = await Promise.all([islem('readonly', (s) => s.getAllKeys(ara)), islem('readonly', (s) => s.getAll(ara))]); if (a.length === v.length) tamam({ docs: a.map((y, i) => snap(y, v[i])), metadata: { fromCache: false } }); else f(); } catch (e) { hata && hata(e); } }; const d = { k, f }; dinle.add(d); f(); return () => dinle.delete(d); } })
  };
  const telefon = matchMedia('(pointer:coarse)').matches;
  async function save({ filename, data }) {
    const tip = data.type || (filename.endsWith('.json') ? 'application/json' : 'application/octet-stream'), dosya = new File([data], filename, { type: tip });
    if (telefon && navigator.canShare && navigator.canShare({ files: [dosya] })) {
      // iPhone paylaşma penceresi taze bir dokunuş ister, bu yüzden hazır olunca düğme gösterilir
      return new Promise((r, x) => {
        const k = document.createElement('div'); k.id = 'hazir'; k.innerHTML = '<div role="dialog" aria-label="Dosya hazır"><strong>Dosya hazır</strong><span></span><button>Kaydet veya gönder</button><button>Vazgeç</button></div>'; k.querySelector('span').textContent = filename + '. Açılan pencerede "Dosyalar\'a Kaydet" seçeneğine bas.'; document.body.append(k);
        const [a, b] = k.querySelectorAll('button'); a.onclick = async () => { try { await navigator.share({ files: [dosya] }); k.remove(); r({ status: 'saved' }); } catch (e) { if (e.name === 'AbortError') { k.remove(); x({ code: 'declined' }); } else { indir(dosya); k.remove(); r({ status: 'saved' }); } } }; b.onclick = () => { k.remove(); x({ code: 'declined' }); }; a.focus();
      });
    }
    indir(dosya); return { status: 'saved' };
  }
  function indir(f) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
  self.claude = { use: async (ad) => { if (ad === 'downloads') return { save }; if (ad === 'db') { try { await dbAc(); return db; } catch (e) { return null; } } return null; } };
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  addEventListener('DOMContentLoaded', () => {
    const bilgi = document.getElementById('bilgi'), ios = /iPhone|iPad|iPod/.test(navigator.userAgent), uyg = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
    const yaz = (t) => { bilgi.textContent = t; bilgi.hidden = !t; };
    if (ios && !uyg) yaz('Kayıt girmeden önce uygulamayı kur: Paylaş düğmesine, sonra Ana Ekrana Ekle\'ye bas. Kayıtları ana ekrandaki simgeden açıp gir, burada girilenler oraya geçmez.');
    if (!('serviceWorker' in navigator)) { if (uyg || !ios) yaz('İnternetsiz açılış hazırlanamadı. Adres https:// ile başlamalı.'); return; }
    // yeni sürüm: henüz bir şeye dokunulmadıysa kendiliğinden yenilenir, dokunulduysa düğme çıkar
    let dokundu = false, sonBak = 0; for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { dokundu = true; }, { capture: true, once: true });
    const bak = () => { const c = navigator.serviceWorker.controller; if (!c || !navigator.onLine || Date.now() - sonBak < 6e5) return; sonBak = Date.now(); c.postMessage('kontrol'); };
    navigator.serviceWorker.addEventListener('message', (e) => { if (e.data !== 'yeni') return; if (!dokundu) { location.reload(); return; } bilgi.innerHTML = 'Programın yeni sürümü hazır. <button type="button" style="min-height:40px;margin-left:8px;padding:0 14px;font:inherit">Yenile</button>'; bilgi.hidden = false; bilgi.querySelector('button').onclick = () => location.reload(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) bak(); }); setTimeout(bak, 800);
    const ilk = !navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { if (ilk && (uyg || !ios)) { yaz('İnternetsiz kullanıma hazır.'); setTimeout(() => yaz(''), 6000); } }).catch(() => { if (navigator.onLine && ilk) yaz('İnternetsiz açılış hazırlanamadı. Sayfayı kapatıp internetle bir kez daha aç.'); });
  });
})();
