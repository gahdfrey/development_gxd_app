CREATE TABLE "capitation_payments" (
	"id" serial PRIMARY KEY NOT NULL,
	"organisation_id" integer NOT NULL,
	"hmo_id" integer NOT NULL,
	"period_month" text NOT NULL,
	"enrollee_count" integer,
	"rate_per_enrollee" integer,
	"amount_received" integer NOT NULL,
	"received_date" text NOT NULL,
	"reference" text,
	"notes" text,
	"created_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "hmo_charges" ADD COLUMN "service_code" text;--> statement-breakpoint
ALTER TABLE "hmos" ADD COLUMN "provider_code" text;--> statement-breakpoint
ALTER TABLE "price_list_items" ADD COLUMN "code" text;--> statement-breakpoint
ALTER TABLE "capitation_payments" ADD CONSTRAINT "capitation_payments_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capitation_payments" ADD CONSTRAINT "capitation_payments_hmo_id_hmos_id_fk" FOREIGN KEY ("hmo_id") REFERENCES "public"."hmos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capitation_payments" ADD CONSTRAINT "capitation_payments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "capitation_payments_org_hmo_month_idx" ON "capitation_payments" USING btree ("organisation_id","hmo_id","period_month");