import { beforeEach, describe, expect, it } from 'vitest';
import { SuperuserRepository } from '../../../src/modules/superuser/superuser.repository.js';
import { prismaError } from '../../prisma-error.js';
import { createPrismaMock } from '../prisma-mock.js';

const audit = { actor: 'root@example.com', action: 'memberRole' as const, organizationId: 'org' };
const serializable = expect.objectContaining({ isolationLevel: 'Serializable' });

/** Vínculo como o repositório o lê: com a situação da conta. */
function membership(id: string, role: string, deleted = false) {
  return { id, userId: `user-${id}`, role, user: { deletedAt: deleted ? new Date() : null } };
}

describe('SuperuserRepository', () => {
  let mock: ReturnType<typeof createPrismaMock>;
  let repository: SuperuserRepository;
  const auditActions = () =>
    mock.prisma.superuserAuditLog.create.mock.calls.map(([args]) => args.data.action);

  beforeEach(() => {
    mock = createPrismaMock();
    repository = new SuperuserRepository(mock.service);
  });

  describe('edição de empresa', () => {
    it('grava o superusuário como autor e audita na mesma transação', async () => {
      mock.prisma.organization.update.mockResolvedValue({ id: 'org', name: 'Nova' });

      await repository.updateOrganization('org', { name: 'Nova' }, 'su-1', {
        ...audit,
        action: 'organizationUpdate',
      });

      expect(mock.prisma.organization.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'org' },
          data: { name: 'Nova', updatedBy: 'su-1' },
        }),
      );
      expect(auditActions()).toEqual(['organizationUpdate']);
      expect(mock.prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('não audita empresa inexistente', async () => {
      mock.prisma.organization.update.mockRejectedValue(prismaError('P2025'));
      await expect(
        repository.updateOrganization('org', { name: 'Nova' }, 'su-1', audit),
      ).resolves.toBeNull();
      expect(auditActions()).toEqual([]);
    });
  });

  describe('cargos e remoção de membros', () => {
    it('recusa rebaixar o último proprietário, numa transação serializável', async () => {
      mock.prisma.member.findMany.mockResolvedValue([
        membership('m1', 'owner'),
        membership('m2', 'member'),
      ]);

      await expect(
        repository.changeMemberRole('org', 'm1', 'admin', 'su-1', audit),
      ).resolves.toEqual({ status: 'last-owner' });
      expect(mock.prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), serializable);
      expect(mock.prisma.member.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { organizationId: 'org' } }),
      );
      expect(mock.prisma.member.update).not.toHaveBeenCalled();
    });

    it('não conta proprietário de conta excluída como outro proprietário', async () => {
      mock.prisma.member.findMany.mockResolvedValue([
        membership('m1', 'owner'),
        membership('m2', 'owner', true),
      ]);
      await expect(repository.removeMember('org', 'm1', audit)).resolves.toEqual({
        status: 'last-owner',
      });
      expect(mock.prisma.member.delete).not.toHaveBeenCalled();
    });

    it('rebaixa um proprietário quando há outro e audita o cargo anterior', async () => {
      mock.prisma.member.findMany.mockResolvedValue([
        membership('m1', 'owner'),
        membership('m2', 'owner'),
      ]);

      const result = await repository.changeMemberRole('org', 'm1', 'admin', 'su-1', audit);

      expect(result).toMatchObject({ status: 'ok', previousRole: 'owner' });
      expect(mock.prisma.member.update).toHaveBeenCalledWith({
        where: { id: 'm1', organizationId: 'org' },
        data: { role: 'admin', updatedBy: 'su-1' },
      });
      expect(mock.prisma.superuserAuditLog.create.mock.calls[0]![0].data).toMatchObject({
        action: 'memberRole',
        targetUserId: 'user-m1',
        details: { previousRole: 'owner', role: 'admin' },
      });
    });

    it('remove membros comuns e restringe a exclusão à empresa', async () => {
      mock.prisma.member.findMany.mockResolvedValue([
        membership('m1', 'owner'),
        membership('m2', 'member'),
      ]);
      await expect(repository.removeMember('org', 'm2', audit)).resolves.toMatchObject({
        status: 'ok',
      });
      expect(mock.prisma.member.delete).toHaveBeenCalledWith({
        where: { id: 'm2', organizationId: 'org' },
      });
    });

    it('informa membro inexistente sem alterar nada', async () => {
      mock.prisma.member.findMany.mockResolvedValue([membership('m1', 'owner')]);
      await expect(repository.removeMember('org', 'x', audit)).resolves.toEqual({
        status: 'not-found',
      });
      expect(mock.prisma.member.delete).not.toHaveBeenCalled();
      expect(auditActions()).toEqual([]);
    });
  });

  describe('papel de superusuário', () => {
    const grant = { actor: 'cli', action: 'superuserRevoke' as const };

    it('recusa revogar o último superusuário ativo, numa transação serializável', async () => {
      mock.prisma.user.findUnique.mockResolvedValue({ role: 'superuser' });
      mock.prisma.user.count.mockResolvedValue(0);

      await expect(repository.setRole('u1', 'user', grant)).resolves.toBe('last-superuser');
      expect(mock.prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), serializable);
      expect(mock.prisma.user.count).toHaveBeenCalledWith({
        where: { role: 'superuser', id: { not: 'u1' }, deletedAt: null },
      });
      expect(mock.prisma.user.update).not.toHaveBeenCalled();
    });

    it('revoga quando há outro superusuário e registra a auditoria', async () => {
      mock.prisma.user.findUnique.mockResolvedValue({ role: 'superuser' });
      mock.prisma.user.count.mockResolvedValue(1);
      await expect(repository.setRole('u1', 'user', grant)).resolves.toBe('ok');
      expect(mock.prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { role: 'user' },
      });
      expect(auditActions()).toEqual(['superuserRevoke']);
    });

    it('não altera nem audita quando o papel já é o pedido', async () => {
      mock.prisma.user.findUnique.mockResolvedValue({ role: 'user' });
      await expect(repository.setRole('u1', 'user', grant)).resolves.toBe('unchanged');
      expect(mock.prisma.user.update).not.toHaveBeenCalled();
      expect(auditActions()).toEqual([]);
    });
  });

  describe('exclusão lógica', () => {
    const actor = { actor: 'root@example.com' };
    /** Vínculo da conta com a empresa e os outros proprietários ativos dela. */
    const ownership = (name: string, otherRoles: string[]) => ({
      role: 'owner',
      organization: { name, members: otherRoles.map((role) => ({ role })) },
    });

    it('recusa a única proprietária ativa de uma empresa, sem alterar nada', async () => {
      mock.prisma.user.findUnique.mockResolvedValue({ role: 'user', deletedAt: null });
      mock.prisma.member.findMany.mockResolvedValue([
        ownership('Matriz', ['member']),
        ownership('Filial', ['owner']),
      ]);

      await expect(repository.softDeleteUser('u1', 'su-1', actor)).resolves.toEqual({
        status: 'sole-owner',
        organizations: ['Matriz'],
      });
      // Só outros proprietários com conta ativa contam.
      expect(
        mock.prisma.member.findMany.mock.calls[0]![0].select.organization.select.members.where,
      ).toEqual({
        userId: { not: 'u1' },
        user: { deletedAt: null },
      });
      expect(mock.prisma.user.update).not.toHaveBeenCalled();
    });

    it('recusa excluir o último superusuário ativo', async () => {
      mock.prisma.user.findUnique.mockResolvedValue({ role: 'superuser', deletedAt: null });
      mock.prisma.member.findMany.mockResolvedValue([]);
      mock.prisma.user.count.mockResolvedValue(0);
      await expect(repository.softDeleteUser('u1', 'su-1', actor)).resolves.toEqual({
        status: 'last-superuser',
      });
      expect(mock.prisma.user.update).not.toHaveBeenCalled();
    });

    it('marca a exclusão, revoga o papel e audita na mesma transação serializável', async () => {
      mock.prisma.user.findUnique.mockResolvedValue({ role: 'superuser', deletedAt: null });
      mock.prisma.member.findMany.mockResolvedValue([]);
      mock.prisma.user.count.mockResolvedValue(1);

      await expect(repository.softDeleteUser('u1', 'su-1', actor)).resolves.toEqual({
        status: 'ok',
        wasSuperuser: true,
      });
      expect(mock.prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), serializable);
      expect(mock.prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { deletedAt: expect.any(Date), deletedBy: 'su-1', role: 'user' },
      });
      expect(auditActions()).toEqual(['superuserRevoke', 'userDelete']);
    });

    it('não exclui duas vezes e só restaura contas excluídas', async () => {
      mock.prisma.user.findUnique.mockResolvedValue({ role: 'user', deletedAt: new Date() });
      await expect(repository.softDeleteUser('u1', 'su-1', actor)).resolves.toEqual({
        status: 'already-deleted',
      });
      mock.prisma.user.findUnique.mockResolvedValue({ deletedAt: null });
      await expect(repository.restoreUser('u1', actor)).resolves.toBe('not-deleted');
      expect(mock.prisma.user.update).not.toHaveBeenCalled();
    });

    it('restaura limpando a marca, sem tocar no papel, e audita', async () => {
      mock.prisma.user.findUnique.mockResolvedValue({ deletedAt: new Date() });
      await expect(repository.restoreUser('u1', actor)).resolves.toBe('ok');
      expect(mock.prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { deletedAt: null, deletedBy: null },
      });
      expect(auditActions()).toEqual(['userRestore']);
    });
  });

  it('busca usuários e empresas por trecho literal, escapando curingas', async () => {
    mock.prisma.organization.findMany.mockResolvedValue([]);
    mock.prisma.user.findMany.mockResolvedValue([]);
    mock.prisma.user.count.mockResolvedValue(0);

    await repository.listOrganizations('50%_off');
    await repository.listUsers('50%_off', 'active', 0, 20);

    const literal = { contains: '50\\%\\_off', mode: 'insensitive' };
    expect(mock.prisma.organization.findMany.mock.calls[0]![0].where).toEqual({
      OR: [{ name: literal }, { slug: literal }],
    });
    expect(mock.prisma.user.findMany.mock.calls[0]![0].where).toEqual({
      OR: [{ name: literal }, { email: literal }],
      deletedAt: null,
    });
  });

  it('expõe dos usuários só os campos permitidos, nunca sessões, contas ou senha', async () => {
    mock.prisma.user.findMany.mockResolvedValue([]);
    mock.prisma.user.count.mockResolvedValue(0);
    await repository.listUsers(undefined, 'all', 0, 20);
    const { select } = mock.prisma.user.findMany.mock.calls[0]![0];
    expect(Object.keys(select).sort()).toEqual(
      ['createdAt', 'deletedAt', 'email', 'emailVerified', 'id', 'members', 'name', 'role'].sort(),
    );
  });
});
