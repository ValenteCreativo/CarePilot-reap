import test from 'node:test';
import assert from 'node:assert/strict';
import { createPeyClient } from '../src/lib/pey/client';
import { paymentInput, registrationInput, toMinorUnits, validClabe } from '../src/lib/pey/validation';

test('CLABE checksum and beneficiary authorization are required', () => {
  assert.equal(validClabe('012180015826225713'), true);
  assert.equal(validClabe('012180015826225714'), false);
  assert.equal(validClabe('01218001582622571'), false);
  const input = {alias:'Personal', name:'Authorized holder', clabe:'012180015826225713', entity:'PERSON', ownershipAttested:true};
  assert.equal(registrationInput.safeParse(input).success, true);
  assert.equal(registrationInput.safeParse({...input, ownershipAttested:false}).success, false);
  assert.equal(registrationInput.safeParse({...input, taxId:'ABCDEFGHIJKL'}).success, false);
  assert.equal(registrationInput.safeParse({...input, taxId:'ABCDEFGHIJKLM'}).success, true);
});

test('payment requests cannot override trusted beneficiary or amount', () => {
  const contributionId = '9d476183-e202-4de9-a423-6ae6ea9a4211';
  assert.equal(paymentInput.safeParse({contributionId}).success, true);
  for (const extra of [{amount:400},{amountMinor:40000},{bankAccountId:'other'},{beneficiaryId:'other'}]) {
    assert.equal(paymentInput.safeParse({contributionId,...extra}).success, false);
  }
});

test('MXN provider values convert to positive integer centavos without fractional rounding', () => {
  assert.equal(toMinorUnits(0.01), 1);
  assert.equal(toMinorUnits(400), 40000);
  assert.equal(toMinorUnits(19.99), 1999);
  for (const amount of [0,-1,NaN,Infinity,0.001,1.999,Number.MAX_SAFE_INTEGER]) {
    assert.throws(() => toMinorUnits(amount));
  }
});

test('Pey client uses documented endpoints, explicit beneficiary and no automatic retry', async () => {
  const oldKey=process.env.PEY_API_KEY, oldEnabled=process.env.PEY_MULTI_BENEFICIARY_ENABLED;
  process.env.PEY_API_KEY='fixture-server-key'; process.env.PEY_MULTI_BENEFICIARY_ENABLED='true';
  try {
    const calls: {url:string; init?:RequestInit}[]=[];
    const fetcher = (async (url, init) => {
      calls.push({url:String(url),init});
      return new Response(JSON.stringify({id:'provider-qr-fixture',qrString:'fixture-qr-payload',qrImage:null}),{status:201});
    }) as typeof fetch;
    const client=createPeyClient(fetcher);
    const result=await client.createQr({amount:400,concept:'Care contribution',expiration:600,numRef:'1234567',generateImage:true,bankAccountId:'authorized-beneficiary',metadata:{contributionId:'server-id'}});
    assert.equal(result.qrString,'fixture-qr-payload');
    assert.equal(calls[0].url,'https://api.pey.mx/codi/qr');
    assert.equal(calls[0].init?.method,'POST');
    assert.equal(JSON.parse(String(calls[0].init?.body)).bankAccountId,'authorized-beneficiary');
    assert.equal((calls[0].init?.headers as Record<string,string>).Authorization,'Bearer fixture-server-key');
    let attempts=0;
    const failing=createPeyClient((async () => {attempts++; throw new Error('timeout');}) as typeof fetch);
    await assert.rejects(failing.createQr({amount:400,concept:'Care contribution',expiration:600,numRef:'1234567',generateImage:true,bankAccountId:'authorized-beneficiary',metadata:{}}));
    assert.equal(attempts,1);
    process.env.PEY_MULTI_BENEFICIARY_ENABLED='false';
    await assert.rejects(client.registerAccount({alias:'Fixture',name:'Fixture',clabe:'012180015826225713',entity:'PERSON'}),{code:'PEY_MODEL_NOT_AUTHORIZED'});
    const readOnly=createPeyClient((async()=>new Response(JSON.stringify({items:[],nextToken:null}))) as typeof fetch);
    assert.deepEqual(await readOnly.listKeyTransactions(),{items:[],nextToken:null});
    assert.equal(calls.length,1);
  } finally {
    if(oldKey===undefined) delete process.env.PEY_API_KEY; else process.env.PEY_API_KEY=oldKey;
    if(oldEnabled===undefined) delete process.env.PEY_MULTI_BENEFICIARY_ENABLED; else process.env.PEY_MULTI_BENEFICIARY_ENABLED=oldEnabled;
  }
});

