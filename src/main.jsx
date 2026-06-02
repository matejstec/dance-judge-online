import React, {useEffect, useMemo, useState} from 'react';
import { createRoot } from 'react-dom/client';
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, onSnapshot, setDoc } from 'firebase/firestore';
import './style.css';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};
const online = !!firebaseConfig.apiKey && !!firebaseConfig.projectId;
const db = online ? getFirestore(initializeApp(firebaseConfig)) : null;
const dataRef = online ? doc(db, 'competitions', 'main') : null;

const initialData = {
  competition:{name:'Moja tanečná súťaž', place:'', date:'', language:'sk'},
  judges:[
    {id:'A',code:'A',name:'Rozhodca A',pin:'1111'}, {id:'B',code:'B',name:'Rozhodca B',pin:'2222'},
    {id:'C',code:'C',name:'Rozhodca C',pin:'3333'}, {id:'D',code:'D',name:'Rozhodca D',pin:'4444'},
    {id:'E',code:'E',name:'Rozhodca E',pin:'5555'}, {id:'F',code:'F',name:'Rozhodca F',pin:'6666'},
    {id:'G',code:'G',name:'Rozhodca G',pin:'7777'}],
  categories:[{id:'cat1',name:'Juniori I D LAT',round:'final',advancing:6,dances:['Samba','Cha Cha','Rumba','Jive'],active:true}],
  competitors:[1,2,3,4,5,6].map(n=>({id:'p'+n,number:n,leader:'Partner '+n,follower:'Partnerka '+n,club:'Klub',categories:['cat1'],paid:false})),
  marks:[], finals:[]
};
function loadLocal(){ try{return JSON.parse(localStorage.getItem('djo-data'))||initialData}catch{return initialData} }
function same(a,b){return JSON.stringify(a)===JSON.stringify(b)}
function App(){
  const [view,setView]=useState('admin'); const [data,setData]=useState(loadLocal()); const [ready,setReady]=useState(!online); const [judge,setJudge]=useState(null);
  useEffect(()=>{ if(!online) return; return onSnapshot(dataRef, async snap=>{ if(snap.exists()) setData(snap.data()); else await setDoc(dataRef, initialData); setReady(true); });},[]);
  async function save(next){ setData(next); localStorage.setItem('djo-data', JSON.stringify(next)); if(online) await setDoc(dataRef,next,{merge:false}); }
  if(!ready) return <div className="wrap"><h1>Načítavam...</h1></div>;
  return <div><header><div><h1>Dance Judge Online</h1><p>{data.competition.name} {online?'• ONLINE':'• DEMO lokálne'}</p></div><nav><button onClick={()=>setView('admin')}>Admin</button><button onClick={()=>setView('judge')}>Rozhodca</button><button onClick={()=>setView('results')}>Výsledky</button><button onClick={()=>setView('live')}>Live</button></nav></header><main className="wrap">{!online&&<div className="warn">Online zdieľanie bude fungovať až po nastavení Firebase premenných vo Verceli.</div>}{view==='admin'&&<Admin data={data} save={save}/>} {view==='judge'&&<Judge data={data} save={save} judge={judge} setJudge={setJudge}/>} {view==='results'&&<Results data={data}/>} {view==='live'&&<Live data={data}/>}</main></div>
}
function Admin({data,save}){
  const cat=data.categories[0];
  function upd(path,val){ const n=structuredClone(data); if(path[0]==='competition') n.competition[path[1]]=val; save(n); }
  function addPair(){ const n=structuredClone(data); const num=(Math.max(0,...n.competitors.map(c=>+c.number||0))+1); n.competitors.push({id:'p'+Date.now(),number:num,leader:'Partner',follower:'Partnerka',club:'',categories:[cat.id],paid:false}); save(n); }
  function updComp(id,k,v){ const n=structuredClone(data); const c=n.competitors.find(x=>x.id===id); c[k]=v; save(n); }
  function updCat(k,v){ const n=structuredClone(data); n.categories[0][k]=v; save(n); }
  function reset(){ if(confirm('Naozaj resetovať dáta?')) save(initialData); }
  return <section><h2>Admin</h2><div className="grid"><label>Názov súťaže<input value={data.competition.name} onChange={e=>upd(['competition','name'],e.target.value)}/></label><label>Miesto<input value={data.competition.place} onChange={e=>upd(['competition','place'],e.target.value)}/></label><label>Dátum<input value={data.competition.date} onChange={e=>upd(['competition','date'],e.target.value)}/></label></div><h3>Kategória</h3><div className="grid"><label>Názov<input value={cat.name} onChange={e=>updCat('name',e.target.value)}/></label><label>Kolo<select value={cat.round} onChange={e=>updCat('round',e.target.value)}><option value="prelim">Predkolo</option><option value="final">Finále</option></select></label><label>Tance<input value={cat.dances.join(', ')} onChange={e=>updCat('dances',e.target.value.split(',').map(x=>x.trim()).filter(Boolean))}/></label></div><h3>Páry</h3><button onClick={addPair}>+ Pridať pár</button><table><thead><tr><th>Č.</th><th>Partner</th><th>Partnerka</th><th>Klub</th><th>Zapl.</th></tr></thead><tbody>{data.competitors.map(c=><tr key={c.id}><td><input value={c.number} onChange={e=>updComp(c.id,'number',e.target.value)}/></td><td><input value={c.leader} onChange={e=>updComp(c.id,'leader',e.target.value)}/></td><td><input value={c.follower} onChange={e=>updComp(c.id,'follower',e.target.value)}/></td><td><input value={c.club} onChange={e=>updComp(c.id,'club',e.target.value)}/></td><td><input type="checkbox" checked={c.paid} onChange={e=>updComp(c.id,'paid',e.target.checked)}/></td></tr>)}</tbody></table><h3>PINy rozhodcov</h3><p>{data.judges.map(j=>`${j.code}: ${j.pin}`).join(' • ')}</p><button className="danger" onClick={reset}>Reset demo dát</button></section>
}
function Judge({data,save,judge,setJudge}){
  const [pin,setPin]=useState(''); const cat=data.categories[0]; const comps=data.competitors.filter(c=>c.categories.includes(cat.id)).sort((a,b)=>+a.number-+b.number); const [dance,setDance]=useState(cat.dances[0]);
  if(!judge) return <section className="card"><h2>Prihlásenie rozhodcu</h2><input placeholder="PIN" value={pin} onChange={e=>setPin(e.target.value)} inputMode="numeric"/><button onClick={()=>{const j=data.judges.find(x=>x.pin===pin); j?setJudge(j):alert('Nesprávny PIN')}}>Prihlásiť</button></section>;
  function mark(compId,val){ const n=structuredClone(data); n.marks=n.marks.filter(m=>!(m.judgeId===judge.id&&m.categoryId===cat.id&&m.competitorId===compId)); n.marks.push({judgeId:judge.id,categoryId:cat.id,competitorId:compId,value:val,time:Date.now()}); save(n); }
  function place(compId,pl){ const n=structuredClone(data); n.finals=n.finals.filter(m=>!(m.judgeId===judge.id&&m.categoryId===cat.id&&m.dance===dance&&m.competitorId===compId)); if(pl) n.finals.push({judgeId:judge.id,categoryId:cat.id,dance,competitorId:compId,place:+pl,time:Date.now()}); save(n); }
  return <section><h2>Rozhodca {judge.code}</h2><button onClick={()=>setJudge(null)}>Odhlásiť</button><h3>{cat.name} – {cat.round==='final'?'Finále':'Predkolo'}</h3>{cat.round!=='final'?<div className="cards">{comps.map(c=>{const m=data.marks.find(x=>x.judgeId===judge.id&&x.competitorId===c.id&&x.categoryId===cat.id); return <button className={m?.value?'big active':'big'} onClick={()=>mark(c.id,!m?.value)} key={c.id}>#{c.number}<br/>{c.leader} / {c.follower}<br/>{m?.value?'✓':'-'}</button>})}</div>:<div><label>Tanec<select value={dance} onChange={e=>setDance(e.target.value)}>{cat.dances.map(d=><option key={d}>{d}</option>)}</select></label><table><tbody>{comps.map(c=>{const f=data.finals.find(x=>x.judgeId===judge.id&&x.competitorId===c.id&&x.categoryId===cat.id&&x.dance===dance); return <tr key={c.id}><td>#{c.number} {c.leader} / {c.follower}</td><td><select value={f?.place||''} onChange={e=>place(c.id,e.target.value)}><option value="">-</option>{comps.map((_,i)=><option key={i+1}>{i+1}</option>)}</select></td></tr>})}</tbody></table></div>}</section>
}
function calc(data){ const cat=data.categories[0], comps=data.competitors.filter(c=>c.categories.includes(cat.id)); const judges=data.judges, dances=cat.dances; const prelim=comps.map(c=>({...c,crosses:data.marks.filter(m=>m.categoryId===cat.id&&m.competitorId===c.id&&m.value).length})).sort((a,b)=>b.crosses-a.crosses||+a.number-+b.number); const final=comps.map(c=>{const vals=[]; for(const d of dances){ const arr=judges.map(j=>data.finals.find(f=>f.categoryId===cat.id&&f.dance===d&&f.judgeId===j.id&&f.competitorId===c.id)?.place).filter(Boolean); vals.push(arr.length?arr.reduce((a,b)=>a+b,0)/arr.length:99);} return {...c,danceAvg:vals,total:vals.reduce((a,b)=>a+b,0)}}).sort((a,b)=>a.total-b.total||+a.number-+b.number).map((x,i)=>({...x,rank:i+1})); return {prelim,final}; }
function Results({data}){ const r=calc(data); return <section><h2>Výsledky</h2><h3>Predkolo</h3><table><tbody>{r.prelim.map((c,i)=><tr key={c.id}><td>{i+1}.</td><td>#{c.number}</td><td>{c.leader} / {c.follower}</td><td>{c.crosses} krížikov</td></tr>)}</tbody></table><h3>Finále</h3><table><tbody>{r.final.map(c=><tr key={c.id}><td>{c.rank}.</td><td>#{c.number}</td><td>{c.leader} / {c.follower}</td><td>{c.total.toFixed(2)}</td></tr>)}</tbody></table></section> }
function Live({data}){return <section className="live"><h2>{data.competition.name}</h2><Results data={data}/></section>}
createRoot(document.getElementById('root')).render(<App/>);
