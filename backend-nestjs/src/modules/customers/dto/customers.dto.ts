import { z } from 'zod';
import { isValidCnpj, normalizeCnpj } from '../../../shared/validation/cnpj.js';
import { isValidCpf } from '../../../shared/validation/cpf.js';
import {
  BRAZILIAN_STATES,
  isValidMobilePhone,
  isValidPhone,
  onlyDigits,
} from '../../../shared/validation/brazil.js';

/** Clientes por página na busca. */
export const CUSTOMERS_PAGE_SIZE = 20;

const collapseSpaces = (value: string) => value.trim().replace(/\s+/g, ' ');

/** Texto livre de uma linha: sem espaços repetidos nem nas pontas. */
const line = (max: number) => z.string().trim().min(1).max(max).transform(collapseSpaces);

/** Texto opcional: vazio vira `null`. */
const optionalLine = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => collapseSpaces(value) || null)
    .nullable();

/**
 * Número com máscara (`000.000.000-00`, `(51) 9 9617-4061`, `00000-000`): aceita
 * só dígitos e pontuação, e guarda apenas os dígitos.
 */
const maskedDigits = (message: string) =>
  z
    .string()
    .max(40)
    .regex(/^[\d\s.\-()/]*$/, message)
    .transform(onlyDigits);

/** Data no fuso do Brasil, para "hoje" não avançar à noite, quando já é amanhã em UTC. */
function todayInBrazil() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

type BrazilianState = (typeof BRAZILIAN_STATES)[number];

const isBrazilianState = (value: string | null): value is BrazilianState =>
  (BRAZILIAN_STATES as readonly (string | null)[]).includes(value);

/**
 * Endereço no Brasil (`country` nulo ou ausente), com CEP, bairro e UF
 * obrigatórios, ou no exterior, com país e código postal, bairro e estado
 * opcionais e livres. Um objeto só, e não uma união, para os erros apontarem o
 * campo (`address.zipCode`), e não o endereço inteiro.
 */
export const customerAddressInputSchema = z
  .strictObject({
    /** CEP com ou sem máscara no Brasil; código postal livre no exterior. */
    zipCode: optionalLine(20).default(null),
    street: line(200),
    /** Só dígitos; `null` quando o endereço não tem número ("S/N"). */
    number: z
      .string()
      .trim()
      .regex(/^\d{1,10}$/, 'Informe o número só com dígitos.')
      .nullable(),
    complement: optionalLine(200),
    district: optionalLine(120).default(null),
    city: line(120),
    /** UF no Brasil; estado ou província livre no exterior. */
    state: optionalLine(120).default(null),
    /** País do endereço no exterior; nulo ou ausente no Brasil. */
    country: optionalLine(80).default(null),
  })
  .transform((address, context) => {
    if (address.country) return address;
    const { zipCode, district, state } = address;
    const digits = zipCode && /^[\d\s.-]*$/.test(zipCode) ? onlyDigits(zipCode) : '';
    if (digits.length !== 8)
      context.addIssue({ code: 'custom', path: ['zipCode'], message: 'CEP inválido.' });
    if (!district)
      context.addIssue({ code: 'custom', path: ['district'], message: 'Informe o bairro.' });
    if (!isBrazilianState(state))
      context.addIssue({ code: 'custom', path: ['state'], message: 'UF inválida.' });
    return { ...address, zipCode: digits };
  });

/** Texto em maiúsculas, com acentos e espaços normalizados. */
const upperLine = (max: number) => line(max).transform((value) => value.toLocaleUpperCase('pt-BR'));

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.union([z.literal(''), z.email('E-mail inválido.').max(254)]))
  .transform((value) => value || null)
  .nullable();

/**
 * CNPJ com ou sem máscara (`00.000.000/0001-91`, `12.ABC.345/01DE-35`): guarda
 * só letras maiúsculas e dígitos.
 */
const cnpjSchema = z
  .string()
  .max(40)
  .regex(/^[\dA-Za-z\s./-]*$/, 'CNPJ inválido.')
  .transform(normalizeCnpj)
  .refine(isValidCnpj, 'CNPJ inválido.');

/**
 * Inscrição estadual: dígitos (com ou sem pontuação) ou `ISENTO`. Vazia, nula
 * ou ausente, a empresa é isenta.
 */
const stateRegistrationSchema = z
  .string()
  .trim()
  .max(40)
  .nullish()
  .transform((value, context) => {
    if (!value) return 'ISENTO';
    if (/^isento$/i.test(value)) return 'ISENTO';
    const digits = /^[\d\s./-]+$/.test(value) ? onlyDigits(value) : '';
    if (digits.length < 2 || digits.length > 14) {
      context.addIssue({
        code: 'custom',
        message: 'Informe a inscrição estadual com 2 a 14 dígitos ou ISENTO.',
      });
      return z.NEVER;
    }
    return digits;
  });

