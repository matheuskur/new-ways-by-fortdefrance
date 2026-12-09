import { renderEmail } from '../../../shared/email/templates/email-layout.js';
import { formatDateTime, formatRoles } from '../../auth/emails/auth-email.templates.js';

function greeting(name: string) {
  const first = name.trim().split(/\s+/)[0];
  return first ? `Olá, ${first}!` : 'Olá!';
}

const unknownChangeNotice =
  'Se você não reconhece esta alteração, fale com o responsável pelo sistema.';

export function memberAddedEmail(data: {
  name: string;
  organizationName: string;
  role: string;
  url: string;
}) {
  const role = formatRoles(data.role);
  return renderEmail({
    subject: `Você foi adicionado a ${data.organizationName} · New Ways`,
    preheader: `Agora você faz parte de ${data.organizationName} como ${role}.`,
    title: 'Acesso a uma empresa',
    description: `Você foi adicionado à equipe de ${data.organizationName}.`,
    greeting: greeting(data.name),
    paragraphs: [
      'A administração do sistema vinculou sua conta a esta empresa. O acesso já está liberado.',
    ],
    sections: [
      {
        title: 'Detalhes do acesso',
        details: [
          { label: 'Empresa', value: data.organizationName },
          { label: 'Cargo', value: role },
          { label: 'Adicionado em', value: formatDateTime(new Date()) },
        ],
      },
    ],
    action: { label: 'Acessar o sistema', url: data.url },
    notice: unknownChangeNotice,
  });
}

export function memberRemovedEmail(data: { name: string; organizationName: string; url: string }) {
  return renderEmail({
    subject: `Seu acesso a ${data.organizationName} foi removido · New Ways`,
    preheader: `Você não faz mais parte de ${data.organizationName}.`,
    title: 'Acesso removido',
    description: `Você não faz mais parte da equipe de ${data.organizationName}.`,
    greeting: greeting(data.name),
    paragraphs: [
      'A administração do sistema removeu sua conta desta empresa. As demais empresas e a sua conta não foram alteradas.',
    ],
    sections: [
      {
        title: 'Detalhes da remoção',
        details: [
          { label: 'Empresa', value: data.organizationName },
          { label: 'Removido em', value: formatDateTime(new Date()) },
        ],
      },
    ],
    action: { label: 'Acessar o sistema', url: data.url },
    notice: unknownChangeNotice,
  });
}

export function memberRoleChangedEmail(data: {
  name: string;
  organizationName: string;
  previousRole: string;
  role: string;
  url: string;
}) {
  const role = formatRoles(data.role);
  return renderEmail({
    subject: `Seu cargo em ${data.organizationName} foi alterado · New Ways`,
    preheader: `Agora você é ${role} em ${data.organizationName}.`,
    title: 'Cargo alterado',
    description: `Seu cargo na equipe de ${data.organizationName} foi atualizado.`,
    greeting: greeting(data.name),
    paragraphs: [
      `A administração do sistema alterou seu cargo para ${role}. As permissões do novo cargo já estão valendo.`,
    ],
    sections: [
      {
        title: 'Detalhes da alteração',
        details: [
          { label: 'Empresa', value: data.organizationName },
          { label: 'Cargo anterior', value: formatRoles(data.previousRole) },
          { label: 'Novo cargo', value: role },
          { label: 'Alterado em', value: formatDateTime(new Date()) },
        ],
      },
    ],
    action: { label: 'Acessar o sistema', url: data.url },
    notice: unknownChangeNotice,
  });
}

const actorLabels: Record<string, string> = {
  cli: 'Linha de comando no servidor',
  seed: 'Seed do banco de dados',
};

export function superuserChangedEmail(data: {
  recipientName: string;
  targetName: string;
  targetEmail: string;
  granted: boolean;
  actor: string;
  url: string;
}) {
  const verb = data.granted ? 'promovido a' : 'removido de';
  return renderEmail({
    subject: `${data.granted ? 'Novo superusuário' : 'Superusuário removido'}: ${data.targetEmail} · New Ways`,
    preheader: `${data.targetName} foi ${verb} superusuário.`,
    title: data.granted ? 'Novo superusuário' : 'Superusuário removido',
    description: `${data.targetName} foi ${verb} superusuário do sistema.`,
    greeting: greeting(data.recipientName),
    paragraphs: [
      'Todos os superusuários recebem este aviso sempre que alguém ganha ou perde o acesso à administração do sistema.',
    ],
    sections: [
      {
        title: 'Detalhes da alteração',
        details: [
          { label: 'Conta', value: `${data.targetName} (${data.targetEmail})` },
          { label: 'Alteração', value: data.granted ? 'Promoção' : 'Rebaixamento' },
          { label: 'Feita por', value: actorLabels[data.actor] ?? data.actor },
          { label: 'Data', value: formatDateTime(new Date()) },
        ],
      },
    ],
    action: { label: 'Ver superusuários', url: data.url },
    notice:
      'Se você não reconhece esta alteração, revogue o acesso na área do superusuário e revise quem tem acesso ao servidor.',
  });
}

export function accountDeletedEmail(data: { name: string; url: string }) {
  return renderEmail({
    subject: 'Sua conta foi desativada · New Ways',
    preheader: 'O acesso à sua conta foi encerrado pela administração do sistema.',
    title: 'Conta desativada',
    description: 'A administração do sistema desativou a sua conta.',
    greeting: greeting(data.name),
    paragraphs: [
      'As sessões abertas foram encerradas e não é possível entrar com esta conta. Os seus dados foram mantidos, e a conta pode ser restaurada pela administração.',
    ],
    sections: [
      {
        title: 'Detalhes',
        details: [{ label: 'Desativada em', value: formatDateTime(new Date()) }],
      },
    ],
    action: { label: 'Ir para o New Ways', url: data.url },
    notice: unknownChangeNotice,
  });
}

export function accountRestoredEmail(data: { name: string; url: string }) {
  return renderEmail({
    subject: 'Sua conta foi restaurada · New Ways',
    preheader: 'Você já pode entrar novamente no sistema.',
    title: 'Conta restaurada',
    description: 'A administração do sistema restaurou a sua conta.',
    greeting: greeting(data.name),
    paragraphs: [
      'Você já pode entrar com o seu e-mail e a sua senha. As empresas a que você tinha acesso continuam vinculadas.',
    ],
    sections: [
      {
        title: 'Detalhes',
        details: [{ label: 'Restaurada em', value: formatDateTime(new Date()) }],
      },
    ],
    action: { label: 'Entrar no sistema', url: data.url },
    notice: unknownChangeNotice,
  });
}
