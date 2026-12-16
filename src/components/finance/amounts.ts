/** Importes en centavos: nunca se usa una cifra redondeada como autorización. */
export function parsePesos(input: string): number | null {
  const value=input.trim();
  if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(value))return null;
  const [whole,fraction=""]=value.split(".");
  const minor=Number(whole)*100+Number(fraction.padEnd(2,"0"));
  return Number.isSafeInteger(minor)&&minor>0&&minor<=100000000 ? minor : null;
}
export function equalShares(amountMinor:number,memberIds:string[]){
  if(!Number.isSafeInteger(amountMinor)||amountMinor<=0||!memberIds.length||new Set(memberIds).size!==memberIds.length)throw new Error("No se puede dividir este monto.");
  const base=Math.floor(amountMinor/memberIds.length),remainder=amountMinor%memberIds.length;
  return memberIds.map((userId,index)=>({userId,amountMinor:base+(index<remainder?1:0)}));
}
