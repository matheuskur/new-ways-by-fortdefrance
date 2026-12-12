-- Endereço no exterior: país informado, com CEP, bairro e UF opcionais.
-- No Brasil (country nulo), as regras de antes continuam valendo.
BEGIN;

ALTER TABLE "customer_addresses"
  ADD COLUMN "country" TEXT,
  ALTER COLUMN "zip_code" DROP NOT NULL,
  ALTER COLUMN "district" DROP NOT NULL,
  ALTER COLUMN "state" DROP NOT NULL,
  DROP CONSTRAINT "customer_addresses_zip_code_check",
  DROP CONSTRAINT "customer_addresses_state_check",
  ADD CONSTRAINT "customer_addresses_location_check" CHECK (
    -- Com IS NOT NULL explícito: numa CHECK, um resultado NULL é aceito.
    (
      "country" IS NULL
      AND "zip_code" IS NOT NULL AND "zip_code" ~ '^\d{8}$'
      AND "state" IS NOT NULL AND "state" ~ '^[A-Z]{2}$'
      AND "district" IS NOT NULL
    )
    OR ("country" IS NOT NULL AND btrim("country") <> '')
  );

COMMIT;
