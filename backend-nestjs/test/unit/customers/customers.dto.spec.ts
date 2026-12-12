import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  customerInputSchema,
  customerListQuerySchema,
} from '../../../src/modules/customers/dto/customers.dto.js';

const address = {
  zipCode: '90010-000',
  street: '  Rua   dos Andradas ',
  number: '1234',
  complement: '',
  district: 'Centro Histórico',
  city: 'Porto Alegre',
  state: 'RS',
};
const input = {
  name: '  joão   da silva ',
  cpf: '529.982.247-25',
  phone: '(51) 9 9617-4061',
  email: ' Joao.Silva@Exemplo.COM ',
  birthDate: '1990-05-20',
  address,
};

function issues(data: unknown) {
  const result = customerInputSchema.safeParse(data);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
}

describe('customerInputSchema', () => {
  afterEach(() => vi.useRealTimers());

  it('normaliza nome, documentos, e-mail e endereço antes de gravar', () => {
    expect(customerInputSchema.parse(input)).toEqual({
      name: 'JOÃO DA SILVA',
      cpf: '52998224725',
      phone: '51996174061',
      email: 'joao.silva@exemplo.com',
      birthDate: '1990-05-20',
      address: {
        zipCode: '90010000',
        street: 'Rua dos Andradas',
        number: '1234',
        complement: null,
        district: 'Centro Histórico',
        city: 'Porto Alegre',
        state: 'RS',
        country: null,
      },
    });
  });

  it('exige CEP, bairro e UF no Brasil, mesmo com o país nulo explícito', () => {
    expect(
      issues({
        ...input,
        address: { ...address, country: null, zipCode: null, district: null, state: null },
      }),
    ).toEqual(['address.zipCode', 'address.district', 'address.state']);
    expect(issues({ ...input, address: { ...address, zipCode: '9001O-000' } })).toEqual([
      'address.zipCode',
    ]);
  });

  it('aceita endereço no exterior com país e código postal, bairro e estado livres ou vazios', () => {
    const foreign = {
      street: 'Rua Augusta',
      number: '100',
      complement: null,
      city: ' Lisboa ',
      country: ' Portugal ',
      zipCode: '1100-053',
    };
    expect(customerInputSchema.parse({ ...input, address: foreign }).address).toEqual({
      ...foreign,
      city: 'Lisboa',
      country: 'Portugal',
      district: null,
      state: null,
    });
    expect(
      customerInputSchema.parse({
        ...input,
        address: { ...foreign, zipCode: 'SW1A 1AA', district: 'Baixa', state: 'Lisboa' },
      }).address,
    ).toMatchObject({ zipCode: 'SW1A 1AA', district: 'Baixa', state: 'Lisboa' });
    expect(issues({ ...input, address: { ...foreign, city: '' } })).toEqual(['address.city']);
  });

  it('aceita cliente sem e-mail, data de nascimento e endereço', () => {
    const parsed = customerInputSchema.parse({
      ...input,
      email: '',
      birthDate: null,
      address: null,
    });
    expect(parsed).toMatchObject({ email: null, birthDate: null, address: null });
    expect(customerInputSchema.parse({ ...input, email: null }).email).toBeNull();
  });

  it('aceita endereço sem número ("S/N") só como nulo', () => {
    expect(
      customerInputSchema.parse({ ...input, address: { ...address, number: null } }).address
        ?.number,
    ).toBeNull();
    expect(issues({ ...input, address: { ...address, number: 'S/N' } })).toEqual([
      'address.number',
    ]);
    expect(issues({ ...input, address: { ...address, number: '12A' } })).toEqual([
      'address.number',
    ]);
  });

  it('recusa CPF inválido, repetido ou com letras', () => {
    for (const cpf of ['529.982.247-24', '111.111.111-11', '5299822472', 'abc52998224725'])
      expect(issues({ ...input, cpf })).toEqual(['cpf']);
  });

  it('aceita só celular brasileiro com DDD válido e 9 na frente', () => {
    for (const phone of ['(51) 3333-4444', '(20) 9 9617-4061', '+1 555 123 4567', '519961740'])
      expect(issues({ ...input, phone })).toEqual(['phone']);
  });

  it('recusa e-mail, CEP e UF inválidos e endereço incompleto', () => {
    expect(issues({ ...input, email: 'sem-arroba' })).toEqual(['email']);
    expect(issues({ ...input, address: { ...address, zipCode: '9001-000' } })).toEqual([
      'address.zipCode',
    ]);
    expect(issues({ ...input, address: { ...address, state: 'XX' } })).toEqual(['address.state']);
    expect(issues({ ...input, address: { ...address, street: ' ' } })).toEqual(['address.street']);
    const { city: _city, ...withoutCity } = address;
    expect(issues({ ...input, address: withoutCity })).toEqual(['address.city']);
  });

  it('aceita data de nascimento entre 1900 e hoje no fuso do Brasil', () => {
    // 01h UTC de 11/12 ainda é 10/12 em São Paulo.
    vi.useFakeTimers({ now: new Date('2026-12-11T01:00:00Z'), toFake: ['Date'] });
    expect(issues({ ...input, birthDate: '2026-12-10' })).toEqual([]);
    expect(issues({ ...input, birthDate: '2026-12-11' })).toEqual(['birthDate']);
    expect(issues({ ...input, birthDate: '1899-12-31' })).toEqual(['birthDate']);
    expect(issues({ ...input, birthDate: '1900-01-01' })).toEqual([]);
    expect(issues({ ...input, birthDate: '20/05/1990' })).toEqual(['birthDate']);
  });

  it('recusa nome curto e campos desconhecidos, como a autoria', () => {
    expect(issues({ ...input, name: ' a ' })).toEqual(['name']);
    expect(issues({ ...input, createdBy: 'outro' })).toEqual(['']);
  });
});

describe('customerListQuerySchema', () => {
  it('usa a primeira página por padrão e limita o termo', () => {
    expect(customerListQuerySchema.parse({})).toEqual({ page: 0 });
    expect(customerListQuerySchema.parse({ search: ' joão ', page: '2' })).toEqual({
      search: 'joão',
      page: 2,
    });
    expect(customerListQuerySchema.safeParse({ page: '-1' }).success).toBe(false);
    expect(customerListQuerySchema.safeParse({ search: 'x'.repeat(201) }).success).toBe(false);
  });
});
