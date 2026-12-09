import { text } from 'drizzle-orm/pg-core';

/**
 * Autoria do registro: id do usuário que criou e do último que alterou.
 *
 * Sem chave estrangeira, de propósito: o registro sobrevive à exclusão da conta e
 * não trava exclusões. O valor vem sempre da sessão validada no backend, nunca do
 * corpo da requisição. Nulo apenas em linhas anteriores à coluna e em ações de
 * sistema (seed e linha de comando), que ficam registradas na auditoria.
 *
 * Função, e não objeto compartilhado, para cada tabela receber builders próprios.
 */
export function authorship() {
  return {
    createdBy: text('created_by'),
    updatedBy: text('updated_by'),
  };
}

/** Só a criação, para registros que não são editados (como imagens). */
export function creatorOnly() {
  return { createdBy: text('created_by') };
}
