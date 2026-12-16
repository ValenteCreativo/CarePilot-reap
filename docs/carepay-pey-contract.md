# CarePay / Pey integration contract

Backend owner: Pey integration thread. Routes use existing Next route handlers, signed `cp_agent_session`; mutations require matching Origin + JSON. Never use `cp_uid` as authorization. Responses are no-store. All amounts in this contract are integer MXN centavos.

- `GET /api/care/pay/accounts` → `{accounts: ReceivingAccount[]}` (own accounts only).
- `POST /api/care/pay/accounts` input `{alias,name,clabe,entity:"PERSON"|"BUSINESS",taxId?,ownershipAttested:true}`. Full legal holder name; valid Mexican 18-digit CLABE; optional RFC 13 characters PERSON / 12 BUSINESS. Output `{account: ReceivingAccount}`. Registration does not verify legal ownership; account also needs operator verification before payment use.
- `GET /api/care/pay/accounts/:id` → `{account: ReceivingAccount}` refreshes provider state. `id` is local UUID. `ReceivingAccount={id,providerBankAccountId,alias,last4,codiStatus:"PENDING"|"PROCESSING"|"ACTIVE"|"ERROR",ownershipVerified:boolean}`. No full CLABE/RFC returned/stored.
- `POST /api/care/pay/payments` input **only** `{contributionId: UUID}` → `{payment: Payment}`. Only contribution payer may request; server derives beneficiary/account/amount from approved persisted contribution. Extra fields rejected. Repeated requests reuse same payment. Does not execute a transfer.
- `GET /api/care/pay/payments/:id` → `{payment: Payment}` (payer or beneficiary), refreshes transaction data and reconciles verified provider payments.
- `Payment={id,contributionId,status:"CREATING"|"PENDING"|"PAID"|"EXPIRED"|"REVIEW_REQUIRED",amountMinor,currency:"MXN",providerQrId:string|null,qrString:string|null,qrImage:string|null,expiresAt,transactionId:string|null}`. qrImage is provider base64 PNG (may be null); qrString is actual provider QR payload. No fabricated hosted URL. EXPIRED is local QR expiry; late confirmations still reconciled.
- `POST /api/care/pay/webhook` is provider-only; verifies Standard Webhooks raw-body signature/timestamp, deduplicates events and transactions, independently fetches transactions before reconciliation.
- Errors use existing `{error,message}`: 400 INPUT_INVALID, 401 LOGIN_REQUIRED/SESSION_INVALID, 403 ORIGIN_INVALID, 404 ACCOUNT_NOT_FOUND/CONTRIBUTION_NOT_FOUND/PAYMENT_NOT_FOUND, 409 ACCOUNT_NOT_ACTIVE/ACCOUNT_OWNERSHIP_UNVERIFIED/CONTRIBUTION_NOT_APPROVED/PAYMENT_IN_PROGRESS/PAYMENT_REVIEW_REQUIRED, 429 RATE_LIMIT, 503 PEY_CONFIG_MISSING/PEY_MODEL_NOT_AUTHORIZED/PEY_UNAVAILABLE. Provider errors are sanitized.

## Contribution integration (server only)
Payment adapter reads `carepay_contributions`: UUID id, UUID circle_id, payer_id, beneficiary_id, receiving_account_id; integer amount_minor > 0, currency='MXN', status='APPROVED'|'PAID', paid_at. Expense allocation backend must persist agreed contribution only after authorization, validating memberships and recipient/account ownership. Do not expose arbitrary insertion to client. Payment backend independently checks payer/beneficiary membership and account owner. No client overrides or mutable circle JSON used as trusted payment data. Expense/approval integration is now implemented as described in the integrated API update below. Only authenticated original payers propose expenses; each participant approves their own share.

## Configuration / activation
Server only: `PEY_API_KEY`, `PEY_WEBHOOK_SECRET`, optional `PEY_API_KEY_ID` (extra webhook owner check), `PEY_MULTI_BENEFICIARY_ENABLED=true` after developer verifies Pey account permissions and third-party beneficiary onboarding authorization. Existing DATABASE_URL, CARE_AGENT_SESSION_SECRET, CAREPILOT_APP_ORIGIN apply. No default beneficiary account.

Operator can explicitly link/verify an already authorized account using `scripts/pey-authorize-account.ts` (see implementation notes). New account status can take 5 business days; do not show pending as active. Documentation offers real production test account, not sandbox, and payments are not returned. No live transfer has been authorized.

## Operator runbook

