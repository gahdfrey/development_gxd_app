CREATE TABLE "payment_tenders" (
	"id" serial PRIMARY KEY NOT NULL,
	"organisation_id" integer NOT NULL,
	"payment_id" integer NOT NULL,
	"channel" text NOT NULL,
	"amount" integer NOT NULL,
	"reference" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payment_tenders" ADD CONSTRAINT "payment_tenders_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_tenders" ADD CONSTRAINT "payment_tenders_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payment_tenders_payment_idx" ON "payment_tenders" USING btree ("payment_id");--> statement-breakpoint
-- Backfill: every existing desk payment was a single channel, so it gets one
-- tender for its full amount. Keeps shiftTotals (which now sums tenders)
-- returning the same expected amounts for historical shifts.
INSERT INTO "payment_tenders" ("organisation_id", "payment_id", "channel", "amount", "reference", "created_at")
SELECT "organisation_id", "id", "channel", "amount", "pos_reference", "created_at"
FROM "payments"
WHERE "method" = 'desk' AND "channel" IS NOT NULL;
