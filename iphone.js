// Monza Workspace iPhone (V15: melihat + input tahap 1 lewat antrean ke laptop)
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
let CFG = { src: 'file', clientId: '', path: PATH_DEF, ...LS.get(K_CFG, {}) };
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
const SCOPE = 'Files.Read offline_access';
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
  const tok = { at: j.access_token, exp: Date.now() + (j.expires_in - 120) * 1000, rt: j.refresh_token || '', rtT: Date.now() };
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
    const lama = pakaiData(await r.text(), 'ms'); if (!diam) toast(lama ? 'Data di OneDrive lebih lama dari yang tersimpan.' : 'Data diperbarui dari OneDrive.'); render(); return true;
  } catch (e) { if (!diam) toast(e.message || 'Tidak bisa mengambil data (cek internet).', 4500); return false; }
}
const msMasuk = () => !!LS.get(K_TOK, null);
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
  ${tunggu.length ? `<div class="card"><h2>Menunggu closing</h2>${tunggu.map(evRow).join('')}<p class="hint">Closing diisi di laptop (Operation › Closing Event).</p></div>` : ''}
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
  return `<div class="tabs">${EV_TABS.map(([k, l, f]) => `<a class="tab${k === tab[0] ? ' on' : ''}" href="#/event?t=${k}">${l} <span style="opacity:.6">${D.events.filter(f).length}</span></a>`).join('')}</div>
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
  let h = `<a class="back" href="#/event">← Kembali ke daftar</a>
  <div class="card"><div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${evChip(e)}${jenisChip(e.jenis)}</div><h2 style="font-size:19px;margin-bottom:6px">${esc(e.nama)}</h2>
    ${kv('Tanggal', fDate(e.tgl) + (e.tglAkhir ? ' – ' + fDate(e.tglAkhir) : ''))}${e.eo ? kv('Klien / EO', esc(e.eo)) : ''}${e.pic ? kv('PIC', esc(e.pic)) : ''}${e.telp ? kv('Telepon', `<a href="tel:${esc(e.telp.replace(/[^\d+]/g, ''))}" style="color:var(--red)">${esc(e.telp)}</a>`) : ''}${e.lokasi ? kv('Lokasi', esc(e.lokasi)) : ''}
    ${e.catatan ? `<p class="hint">${esc(e.catatan)}</p>` : ''}</div>`;
  if (e.err) h += `<div class="box warn">Sebagian hitungan event ini tidak bisa dibuat di laptop (${esc(e.err)}). Buka event ini di laptop untuk dicek.</div>`;
  if (e.hasil) { const x = e.hasil; h += `<div class="card"><h2>Hasil closing</h2>${kv(e.jenis === 'percup' ? 'Cup terjual' : 'Pax tersaji', fQ(x.cup))}${kv('Omzet (pendapatan kotor)', rp(x.omzet))}${x.hpp ? kv('HPP (modal bahan resep)', '− ' + rp(x.hpp)) : ''}${kv('Biaya event' + (x.bagi ? ' (termasuk bagi hasil ' + rp(x.bagi) + ')' : ''), '− ' + rp(x.biaya))}${kv('Laba bersih', `<span class="${sign(x.laba)}">${rp(x.laba)}</span>`, 'tot')}<p class="hint">Cara hitung: modal ${x.mode === 'aktual' ? 'aktual (belanja nyata)' : 'resep (HPP)'}.</p></div>`; }
  if (e.jenis === 'paket') {
    h += `<div class="card"><h2>Nilai deal</h2>${(e.deal || []).map(l => kv(esc(l.d) + (l.q > 1 ? ' × ' + l.q : ''), l.n ? `<span class="${l.n < 0 ? 'neg' : ''}">${rp(l.n)}</span>` : 'Gratis')).join('') || '<p class="hint">Paket belum dipilih.</p>'}${kv('Nilai deal', rp(e.nilai), 'tot')}${kv('Jumlah pax' + (e.bonus ? ' (termasuk ' + e.bonus + ' bonus)' : ''), e.pax || '—')}${e.komp ? `<p class="hint">Komposisi menu: ${esc(e.komp)}</p>` : ''}</div>`;
    if (e.selisih) h += `<div class="box warn">Total invoice (${rp(e.selisih.inv)}) berbeda dengan nilai deal event (${rp(e.selisih.deal)}). Samakan di laptop.</div>`;
    if (e.perk && !e.hasil) { const k = e.perk; h += `<div class="card"><h2>Perkiraan laba</h2>${kv('Nilai deal', rp(e.nilai))}${kv('Perkiraan modal bahan', '− ' + rp(k.modal))}${kv('Perkiraan untung kotor', `<span class="${sign(k.untung)}">${rp(k.untung)}</span>`, 'tot')}${(e.estBiaya || []).map(b => kv(esc(b.ket), b.n ? rp(b.n) : 'belum diisi', 'sub')).join('')}${kv('Perkiraan biaya event', '− ' + rp(k.biaya))}${kv('Perkiraan laba bersih', `<span class="${sign(k.laba)}">${rp(k.laba)}</span>`, 'tot')}<p class="hint">${k.lengkap ? '' : 'HPP menu belum lengkap – modal bisa lebih besar. '}Laba bersih = nilai deal − modal bahan − biaya event. Angka aktual dihitung saat closing.</p></div>`; }
    h += `<div class="card"><h2>Invoice</h2>${inv ? `${invRow(inv)}` : '<p class="hint" style="margin:0">Belum ada invoice untuk event ini. Invoice dibuat di laptop (Finance › Invoice).</p>'}</div>`;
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
  return `<div class="card hero"><div class="l">Sisa tagihan belum lunas</div><div class="v">${rp(sisa)}</div><div class="s">${D.invoices.filter(INV_TABS[0][2]).length} invoice · ${D.invoices.filter(x => x.late).length} lewat batas pelunasan</div></div>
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
  return `<a class="back" href="#/invoice">← Kembali ke daftar</a>
  <div class="card"><div style="margin-bottom:6px">${invChip(x)}</div><h2 style="font-size:19px;margin-bottom:6px">${esc(x.no)}</h2>
    ${kv('Klien / EO', esc(x.eo || '—'))}${x.pic ? kv('PIC', esc(x.pic)) : ''}${x.telp ? kv('Telepon', `<a href="tel:${esc(x.telp.replace(/[^\d+]/g, ''))}" style="color:var(--red)">${esc(x.telp)}</a>`) : ''}${kv('Acara', esc(x.acara || '—'))}${kv('Tanggal acara', fDate(x.tglEv))}${x.lokasi ? kv('Lokasi', esc(x.lokasi)) : ''}${kv('Tanggal invoice', fDate(x.tgl))}${x.jatuh ? kv('Batas pelunasan', `<span class="${x.late ? 'neg' : ''}">${fDate(x.jatuh)}</span>`) : ''}
    ${ev ? `<a class="btn" href="#/event/${encodeURIComponent(ev.id)}">Lihat event</a>` : ''}</div>
  <div class="card"><h2>Ringkasan tagihan</h2>${x.items.map(it => kv(esc(it.d) + (it.q > 1 ? ' × ' + it.q : ''), it.n ? `<span class="${it.n < 0 ? 'neg' : ''}">${rp(it.n)}</span>` : 'Gratis')).join('')}${kv('Total tagihan', rp(x.tot), 'tot')}
    <h3>Pembayaran</h3>${x.pays.length ? x.pays.map(p => kv(esc(p.k) + `<div class="mini">${fDate(p.t)}</div>`, rp(p.n))).join('') : '<p class="hint" style="margin:0">Belum ada pembayaran.</p>'}
    ${kv('Sudah dibayar', rp(x.paid))}${kv('Sisa tagihan', `<span class="${x.sisa > 0 && !x.batal ? 'neg' : 'pos'}">${rp(x.sisa)}</span>`, 'tot')}</div>
  <div class="card"><h2>Kirim lewat WhatsApp</h2>
    <a class="btn wa" href="${esc(waLink(x.telp, waInvoice(x)))}" target="_blank" rel="noopener">Kirim ringkasan invoice</a>
    ${bisaIngat ? `<a class="btn wa" href="${esc(waLink(x.telp, waPengingat(x)))}" target="_blank" rel="noopener">Kirim pengingat pelunasan</a>` : ''}
    <p class="hint">WhatsApp terbuka dengan pesan siap kirim${waNo(x.telp) ? ' ke ' + esc(x.telp) : ' (nomor belum diisi di invoice – pilih kontak di WhatsApp)'}; periksa dulu sebelum menekan kirim. PDF invoice dan pencatatan pembayaran tetap di laptop.</p></div>`;
};