/** Pessoa física: CPF, celular e data de nascimento. */
const personInputSchema = z.strictObject({
  type: z.literal('person'),
  /** Gravado em maiúsculas, com acentos, e espaços normalizados. */
  name: upperLine(200).pipe(z.string().min(3, 'Informe o nome completo.')),
  document: maskedDigits('CPF inválido.').refine(isValidCpf, 'CPF inválido.'),
  phone: maskedDigits('Celular inválido.').refine(
    isValidMobilePhone,
    'Informe um celular com DDD e 9 dígitos.',
  ),
  email: emailSchema,
  birthDate: z.iso
    .date('Data de nascimento inválida.')
    .refine(
      (value) => value >= '1900-01-01' && value <= todayInBrazil(),
      'A data de nascimento deve estar entre 1900 e hoje.',
    )
    .nullable(),
  /** `null` remove o endereço. Se vier, vem completo. */
  address: customerAddressInputSchema.nullable(),
});

/** Pessoa jurídica: CNPJ (alfanumérico), razão social, nome fantasia e inscrição estadual. */
const companyInputSchema = z.strictObject({
  type: z.literal('company'),
  /** Razão social, em maiúsculas. */
  name: upperLine(200).pipe(z.string().min(2, 'Informe a razão social.')),
  document: cnpjSchema,
  tradeName: optionalLine(200).transform((value) => value?.toLocaleUpperCase('pt-BR') ?? null),
  stateRegistration: stateRegistrationSchema,
  /** Fixo ou celular, com DDD. */
  phone: maskedDigits('Telefone inválido.').refine(
    isValidPhone,
    'Informe um telefone com DDD: fixo ou celular.',
  ),
  email: emailSchema,
  address: customerAddressInputSchema.nullable(),
});

/** Cliente pessoa física ou jurídica, conforme `type`, que não muda na edição. */
export const customerInputSchema = z.discriminatedUnion('type', [
  personInputSchema,
  companyInputSchema,
]);

export const customerListQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(0).max(100000).default(0),
});

export const customerIdParamsSchema = z.strictObject({ id: z.uuidv7() });

// Autor do registro: nulo em ações de sistema e quando a conta não existe mais.
const authorSchema = z.object({ id: z.string(), name: z.string() }).nullable();

/** Endereço salvo. `country` nulo indica o Brasil, com CEP, bairro e UF preenchidos. */
export const customerAddressSchema = z.object({
  zipCode: z.string().nullable(),
  street: z.string(),
  number: z.string().nullable(),
  complement: z.string().nullable(),
  district: z.string().nullable(),
  city: z.string(),
  state: z.string().nullable(),
  country: z.string().nullable(),
});

export const customerTypeSchema = z.enum(['person', 'company']);

export const customerSummarySchema = z.object({
  id: z.uuidv7(),
  type: customerTypeSchema,
  /** Nome da pessoa ou razão social. */
  name: z.string(),
  /** Nome fantasia (pessoa jurídica); nulo na pessoa física. */
  tradeName: z.string().nullable(),
  /** CPF (11 dígitos) ou CNPJ (12 letras maiúsculas ou dígitos e 2 dígitos). */
  document: z.string().regex(/^(\d{11}|[A-Z0-9]{12}\d{2})$/),
  /** Celular (11 dígitos) ou, na pessoa jurídica, também fixo (10 dígitos). */
  phone: z.string().regex(/^\d{10,11}$/),
  email: z.string().nullable(),
  /** Cidade, UF (ou estado no exterior) e país do endereço, para a tabela; nulos sem endereço. */
  city: z.string().nullable(),
  state: z.string().nullable(),
  country: z.string().nullable(),
});

export const customerListResponseSchema = z.object({
  customers: z.array(customerSummarySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().nonnegative(),
  pageSize: z.number().int().positive(),
});

export const customerResponseSchema = customerSummarySchema
  .omit({ city: true, state: true, country: true })
  .extend({
    /** Inscrição estadual (dígitos ou `ISENTO`); nula na pessoa física. */
    stateRegistration: z.string().nullable(),
    birthDate: z.iso.date().nullable(),
    address: customerAddressSchema.nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    createdBy: authorSchema,
    updatedBy: authorSchema,
  });

export type CustomerInput = z.infer<typeof customerInputSchema>;
export type CustomerAddressInput = z.infer<typeof customerAddressInputSchema>;
export type CustomerListQuery = z.infer<typeof customerListQuerySchema>;
export type CustomerIdParams = z.infer<typeof customerIdParamsSchema>;
export type CustomerResponse = z.infer<typeof customerResponseSchema>;
export type Author = z.infer<typeof authorSchema>;
