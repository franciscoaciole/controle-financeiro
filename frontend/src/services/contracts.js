// Contrato da API compartilhado com o backend (shared/contracts.mjs).
// - checkInput: confere o que vai ser enviado com a MESMA regra do servidor.
//   Erro aparece na hora, sem esperar a rede (no 4G isso pesa), e com a mesma frase.
// - checkResponse: confere o que chegou. Em desenvolvimento, resposta fora do
//   contrato quebra na hora (pra ninguém deixar passar). Em produção só registra
//   no console e segue: um campo a mais ou a menos não deve derrubar o app de quem usa.
import { array, enum as zEnum, looseObject, NEVER, number, object, string, union, unknown } from 'zod';
import { buildContracts, firstError } from '../../../shared/contracts.mjs';

// Passa só as funções usadas (e não o `z` inteiro): assim o bundle fica sem as
// traduções de erro e o resto do zod que o app não usa.
export const contracts = buildContracts({
  array, enum: zEnum, looseObject, NEVER, number, object, string, union, unknown,
});

// Mesmo formato de erro do axios, pra as telas mostrarem a frase sem mudar nada
export class ContractError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ContractError';
    this.response = { status: 400, data: { error: message } };
  }
}

export function checkInput(schema, data) {
  const result = schema.safeParse(data ?? {});
  if (!result.success) throw new ContractError(firstError(result));
  return data;
}

const strict = Boolean(import.meta.env?.DEV);

export function checkResponse(schema, data, label) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const detail = result.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join('.') || '(raiz)'}: ${i.message}`)
      .join('; ');
    const message = `Resposta de ${label} fora do contrato: ${detail}`;
    if (strict) throw new Error(message);
    console.error(message);
  }
  return data;
}