1. `npx tsx --env-file=.env.local scripts/pey-setup.ts` applies additive tables and contribution immutability trigger to existing Neon database. It does not register accounts or call Pey.
2. Confirm with Pey that this account/API key permits the intended participant beneficiary model, then set `PEY_MULTI_BENEFICIARY_ENABLED=true`. API capability alone is not proof of this permission.
3. Verify the holder's legal ownership and explicit authorization outside this API; Pey documents no ownership verification endpoint. Link an already registered account (or approve a new local registration) with `npx tsx --env-file=.env.local scripts/pey-authorize-account.ts USER_UUID PROVIDER_ULID --ownership-and-pey-permissions-verified`. This performs only provider GET and local authorization. It rejects linking an account already owned by another user. Output local account UUID for the approved allocation record. It does not make a pending account active.
4. CarePay allocation backend must persist the approved contribution and use the local receiving account UUID. Use the integrated expense and participant approval routes below. The payment routes cannot accept amounts/beneficiaries or manufacture contributions.
5. In Pey's developer portal, configure this key's single webhook to the application's public `/api/care/pay/webhook` URL and save its signing secret. No deployment was performed.
6. Authorized payer calls POST payments with contributionId, then displays provider qrString / base64 qrImage. The QR requests a real transfer; payer separately approves in their bank app. No transfer is automatically executed by CarePilot.
7. Poll GET payment or receive signed webhook. Both independently fetch provider transaction data before marking paid. No client event can confirm settlement.

## Recovery and limitations

- There is no documented provider idempotency header, QR cancellation, or sandbox. No automatic retry after ambiguous POST. Local REVIEW_REQUIRED or account ERROR without provider ID needs Pey request-log/manual recovery. Never silently re-register or create another QR.
- QR codes can receive multiple payments. One transaction applies to the contribution; further transactions appear in `carepay_payment_transactions` with `disposition='DUPLICATE_PAYMENT'` for operator review. CarePilot does not automatically refund, custody, or net these transfers.
- A payment reserves one QR per contribution. Expired QRs remain expired and can still reconcile delayed confirmations. Reissue requires operator review; no unsafe automatic replacement.
- Raw CLABE/name/RFC are sent to Pey only and are not stored in CarePilot. Store only provider ID, owner, alias, last four and activation/authorization state. Do not put bank data in logs, metadata or client telemetry.
- Tests use explicitly simulated provider responses. `scripts/pey-check-reconciliation.ts` uses temporary isolated rows in the existing database, verifies concurrent duplicate reconciliation and contribution immutability, then removes fixtures. It never calls Pey.

## Actual verification results

- Existing Neon database: additive migration applied successfully using existing .env.local DATABASE_URL.
- TypeScript: `npm run typecheck` passed.
- Test suite: `npm test` passed 21/21, including six Pey safety tests (documented endpoint/beneficiary selection, no retry, amount/CLABE validation, reconciliation matching, signed webhook tampering/timestamp/key checks).
- Targeted ESLint passed for new Pey routes, modules, scripts and tests.
- Actual database concurrency check passed: simultaneous same-transaction replay + a distinct extra payment produce two ledger rows, exactly one APPLIED, one contribution PAID; changing its amount was rejected. Temporary simulated fixtures were deleted.
- No Pey credential, receiving account retrieval, QR creation, webhook delivery or real settlement has been verified. User reports having credentials, but the checked runtime .env.local still lacks all Pey variables.
- No frontend/navigation edits or deployment by the Pey integration. Existing unrelated changes belong to other active work.

Receiving-account registration deduplicates requests using an HMAC fingerprint of owner + CLABE (existing server signing secret), without storing full CLABE. A repeated completed request returns the original account; an in-progress/ambiguous request returns ACCOUNT_REGISTRATION_REVIEW_REQUIRED. Changing the signing secret requires operator recovery for existing ambiguous registrations before retrying.


## Live connectivity update — 2026-12-16

