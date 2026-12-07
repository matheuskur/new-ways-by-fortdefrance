/**
 * Única regra que decide quem é superusuário: papel gravado no banco e e-mail
 * confirmado. Um superusuário com o e-mail pendente não tem acesso.
 */
export function isSuperuser(user: { role?: string | null; emailVerified: boolean }) {
  return user.role === 'superuser' && user.emailVerified;
}
