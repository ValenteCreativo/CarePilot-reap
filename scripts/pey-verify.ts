// Read-only provider verification. Never log raw provider payloads or credentials.
import { createPeyClient } from '../src/lib/pey/client';
import { neon } from '@neondatabase/serverless';
import { z } from 'zod';
async function main(){
 const client=createPeyClient();const transactions=await client.listKeyTransactions();
 console.log(JSON.stringify({authentication:'verified',endpoint:'GET /transaction/api-key',transactionCount:transactions.items.length,moreTransactions:!!transactions.nextToken}));
 const ids=new Set<string>();const explicit=process.argv[2] || process.env.PEY_DEMO_BANK_ACCOUNT_ID;
 if(explicit)ids.add(z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/).parse(explicit));
 if(process.env.DATABASE_URL){const sql=neon(process.env.DATABASE_URL);const rows=await sql`SELECT provider_bank_account_id FROM carepay_receiving_accounts WHERE provider_bank_account_id IS NOT NULL`;for(const row of rows)ids.add(String(row.provider_bank_account_id));}
 for(const t of transactions.items){const id=t.metadata?.externalMetadata?.bankAccountId;if(id && /^[0-9A-HJKMNP-TV-Z]{26}$/.test(id))ids.add(id);}
 const accounts=[];
 for(const id of ids){const a=await client.getAccount(id);accounts.push({providerBankAccountId:a.id,last4:a.clabe.slice(-4),codiStatus:a.codiStatus,entity:a.entity});}
 console.log(JSON.stringify({receivingAccounts:accounts,discovery: 'Pey documents no account-list endpoint; supply a portal account ID if absent. This is not an exhaustive provider account inventory.',multipleBeneficiaryPermission:'not exposed by documented API'}));
}
main().catch(()=>{console.error('Read-only Pey verification failed. Check credentials/account ID/network; no raw provider data or credential logged.');process.exitCode=1;});
