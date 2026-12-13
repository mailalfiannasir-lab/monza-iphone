// Monza Workspace iPhone (V18: kirim langsung ke OneDrive bila masuk Microsoft; V16: melihat + tambah/ubah/hapus di dalam menu Event, Invoice, Kas; lewat antrean ke laptop)
// Membaca file "Monza iPhone Data.json" yang dibuat aplikasi laptop (folder data › Ringkasan iPhone).
// Sumber data: (1) file dipilih lewat aplikasi Files (OneDrive), atau (2) login Microsoft → diambil otomatis dari OneDrive.
// Semua angka sudah dihitung oleh aplikasi laptop; halaman ini hanya menampilkan, menjumlahkan per rentang, dan menyusun pesan WA.
'use strict';
(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => ymd(new Date());
const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const BLS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const fDate = (s, short) => { if (!s) return '—'; const [y, m, d] = s.split('-').map(Number); return d + ' ' + (short ? BLS : BLN)[m - 1] + ' ' + y; };
const rp = n => { n = Math.round(n || 0); return (n < 0 ? '−' : '') + 'Rp ' + Math.abs(n).toLocaleString('id-ID'); };
const fQ = n => (Math.round((n || 0) * 100) / 100).toLocaleString('id-ID');
const sign = n => n < 0 ? 'neg' : n > 0 ? 'pos' : '';
const plusHari = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
const akhirBln = m => ymd(new Date(+m.slice(0, 4), +m.slice(5, 7), 0));
const geserBln = (m, n) => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const blnNama = m => BLN[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);

// ---------- Penyimpanan di iPhone ----------
const LS = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del: k => { try { localStorage.removeItem(k); } catch (e) { /* abaikan */ } }
};
const K_DATA = 'mz_iph_data', K_CFG = 'mz_iph_cfg', K_TOK = 'mz_iph_tok', K_PKCE = 'mz_iph_pkce', K_RG = 'mz_iph_rg';
const PATH_DEF = '2. Areas/Bussiness/Monza Coffee/Monza Coffee App/Monza Coffe Workspace App/Data Aplikasi/Ringkasan iPhone/Monza iPhone Data.json';
const CLIENT_ID_MONZA = '66b0fb81-0a13-4e69-87b8-b8c94c04b9b9'; // V18: aplikasi "Monza Workspace iPhone" (Entra, Default Directory akun pemilik; akun Microsoft pribadi)
let CFG = { src: 'file', clientId: CLIENT_ID_MONZA, path: PATH_DEF, ...LS.get(K_CFG, {}) };
if (!CFG.clientId) CFG.clientId = CLIENT_ID_MONZA;
let D = LS.get(K_DATA, null);
const saveCfg = () => LS.set(K_CFG, CFG);

function toast(t, ms = 2600) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), ms); }

function pakaiData(text, sumber) {
  let d; try { d = JSON.parse(text); } catch (e) { throw new Error('File ini bukan file data Monza (tidak terbaca).'); }
  if (!d || d.fmt !== 'monza-iphone') throw new Error('File ini bukan “Monza iPhone Data.json”. Pilih file di folder Ringkasan iPhone.');
  if (d.fv > 1) throw new Error('File data dibuat oleh aplikasi laptop yang lebih baru. Muat ulang halaman ini (tarik ke bawah) lalu coba lagi.');
  d._sumber = sumber; d._dimuat = new Date().toISOString();
  (d.invoices || []).forEach(x => { if (!x.tglEv && x.eventId) { const e = (d.events || []).find(v => v.id === x.eventId); if (e) x.tglEv = e.tgl; } });
  const lama = D && D.dibuat && d.dibuat < D.dibuat;
  D = d; if (!LS.set(K_DATA, d)) toast('Penyimpanan iPhone penuh – data hanya tampil sementara.');
  return lama;
}

// ---------- Sumber 1: file dari aplikasi Files ----------
function pilihFile() { const f = $('#fileIn'); f.value = ''; f.click(); }
$('#fileIn').addEventListener('change', async e => {
  const file = e.target.files && e.target.files[0]; if (!file) return;
  try { const lama = pakaiData(await file.text(), 'file'); toast(lama ? 'Perhatian: file ini lebih lama dari data sebelumnya.' : 'Data diperbarui.'); render(); }
  catch (err) { toast(err.message, 4500); }
});

