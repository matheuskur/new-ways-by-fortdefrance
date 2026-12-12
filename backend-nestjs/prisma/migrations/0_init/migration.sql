-- Linha de base do Prisma: o schema exato deixado pelas migrações do Drizzle
-- (0000 a 0016), gerado com pg_dump --schema-only. Em bancos que já estavam
-- nesse estado, esta migração é registrada sem rodar:
--   pnpm exec prisma migrate resolve --applied 0_init

CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;

CREATE TYPE public.image_status AS ENUM (
    'pending',
    'ready'
);

CREATE TABLE public.account (
    id text NOT NULL,
    account_id text NOT NULL,
    provider_id text NOT NULL,
    user_id text NOT NULL,
    access_token text,
    refresh_token text,
    id_token text,
    access_token_expires_at timestamp without time zone,
    refresh_token_expires_at timestamp without time zone,
    scope text,
    password text,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone NOT NULL
);

CREATE TABLE public.customer_addresses (
    id uuid DEFAULT uuidv7() NOT NULL,
    customer_id uuid NOT NULL,
    zip_code text NOT NULL,
    street text NOT NULL,
    number text,
    complement text,
    district text NOT NULL,
    city text NOT NULL,
    state text NOT NULL,
    ibge_code text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by text,
    updated_by text,
    CONSTRAINT customer_addresses_number_check CHECK ((number ~ '^\d+$'::text)),
    CONSTRAINT customer_addresses_state_check CHECK ((state ~ '^[A-Z]{2}$'::text)),
    CONSTRAINT customer_addresses_zip_code_check CHECK ((zip_code ~ '^\d{8}$'::text))
);

CREATE TABLE public.customers (
    id uuid DEFAULT uuidv7() NOT NULL,
    organization_id text NOT NULL,
    name text NOT NULL,
    cpf text NOT NULL,
    phone text NOT NULL,
    email text,
    birth_date date,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by text,
    updated_by text,
    deleted_at timestamp with time zone,
    deleted_by text,
    CONSTRAINT customers_cpf_check CHECK ((cpf ~ '^\d{11}$'::text)),
    CONSTRAINT customers_phone_check CHECK ((phone ~ '^\d{2}9\d{8}$'::text))
);

CREATE TABLE public.images (
    id uuid DEFAULT uuidv7() NOT NULL,
    content_type text,
    size integer,
    status public.image_status DEFAULT 'pending'::public.image_status NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id text NOT NULL,
    key_prefix text NOT NULL,
    key text GENERATED ALWAYS AS (((((('images/'::text || organization_id) || '/'::text) || key_prefix) || '/'::text) || (id)::text)) STORED NOT NULL,
    created_by text,
    CONSTRAINT images_ready_metadata CHECK (((status <> 'ready'::public.image_status) OR ((content_type IS NOT NULL) AND (size IS NOT NULL)))),
    CONSTRAINT images_size_positive CHECK ((size > 0))
);

CREATE TABLE public.invitation (
    id text NOT NULL,
    organization_id text NOT NULL,
    email text NOT NULL,
    role text,
    status text DEFAULT 'pending'::text NOT NULL,
    expires_at timestamp without time zone NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    inviter_id text NOT NULL
);

CREATE TABLE public.member (
    id text NOT NULL,
    organization_id text NOT NULL,
    user_id text NOT NULL,
    role text DEFAULT 'member'::text NOT NULL,
    created_at timestamp without time zone NOT NULL,
    created_by text,
    updated_by text
);

CREATE TABLE public.organization (
    id text NOT NULL,
    name text NOT NULL,
    slug text NOT NULL,
    logo text,
    created_at timestamp without time zone NOT NULL,
    metadata text,
    email text,
    address text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by text,
    updated_by text
);

CREATE TABLE public.session (
    id text NOT NULL,
    expires_at timestamp without time zone NOT NULL,
    token text NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone NOT NULL,
    ip_address text,
    user_agent text,
    user_id text NOT NULL,
    active_organization_id text
);

