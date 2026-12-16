// Estados simulados exclusivamente para verificar la interfaz; nunca se llama a Pey.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import PaymentScreen from '../src/components/finance/payment-screen';
import type { Contribution, Expense, Payment } from '../src/components/finance/types';
const expense:Expense={id:'expense-test',circleId:'circle-test',title:'Gasto simulado de prueba',amountMinor:300,currency:'MXN',beneficiaryId:'recipient',ownShareMinor:150,contributions:[]};
const payment:Payment={id:'payment-test',contributionId:'contribution-test',status:'PENDING',amountMinor:150,currency:'MXN',providerQrId:'provider-test',qrImage:null,qrString:null,expiresAt:new Date(Date.now()+600000).toISOString(),transactionId:null};
function render(overrides:Partial<Payment>={},status:Contribution['status']='APPROVED') {return renderToStaticMarkup(createElement(PaymentScreen,{expense,contribution:{id:'contribution-test',payerId:'payer',amountMinor:150,status,payment:{...payment,...overrides}},beneficiary:'Beneficiario de prueba',payer:'Persona de prueba',allowed:false,onBack:()=>{},onVerified:()=>{}}));}
test('Un QR pendiente o vencido nunca se muestra como pago exitoso',()=>{const pending=render();assert.match(pending,/Esperando confirmación del banco/);assert.doesNotMatch(pending,/Aportación recibida/);const expired=render({status:'EXPIRED',expiresAt:new Date(Date.now()-10000).toISOString()});assert.match(expired,/La solicitud venció/);assert.doesNotMatch(expired,/Aportación recibida|Generar nueva solicitud/);});
test('El reloj y el estado sin transacción no pueden confirmar un pago',()=>{assert.doesNotMatch(render({status:'PAID',transactionId:null}),/Aportación recibida/);assert.match(render({status:'PAID',transactionId:'verified-fixture-transaction'}),/Aportación recibida/);});
test('No se representa un QR de otra aportación ni un monto diferente',()=>{const mismatch=render({contributionId:'other-contribution',amountMinor:999});assert.doesNotMatch(mismatch,/QR CoDi emitido/);});
