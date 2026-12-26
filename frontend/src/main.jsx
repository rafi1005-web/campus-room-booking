import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

const fields = e => { e.preventDefault(); return Object.fromEntries(new FormData(e.target)); };

function App() {
  const [me, setMe] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [list, setList] = useState([]);
  const [msg, setMsg] = useState('');
  const [slot, setSlot] = useState({ date: new Date(Date.now() + 864e5).toLocaleDateString('en-CA'), start: '09:00', end: '11:00' });
  const [people, setPeople] = useState(10);
  const [edit, setEdit] = useState(null);

  async function api(path, method = 'GET', body) {
    const r = await fetch('/api' + path, { method, body: body && JSON.stringify(body),
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + me?.token } });
    const data = await r.json();
    if (r.status === 401 && me) setMe(null);
    if (!r.ok) throw new Error(data.message);
    return data;
  }
  const load = () => Promise.all([api('/rooms?' + new URLSearchParams(slot)), api('/bookings')])
    .then(([a, b]) => { setRooms(a); setList(b); }).catch(e => setMsg(e.message));
  // muat ulang berkala karena ketersediaan diperbarui lewat event
  useEffect(() => { if (!me) return; load(); const t = setInterval(load, 3000); return () => clearInterval(t); }, [me, slot]);
  const act = async (...args) => {
    try { setMsg((await api(...args)).message); } catch (e) { setMsg(e.message); }
    load();
  };

  if (!me) return <main><h1>CampusSpace</h1>{msg && <p className="msg">{msg}</p>}
    <form onSubmit={async e => { try { setMe(await api('/login', 'POST', fields(e))); setMsg(''); } catch (x) { setMsg(x.message); } }}>
      <input name="username" placeholder="Username" required /><input name="password" type="password" placeholder="Password" required /><button>Masuk</button>
    </form></main>;
  const admin = me.role === 'admin';

  return <>
    <header><b>CampusSpace</b><span>{me.username} <button onClick={() => { setMe(null); setRooms([]); setList([]); setMsg(''); }}>Keluar</button></span></header>
    <main>
      <h1>Reservasi ruangan</h1>
      {msg && <p className="msg" role="status">{msg}</p>}
      <div className="filter">
        {[['date', 'date', 'Tanggal'], ['start', 'time', 'Mulai'], ['end', 'time', 'Selesai']].map(([k, type, label]) =>
          <label key={k}>{label} <input type={type} value={slot[k]} onChange={e => setSlot({ ...slot, [k]: e.target.value })} /></label>)}
        <label>Peserta <input type="number" min="1" value={people} onChange={e => setPeople(+e.target.value)} /></label>
      </div>
      <div className="grid">{rooms.map(r => <div key={r.id} className={'room' + (r.available ? '' : ' busy')}>
        <b>{r.name}</b><p>Kapasitas {r.capacity} orang, {r.available ? 'tersedia' : 'sudah dipesan'}</p>
        <button disabled={!r.available} onClick={() => act('/bookings', 'POST', { room_id: r.id, ...slot, participants: people })}>Pesan</button>{' '}
        {admin && <><button onClick={() => setEdit(r)}>Ubah</button> <button onClick={() => confirm('Hapus ruangan?') && act('/rooms/' + r.id, 'DELETE')}>Hapus</button></>}
      </div>)}</div>
      {admin && <><h2>{edit ? 'Ubah ruangan' : 'Tambah ruangan'}</h2>
        <form key={edit?.id ?? 'new'} onSubmit={e => { const f = fields(e); act(edit ? '/rooms/' + edit.id : '/rooms', edit ? 'PUT' : 'POST', { name: f.name, capacity: +f.capacity }); setEdit(null); e.target.reset(); }}>
          <input name="name" placeholder="Nama ruangan" defaultValue={edit?.name} required />
          <input name="capacity" type="number" min="1" placeholder="Kapasitas" defaultValue={edit?.capacity} required />
          <button>Simpan ruangan</button></form></>}
      <h2>Riwayat reservasi</h2>
      {!list.length && <p>Belum ada reservasi.</p>}
      <ul>{list.map(b => <li key={b.id}>{b.room_name}, {b.date} {b.start}–{b.end}, {b.participants} orang{admin && ` (${b.username})`}: <b>{b.status}</b> {b.note}{' '}
        {b.status === 'confirmed' && b.username === me.username && <button onClick={() => act(`/bookings/${b.id}/cancel`, 'PATCH')}>Batalkan</button>}</li>)}</ul>
    </main>
  </>;
}
createRoot(document.getElementById('root')).render(<App />);
