"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, Check, Clock3, LoaderCircle, RefreshCw, ShieldCheck, QrCode, AlertCircle } from "lucide-react";
import { financeApi, providerQrImage } from "./api";
import { pesos, type Contribution, type Expense, type Payment } from "./types";
type Props = {expense: Expense; contribution: Contribution; beneficiary: string; payer: string; account?: {alias:string;last4:string}; allowed: boolean; viewerIsPayer?:boolean; onBack: () => void; onVerified: () => void};
export default function PaymentScreen({expense,contribution,beneficiary,payer,account,allowed,viewerIsPayer=true,onBack,onVerified}: Props) {
  const [payment,setPayment] = useState<Payment | null>(() => {const p=contribution.payment;return p&&p.contributionId===contribution.id&&p.amountMinor===contribution.amountMinor&&p.currency==="MXN"?p:null;});
  const [busy,setBusy] = useState(false), [error,setError] = useState("");
  const [now,setNow] = useState(() => Date.now());
  const creating = useRef(false), verified = useRef(false), mounted = useRef(true);
  const verifiedCallback = useRef(onVerified);
  useEffect(() => {verifiedCallback.current = onVerified;},[onVerified]);
  useEffect(() => {mounted.current=true;return () => {mounted.current=false;};},[]);
  const update = useCallback((next: Payment) => {
    if (!mounted.current) return;
    if (next.contributionId !== contribution.id || next.amountMinor !== contribution.amountMinor || next.currency !== "MXN") {setError("El monto de la solicitud no coincide con esta aportación. No uses el QR y vuelve a consultar tus gastos.");return;}
    setPayment(next);
    if(next.status === "PAID" && next.transactionId && !verified.current){verified.current=true;verifiedCallback.current();}
  },[contribution.id,contribution.amountMinor]);
  useEffect(() => {
    if (!contribution.payment) return;
    const current = contribution.payment;
    const frame = requestAnimationFrame(() => update(current));
    return () => cancelAnimationFrame(frame);
  }, [contribution.payment, update]);
  const check = useCallback(async () => {
    if(!payment?.id) return;
    setBusy(true);setError("");
    try { const result = await financeApi<{payment:Payment}>(`/payments/${payment.id}`);update(result.payment); }
    catch(e){if(mounted.current)setError(e instanceof Error ? e.message : "No pudimos verificar el pago.");}
    finally{if(mounted.current)setBusy(false);}
  },[payment,update]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()),1000);
    return () => clearInterval(timer);
  },[]);
  useEffect(() => {
    if(!payment?.id || payment.status === "PAID" || payment.status === "REVIEW_REQUIRED")return;
    let stopped=false, polls=0, timeout:ReturnType<typeof setTimeout>;
    const poll = async () => {
      if(stopped || polls >= 120)return;
      if(document.visibilityState === "visible") {
        polls++;
        try {const result=await financeApi<{payment:Payment}>(`/payments/${payment.id}`);if(!stopped){update(result.payment);if(result.payment.status === "PAID")return;}}
        catch { /* La ausencia de confirmación nunca cambia una aportación a pagada. */ }
      }
      if(!stopped)timeout=setTimeout(poll,10000);
    };
    timeout=setTimeout(poll,5000);
    return () => {stopped=true;clearTimeout(timeout);};
  },[payment?.id,payment?.status,update]);
  async function requestQr(regenerate = false){
    if(creating.current || !allowed || (regenerate && !payment?.canRegenerate))return;
    creating.current=true;setBusy(true);setError("");
    try {const result = await financeApi<{payment:Payment}>(regenerate ? `/payments/${payment!.id}/regenerate` : "/payments",regenerate ? {} : {contributionId:contribution.id});update(result.payment);}
    catch(e){if(mounted.current)setError(e instanceof Error ? e.message : "No se confirmó la solicitud. Consulta su estado antes de repetirla.");}
    finally{creating.current=false;if(mounted.current)setBusy(false);}
  }
  const paid = contribution.status === "PAID" || (payment?.status === "PAID" && Boolean(payment.transactionId));
  const expired = payment?.status === "EXPIRED" || (Boolean(payment?.expiresAt) && new Date(payment!.expiresAt).getTime() <= now && !paid);
  const remaining = payment ? Math.max(0,Math.ceil((new Date(payment.expiresAt).getTime()-now)/1000)) : 0;
  const qrImage = !expired && !paid ? providerQrImage(payment?.qrImage) : null;
  return <section className="codi-screen">
    <button className="finance-back" onClick={onBack}><ArrowLeft size={19}/> Volver a Gastos</button>
    <div className="codi-title"><span className="finance-icon"><QrCode size={24}/></span><span>APORTACIÓN PARA {beneficiary.toUpperCase()}</span><h1>{pesos(contribution.amountMinor)}</h1><p>{expense.title}</p></div>
    <article className="beneficiary-card"><span className="finance-avatar">{beneficiary[0]}</span><div><small>{allowed||paid ? "Recibe" : "Beneficiario propuesto"}</small><strong>{beneficiary}</strong><span>{account ? `${account.alias} · cuenta terminación ${account.last4}` : "Cuenta receptora pendiente de verificación"}</span></div>{allowed||paid?<ShieldCheck size={21}/>:<Clock3 size={21}/>}</article>
    {paid ? <div className="codi-result paid" role="status"><span><Check size={30}/></span><h2>Aportación recibida</h2><p>El backend verificó la confirmación del proveedor. Tu aportación ya está actualizada.</p><button className="finance-primary" onClick={onBack}>Volver a mis gastos</button></div> : <>
      {!payment && <div className="codi-request"><h2>Tu parte, directo a quien pagó.</h2><p>Revisa el monto y la persona que recibirá la aportación. Mostrar el QR no realiza una transferencia.</p>{allowed ? <button className="finance-primary" disabled={busy} onClick={() => void requestQr()}>{busy ? <LoaderCircle className="care-spin" size={18}/> : <QrCode size={18}/>} {busy ? "Preparando solicitud…" : "Mostrar QR de CoDi"}</button> : <div className="finance-inline-note"><AlertCircle size={19}/><p>{!viewerIsPayer ? `Solo ${payer} puede autorizar esta aportación desde su cuenta.` : contribution.blockedReason === "PEY_MODEL_NOT_AUTHORIZED" ? "Los permisos para pagar a familiares siguen por verificar. El acuerdo está guardado y no se enviará dinero a la cuenta de prueba." : `Falta autorizar la cuenta receptora de ${beneficiary}. El acuerdo está guardado y no se enviará a una cuenta de prueba.`}</p></div>}</div>}
      {payment && <div className="codi-qr-card">{expired ? <><Clock3 size={38}/><h2>La solicitud venció</h2><p>No uses el QR anterior. Seguimos consultando por si el banco confirma una transferencia pendiente.</p>{payment.canRegenerate ? <button className="finance-primary" disabled={busy} onClick={() => void requestQr(true)}><RefreshCw size={17}/> Generar nueva solicitud</button> : <p className="finance-caption">Una nueva solicitud requiere revisar la anterior para evitar cobros duplicados.</p>}</> : payment.status === "REVIEW_REQUIRED" ? <><AlertCircle size={36}/><h2>Necesitamos revisar esta solicitud</h2><p>No hay un pago confirmado. No generaremos otro cobro mientras se revisa el anterior.</p></> : qrImage ? <><Image src={qrImage} width={256} height={256} unoptimized alt={`QR CoDi emitido por Pey para aportar ${pesos(payment.amountMinor)} a ${beneficiary}`}/><span className="codi-expiry"><Clock3 size={14}/> Disponible {Math.floor(remaining/60)}:{String(remaining%60).padStart(2,"0")} · vence {new Date(payment.expiresAt).toLocaleTimeString("es-MX",{hour:"2-digit",minute:"2-digit"})}</span></> : <><QrCode size={36}/><h2>{payment.status === "CREATING" ? "Preparando tu solicitud" : "La imagen aún no está disponible"}</h2><p>Estamos consultando el QR original del proveedor. No se ha confirmado ningún pago.</p></>}
      {!expired && payment.status !== "REVIEW_REQUIRED" && <ol className="codi-steps"><li><span>1</span>Abre CoDi en la aplicación de tu banco.</li><li><span>2</span>Escanea este QR y revisa el monto y beneficiario.</li><li><span>3</span>Autoriza en tu banco y vuelve aquí.</li></ol>}
      <div className="codi-waiting" role="status"><span className="codi-pulse"/> Esperando confirmación del banco</div><button className="finance-secondary" disabled={busy} onClick={() => void check()}><RefreshCw size={16} className={busy ? "care-spin" : ""}/>{busy ? "Consultando…" : "Consultar estado"}</button></div>}
    </>}
    {error && <p className="finance-error" role="alert">{error}</p>}
    <p className="finance-caption codi-footnote"><ShieldCheck size={15}/> Solo se marca pagada después de una verificación del proveedor. Aporta {payer}.</p>
  </section>;
}
