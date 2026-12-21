-- Clientes pessoa jurídica (plano 13a).
-- Ajustada à mão: `cpf` é RENOMEADA para `document` (o Prisma apagaria a
-- coluna), e os clientes existentes viram pessoas físicas.

-- CreateEnum
CREATE TYPE "customer_type" AS ENUM ('person', 'company');

-- As restrições antigas citam `cpf`; são trocadas pelas novas no fim.
ALTER TABLE "customers" DROP CONSTRAINT "customers_cpf_check";
ALTER TABLE "customers" DROP CONSTRAINT "customers_phone_check";
DROP INDEX "customers_organization_id_cpf_key";

-- AlterTable
ALTER TABLE "customers" RENAME COLUMN "cpf" TO "document";
-- O padrão só preenche as linhas existentes; depois o tipo é sempre informado.
ALTER TABLE "customers" ADD COLUMN "type" "customer_type" NOT NULL DEFAULT 'person',
ADD COLUMN     "trade_name" TEXT,
ADD COLUMN     "state_registration" TEXT;
ALTER TABLE "customers" ALTER COLUMN "type" DROP DEFAULT;

-- CreateIndex
CREATE UNIQUE INDEX "customers_organization_id_document_key" ON "customers"("organization_id", "document") WHERE ("deleted_at" IS NULL);


-- CHECK (só existem aqui; o modelo as cita em comentários ///)

-- Pessoa física: CPF com 11 dígitos, celular (DDD, 9 e mais 8 dígitos) e sem
-- os campos de empresa. Pessoa jurídica: CNPJ alfanumérico (12 letras
-- maiúsculas ou dígitos e 2 dígitos verificadores), fixo ou celular com DDD e
-- sem data de nascimento, com a inscrição estadual (ISENTO quando não houver).
ALTER TABLE "customers" ADD CONSTRAINT "customers_type_check" CHECK (
  (
    "type" = 'person'
    AND "document" ~ '^\d{11}$'
    AND "phone" ~ '^\d{2}9\d{8}$'
    AND "trade_name" IS NULL
    AND "state_registration" IS NULL
  )
  OR (
    "type" = 'company'
    AND "document" ~ '^[A-Z0-9]{12}\d{2}$'
    AND "phone" ~ '^\d{10,11}$'
    AND "birth_date" IS NULL
    AND "state_registration" IS NOT NULL
  )
);
-- Inscrição estadual: 2 a 14 dígitos ou ISENTO.
ALTER TABLE "customers" ADD CONSTRAINT "customers_state_registration_check" CHECK ("state_registration" ~ '^(\d{2,14}|ISENTO)$');
