import { db } from '@/db'
import { pessoa, pessoaClassificacao, dadosFuncionario } from '@/db/schema'
import { eq } from 'drizzle-orm'

export type PerfilAcesso =
  | 'admin'
  | 'secretaria'
  | 'coordenacao'
  | 'professor'
  | 'aee'
  | 'financeiro'
  | 'rh';

export type UserPermissions = {
  isFuncionario: boolean;
  isAdmin: boolean;
  isAluno: boolean;
  isResponsavel: boolean;
  situacao: string | null;
  perfilAcesso: PerfilAcesso | null;
  canAccessCadastros: boolean;
  canAccessSecretaria: boolean;
  canAccessPedagogico: boolean;
  canAccessAee: boolean;
  canAccessFinanceiro: boolean;
  canAccessRh: boolean;
  canAccessConfiguracoes: boolean;
};

const DEFAULT_PERMISSIONS: UserPermissions = {
  isFuncionario: false,
  isAdmin: false,
  isAluno: false,
  isResponsavel: false,
  situacao: null,
  perfilAcesso: null,
  canAccessCadastros: false,
  canAccessSecretaria: false,
  canAccessPedagogico: false,
  canAccessAee: false,
  canAccessFinanceiro: false,
  canAccessRh: false,
  canAccessConfiguracoes: false,
};

function resolvePerfilLegado(cargoRaw?: string | null, departamentoRaw?: string | null): PerfilAcesso | null {
  const cargo = (cargoRaw || '').toLowerCase();
  const departamento = (departamentoRaw || '').toLowerCase();

  // Usa word boundaries (\b) para evitar falsos positivos como "Educação Infantil" -> "ti"
  const isAdmin =
    /\b(dire[çc][aã]o|diretor|diretora|administra[çc][aã]o|administrador|administradora|ti)\b/.test(departamento) ||
    /\b(diretor|diretora|administrador|administradora)\b/.test(cargo);
  if (isAdmin) return 'admin';

  if (/\b(financeiro|tesouraria|contabilidade)\b/.test(departamento) || /\b(financeiro|tesoureiro|contador)\b/.test(cargo)) {
    return 'financeiro';
  }

  if (/\b(rh|recursos humanos)\b/.test(departamento) || /\b(rh|recursos humanos)\b/.test(cargo)) {
    return 'rh';
  }

  if (/\b(secretaria|atendimento)\b/.test(departamento) || /\b(secretari[oa])\b/.test(cargo)) {
    return 'secretaria';
  }

  if (/\b(coordena[çc][aã]o|pedag[oó]gico)\b/.test(departamento) || /\b(coordenador|coordenadora)\b/.test(cargo)) {
    return 'coordenacao';
  }

  if (/\b(professor|professora|docente)\b/.test(cargo)) {
    return 'professor';
  }

  if (/\b(aee|inclus[aã]o)\b/.test(departamento) || /\b(aee|inclus[aã]o)\b/.test(cargo)) {
    return 'aee';
  }

  return null;
}

export async function getUserPermissions(userId: string, _email?: string): Promise<UserPermissions> {
  if (!userId) return DEFAULT_PERMISSIONS;

  const [pessoaRow] = await db
    .select({ situacao: pessoa.situacao })
    .from(pessoa)
    .where(eq(pessoa.id, userId));

  const situacao = pessoaRow?.situacao ?? null;

  const classificacoes = await db
    .select({ tipo: pessoaClassificacao.tipo })
    .from(pessoaClassificacao)
    .where(eq(pessoaClassificacao.pessoaId, userId));

  const tipos = classificacoes.map(c => c.tipo);
  const isFuncionario = tipos.includes('funcionario');
  const isAluno = tipos.includes('aluno');
  const isResponsavel = tipos.includes('responsavel');

  // Se a pessoa existe e não está ativa, bloqueia todas as permissões de módulo
  if (situacao && situacao !== 'ativo') {
    return {
      ...DEFAULT_PERMISSIONS,
      isFuncionario,
      isAluno,
      isResponsavel,
      situacao,
    };
  }

  if (!isFuncionario) {
    return {
      ...DEFAULT_PERMISSIONS,
      isAluno,
      isResponsavel,
      situacao,
    };
  }

  const [funcData] = await db
    .select({
      perfilAcesso: dadosFuncionario.perfilAcesso,
      cargo: dadosFuncionario.cargo,
      departamento: dadosFuncionario.departamento,
    })
    .from(dadosFuncionario)
    .where(eq(dadosFuncionario.pessoaId, userId));

  const perfil: PerfilAcesso | null =
    (funcData?.perfilAcesso as PerfilAcesso | null) ??
    resolvePerfilLegado(funcData?.cargo, funcData?.departamento);

  const isAdmin = perfil === 'admin';
  const canAccessSecretaria = isAdmin || perfil === 'secretaria';
  const canAccessPedagogico = isAdmin || perfil === 'coordenacao' || perfil === 'professor';
  const canAccessAee = isAdmin || perfil === 'coordenacao' || perfil === 'professor' || perfil === 'aee';
  const canAccessFinanceiro = isAdmin || perfil === 'financeiro';
  const canAccessRh = isAdmin || perfil === 'rh';
  const canAccessCadastros = isAdmin || perfil === 'secretaria' || perfil === 'coordenacao' || perfil === 'rh';

  return {
    isFuncionario: true,
    isAdmin,
    isAluno,
    isResponsavel,
    situacao,
    perfilAcesso: perfil,
    canAccessCadastros,
    canAccessSecretaria,
    canAccessPedagogico,
    canAccessAee,
    canAccessFinanceiro,
    canAccessRh,
    canAccessConfiguracoes: isAdmin,
  };
}
