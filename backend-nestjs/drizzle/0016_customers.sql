-- Busca de clientes sem acentos: unaccent(name) ilike unaccent(termo).
CREATE EXTENSION IF NOT EXISTS unaccent;--> statement-breakpoint
CREATE TABLE "customer_addresses" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"customer_id" uuid NOT NULL,
	"zip_code" text NOT NULL,
	"street" text NOT NULL,
	"number" text,
	"complement" text,
	"district" text NOT NULL,
	"city" text NOT NULL,
	"state" text NOT NULL,
	"ibge_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_by" text,
	CONSTRAINT "customer_addresses_customer_id_unique" UNIQUE("customer_id"),
	CONSTRAINT "customer_addresses_zip_code_check" CHECK ("customer_addresses"."zip_code" ~ '^\d{8}$'),
	CONSTRAINT "customer_addresses_number_check" CHECK ("customer_addresses"."number" ~ '^\d+$'),
	CONSTRAINT "customer_addresses_state_check" CHECK ("customer_addresses"."state" ~ '^[A-Z]{2}$')
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"cpf" text NOT NULL,
	"phone" text NOT NULL,
	"email" text,
	"birth_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"updated_by" text,
	"deleted_at" timestamp with time zone,
	"deleted_by" text,
	CONSTRAINT "customers_cpf_check" CHECK ("customers"."cpf" ~ '^\d{11}$'),
	CONSTRAINT "customers_phone_check" CHECK ("customers"."phone" ~ '^\d{2}9\d{8}$')
);
--> statement-breakpoint
ALTER TABLE "customer_addresses" ADD CONSTRAINT "customer_addresses_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "customers_organization_cpf_key" ON "customers" USING btree ("organization_id","cpf") WHERE "customers"."deleted_at" is null;