import { neon } from '@neondatabase/serverless';
import { readFile } from 'node:fs/promises';
async function main(){
  if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL missing');
  const sql=neon(process.env.DATABASE_URL);
  const statements=(await readFile('database/pey.sql','utf8')).split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean);
  await sql.transaction(statements.map(statement=>sql.query(statement)));
  console.log('Pey additive tables ready.');
}
main().catch(()=>{console.error('Pey database setup failed; inspect configuration and table prerequisites.');process.exitCode=1;});
