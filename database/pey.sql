CREATE TABLE IF NOT EXISTS carepay_receiving_accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES users(id),
 provider_bank_account_id text UNIQUE, alias text NOT NULL, last4 text NOT NULL CHECK(last4 ~ '^[0-9]{4}$'),
 codi_status text NOT NULL DEFAULT 'PENDING' CHECK(codi_status IN ('PENDING','PROCESSING','ACTIVE','ERROR')),
 ownership_attested_at timestamptz NOT NULL DEFAULT now(), ownership_verified_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS carepay_accounts_owner_idx ON carepay_receiving_accounts(owner_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS carepay_contributions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), circle_id uuid NOT NULL REFERENCES care_circles(id),
 payer_id uuid NOT NULL REFERENCES users(id), beneficiary_id uuid NOT NULL REFERENCES users(id),
 receiving_account_id uuid NOT NULL REFERENCES carepay_receiving_accounts(id),
 amount_minor integer NOT NULL CHECK(amount_minor > 0), currency text NOT NULL CHECK(currency='MXN'),
 status text NOT NULL DEFAULT 'APPROVED' CHECK(status IN ('APPROVED','PAID')),
 paid_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), CHECK(payer_id <> beneficiary_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS carepay_payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contribution_id uuid NOT NULL UNIQUE REFERENCES carepay_contributions(id),
 receiving_account_id uuid NOT NULL REFERENCES carepay_receiving_accounts(id), provider_bank_account_id text NOT NULL,
 amount_minor integer NOT NULL CHECK(amount_minor>0), currency text NOT NULL CHECK(currency='MXN'),
 status text NOT NULL CHECK(status IN ('CREATING','PENDING','PAID','REVIEW_REQUIRED')),
 provider_qr_id text UNIQUE, qr_string text, qr_image text, transaction_id text UNIQUE,
 expires_at timestamptz NOT NULL, paid_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS carepay_payment_transactions (
 transaction_id text PRIMARY KEY, payment_id uuid NOT NULL REFERENCES carepay_payments(id),
 amount_minor integer NOT NULL, disposition text NOT NULL CHECK(disposition IN ('APPLIED','DUPLICATE_PAYMENT')),
 created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS carepay_webhook_events (
 event_id text PRIMARY KEY, type text NOT NULL, processed_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE OR REPLACE FUNCTION carepay_protect_contribution() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.circle_id,NEW.payer_id,NEW.beneficiary_id,NEW.receiving_account_id,NEW.amount_minor,NEW.currency)
 IS DISTINCT FROM (OLD.circle_id,OLD.payer_id,OLD.beneficiary_id,OLD.receiving_account_id,OLD.amount_minor,OLD.currency)
 AND EXISTS(SELECT 1 FROM carepay_payments WHERE contribution_id=OLD.id) THEN
 RAISE EXCEPTION 'Contribution with a payment is immutable';
 END IF;
 RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS carepay_contribution_immutable ON carepay_contributions;
--> statement-breakpoint
CREATE TRIGGER carepay_contribution_immutable BEFORE UPDATE ON carepay_contributions FOR EACH ROW EXECUTE FUNCTION carepay_protect_contribution();

--> statement-breakpoint
ALTER TABLE carepay_receiving_accounts ADD COLUMN IF NOT EXISTS account_fingerprint text;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS carepay_account_fingerprint_idx ON carepay_receiving_accounts(owner_id,account_fingerprint);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS carepay_expenses (
 id uuid PRIMARY KEY, circle_id uuid NOT NULL REFERENCES care_circles(id), beneficiary_id uuid NOT NULL REFERENCES users(id),
 receiving_account_id uuid NOT NULL REFERENCES carepay_receiving_accounts(id), title text NOT NULL,
 amount_minor integer NOT NULL CHECK(amount_minor>0), own_share_minor integer NOT NULL CHECK(own_share_minor>=0),
 currency text NOT NULL CHECK(currency='MXN'), created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE carepay_contributions ADD COLUMN IF NOT EXISTS expense_id uuid REFERENCES carepay_expenses(id);
--> statement-breakpoint
ALTER TABLE carepay_contributions ADD COLUMN IF NOT EXISTS approved_at timestamptz;
--> statement-breakpoint
ALTER TABLE carepay_contributions DROP CONSTRAINT IF EXISTS carepay_contributions_status_check;
--> statement-breakpoint
ALTER TABLE carepay_contributions ADD CONSTRAINT carepay_contributions_status_check CHECK(status IN ('PROPOSED','APPROVED','PAID'));
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS carepay_expense_payer_idx ON carepay_contributions(expense_id,payer_id);
--> statement-breakpoint
ALTER TABLE carepay_expenses ALTER COLUMN receiving_account_id DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE carepay_contributions ALTER COLUMN receiving_account_id DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE carepay_expenses ADD COLUMN IF NOT EXISTS expense_date text;
--> statement-breakpoint
ALTER TABLE carepay_expenses ADD COLUMN IF NOT EXISTS request_hash text;
