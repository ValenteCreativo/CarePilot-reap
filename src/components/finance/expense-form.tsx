"use client";
import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, LoaderCircle, Users } from "lucide-react";
import { financeApi } from "./api";
import { equalShares, parsePesos } from "./amounts";
import { pesos, type Overview } from "./types";
export default function ExpenseForm({data,onBack,onSaved,onCircle}:{data:Overview;onBack:()=>void;onSaved:()=>Promise<void>;onCircle:()=>void}){
  const [step,setStep]=useState(1),[circleId,setCircleId]=useState(data.circles[0]?.id ?? "");
  const [title,setTitle]=useState(""),[amount,setAmount]=useState(""),[date,setDate]=useState(()=>new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()));
  const [participants,setParticipants]=useState<string[]>(data.circles[0]?.members.map(m=>m.userId) ?? []);
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const attempt=useRef<{id:string;body:string}|null>(null),locked=useRef(false);
  const circle=data.circles.find(c=>c.id===circleId),minor=parsePesos(amount);
  const shares=minor&&participants.length ? equalShares(minor,participants) : [];
  const memberName=(id:string)=>circle?.members.find(m=>m.userId===id)?.name || "Integrante";
  async function save(){
    if(locked.current||!minor||!title.trim()||participants.length<2||!participants.includes(data.currentUserId))return;
    if(!shares.some(s=>s.userId!==data.currentUserId&&s.amountMinor>0)){setError("El monto es muy pequeño para este reparto. Ajusta el monto o las personas que lo comparten.");return;}
    const content={circleId,title:title.trim(),amountMinor:minor,currency:"MXN",date,shares};
    const body=JSON.stringify(content);
    // Una respuesta ambigua conserva el identificador para que el servidor evite duplicados.
    if(attempt.current && attempt.current.body !== body){setError("La solicitud anterior necesita confirmación. Vuelve a tus gastos antes de cambiar sus datos.");return;}
    attempt.current ??= {id:crypto.randomUUID(),body};locked.current=true;setBusy(true);setError("");
    try{await financeApi("/expenses",{id:attempt.current.id,...content});await onSaved();}
    catch(e){setError(e instanceof Error ? e.message : "No pudimos guardar el gasto.");}
    finally{locked.current=false;setBusy(false);}
  }
  if(!circle || circle.members.length<2)return <section className="finance-empty"><Users size={32}/><h2>Un gasto se comparte en equipo.</h2><p>Primero crea un círculo e invita a las personas que cuidan contigo. Tus registros de este dispositivo siguen disponibles.</p><button className="finance-primary" onClick={onCircle}>Ir a mi círculo</button><button className="finance-secondary" onClick={onBack}>Volver a Gastos</button></section>;
  return <section className="finance-editor"><button className="finance-back" onClick={()=>step===2 ? setStep(1) : onBack()} disabled={busy}><ArrowLeft size={18}/>{step===2 ? "Editar gasto" : "Volver a Gastos"}</button><span className="finance-eyebrow">{step===1 ? "1 DE 2 · LO QUE PAGASTE" : "2 DE 2 · LO COMPARTIMOS"}</span><h2>{step===1 ? "Un gasto menos en tu cabeza." : "Cada quien, su parte."}</h2><p>{step===1 ? "Registra un gasto que tú pagaste por el cuidado." : "El reparto es una propuesta. Cada persona revisará y aceptará su aportación."}</p>
  {step===1 ? <form className="finance-form" onSubmit={e=>{e.preventDefault();if(!minor){setError("Escribe un monto válido, con hasta dos decimales.");return;}setError("");setStep(2);}}>
    <label>¿Qué pagaste?<input autoFocus required maxLength={180} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Terapia, transporte, insumos…"/></label>
    <label>¿Cuánto fue? <span className="finance-money-input"><span>$</span><input aria-label="Monto en pesos" inputMode="decimal" required value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00"/><small>MXN</small></span></label>
    {data.circles.length>1&&<label>Círculo<select value={circleId} onChange={e=>{setCircleId(e.target.value);setParticipants(data.circles.find(c=>c.id===e.target.value)?.members.map(m=>m.userId) ?? []);}}>{data.circles.map((c,i)=><option key={c.id} value={c.id}>{c.person || c.name || `Círculo ${i+1}`}</option>)}</select></label>}
    <label>Fecha del gasto<input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label><p className="finance-caption">Pagaste tú: {memberName(data.currentUserId)}. Esto no realiza cobros.</p><button className="finance-primary" type="submit">Dividir aportaciones <ArrowRight size={17}/></button>
  </form> : <div><div className="finance-split-total"><span>{title}</span><strong>{pesos(minor!)}</strong></div><fieldset className="finance-participants"><legend>Compartir en partes iguales entre</legend>{circle.members.map(member=><label key={member.userId}><input type="checkbox" disabled={busy||member.userId===data.currentUserId} checked={participants.includes(member.userId)} onChange={e=>setParticipants(list=>e.target.checked?[...list,member.userId]:list.filter(id=>id!==member.userId))}/><span className="finance-avatar">{member.name[0]}</span><span>{member.name}{member.userId===data.currentUserId ? " · tú" : ""}</span><strong>{participants.includes(member.userId)?pesos(shares.find(s=>s.userId===member.userId)?.amountMinor ?? 0):"—"}</strong></label>)}</fieldset><p className="finance-caption">La suma siempre coincide con el total, hasta el último centavo. La cuenta para recibir se elige después, desde ajustes.</p><button className="finance-primary" disabled={busy||participants.length<2} onClick={()=>void save()}>{busy?<LoaderCircle size={18} className="care-spin"/>:<Check size={18}/>} {busy?"Guardando…":"Guardar gasto y reparto"}</button></div>}
  {error&&<p className="finance-error" role="alert">{error}</p>}</section>;
}
