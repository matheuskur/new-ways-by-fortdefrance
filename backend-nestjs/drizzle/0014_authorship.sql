ALTER TABLE "member" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "updated_by" text;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
-- Empresas existentes: a última alteração conhecida é a criação. Autoria antiga fica nula.
UPDATE "organization" SET "updated_at" = "created_at";--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "updated_by" text;--> statement-breakpoint
ALTER TABLE "images" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "tax_brands" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "tax_brands" ADD COLUMN "updated_by" text;--> statement-breakpoint
ALTER TABLE "tax_providers" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "tax_providers" ADD COLUMN "updated_by" text;