import { describe, expect, it } from 'vitest';
import { isValidCnpj, normalizeCnpj } from '../../../src/shared/validation/cnpj.js';
import { isValidPhone } from '../../../src/shared/validation/brazil.js';

// Mesmos casos do frontend (`frontend-nextjs/test/customers.test.mjs`).
const validCnpjs = [
  '00000000000191', // Banco do Brasil
  '23277143000140',
  '11222333000181',
  '12ABC34501DE35', // exemplo oficial da Receita (alfanumérico)
];
const invalidCnpjs = [
  '00000000000192', // segundo dígito verificador errado
  '00000000000181', // primeiro dígito verificador errado
  '12ABC34501DE36',
  '11111111111111', // sequência repetida
  'AAAAAAAAAAAAAA',
  '12abc34501de35', // minúsculas: normalize antes
  '12ABC34501DEAB', // verificadores com letras
  '0000000000019', // 13 caracteres
  '00.000.000/0001-91', // com pontuação
  '',
];

describe('isValidCnpj', () => {
  it.each(validCnpjs)('aceita %s', (cnpj) => expect(isValidCnpj(cnpj)).toBe(true));
  it.each(invalidCnpjs)('recusa "%s"', (cnpj) => expect(isValidCnpj(cnpj)).toBe(false));
});

describe('normalizeCnpj', () => {
  it('tira a pontuação e passa para maiúsculas', () => {
    expect(normalizeCnpj(' 12.abc.345/01de-35 ')).toBe('12ABC34501DE35');
    expect(isValidCnpj(normalizeCnpj('00.000.000/0001-91'))).toBe(true);
  });
});

describe('isValidPhone', () => {
  it.each(['5121216600', '6134939002', '51996174061'])('aceita %s', (phone) =>
    expect(isValidPhone(phone)).toBe(true),
  );
  it.each(['5191216600', '2021216600', '5181234567', '519961740', '51896174061', ''])(
    'recusa "%s"',
    (phone) => expect(isValidPhone(phone)).toBe(false),
  );
});
