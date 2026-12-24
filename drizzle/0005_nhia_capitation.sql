CREATE TABLE "capitated_services" (
	"id" serial PRIMARY KEY NOT NULL,
	"organisation_id" integer NOT NULL,
	"patient_id" integer NOT NULL,
	"hmo_id" integer NOT NULL,
	"price_list_id" integer NOT NULL,
	"coverage_id" integer,
	"item_type" text NOT NULL,
	"item_id" integer NOT NULL,
	"description" text,
	"policy_number" text,
	"tariff_price" integer NOT NULL,
	"capitated_amount" integer NOT NULL,
	"patient_amount" integer NOT NULL,
	"service_date" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "patient_coverages" ADD COLUMN "programme" text;--> statement-breakpoint
ALTER TABLE "patient_coverages" ADD COLUMN "registered_here" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "patient_coverages" ADD COLUMN "copay_exempt" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "price_list_items" ADD COLUMN "payment_method" text DEFAULT 'fee_for_service' NOT NULL;--> statement-breakpoint
ALTER TABLE "capitated_services" ADD CONSTRAINT "capitated_services_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capitated_services" ADD CONSTRAINT "capitated_services_patient_id_patients_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capitated_services" ADD CONSTRAINT "capitated_services_hmo_id_hmos_id_fk" FOREIGN KEY ("hmo_id") REFERENCES "public"."hmos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capitated_services" ADD CONSTRAINT "capitated_services_price_list_id_price_lists_id_fk" FOREIGN KEY ("price_list_id") REFERENCES "public"."price_lists"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capitated_services" ADD CONSTRAINT "capitated_services_coverage_id_patient_coverages_id_fk" FOREIGN KEY ("coverage_id") REFERENCES "public"."patient_coverages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "capitated_services_item_idx" ON "capitated_services" USING btree ("item_type","item_id");--> statement-breakpoint
CREATE INDEX "capitated_services_org_hmo_date_idx" ON "capitated_services" USING btree ("organisation_id","hmo_id","service_date");--> statement-breakpoint
-- Patients already covered by an NHIA / state scheme payer were stored as "hmo".
UPDATE "patients" p SET "insurance_type" = 'nhia'
FROM "hmos" h
WHERE p."hmo_id" = h."id" AND p."insurance_type" = 'hmo' AND h."payer_type" IN ('nhia', 'state_scheme');