test('reconciliation rejects mismatched provider resources, beneficiary metadata and unpaid transactions', async () => {
  const { matchesPayment } = await import('../src/lib/pey/service');
  const payment = {id:'local-payment', contribution_id:'trusted-contribution', provider_bank_account_id:'authorized-bank',provider_qr_id:'trusted-qr',amount_minor:40000};
  const transaction = {id:'fixture-transaction', status:'PAID' as const,amount:400,currency:'MXN',paymentMethod:'CODI',payableType:'API_CODI_QR',payableId:'trusted-qr',datePaid:1790000000,metadata:{externalMetadata:{carepilotPaymentId:'local-payment',bankAccountId:'authorized-bank',contributionId:'trusted-contribution'}}};
  assert.equal(matchesPayment(payment,transaction),true);
  for(const change of [{status:'PENDING' as const},{currency:'USD'},{amount:399.99},{amount:400.001},{payableId:'other-qr'},{payableType:'PAYMENT_LINK'},{datePaid:undefined},{metadata:undefined},{metadata:{externalMetadata:{...transaction.metadata.externalMetadata,bankAccountId:'other-bank'}}}]) {
    assert.equal(matchesPayment(payment,{...transaction,...change}),false);
  }
});

test('webhook verification rejects tampering, expired timestamps and foreign API keys', async () => {
  const {Webhook}=await import('standardwebhooks');
  const {verifyWebhook}=await import('../src/lib/pey/webhook');
  const oldSecret=process.env.PEY_WEBHOOK_SECRET,oldId=process.env.PEY_API_KEY_ID;
  const secret='whsec_'+Buffer.from('fixture-only-secret-for-local-tests').toString('base64');
  process.env.PEY_WEBHOOK_SECRET=secret;process.env.PEY_API_KEY_ID='fixture-api-key-id';
  try {
    const payload={type:'codi.qr.payment_received',apiKeyId:'fixture-api-key-id',bankAccountId:'fixture-bank',codiQrId:'fixture-qr',transactionId:'fixture-transaction',amount:400,datePaid:Math.floor(Date.now()/1000)};
    const raw=JSON.stringify(payload),id='fixture-event';
    const signed=(body:string,date:Date)=>new Headers({'webhook-id':id,'webhook-timestamp':String(Math.floor(date.getTime()/1000)),'webhook-signature':new Webhook(secret).sign(id,date,body)});
    const headers=signed(raw,new Date());
    assert.equal(verifyWebhook(raw,headers).type,'codi.qr.payment_received');
    assert.throws(()=>verifyWebhook(raw.replace('400','401'),headers),{code:'WEBHOOK_INVALID'});
    assert.throws(()=>verifyWebhook(raw,signed(raw,new Date(Date.now()-600000))),{code:'WEBHOOK_INVALID'});
    const foreign=JSON.stringify({...payload,apiKeyId:'foreign-key'});
    assert.throws(()=>verifyWebhook(foreign,signed(foreign,new Date())),{code:'WEBHOOK_INVALID'});
    const activated=JSON.stringify({type:'bank.account.updated',bankAccountId:'fixture-bank',ownerType:'API_KEY',ownerId:'fixture-api-key-id',codiStatus:'ACTIVE'});
    assert.equal(verifyWebhook(activated,signed(activated,new Date())).type,'bank.account.updated');
    delete process.env.PEY_API_KEY_ID;
    assert.equal(verifyWebhook(raw,headers).type,'codi.qr.payment_received');
    assert.throws(()=>verifyWebhook(raw.replace('400','401'),headers),{code:'WEBHOOK_INVALID'});
  }finally{
    if(oldSecret===undefined)delete process.env.PEY_WEBHOOK_SECRET;else process.env.PEY_WEBHOOK_SECRET=oldSecret;
    if(oldId===undefined)delete process.env.PEY_API_KEY_ID;else process.env.PEY_API_KEY_ID=oldId;
  }
});

test('expense split rejects duplicate participants, total mismatch and client-paid state', async()=>{
  const {expenseInput}=await import('../src/lib/pey/expenses');
  const a='9d476183-e202-4de9-a423-6ae6ea9a4211',b='9d476183-e202-4de9-a423-6ae6ea9a4212';
  const input={id:a,circleId:b,title:'Consultation',amountMinor:120000,currency:'MXN',shares:[{userId:a,amountMinor:40000},{userId:b,amountMinor:80000}]};
  assert.equal(expenseInput.safeParse(input).success,true);
  assert.equal(expenseInput.safeParse({...input,shares:[{userId:a,amountMinor:40000},{userId:a,amountMinor:80000}]}).success,false);
  assert.equal(expenseInput.safeParse({...input,amountMinor:120001}).success,false);
  assert.equal(expenseInput.safeParse({...input,status:'PAID'}).success,false);
});
