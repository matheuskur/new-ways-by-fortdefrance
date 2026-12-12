import { describe, expect, it } from 'vitest';
import { isValidCpf } from '../../../src/shared/validation/cpf.js';

// Mesmos casos do frontend (`frontend-nextjs/test/customers.test.mjs`).
const validCpfs = ['52998224725', '11144477735', '39053344705', '00000000191'];
const invalidCpfs = [
  '52998224724', // segundo dígito verificador errado
  '52998224715', // primeiro dígito verificador errado
  '11111111111', // sequência repetida
  '00000000000',
  '5299822472', // 10 dígitos
  '529982247250', // 12 dígitos
  '529.982.247-25', // com pontuação
  '',
];

describe('isValidCpf', () => {
  it.each(validCpfs)('aceita %s', (cpf) => expect(isValidCpf(cpf)).toBe(true));
  it.each(invalidCpfs)('recusa "%s"', (cpf) => expect(isValidCpf(cpf)).toBe(false));
});