CREATE TABLE public.superuser_audit_log (
    id uuid DEFAULT uuidv7() NOT NULL,
    actor text NOT NULL,
    action text NOT NULL,
    organization_id text,
    target_user_id text,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.tax_brands (
    id uuid DEFAULT uuidv7() NOT NULL,
    organization_id text NOT NULL,
    provider_id uuid NOT NULL,
    name text NOT NULL,
    channel text NOT NULL,
    display_order smallint DEFAULT 100 NOT NULL,
    logo text,
    rates jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by text,
    updated_by text,
    CONSTRAINT tax_brands_rates_check CHECK (((jsonb_typeof(rates) = 'array'::text) AND ((jsonb_array_length(rates) >= 1) AND (jsonb_array_length(rates) <= 32767))))
);

CREATE TABLE public.tax_providers (
    id uuid DEFAULT uuidv7() NOT NULL,
    organization_id text NOT NULL,
    name text NOT NULL,
    logo text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by text,
    updated_by text
);

CREATE TABLE public."user" (
    id text NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    email_verified boolean DEFAULT false NOT NULL,
    image text,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    role text DEFAULT 'user'::text NOT NULL,
    deleted_at timestamp with time zone,
    deleted_by text,
    CONSTRAINT user_role_check CHECK ((role = ANY (ARRAY['user'::text, 'superuser'::text])))
);

CREATE TABLE public.user_images (
    id uuid DEFAULT uuidv7() NOT NULL,
    user_id text NOT NULL,
    imported_key text,
    key text GENERATED ALWAYS AS (COALESCE(imported_key, ((('user-image/'::text || user_id) || '/'::text) || (id)::text))) STORED NOT NULL,
    content_type text,
    size integer,
    status public.image_status DEFAULT 'pending'::public.image_status NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT user_images_ready_metadata CHECK (((status <> 'ready'::public.image_status) OR ((content_type IS NOT NULL) AND (size IS NOT NULL)))),
    CONSTRAINT user_images_size_positive CHECK ((size > 0))
);

CREATE TABLE public.verification (
    id text NOT NULL,
    identifier text NOT NULL,
    value text NOT NULL,
    expires_at timestamp without time zone NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.account
    ADD CONSTRAINT account_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.customer_addresses
    ADD CONSTRAINT customer_addresses_customer_id_unique UNIQUE (customer_id);

ALTER TABLE ONLY public.customer_addresses
    ADD CONSTRAINT customer_addresses_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.images
    ADD CONSTRAINT images_key_unique UNIQUE (key);

ALTER TABLE ONLY public.images
    ADD CONSTRAINT images_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.invitation
    ADD CONSTRAINT invitation_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.member
    ADD CONSTRAINT member_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.organization
    ADD CONSTRAINT organization_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.organization
    ADD CONSTRAINT organization_slug_unique UNIQUE (slug);

ALTER TABLE ONLY public.session
    ADD CONSTRAINT session_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.session
    ADD CONSTRAINT session_token_unique UNIQUE (token);

ALTER TABLE ONLY public.superuser_audit_log
    ADD CONSTRAINT superuser_audit_log_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tax_brands
    ADD CONSTRAINT tax_brands_organization_id_id_unique UNIQUE (organization_id, id);

ALTER TABLE ONLY public.tax_brands
    ADD CONSTRAINT tax_brands_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tax_providers
    ADD CONSTRAINT tax_providers_organization_id_id_unique UNIQUE (organization_id, id);

ALTER TABLE ONLY public.tax_providers
    ADD CONSTRAINT tax_providers_organization_id_name_unique UNIQUE (organization_id, name);

ALTER TABLE ONLY public.tax_providers
    ADD CONSTRAINT tax_providers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public."user"
    ADD CONSTRAINT user_email_unique UNIQUE (email);

ALTER TABLE ONLY public.user_images
    ADD CONSTRAINT user_images_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public."user"
    ADD CONSTRAINT user_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.verification
    ADD CONSTRAINT verification_pkey PRIMARY KEY (id);

CREATE INDEX "account_userId_idx" ON public.account USING btree (user_id);

CREATE UNIQUE INDEX customers_organization_cpf_key ON public.customers USING btree (organization_id, cpf) WHERE (deleted_at IS NULL);

CREATE INDEX invitation_email_idx ON public.invitation USING btree (email);

CREATE INDEX "invitation_organizationId_idx" ON public.invitation USING btree (organization_id);

CREATE INDEX "member_organizationId_idx" ON public.member USING btree (organization_id);

CREATE INDEX "member_userId_idx" ON public.member USING btree (user_id);

CREATE INDEX "session_userId_idx" ON public.session USING btree (user_id);

CREATE INDEX superuser_audit_log_organization_idx ON public.superuser_audit_log USING btree (organization_id, created_at);

CREATE INDEX superuser_audit_log_target_idx ON public.superuser_audit_log USING btree (target_user_id, action, created_at);

CREATE INDEX verification_identifier_idx ON public.verification USING btree (identifier);

ALTER TABLE ONLY public.account
    ADD CONSTRAINT account_user_id_user_id_fk FOREIGN KEY (user_id) REFERENCES public."user"(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.customer_addresses
    ADD CONSTRAINT customer_addresses_customer_id_customers_id_fk FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_organization_id_organization_id_fk FOREIGN KEY (organization_id) REFERENCES public.organization(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.images
    ADD CONSTRAINT images_organization_id_organization_id_fk FOREIGN KEY (organization_id) REFERENCES public.organization(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.invitation
    ADD CONSTRAINT invitation_inviter_id_user_id_fk FOREIGN KEY (inviter_id) REFERENCES public."user"(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.invitation
    ADD CONSTRAINT invitation_organization_id_organization_id_fk FOREIGN KEY (organization_id) REFERENCES public.organization(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.member
    ADD CONSTRAINT member_organization_id_organization_id_fk FOREIGN KEY (organization_id) REFERENCES public.organization(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.member
    ADD CONSTRAINT member_user_id_user_id_fk FOREIGN KEY (user_id) REFERENCES public."user"(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.session
    ADD CONSTRAINT session_user_id_user_id_fk FOREIGN KEY (user_id) REFERENCES public."user"(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.tax_brands
    ADD CONSTRAINT tax_brands_organization_id_organization_id_fk FOREIGN KEY (organization_id) REFERENCES public.organization(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.tax_brands
    ADD CONSTRAINT tax_brands_organization_id_provider_id_tax_providers_organizati FOREIGN KEY (organization_id, provider_id) REFERENCES public.tax_providers(organization_id, id);

ALTER TABLE ONLY public.tax_brands
    ADD CONSTRAINT tax_brands_provider_id_tax_providers_id_fk FOREIGN KEY (provider_id) REFERENCES public.tax_providers(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tax_providers
    ADD CONSTRAINT tax_providers_organization_id_organization_id_fk FOREIGN KEY (organization_id) REFERENCES public.organization(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.user_images
    ADD CONSTRAINT user_images_user_id_user_id_fk FOREIGN KEY (user_id) REFERENCES public."user"(id) ON DELETE RESTRICT;