// ---------- Sumber 2: login Microsoft (OneDrive) ----------
const AUTH = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/';
const SCOPE = 'Files.ReadWrite offline_access'; // V18: baca data + tulis kiriman ke OneDrive
const redirectUri = () => location.origin + location.pathname;
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function msLogin() {
  if (!CFG.clientId) { toast('Isi dulu Client ID aplikasi Microsoft di Pengaturan.'); return; }
  const ver = b64u(crypto.getRandomValues(new Uint8Array(48))), state = b64u(crypto.getRandomValues(new Uint8Array(16)));
  const ch = b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ver)));
  LS.set(K_PKCE, { ver, state, t: Date.now() });
  const q = new URLSearchParams({ client_id: CFG.clientId, response_type: 'code', redirect_uri: redirectUri(), scope: SCOPE, code_challenge: ch, code_challenge_method: 'S256', state, response_mode: 'query' });
  location.href = AUTH + 'authorize?' + q;
}
async function tokenReq(body) {
  const r = await fetch(AUTH + 'token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: CFG.clientId, scope: SCOPE, ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(j.error_description ? j.error_description.split('\r\n')[0] : 'Login Microsoft gagal.');
  const tok = { at: j.access_token, exp: Date.now() + (j.expires_in - 120) * 1000, rt: j.refresh_token || '', rtT: body.grant_type === 'refresh_token' ? ((LS.get(K_TOK, null) || {}).rtT || Date.now()) : Date.now(), sc: String(j.scope || '').toLowerCase() };
  LS.set(K_TOK, tok); return tok;
}
async function msBalikLogin() { // dipanggil saat halaman dibuka kembali dari halaman login Microsoft
  const q = new URLSearchParams(location.search); if (!q.get('code') && !q.get('error')) return false;
  history.replaceState(null, '', redirectUri() + location.hash);
  if (q.get('error')) { toast('Login Microsoft dibatalkan: ' + (q.get('error_description') || q.get('error')).slice(0, 120), 5000); return true; }
  const p = LS.get(K_PKCE, null); LS.del(K_PKCE);
  if (!p || p.state !== q.get('state')) { toast('Login tidak bisa diselesaikan (sesi login berbeda). Coba “Masuk dengan Microsoft” lagi.', 5000); return true; }
  try { await tokenReq({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: redirectUri(), code_verifier: p.ver }); CFG.src = 'ms'; saveCfg(); toast('Berhasil masuk. Mengambil data…'); await msAmbil(); }
  catch (e) { toast(e.message, 5000); }
  return true;
}
async function msToken() {
  const t = LS.get(K_TOK, null); if (!t) return null;
  if (t.at && t.exp > Date.now()) return t.at;
  if (!t.rt) return null;
  try { return (await tokenReq({ grant_type: 'refresh_token', refresh_token: t.rt })).at; } catch (e) { LS.del(K_TOK); return null; }
}
async function msAmbil(diam) {
  const at = await msToken();
  if (!at) { if (!diam) { toast('Sesi Microsoft habis. Masuk lagi, atau pilih file.', 4000); go('#/atur'); } return false; }
  const url = 'https://graph.microsoft.com/v1.0/me/drive/root:/' + CFG.path.split('/').map(encodeURIComponent).join('/') + ':/content';
  try {
    const r = await fetch(url, { headers: { Authorization: 'Bearer ' + at } });
    if (r.status === 404) throw new Error('File data tidak ditemukan di OneDrive. Cek lokasi file di Pengaturan, dan buka aplikasi laptop V13 sekali.');
    if (!r.ok) throw new Error('OneDrive menolak (' + r.status + ').');
    const lama = pakaiData(await r.text(), 'ms');
    let op = false; try { op = await segarkanOp(at); } catch (e) { /* tetap pakai data laptop */ }
    if (!diam) toast(lama ? 'Data di OneDrive lebih lama dari yang tersimpan.' : op ? 'Data diperbarui dari OneDrive (Bahan, Set, Menu, Peralatan langsung terbaru).' : 'Data diperbarui dari OneDrive.'); render(); return true;
  } catch (e) { if (!diam) toast(e.message || 'Tidak bisa mengambil data (cek internet).', 4500); return false; }
}
const msMasuk = () => !!LS.get(K_TOK, null);
// V18: izin tulis (Files.ReadWrite) – token lama dari V17 hanya punya izin baca, jadi perlu masuk ulang sekali
const msTulis = () => { const t = LS.get(K_TOK, null); return !!(t && /files\.readwrite/.test(t.sc || '') && CFG.clientId); };
const gUrl = (path, q) => 'https://graph.microsoft.com/v1.0/me/drive/root:/' + path.split('/').filter(Boolean).map(encodeURIComponent).join('/') + ':' + (q || '');
const folderData = () => CFG.path.split('/').slice(0, -2).join('/'); // …/Data Aplikasi
async function msKirimFile(nama, teks) { // simpan satu file kiriman ke OneDrive › Masukan iPhone (tidak menimpa file lain)
  const at = await msToken(); if (!at) throw new Error('Sesi Microsoft habis. Masuk lagi di Pengaturan.');
  const dir = folderData() + '/Masukan iPhone';
  const put = () => fetch(gUrl(dir + '/' + nama, '/content?@microsoft.graph.conflictBehavior=fail'), { method: 'PUT', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: teks });
  let r = await put();
  if (r.status === 404) { // folder belum ada → buat, lalu ulangi sekali
    const c = await fetch(gUrl(folderData(), '/children'), { method: 'POST', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Masukan iPhone', folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }) });
    if (c.ok || c.status === 409) r = await put();
  }
  if (r.status === 409) return 'ada'; // nama sama sudah ada: kiriman yang sama sudah tersimpan
  if (r.status === 401 || r.status === 403) throw new Error('OneDrive menolak (izin tulis belum diberikan). Di Pengaturan tekan “Masuk ulang dengan Microsoft”.');
  if (!r.ok) throw new Error('OneDrive menolak (' + r.status + ').');
  return 'ok';
}
async function perbarui() {
  if (CFG.src === 'ms' && CFG.clientId) { const btn = $('#btnUpd'); btn.style.opacity = .4; const ok = await msAmbil(); btn.style.opacity = 1; if (ok) return; return; }
  pilihFile();
}
$('#btnUpd').onclick = perbarui;

// ---------- Hitungan kecil di iPhone (rentang waktu) ----------
const RG_PRE = [['ini', 'Bulan ini'], ['lalu', 'Bulan lalu'], ['3', '3 bulan'], ['tahun', 'Tahun ini'], ['semua', 'Semua'], ['bulan', 'Pilih bulan']];
function rentang(page) {
  const mem = LS.get(K_RG, {})[page] || { r: 'ini' }, t = today(), m = t.slice(0, 7);
  let a, z, label;
  if (mem.r === 'lalu') { const b = geserBln(m, -1); a = b + '-01'; z = akhirBln(b); label = blnNama(b); }
  else if (mem.r === '3') { a = geserBln(m, -2) + '-01'; z = akhirBln(m); label = BLS[+geserBln(m, -2).slice(5) - 1] + ' – ' + blnNama(m); }
  else if (mem.r === 'tahun') { a = m.slice(0, 4) + '-01-01'; z = akhirBln(m); label = 'Tahun ' + m.slice(0, 4); }
  else if (mem.r === 'semua') { a = '0000-01-01'; z = '9999-12-31'; label = 'Semua data'; }
  else if (mem.r === 'bulan' && /^\d{4}-\d{2}$/.test(mem.b || '')) { a = mem.b + '-01'; z = akhirBln(mem.b); label = blnNama(mem.b); }
  else { a = m + '-01'; z = akhirBln(m); label = blnNama(m); mem.r = mem.r === 'bulan' ? 'bulan' : 'ini'; if (mem.r === 'bulan') mem.b = m; }
  return { ...mem, a, z, label };
}
const rgSet = (page, v) => { const all = LS.get(K_RG, {}); all[page] = v; LS.set(K_RG, all); };
const rgBar = (page, R) => `<div class="tabs">${RG_PRE.map(([k, l]) => `<button class="tab${R.r === k ? ' on' : ''}" data-rg="${page}:${k}">${l}</button>`).join('')}</div>
  ${R.r === 'bulan' ? `<input type="month" class="sel" style="margin-bottom:12px" data-rgb="${page}" value="${esc(R.b || today().slice(0, 7))}">` : ''}`;
function saldoSampai(sampai) { // sama dengan saldoDompet() di aplikasi laptop
  const s = {}; D.dompet.forEach(d => s[d.id] = d.saldoAwal || 0);
  const mulai = {}; D.dompet.forEach(d => mulai[d.id] = d.mulai || '');
  D.kas.forEach(e => {
    if (sampai && e.tgl > sampai) return;
    const ok = id => (id in s) && (!mulai[id] || (e.tgl || '') >= mulai[id]);
    if (e.jenis === 'masuk' && ok(e.dompet)) s[e.dompet] += e.n;
    else if (e.jenis === 'keluar' && ok(e.dompet)) s[e.dompet] -= e.n;
    else if (e.jenis === 'pindah') { if (ok(e.dompet)) s[e.dompet] -= e.n; if (ok(e.ke)) s[e.ke] += e.n; }
  });
  return s;
}
const total = o => Object.values(o).reduce((a, b) => a + b, 0);
const dNama = id => (D.dompet.find(d => d.id === id) || { nama: id || '—' }).nama;
function bulanDalam(a, z) { const xs = D.bulan.filter(b => b.m + '-01' >= a.slice(0, 7) + '-01' && b.m <= z.slice(0, 7)); const s = k => xs.reduce((t, b) => t + (b[k] || 0), 0); return { xs, omzet: s('omzet'), hpp: s('hpp'), biaya: s('biaya'), labaEvent: s('labaEvent'), luar: s('luar'), laba: s('laba'), n: s('n') }; }

// ---------- Tampilan bersama ----------
const evChip = e => e.st === 'closing' ? '<span class="chip warn">Menunggu closing</span>' : e.st === 'ditutup' ? '<span class="chip ok">Ditutup</span>' : e.st === 'batal' ? '<span class="chip dark">Dibatalkan</span>' : e.st === 'konfirmasi' ? '<span class="chip red">Terkonfirmasi</span>' : '<span class="chip">' + esc(e.stL || 'Rencana') + '</span>';
const jenisChip = j => j === 'percup' ? '<span class="chip">Per cup</span>' : '<span class="chip">Paket</span>';
const invChip = x => x.batal ? '<span class="chip dark">Dibatalkan</span>' : x.sisa <= 0 && x.tot > 0 ? '<span class="chip ok">Lunas</span>' : x.late ? '<span class="chip red">Lewat batas</span>' : '<span class="chip warn">Belum lunas</span>';
const dateBox = s => { if (!s) return '<div class="date"><b>–</b></div>'; const [, m, d] = s.split('-').map(Number); return `<div class="date"><b>${d}</b><span>${BLS[m - 1]}</span></div>`; };
const kv = (a, b, cls = '') => `<div class="kv ${cls}"><span>${a}</span><b>${b}</b></div>`;
const kosong = t => `<div class="empty">${t}</div>`;
const evInv = e => e.inv ? (e.inv.batal ? 'Invoice dibatalkan' : e.inv.sisa > 0 ? 'Sisa ' + rp(e.inv.sisa) : 'Lunas') : e.jenis === 'paket' && !['batal', 'ditutup'].includes(e.st) ? 'Belum ada invoice' : '';
const evRow = e => `<a class="li" href="#/event/${encodeURIComponent(e.id)}">${dateBox(e.tgl)}<div class="m"><div class="t">${esc(e.nama || 'Tanpa nama')}</div><div class="d">${e.jenis === 'percup' ? 'Per cup' : 'Paket'}${e.eo ? ' · ' + esc(e.eo) : ''}${e.lokasi ? ' · ' + esc(e.lokasi) : ''}</div><div style="margin-top:4px">${evChip(e)}</div></div><div class="r">${e.hasil ? `<span class="${sign(e.hasil.laba)}">${rp(e.hasil.laba)}</span><div class="d">laba</div>` : e.nilai ? rp(e.nilai) + `<div class="d">${esc(evInv(e))}</div>` : `<div class="d">${esc(evInv(e))}</div>`}</div></a>`;
const invRow = x => `<a class="li" href="#/invoice/${encodeURIComponent(x.no)}"><div class="m"><div class="t">${esc(x.eo || x.acara || x.no)}</div><div class="d">${esc(x.no)}${x.acara ? ' · ' + esc(x.acara) : ''}</div><div class="d">Acara ${fDate(x.tglEv, 1)}${x.jatuh && x.sisa > 0 && !x.batal ? ' · batas ' + fDate(x.jatuh, 1) : ''}</div></div><div class="r">${x.batal ? '' : x.sisa > 0 ? rp(x.sisa) + '<div class="d">sisa</div>' : rp(x.tot)}<div style="margin-top:4px">${invChip(x)}</div></div></a>`;

// ---------- Halaman ----------
const V = {};
V.beranda = () => {
  const t = today(), m = t.slice(0, 7), B = bulanDalam(m + '-01', akhirBln(m)), batas = plusHari(t, 60);
  const up = D.events.filter(e => e.tgl >= t && e.tgl <= batas && !['batal', 'ditutup', 'closing'].includes(e.st)).sort((a, b) => a.tgl.localeCompare(b.tgl));
  const tunggu = D.events.filter(e => e.st === 'closing').sort((a, b) => a.tgl.localeCompare(b.tgl));
  const tagih = D.invoices.filter(x => !x.batal && x.sisa > 0).sort((a, b) => String(a.jatuh || '9').localeCompare(String(b.jatuh || '9')));
  const saldo = D.dompet.reduce((a, d) => a + d.saldo, 0), late = tagih.filter(x => x.late).length;
  return `<div class="card hero"><div class="l">Laba bersih ${BLN[+m.slice(5) - 1]}</div><div class="v">${rp(B.laba)}</div><div class="s">Laba event ${rp(B.labaEvent)} · ${B.n} event ditutup · omzet ${rp(B.omzet)}</div></div>
  <div class="grid2">
    <a class="tile" href="#/kas"><div class="l">Saldo semua dompet</div><div class="v ${saldo < 0 ? 'neg' : ''}">${rp(saldo)}</div></a>
    <a class="tile${late ? ' warn' : ''}" href="#/invoice"><div class="l">Tagihan belum lunas</div><div class="v">${rp(tagih.reduce((a, x) => a + x.sisa, 0))}</div><div class="mini">${tagih.length} invoice${late ? ' · ' + late + ' lewat batas' : ''}</div></a>
    <a class="tile${tunggu.length ? ' warn' : ''}" href="#/event?t=closing"><div class="l">Menunggu closing</div><div class="v">${tunggu.length} event</div></a>
    <a class="tile" href="#/event"><div class="l">Event 60 hari</div><div class="v">${up.length} event</div></a>
  </div>
  <div class="card"><h2>Event mendatang</h2>${up.length ? up.slice(0, 6).map(evRow).join('') + (up.length > 6 ? `<a class="btn" href="#/event">Lihat semua (${up.length})</a>` : '') : kosong('Tidak ada event dalam 60 hari ke depan.')}</div>
  ${tunggu.length ? `<div class="card"><h2>Menunggu closing</h2>${tunggu.map(evRow).join('')}<p class="hint">Buka event untuk mengisi closing (Operation atau Admin).</p></div>` : ''}
  <div class="card"><h2>Tagihan belum lunas</h2>${tagih.length ? tagih.slice(0, 5).map(invRow).join('') + (tagih.length > 5 ? `<a class="btn" href="#/invoice">Lihat semua (${tagih.length})</a>` : '') : kosong('Semua tagihan sudah lunas.')}</div>
  ${D.penawaran.length ? `<div class="card"><h2>Penawaran belum diputuskan</h2>${D.penawaran.map(p => `<div class="li"><div class="m"><div class="t">${esc(p.eo || p.acara || p.id)}</div><div class="d">${esc(p.id)} · ${p.jenis === 'percup' ? 'Per cup' : 'Paket'} · acara ${p.tglEv ? fDate(p.tglEv, 1) : 'belum ditentukan'}</div>${p.lewat ? '<span class="chip red">Lewat masa berlaku</span>' : `<span class="chip">${p.status === 'dikirim' ? 'Dikirim' : 'Draf'}</span>`}</div><div class="r">${p.tot != null ? rp(p.tot) : 'Per cup'}</div></div>`).join('')}</div>` : ''}
  ${D.piutang.length ? `<div class="card"><h2>Penjualan belum dibayar</h2>${D.piutang.map(p => `<div class="li"><div class="m"><div class="t">${esc(p.nama)}</div><div class="d">${esc(p.acara)}</div></div><div class="r">${rp(p.n)}</div></div>`).join('')}</div>` : ''}
  ${D.talangan.length ? `<div class="card"><h2>Talangan pemilik belum diganti</h2>${D.talangan.map(a => `<div class="li"><div class="m"><div class="t">${esc(a.nama)}</div><div class="d">dibeli ${fDate(a.tgl, 1)}</div></div><div class="r">${rp(a.n)}</div></div>`).join('')}</div>` : ''}
  <div class="card"><h2>Saldo dompet</h2>${D.dompet.map(d => kv(esc(d.nama), `<span class="${d.saldo < 0 ? 'neg' : ''}">${rp(d.saldo)}</span>`)).join('')}</div>`;
};

const EV_TABS = [['depan', 'Mendatang', e => !['batal', 'ditutup', 'closing'].includes(e.st)], ['closing', 'Menunggu closing', e => e.st === 'closing'], ['ditutup', 'Ditutup', e => e.st === 'ditutup'], ['batal', 'Dibatalkan', e => e.st === 'batal'], ['semua', 'Semua', () => true]];
let cariEv = '', cariInv = '';
V.event = q => {
  const tab = EV_TABS.find(x => x[0] === q.get('t')) || EV_TABS[0];
  const cocok = e => !cariEv || [e.nama, e.eo, e.lokasi, e.id].join(' ').toLowerCase().includes(cariEv.toLowerCase());
  const rows = D.events.filter(tab[2]).filter(cocok).sort((a, b) => tab[0] === 'depan' || tab[0] === 'closing' ? a.tgl.localeCompare(b.tgl) : b.tgl.localeCompare(a.tgl));
  return `${roBanner('cf', 'event diubah oleh Commerce (Najmul) atau Admin.' + (bolehZ('op') ? ' Closing diisi dari detail event.' : ''))}${bisa('cf') ? '<a class="btn pri" href="#/event/baru" style="margin:0 0 12px">+ Event baru</a>' : ''}<div class="tabs">${EV_TABS.map(([k, l, f]) => `<a class="tab${k === tab[0] ? ' on' : ''}" href="#/event?t=${k}">${l} <span style="opacity:.6">${D.events.filter(f).length}</span></a>`).join('')}</div>
  <input class="search" id="cari" data-cari="ev" placeholder="Cari acara, klien, lokasi…" value="${esc(cariEv)}">
  <div class="card" id="hasil">${rows.length ? rows.map(evRow).join('') : kosong('Tidak ada event di sini.')}</div>`;
};

function kebutTeks(e) {
  const K = e.kebut; if (!K) return '';
  return `Daftar belanja – ${e.nama} (${fDate(e.tgl)})\n` + K.rows.map(r => `• ${r.nama}: ${fQ(r.siap)} ${r.sat}${r.beli !== '—' ? ' (beli ' + r.beli + ')' : ''}`).join('\n') + `\nPerkiraan belanja: ${rp(K.total)}`;
}
V.eventDetail = id => {
  const e = D.events.find(x => x.id === id); if (!e) return kosong('Event tidak ditemukan di data ini.');
  const inv = e.inv && D.invoices.find(x => x.no === e.inv.no);
  let h = `<a class="back" href="#/event">← Kembali ke daftar</a>${aksiEvent(e)}
  <div class="card"><div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${evChip(e)}${jenisChip(e.jenis)}</div><h2 style="font-size:19px;margin-bottom:6px">${esc(e.nama)}</h2>
    ${kv('Tanggal', fDate(e.tgl) + (e.tglAkhir ? ' – ' + fDate(e.tglAkhir) : ''))}${e.eo ? kv('Klien / EO', esc(e.eo)) : ''}${e.pic ? kv('PIC', esc(e.pic)) : ''}${e.telp ? kv('Telepon', `<a href="tel:${esc(e.telp.replace(/[^\d+]/g, ''))}" style="color:var(--red)">${esc(e.telp)}</a>`) : ''}${e.lokasi ? kv('Lokasi', esc(e.lokasi)) : ''}
    ${e.catatan ? `<p class="hint">${esc(e.catatan)}</p>` : ''}</div>`;
  h += aksiClosing(e);
  if (e.err) h += `<div class="box warn">Sebagian hitungan event ini tidak bisa dibuat di laptop (${esc(e.err)}). Buka event ini di laptop untuk dicek.</div>`;
  if (e.hasil) { const x = e.hasil; h += `<div class="card"><h2>Hasil closing</h2>${kv(e.jenis === 'percup' ? 'Cup terjual' : 'Pax tersaji', fQ(x.cup))}${kv('Omzet (pendapatan kotor)', rp(x.omzet))}${x.hpp ? kv('HPP (modal bahan resep)', '− ' + rp(x.hpp)) : ''}${kv('Biaya event' + (x.bagi ? ' (termasuk bagi hasil ' + rp(x.bagi) + ')' : ''), '− ' + rp(x.biaya))}${kv('Laba bersih', `<span class="${sign(x.laba)}">${rp(x.laba)}</span>`, 'tot')}<p class="hint">Cara hitung: modal ${x.mode === 'aktual' ? 'aktual (belanja nyata)' : 'resep (HPP)'}.</p></div>`; }
  if (e.jenis === 'paket') {
    h += `<div class="card"><h2>Nilai deal</h2>${(e.deal || []).map(l => kv(esc(l.d) + (l.q > 1 ? ' × ' + l.q : ''), l.n ? `<span class="${l.n < 0 ? 'neg' : ''}">${rp(l.n)}</span>` : 'Gratis')).join('') || '<p class="hint">Paket belum dipilih.</p>'}${kv('Nilai deal', rp(e.nilai), 'tot')}${kv('Jumlah pax' + (e.bonus ? ' (termasuk ' + e.bonus + ' bonus)' : ''), e.pax || '—')}${e.komp ? `<p class="hint">Komposisi menu: ${esc(e.komp)}</p>` : ''}</div>`;
    if (e.selisih) h += `<div class="box warn">Total invoice (${rp(e.selisih.inv)}) berbeda dengan nilai deal event (${rp(e.selisih.deal)}). Samakan di laptop.</div>`;
    if (e.perk && !e.hasil) { const k = e.perk; h += `<div class="card"><h2>Perkiraan laba</h2>${kv('Nilai deal', rp(e.nilai))}${kv('Perkiraan modal bahan', '− ' + rp(k.modal))}${kv('Perkiraan untung kotor', `<span class="${sign(k.untung)}">${rp(k.untung)}</span>`, 'tot')}${(e.estBiaya || []).map(b => kv(esc(b.ket), b.n ? rp(b.n) : 'belum diisi', 'sub')).join('')}${kv('Perkiraan biaya event', '− ' + rp(k.biaya))}${kv('Perkiraan laba bersih', `<span class="${sign(k.laba)}">${rp(k.laba)}</span>`, 'tot')}${k.belanja ? kv('Perkiraan belanja bahan (kemasan penuh)', '− ' + rp(k.belanja)) + kv('Laba bersih (belanja penuh)', `<span class="${sign(k.labaBelanja)}">${rp(k.labaBelanja)}</span>`, 'tot') : ''}<p class="hint">${k.lengkap ? '' : 'HPP menu belum lengkap – modal bisa lebih besar. '}Laba bersih = nilai deal − modal bahan resep − biaya event.${k.belanja ? ' Laba bersih (belanja penuh) memakai perkiraan belanja kemasan penuh dari kartu Kebutuhan bahan – lebih dekat ke closing modal aktual bila tidak ada stok sisa.' : ''} Angka aktual dihitung saat closing.</p></div>`; }
    h += `<div class="card"><h2>Invoice</h2>${inv ? `${invRow(inv)}` : `<p class="hint" style="margin:0">Belum ada invoice untuk event ini.</p>${bisa('cf') && e.st !== 'batal' ? btnA('#/invoice/baru?ev=' + encodeURIComponent(e.id), 'Buat invoice dari event ini', 'pri') : ''}`}</div>`;
  } else {
    h += `<div class="card"><h2>Menu & harga per cup</h2>${(e.menu || []).length ? `<table><thead><tr><th>Menu</th><th class="r">Harga</th><th class="r">Perkiraan cup</th></tr></thead><tbody>${e.menu.map(m => `<tr><td>${esc(m.nama)}</td><td class="r">${m.harga ? rp(m.harga) : '—'}</td><td class="r">${m.cup || '—'}</td></tr>`).join('')}</tbody></table>` : '<p class="hint">Menu belum dipilih.</p>'}
      ${e.sewa ? kv('Sewa / fee booth ke panitia', rp(e.sewa)) : ''}${e.bagiPct ? kv('Bagi hasil ke panitia', fQ(e.bagiPct) + '% dari penjualan') : ''}</div>`;
    if (e.sken && !e.hasil) { const s = e.sken; h += `<div class="card"><h2>Skenario target penjualan</h2>${kv('Harga jual rata-rata / cup', rp(s.harga))}${e.bagiPct ? kv('Bagi hasil panitia (' + fQ(e.bagiPct) + '%)', '− ' + rp(s.harga * e.bagiPct / 100)) : ''}${kv('HPP rata-rata / cup', '− ' + rp(s.hpp))}${kv('Untung per cup', `<span class="${sign(s.kontrib)}">${rp(s.kontrib)}</span>`, 'tot')}${kv('Biaya tetap (sewa + perkiraan biaya)', rp(s.tetap))}${kv('BEP (titik balik modal)', s.bep ? s.bep + ' cup' : '—', 'tot')}
      ${s.kontrib <= 0 ? '<div class="box bad" style="margin-top:8px">Untung per cup nol atau minus: berapa pun cup terjual, event ini rugi.</div>' : ''}
      ${s.rows.length ? `<table style="margin-top:8px"><thead><tr><th>Cup terjual</th><th class="r">Omzet</th><th class="r">Laba bersih</th></tr></thead><tbody>${s.rows.map(r => `<tr class="${r.target || r.bep ? 'hl' : ''}"><td>${r.n}${r.bep ? ' <span class="chip warn">BEP</span>' : ''}${r.target ? ' <span class="chip ok">target</span>' : ''}</td><td class="r">${rp(r.omzet)}</td><td class="r ${r.bep && Math.abs(r.laba) < s.kontrib ? '' : sign(r.laba)}">${r.bep && Math.abs(r.laba) < s.kontrib ? '± Rp 0' : rp(r.laba)}</td></tr>`).join('')}</tbody></table>` : ''}
      <p class="hint">Omzet = pendapatan kotor. BEP (Break Even Point) = jumlah cup agar semua biaya tertutup. Belum termasuk potongan QRIS.</p></div>`; }
    if ((e.estBiaya || []).length && !e.hasil) h += `<div class="card"><h2>Perkiraan biaya event</h2>${e.estBiaya.map(b => kv(esc(b.ket), b.n ? rp(b.n) : 'belum diisi')).join('')}</div>`;
  }
  if (e.kebut && !e.hasil) { const K = e.kebut; h += `<div class="card"><h2>Kebutuhan bahan</h2><p class="hint" style="margin:0 0 8px">${K.menu.map(m => esc(m.nama) + ' ' + m.n + (m.bonus ? ' (+' + m.bonus + ' bonus)' : '')).join(' · ')}${K.cad ? ' · cadangan ' + fQ(K.cad) + '%' : ''}</p>
    <table><thead><tr><th>Bahan</th><th class="r">Siapkan</th><th class="r">Beli</th></tr></thead><tbody>${K.rows.map(r => `<tr><td>${esc(r.nama)}${r.edit ? ' <span class="chip">diubah</span>' : ''}</td><td class="r">${fQ(r.siap)} ${esc(r.sat)}</td><td class="r">${esc(r.beli)}<div class="mini">${rp(r.biaya)}</div></td></tr>`).join('')}</tbody></table>
    ${kv('Perkiraan belanja', rp(K.total), 'tot')}${K.kurang.length ? `<p class="hint">Harga belum lengkap: ${esc(K.kurang.join(', '))}.</p>` : ''}
    <button class="btn" data-copy="kebut" data-id="${esc(e.id)}">Salin daftar belanja</button></div>`; }
  return h;
};

const INV_TABS = [['belum', 'Belum lunas', x => !x.batal && x.sisa > 0], ['lewat', 'Lewat batas', x => x.late], ['lunas', 'Lunas', x => !x.batal && x.sisa <= 0 && x.tot > 0], ['batal', 'Dibatalkan', x => x.batal], ['semua', 'Semua', () => true]];
V.invoice = q => {
  const tab = INV_TABS.find(x => x[0] === q.get('t')) || INV_TABS[0];
  const cocok = x => !cariInv || [x.no, x.eo, x.acara, x.pic].join(' ').toLowerCase().includes(cariInv.toLowerCase());
  const rows = D.invoices.filter(tab[2]).filter(cocok).sort((a, b) => tab[0] === 'belum' || tab[0] === 'lewat' ? String(a.jatuh || '9').localeCompare(String(b.jatuh || '9')) : String(b.tglEv || b.tgl).localeCompare(String(a.tglEv || a.tgl)));
  const sisa = D.invoices.filter(x => !x.batal && x.sisa > 0).reduce((a, x) => a + x.sisa, 0);
  return `${roBanner('cf', 'invoice diubah oleh Finance (Najmul) atau Admin.')}${bisa('cf') ? '<a class="btn pri" href="#/invoice/baru" style="margin:0 0 12px">+ Invoice baru</a>' : ''}<div class="card hero"><div class="l">Sisa tagihan belum lunas</div><div class="v">${rp(sisa)}</div><div class="s">${D.invoices.filter(INV_TABS[0][2]).length} invoice · ${D.invoices.filter(x => x.late).length} lewat batas pelunasan</div></div>
  <div class="tabs">${INV_TABS.map(([k, l, f]) => `<a class="tab${k === tab[0] ? ' on' : ''}" href="#/invoice?t=${k}">${l} <span style="opacity:.6">${D.invoices.filter(f).length}</span></a>`).join('')}</div>
  <input class="search" id="cari" data-cari="inv" placeholder="Cari nomor, klien, acara…" value="${esc(cariInv)}">
  <div class="card" id="hasil">${rows.length ? rows.map(invRow).join('') : kosong('Tidak ada invoice di sini.')}</div>`;
};
// pesan WA – sama dengan tombol di modul Invoice laptop
// V14: format pesan WA (sama dengan laptop). Batas pelunasan hanya ditulis bila diisi; rekening dari Data Monza.
const rekTxt = P => P.rek ? `transfer ${P.bank || 'BCA'} ${P.rek} a.n. ${P.an}` : '';
function waInvoice(x) {
  const P = D.profil, riw = x.pays.map(p => `• ${p.k} (${fDate(p.t)}): ${rp(p.n)}`).join('\n');
  return [`Halo ${x.pic || x.eo || 'Kak'}, berikut invoice dari ${P.nama || 'Monza Coffee'}.`, '',
    `No: ${x.no || '-'}`, `Acara: ${x.acara || '-'}${x.tglEv ? ' - ' + fDate(x.tglEv) : ''}`, `Total tagihan: ${rp(x.tot)}`, '',
    'Riwayat pembayaran:', riw || '• Belum ada pembayaran', `Total diterima: ${rp(x.paid)}`, '',
    `Sisa tagihan: ${rp(Math.max(x.tot - x.paid, 0))}`, ...(x.jatuh ? [`Batas pelunasan: ${fDate(x.jatuh)}`] : []),
    ...(rekTxt(P) ? ['', `Pembayaran: ${rekTxt(P)}`] : ['']), 'Terima kasih 🙏'].join('\n');
}
function waPengingat(x) {
  const P = D.profil;
  return [`Halo ${x.pic || x.eo || 'Kak'}, semoga sehat selalu. Kami dari ${P.nama || 'Monza Coffee'} ingin mengingatkan pelunasan untuk ${x.acara || 'acara'}${x.tglEv ? ' pada ' + fDate(x.tglEv) : ''}.`, '',
    `No. invoice: ${x.no || '-'}`, `Total tagihan: ${rp(x.tot)}`, `Sudah dibayar: ${rp(x.paid)}`, `Sisa tagihan: ${rp(x.sisa)}`, ...(x.jatuh ? [`Batas pelunasan: ${fDate(x.jatuh)}`] : []),
    ...(rekTxt(P) ? ['', `Pembayaran bisa melalui ${rekTxt(P)}.`] : []), '', 'Mohon kirimkan bukti bayar setelah transfer ya. Terima kasih 🙏'].join('\n');
}
const waNo = t => { let d = String(t || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '62' + d.slice(1); else if (d.startsWith('8')) d = '62' + d; return d.length >= 9 ? d : ''; };
const waLink = (telp, msg) => 'https://wa.me/' + waNo(telp) + '?text=' + encodeURIComponent(msg);
V.invoiceDetail = no => {
  const x = D.invoices.find(v => v.no === no); if (!x) return kosong('Invoice tidak ditemukan di data ini.');
  const ev = x.eventId && D.events.find(e => e.id === x.eventId), bisaIngat = !x.batal && x.sisa > 0;
  const ubh = bisa('cf') && rInv(x.no) ? `${pendChip('invoices', x.no)}<div class="row2">${!x.batal && x.sisa > 0 ? btnA('#/invoice/' + encodeURIComponent(x.no) + '/ubah?bayar=1', 'Catat pembayaran', 'pri') : ''}${btnA('#/invoice/' + encodeURIComponent(x.no) + '/ubah', 'Ubah atau hapus')}</div>` : '';
  return `<a class="back" href="#/invoice">← Kembali ke daftar</a>${ubh}
  <div class="card"><div style="margin-bottom:6px">${invChip(x)}</div><h2 style="font-size:19px;margin-bottom:6px">${esc(x.no)}</h2>
    ${kv('Klien / EO', esc(x.eo || '—'))}${x.pic ? kv('PIC', esc(x.pic)) : ''}${x.telp ? kv('Telepon', `<a href="tel:${esc(x.telp.replace(/[^\d+]/g, ''))}" style="color:var(--red)">${esc(x.telp)}</a>`) : ''}${kv('Acara', esc(x.acara || '—'))}${kv('Tanggal acara', fDate(x.tglEv))}${x.lokasi ? kv('Lokasi', esc(x.lokasi)) : ''}${kv('Tanggal invoice', fDate(x.tgl))}${x.jatuh ? kv('Batas pelunasan', `<span class="${x.late ? 'neg' : ''}">${fDate(x.jatuh)}</span>`) : ''}
    ${ev ? `<a class="btn" href="#/event/${encodeURIComponent(ev.id)}">Lihat event</a>` : ''}</div>
  <div class="card"><h2>Ringkasan tagihan</h2>${x.items.map(it => kv(esc(it.d) + (it.q > 1 ? ' × ' + it.q : ''), it.n ? `<span class="${it.n < 0 ? 'neg' : ''}">${rp(it.n)}</span>` : 'Gratis')).join('')}${kv('Total tagihan', rp(x.tot), 'tot')}
    <h3>Pembayaran</h3>${x.pays.length ? x.pays.map(p => kv(esc(p.k) + `<div class="mini">${fDate(p.t)}</div>`, rp(p.n))).join('') : '<p class="hint" style="margin:0">Belum ada pembayaran.</p>'}
    ${kv('Sudah dibayar', rp(x.paid))}${kv('Sisa tagihan', `<span class="${x.sisa > 0 && !x.batal ? 'neg' : 'pos'}">${rp(x.sisa)}</span>`, 'tot')}</div>
  <div class="card"><h2>Kirim lewat WhatsApp</h2>
    <a class="btn wa" href="${esc(waLink(x.telp, waInvoice(x)))}" target="_blank" rel="noopener">Kirim ringkasan invoice</a>
    ${bisaIngat ? `<a class="btn wa" href="${esc(waLink(x.telp, waPengingat(x)))}" target="_blank" rel="noopener">Kirim pengingat pelunasan</a>` : ''}
    <p class="hint">WhatsApp terbuka dengan pesan siap kirim${waNo(x.telp) ? ' ke ' + esc(x.telp) : ' (nomor belum diisi di invoice – pilih kontak di WhatsApp)'}; periksa dulu sebelum menekan kirim. PDF invoice tetap dibuat di laptop.</p></div>`;
};

V.kas = () => {
  const R = rentang('kas'), awal = saldoSampai(plusHari(R.a, -1).startsWith('-') ? '0000-00-00' : plusHari(R.a, -1)), akhir = saldoSampai(R.z > today() ? today() : R.z);
  const L = D.kas.filter(e => e.tgl >= R.a && e.tgl <= R.z);
  const masuk = L.filter(e => e.jenis === 'masuk').reduce((a, e) => a + e.n, 0), keluar = L.filter(e => e.jenis === 'keluar').reduce((a, e) => a + e.n, 0);
  const semua = R.r === 'semua';
  return `${roBanner('cf', 'kas dikelola Finance (Najmul) atau Admin.')}${bisa('cf') ? '<a class="btn pri" href="#/kas/baru" style="margin:0 0 12px">+ Catatan kas</a>' : ''}<div class="card hero"><div class="l">Saldo semua dompet sekarang</div><div class="v">${rp(D.dompet.reduce((a, d) => a + d.saldo, 0))}</div><div class="s">${D.dompet.map(d => esc(d.nama.replace('Saldo ', '').replace('Rekening ', '')) + ' ' + rp(d.saldo)).join(' · ')}</div></div>
  ${rgBar('kas', R)}
  <div class="grid2">${semua ? '' : `<div class="tile"><div class="l">Saldo awal</div><div class="v">${rp(total(awal))}</div></div>`}<div class="tile"><div class="l">Masuk</div><div class="v pos">${rp(masuk)}</div></div><div class="tile"><div class="l">Keluar</div><div class="v neg">${rp(keluar)}</div></div>${semua ? '' : `<div class="tile"><div class="l">Saldo akhir</div><div class="v">${rp(total(akhir))}</div></div>`}</div>
  <div class="card"><h2>Catatan kas · ${esc(R.label)}</h2>${L.length ? L.map(e => `<${e.id && bisa('cf') ? `a href="#/kas/${encodeURIComponent(e.id)}"` : 'div'} class="li"><div class="m"><div class="t">${esc(e.kat)}</div><div class="d">${fDate(e.tgl, 1)} · ${e.jenis === 'pindah' ? esc(dNama(e.dompet)) + ' → ' + esc(dNama(e.ke)) : esc(dNama(e.dompet))}</div>${e.ket ? `<div class="d">${esc(e.ket)}</div>` : ''}</div><div class="r ${e.jenis === 'masuk' ? 'pos' : e.jenis === 'keluar' ? 'neg' : ''}">${e.jenis === 'masuk' ? '+' : e.jenis === 'keluar' ? '−' : ''}${rp(e.n).replace('Rp', 'Rp')}</div></${e.id && bisa('cf') ? 'a' : 'div'}>`).join('') : kosong('Tidak ada catatan kas di rentang ini.')}</div>
  <p class="hint">Catatan manual bisa diketuk untuk diubah atau dihapus. Catatan otomatis (invoice, closing, peralatan) berubah dari sumbernya.</p>`;
};

function trenSvg(xs) {
  const W = 340, H = 150, pl = 6, pb = 20, n = xs.length, bw = Math.min(26, (W - pl * 2) / n * 0.55);
  const mx = Math.max(1, ...xs.map(b => Math.max(b.omzet, Math.abs(b.laba)))), mn = Math.min(0, ...xs.map(b => b.laba));
  const y = v => (H - pb) - (v - mn) / (mx - mn) * (H - pb - 8), x = i => pl + (i + 0.5) * (W - pl * 2) / n;
  const bars = xs.map((b, i) => `<rect x="${x(i) - bw / 2}" y="${y(b.omzet)}" width="${bw}" height="${Math.max(0, y(0) - y(b.omzet))}" rx="3" fill="#C9A27A"/>`).join('');
  const line = xs.map((b, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(b.laba).toFixed(1)).join(' ');
  const dots = xs.map((b, i) => `<circle cx="${x(i)}" cy="${y(b.laba)}" r="3" fill="${b.laba < 0 ? '#BF1E1E' : '#2f6b3a'}"/>`).join('');
  const lbl = xs.map((b, i) => (n <= 12 || i % Math.ceil(n / 12) === 0) ? `<text x="${x(i)}" y="${H - 5}" font-size="10" text-anchor="middle" fill="#7A6253">${BLS[+b.m.slice(5) - 1]}</text>` : '').join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Tren omzet dan laba per bulan"><line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="#E5D8C4"/>${bars}<path d="${line}" fill="none" stroke="#2f6b3a" stroke-width="2"/>${dots}${lbl}</svg><div class="legend"><span style="--c:#C9A27A">Omzet</span><span style="--c:#2f6b3a">Laba bersih</span></div>`;
}
V.laporan = () => {
  const R = rentang('lap'), B = bulanDalam(R.a, R.z);
  const evs = D.events.filter(e => e.hasil && e.tgl >= R.a && e.tgl <= R.z).sort((a, b) => b.hasil.laba - a.hasil.laba);
  const jen = [['paket', 'Paket (wedding)'], ['percup', 'Per cup']].map(([k, l]) => { const xs = evs.filter(e => e.jenis === k); return { l, n: xs.length, omzet: xs.reduce((a, e) => a + e.hasil.omzet, 0), laba: xs.reduce((a, e) => a + e.hasil.laba, 0) }; }).filter(x => x.n);
  const pakai = [['Modal bahan resep', B.hpp, '#7A2A1F'], ['Belanja & biaya event', B.biaya, '#C9A27A'], ['Pengeluaran di luar event', B.luar, '#E9D3B8'], ['Laba bersih', Math.max(0, B.laba), '#2f6b3a']], tp = pakai.reduce((a, x) => a + x[1], 0);
  const xsTren = B.xs.length > 1 ? (R.r === 'semua' ? B.xs.slice(-12) : B.xs) : [];
  return `${rgBar('lap', R)}
  <div class="card hero"><div class="l">Laba bersih · ${esc(R.label)}</div><div class="v">${rp(B.laba)}</div><div class="s">${B.n} event ditutup</div></div>
  <div class="card"><h2>Ringkasan</h2>${kv('Omzet (pendapatan kotor)', rp(B.omzet))}${B.hpp ? kv('Modal bahan resep (HPP)', '− ' + rp(B.hpp)) : ''}${kv('Belanja & biaya event', '− ' + rp(B.biaya))}${kv('Laba event', `<span class="${sign(B.labaEvent)}">${rp(B.labaEvent)}</span>`, 'tot')}${kv('Pengeluaran di luar event', '− ' + rp(B.luar))}${kv('Laba bersih', `<span class="${sign(B.laba)}">${rp(B.laba)}</span>`, 'tot')}
    ${tp ? `<h3>Ke mana uang pergi</h3><div class="bar">${pakai.filter(x => x[1]).map(x => `<i style="width:${x[1] / tp * 100}%;background:${x[2]}"></i>`).join('')}</div><div class="legend">${pakai.filter(x => x[1]).map(x => `<span style="--c:${x[2]}">${x[0]} ${Math.round(x[1] / tp * 100)}%</span>`).join('')}</div>` : ''}
    <p class="hint">Laba event dari closing; pengeluaran di luar event = beli aset, servis, pemasaran, operasional lain.</p></div>
  ${xsTren.length ? `<div class="card"><h2>Tren per bulan${R.r === 'semua' && B.xs.length > 12 ? ' (12 bulan terakhir)' : ''}</h2>${trenSvg(xsTren)}</div>` : ''}
  <div class="card"><h2>Laba per event</h2>${evs.length ? evs.map(e => `<a class="li" href="#/event/${encodeURIComponent(e.id)}">${dateBox(e.tgl)}<div class="m"><div class="t">${esc(e.nama)}</div><div class="d">${e.jenis === 'percup' ? 'Per cup' : 'Paket'} · omzet ${rp(e.hasil.omzet)}</div></div><div class="r ${sign(e.hasil.laba)}">${rp(e.hasil.laba)}<div class="d">${e.hasil.omzet ? Math.round(e.hasil.laba / e.hasil.omzet * 100) + '%' : ''}</div></div></a>`).join('') : kosong('Belum ada event yang ditutup di rentang ini.')}</div>
  ${jen.length > 1 ? `<div class="card"><h2>Paket vs per cup</h2><table><thead><tr><th>Jenis</th><th class="r">Omzet</th><th class="r">Laba</th><th class="r">Margin</th></tr></thead><tbody>${jen.map(j => `<tr><td>${j.l} <span class="mini">(${j.n})</span></td><td class="r">${rp(j.omzet)}</td><td class="r ${sign(j.laba)}">${rp(j.laba)}</td><td class="r">${j.omzet ? Math.round(j.laba / j.omzet * 100) + '%' : '—'}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
};

V.atur = () => {
  const ms = CFG.src === 'ms', masuk = msMasuk(), t = LS.get(K_TOK, null);
  return `<div class="card"><h2>Sumber data</h2>
    <label class="f">Ambil data dari</label>
    <select class="sel" id="src"><option value="file"${ms ? '' : ' selected'}>File dari OneDrive (aplikasi Files)</option><option value="ms"${ms ? ' selected' : ''}>Login Microsoft (otomatis)</option></select>
    ${ms ? `<label class="f">Client ID aplikasi Microsoft</label><input class="sel" id="cid" value="${esc(CFG.clientId)}" placeholder="mis. 1a2b3c4d-…" autocapitalize="off" autocorrect="off" spellcheck="false">
      <label class="f">Lokasi file di OneDrive</label><input class="sel" id="path" value="${esc(CFG.path)}" autocapitalize="off" autocorrect="off" spellcheck="false" style="font-size:13px">
      <button class="btn pri" data-act="login">${masuk ? 'Masuk ulang dengan Microsoft' : 'Masuk dengan Microsoft'}</button>
      ${masuk ? `<button class="btn" data-act="ambil">Ambil data sekarang</button><button class="btn" data-act="logout">Keluar dari Microsoft</button><p class="hint">Sudah masuk${t && t.rtT ? ' sejak ' + new Date(t.rtT).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : ''}. Bila sesi habis, tekan “Masuk dengan Microsoft” lagi.</p>` : ''}
      ${masuk && !msTulis() ? '<div class="box warn">Izin baru (V18): agar iPhone bisa mengirim ubahan langsung ke OneDrive, tekan “Masuk ulang dengan Microsoft” sekali dan setujui izin baca-tulis.</div>' : ''}<p class="hint">Tombol ↻ di atas akan mengambil data langsung dari OneDrive. Bila login bermasalah, ganti ke “File dari OneDrive” – cara cadangan yang selalu bisa.</p>`
    : `<button class="btn pri" data-act="file">Pilih file data</button>
      <ol class="steps hint"><li>Tekan ↻ (atau tombol di atas) → <b>Browse / Telusuri</b> → <b>OneDrive</b>.</li><li>Buka folder data aplikasi → <b>Ringkasan iPhone</b>.</li><li>Pilih <b>Monza iPhone Data.json</b>.</li></ol>
      <p class="hint">File ini diperbarui otomatis oleh aplikasi laptop (V13 ke atas) setiap ada perubahan data, setelah OneDrive selesai sinkron.</p>`}
  </div>
  ${D ? `<div class="card"><h2>Data yang tampil</h2>${kv('Dibuat di laptop', new Date(D.dibuat).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }))}${kv('Perangkat', esc(D.dev || '—'))}${kv('Versi aplikasi laptop', esc(D.appv || '—'))}${kv('Diambil lewat', D._sumber === 'ms' ? 'Login Microsoft' : 'File')}${kv('Isi', D.events.length + ' event · ' + D.invoices.length + ' invoice · ' + D.kas.length + ' catatan kas')}
    <button class="btn" data-act="hapus">Hapus data dari iPhone ini</button></div>` : ''}
  ${D && D.akun && D.akun.length ? `<div class="card"><h2>Akun</h2>${SES ? kv('Masuk sebagai', esc(SES.nama) + ' · ' + esc(PERAN_L[SES.peran])) + '<button class="btn" data-act="iphkeluar">Keluar / ganti akun</button>' : '<p class="hint" style="margin:0">Belum masuk.</p><a class="btn pri" href="#/">Masuk</a>'}${SES ? `<a class="btn" href="#/antrean">Antrean ubahan (${antre().length})</a>` : ''}<p class="hint">Saat aplikasi ditutup penuh lalu dibuka lagi, iPhone meminta masuk lagi – sama seperti di laptop.</p></div>` : ''}
  <div class="card"><h2>Tentang</h2><p class="hint" style="margin:0">Monza Workspace iPhone V18.1. Masuk di awal seperti di laptop; tombol tambah, ubah, dan hapus mengikuti peran. Event, Invoice, Kas (Commerce &amp; Finance); closing, Bahan, Set Kemasan, Menu &amp; Resep, Peralatan (Operation) – aturannya sama dengan laptop. Setiap simpan masuk antrean. Bila masuk Microsoft: Bahan, Set Kemasan, Menu &amp; Resep, dan Peralatan langsung tersimpan di OneDrive tanpa laptop; Event, Invoice, Kas, Closing dikirim sebagai file dan diterapkan laptop saat dibuka. Tanpa masuk Microsoft: semuanya lewat file ke OneDrive › Masukan iPhone. Klien/EO, Paket, Penawaran, Promo, HPP &amp; Harga Jual, impor GoPay, PDF, dan menutup closing tetap di laptop. Data tersimpan di iPhone ini, jadi tetap bisa dibuka tanpa internet.</p></div>`;
};

function vSelamat() {
  return `<div class="welcome"><img src="logo-red.png" alt=""><h2>Monza Workspace iPhone</h2><p class="hint" style="font-size:14px">Lihat event, invoice, kas, dan laporan Monza Coffee dari iPhone. Data diambil dari aplikasi laptop lewat OneDrive.</p></div>
  <div class="card"><h2>Mulai</h2><button class="btn pri" data-act="file">Pilih file data</button>
    <ol class="steps hint"><li>Di layar pilih file: <b>Browse / Telusuri</b> → <b>OneDrive</b>.</li><li>Buka folder data aplikasi → <b>Ringkasan iPhone</b>.</li><li>Pilih <b>Monza iPhone Data.json</b>.</li></ol>
    <p class="hint">File ini dibuat otomatis oleh aplikasi laptop versi 13 ke atas. Bila belum ada, buka aplikasi di laptop sekali dan tunggu OneDrive sinkron.</p>
    <a class="btn" href="#/atur">Pakai login Microsoft…</a></div>
  ${window.navigator.standalone ? '' : `<div class="card"><h2>Pasang ke layar utama</h2><ol class="steps hint"><li>Buka halaman ini di <b>Safari</b>.</li><li>Tekan tombol <b>Bagikan</b> (kotak dengan panah ke atas).</li><li>Pilih <b>Tambah ke Layar Utama</b> → <b>Tambah</b>.</li></ol></div>`}`;
}

// ---------- Rute ----------
const TTL = { beranda: 'Beranda', event: 'Event', invoice: 'Invoice', kas: 'Kas', laporan: 'Laporan', atur: 'Pengaturan', masuk: 'Masuk', antrean: 'Antrean', op: 'Operation', bahan: 'Bahan', setkemasan: 'Set Kemasan', resep: 'Menu & Resep', alat: 'Peralatan' };
function render() {
  const h = location.hash.slice(1) || '/', [p, qs] = h.split('?'), q = new URLSearchParams(qs || ''), seg = p.split('/').filter(Boolean).map(decodeURIComponent);
  const page = seg[0] || 'beranda', view = $('#view');
  const navT = ['bahan', 'setkemasan', 'resep', 'alat'].includes(page) ? 'op' : page;
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.t === navT));
  $('#ttl').textContent = D && perluLogin() && page !== 'atur' ? 'Masuk' : TTL[page] || 'Monza';
  const upd = $('#upd');
  if (D) {
    const umur = (Date.now() - new Date(D.dibuat)) / 36e5, lama = umur > 24;
    upd.className = 'upd' + (lama ? ' old' : '');
    upd.innerHTML = `<span>${lama ? '⚠︎ ' : ''}Data per ${new Date(D.dibuat).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${D.dev ? ' · ' + esc(D.dev) : ''}</span><span style="flex:1"></span>${SES ? `<a href="#/atur" style="font-weight:700;color:var(--red);margin-right:10px">${esc(SES.nama)}</a>` : ''}<a href="#/atur" style="font-weight:700;color:var(--ink2)">Pengaturan</a>`;
  } else upd.innerHTML = '<span>Belum ada data</span><span style="flex:1"></span><a href="#/atur" style="font-weight:700;color:var(--ink2)">Pengaturan</a>';
  const formR = ((page === 'event' || page === 'invoice') && seg[1] && (seg[1] === 'baru' || seg[2] === 'ubah' || seg[2] === 'closing')) || (['kas', 'bahan', 'setkemasan', 'resep', 'alat'].includes(page) && seg[1]);
  if (!formR) FS = null;
  const gate = page !== 'atur' && !!D && perluLogin();
  document.body.classList.toggle('gate', gate);
  let html;
  try {
    if (page === 'atur') html = V.atur();
    else if (!D) html = vSelamat();
    else if (gate) html = V.login();
    else if (page === 'masuk') { if (SES) { setTimeout(() => go(q.get('k') || '#/'), 0); html = ''; } else html = V.masuk(q); }
    else if (page === 'bahan' && seg[1]) html = V.bahanForm(seg[1]);
    else if (page === 'setkemasan' && seg[1]) html = V.setForm(seg[1]);
    else if (page === 'resep' && seg[1]) html = V.menuForm(seg[1]);
    else if (page === 'alat' && seg[1]) html = V.alatForm(seg[1]);
    else if (page === 'antrean') html = V.antrean();
    else if (page === 'event' && seg[1] && (seg[1] === 'baru' || seg[2] === 'ubah')) html = V.eventForm(seg[1]);
    else if (page === 'event' && seg[1] && seg[2] === 'closing') html = V.clForm(seg[1]);
    else if (page === 'event' && seg[1]) html = V.eventDetail(seg[1]);
    else if (page === 'invoice' && seg[1] && (seg[1] === 'baru' || seg[2] === 'ubah')) html = V.invForm(seg[1], q);
    else if (page === 'invoice' && seg[1]) html = V.invoiceDetail(seg[1]);
    else if (page === 'kas' && seg[1]) html = V.kasForm(seg[1]);
    else html = (V[page] || V.beranda)(q);
  } catch (e) { console.error(e); html = `<div class="box bad">Halaman ini gagal ditampilkan (${esc(e.message)}). Coba perbarui data.</div>`; }
  view.innerHTML = html;
  if (typeof postRender === 'function') postRender();
  $$('.tabs .tab.on', view).forEach(t => { const bar = t.parentNode; bar.scrollLeft = t.offsetLeft - bar.clientWidth / 2 + t.clientWidth / 2; });
  if (render.last !== h) { window.scrollTo(0, 0); render.last = h; }
}
const go = h => { if (location.hash === h) render(); else location.hash = h; };
window.addEventListener('hashchange', render);

document.addEventListener('click', async e => {
  const rg = e.target.closest('[data-rg]');
  if (rg) { const [page, r] = rg.dataset.rg.split(':'); const cur = LS.get(K_RG, {})[page] || {}; rgSet(page, { r, b: cur.b || today().slice(0, 7) }); render(); return; }
  const cp = e.target.closest('[data-copy]');
  if (cp) { const ev = D.events.find(x => x.id === cp.dataset.id); try { await navigator.clipboard.writeText(kebutTeks(ev)); toast('Daftar belanja tersalin – tempel di WhatsApp.'); } catch (err) { toast('Tidak bisa menyalin di sini.'); } return; }
  const act = e.target.closest('[data-act]'); if (!act) return;
  const a = act.dataset.act;
  if (a === 'file') pilihFile();
  else if (a === 'login') { simpanAtur(); msLogin(); }
  else if (a === 'ambil') { simpanAtur(); msAmbil(); }
  else if (a === 'logout') { LS.del(K_TOK); toast('Sudah keluar dari Microsoft.'); render(); }
  else if (a === 'hapus') { if (confirm('Hapus data Monza dari iPhone ini? Data di laptop dan OneDrive tidak terpengaruh.')) { D = null; LS.del(K_DATA); render(); } }
});
function simpanAtur() { const c = $('#cid'), p = $('#path'); if (c) CFG.clientId = c.value.trim(); if (p) CFG.path = p.value.trim().replace(/^\/+/, '') || PATH_DEF; saveCfg(); }
document.addEventListener('change', e => {
  if (e.target.id === 'src') { CFG.src = e.target.value; saveCfg(); render(); }
  else if (e.target.id === 'cid' || e.target.id === 'path') simpanAtur();
  else if (e.target.dataset.rgb && /^\d{4}-\d{2}$/.test(e.target.value)) { rgSet(e.target.dataset.rgb, { r: 'bulan', b: e.target.value }); render(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'lg-p') { const b = $('[data-act="iphlogin"]'); if (b) b.click(); } });
document.addEventListener('input', e => {
  if (!e.target.dataset.cari) return;
  const ck = e.target.dataset.cari;
  if (ck === 'ev') cariEv = e.target.value; else if (ck === 'inv') cariInv = e.target.value; else CARI[ck] = e.target.value;
  const h = location.hash.slice(1) || '/', [p, qs] = h.split('?'), q = new URLSearchParams(qs || '');
  const fnC = { ev: V.event, inv: V.invoice, bh: V.bahan, sk: V.setkemasan, mn: V.resep, al: V.alat }[ck];
  const tmp = document.createElement('div'); tmp.innerHTML = fnC(q);
  $('#hasil').innerHTML = $('#hasil', tmp).innerHTML;
});

// ---------- V16: Tambah / ubah / hapus di dalam menunya (Event, Invoice, Kas, closing di detail event) ----------
// iPhone tetap tidak menulis langsung ke data: setiap simpan/hapus masuk antrean, lalu "Kirim ke laptop" membuat file kecil
// ke OneDrive › Masukan iPhone. Laptop dengan peran yang sama (atau Admin) menerapkannya dengan aturan simpan yang sama seperti desktop.
const K_Q = 'mz_iph_q', K_QF = 'mz_iph_qfile';
const PZ = { admin: ['cf', 'op'], commerce: ['cf'], operation: ['op'] };
const PERAN_L = { admin: 'Admin', commerce: 'Commerce & Finance', operation: 'Operation' };
const ZK = { events: 'cf', invoices: 'cf', kas: 'cf', closing: 'op' };
const SS = { get() { try { return JSON.parse(sessionStorage.getItem('mz_iph_ses') || 'null'); } catch (e) { return null; } }, set(v) { try { v ? sessionStorage.setItem('mz_iph_ses', JSON.stringify(v)) : sessionStorage.removeItem('mz_iph_ses'); } catch (e) {} } };
let SES = SS.get();
const antre = () => LS.get(K_Q, []);
const setAntre = q => { LS.set(K_Q, q); qbar(); };
const bolehZ = z => !!(SES && (PZ[SES.peran] || []).includes(z));
const RAW = () => (D && D.raw) || null;
const num = v => Number(String(v ?? '').replace(/[^\d]/g, '')) || 0;
const numS = v => { const s = String(v ?? '').trim(), n = num(s); return /^[-−]/.test(s) ? -n : n; };
const idBaru = () => 'I' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const enc = s => new TextEncoder().encode(String(s));
const clone = o => JSON.parse(JSON.stringify(o));
const fRp = v => { const n = num(v); return n ? n.toLocaleString('id-ID') : ''; };
const fRpS = v => { const n = numS(v); return n ? (n < 0 ? '-' : '') + Math.abs(n).toLocaleString('id-ID') : ''; };
const minHari = (s, n) => s ? plusHari(s, -n) : '';
function qbar() {
  const el = $('#qbar'); if (!el) return; const n = antre().length;
  el.hidden = !n || /^#\/antrean/.test(location.hash);
  el.innerHTML = n ? `<span><b>${n} ubahan</b> belum dikirim ke laptop</span><a href="#/antrean">Kirim</a>` : '';
  document.body.classList.toggle('adaq', !el.hidden);
}
async function masukIn(id, sandi) {
  const a = ((D && D.akun) || []).find(x => x.id === id); if (!a) return { ok: false, msg: 'Akun tidak ditemukan.' };
  if (!window.scrypt) return { ok: false, msg: 'Pustaka login belum termuat. Muat ulang aplikasi.' };
  const dk = await window.scrypt.scrypt(enc(sandi), enc(a.salt), 16384, 8, 1, 32);
  if (hex(dk) !== a.hash) return { ok: false, msg: 'Kata sandi salah.' };
  SES = { id: a.id, nama: a.nama, peran: a.peran, hash: a.hash }; SS.set(SES); return { ok: true };
}
// Tombol aksi: tampil bila data V16 ada dan (belum masuk → minta masuk) atau peran boleh
const bisa = z => !!RAW() && bolehZ(z); // V17: login di awal; tombol mengikuti peran
const pendOf = (col, key) => antre().find(it => it.d && it.d.col === col && it.d.key === key);
const pendChip = (col, key) => { const p = pendOf(col, key); return p ? `<div class="box warn" style="margin:0 0 12px">${p.jenis === 'hapus' ? 'Penghapusan' : 'Ubahan'} ini ada di antrean dan belum diterapkan laptop. Tampilan berubah setelah laptop menerapkannya dan data iPhone diambil ulang.</div>` : ''; };
const btnA = (href, t, cls = '') => `<a class="btn ${cls}" href="${href}">${t}</a>`;

// ---------- Masuk ----------
// V17: layar masuk di awal (seperti aplikasi laptop). Menu tambah/ubah atau hanya-lihat mengikuti peran yang masuk.
const perluLogin = () => !!(D && D.akun && D.akun.length && !SES);
V.login = () => `<div class="welcome" style="padding-top:18px"><img src="logo-red.png" alt=""><h2>Monza Workspace</h2><p class="hint" style="font-size:14px;margin:0">Masuk dengan akun yang sama seperti di laptop.</p></div>
  <div class="card"><label class="f">Nama</label><select class="sel" id="lg-u">${D.akun.map(a => `<option value="${esc(a.id)}"${LS.get('mz_iph_last', '') === a.id ? ' selected' : ''}>${esc(a.nama)} – ${esc(PERAN_L[a.peran] || a.peran)}</option>`).join('')}</select><label class="f">Kata sandi</label><input class="sel" type="password" id="lg-p" autocomplete="current-password" enterkeyhint="go"><div class="box bad" id="lg-e" hidden style="margin-top:10px"></div><button class="btn pri" data-act="iphlogin">Masuk</button>
  <p class="hint">Admin: semua menu. Commerce &amp; Finance: tambah/ubah Event, Invoice, Kas. Operation: tambah/ubah closing, Bahan, Set Kemasan, Menu &amp; Resep, Peralatan. Menu lain tampil hanya-lihat.</p></div>
  <p class="hint" style="text-align:center">Data per ${new Date(D.dibuat).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })} · <a href="#/atur" style="color:var(--ink2);font-weight:700">Pengaturan</a></p>`;
V.masuk = q => {
  if (!D.akun || !D.akun.length) return `<div class="box warn">Data dari laptop belum memuat akun. Buka aplikasi laptop sebagai Admin, tunggu OneDrive sinkron, lalu ambil data lagi.</div>`;
  const k = q.get('k') || '#/';
  return `<a class="back" href="${esc(k.replace(/\/(ubah|closing|baru).*$/, '') || '#/')}">← Kembali</a><div class="card"><h2>Masuk untuk mengubah data</h2><label class="f">Nama</label><select class="sel" id="lg-u">${D.akun.map(a => `<option value="${esc(a.id)}"${SES && SES.id === a.id ? ' selected' : ''}>${esc(a.nama)} – ${esc(PERAN_L[a.peran] || a.peran)}</option>`).join('')}</select><label class="f">Kata sandi</label><input class="sel" type="password" id="lg-p" autocomplete="current-password"><div class="box bad" id="lg-e" hidden style="margin-top:10px"></div><button class="btn pri" data-act="iphlogin" data-k="${esc(k)}">Masuk</button><p class="hint">Kata sandi sama dengan di aplikasi laptop. Setiap tambah, ubah, dan hapus masuk antrean dulu, lalu dikirim ke laptop.</p></div>`;
};
function perluMasuk(z) { // dipanggil halaman form; kembalikan HTML pengganti bila belum boleh
  if (!RAW()) return `<div class="box warn">Data iPhone ini dibuat aplikasi laptop versi lama. Pasang versi terbaru di laptop Admin, tunggu OneDrive sinkron, lalu ambil data lagi.</div>`;
  if (!SES) return '<div class="box warn">Data iPhone ini belum memuat akun, jadi hanya bisa melihat. Pasang versi terbaru di laptop Admin lalu ambil data lagi.</div>';
  if (!bolehZ(z)) return `<div class="box warn">Peran ${esc(PERAN_L[SES.peran])} hanya bisa melihat data ini. <button class="lnk" data-act="iphkeluar">Keluar dan masuk dengan akun lain</button></div>`;
  return '';
}

// ---------- Mesin form ----------
let FS = null; // { h, col, key, rec, base, baru, ui:{} }
const getP = (o, p) => p.split('.').reduce((a, k) => a == null ? a : a[k], o);
function setP(o, p, v) { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach((k, i) => { if (a[k] == null) a[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; a = a[k]; }); a[ks[ks.length - 1]] = v; }
const fi = (b, t, at = '') => `<input class="sel" data-b="${b}" value="${esc(t === 'rp' ? fRp(getP(FS.rec, b)) : t === 'rps' ? fRpS(getP(FS.rec, b)) : getP(FS.rec, b) ?? '')}"${t ? ` data-t="${t}"` : ''}${t === 'rp' || t === 'int' ? ' inputmode="numeric"' : t === 'rps' ? ' inputmode="text"' : ''} ${at}>`;
const fd = (b, at = '') => `<input class="sel" type="date" data-b="${b}" value="${esc(getP(FS.rec, b) || '')}" ${at}>`;
const fs = (b, opts, at = '') => `<select class="sel" data-b="${b}" ${at}>${opts.map(([v, l]) => `<option value="${esc(v)}"${String(getP(FS.rec, b) ?? '') === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
const fc = (b, l, at = '') => `<label class="chk"><input type="checkbox" data-b="${b}" data-t="bool"${getP(FS.rec, b) ? ' checked' : ''} ${at}> ${l}</label>`;
const L = (t, h) => `<label class="f">${t}</label>${h}`;
const seg = (b, opts, at = '') => `<div class="seg">${opts.map(([v, l]) => `<label><input type="radio" name="${b}" data-b="${b}" data-re="1" value="${v}"${getP(FS.rec, b) === v ? ' checked' : ''} ${at}><span>${l}</span></label>`).join('')}</div>`;
function formMulai(col, key, rec, base) {
  const h = location.hash;
  if (FS && FS.h === h) { FS.calc = null; return; }
  const p = key ? pendOf(col, key) : null;
  FS = { h, col, key, rec: p && p.jenis === 'simpan' ? clone(p.d.rec) : clone(rec), base: p && p.jenis === 'simpan' ? p.d.base : base, baru: !key, ui: {} };
}
function antreSimpan(label, kembali) {
  const q = antre(), key = FS.key || ('baru-' + idBaru());
  const i = q.findIndex(it => it.d && it.d.col === FS.col && it.d.key === key);
  const it = { id: idBaru(), jenis: 'simpan', d: { col: FS.col, key, rec: clone(FS.rec), base: FS.base, label }, ts: Date.now(), peran: SES.peran, oleh: SES.id };
  if (i >= 0) q[i] = it; else q.push(it);
  setAntre(q); FS = null; toast('Masuk antrean. Kirim ke laptop dari bar di bawah.'); go(kembali);
}
function antreHapus(col, key, base, label, kembali) {
  const q = antre().filter(it => !(it.d && it.d.col === col && it.d.key === key));
  if (!String(key).startsWith('baru-')) q.push({ id: idBaru(), jenis: 'hapus', d: { col, key, base, label }, ts: Date.now(), peran: SES.peran, oleh: SES.id });
  setAntre(q); FS = null; toast(String(key).startsWith('baru-') ? 'Data baru dibuang dari antrean.' : 'Penghapusan masuk antrean.'); go(kembali);
}
const yakin = b => { if (b.dataset.sure === '1') return true; b.dataset.sure = '1'; const t = b.textContent; b.textContent = 'Tekan sekali lagi untuk yakin'; setTimeout(() => { b.dataset.sure = ''; b.textContent = t; }, 4000); return false; };

// ---------- Event ----------
const rEv = id => RAW() && RAW().events.find(e => e.id === id);
const klienOpts = () => [['', '— pilih dari daftar Klien/EO —'], ...RAW().klien.slice().sort((a, b) => a.nama.localeCompare(b.nama)).map(k => [k.id, k.nama])];
const menuAktif = () => RAW().menu.filter(m => m.aktif);
const menuNm = id => (RAW().menu.find(m => m.id === id) || { nama: id }).nama;
function komposisiPaket(pid) { const p = RAW().paket.find(x => x.id === pid); return p ? clone(p.komposisi || []) : []; }
V.eventForm = id => {
  const s = perluMasuk('cf'); if (s) return s;
  const ex = id !== 'baru' ? rEv(id) : null; if (id !== 'baru' && !ex) return kosong('Event tidak ditemukan.');
  formMulai('events', ex ? ex.id : '', ex || { jenis: 'paket', nama: '', tanggal: '', tanggalSelesai: '', lokasi: '', status: 'rencana', klienId: '', eo: '', pic: '', telp: '', paketId: '', harga: '', items: [], sumberDeal: '', tglDeal: today(), promoOff: false, komposisi: [], estBiaya: clone(RAW().tplBiaya || []), sewaBooth: '', bagiHasil: '', menuIds: [], targetCup: {}, catatan: '' }, ex ? ex._rev || 0 : 0);
  const F = FS.rec, pk = F.jenis !== 'percup';
  F.items = F.items || []; F.estBiaya = F.estBiaya || []; F.menuIds = F.menuIds || []; F.targetCup = F.targetCup || {};
  if (pk && (!F.komposisi || !F.komposisi.length)) F.komposisi = komposisiPaket(F.paketId);
  const tutup = ex && ex._st === 'ditutup', kbaru = !F.klienId && F.eo && !RAW().klien.some(k => k.nama.trim().toLowerCase() === F.eo.trim().toLowerCase());
  const pakets = RAW().paket.filter(p => p.aktif || p.id === F.paketId);
  const mOpts = [['', '— pilih menu —'], ...RAW().menu.filter(m => m.aktif || F.komposisi.some(k => k.menuId === m.id)).map(m => [m.id, m.nama])];
  const msPc = F.menuIds.length ? F.menuIds : menuAktif().map(m => m.id);
  return `<a class="back" href="${ex ? '#/event/' + encodeURIComponent(ex.id) : '#/event'}">← Batal</a>${ex ? pendChip('events', ex.id) : ''}
  <div class="card"><h2>${ex ? 'Ubah event' : 'Event baru'}</h2>
    ${ex ? `<p class="hint" style="margin:0">${esc(ex.id)} · ${F.jenis === 'percup' ? 'Per cup' : 'Paket'} (jenis tidak bisa diubah)</p>` : L('Jenis event', seg('jenis', [['paket', 'Paket'], ['percup', 'Per Cup']]))}
    ${L('Nama acara', fi('nama', '', 'placeholder="mis. Pernikahan Rina &amp; Dimas"'))}
    <div class="row2"><div>${L('Tanggal event', fd('tanggal'))}</div><div>${L('Tanggal selesai', fd('tanggalSelesai'))}</div></div>
    ${L('Lokasi', fi('lokasi'))}
    ${L('Status', fs('status', [['rencana', 'Rencana'], ['konfirmasi', 'Terkonfirmasi'], ['batal', 'Dibatalkan']], tutup ? 'disabled' : ''))}
    <p class="hint">${tutup ? 'Event sudah ditutup lewat closing.' : 'Mulai hari event, status otomatis “Menunggu closing”; “Ditutup” dihitung dari closing.'}</p></div>
  <div class="card"><h2>${pk ? 'Klien / EO' : 'Penyelenggara (opsional)'}</h2>
    ${L('Pilih dari daftar Klien/EO', fs('klienId', klienOpts(), 'data-re="klien"'))}
    ${L(pk ? 'Nama EO / klien' : 'Nama penyelenggara', fi('eo', '', 'data-re="eo"'))}
    ${pk ? `<div class="row2"><div>${L('Nama PIC', fi('pic'))}</div><div>${L('No. WA / telepon', fi('telp', '', 'inputmode="tel"'))}</div></div>` : ''}
    ${kbaru ? fc('klienBaru', 'Simpan “' + esc(F.eo) + '” ke daftar Klien/EO') : ''}</div>
  ${pk ? `<div class="card"><h2>Paket &amp; harga</h2>
    ${L('Paket booth', fs('paketId', [['', '— pilih paket —'], ...pakets.map(p => [p.id, p.nama + (p.harga ? ' · ' + rp(p.harga) : '')])], 'data-re="paket"'))}
    ${L('Harga kesepakatan (Rp)', fi('harga', 'rp'))}
    <p class="hint">Isi harga paket saja. Biaya yang ditagihkan terpisah (mis. Fee Transport) diisi di Tambahan.</p>
    <h3>Tambahan di luar paket</h3>${F.items.map((x, i) => `<div class="ln">${L('Keterangan', fi('items.' + i + '.d', '', 'placeholder="mis. Fee Transport"'))}<div class="row2"><div>${L('Qty', fi('items.' + i + '.q', 'int'))}</div><div>${L('Harga (Rp)', fi('items.' + i + '.h', 'rps'))}</div></div><button class="lnk neg" data-act="frm-rm" data-p="items" data-i="${i}">Hapus baris</button></div>`).join('')}
    <button class="btn sm" data-act="frm-add" data-p="items">+ Tambahan</button>
    <div class="row2"><div>${L('Sumber deal', fi('sumberDeal', '', 'list="dl-sumber" placeholder="mis. Instagram"'))}</div><div>${L('Tanggal deal', fd('tglDeal'))}</div></div><datalist id="dl-sumber">${(RAW().sumber || []).map(x => `<option value="${esc(x)}">`).join('')}</datalist>
    ${fc('promoOff', 'Tanpa promo')}<p class="hint">Promo yang cocok (paket, sumber deal, tanggal deal) dipilih otomatis oleh laptop saat menerapkan.</p></div>
  <div class="card"><h2>Komposisi menu acara ini</h2>${F.paketId ? `${F.komposisi.map((k, i) => `<div class="ln"><div class="row2"><div>${L('Menu', fs('komposisi.' + i + '.menuId', mOpts))}</div><div>${L('Jumlah pax', fi('komposisi.' + i + '.cup', 'int'))}</div></div><button class="lnk neg" data-act="frm-rm" data-p="komposisi" data-i="${i}">Hapus baris</button></div>`).join('')}
    <button class="btn sm" data-act="frm-add" data-p="komposisi">+ Menu</button><button class="btn sm" data-act="ev-kompreset">Kembalikan ke komposisi paket</button>` : '<p class="hint" style="margin:0">Pilih paket dulu. Komposisi awalnya ikut paket.</p>'}</div>`
  : `<div class="card"><h2>Booth jualan per cup</h2><div class="row2"><div>${L('Sewa booth (Rp)', fi('sewaBooth', 'rp'))}</div><div>${L('Bagi hasil panitia (%)', fi('bagiHasil', '', 'inputmode="decimal" placeholder="0"'))}</div></div>
    <h3>Menu yang dijual</h3>${menuAktif().map(m => `<label class="chk"><input type="checkbox" data-menu="${esc(m.id)}"${F.menuIds.includes(m.id) ? ' checked' : ''}> ${esc(m.nama)} <span class="mini">${m.harga ? rp(m.harga) : 'harga belum diatur'}</span></label>`).join('') || '<p class="hint">Belum ada menu aktif.</p>'}
    <p class="hint">Bila tidak dicentang satu pun, semua menu aktif dipakai.</p>
    <h3>Perkiraan cup terjual per menu</h3>${msPc.map(i => L(esc(menuNm(i)), fi('targetCup.' + i, 'int', 'placeholder="0"'))).join('')}</div>`}
  <div class="card"><h2>Perkiraan biaya event</h2>${F.estBiaya.map((b, i) => `<div class="ln"><div class="row2"><div>${L('Keterangan', fi('estBiaya.' + i + '.ket'))}</div><div>${L('Perkiraan (Rp)', fi('estBiaya.' + i + '.n', 'rp'))}</div></div><button class="lnk neg" data-act="frm-rm" data-p="estBiaya" data-i="${i}">Hapus baris</button></div>`).join('') || '<p class="hint" style="margin:0">Belum ada perkiraan biaya.</p>'}
    <button class="btn sm" data-act="frm-add" data-p="estBiaya">+ Biaya</button><button class="btn sm" data-act="ev-tpl">Ambil biaya tetap dari template</button></div>
  <div class="card"><h2>Catatan</h2><textarea class="sel" data-b="catatan" rows="3">${esc(F.catatan || '')}</textarea></div>
  <button class="btn pri" data-act="ev-simpan">Simpan event</button>${ex ? `<button class="btn danger" data-act="ev-hapus">Hapus event</button>` : ''}
  <p class="hint">Masuk antrean, lalu diterapkan laptop dengan aturan yang sama seperti di laptop. Kebutuhan bahan & perkiraan laba ikut terhitung setelah data diambil ulang.</p>`;
};
// ---------- Invoice ----------
const rInv = no => RAW() && RAW().invoices.find(x => x.no === no);
V.invForm = (no, q) => {
  const s = perluMasuk('cf'); if (s) return s;
  const ex = no !== 'baru' ? rInv(no) : null; if (no !== 'baru' && !ex) return kosong('Invoice tidak ditemukan.');
  if (ex && !Array.isArray(ex.pays)) return '<div class="box warn">Invoice ini berformat lama. Ubah di laptop.</div>';
  const awal = () => { const b = { jns: 'WD', eo: '', pic: '', telp: '', acara: '', tglEv: '', lokasi: '', eventId: '', items: [{ d: '', q: '', h: '' }], pays: [], metode: 'QRIS', dompet: '', jatuh: '', catatan: '' }; const ev = q.get('ev'), p = ev && RAW().evPrefill[ev]; if (p) iPrefill(b, p); return b; };
  formMulai('invoices', ex ? ex.no : '', ex || awal(), ex ? ex._rev || 0 : 0);
  const F = FS.rec; F.items = F.items || []; F.pays = F.pays || [];
  if (q.get('bayar') && !FS.ui.bayar) { FS.ui.bayar = 1; F.pays.push({ k: F.pays.length ? 'Pelunasan' : 'DP Pertama', t: today(), n: '' }); }
  const tot = F.items.reduce((a, x) => a + (num(x.q) || 1) * numS(x.h), 0), paid = F.pays.reduce((a, p) => a + num(p.n), 0);
  const evs = RAW().events.filter(e => e.jenis !== 'percup' && e.status !== 'batal' && (e.id === F.eventId || !(RAW().invoices.some(x => x.eventId === e.id) || e.invoiceNo)));
  return `<a class="back" href="${ex ? '#/invoice/' + encodeURIComponent(ex.no) : '#/invoice'}">← Batal</a>${ex ? pendChip('invoices', ex.no) : ''}
  <div class="card"><h2>${ex ? 'Ubah invoice ' + esc(ex.no) : 'Invoice baru'}</h2>
    ${ex ? `<p class="hint" style="margin:0">Nomor dan tanggal terbit terkunci (ubah di laptop bila perlu).</p>` : `${L('Jenis invoice', fs('jns', [['WD', 'Wedding / paket (MZ-WD)'], ['EV', 'Event lain / per cup (MZ-EV)']]))}<p class="hint">Nomor dibuat otomatis oleh laptop saat menerapkan (urutan berikutnya, mis. ${esc(RAW().invNext || 'MZ-WD-…')}).</p>
    ${evs.length ? L('Ambil dari event', `<select class="sel" data-act2="inv-ev"><option value="">— pilih event paket —</option>${evs.map(e => `<option value="${esc(e.id)}"${F.eventId === e.id ? ' selected' : ''}>${esc((e.tanggal ? fDate(e.tanggal, 1) + ' · ' : '') + e.nama)}</option>`).join('')}</select>`) + '<p class="hint">Data EO, acara, dan ringkasan tagihan terisi dari event.</p>' : ''}`}
  </div>
  <div class="card"><h2>Pihak EO (yang membayar)</h2>${L('Nama EO / perusahaan', fi('eo'))}<div class="row2"><div>${L('Nama PIC', fi('pic'))}</div><div>${L('No. WA / telepon', fi('telp', '', 'inputmode="tel"'))}</div></div></div>
  <div class="card"><h2>Detail pesanan</h2>${L('Nama acara', fi('acara'))}<div class="row2"><div>${L('Tanggal event', fd('tglEv', 'data-re="tglev"'))}</div><div>${L('Lokasi', fi('lokasi'))}</div></div></div>
  <div class="card"><h2>Ringkasan tagihan</h2>${F.items.map((x, i) => `<div class="ln">${L('Paket / item', fi('items.' + i + '.d'))}<div class="row2"><div>${L('Qty', fi('items.' + i + '.q', 'int'))}</div><div>${L('Harga (Rp)', fi('items.' + i + '.h', 'rps'))}</div></div><button class="lnk neg" data-act="frm-rm" data-p="items" data-i="${i}">Hapus baris</button></div>`).join('')}
    <button class="btn sm" data-act="frm-add" data-p="items">+ Tambah paket / item</button><p class="hint">Qty kosong dihitung 1. Potongan: harga dengan tanda minus (mis. -500.000). Bonus pax gratis: harga 0.</p>${kv('Total tagihan', rp(tot), 'tot')}</div>
  <div class="card"><h2>Riwayat pembayaran</h2>${F.pays.map((p, i) => { const lk = p.s && !(FS.ui.unl || {})[i], ro = lk ? 'readonly' : ''; return `<div class="ln">${L('Keterangan' + (p.s ? ' · tersimpan' : ''), fi('pays.' + i + '.k', '', ro + ' placeholder="mis. DP Pertama"'))}<div class="row2"><div>${L('Tanggal', fd('pays.' + i + '.t', ro))}</div><div>${L('Nominal (Rp)', fi('pays.' + i + '.n', 'rp', ro))}</div></div>${lk ? `<button class="lnk" data-act="inv-unl" data-i="${i}">Ubah pembayaran ini</button>` : `<button class="lnk neg" data-act="frm-rm" data-p="pays" data-i="${i}">Hapus pembayaran</button>`}</div>`; }).join('') || '<p class="hint" style="margin:0">Belum ada pembayaran.</p>'}
    <button class="btn sm" data-act="inv-addpay">+ Tambah pembayaran</button>${kv('Sudah dibayar', rp(paid))}${kv('Sisa tagihan', rp(Math.max(tot - paid, 0)), 'tot')}
    <div class="row2"><div>${L('Metode bayar', fi('metode'))}</div><div>${L('Dompet tujuan', fs('dompet', [['', 'Otomatis (ikut metode)'], ['bca', 'Rekening BCA'], ['gopay', 'Saldo GoPay Merchant'], ['tunai', 'Kas tunai']]))}</div></div>
    ${L('Batas pelunasan', fd('jatuh', 'data-re="jatuh"'))}<p class="hint">Otomatis H-14 dari tanggal event; boleh diubah atau dikosongkan.</p>
    ${L('Catatan tambahan', `<textarea class="sel" data-b="catatan" rows="2">${esc(F.catatan || '')}</textarea>`)}
    ${ex ? fc('batal', 'Acara dibatalkan (invoice tetap tersimpan, sisa tidak ditagihkan)') : ''}</div>
  <button class="btn pri" data-act="inv-simpan">Simpan invoice</button>${ex ? `<button class="btn danger" data-act="inv-hapus">Hapus invoice</button>` : ''}
  <p class="hint">PDF invoice tetap dibuat di laptop. Pembayaran otomatis tercatat di Kas lewat dompet tujuan.</p>`;
};
function iPrefill(R, p) { ['eo', 'pic', 'telp', 'lokasi'].forEach(k => { R[k] = p[k] ? String(p[k]) : ''; }); R.acara = p.acara || ''; R.tglEv = p.tglEv || ''; R.eventId = p.eventId || ''; R.jns = p.jenis === 'percup' ? 'EV' : 'WD'; R.items = (p.items && p.items.length ? p.items : [{ d: '', q: '', h: '' }]).map(x => ({ d: String(x.d || ''), q: String(x.q || ''), h: String(x.h || '') })); if (R.tglEv && !R.jatuhKosong) R.jatuh = minHari(R.tglEv, 14); }
// ---------- Kas ----------
V.kasForm = id => {
  const s = perluMasuk('cf'); if (s) return s;
  const ex = id !== 'baru' ? RAW().kas.find(k => k.id === id) : null; if (id !== 'baru' && !ex) return kosong('Catatan kas ini dibuat otomatis (invoice/closing/peralatan) atau sudah tidak ada. Ubah dari sumbernya.');
  formMulai('kas', ex ? ex.id : '', ex || { tgl: today(), jenis: 'keluar', dompet: 'tunai', ke: 'bca', kategori: 'bahan', n: '', ket: '' }, ex ? ex._rev || 0 : 0);
  const F = FS.rec, ds = D.dompet.map(d => [d.id, d.nama]);
  const kat = F.jenis === 'masuk' ? (D.katMasuk || { modal: 'Setoran modal', lain: 'Pemasukan lain' }) : (D.katKeluar || {});
  if (F.jenis !== 'pindah' && !kat[F.kategori]) F.kategori = Object.keys(kat)[0] || '';
  return `<a class="back" href="#/kas">← Batal</a>${ex ? pendChip('kas', ex.id) : ''}<div class="card"><h2>${ex ? 'Ubah catatan kas' : 'Catatan kas baru'}</h2>
    ${seg('jenis', [['masuk', 'Uang masuk'], ['keluar', 'Uang keluar'], ['pindah', 'Pindah dompet']])}
    <div class="row2"><div>${L('Tanggal', fd('tgl'))}</div><div>${L('Nominal (Rp)', fi('n', 'rp'))}</div></div>
    ${L(F.jenis === 'pindah' ? 'Dari dompet' : 'Dompet', fs('dompet', ds))}
    ${F.jenis === 'pindah' ? L('Ke dompet', fs('ke', ds)) : L('Kategori', fs('kategori', Object.entries(kat)))}
    ${L('Keterangan', fi('ket', '', 'placeholder="mis. belanja susu &amp; cup di toko X"'))}
    <p class="hint">${F.jenis === 'pindah' ? 'Pindah dompet bukan biaya (mis. pencairan GoPay ke BCA).' : F.jenis === 'keluar' ? 'Belanja & biaya untuk event dicatat di closing; beli aset di Peralatan (laptop) – keduanya otomatis masuk Kas.' : ''}</p></div>
  <button class="btn pri" data-act="kas-simpan">Simpan</button>${ex ? `<button class="btn danger" data-act="kas-hapus">Hapus</button>` : ''}`;
};
// ---------- Draf closing (Operation) ----------
V.clForm = id => {
  const s = perluMasuk('op'); if (s) return s;
  const e = D.events.find(x => x.id === id), r = rEv(id); if (!e || !r) return kosong('Event tidak ditemukan.');
  if (RAW().clFinal.includes(id)) return '<div class="box warn">Closing event ini sudah ditutup. Ubah di laptop.</div>';
  const ex = RAW().closing.find(c => c.id === id), nb = RAW().clBaru[id];
  if (!ex && !nb) return '<div class="box warn">Event ini belum menunggu closing (closing dibuka mulai hari event).</div>';
  formMulai('closing', id, ex || nb, ex ? ex._rev || 0 : 0);
  const F = FS.rec, pc = e.jenis === 'percup'; F.biaya = F.biaya || [];
  const mp = pc ? ((F.tunai = F.tunai || { cara: 'manual', manual: {} }).manual = F.tunai.manual || {}, 'tunai.manual') : (F.pakai = F.pakai || {}, 'pakai');
  const ids = [...new Set([...(e.mn || []).map(m => m.id), ...Object.keys(getP(F, mp) || {})])];
  return `<a class="back" href="#/event/${encodeURIComponent(id)}">← Batal</a>${pendChip('closing', id)}<div class="card"><h2>${ex ? 'Ubah draf closing' : 'Isi closing'}</h2><p class="hint" style="margin:0">${esc(e.nama)} · ${fDate(e.tgl)}</p></div>
  <div class="card"><h2>Biaya event</h2>${F.biaya.map((b, i) => `<div class="ln">${L('Keterangan' + (b.alat ? ' · peralatan' : ''), fi('biaya.' + i + '.ket'))}<div class="row2"><div>${L('Aktual (Rp)', fi('biaya.' + i + '.n', 'rp'))}</div><div>${L('Dibayar dari', fs('biaya.' + i + '.dompet', [['tunai', 'Kas tunai'], ['bca', 'Rekening BCA'], ['gopay', 'GoPay']]))}</div></div>${b.est ? `<p class="hint" style="margin:2px 0 0">Perkiraan di event: ${rp(num(b.est))}</p>` : ''}<button class="lnk neg" data-act="frm-rm" data-p="biaya" data-i="${i}">Hapus baris</button></div>`).join('') || '<p class="hint" style="margin:0">Belum ada biaya.</p>'}
    <button class="btn sm" data-act="cl-addb">+ Biaya</button></div>
  <div class="card"><h2>${pc ? 'Cup terjual tunai per menu' : 'Pax tersaji per menu'}</h2>${ids.map(i => L(esc(menuNm(i)), fi(mp + '.' + i, 'int', 'placeholder="0"'))).join('') || '<p class="hint">Menu event belum dipilih.</p>'}
    <p class="hint">${pc ? 'Penjualan QRIS diimpor dari laporan GoPay di laptop.' : 'Termasuk pax bonus promo.'}</p></div>
  <div class="card"><h2>Catatan</h2><textarea class="sel" data-b="catatan" rows="3">${esc(F.catatan || '')}</textarea></div>
  <button class="btn pri" data-act="cl-simpan">Simpan draf closing</button>${ex ? `<button class="btn danger" data-act="cl-hapus">Hapus draf closing</button>` : ''}
  <p class="hint">Impor GoPay, modal aktual, dan “Simpan &amp; tutup event” tetap di laptop.</p>`;
};
// ---------- Antrean & kirim ----------
const teksUsul = it => {
  const d = it.d || {};
  if (it.jenis === 'simpan' || it.jenis === 'hapus') return esc(d.label || it.jenis);
  const ev = D && D.events.find(e => e.id === d.eventId);
  switch (it.jenis) {
    case 'bayar': return `Pembayaran ${esc(d.no)}: ${esc(d.k)} ${rp(d.n)}`;
    case 'kas': return `Kas ${esc(d.jenis)}: ${rp(d.n)} · ${esc(d.ket || '')}`;
    case 'klien': return `Klien baru: ${esc(d.nama)}`;
    case 'event': return `Event baru: ${esc(d.nama)}`;
    case 'closing': return `Closing ${esc(ev ? ev.nama : d.eventId)}`;
    default: return esc(it.jenis);
  }
};
const akunNm = id => ((D && D.akun) || []).find(a => a.id === id)?.nama || id || '';
V.antrean = () => {
  const q = antre(), qf = LS.get(K_QF, null), punya = SES ? q.filter(it => !it.oleh || it.oleh === SES.id) : [];
  return `<div class="card"><h2>Antrean ubahan (${q.length})</h2>${q.length ? q.map((it, i) => `<div class="li"><div class="m"><div class="t">${teksUsul(it)}</div>${it.gagal ? `<div class="d neg">Belum tersimpan: ${esc(it.gagal)}</div>` : msTulis() && langsungOp(it) ? '<div class="d">Akan langsung tersimpan di OneDrive.</div>' : ''}<div class="d">${esc(akunNm(it.oleh))} · ${new Date(it.ts).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div></div><button class="lnk neg" data-act="iphhapus" data-i="${i}">Batalkan</button></div>`).join('') : kosong('Antrean kosong.')}
  ${q.length ? (SES ? `<button class="btn pri" data-act="iphkirim">Kirim ${punya.length} ubahan ${msTulis() ? 'ke OneDrive' : 'ke laptop'}</button>${punya.length < q.length ? `<p class="hint">${q.length - punya.length} ubahan dibuat akun lain – masuk dengan akun itu untuk mengirimnya.</p>` : ''}${msTulis() ? '<p class="hint">Terhubung ke Microsoft: ubahan <b>Bahan, Set Kemasan, Menu &amp; Resep (kecuali hapus menu), dan Peralatan</b> langsung tersimpan di OneDrive tanpa laptop. Event, Invoice, Kas, dan Closing dikirim ke OneDrive › Masukan iPhone dan diterapkan laptop saat dibuka.</p>' : ''}${msTulis() ? '' : '<ol class="steps hint"><li>Pilih <b>Simpan ke File</b>.</li><li>Buka <b>OneDrive</b> → folder data aplikasi → <b>Masukan iPhone</b> → Simpan.</li><li>Laptop menerapkannya saat dibuka (atau sudah terbuka).</li></ol>'}` : `<a class="btn pri" href="#/masuk?k=${encodeURIComponent('#/antrean')}">Masuk untuk mengirim</a>`) : ''}</div>
  ${qf ? `<div class="card"><h2>Pengiriman terakhir</h2><p class="hint" style="margin:0 0 8px">${qf.n} ubahan, ${new Date(qf.ts).toLocaleString('id-ID')}. Bila sudah tersimpan di OneDrive › Masukan iPhone, kosongkan dari antrean. Bila belum, kirim ulang (aman, tidak tercatat dua kali).</p><button class="btn" data-act="iphulang">Kirim ulang</button><button class="btn" data-act="iphklr">Sudah tersimpan – hapus dari antrean</button></div>` : ''}
  ${SES ? `<p class="hint">Masuk sebagai <b>${esc(SES.nama)}</b> (${esc(PERAN_L[SES.peran])}) · <button class="lnk" data-act="iphkeluar">Keluar</button></p>` : ''}`;
};
async function buatFileMasukan(pilih) {
  const q = antre().filter(it => (!it.oleh || it.oleh === SES.id) && (!pilih || pilih(it))); if (!q.length || !SES) return null;
  const items = q.map(it => ({ id: it.id, jenis: it.jenis, d: it.d })), fid = 'M' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
  const bukti = hex(await crypto.subtle.digest('SHA-256', enc(SES.hash + ':' + fid + ':' + JSON.stringify(items))));
  const isi = { fmt: 'monza-masukan', v: 2, id: fid, oleh: { id: SES.id, nama: SES.nama }, dibuat: new Date().toISOString(), items, bukti };
  return { name: 'Masukan-' + fid + '.json', text: JSON.stringify(isi), n: items.length, ids: q.map(it => it.id) };
}
async function bagikanFile(fl) {
  const f = new File([fl.text], fl.name, { type: 'application/json' });
  try { if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: 'Masukan Monza' }); return 'share'; } } catch (e) { if (e && e.name === 'AbortError') return 'batal'; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = fl.name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return 'unduh';
}

// ---------- V18: Operation (Bahan, Set Kemasan, Menu & Resep, Peralatan) langsung ke OneDrive – tanpa menunggu laptop ----------
// Aturannya disalin dari laptop (mSimpanOp/mHapus). Setiap simpan membaca berkas terbaru di OneDrive, mengecek nomor revisi (_rev),
// lalu menulis dengan pengaman versi berkas (If-Match) sehingga tidak bisa menimpa ubahan perangkat lain.
const gU = (rel, q) => gUrl(folderData() + '/' + rel, q);
const DIR_OP = { bahan: 'operation/bahan', setkemasan: 'operation/setkemasan', menu: 'operation/menu', peralatan: 'operation/peralatan' };
const PFX_OP = { bahan: 'BH', setkemasan: 'SK', menu: 'MN', peralatan: 'AL' };
const NM_OP = { bahan: 'bahan', setkemasan: 'set kemasan', menu: 'menu', peralatan: 'peralatan' };
const safeId = id => String(id || 'tanpa-nomor').replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 120);
const idAman = v => String(v || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 24).toUpperCase();
const isTgl = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
const iphStr = (v, n = 300) => String(v == null ? '' : v).slice(0, n);
const iphTgl = v => isTgl(v) ? v : '';
const iphRows = (Lr, f) => (Array.isArray(Lr) ? Lr : []).slice(0, 60).map(f);
const decStr = (v, n = 20) => String(v == null ? '' : v).replace(/[^\d.,]/g, '').slice(0, n);
const basiMsg = apa => apa + ' sudah diubah di perangkat lain sesudah data iPhone diambil. Ambil data terbaru di iPhone, lalu ulangi perubahannya.';
const langsungOp = it => !!(it && it.d && DIR_OP[it.d.col] && (it.jenis === 'simpan' || (it.jenis === 'hapus' && it.d.col !== 'menu')));
async function gBaca(at, rel) { // → { data, etag } atau null bila berkas tidak ada
  const h = { Authorization: 'Bearer ' + at };
  const m = await fetch(gU(rel), { headers: h }); if (m.status === 404) return null; if (!m.ok) throw new Error('OneDrive menolak (' + m.status + ').');
  const meta = await m.json();
  const c = await fetch(gU(rel, '/content'), { headers: h }); if (c.status === 404) return null; if (!c.ok) throw new Error('OneDrive menolak (' + c.status + ').');
  let data; try { data = JSON.parse(await c.text()); } catch (e) { throw new Error('Berkas sedang disinkronkan OneDrive. Coba lagi sebentar lagi.'); }
  return { data, etag: meta.eTag || meta.cTag || '' };
}
async function gTulisRec(at, rel, obj, etag) { // 'ok' | 'konflik'
  const h = { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' };
  if (etag) h['If-Match'] = etag;
  const r = await fetch(gU(rel, '/content' + (etag ? '' : '?@microsoft.graph.conflictBehavior=fail')), { method: 'PUT', headers: h, body: JSON.stringify(obj, null, 2) });
  if (r.status === 409 || r.status === 412) return 'konflik';
  if (r.status === 401 || r.status === 403) throw new Error('OneDrive menolak (izin tulis belum diberikan).');
  if (!r.ok) throw new Error('OneDrive menolak (' + r.status + ').');
  return 'ok';
}
async function gDaftarRec(at, dir) { // baca semua berkas json di satu folder data (paralel, 6 sekaligus)
  const h = { Authorization: 'Bearer ' + at }, names = [];
  let url = gU(dir, '/children?$select=name,file&$top=200');
  while (url) {
    const r = await fetch(url, { headers: h }); if (r.status === 404) return []; if (!r.ok) throw new Error('OneDrive menolak (' + r.status + ').');
    const j = await r.json();
    for (const f of (j.value || [])) if (/\.json$/.test(f.name) && !/\.tmp-/.test(f.name)) names.push(f.name);
    url = j['@odata.nextLink'] || '';
  }
  const out = []; let i = 0;
  const kerja = async () => { while (i < names.length) { const n = names[i++]; const c = await fetch(gU(dir + '/' + n, '/content'), { headers: h }); if (!c.ok) continue; try { const o = JSON.parse(await c.text()); if (o && o.id && safeId(o.id) + '.json' === n) out.push(o); } catch (e) { /* berkas sedang disinkronkan / rusak: lewati */ } } };
  await Promise.all(Array.from({ length: Math.min(6, names.length) }, kerja));
  return out;
}
// V18.1: ↻ juga membaca langsung folder Operation di OneDrive, agar ubahan dari iPhone tidak "hilang"
// sebelum laptop Admin membuat ulang Monza iPhone Data.json.
async function segarkanOp(at) {
  const R = RAW(); if (!R || !R.bahan) return false;
  const [bahan, setkemasan, menu, peralatan] = await Promise.all(['bahan', 'setkemasan', 'menu', 'peralatan'].map(c => gDaftarRec(at, DIR_OP[c])));
  const urut = a => a.sort((x, y) => String(x.nama || '').localeCompare(String(y.nama || '')));
  if (bahan.length || !R.bahan.length) R.bahan = urut(bahan);
  if (setkemasan.length || !R.setkemasan.length) R.setkemasan = urut(setkemasan);
  if (peralatan.length || !R.peralatan.length) R.peralatan = urut(peralatan);
  if (menu.length || !R.menu.length) { const lama = Object.fromEntries(R.menu.map(m => [m.id, m])); R.menu = urut(menu.map(m => ({ id: m.id, nama: m.nama || '', harga: lama[m.id] ? lama[m.id].harga : num(m.harga), aktif: m.aktif !== false, resep: m.resep || [], catatan: m.catatan || '', _rev: m._rev || 0 }))); }
  D._opLangsung = new Date().toISOString(); LS.set(K_DATA, D); return true;
}
const jejakIph = cur => ({ _rev: ((cur && cur._rev) || 0) + 1, _upd: new Date().toISOString(), _dev: 'iPhone', _by: SES.nama, _peran: SES.peran, _via: 'iPhone' });
const bacaCache = at => { const m = {}; return async (col, id) => { const k = col + '/' + id; if (!(k in m)) m[k] = id ? ((await gBaca(at, DIR_OP[col] + '/' + safeId(id) + '.json')) || {}).data || null : null; return m[k]; }; };
async function terapkanOp(it, at) {
  const d = it.d, col = d.col, apa = NM_OP[col];
  if (!SES || !(PZ[SES.peran] || []).includes('op')) return { ok: false, alasan: 'Peran ini tidak berhak mengubah ' + apa + '.' };
  const rel = id => DIR_OP[col] + '/' + safeId(id) + '.json', baca = bacaCache(at);
  if (it.jenis === 'hapus') {
    const r = await gBaca(at, rel(d.key)); if (!r) return { ok: true, sudah: true };
    if ((r.data._rev || 0) !== num(d.base)) return { ok: false, alasan: basiMsg(apa + ' ' + d.key) };
    if (col === 'bahan') { const di = [...(await gDaftarRec(at, DIR_OP.menu)).filter(m => (m.resep || []).some(x => x.bahanId === r.data.id)).map(m => m.nama), ...(await gDaftarRec(at, DIR_OP.setkemasan)).filter(st => (st.isi || []).some(x => x.bahanId === r.data.id)).map(st => 'set ' + st.nama)]; if (di.length) return { ok: false, alasan: 'Bahan "' + r.data.nama + '" dipakai di ' + di.join(', ') + '. Hapus dari resep dulu.' }; }
    if (col === 'setkemasan') { const di = (await gDaftarRec(at, DIR_OP.menu)).filter(m => (m.resep || []).some(x => x.setId === r.data.id)).map(m => m.nama); if (di.length) return { ok: false, alasan: 'Set "' + r.data.nama + '" dipakai di resep ' + di.join(', ') + '. Hapus dari resep dulu.' }; }
    const x = await fetch(gU(rel(d.key)), { method: 'DELETE', headers: { Authorization: 'Bearer ' + at, 'If-Match': r.etag } });
    if (x.status === 412) return { ok: false, alasan: basiMsg(apa) }; if (!x.ok && x.status !== 404) throw new Error('OneDrive menolak (' + x.status + ').');
    lokalOp(col, d.key, null); return { ok: true };
  }
  const src = d.rec || {}, base = num(d.base);
  let ex = null, etag = '';
  if (src.id) { const r = await gBaca(at, rel(src.id)); if (!r) return { ok: false, alasan: 'Data ' + apa + ' "' + (src.nama || src.id) + '" sudah tidak ada (dihapus di perangkat lain).' }; ex = r.data; etag = r.etag; }
  else { const r = await gBaca(at, rel(PFX_OP[col] + '-IPH-' + idAman(it.id))); if (r) { if (r.data.iph === it.id) return { ok: true, sudah: true }; return { ok: false, alasan: 'Nomor data bentrok, coba kirim lagi.' }; } }
  if (ex && ex.iphU === it.id) return { ok: true, sudah: true };
  if (ex && (ex._rev || 0) !== base) return { ok: false, alasan: basiMsg('Data ' + apa + ' "' + (ex.nama || ex.id) + '"') };
  const F = ex ? clone(ex) : { id: PFX_OP[col] + '-IPH-' + idAman(it.id) };
  F.nama = iphStr(src.nama, 160).trim();
  if (!F.nama) return { ok: false, alasan: 'Nama ' + apa + ' wajib diisi.' };
  let rec;
  if (col === 'bahan') {
    F.kategori = src.kategori === 'kemasan' ? 'kemasan' : 'bahan'; F.beliJumlah = decStr(src.beliJumlah); F.satuan = SATS.includes(src.satuan) ? src.satuan : 'gram';
    F.beliHarga = String(num(src.beliHarga) || ''); F.tglHarga = iphTgl(src.tglHarga); F.catatan = iphStr(src.catatan, 500); rec = F;
  } else if (col === 'setkemasan') {
    const isi = iphRows(src.isi, r => ({ bahanId: r.bahanId, qty: decStr(r.qty) }));
    for (const r of isi) if (!(await baca('bahan', r.bahanId))) r.bahanId = '';
    F.isi = isi.filter(x => x.bahanId); F.catatan = iphStr(src.catatan, 500); rec = F;
  } else if (col === 'menu') {
    F.aktif = src.aktif !== false; F.catatan = iphStr(src.catatan, 2000);
    const rs = iphRows(src.resep, r => r);
    const res = [];
    for (const r of rs) {
      if (r.setId && await (async () => { const g = await gBaca(at, DIR_OP.setkemasan + '/' + safeId(r.setId) + '.json'); return !!g; })()) res.push({ setId: r.setId, takaran: decStr(r.takaran) });
      else if (r.bahanId && await baca('bahan', r.bahanId)) res.push({ bahanId: r.bahanId, takaran: decStr(r.takaran) });
    }
    F.resep = res; if (!ex) F.harga = ''; rec = F;
  } else {
    const ds = ((D && D.dompet) || []).map(x => x.id), KA = RAW().katAlat || {}, KO = RAW().kondisi || {}, PR = RAW().pribadi || {};
    F.kategori = KA[src.kategori] ? src.kategori : 'lain'; F.kondisi = KO[src.kondisi] ? src.kondisi : 'baik';
    F.tglBeli = iphTgl(src.tglBeli); F.harga = String(num(src.harga) || ''); F.catatan = iphStr(src.catatan, 500);
    F.dompet = ds.includes(src.dompet) || PR[src.dompet] ? src.dompet : 'bca';
    F.servis = iphRows(src.servis, x => ({ tgl: iphTgl(x.tgl), ket: iphStr(x.ket, 160), biaya: String(num(x.biaya) || ''), dompet: ds.includes(x.dompet) ? x.dompet : 'tunai' })).filter(x => x.ket || num(x.biaya));
    if (F.dompet === 'talangan' && src.diganti) { F.diganti = true; F.gantiTgl = iphTgl(src.gantiTgl); F.gantiDompet = ds.includes(src.gantiDompet) ? src.gantiDompet : 'bca'; if (!F.gantiTgl) return { ok: false, alasan: 'Isi tanggal diganti untuk talangan "' + F.nama + '".' }; }
    else F.diganti = false;
    rec = { ...F };
    if (rec.dompet !== 'talangan') { delete rec.diganti; delete rec.gantiTgl; delete rec.gantiDompet; }
    else if (!rec.diganti) { delete rec.gantiTgl; delete rec.gantiDompet; }
    if (!ex) rec.servis = rec.servis || [];
  }
  if (ex) rec.iphU = it.id; else rec.iph = it.id;
  const out = { ...rec, ...jejakIph(ex) };
  const w = await gTulisRec(at, rel(out.id), out, ex ? etag : '');
  if (w === 'konflik') return { ok: false, alasan: basiMsg('Data ' + apa) };
  lokalOp(col, out.id, out); return { ok: true };
}
function lokalOp(col, id, rec) { // tampilan iPhone langsung ikut berubah (laptop mengambil dari OneDrive sendiri)
  const R = RAW(); if (!R || !R[col]) return;
  const pr = col === 'menu' && rec ? { id: rec.id, nama: rec.nama || '', harga: num(rec.harga), aktif: rec.aktif !== false, resep: rec.resep || [], catatan: rec.catatan || '', _rev: rec._rev || 0 } : rec;
  const i = R[col].findIndex(x => x.id === id);
  if (!pr) { if (i >= 0) R[col].splice(i, 1); } else if (i >= 0) R[col][i] = pr; else R[col].push(pr);
  LS.set(K_DATA, D);
}

// ---------- Ikat isian ----------
function ikat(el) {
  const b = el.dataset.b; if (!b || !FS) return false;
  const t = el.dataset.t; let v = el.type === 'checkbox' ? el.checked : el.value;
  if (t === 'rp') { v = String(num(v) || ''); el.value = fRp(v); }
  else if (t === 'rps') { const raw = el.value.trim(); v = String(numS(raw) || ''); el.value = /^[-−]$/.test(raw) ? '-' : fRpS(v); }
  else if (t === 'int') { v = String(num(v) || ''); el.value = v; }
  setP(FS.rec, b, v); return true;
}
function rerenderJaga() { const y = window.scrollY; render(); window.scrollTo(0, y); }
document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.b && e.target.type !== 'checkbox' && e.target.type !== 'radio' && e.target.tagName !== 'SELECT') { ikat(e.target); if (FS && FS.calc) FS.calc(); } });
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset && el.dataset.menu && FS) { const id = el.dataset.menu; FS.rec.menuIds = el.checked ? [...new Set([...(FS.rec.menuIds || []), id])] : (FS.rec.menuIds || []).filter(x => x !== id); rerenderJaga(); return; }
  if (el.dataset && el.dataset.act2 === 'inv-ev' && FS) { const p = RAW().evPrefill[el.value]; if (p) { iPrefill(FS.rec, p); toast('Terisi dari event. Cek lalu simpan.'); } else FS.rec.eventId = ''; rerenderJaga(); return; }
  if (!(el.dataset && el.dataset.b) || !FS) return;
  if (el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'radio' || el.type === 'date') ikat(el);
  const re = el.dataset.re;
  if (re === 'klien') { const k = RAW().klien.find(x => x.id === FS.rec.klienId); if (k) { FS.rec.eo = k.nama; FS.rec.pic = k.pic || FS.rec.pic || ''; FS.rec.telp = k.telp || FS.rec.telp || ''; } rerenderJaga(); }
  else if (re === 'paket') { const p = RAW().paket.find(x => x.id === FS.rec.paketId); if (p && !num(FS.rec.harga)) FS.rec.harga = String(p.harga || ''); FS.rec.komposisi = komposisiPaket(FS.rec.paketId); rerenderJaga(); }
  else if (re === 'eo') rerenderJaga();
  else if (re === 'tglev') { if (!FS.rec.jatuhKosong && FS.rec.tglEv && !rInv(FS.key || '')) FS.rec.jatuh = minHari(FS.rec.tglEv, 14); rerenderJaga(); }
  else if (re === 'jatuh') { FS.rec.jatuhKosong = !FS.rec.jatuh; }
  else if (re === '1') rerenderJaga();
});
const BARIS = { items: () => ({ d: '', q: '', h: '' }), komposisi: () => ({ menuId: '', cup: '' }), estBiaya: () => ({ ket: '', n: '' }), pays: () => ({ k: '', t: today(), n: '' }), biaya: () => ({ ket: '', n: '', dompet: 'tunai' }), isi: () => ({ bahanId: '', qty: '1' }), resep: () => ({ bahanId: '', takaran: '' }), servis: () => ({ tgl: today(), ket: '', biaya: '', dompet: 'tunai' }) };
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act;
  if (!/^(iph|frm-|ev-|inv-|kas-|cl-)/.test(a)) return;
  if (a === 'iphlogin') { const e2 = $('#lg-e'); b.disabled = true; b.textContent = 'Memeriksa…'; await new Promise(r => setTimeout(r, 30)); const r = await masukIn($('#lg-u').value, $('#lg-p').value); b.disabled = false; b.textContent = 'Masuk'; if (!r.ok) { e2.hidden = false; e2.textContent = r.msg; return; } LS.set('mz_iph_last', SES.id); toast('Masuk sebagai ' + SES.nama + '.'); FS = null; if (b.dataset.k) go(b.dataset.k); else render(); return; }
  if (a === 'iphkeluar') { SES = null; SS.set(null); FS = null; go('#/'); return; }
  if (a === 'iphhapus') { const q = antre(); q.splice(+b.dataset.i, 1); setAntre(q); render(); return; }
  if (a === 'iphkirim' && msTulis() && SES) { // V18: Operation langsung ke OneDrive; sisanya dikirim sebagai file untuk laptop
    b.disabled = true; const t0 = b.textContent; b.textContent = 'Mengirim…';
    try {
      const at = await msToken(); if (!at) throw new Error('Sesi Microsoft habis. Masuk lagi di Pengaturan.');
      let q = antre(), ok = 0, gagal = 0;
      for (const it of q.filter(x => (!x.oleh || x.oleh === SES.id) && langsungOp(x))) {
        let r; try { r = await terapkanOp(it, at); } catch (err) { r = { ok: false, alasan: (err && err.message) || 'Gagal terhubung ke OneDrive.', sementara: true }; }
        q = antre(); const i = q.findIndex(x => x.id === it.id); if (i < 0) continue;
        if (r.ok) { q.splice(i, 1); ok++; } else { q[i] = { ...q[i], gagal: r.alasan }; gagal++; }
        setAntre(q);
      }
      let kirimLaptop = 0;
      const fl = await buatFileMasukan(x => !langsungOp(x));
      if (fl) { LS.set(K_QF, { name: fl.name, text: fl.text, n: fl.n, ids: fl.ids, ts: Date.now() }); await msKirimFile(fl.name, fl.text); const ids = new Set(fl.ids); setAntre(antre().filter(x => !ids.has(x.id))); LS.del(K_QF); kirimLaptop = fl.n; }
      toast([ok ? ok + ' tersimpan langsung di OneDrive' : '', kirimLaptop ? kirimLaptop + ' dikirim untuk diterapkan laptop' : '', gagal ? gagal + ' perlu dicek (lihat antrean)' : ''].filter(Boolean).join(' · ') || 'Tidak ada yang dikirim.', 6000);
    } catch (err) { toast((err && err.message) || 'Gagal mengirim.', 6000); }
    render(); return;
  }
  if (a === 'iphkirim' || a === 'iphulang') {
    const fl = a === 'iphulang' ? LS.get(K_QF, null) : await buatFileMasukan(); if (!fl) return;
    LS.set(K_QF, { name: fl.name, text: fl.text, n: fl.n, ids: fl.ids, ts: Date.now() });
    if (msTulis()) { // V18: langsung ke OneDrive, tanpa aplikasi Files
      b.disabled = true; const t0 = b.textContent; b.textContent = 'Mengirim…';
      try { await msKirimFile(fl.name, fl.text); const ids = new Set(fl.ids || []); setAntre(antre().filter(it => !ids.has(it.id))); LS.del(K_QF); toast('Terkirim ke OneDrive (' + fl.n + ' ubahan). Laptop menerapkannya saat dibuka.', 5200); render(); return; }
      catch (err) { b.disabled = false; b.textContent = t0; toast((err && err.message ? err.message : 'Gagal mengirim') + ' Memakai cara file…', 5200); }
    }
    const r = await bagikanFile(fl); if (r === 'batal') toast('Pengiriman dibatalkan. Antrean tetap tersimpan.'); else toast(r === 'unduh' ? 'File diunduh. Simpan ke OneDrive › Masukan iPhone.' : 'Pilih Simpan ke File → OneDrive › Masukan iPhone.', 5200);
    render(); return;
  }
  if (a === 'iphklr') { const qf = LS.get(K_QF, null), ids = new Set((qf && qf.ids) || []); setAntre(antre().filter(it => qf && qf.ids ? !ids.has(it.id) : false)); LS.del(K_QF); toast('Ubahan terkirim dihapus dari antrean.'); render(); return; }
  if (!FS) return;
  const F = FS.rec;
  if (a === 'frm-add') { const p = b.dataset.p; F[p] = F[p] || []; F[p].push(BARIS[p]()); rerenderJaga(); return; }
  if (a === 'frm-rm') { const p = b.dataset.p; F[p].splice(+b.dataset.i, 1); rerenderJaga(); return; }
  if (a === 'ev-kompreset') { F.komposisi = komposisiPaket(F.paketId); rerenderJaga(); return; }
  if (a === 'ev-tpl') { const ada = new Set((F.estBiaya || []).map(x => String(x.ket || '').trim().toLowerCase())); const baru = (RAW().tplBiaya || []).filter(x => !ada.has(String(x.ket).trim().toLowerCase())); F.estBiaya = [...(F.estBiaya || []), ...clone(baru)]; toast(baru.length ? baru.length + ' biaya tetap ditambahkan.' : 'Semua biaya tetap sudah ada.'); rerenderJaga(); return; }
  if (a === 'ev-simpan') {
    if (!String(F.nama || '').trim() || !F.tanggal) { toast('Isi nama acara dan tanggal event dulu.'); return; }
    if (F.tanggalSelesai && F.tanggalSelesai < F.tanggal) { toast('Tanggal selesai tidak boleh sebelum tanggal event.'); return; }
    antreSimpan((FS.baru ? 'Event baru: ' : 'Ubah event: ') + F.nama, FS.baru ? '#/event' : '#/event/' + encodeURIComponent(FS.key)); return;
  }
  if (a === 'ev-hapus') {
    const ev = D.events.find(x => x.id === FS.key), cl = RAW().closing.some(c => c.id === FS.key) || RAW().clFinal.includes(FS.key);
    if ((ev && ev.inv) || cl) { toast('Event ini masih punya ' + [ev && ev.inv ? 'invoice ' + ev.inv.no : '', cl ? 'closing' : ''].filter(Boolean).join(' dan ') + ', jadi belum bisa dihapus. Hapus invoicenya dulu (bila belum ada pembayaran) atau ubah status menjadi Dibatalkan.', 5200); return; }
    if (!yakin(b)) return; antreHapus('events', FS.key, FS.base, 'Hapus event: ' + (F.nama || FS.key), '#/event'); return;
  }
  if (a === 'inv-addpay') { F.pays.push({ k: F.pays.length ? 'Pelunasan' : 'DP Pertama', t: today(), n: '' }); rerenderJaga(); return; }
  if (a === 'inv-unl') { FS.ui.unl = { ...(FS.ui.unl || {}), [b.dataset.i]: 1 }; rerenderJaga(); return; }
  if (a === 'inv-simpan') {
    if (!String(F.eo || F.acara || '').trim()) { toast('Isi nama EO atau nama acara dulu.'); return; }
    F.pays = F.pays.filter(p => num(p.n));
    antreSimpan((FS.baru ? 'Invoice baru: ' : 'Ubah invoice ' + FS.key + ': ') + (F.eo || F.acara), FS.baru ? '#/invoice' : '#/invoice/' + encodeURIComponent(FS.key)); return;
  }
  if (a === 'inv-hapus') { if ((F.pays || []).some(p => num(p.n) && p.s)) { toast('Invoice yang sudah ada pembayaran tidak bisa dihapus; centang “Acara dibatalkan” lalu simpan.', 5200); return; } if (!yakin(b)) return; antreHapus('invoices', FS.key, FS.base, 'Hapus invoice ' + FS.key, '#/invoice'); return; }
  if (a === 'kas-simpan') {
    if (!num(F.n) || !F.tgl) { toast('Isi tanggal dan nominal.'); return; }
    if (F.jenis === 'pindah' && F.dompet === F.ke) { toast('Dompet asal dan tujuan sama.'); return; }
    antreSimpan((FS.baru ? 'Kas baru ' : 'Ubah kas ') + F.jenis + ': ' + rp(num(F.n)) + (F.ket ? ' · ' + F.ket : ''), '#/kas'); return;
  }
  if (a === 'kas-hapus') { if (!yakin(b)) return; antreHapus('kas', FS.key, FS.base, 'Hapus kas: ' + rp(num(F.n)) + (F.ket ? ' · ' + F.ket : ''), '#/kas'); return; }
  if (a === 'cl-addb') { F.biaya.push(BARIS.biaya()); rerenderJaga(); return; }
  if (a === 'cl-simpan') { const ev = D.events.find(x => x.id === FS.key); antreSimpan('Draf closing: ' + (ev ? ev.nama : FS.key), '#/event/' + encodeURIComponent(FS.key)); return; }
  if (a === 'cl-hapus') { if (!yakin(b)) return; const ev = D.events.find(x => x.id === FS.key); antreHapus('closing', FS.key, FS.base, 'Hapus draf closing: ' + (ev ? ev.nama : FS.key), '#/event/' + encodeURIComponent(FS.key)); return; }
});
// ---------- V17: menu Operation – Bahan, Set Kemasan, Menu & Resep, Peralatan ----------
// Lihat untuk semua peran; tambah/ubah/hapus untuk Operation & Admin. Aturan simpan/hapus sama dengan desktop (diterapkan laptop).
const decI = v => { let s = String(v ?? '').trim().replace(/\s/g, ''); if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(',', '.'); const n = parseFloat(s); return isFinite(n) ? n : 0; };
const rpd = n => 'Rp ' + (n || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 });
const opSiap = () => !!(RAW() && RAW().bahan);
const bhn = id => RAW().bahan.find(b => b.id === id);
const setOf = id => RAW().setkemasan.find(s => s.id === id);
const hSat = b => decI(b.beliJumlah) > 0 ? num(b.beliHarga) / decI(b.beliJumlah) : 0;
const hppSetI = st => (st.isi || []).reduce((a, r) => { const b = bhn(r.bahanId); return a + (b ? decI(r.qty) * hSat(b) : 0); }, 0);
function hppMenuI(m) {
  let hpp = 0; const kurang = [];
  (m.resep || []).forEach(r => {
    if (r.setId) { const st = setOf(r.setId); if (!st) { kurang.push('set terhapus'); return; } (st.isi || []).forEach(x => { const b = bhn(x.bahanId); if (!b || !hSat(b)) kurang.push(b ? b.nama : 'bahan terhapus'); }); hpp += decI(r.takaran) * hppSetI(st); return; }
    if (!r.bahanId) return; const b = bhn(r.bahanId); if (!b) { kurang.push('bahan terhapus'); return; } if (!hSat(b)) kurang.push(b.nama); hpp += decI(r.takaran) * hSat(b);
  });
  const ada = (m.resep || []).some(r => r.bahanId || r.setId);
  return { hpp, ada, lengkap: ada && !kurang.length, kurang };
}
const bhPakai = id => [...RAW().menu.filter(m => (m.resep || []).some(r => r.bahanId === id)).map(m => m.nama), ...RAW().setkemasan.filter(st => (st.isi || []).some(r => r.bahanId === id)).map(st => 'set ' + st.nama)];
const skPakai = id => RAW().menu.filter(m => (m.resep || []).some(r => r.setId === id)).map(m => m.nama);
const KAT_BH = { bahan: 'Bahan baku', kemasan: 'Kemasan & pelengkap' }, SATS = ['gram', 'ml', 'pcs'];
const katAlat = () => RAW().katAlat || { mesin: 'Mesin & alat kopi', booth: 'Perlengkapan booth', dekorasi: 'Dekorasi', lain: 'Lainnya' };
const kondisiL = () => RAW().kondisi || { baik: 'Baik', servis: 'Perlu servis', rusak: 'Rusak', keluar: 'Dijual / hilang' };
const pribadi = () => RAW().pribadi || { sumbangan: 'Pribadi – sumbangan', talangan: 'Pribadi – talangan' };
const kondChip = k => k === 'baik' ? '<span class="chip ok">Baik</span>' : k === 'servis' ? '<span class="chip warn">Perlu servis</span>' : k === 'rusak' ? '<span class="chip red">Rusak</span>' : '<span class="chip dark">Dijual / hilang</span>';
const roBanner = (z, t) => SES && !bolehZ(z) ? `<div class="box ro">Hanya lihat · ${t}</div>` : '';
const opBelum = () => '<div class="box warn">Data iPhone ini dibuat aplikasi laptop versi lama. Pasang V17 di laptop Admin, tunggu OneDrive sinkron, lalu ambil data lagi (↻).</div>';
const CARI = {};
const cariBox = (k, ph) => `<input class="search" data-cari="${k}" placeholder="${ph}" value="${esc(CARI[k] || '')}">`;
const cocokC = (k, txt) => !CARI[k] || String(txt).toLowerCase().includes(CARI[k].toLowerCase());
const tabsQ = (base, tabs, cur) => `<div class="tabs">${tabs.map(([k, l, f]) => `<a class="tab${k === cur[0] ? ' on' : ''}" href="${base}?t=${k}">${l} <span style="opacity:.6">${f.n}</span></a>`).join('')}</div>`;
function tabPilih(q, tabs, rows) { tabs.forEach(t => { t[2].n = rows.filter(t[2]).length; }); return tabs.find(x => x[0] === q.get('t')) || tabs[0]; }
const roOpen = () => bolehZ('op') ? '' : ' disabled'; // form jadi tampilan hanya-lihat untuk peran lain

V.op = () => {
  if (!opSiap()) return opBelum();
  const R = RAW(), tal = R.peralatan.filter(a => a.dompet === 'talangan' && num(a.harga) && !a.diganti);
  const lengkap = R.menu.filter(m => m.aktif && !hppMenuI(m).lengkap).length, blm = R.bahan.filter(b => !hSat(b)).length;
  const t = (h, n, d, w) => `<a class="tile${w ? ' warn' : ''}" href="${h}"><div class="l">${n}</div><div class="v">${d}</div>${w ? `<div class="mini">${w}</div>` : ''}</a>`;
  return `${roBanner('op', 'menu Operation diubah oleh Operation (Alfian) atau Admin.')}
  <div class="grid2">${t('#/bahan', 'Bahan', R.bahan.length + ' bahan', blm ? blm + ' harga belum lengkap' : '')}${t('#/setkemasan', 'Set Kemasan', R.setkemasan.length + ' set')}${t('#/resep', 'Menu & Resep', R.menu.length + ' menu', lengkap ? lengkap + ' menu aktif HPP belum lengkap' : '')}${t('#/alat', 'Peralatan', R.peralatan.filter(a => a.kondisi !== 'keluar').length + ' alat', tal.length ? 'talangan ' + rp(tal.reduce((s, a) => s + num(a.harga), 0)) : '')}</div>
  <div class="card"><h2>Closing</h2><p class="hint" style="margin:0">Closing event diisi dari menu <a href="#/event?t=closing" style="color:var(--red);font-weight:700">Event › Menunggu closing</a>.</p></div>`;
};
// ---- Bahan
V.bahan = q => {
  if (!opSiap()) return opBelum();
  const rows = RAW().bahan, tabs = [['semua', 'Semua', () => true], ['bahan', 'Bahan baku', b => (b.kategori || 'bahan') === 'bahan'], ['kemasan', 'Kemasan', b => b.kategori === 'kemasan']], tab = tabPilih(q, tabs, rows);
  const xs = rows.filter(tab[2]).filter(b => cocokC('bh', b.nama)).sort((a, b) => a.nama.localeCompare(b.nama));
  return `<a class="back" href="#/op">← Operation</a>${roBanner('op', 'bahan diubah oleh Operation atau Admin.')}${bolehZ('op') ? btnA('#/bahan/baru', '+ Bahan baru', 'pri') : ''}${tabsQ('#/bahan', tabs, tab)}${cariBox('bh', 'Cari bahan…')}
  <div class="card" id="hasil">${xs.length ? xs.map(b => `<a class="li" href="#/bahan/${encodeURIComponent(b.id)}"><div class="m"><div class="t">${esc(b.nama)}</div><div class="d">${KAT_BH[b.kategori] || 'Bahan baku'}${b.beliJumlah ? ' · beli ' + fQ(decI(b.beliJumlah)) + ' ' + esc(b.satuan) : ''}${num(b.beliHarga) ? ' · ' + rp(num(b.beliHarga)) : ''}</div><div class="d">${bhPakai(b.id).length} resep/set · harga ${fDate(b.tglHarga, 1)}</div></div><div class="r">${hSat(b) ? rpd(hSat(b)) + '<div class="d">per ' + esc(b.satuan) + '</div>' : '<span class="chip warn">belum lengkap</span>'}</div></a>`).join('') : kosong('Belum ada bahan di sini.')}</div>`;
};
V.bahanForm = id => {
  if (!opSiap()) return opBelum();
  const ex = id !== 'baru' ? bhn(id) : null; if (id !== 'baru' && !ex) return kosong('Bahan tidak ditemukan.');
  if (!ex) { const s = perluMasuk('op'); if (s) return s; }
  formMulai('bahan', ex ? ex.id : '', ex || { id: '', nama: '', kategori: 'bahan', beliJumlah: '', satuan: 'gram', beliHarga: '', tglHarga: today(), catatan: '' }, ex ? ex._rev || 0 : 0);
  const F = FS.rec, di = ex ? bhPakai(ex.id) : [];
  FS.calc = () => { const el = $('#hs'); if (el) el.innerHTML = hSat(F) ? `Harga per ${esc(F.satuan)}: <b>${rpd(hSat(F))}</b>` : 'Isi kemasan dan harga beli untuk menghitung harga per satuan.'; };
  return `<a class="back" href="#/bahan">← ${bolehZ('op') ? 'Batal' : 'Kembali'}</a>${ex ? pendChip('bahan', ex.id) : ''}<fieldset class="fx"${roOpen()}>
  <div class="card"><h2>${!bolehZ('op') ? 'Bahan' : ex ? 'Ubah bahan' : 'Bahan baru'}</h2>
    ${L('Nama bahan', fi('nama', '', 'placeholder="mis. Susu UHT, Cup 12 oz"'))}
    ${L('Kategori', fs('kategori', Object.entries(KAT_BH)))}
    <div class="row2"><div>${L('Isi kemasan dibeli', fi('beliJumlah', '', 'inputmode="decimal" placeholder="mis. 1000" data-c="1"'))}</div><div>${L('Satuan pakai', fs('satuan', SATS.map(s => [s, s]), 'data-re="1"'))}</div></div>
    <div class="row2"><div>${L('Harga beli kemasan (Rp)', fi('beliHarga', 'rp', 'data-c="1"'))}</div><div>${L('Tanggal harga', fd('tglHarga'))}</div></div>
    <div class="box ok" id="hs"></div>
    ${L('Catatan', fi('catatan', '', 'placeholder="mis. merek, toko langganan"'))}</div></fieldset>
  ${di.length ? `<p class="hint">Dipakai di: ${esc(di.join(', '))}. Mengubah harga di sini mengubah HPP menu tersebut.</p>` : ''}
  ${bolehZ('op') ? `<button class="btn pri" data-act="bh-simpan">Simpan bahan</button>${ex ? '<button class="btn danger" data-act="bh-hapus">Hapus bahan</button>' : ''}` : ''}`;
};
// ---- Set Kemasan
V.setkemasan = () => {
  if (!opSiap()) return opBelum();
  const xs = RAW().setkemasan.filter(st => cocokC('sk', st.nama + ' ' + (st.isi || []).map(r => (bhn(r.bahanId) || {}).nama || '').join(' '))).sort((a, b) => a.nama.localeCompare(b.nama));
  return `<a class="back" href="#/op">← Operation</a>${roBanner('op', 'set kemasan diubah oleh Operation atau Admin.')}${bolehZ('op') ? btnA('#/setkemasan/baru', '+ Set baru', 'pri') : ''}${cariBox('sk', 'Cari set…')}
  <div class="card" id="hasil">${xs.length ? xs.map(st => `<a class="li" href="#/setkemasan/${encodeURIComponent(st.id)}"><div class="m"><div class="t">${esc(st.nama)}</div><div class="d">${(st.isi || []).map(r => { const b = bhn(r.bahanId); return b ? fQ(decI(r.qty)) + '× ' + esc(b.nama) : ''; }).filter(Boolean).join(', ') || '—'}</div><div class="d">${skPakai(st.id).length} menu</div></div><div class="r">${rp(hppSetI(st))}<div class="d">per set</div></div></a>`).join('') : kosong('Belum ada set kemasan.')}</div>
  <p class="hint">Set = kemasan yang selalu dipakai bersama (mis. cup + tutup + sedotan). Harganya dihitung dari harga tiap barang di Bahan.</p>`;
};
V.setForm = id => {
  if (!opSiap()) return opBelum();
  const ex = id !== 'baru' ? setOf(id) : null; if (id !== 'baru' && !ex) return kosong('Set tidak ditemukan.');
  if (!ex) { const s = perluMasuk('op'); if (s) return s; }
  formMulai('setkemasan', ex ? ex.id : '', ex || { id: '', nama: '', isi: [{ bahanId: '', qty: '1' }], catatan: '' }, ex ? ex._rev || 0 : 0);
  const F = FS.rec; F.isi = F.isi && F.isi.length ? F.isi : [{ bahanId: '', qty: '1' }];
  const kem = [...RAW().bahan].sort((a, b) => (b.kategori === 'kemasan') - (a.kategori === 'kemasan') || a.nama.localeCompare(b.nama)), di = ex ? skPakai(ex.id) : [];
  FS.calc = () => { const el = $('#hs'); if (el) el.innerHTML = `Harga per set: <b>${rp(hppSetI(F))}</b>`; };
  return `<a class="back" href="#/setkemasan">← ${bolehZ('op') ? 'Batal' : 'Kembali'}</a>${ex ? pendChip('setkemasan', ex.id) : ''}<fieldset class="fx"${roOpen()}>
  <div class="card"><h2>${!bolehZ('op') ? 'Set kemasan' : ex ? 'Ubah set' : 'Set baru'}</h2>${L('Nama set', fi('nama', '', 'placeholder="mis. Set Dingin, Set Panas"'))}
    <h3>Isi set</h3>${F.isi.map((r, i) => `<div class="ln">${L('Barang', fs('isi.' + i + '.bahanId', [['', '— pilih —'], ...kem.map(b => [b.id, b.nama + ' (' + b.satuan + ')'])], 'data-re="1"'))}${L('Jumlah', fi('isi.' + i + '.qty', '', 'inputmode="decimal" data-c="1"'))}<button class="lnk neg" data-act="frm-rm" data-p="isi" data-i="${i}">Hapus baris</button></div>`).join('')}
    <button class="btn sm" data-act="frm-add" data-p="isi">+ Tambah barang</button>
    <div class="box ok" id="hs"></div></div></fieldset>
  ${di.length ? `<p class="hint">Dipakai di: ${esc(di.join(', '))}.</p>` : ''}
  ${bolehZ('op') ? `<button class="btn pri" data-act="sk-simpan">Simpan set</button>${ex ? '<button class="btn danger" data-act="sk-hapus">Hapus set</button>' : ''}` : ''}`;
};
// ---- Menu & Resep
const menuChip = m => { const h = hppMenuI(m); return m.aktif === false ? '<span class="chip dark">Nonaktif</span>' : !h.ada ? '<span class="chip warn">Resep kosong</span>' : !h.lengkap ? '<span class="chip warn">Harga bahan belum lengkap</span>' : '<span class="chip ok">Lengkap</span>'; };
V.resep = q => {
  if (!opSiap()) return opBelum();
  const rows = RAW().menu, tabs = [['semua', 'Semua', () => true], ['aktif', 'Aktif', m => m.aktif !== false], ['non', 'Nonaktif', m => m.aktif === false]], tab = tabPilih(q, tabs, rows);
  const xs = rows.filter(tab[2]).filter(m => cocokC('mn', m.nama)).sort((a, b) => a.nama.localeCompare(b.nama));
  return `<a class="back" href="#/op">← Operation</a>${roBanner('op', 'resep diubah oleh Operation atau Admin.')}${bolehZ('op') ? btnA('#/resep/baru', '+ Menu baru', 'pri') : ''}${tabsQ('#/resep', tabs, tab)}${cariBox('mn', 'Cari menu…')}
  <div class="card" id="hasil">${xs.length ? xs.map(m => { const h = hppMenuI(m); return `<a class="li" href="#/resep/${encodeURIComponent(m.id)}"><div class="m"><div class="t">${esc(m.nama)}</div><div class="d">${(m.resep || []).length} bahan · harga jual ${m.harga ? rp(m.harga) : 'belum diatur'}</div><div style="margin-top:4px">${menuChip(m)}</div></div><div class="r">${h.ada ? rp(h.hpp) : '—'}<div class="d">HPP / cup</div></div></a>`; }).join('') : kosong('Belum ada menu di sini.')}</div>
  <p class="hint">HPP (Harga Pokok Penjualan) = modal bahan per cup, dihitung dari resep dan harga di Bahan. Harga jual diatur Finance di laptop (HPP &amp; Harga Jual).</p>`;
};
V.menuForm = id => {
  if (!opSiap()) return opBelum();
  const ex = id !== 'baru' ? RAW().menu.find(m => m.id === id) : null; if (id !== 'baru' && !ex) return kosong('Menu tidak ditemukan.');
  if (!ex) { const s = perluMasuk('op'); if (s) return s; }
  formMulai('menu', ex ? ex.id : '', ex ? { id: ex.id, nama: ex.nama, aktif: ex.aktif !== false, resep: clone(ex.resep || []), catatan: ex.catatan || '' } : { id: '', nama: '', aktif: true, resep: [{ bahanId: '', takaran: '' }], catatan: '' }, ex ? ex._rev || 0 : 0);
  const F = FS.rec; F.resep = F.resep && F.resep.length ? F.resep : [{ bahanId: '', takaran: '' }];
  const bs = [...RAW().bahan].sort((a, b) => (a.kategori || '').localeCompare(b.kategori || '') || a.nama.localeCompare(b.nama)), sets = RAW().setkemasan;
  const hj = ex ? num(ex.harga) : 0, di = ex ? (RAW().menuPakai || {})[ex.id] || [] : [];
  FS.calc = () => {
    F.resep.forEach((r, i) => { const b = bhn(r.bahanId), st = setOf(r.setId), el = $(`[data-cost="${i}"]`); if (el) el.textContent = st ? 'Biaya ' + rp(decI(r.takaran) * hppSetI(st)) : b && hSat(b) ? 'Biaya ' + rp(decI(r.takaran) * hSat(b)) : b ? 'Harga bahan belum diisi' : ''; });
    const h = hppMenuI(F), el = $('#hs'); if (!el) return;
    el.innerHTML = `${kv('HPP (modal per cup)', '<b>' + rp(h.hpp) + '</b>', 'tot')}${h.kurang.length ? `<div class="box warn" style="margin:8px 0 0">Harga beli belum diisi: ${esc([...new Set(h.kurang)].join(', '))}.</div>` : ''}${kv('Harga jual', hj ? rp(hj) : 'belum diatur')}${hj ? kv('Untung kotor per cup', `<span class="${sign(hj - h.hpp)}">${rp(hj - h.hpp)}</span>`) + kv('Persentase modal', Math.round(h.hpp / hj * 100) + '%', 'sub') : ''}`;
  };
  return `<a class="back" href="#/resep">← ${bolehZ('op') ? 'Batal' : 'Kembali'}</a>${ex ? pendChip('menu', ex.id) : ''}<fieldset class="fx"${roOpen()}>
  <div class="card"><h2>${!bolehZ('op') ? 'Menu &amp; resep' : ex ? 'Ubah menu' : 'Menu baru'}</h2>${L('Nama menu', fi('nama', '', 'placeholder="mis. Kopi Susu Aren"'))}${fc('aktif', 'Menu aktif (dijual)')}</div>
  <div class="card"><h2>Resep per cup</h2><p class="hint" style="margin:0 0 6px">Takaran per 1 cup dalam satuan bahan (gram/ml/pcs). Set kemasan: isi jumlah set (biasanya 1). Boleh pecahan (mis. 0,5).</p>
    ${F.resep.map((r, i) => { const b = bhn(r.bahanId), st = setOf(r.setId), v = r.setId ? 's:' + r.setId : r.bahanId ? 'b:' + r.bahanId : ''; return `<div class="ln">${L('Bahan / set kemasan', `<select class="sel" data-res="${i}"><option value="">— pilih —</option>${sets.length ? `<optgroup label="Set kemasan">${sets.map(x => `<option value="s:${esc(x.id)}"${v === 's:' + x.id ? ' selected' : ''}>${esc(x.nama)} (set)</option>`).join('')}</optgroup><optgroup label="Bahan">` : ''}${bs.map(x => `<option value="b:${esc(x.id)}"${v === 'b:' + x.id ? ' selected' : ''}>${esc(x.nama)} (${esc(x.satuan)})</option>`).join('')}${sets.length ? '</optgroup>' : ''}</select>`)}${L(st ? 'Jumlah set' : 'Takaran' + (b ? ' (' + esc(b.satuan) + ')' : ''), fi('resep.' + i + '.takaran', '', 'inputmode="decimal" data-c="1"'))}<p class="hint" style="margin:2px 0 0" data-cost="${i}"></p><button class="lnk neg" data-act="frm-rm" data-p="resep" data-i="${i}">Hapus baris</button></div>`; }).join('')}
    <button class="btn sm" data-act="frm-add" data-p="resep">+ Tambah bahan</button></div>
  <div class="card"><h2>HPP</h2><div id="hs"></div></div>
  <div class="card"><h2>Cara membuat (opsional)</h2><textarea class="sel" data-b="catatan" rows="3" placeholder="mis. urutan, suhu, ukuran gelas">${esc(F.catatan || '')}</textarea></div></fieldset>
  ${di.length ? `<p class="hint">Dipakai di: ${esc(di.slice(0, 4).join(', '))}${di.length > 4 ? ', …' : ''}.</p>` : ''}
  ${bolehZ('op') ? `<button class="btn pri" data-act="mn-simpan">Simpan menu</button>${ex ? '<button class="btn danger" data-act="mn-hapus">Hapus menu</button>' : ''}<p class="hint">Harga jual tidak berubah dari sini (diatur Finance di laptop).</p>` : ''}`;
};
// ---- Peralatan
const bayarTxt = a => { if (!(num(a.harga) && a.tglBeli)) return 'tidak tercatat di Kas'; if (a.dompet === 'sumbangan') return 'Pribadi – sumbangan'; if (a.dompet === 'talangan') return 'Pribadi – talangan'; return dNama(a.dompet || 'bca'); };
V.alat = q => {
  if (!opSiap()) return opBelum();
  const rows = RAW().peralatan, isTal = a => a.dompet === 'talangan' && num(a.harga) && !a.diganti;
  const tabs = [['semua', 'Semua', () => true], ['baik', 'Baik', a => a.kondisi === 'baik'], ['servis', 'Perlu servis', a => a.kondisi === 'servis'], ['rusak', 'Rusak', a => a.kondisi === 'rusak'], ['keluar', 'Dijual / hilang', a => a.kondisi === 'keluar'], ['tal', 'Talangan belum diganti', isTal]], tab = tabPilih(q, tabs, rows);
  const xs = rows.filter(tab[2]).filter(a => cocokC('al', [a.nama, katAlat()[a.kategori], a.catatan].join(' '))).sort((a, b) => String(b.tglBeli || '').localeCompare(String(a.tglBeli || '')));
  const tal = rows.filter(isTal), tot = rows.filter(a => a.kondisi !== 'keluar').reduce((s, a) => s + num(a.harga), 0);
  return `<a class="back" href="#/op">← Operation</a>${roBanner('op', 'peralatan diubah oleh Operation atau Admin.')}${bolehZ('op') ? btnA('#/alat/baru', '+ Peralatan baru', 'pri') : ''}
  ${tal.length ? `<div class="box warn">Talangan pemilik belum diganti: <b>${rp(tal.reduce((s, a) => s + num(a.harga), 0))}</b> (${tal.map(a => esc(a.nama)).join(', ')}). Saat Monza membayar, buka alatnya lalu tekan “Sudah diganti”.</div>` : ''}
  ${tabsQ('#/alat', tabs, tab)}${cariBox('al', 'Cari peralatan…')}
  <div class="card" id="hasil">${xs.length ? xs.map(a => `<a class="li" href="#/alat/${encodeURIComponent(a.id)}"><div class="m"><div class="t">${esc(a.nama)}</div><div class="d">${esc(katAlat()[a.kategori] || '')}${(a.servis || []).length ? ' · ' + a.servis.length + '× servis' : ''}</div><div class="d">Beli ${fDate(a.tglBeli, 1)} · ${esc(bayarTxt(a))}</div><div style="margin-top:4px">${kondChip(a.kondisi)}${isTal(a) ? ' <span class="chip warn">Belum diganti</span>' : ''}</div></div><div class="r">${num(a.harga) ? rp(num(a.harga)) : '—'}</div></a>`).join('') : kosong('Belum ada peralatan di sini.')}</div>
  <p class="hint">Total nilai beli (tanpa yang dijual/hilang): <b>${rp(tot)}</b>. Harga beli dan servis dari uang Monza otomatis tercatat di Kas.</p>`;
};
V.alatForm = id => {
  if (!opSiap()) return opBelum();
  const ex = id !== 'baru' ? RAW().peralatan.find(a => a.id === id) : null; if (id !== 'baru' && !ex) return kosong('Peralatan tidak ditemukan.');
  if (!ex) { const s = perluMasuk('op'); if (s) return s; }
  formMulai('peralatan', ex ? ex.id : '', ex || { id: '', nama: '', kategori: 'booth', tglBeli: today(), harga: '', dompet: 'bca', kondisi: 'baik', catatan: '', servis: [] }, ex ? ex._rev || 0 : 0);
  const F = FS.rec; F.servis = F.servis || [];
  const ds = D.dompet.map(d => [d.id, d.nama]), dv = F.dompet || 'bca';
  const dSel = `<select class="sel" data-b="dompet" data-re="1"><optgroup label="Uang Monza">${ds.map(([k, l]) => `<option value="${esc(k)}"${dv === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</optgroup><optgroup label="Uang pribadi pemilik">${Object.entries(pribadi()).map(([k, l]) => `<option value="${k}"${dv === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</optgroup></select>`;
  return `<a class="back" href="#/alat">← ${bolehZ('op') ? 'Batal' : 'Kembali'}</a>${ex ? pendChip('peralatan', ex.id) : ''}<fieldset class="fx"${roOpen()}>
  <div class="card"><h2>${!bolehZ('op') ? 'Peralatan' : ex ? 'Ubah peralatan' : 'Peralatan baru'}</h2>
    ${F.dariClosing ? `<div class="box ok">Dicatat otomatis dari closing event ${esc(F.dariClosing)} (peralatan dadakan “dipakai lagi”). Nama, harga, dan dompet mengikuti closing.</div>` : ''}
    ${L('Nama', fi('nama', '', 'placeholder="mis. Dispenser galon"'))}
    <div class="row2"><div>${L('Kategori', fs('kategori', Object.entries(katAlat())))}</div><div>${L('Kondisi', fs('kondisi', Object.entries(kondisiL())))}</div></div>
    <div class="row2"><div>${L('Tanggal beli', fd('tglBeli'))}</div><div>${L('Harga beli (Rp)', fi('harga', 'rp'))}</div></div>
    ${L('Dibayar dari', dSel)}
    <p class="hint">${F.dompet === 'sumbangan' ? 'Sumbangan: alat tercatat, tidak ada uang keluar dari Kas, dan <b>tidak mengurangi laba</b>.' : F.dompet === 'talangan' ? 'Talangan: dibeli dengan uang pribadi dan akan diganti Monza. Harganya <b>mengurangi laba</b> bulan pembelian; uang baru keluar dari Kas saat ditandai “Sudah diganti”.' : 'Barang lama yang dibeli sebelum memakai aplikasi: isi harga tapi kosongkan tanggal beli agar tidak tercatat sebagai uang keluar.'}</p>
    ${L('Catatan', fi('catatan', '', 'placeholder="mis. merek, nomor seri, garansi"'))}</div>
  ${F.dompet === 'talangan' ? `<div class="card"><h2>Penggantian ke pemilik</h2>${F.diganti ? `<div class="row2"><div>${L('Tanggal diganti', fd('gantiTgl'))}</div><div>${L('Dibayar dari', fs('gantiDompet', ds))}</div></div><span class="chip ok">Sudah diganti</span> <button class="lnk" data-act="al-unganti">Batalkan “sudah diganti”</button>` : `<span class="chip warn">Belum diganti</span> <span class="mini">${num(F.harga) ? rp(num(F.harga)) : ''}</span><button class="btn" data-act="al-ganti">Sudah diganti</button>`}</div>` : ''}
  <div class="card"><h2>Riwayat servis</h2>${F.servis.map((s, i) => `<div class="ln"><div class="row2"><div>${L('Tanggal', fd('servis.' + i + '.tgl'))}</div><div>${L('Biaya (Rp)', fi('servis.' + i + '.biaya', 'rp'))}</div></div>${L('Keterangan', fi('servis.' + i + '.ket'))}${L('Dibayar dari', fs('servis.' + i + '.dompet', ds))}<button class="lnk neg" data-act="frm-rm" data-p="servis" data-i="${i}">Hapus servis</button></div>`).join('') || '<p class="hint" style="margin:0">Belum ada servis.</p>'}
    <button class="btn sm" data-act="frm-add" data-p="servis">+ Tambah servis</button></div></fieldset>
  ${bolehZ('op') ? `<button class="btn pri" data-act="al-simpan">Simpan peralatan</button>${ex ? '<button class="btn danger" data-act="al-hapus">Hapus peralatan</button>' : ''}` : ''}`;
};
document.addEventListener('change', e => {
  const el = e.target; if (!(el.dataset && el.dataset.res != null) || !FS) return;
  const r = FS.rec.resep[+el.dataset.res], v = el.value; delete r.bahanId; delete r.setId;
  if (v.startsWith('b:')) r.bahanId = v.slice(2); else if (v.startsWith('s:')) { r.setId = v.slice(2); if (!r.takaran) r.takaran = '1'; }
  rerenderJaga();
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || !FS) return; const a = b.dataset.act;
  if (!/^(bh|sk|mn|al)-/.test(a)) return;
  const F = FS.rec, nm = String(F.nama || '').trim();
  if (/-simpan$/.test(a) && !nm) { toast('Isi nama dulu.'); return; }
  if (a === 'bh-simpan') return antreSimpan((FS.baru ? 'Bahan baru: ' : 'Ubah bahan: ') + nm, '#/bahan');
  if (a === 'bh-hapus') { const di = bhPakai(FS.key); if (di.length) { toast('Bahan dipakai di resep ' + di.join(', ') + '. Hapus dari resep dulu.', 5200); return; } if (!yakin(b)) return; return antreHapus('bahan', FS.key, FS.base, 'Hapus bahan: ' + nm, '#/bahan'); }
  if (a === 'sk-simpan') return antreSimpan((FS.baru ? 'Set kemasan baru: ' : 'Ubah set kemasan: ') + nm, '#/setkemasan');
  if (a === 'sk-hapus') { const di = skPakai(FS.key); if (di.length) { toast('Set dipakai di resep ' + di.join(', ') + '. Hapus dari resep dulu.', 5200); return; } if (!yakin(b)) return; return antreHapus('setkemasan', FS.key, FS.base, 'Hapus set kemasan: ' + nm, '#/setkemasan'); }
  if (a === 'mn-simpan') return antreSimpan((FS.baru ? 'Menu baru: ' : 'Ubah menu & resep: ') + nm, '#/resep');
  if (a === 'mn-hapus') { const di = (RAW().menuPakai || {})[FS.key] || []; if (di.length) { toast('Menu dipakai di ' + di.slice(0, 3).join(', ') + '. Jadikan nonaktif saja.', 5200); return; } if (!yakin(b)) return; return antreHapus('menu', FS.key, FS.base, 'Hapus menu: ' + nm, '#/resep'); }
  if (a === 'al-ganti') { F.diganti = true; F.gantiTgl = F.gantiTgl || today(); F.gantiDompet = F.gantiDompet || 'bca'; toast('Isi tanggal dan dompet pembayarnya, lalu Simpan.'); rerenderJaga(); return; }
  if (a === 'al-unganti') { F.diganti = false; rerenderJaga(); return; }
  if (a === 'al-simpan') { if (F.dompet === 'talangan' && F.diganti && !F.gantiTgl) { toast('Isi tanggal diganti.'); return; } return antreSimpan((FS.baru ? 'Peralatan baru: ' : 'Ubah peralatan: ') + nm, '#/alat'); }
  if (a === 'al-hapus') { if (!yakin(b)) return; return antreHapus('peralatan', FS.key, FS.base, 'Hapus peralatan: ' + nm, '#/alat'); }
});
// ---------- Tombol di halaman lihat ----------
function aksiEvent(e) {
  const r = rEv(e.id); if (!r) return '';
  let h = '';
  if (bisa('cf')) h += btnA('#/event/' + encodeURIComponent(e.id) + '/ubah', 'Ubah atau hapus event');
  return pendChip('events', e.id) + h;
}
function aksiClosing(e) {
  if (!bisa('op') || !RAW()) return '';
  const ex = RAW().closing.find(c => c.id === e.id), nb = RAW().clBaru[e.id];
  if (!ex && !nb) return '';
  return `<div class="card"><h2>Closing</h2>${pendChip('closing', e.id)}<p class="hint" style="margin:0">${ex ? 'Draf closing tersimpan, belum ditutup.' : 'Event sudah hari-H – saatnya closing.'}</p>${btnA('#/event/' + encodeURIComponent(e.id) + '/closing', ex ? 'Ubah draf closing' : 'Isi closing', 'pri')}</div>`;
}
function postRender() { qbar(); if (FS && FS.calc) FS.calc(); }

// ---------- Mulai ----------
(async () => {
  render();
  const balik = await msBalikLogin();
  if (!balik && CFG.src === 'ms' && CFG.clientId && msMasuk()) msAmbil(true); // ambil diam-diam saat dibuka
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && CFG.src === 'ms' && CFG.clientId && msMasuk() && D && Date.now() - new Date(D._dimuat) > 10 * 60e3) msAmbil(true); });
})();
})();
