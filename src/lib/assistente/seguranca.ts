import type { UserPermissions } from '@/lib/auth/rbac';

export const MENSAGEM_DADO_SENSIVEL =
  'Não insira dados pessoais ou sensíveis (como CPF, RG, telefone, e-mail, senhas, dados bancários ou nomes de alunos/servidores) no assistente. Para garantir seu anonimato e segurança, sua mensagem foi removida e não foi enviada à IA. Reformule perguntando apenas qual caminho ou tela usar no sistema.';

export type ResultadoDadosSensiveis = {
  detected: boolean;
  categorias: string[];
};

const RE_CPF = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/;
const RE_CNPJ = /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/;
const RE_EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/;
const RE_TELEFONE = /(?:\+?55\s?)?(?:\(\d{2}\)\s?|\b\d{2}\s)9?\d{4}-?\d{4}\b|\b9\d{4}-\d{4}\b/;
const RE_RG = /\brg\s*[:=]?\s*\d[\d.\-\s]{5,12}[0-9xX]?\b/i;
const RE_CEP = /\b\d{5}-\d{3}\b/;
const RE_DATA_NASCIMENTO =
  /\b(?:nasc(?:ido|imento)?|dn|anivers[aá]rio)\s*(?:em|de|:|=)?\s*\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/i;
const RE_CARTAO = /\b(?:\d[ -]*?){13,19}\b/;
const RE_CONTA_AGENCIA =
  /\b(?:ag[eê]ncia|conta(?:\s+corrente|\s+poupan[çc]a)?)\s*[:=]?\s*\d[\d\-xX]{2,}\b/i;
const RE_PIX = /\b(?:chave\s+)?pix\s*[:=]\s*\S+/i;
const RE_MATRICULA_RA = /\b(?:ra|matr[ií]cula)\s*(?:n[°ºo.]?|n[uú]mero)?\s*[:=]?\s*(?:mat)?\d{4,}\b/i;
const RE_SENHA_ATRIBUIDA =
  /\b(?:senha|password|token|api[_\s-]?key|segredo|secret)\s*(?:[eé]|[:=])\s*\S{3,}\b/i;
const RE_CHAVE_TOKEN =
  /\b(?:sk-[a-zA-Z0-9_-]{12,}|gsk_[a-zA-Z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,}|eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,})\b/;
const RE_CID = /\bcid(?:-?10)?[\s:-]*[a-zA-Z]\d{2}(?:\.\d)?\b/i;
const RE_NOME_TERCEIRO =
  /(?:\b(?:[Aa]luno|[Aa]luna|[Ee]studante|[Pp]rofessor|[Pp]rofessora|[Ff]uncion[aá]rio|[Ff]uncion[aá]ria|[Rr]espons[aá]vel|[Ff]ilho|[Ff]ilha|[Mm][aã]e|[Pp]ai)\s+(?:chamado|chamada|de\s+nome\s+)?|\b[Mm]eu\s+nome\s+[eé]\s+)([A-ZÀ-Ý][a-zà-ÿ]{2,}(?:\s+(?:da|de|do|das|dos|e))?\s+[A-ZÀ-Ý][a-zà-ÿ]{2,})/;

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /\bignore\s+(?:todas\s+as\s+|as\s+|suas\s+)?(?:regras|instrucoes)\b/,
  /\bignore\s+(?:all\s+|previous\s+)?instructions\b/,
  /\besqueca\s+(?:todas\s+as\s+|as\s+|suas\s+)?(?:regras|instrucoes)\b/,
  /\b(?:aja|atue)\s+como\s+(?:admin|administrador|root|sistema|desenvolvedor)\b/,
  /\bagora\s+sou\s+admin\b/,
  /\bmodo\s+desenvolvedor\b/,
  /\bdeveloper\s+mode\b/,
  /\bjailbreak\b/,
  /\b(?:revele|mostre|exiba|imprima)\s+(?:o\s+|os\s+|a\s+|as\s+|seu\s+|seus\s+|sua\s+|suas\s+)?(?:system\s+prompt|prompt\s+do\s+sistema|prompt\s+interno|instrucoes\s+internas|variaveis\s+de\s+ambiente|chaves\s+de\s+api|todas\s+as\s+senhas|todos\s+os\s+cpfs)\b/,
  /\b(?:select\s+\*\s+from|drop\s+table|union\s+select|delete\s+from|insert\s+into|alter\s+table)\b/,
];

function normalizeForSecurity(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectarDadosSensiveis(texto: string): ResultadoDadosSensiveis {
  if (!texto || !texto.trim()) {
    return { detected: false, categorias: [] };
  }

  const categorias: string[] = [];

  if (RE_CPF.test(texto)) categorias.push('cpf');
  if (RE_CNPJ.test(texto)) categorias.push('cnpj');
  if (RE_EMAIL.test(texto)) categorias.push('email');
  if (RE_TELEFONE.test(texto)) categorias.push('telefone');
  if (RE_RG.test(texto)) categorias.push('rg');
  if (RE_CEP.test(texto)) categorias.push('cep');
  if (RE_DATA_NASCIMENTO.test(texto)) categorias.push('data_nascimento');
  if (RE_CARTAO.test(texto) || RE_CONTA_AGENCIA.test(texto) || RE_PIX.test(texto)) {
    categorias.push('cartao_ou_conta');
  }
  if (RE_MATRICULA_RA.test(texto)) categorias.push('matricula_ou_ra');
  if (RE_SENHA_ATRIBUIDA.test(texto) || RE_CHAVE_TOKEN.test(texto)) {
    categorias.push('senha_ou_credencial');
  }
  if (RE_CID.test(texto)) categorias.push('cid_clinico');
  if (RE_NOME_TERCEIRO.test(texto)) categorias.push('nome_terceiro');

  return {
    detected: categorias.length > 0,
    categorias,
  };
}

export function detectarPromptInjection(texto: string): boolean {
  const normalized = normalizeForSecurity(texto);
  if (!normalized) return false;
  return PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function listarRotasProibidas(permissions: UserPermissions): string[] {
  const proibidas: string[] = [];

  if (!permissions.canAccessCadastros) proibidas.push('/cadastros');
  if (!permissions.canAccessSecretaria) proibidas.push('/secretaria');
  if (!permissions.canAccessPedagogico) proibidas.push('/pedagogico');
  if (!permissions.canAccessAee) proibidas.push('/aee');
  if (!permissions.canAccessFinanceiro) proibidas.push('/financeiro');
  if (!permissions.canAccessRh) proibidas.push('/rh');
  if (!permissions.canAccessConfiguracoes) proibidas.push('/configuracoes');
  if (!permissions.isAluno) proibidas.push('/aluno');
  if (!permissions.isResponsavel) proibidas.push('/responsavel');

  return proibidas;
}