Authentication verified against production: GET /transaction/api-key returned HTTP 200 and zero transactions. Pey has no documented bank-account list or permissions introspection endpoint. The signed-in portal showed one ACTIVE key-linked account, alias Pruebas-en-prod, CLABE ending 5713, holder Ramón Orraca Lascurain (Pey's official real-money test beneficiary). GET /bank-account for its portal ID returned 404 BANK_ACCOUNT_NOT_FOUND: it is not retrievable in the API-registered account scope. Do not interpret this as invalid authentication.

PEY_API_KEY_ID is optional, not part of Bearer authentication or Standard Webhooks signature verification. When present, CarePilot additionally matches event apiKeyId/ownerId. PEY_WEBHOOK_SECRET remains mandatory for inbound notifications. In Pey portal: Desarrollador → the API key's Configuración → enter public HTTPS /api/care/pay/webhook URL → Crear Webhook → copy the displayed signing secret into server PEY_WEBHOOK_SECRET. Each key supports one webhook; preserve any existing consumer. Restart the server after configuration. Without a secret, inbound notifications fail closed; authenticated transaction polling still works.

Read-only provider calls no longer depend on PEY_MULTI_BENEFICIARY_ENABLED. Family contribution creation and receiving-account registration remain gated. Account-specific multi-beneficiary onboarding permission is not exposed by the API and remains unverified; leave this flag false. A dedicated operator-only one-cent demo uses the explicitly approved key-linked recipient; it cannot accept an arbitrary amount and is separate from participant reimbursements. No fallback to the key-linked recipient exists in the family payment path.

Operator commands (server environment, never place API secrets on command line):
- `npx tsx --env-file=.env.local scripts/pey-verify.ts [ACCOUNT_ID]`: read-only authentication + masked known account retrieval.
- `npx tsx --env-file=.env.local scripts/pey-demo.ts prepare ACCOUNT_ID`: API-verified ACTIVE explicit beneficiary plan, GET only.
- Portal-linked accounts inaccessible to GET require explicit portal confirmation: `prepare-linked ACCOUNT_ID LAST4 --portal-active-and-key-connection-verified`. This does not create a request. Recheck portal connection before human approval.
- `create PLAN_ID --human-approved-key-linked-beneficiary-mxn-0.01`: only after human approves that exact recipient and amount. Persistent .attempt file prevents accidental duplicate requests; do not remove it or retry after ambiguous failure.
- `status PLAN_ID`: independently retrieves real transactions, validates amount/currency/QR/method/demo metadata and reports PAID only after provider confirmation. Demo never updates family contributions.

Local demo plans/QRs are stored under ignored .pey-local with restricted permissions, without API credentials. Multi-beneficiary permission cannot be inferred from a successful single-recipient test.

User explicitly approved one production test QR to beneficiary Ramón Orraca Lascurain, account ending 5713. Pey successfully returned QR ID `35903c6fc8` for MXN 0.01 with 600-second expiry on 2026-12-16 at approximately 19:36 UTC. Image was returned by Pey and displayed locally. First independent transaction lookup returned no confirmed transactions (UNCONFIRMED). No transfer executed by CarePilot; no family contribution was marked paid. Local plan ID: c53ff8d2-5d13-44f2-aa4d-0da601d4d28f. Typecheck, targeted lint and 21/21 tests passed after changes. No deployment or credential commit.


## Integrated expense/approval API update

- GET /api/care/pay/overview returns currentUserId, circles[{id,members[{userId,name}]}], own masked accounts, shared expenses with contributions, capabilities{multiBeneficiaryEnabled,webhookConfigured,peyConfigured,qrRegenerationEnabled:false,operatorDemoEnabled}, operatorDemo:null.
- POST /api/care/pay/expenses input {id:stable UUID,circleId,title,amountMinor,currency:"MXN",date?:"YYYY-MM-DD",receivingAccountId?:UUID,shares:[{userId,amountMinor}]}. Signed-in creator is the expense beneficiary/original payer and must belong to the circle and have an explicit share. All shares must be unique existing circle members and sum exactly to the total. The creator may attach only their own receiving account. Recording expenses does not require any bank account or Pey permissions; it creates only PROPOSED obligations. Stable id and hash prevent duplicate/mutated submissions. No money movement occurs.
- GET /api/care/pay/expenses returns {expenses}; overview also returns the same expenses. Expense shape: {id,circleId,title,date,amountMinor,currency,beneficiaryId,ownShareMinor,receivingAccountId:null|UUID,receivingAccount:null|{alias,last4,codiStatus,ownershipVerified},contributions:[{id,payerId,beneficiaryId,amountMinor,status,canPay,blockedReason,payment:null|Payment}]}.
- POST /api/care/pay/contributions/:id/approve input {}. Only the corresponding participant can approve their obligation; both payer and beneficiary must remain circle members. Approval does not initiate a payment or waive account/permission checks.
- POST /api/care/pay/expenses/:id/account input {receivingAccountId}. Original payer only; account must belong to them. Refuses changes after any payment request exists. Resets participant approvals to PROPOSED when account changes.
- Payment creation remains POST /api/care/pay/payments {contributionId}; reads only trusted approved persisted terms, current membership and verified active beneficiary account. Provider state polling/webhooks independently reconcile. No client-side paid flag.
- GET /api/care/pay/operator-demo is read-only and allowlisted by server PEY_DEMO_OPERATOR_USER_IDS (comma-separated user UUIDs) plus PEY_DEMO_PLAN_ID (existing approved plan). Response {demo:{id,providerQrId,amountMinor:1,currency:"MXN",recipientLast4,status:"PENDING"|"PAID"|"EXPIRED",expiresAt,qrString,qrImage,verifiedPaymentCount,operatorOnly:true,testBeneficiaryOnly,canRegenerate:false}}. Uses existing local ignored .pey-local artifacts; it cannot create/renew a QR. These artifacts must exist on the executing host; no deployment/configuration performed. Family endpoints never fall back to this recipient.
- Login/signup now issue the existing signed cp_agent_session after password verification/account creation, in addition to legacy UI cookie. Finance never trusts cp_uid. Existing logged-in users need to log in again. Logout clears both cookies. Same-origin checks and existing rate limits protect mutations/login.

Database integration checks passed for no-account expense recording, concurrent duplicate submission, exact terms, participant-only approval, outsider isolation and blocked payments. Fixtures were deleted; no provider calls occurred. Expired QR renewal remains deliberately disabled because safe reissue needs multi-attempt reconciliation, not replacing the unique payment record.

Integrated validation: 22/22 tests, TypeScript and scoped ESLint passed. Local HTTP test against existing localhost:3000 server passed: normal login issues signed finance session, cp_uid-only/forged sessions return 401, signed overview returns correct identity, cross-origin expense mutation returns 403, non-operator demo returns 403, logout clears both cookies. Temporary users/rate-limit fixtures removed. No new provider QR or transfer created during expense integration.
