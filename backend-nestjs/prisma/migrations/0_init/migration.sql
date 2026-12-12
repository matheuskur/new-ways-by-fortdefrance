-- Linha de base do banco: junta as migrações 0_init (banco deixado pelo Drizzle),
-- 1_prisma_native e 2_foreign_address. Gerada com
-- `prisma migrate diff --from-empty --to-schema prisma/schema --script`, mais as
-- CHECK no fim, que o schema do Prisma não expressa (estão comentadas nos modelos).
-- Não usa uuidv7(): os IDs são gerados pelo Prisma Client (@default(uuid(7))).

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('user', 'superuser');

-- CreateEnum
CREATE TYPE "image_status" AS ENUM ('pending', 'ready');

-- CreateEnum
CREATE TYPE "superuser_audit_action" AS ENUM ('organization.create', 'organization.update', 'member.add', 'member.role', 'member.remove', 'superuser.grant', 'superuser.revoke', 'user.delete', 'user.restore');

-- CreateTable
CREATE TABLE "user" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "role" "user_role" NOT NULL DEFAULT 'user',
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" TEXT,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(6) NOT NULL,
    "token" TEXT NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "user_id" TEXT NOT NULL,
    "active_organization_id" TEXT,

    CONSTRAINT "session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "provider_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "access_token" TEXT,
    "refresh_token" TEXT,
    "id_token" TEXT,
    "access_token_expires_at" TIMESTAMP(6),
    "refresh_token_expires_at" TIMESTAMP(6),
    "scope" TEXT,
    "password" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,

    CONSTRAINT "account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expires_at" TIMESTAMP(6) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" UUID NOT NULL,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "search_name" TEXT NOT NULL,
    "cpf" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "birth_date" DATE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" TEXT,
    "updated_by" TEXT,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" TEXT,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_addresses" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "zip_code" TEXT,
    "street" TEXT NOT NULL,
    "number" TEXT,
    "complement" TEXT,
    "district" TEXT,
    "city" TEXT NOT NULL,
    "state" TEXT,
    "country" TEXT,
    "ibge_code" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" TEXT,
    "updated_by" TEXT,

    CONSTRAINT "customer_addresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "logo" TEXT,
    "metadata" TEXT,
    "email" TEXT,
    "address" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" TEXT,
    "updated_by" TEXT,

    CONSTRAINT "organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "created_at" TIMESTAMP(6) NOT NULL,
    "created_by" TEXT,
    "updated_by" TEXT,

    CONSTRAINT "member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitation" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "expires_at" TIMESTAMP(6) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "inviter_id" TEXT NOT NULL,

    CONSTRAINT "invitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "images" (
    "id" UUID NOT NULL,
    "organization_id" TEXT NOT NULL,
    "key_prefix" TEXT NOT NULL,
    "content_type" TEXT,
    "size" INTEGER,
    "status" "image_status" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" TEXT,

    CONSTRAINT "images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_images" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "imported_key" TEXT,
    "content_type" TEXT,
    "size" INTEGER,
    "status" "image_status" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "superuser_audit_log" (
    "id" UUID NOT NULL,
    "actor" TEXT NOT NULL,
    "action" "superuser_audit_action" NOT NULL,
    "organization_id" TEXT,
    "target_user_id" TEXT,
    "details" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "superuser_audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_providers" (
    "id" UUID NOT NULL,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "logo" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" TEXT,
    "updated_by" TEXT,

    CONSTRAINT "tax_providers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_brands" (
    "id" UUID NOT NULL,
    "organization_id" TEXT NOT NULL,
    "provider_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "display_order" SMALLINT NOT NULL DEFAULT 100,
    "logo" TEXT,
    "rates" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" TEXT,
    "updated_by" TEXT,

    CONSTRAINT "tax_brands_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "session_token_key" ON "session"("token");

-- CreateIndex
CREATE INDEX "session_user_id_idx" ON "session"("user_id");

-- CreateIndex
CREATE INDEX "account_user_id_idx" ON "account"("user_id");

-- CreateIndex
CREATE INDEX "verification_identifier_idx" ON "verification"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "customers_organization_id_cpf_key" ON "customers"("organization_id", "cpf") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "customer_addresses_customer_id_key" ON "customer_addresses"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "organization_slug_key" ON "organization"("slug");

-- CreateIndex
CREATE INDEX "member_organization_id_idx" ON "member"("organization_id");

-- CreateIndex
CREATE INDEX "member_user_id_idx" ON "member"("user_id");

-- CreateIndex
CREATE INDEX "invitation_organization_id_idx" ON "invitation"("organization_id");

-- CreateIndex
CREATE INDEX "invitation_email_idx" ON "invitation"("email");

-- CreateIndex
CREATE INDEX "superuser_audit_log_target_user_id_action_created_at_idx" ON "superuser_audit_log"("target_user_id", "action", "created_at");

-- CreateIndex
CREATE INDEX "superuser_audit_log_organization_id_created_at_idx" ON "superuser_audit_log"("organization_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "tax_providers_organization_id_name_key" ON "tax_providers"("organization_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "tax_providers_organization_id_id_key" ON "tax_providers"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "tax_brands_organization_id_id_key" ON "tax_brands"("organization_id", "id");

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_addresses" ADD CONSTRAINT "customer_addresses_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member" ADD CONSTRAINT "member_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member" ADD CONSTRAINT "member_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_inviter_id_fkey" FOREIGN KEY ("inviter_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "images" ADD CONSTRAINT "images_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_images" ADD CONSTRAINT "user_images_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_providers" ADD CONSTRAINT "tax_providers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_brands" ADD CONSTRAINT "tax_brands_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_brands" ADD CONSTRAINT "tax_brands_organization_id_provider_id_fkey" FOREIGN KEY ("organization_id", "provider_id") REFERENCES "tax_providers"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;


-- CHECK (só existem aqui; os modelos as citam em comentários ///)

-- Endereço no Brasil (país nulo): CEP com 8 dígitos, UF e bairro obrigatórios.
-- No exterior: só o país, não vazio. Com IS NOT NULL explícito, porque numa
-- CHECK um resultado NULL é aceito.
ALTER TABLE "customer_addresses" ADD CONSTRAINT "customer_addresses_location_check" CHECK (
  (
    "country" IS NULL
    AND "zip_code" IS NOT NULL AND "zip_code" ~ '^\d{8}$'
    AND "state" IS NOT NULL AND "state" ~ '^[A-Z]{2}$'
    AND "district" IS NOT NULL
  )
  OR ("country" IS NOT NULL AND btrim("country") <> '')
);
-- Número só com dígitos; nulo quando o endereço não tem número (S/N).
ALTER TABLE "customer_addresses" ADD CONSTRAINT "customer_addresses_number_check" CHECK ("number" ~ '^\d+$');

ALTER TABLE "customers" ADD CONSTRAINT "customers_cpf_check" CHECK ("cpf" ~ '^\d{11}$');
-- Celular brasileiro: DDD, 9 e mais 8 dígitos.
ALTER TABLE "customers" ADD CONSTRAINT "customers_phone_check" CHECK ("phone" ~ '^\d{2}9\d{8}$');

-- Imagem pronta tem tipo e tamanho; o tamanho, quando houver, é positivo.
ALTER TABLE "images" ADD CONSTRAINT "images_ready_metadata" CHECK ("status" <> 'ready' OR ("content_type" IS NOT NULL AND "size" IS NOT NULL));
ALTER TABLE "images" ADD CONSTRAINT "images_size_positive" CHECK ("size" > 0);
ALTER TABLE "user_images" ADD CONSTRAINT "user_images_ready_metadata" CHECK ("status" <> 'ready' OR ("content_type" IS NOT NULL AND "size" IS NOT NULL));
ALTER TABLE "user_images" ADD CONSTRAINT "user_images_size_positive" CHECK ("size" > 0);

-- Taxas da bandeira: array JSON com 1 a 32767 itens.
ALTER TABLE "tax_brands" ADD CONSTRAINT "tax_brands_rates_check" CHECK (
  jsonb_typeof("rates") = 'array'
  AND jsonb_array_length("rates") BETWEEN 1 AND 32767
);
