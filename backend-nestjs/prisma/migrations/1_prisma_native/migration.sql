-- Ajustes do schema para o modelo do Prisma (plano 12, etapa 5).
-- Gerada com `prisma migrate diff` e revisada à mão: as conversões de tipo usam
-- USING em vez de DROP/ADD COLUMN, para preservar os dados. O Prisma não envolve a
-- migração numa transação: BEGIN/COMMIT garantem que ela aplica inteira ou nada.

BEGIN;

-- Papel global: texto com CHECK -> enum.
ALTER TABLE "user" DROP CONSTRAINT "user_role_check";
CREATE TYPE "user_role" AS ENUM ('user', 'superuser');
ALTER TABLE "user"
  ALTER COLUMN "role" DROP DEFAULT,
  ALTER COLUMN "role" TYPE "user_role" USING "role"::"user_role",
  ALTER COLUMN "role" SET DEFAULT 'user';

-- Ações da auditoria: texto -> enum (o índice que inclui a coluna é mantido).
CREATE TYPE "superuser_audit_action" AS ENUM ('organization.create', 'organization.update', 'member.add', 'member.role', 'member.remove', 'superuser.grant', 'superuser.revoke', 'user.delete', 'user.restore');
ALTER TABLE "superuser_audit_log"
  ALTER COLUMN "action" TYPE "superuser_audit_action" USING "action"::"superuser_audit_action";

-- IDs: o UUIDv7 passa a ser gerado pelo Prisma Client (@default(uuid(7))).
-- Depois desta migração, nenhum objeto do banco usa uuidv7() (PostgreSQL 18).
ALTER TABLE "customer_addresses" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "customers" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "images" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "superuser_audit_log" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "tax_brands" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "tax_providers" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "user_images" ALTER COLUMN "id" DROP DEFAULT;

-- Chaves das imagens: deixam de ser colunas calculadas e passam a ser
-- calculadas pela aplicação (src/shared/storage/image-keys.ts).
ALTER TABLE "images" DROP CONSTRAINT "images_key_unique";
ALTER TABLE "images" DROP COLUMN "key";
ALTER TABLE "user_images" DROP COLUMN "key";

-- Busca de clientes sem acentos: coluna mantida pela aplicação no lugar de
-- unaccent() nas consultas. O preenchimento inicial usa a extensão uma última vez.
ALTER TABLE "customers" ADD COLUMN "search_name" TEXT;
UPDATE "customers" SET "search_name" = lower(unaccent("name"));
ALTER TABLE "customers" ALTER COLUMN "search_name" SET NOT NULL;
DROP EXTENSION unaccent;

-- Chaves estrangeiras com os nomes e o ON UPDATE padrão do Prisma. A FK simples
-- de tax_brands.provider_id sai: a composta (empresa + provedor) já a cobre.
ALTER TABLE "account" DROP CONSTRAINT "account_user_id_user_id_fk";
ALTER TABLE "customer_addresses" DROP CONSTRAINT "customer_addresses_customer_id_customers_id_fk";
ALTER TABLE "customers" DROP CONSTRAINT "customers_organization_id_organization_id_fk";
ALTER TABLE "images" DROP CONSTRAINT "images_organization_id_organization_id_fk";
ALTER TABLE "invitation" DROP CONSTRAINT "invitation_inviter_id_user_id_fk";
ALTER TABLE "invitation" DROP CONSTRAINT "invitation_organization_id_organization_id_fk";
ALTER TABLE "member" DROP CONSTRAINT "member_organization_id_organization_id_fk";
ALTER TABLE "member" DROP CONSTRAINT "member_user_id_user_id_fk";
ALTER TABLE "session" DROP CONSTRAINT "session_user_id_user_id_fk";
ALTER TABLE "tax_brands" DROP CONSTRAINT "tax_brands_organization_id_organization_id_fk";
ALTER TABLE "tax_brands" DROP CONSTRAINT "tax_brands_organization_id_provider_id_tax_providers_organizati";
ALTER TABLE "tax_brands" DROP CONSTRAINT "tax_brands_provider_id_tax_providers_id_fk";
ALTER TABLE "tax_providers" DROP CONSTRAINT "tax_providers_organization_id_organization_id_fk";
ALTER TABLE "user_images" DROP CONSTRAINT "user_images_user_id_user_id_fk";

ALTER TABLE "session" ADD CONSTRAINT "session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "customers" ADD CONSTRAINT "customers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "customer_addresses" ADD CONSTRAINT "customer_addresses_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "member" ADD CONSTRAINT "member_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "member" ADD CONSTRAINT "member_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_inviter_id_fkey" FOREIGN KEY ("inviter_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "images" ADD CONSTRAINT "images_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "user_images" ADD CONSTRAINT "user_images_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tax_providers" ADD CONSTRAINT "tax_providers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tax_brands" ADD CONSTRAINT "tax_brands_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tax_brands" ADD CONSTRAINT "tax_brands_organization_id_provider_id_fkey" FOREIGN KEY ("organization_id", "provider_id") REFERENCES "tax_providers"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- Índices com os nomes padrão do Prisma.
ALTER INDEX "account_userId_idx" RENAME TO "account_user_id_idx";
ALTER INDEX "customer_addresses_customer_id_unique" RENAME TO "customer_addresses_customer_id_key";
ALTER INDEX "customers_organization_cpf_key" RENAME TO "customers_organization_id_cpf_key";
ALTER INDEX "invitation_organizationId_idx" RENAME TO "invitation_organization_id_idx";
ALTER INDEX "member_organizationId_idx" RENAME TO "member_organization_id_idx";
ALTER INDEX "member_userId_idx" RENAME TO "member_user_id_idx";
ALTER INDEX "organization_slug_unique" RENAME TO "organization_slug_key";
ALTER INDEX "session_token_unique" RENAME TO "session_token_key";
ALTER INDEX "session_userId_idx" RENAME TO "session_user_id_idx";
ALTER INDEX "superuser_audit_log_organization_idx" RENAME TO "superuser_audit_log_organization_id_created_at_idx";
ALTER INDEX "superuser_audit_log_target_idx" RENAME TO "superuser_audit_log_target_user_id_action_created_at_idx";
ALTER INDEX "tax_brands_organization_id_id_unique" RENAME TO "tax_brands_organization_id_id_key";
ALTER INDEX "tax_providers_organization_id_id_unique" RENAME TO "tax_providers_organization_id_id_key";
ALTER INDEX "tax_providers_organization_id_name_unique" RENAME TO "tax_providers_organization_id_name_key";
ALTER INDEX "user_email_unique" RENAME TO "user_email_key";

COMMIT;
