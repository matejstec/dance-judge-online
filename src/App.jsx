import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, onSnapshot, setDoc } from 'firebase/firestore';
import './style.css';

const firebaseConfig = {
  apiKey: 'AIzaSyA_rns9AvheGdQEg0C77-v9R-TmwrlFtM8',
  authDomain: 'dance-judge-online.firebaseapp.com',
  projectId: 'dance-judge-online',
  storageBucket: 'dance-judge-online.firebasestorage.app',
  messagingSenderId: '957103097001',
  appId: '1:957103097001:web:9d67c8702c270195fed5b8',
  measurementId: 'G-VE2D4G3R7L'
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const stateRef = doc(db, 'danceSystems', 'main');
const uid = () => Math.random().toString(36).slice(2, 10);

const defaultState = {
  activeCompetitionId: 'comp1',
  activeCategoryId: 'cat1',
  competitions: [{ id: 'comp1', name: 'Moja tanečná súťaž', date: '', place: '', organizer: 'UNI-DANCE' }],
  judges: [
    { id: 'jA', code: 'A', name: 'Rozhodca A', pin: '1111' },
    { id: 'jB', code: 'B', name: 'Rozhodca B', pin: '2222' },
    { id: 'jC', code: 'C', name: 'Rozhodca C', pin: '3333' },
    { id: 'jD', code: 'D', name: 'Rozhodca D', pin: '4444' },
    { id: 'jE', code: 'E', name: 'Rozhodca E', pin: '5555' },
    { id: 'jF', code: 'F', name: 'Rozhodca F', pin: '6666' },
    { id: 'jG', code: 'G', name: 'Rozhodca G', pin: '7777' }
  ],
  categories: [{ id: 'cat1', competitionId: 'comp1', name: 'Juniori I D LAT', type: 'Páry', discipline: 'LAT', round: 'prelim', dances: ['Samba','Cha Cha','Rumba','Jive'], advancing: 6 }],
  competitors: [1,2,3,4,5,6,7,8].map(n => ({ id: 'c'+n, competitionId: 'comp1', categoryId: 'cat1', number: n, leader: 'Partner '+n, follower: 'Partnerka '+n, club: 'Klub', country: 'SVK', paid: false })),
  marks: [],
  finalPlacings: [],
  finalistIds: []
};

function prelimResults(s, categoryId){
  const comps = s.competitors.filter(c => c.categoryId === categoryId);
  return comps.map(c => {
    const crosses = s.marks.filter(m => m.categoryId === categoryId && m.competitorId === c.id && m.value).length;
    return { ...c, crosses };
  }).sort((a,b)=> b.crosses - a.crosses || Number(a.number)-Number(b.number));
}

function danceResultForPlacements(competitors, judges, placements, dance){
  const n = competitors.length;
  const rows = competitors.map(c => {
    const ps = judges.map(j => placements.find(p => p.judgeId===j.id && p.competitorId===c.id && p.dance===dance)?.place)
      .filter(v => Number.isFinite(Number(v))).map(Number);
    return { id:c.id, ps, total: ps.reduce((a,b)=>a+b,0) };
  });
  rows.sort((a,b)=>{
    for(let place=1; place<=n; place++){
      const need = Math.floor(Math.max(a.ps.length,b.ps.length)/2)+1;
      const ca = a.ps.filter(p=>p<=place).length;
      const cb = b.ps.filter(p=>p<=place).length;
      if(ca>=need || cb>=need){
        if(ca!==cb) return cb-ca;
        const sa = a.ps.filter(p=>p<=place).reduce((x,y)=>x+y,0);
        const sb = b.ps.filter(p=>p<=place).reduce((x,y)=>x+y,0);
        if(sa!==sb) return sa-sb;
      }
    }
    return a.total-b.total;
  });
  const out = {};
  rows.forEach((r,i)=> out[r.id]=i+1);
  return out;
}

function finalResults(s, categoryId){
  const cat = s.categories.find(c => c.id === categoryId);
  if(!cat) return [];
  const finalistIds = s.finalistIds?.length ? s.finalistIds : prelimResults(s, categoryId).slice(0, cat.advancing || 6).map(c=>c.id);
  const comps = s.competitors.filter(c => finalistIds.includes(c.id));
  const judges = s.judges;
  const dancePlaces = {};
  for(const d of cat.dances){ dancePlaces[d] = danceResultForPlacements(comps, judges, s.finalPlacings.filter(p=>p.categoryId===categoryId), d); }
  const rows = comps.map(c => ({ ...c, dancePlaces: cat.dances.map(d => dancePlaces[d][c.id] || 999) }));
  rows.forEach(r => r.sum = r.dancePlaces.reduce((a,b)=>a+b,0));
  rows.sort((a,b)=> a.sum-b.sum || Number(a.number)-Number(b.number));
  return rows.map((r,i)=> ({...r, rank:i+1}));
}

async function save(s){ await setDoc(stateRef, s, { merge: false }); }

function App(){
  const [state, setState] = useState(null);
  const [view, setView] = useState('admin');
  const [judge, setJudge] = useState(null);
  const [pin, setPin] = useState('');
  const [status, setStatus] = useState('Pripájam Firebase...');

  useEffect(()=>{
    return onSnapshot(stateRef, async snap => {
      if(!snap.exists()) { await save(defaultState); return; }
      setState(snap.data()); setStatus('Online databáza pripojená');
    }, e => setStatus('Firebase chyba: '+e.message));
  }, []);
  if(!state) return <div className="loading">{status}</div>;
  const activeComp = state.competitions.find(c=>c.id===state.activeCompetitionId) || state.competitions[0];
  const categories = state.categories.filter(c=>c.competitionId===activeComp?.id);
  const activeCat = state.categories.find(c=>c.id===state.activeCategoryId) || categories[0];
  const comps = state.competitors.filter(c=>c.categoryId===activeCat?.id);
  const update = patch => { const next = {...state, ...patch}; setState(next); save(next); };
  return <>
    <header><div><h1>Dance Judge System</h1><p>{activeComp?.name || ''} • {status}</p></div><nav><button onClick={()=>setView('admin')}>Admin</button><button onClick={()=>setView('judge')}>Rozhodca</button><button onClick={()=>setView('results')}>Výsledky</button><button onClick={()=>setView('live')}>Live</button></nav></header>
    <main>{view==='admin' && <Admin s={state} update={update} activeComp={activeComp} activeCat={activeCat} comps={comps}/>} {view==='judge' && <Judge s={state} update={update} judge={judge} setJudge={setJudge} pin={pin} setPin={setPin} cat={activeCat} comps={comps}/>} {view==='results' && <Results s={state} cat={activeCat}/>} {view==='live' && <Live s={state} cat={activeCat}/>}</main>
  </>;
}

function Admin({s, update, activeComp, activeCat, comps}){
  const cats = s.categories.filter(c=>c.competitionId===activeComp?.id);
  const setComp = (id, field, value)=> update({competitions:s.competitions.map(c=>c.id===id?{...c,[field]:value}:c)});
  const setCat = (id, field, value)=> update({categories:s.categories.map(c=>c.id===id?{...c,[field]:value}:c)});
  const setCompetitor = (id, field, value)=> update({competitors:s.competitors.map(c=>c.id===id?{...c,[field]:value}:c)});
  const setJudge = (id, field, value)=> update({judges:s.judges.map(j=>j.id===id?{...j,[field]:value}:j)});
  const addComp = ()=>{ const id=uid(); update({competitions:[...s.competitions,{id,name:'Nová súťaž',date:'',place:'',organizer:''}], activeCompetitionId:id}); };
  const addCat = ()=>{ const id=uid(); update({categories:[...s.categories,{id,competitionId:activeComp.id,name:'Nová kategória',type:'Páry',discipline:'LAT',round:'prelim',dances:['Samba','Cha Cha','Rumba','Jive'],advancing:6}], activeCategoryId:id}); };
  const addCompetitor = ()=> update({competitors:[...s.competitors,{id:uid(),competitionId:activeComp.id,categoryId:activeCat.id,number:comps.length+1,leader:'',follower:'',club:'',country:'SVK',paid:false}]});
  const generateFinalists = ()=>{ const ids = prelimResults(s, activeCat.id).slice(0, Number(activeCat.advancing||6)).map(c=>c.id); update({finalistIds:ids, categories:s.categories.map(c=>c.id===activeCat.id?{...c,round:'final'}:c)}); };
  const resetMarks = ()=> { if(confirm('Vymazať všetky hodnotenia?')) update({marks:[], finalPlacings:[], finalistIds:[]}); };
  return <section className="card"><h2>Admin</h2>
    <div className="grid"><label>Súťaž<select value={activeComp?.id} onChange={e=>update({activeCompetitionId:e.target.value, activeCategoryId:s.categories.find(c=>c.competitionId===e.target.value)?.id})}>{s.competitions.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><button onClick={addComp}>+ Pridať súťaž</button></div>
    <div className="grid"><label>Názov<input value={activeComp.name} onChange={e=>setComp(activeComp.id,'name',e.target.value)}/></label><label>Miesto<input value={activeComp.place} onChange={e=>setComp(activeComp.id,'place',e.target.value)}/></label><label>Dátum<input value={activeComp.date} onChange={e=>setComp(activeComp.id,'date',e.target.value)}/></label><label>Organizátor<input value={activeComp.organizer} onChange={e=>setComp(activeComp.id,'organizer',e.target.value)}/></label></div>
    <h3>Kategórie</h3><div className="grid"><label>Vybraná kategória<select value={activeCat?.id} onChange={e=>update({activeCategoryId:e.target.value})}>{cats.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><button onClick={addCat}>+ Pridať kategóriu</button><button onClick={generateFinalists}>Vyprodukovať finalistov</button><button onClick={resetMarks}>Vymazať hodnotenia</button></div>
    {activeCat && <div className="grid"><label>Názov<input value={activeCat.name} onChange={e=>setCat(activeCat.id,'name',e.target.value)}/></label><label>Kolo<select value={activeCat.round} onChange={e=>setCat(activeCat.id,'round',e.target.value)}><option value="prelim">Predkolo</option><option value="final">Finále</option></select></label><label>Disciplína<input value={activeCat.discipline} onChange={e=>setCat(activeCat.id,'discipline',e.target.value)}/></label><label>Postupuje<input type="number" value={activeCat.advancing} onChange={e=>setCat(activeCat.id,'advancing',Number(e.target.value))}/></label><label>Tance<input value={activeCat.dances.join(', ')} onChange={e=>setCat(activeCat.id,'dances',e.target.value.split(',').map(x=>x.trim()).filter(Boolean))}/></label></div>}
    <h3>Rozhodcovia</h3><table><thead><tr><th>Kód</th><th>Meno</th><th>PIN</th></tr></thead><tbody>{s.judges.map(j=><tr key={j.id}><td>{j.code}</td><td><input value={j.name} onChange={e=>setJudge(j.id,'name',e.target.value)}/></td><td><input value={j.pin} onChange={e=>setJudge(j.id,'pin',e.target.value)}/></td></tr>)}</tbody></table>
    <h3>Páry / súťažiaci</h3><button onClick={addCompetitor}>+ Pridať pár</button><table><thead><tr><th>Č.</th><th>Partner</th><th>Partnerka</th><th>Klub</th><th>Zapl.</th><th></th></tr></thead><tbody>{comps.map(c=><tr key={c.id}><td><input type="number" value={c.number} onChange={e=>setCompetitor(c.id,'number',Number(e.target.value))}/></td><td><input value={c.leader} onChange={e=>setCompetitor(c.id,'leader',e.target.value)}/></td><td><input value={c.follower} onChange={e=>setCompetitor(c.id,'follower',e.target.value)}/></td><td><input value={c.club} onChange={e=>setCompetitor(c.id,'club',e.target.value)}/></td><td><input type="checkbox" checked={!!c.paid} onChange={e=>setCompetitor(c.id,'paid',e.target.checked)}/></td><td><button onClick={()=>update({competitors:s.competitors.filter(x=>x.id!==c.id)})}>X</button></td></tr>)}</tbody></table>
  </section>;
}

function Judge({s, update, judge, setJudge, pin, setPin, cat, comps}){
  const [dance, setDance] = useState(cat?.dances?.[0] || '');
  useEffect(()=>{ if(cat?.dances?.[0] && !cat.dances.includes(dance)) setDance(cat.dances[0]); }, [cat?.id]);
  if(!judge) return <section className="card small"><h2>Prihlásenie rozhodcu</h2><input placeholder="PIN" value={pin} onChange={e=>setPin(e.target.value)} /><button onClick={()=>{ const j=s.judges.find(x=>String(x.pin)===String(pin)); j?setJudge(j):alert('Nesprávny PIN');}}>Prihlásiť</button><p>PINy: A 1111, B 2222, C 3333...</p></section>;
  const finalists = s.finalistIds?.length ? comps.filter(c=>s.finalistIds.includes(c.id)) : comps.slice(0, Number(cat.advancing||6));
  const toggleCross = c => {
    const exists = s.marks.find(m=>m.categoryId===cat.id && m.judgeId===judge.id && m.dance===dance && m.competitorId===c.id);
    const marks = s.marks.filter(m=>!(m.categoryId===cat.id && m.judgeId===judge.id && m.dance===dance && m.competitorId===c.id));
    update({marks:[...marks,{categoryId:cat.id, judgeId:judge.id, dance, competitorId:c.id, value:!exists, time:Date.now()}]});
  };
  const savePlace = (c, place) => {
    const finalPlacings = s.finalPlacings.filter(p=>!(p.categoryId===cat.id && p.judgeId===judge.id && p.dance===dance && p.competitorId===c.id));
    if(place) finalPlacings.push({categoryId:cat.id, judgeId:judge.id, dance, competitorId:c.id, place:Number(place), time:Date.now()});
    update({finalPlacings});
  };
  const placeFor = c => s.finalPlacings.find(p=>p.categoryId===cat.id && p.judgeId===judge.id && p.dance===dance && p.competitorId===c.id)?.place || '';
  const crossed = c => !!s.marks.find(m=>m.categoryId===cat.id && m.judgeId===judge.id && m.dance===dance && m.competitorId===c.id && m.value);
  const list = cat.round === 'final' ? finalists : comps;
  return <section className="card"><h2>{judge.name} ({judge.code})</h2><button onClick={()=>setJudge(null)}>Odhlásiť</button><h3>{cat.name} – {cat.round==='final'?'Finále':'Predkolo'}</h3><label>Tanec<select value={dance} onChange={e=>setDance(e.target.value)}>{cat.dances.map(d=><option key={d}>{d}</option>)}</select></label>
    {cat.round==='prelim' ? <div>{list.map(c=><div className="row" key={c.id}><b>#{c.number} {c.leader} / {c.follower}</b><button className={crossed(c)?'yes':''} onClick={()=>toggleCross(c)}>{crossed(c)?'✓ Krížik':'Dať krížik'}</button></div>)}</div> : <div>{list.map(c=><div className="row" key={c.id}><b>#{c.number} {c.leader} / {c.follower}</b><select value={placeFor(c)} onChange={e=>savePlace(c,e.target.value)}><option value="">-</option>{list.map((_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></div>)}</div>}
  </section>;
}
function Results({s, cat}){ if(!cat) return null; const prelim=prelimResults(s,cat.id); const final=finalResults(s,cat.id); return <section className="card"><h2>Výsledky – {cat.name}</h2><h3>Predkolo / postupujúci</h3><table><thead><tr><th>Por.</th><th>Č.</th><th>Pár</th><th>Krížiky</th></tr></thead><tbody>{prelim.map((r,i)=><tr key={r.id} className={i<cat.advancing?'highlight':''}><td>{i+1}</td><td>{r.number}</td><td>{r.leader} / {r.follower}</td><td>{r.crosses}</td></tr>)}</tbody></table><h3>Finále</h3><table><thead><tr><th>Por.</th><th>Č.</th><th>Pár</th><th>Tance</th><th>Súčet</th></tr></thead><tbody>{final.map(r=><tr key={r.id}><td>{r.rank}</td><td>{r.number}</td><td>{r.leader} / {r.follower}</td><td>{r.dancePlaces.join(' / ')}</td><td>{r.sum}</td></tr>)}</tbody></table></section>; }
function Live({s, cat}){ const final=finalResults(s,cat?.id); return <section className="card live"><h2>Live výsledky</h2><h3>{cat?.name}</h3>{final.map(r=><div className="liveRow" key={r.id}><span>{r.rank}.</span><b>#{r.number} {r.leader} / {r.follower}</b></div>)}</section>; }

createRoot(document.getElementById('root')).render(<App/>);
