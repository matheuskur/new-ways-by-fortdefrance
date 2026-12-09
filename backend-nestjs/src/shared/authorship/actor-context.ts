import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Autor das ações de sistema do Better Auth.
 *
 * Chamadas sem sessão (como `createOrganization` com `userId` e `addMember`)
 * entregam aos hooks o proprietário ou o membro, não quem agiu. Quem chama
 * informa o autor com `runAsActor`, e os hooks o leem com `currentActor`.
 * O valor vale só dentro da função passada, inclusive nas continuações
 * assíncronas, e não vaza para outras requisições.
 */
const storage = new AsyncLocalStorage<string>();

export function runAsActor<T>(actorId: string, operation: () => Promise<T>): Promise<T> {
  return storage.run(actorId, operation);
}

export function currentActor(): string | undefined {
  return storage.getStore();
}
