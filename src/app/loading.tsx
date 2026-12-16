import Image from "next/image";
export default function Loading() {
  return <main className="care-loading" role="status" aria-live="polite"><Image src="/images/logos/otters.png" width={80} height={80} alt="" priority /><h1>Preparando tu espacio</h1><p>Un momento. Quak ya te acompaña.</p></main>;
}