V.kas = () => {
  const R = rentang('kas'), awal = saldoSampai(plusHari(R.a, -1).startsWith('-') ? '0000-00-00' : plusHari(R.a, -1)), akhir = saldoSampai(R.z > today() ? today() : R.z);
  const L = D.kas.filter(e => e.tgl >= R.a && e.tgl <= R.z);
  const masuk = L.filter(e => e.jenis === 'masuk').reduce((a, e) => a + e.n, 0), keluar = L.filter(e => e.jenis === 'keluar').reduce((a, e) => a + e.n, 0);
  const semua = R.r === 'semua';
  return `<div class="card hero"><div class="l">Saldo semua dompet sekarang</div><div class="v">${rp(D.dompet.reduce((a, d) => a + d.saldo, 0))}</div><div class="s">${D.dompet.map(d => esc(d.nama.replace('Saldo ', '').replace('Rekening ', '')) + ' ' + rp(d.saldo)).join(' · ')}</div></div>
  ${rgBar('kas', R)}
  <div class="grid2">${semua ? '' : `<div class="tile"><div class="l">Saldo awal</div><div class="v">${rp(total(awal))}</div></div>`}<div class="tile"><div class="l">Masuk</div><div class="v pos">${rp(masuk)}</div></div><div class="tile"><div class="l">Keluar</div><div class="v neg">${rp(keluar)}</div></div>${semua ? '' : `<div class="tile"><div class="l">Saldo akhir</div><div class="v">${rp(total(akhir))}</div></div>`}</div>
  <div class="card"><h2>Catatan kas · ${esc(R.label)}</h2>${L.length ? L.map(e => `<div class="li"><div class="m"><div class="t">${esc(e.kat)}</div><div class="d">${fDate(e.tgl, 1)} · ${e.jenis === 'pindah' ? esc(dNama(e.dompet)) + ' → ' + esc(dNama(e.ke)) : esc(dNama(e.dompet))}</div>${e.ket ? `<div class="d">${esc(e.ket)}</div>` : ''}</div><div class="r ${e.jenis === 'masuk' ? 'pos' : e.jenis === 'keluar' ? 'neg' : ''}">${e.jenis === 'masuk' ? '+' : e.jenis === 'keluar' ? '−' : ''}${rp(e.n).replace('Rp', 'Rp')}</div></div>`).join('') : kosong('Tidak ada catatan kas di rentang ini.')}</div>
  <p class="hint">Catatan kas otomatis (invoice, closing, peralatan) dan catatan manual dari laptop. Menambah catatan kas tetap di laptop.</p>`;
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
      <p class="hint">Tombol ↻ di atas akan mengambil data langsung dari OneDrive. Bila login bermasalah, ganti ke “File dari OneDrive” – cara cadangan yang selalu bisa.</p>`
    : `<button class="btn pri" data-act="file">Pilih file data</button>
      <ol class="steps hint"><li>Tekan ↻ (atau tombol di atas) → <b>Browse / Telusuri</b> → <b>OneDrive</b>.</li><li>Buka folder data aplikasi → <b>Ringkasan iPhone</b>.</li><li>Pilih <b>Monza iPhone Data.json</b>.</li></ol>
      <p class="hint">File ini diperbarui otomatis oleh aplikasi laptop (V13 ke atas) setiap ada perubahan data, setelah OneDrive selesai sinkron.</p>`}
  </div>
  ${D ? `<div class="card"><h2>Data yang tampil</h2>${kv('Dibuat di laptop', new Date(D.dibuat).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }))}${kv('Perangkat', esc(D.dev || '—'))}${kv('Versi aplikasi laptop', esc(D.appv || '—'))}${kv('Diambil lewat', D._sumber === 'ms' ? 'Login Microsoft' : 'File')}${kv('Isi', D.events.length + ' event · ' + D.invoices.length + ' invoice · ' + D.kas.length + ' catatan kas')}
    <button class="btn" data-act="hapus">Hapus data dari iPhone ini</button></div>` : ''}
  <div class="card"><h2>Tentang</h2><p class="hint" style="margin:0">Monza Workspace iPhone V15. Bisa melihat data dan mengirim input tahap 1 (pembayaran invoice, catatan Kas, klien baru, event baru, biaya & penjualan di draf closing) lewat tombol ＋. Input masuk antrean, lalu dikirim sebagai file ke OneDrive › Masukan iPhone dan diterapkan laptop saat dibuka. Penawaran, resep, harga, impor GoPay, dan menutup closing tetap di laptop. Data tersimpan di iPhone ini, jadi tetap bisa dibuka tanpa internet.</p></div>`;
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
const TTL = { beranda: 'Beranda', event: 'Event', invoice: 'Invoice', kas: 'Kas', laporan: 'Laporan', atur: 'Pengaturan', input: 'Input' };
function render() {
  const h = location.hash.slice(1) || '/', [p, qs] = h.split('?'), q = new URLSearchParams(qs || ''), seg = p.split('/').filter(Boolean).map(decodeURIComponent);
  const page = seg[0] || 'beranda', view = $('#view');
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.t === page));
  $('#ttl').textContent = TTL[page] || 'Monza';
  const upd = $('#upd');
  if (D) {
    const umur = (Date.now() - new Date(D.dibuat)) / 36e5, lama = umur > 24;
    upd.className = 'upd' + (lama ? ' old' : '');
    upd.innerHTML = `<span>${lama ? '⚠︎ ' : ''}Data per ${new Date(D.dibuat).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${D.dev ? ' · ' + esc(D.dev) : ''}</span><span style="flex:1"></span><a href="#/atur" style="font-weight:700;color:var(--ink2)">Pengaturan</a>`;
  } else upd.innerHTML = '<span>Belum ada data</span><span style="flex:1"></span><a href="#/atur" style="font-weight:700;color:var(--ink2)">Pengaturan</a>';
  let html;
  try {
    if (page === 'atur') html = V.atur();
    else if (!D) html = vSelamat();
    else if (page === 'event' && seg[1]) html = V.eventDetail(seg[1]);
    else if (page === 'invoice' && seg[1]) html = V.invoiceDetail(seg[1]);
    else if (page === 'input') html = V.input(q, seg);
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
document.addEventListener('input', e => {
  if (!e.target.dataset.cari) return;
  if (e.target.dataset.cari === 'ev') cariEv = e.target.value; else cariInv = e.target.value;
  const h = location.hash.slice(1) || '/', [p, qs] = h.split('?'), q = new URLSearchParams(qs || '');
  const tmp = document.createElement('div'); tmp.innerHTML = (p.startsWith('/event') ? V.event : V.invoice)(q);
  $('#hasil').innerHTML = $('#hasil', tmp).innerHTML;
});

// ---------- V15: Input dari iPhone (antrean usulan → file di OneDrive › Masukan iPhone → diterapkan laptop) ----------
// iPhone tidak menulis ke data asli. Usulan disimpan di antrean, lalu "Kirim ke laptop" membuat satu file kecil yang disimpan
// ke folder OneDrive "Masukan iPhone" lewat aplikasi Files. Laptop yang dibuka menerapkannya (cek peran & revisi di laptop).
const K_Q = 'mz_iph_q', K_QF = 'mz_iph_qfile';
const PZ = { admin: ['cf', 'op'], commerce: ['cf'], operation: ['op'] };
const PERAN_L = { admin: 'Admin', commerce: 'Commerce & Finance', operation: 'Operation' };
const SS = { get() { try { return JSON.parse(sessionStorage.getItem('mz_iph_ses') || 'null'); } catch (e) { return null; } }, set(v) { try { v ? sessionStorage.setItem('mz_iph_ses', JSON.stringify(v)) : sessionStorage.removeItem('mz_iph_ses'); } catch (e) {} } };
let SES = SS.get();
const antre = () => LS.get(K_Q, []);
const setAntre = q => { LS.set(K_Q, q); badgeIn(); };
const bolehZ = z => !!(SES && (PZ[SES.peran] || []).includes(z));
const rpIn = el => { const n = String(el.value).replace(/\D/g, ''); el.value = n ? Number(n).toLocaleString('id-ID') : ''; };
const nIn = s => Number(String(s || '').replace(/\D/g, '')) || 0;
const idBaru = () => 'I' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const enc = s => new TextEncoder().encode(String(s));
function badgeIn() { const b = $('#btnIn'); if (!b) return; const n = antre().length; b.dataset.n = n || ''; b.classList.toggle('has', !!n); }
async function masukIn(id, sandi) {
  const a = ((D && D.akun) || []).find(x => x.id === id); if (!a) return { ok: false, msg: 'Akun tidak ditemukan.' };
  if (!window.scrypt) return { ok: false, msg: 'Pustaka login belum termuat. Muat ulang aplikasi.' };
  const dk = await window.scrypt.scrypt(enc(sandi), enc(a.salt), 16384, 8, 1, 32);
  if (hex(dk) !== a.hash) return { ok: false, msg: 'Kata sandi salah.' };
  SES = { id: a.id, nama: a.nama, peran: a.peran, hash: a.hash }; SS.set(SES); return { ok: true };
}
const kosongOpt = t => `<option value="">${t}</option>`;
const teksUsul = it => {
  const d = it.d || {}, ev = D && D.events.find(e => e.id === d.eventId);
  switch (it.jenis) {
    case 'bayar': return `Pembayaran ${d.no}: ${d.k} ${rp(d.n)} · ${fDate(d.t, 1)}`;
    case 'kas': return `Kas ${d.jenis}: ${rp(d.n)} · ${esc(d.ket || d.kategori || '')} · ${fDate(d.tgl, 1)}`;
    case 'klien': return `Klien baru: ${d.nama}`;
    case 'event': return `Event baru: ${d.nama} · ${fDate(d.tanggal, 1)}`;
    case 'closing': return `Closing ${ev ? ev.nama : d.eventId}: ${(d.biaya || []).length} biaya, ${Object.keys(d.jml || {}).length} menu`;
    default: return it.jenis;
  }
};
const MENU_IN = [['bayar', 'Catat pembayaran invoice', 'cf', 'DP atau pelunasan dari klien'], ['kas', 'Catat uang masuk / keluar', 'cf', 'Catatan Kas manual'], ['klien', 'Klien / EO baru', 'cf', 'Nama, PIC, telepon'], ['event', 'Event baru', 'cf', 'Rencana event; paket & harga dilengkapi di laptop'], ['closing', 'Closing: biaya & penjualan', 'op', 'Masuk ke draf closing; ditutup di laptop']];
V.input = (q, seg) => {
  const sub = seg && seg[1];
  if (!D) return kosong('Ambil data dulu dari file data laptop (Pengaturan atau tombol ↻).');
  if (!D.akun || !D.akun.length) return `<div class="box warn">Data dari laptop belum memuat akun untuk login iPhone. Buka aplikasi laptop V15 sebagai Admin, tunggu OneDrive sinkron, lalu ambil data lagi.</div>`;
  if (!SES) return `<div class="card"><h2>Masuk untuk input</h2><label class="f">Nama</label><select class="sel" id="lg-u">${D.akun.map(a => `<option value="${esc(a.id)}">${esc(a.nama)} – ${esc(PERAN_L[a.peran] || a.peran)}</option>`).join('')}</select><label class="f">Kata sandi</label><input class="sel" type="password" id="lg-p" autocomplete="current-password"><div class="box bad" id="lg-e" hidden style="margin-top:10px"></div><button class="btn pri" data-act="iphlogin" style="margin-top:12px">Masuk</button><p class="hint">Kata sandi sama dengan di aplikasi laptop (dibuat Admin). Input dari iPhone masuk ke antrean, bukan langsung ke data.</p></div>`;
  const nq = antre().length;
  const head = `<div class="mini" style="margin:2px 0 10px">Masuk sebagai <b>${esc(SES.nama)}</b> (${esc(PERAN_L[SES.peran])}) · <a href="#/input/antrean" style="font-weight:700">Antrean ${nq}</a> · <button class="lnk" data-act="iphkeluar">Keluar</button></div>`;
  if (!sub) return head + `<div class="card"><h2>Input dari iPhone</h2>${MENU_IN.filter(m => bolehZ(m[2])).map(m => `<a class="li" href="#/input/${m[0]}"><div class="m"><div class="t">${m[1]}</div><div class="d">${m[3]}</div></div><div class="r">›</div></a>`).join('') || kosong('Peran ini tidak punya form input.')}</div>${nq ? `<a class="btn pri" href="#/input/antrean">Kirim ${nq} usulan ke laptop</a>` : ''}`;
  if (sub === 'antrean') return head + vAntrean();
  const m = MENU_IN.find(x => x[0] === sub); if (!m || !bolehZ(m[2])) return head + '<div class="box warn">Form ini tidak tersedia untuk peran Anda.</div>';
  return head + `<a class="back" href="#/input">← Kembali</a>` + FORM_IN[sub]();
};
const optD = () => D.dompet.map(d => `<option value="${esc(d.id)}">${esc(d.nama)}</option>`).join('');
const FORM_IN = {
  bayar: () => {
    const inv = D.invoices.filter(x => !x.batal && x.sisa > 0).sort((a, b) => String(a.no).localeCompare(String(b.no)));
    if (!inv.length) return kosong('Tidak ada invoice yang belum lunas.');
    return `<div class="card"><h2>Catat pembayaran invoice</h2><label class="f">Invoice</label><select class="sel" id="f-no">${inv.map(x => `<option value="${esc(x.no)}" data-sisa="${x.sisa}">${esc(x.no)} · ${esc(x.eo || x.acara || '')} · sisa ${rp(x.sisa)}</option>`).join('')}</select>
    <label class="f">Jenis</label><select class="sel" id="f-k"><option>DP</option><option>Pelunasan</option><option>Cicilan</option></select>
    <label class="f">Tanggal bayar</label><input class="sel" type="date" id="f-t" value="${today()}">
    <label class="f">Nominal (Rp)</label><input class="sel" id="f-n" inputmode="numeric" placeholder="0"><button class="lnk" data-act="iphpenuh" style="margin-top:6px">Isi sama dengan sisa tagihan</button>
    <p class="hint">Uang otomatis tercatat di Kas lewat dompet invoice itu setelah laptop menerapkannya.</p><button class="btn pri" data-act="iphsimpan" data-j="bayar" style="margin-top:10px">Simpan ke antrean</button></div>`;
  },
  kas: () => `<div class="card"><h2>Catat uang masuk / keluar</h2><label class="f">Jenis</label><select class="sel" id="f-jenis" data-ch="kas"><option value="keluar">Keluar</option><option value="masuk">Masuk</option><option value="pindah">Pindah dompet</option></select>
    <label class="f" id="l-dompet">Dompet</label><select class="sel" id="f-dompet">${optD()}</select>
    <div id="w-ke" hidden><label class="f">Ke dompet</label><select class="sel" id="f-ke">${optD()}</select></div>
    <div id="w-kat"><label class="f">Kategori</label><select class="sel" id="f-kat"></select></div>
    <label class="f">Tanggal</label><input class="sel" type="date" id="f-tgl" value="${today()}">
    <label class="f">Nominal (Rp)</label><input class="sel" id="f-n" inputmode="numeric" placeholder="0">
    <label class="f">Keterangan</label><input class="sel" id="f-ket" placeholder="mis. beli es batu">
    <button class="btn pri" data-act="iphsimpan" data-j="kas" style="margin-top:12px">Simpan ke antrean</button></div>`,
  klien: () => `<div class="card"><h2>Klien / EO baru</h2><label class="f">Nama</label><input class="sel" id="f-nama"><label class="f">PIC</label><input class="sel" id="f-pic"><label class="f">Telepon / WhatsApp</label><input class="sel" id="f-telp" inputmode="tel"><button class="btn pri" data-act="iphsimpan" data-j="klien" style="margin-top:12px">Simpan ke antrean</button></div>`,
  event: () => `<div class="card"><h2>Event baru</h2><label class="f">Jenis</label><select class="sel" id="f-jenis"><option value="paket">Paket (wedding / acara)</option><option value="percup">Per cup (festival / bazar)</option></select>
    <label class="f">Nama acara</label><input class="sel" id="f-nama"><label class="f">Tanggal</label><input class="sel" type="date" id="f-tanggal" value="${today()}"><label class="f">Lokasi</label><input class="sel" id="f-lokasi">
    <label class="f">EO / klien</label><input class="sel" id="f-eo"><label class="f">PIC</label><input class="sel" id="f-pic"><label class="f">Telepon</label><input class="sel" id="f-telp" inputmode="tel"><label class="f">Catatan</label><input class="sel" id="f-cat">
    <p class="hint">Paket, harga, dan menu dilengkapi di laptop setelah event masuk.</p><button class="btn pri" data-act="iphsimpan" data-j="event" style="margin-top:10px">Simpan ke antrean</button></div>`,
  closing: () => {
    const evs = D.events.filter(e => e.st === 'closing').sort((a, b) => b.tgl.localeCompare(a.tgl));
    if (!evs.length) return kosong('Tidak ada event yang menunggu closing. Event masuk daftar ini mulai hari-H.');
    return `<div class="card"><h2>Closing: biaya & penjualan</h2><label class="f">Event</label><select class="sel" id="f-ev" data-ch="closing">${evs.map(e => `<option value="${esc(e.id)}">${esc(e.nama)} · ${fDate(e.tgl, 1)}</option>`).join('')}</select>
    <h3>Biaya event</h3>${[1, 2, 3].map(i => `<div style="display:grid;grid-template-columns:1.4fr 1fr;gap:8px;margin-bottom:8px"><input class="sel" id="f-bk${i}" placeholder="Keterangan biaya"><input class="sel" id="f-bn${i}" inputmode="numeric" placeholder="Rp"></div><select class="sel" id="f-bd${i}" style="margin-bottom:10px"><option value="tunai">Dibayar dari tunai</option><option value="bca">Dibayar dari BCA</option><option value="gopay">Dibayar dari GoPay</option></select>`).join('')}
    <h3 id="t-menu"></h3><div id="w-menu"></div><p class="hint">Hanya masuk ke draf closing. Impor GoPay dan “Simpan &amp; tutup event” tetap di laptop.</p>
    <button class="btn pri" data-act="iphsimpan" data-j="closing" style="margin-top:10px">Simpan ke antrean</button></div>`;
  }
};
function isiKatKas() {
  const j = $('#f-jenis'); if (!j || !$('#w-ke') || !D) return; const v = j.value, kat = $('#f-kat');
  $('#w-ke').hidden = v !== 'pindah'; $('#w-kat').hidden = v === 'pindah'; $('#l-dompet').textContent = v === 'pindah' ? 'Dari dompet' : 'Dompet';
  const L = v === 'masuk' ? (D.katMasuk || { modal: 'Setoran modal', lain: 'Pemasukan lain' }) : (D.katKeluar || { bahan: 'Belanja bahan', pemasaran: 'Pemasaran', operasional: 'Operasional lain', penarikan: 'Penarikan pemilik / bagi hasil' });
  kat.innerHTML = Object.entries(L).map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('');
}
function isiMenuClosing() {
  if (!D || !$('#f-ev') || !$('#w-menu')) return; const id = $('#f-ev').value, e = D.events.find(x => x.id === id); if (!e) return;
  $('#t-menu').textContent = e.jenis === 'percup' ? 'Cup terjual tunai per menu' : 'Pax tersaji per menu';
  $('#w-menu').innerHTML = (e.mn && e.mn.length ? e.mn : []).map(m => `<div style="display:grid;grid-template-columns:1.6fr 1fr;gap:8px;align-items:center;margin-bottom:8px"><span>${esc(m.nama)}</span><input class="sel" data-mid="${esc(m.id)}" inputmode="numeric" placeholder="0"></div>`).join('') || '<p class="hint">Data menu event ini belum ada di file data. Perbarui data dari laptop V15.</p>';
}
function vAntrean() {
  const q = antre(), qf = LS.get(K_QF, null);
  return `<div class="card"><h2>Antrean usulan (${q.length})</h2>${q.length ? q.map((it, i) => `<div class="li"><div class="m"><div class="t">${teksUsul(it)}</div><div class="d">${PERAN_L[it.peran] || ''} · ${new Date(it.ts).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div></div><button class="lnk neg" data-act="iphhapus" data-i="${i}">Hapus</button></div>`).join('') : kosong('Antrean kosong.')}
  ${q.length ? `<button class="btn pri" data-act="iphkirim" style="margin-top:12px">Kirim ke laptop</button><ol class="steps hint"><li>Pilih <b>Simpan ke File</b> (Save to Files).</li><li>Buka <b>OneDrive</b> → folder data aplikasi → <b>Masukan iPhone</b> → Simpan.</li><li>Laptop menerapkannya saat dibuka (atau sudah terbuka).</li></ol>` : ''}</div>
  ${qf ? `<div class="card"><h2>Pengiriman terakhir</h2><p class="hint" style="margin:0 0 8px">${qf.n} usulan, ${new Date(qf.ts).toLocaleString('id-ID')}. Bila sudah tersimpan di OneDrive › Masukan iPhone, kosongkan antrean. Bila belum, kirim ulang (aman, tidak akan terhitung dua kali).</p><button class="btn" data-act="iphulang">Kirim ulang</button><button class="btn" data-act="iphklr" style="margin-top:8px">Sudah tersimpan – kosongkan antrean</button></div>` : ''}`;
}
async function buatFileMasukan() {
  const q = antre(); if (!q.length || !SES) return null;
  const items = q.map(it => ({ id: it.id, jenis: it.jenis, d: it.d })), fid = 'M' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
  const bukti = hex(await crypto.subtle.digest('SHA-256', enc(SES.hash + ':' + fid + ':' + JSON.stringify(items))));
  const isi = { fmt: 'monza-masukan', v: 1, id: fid, oleh: { id: SES.id, nama: SES.nama }, dibuat: new Date().toISOString(), items, bukti };
  return { name: 'Masukan-' + fid + '.json', text: JSON.stringify(isi, null, 1), n: items.length };
}
async function bagikanFile(fl) {
  const f = new File([fl.text], fl.name, { type: 'application/json' });
  try { if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: 'Masukan Monza' }); return 'share'; } } catch (e) { if (e && e.name === 'AbortError') return 'batal'; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = fl.name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return 'unduh';
}
function bacaForm(j) {
  const v = id => ($('#' + id) || {}).value || '', err = t => { toast(t); return null; };
  if (j === 'bayar') { const no = v('f-no'), n = nIn(v('f-n')), t = v('f-t'); const inv = D.invoices.find(x => x.no === no); if (!inv) return err('Pilih invoice.'); if (!n) return err('Isi nominal.'); if (!t) return err('Isi tanggal.'); if (n > inv.sisa) return err('Nominal melebihi sisa tagihan ' + rp(inv.sisa) + '.'); return { no, k: v('f-k'), t, n }; }
  if (j === 'kas') { const jenis = v('f-jenis'), n = nIn(v('f-n')), tgl = v('f-tgl'); if (!n) return err('Isi nominal.'); if (!tgl) return err('Isi tanggal.'); if (jenis === 'pindah' && v('f-dompet') === v('f-ke')) return err('Dompet asal dan tujuan sama.'); return { jenis, dompet: v('f-dompet'), ke: jenis === 'pindah' ? v('f-ke') : '', kategori: jenis === 'pindah' ? '' : v('f-kat'), tgl, n, ket: v('f-ket').trim() }; }
  if (j === 'klien') { const nama = v('f-nama').trim(); if (!nama) return err('Isi nama klien.'); return { nama, pic: v('f-pic').trim(), telp: v('f-telp').trim() }; }
  if (j === 'event') { const nama = v('f-nama').trim(), tanggal = v('f-tanggal'); if (!nama) return err('Isi nama acara.'); if (!tanggal) return err('Isi tanggal.'); return { jenis: v('f-jenis'), nama, tanggal, lokasi: v('f-lokasi').trim(), eo: v('f-eo').trim(), pic: v('f-pic').trim(), telp: v('f-telp').trim(), catatan: v('f-cat').trim() }; }
  if (j === 'closing') {
    const eventId = v('f-ev'); if (!eventId) return err('Pilih event.');
    const biaya = [1, 2, 3].map(i => ({ ket: v('f-bk' + i).trim(), n: nIn(v('f-bn' + i)), dompet: v('f-bd' + i) })).filter(b => b.n > 0).map(b => ({ ket: b.ket || 'Biaya', n: b.n, dompet: b.dompet }));
    const jml = {}; $$('#w-menu [data-mid]').forEach(i => { if (i.value !== '') jml[i.dataset.mid] = nIn(i.value); });
    if (!biaya.length && !Object.keys(jml).length) return err('Isi minimal satu biaya atau jumlah menu.');
    return { eventId, biaya, jml };
  }
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b || !/^iph/.test(b.dataset.act)) return; const a = b.dataset.act;
  if (a === 'iphlogin') { const e2 = $('#lg-e'); b.disabled = true; b.textContent = 'Memeriksa…'; await new Promise(r => setTimeout(r, 30)); const r = await masukIn($('#lg-u').value, $('#lg-p').value); b.disabled = false; b.textContent = 'Masuk'; if (!r.ok) { e2.hidden = false; e2.textContent = r.msg; return; } badgeIn(); render(); return; }
  if (a === 'iphkeluar') { SES = null; SS.set(null); render(); return; }
  if (a === 'iphpenuh') { const o = $('#f-no').selectedOptions[0]; if (o) { $('#f-n').value = Number(o.dataset.sisa).toLocaleString('id-ID'); } return; }
  if (a === 'iphsimpan') { const j = b.dataset.j, d = bacaForm(j); if (!d) return; const q = antre(); q.push({ id: idBaru(), jenis: j, d, ts: Date.now(), peran: SES.peran }); setAntre(q); toast('Masuk antrean. Kirim ke laptop dari menu Antrean.'); go('#/input/antrean'); return; }
  if (a === 'iphhapus') { const q = antre(); q.splice(+b.dataset.i, 1); setAntre(q); render(); return; }
  if (a === 'iphkirim' || a === 'iphulang') {
    const fl = a === 'iphulang' ? LS.get(K_QF, null) : await buatFileMasukan(); if (!fl) return;
    LS.set(K_QF, { name: fl.name, text: fl.text, n: fl.n, ts: Date.now() });
    const r = await bagikanFile(fl); if (r === 'batal') toast('Pengiriman dibatalkan. Antrean tetap tersimpan.'); else toast(r === 'unduh' ? 'File diunduh. Simpan ke OneDrive › Masukan iPhone, lalu kosongkan antrean.' : 'Pilih Simpan ke File → OneDrive › Masukan iPhone.', 5200);
    render(); return;
  }
  if (a === 'iphklr') { setAntre([]); LS.del(K_QF); toast('Antrean dikosongkan.'); render(); return; }
});
document.addEventListener('change', e => { const t = e.target; if (t.dataset && t.dataset.ch === 'kas') isiKatKas(); if (t.dataset && t.dataset.ch === 'closing') isiMenuClosing(); });
document.addEventListener('input', e => { if (e.target.id === 'f-n' || /^f-bn\d$/.test(e.target.id) || (e.target.dataset && e.target.dataset.mid !== undefined && false)) rpIn(e.target); });
function postRender() { badgeIn(); isiKatKas(); isiMenuClosing(); }

// ---------- Mulai ----------
(async () => {
  render();
  const balik = await msBalikLogin();
  if (!balik && CFG.src === 'ms' && CFG.clientId && msMasuk()) msAmbil(true); // ambil diam-diam saat dibuka
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && CFG.src === 'ms' && CFG.clientId && msMasuk() && D && Date.now() - new Date(D._dimuat) > 10 * 60e3) msAmbil(true); });
})();
})();
