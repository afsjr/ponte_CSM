import { db } from '@/db'
import { pessoa, pessoaClassificacao, dadosFuncionario, usuarioUnidade } from '@/db/schema'
import { and, eq } from 'drizzle-orm'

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
  canManagePedagogico: boolean;
  canAccessAee: boolean;
  canManageAee: boolean;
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
  canManagePedagogico: false,
  canAccessAee: false,
  canManageAee: false,
  canAccessFinanceiro: false,
  canAccessRh: false,
  canAccessConfiguracoes: false,
};

const PERMISSIONS_CACHE_TTL_MS = 30_000;
const permissionsCache = new Map<string, { value: UserPermissions; expiresAt: number }>();

function isCacheEnabled() {
  return !process.env.VITEST && process.env.NODE_ENV !== 'test';
}

export function invalidateUserPermissionsCache(userId?: string) {
  if (userId) {
    const prefix = `${userId}:`;
    for (const key of Array.from(permissionsCache.keys())) {
      if (key === userId || key.startsWith(prefix)) {
        permissionsCache.delete(key);
      }
    }
  } else {
    permissionsCache.clear();
  }
}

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

export async function getUserPermissions(
  userId: string,
  _email?: string,
  unidadeId?: string
): Promise<UserPermissions> {
  if (!userId) return DEFAULT_PERMISSIONS;

  const cacheKey = `${userId}:${unidadeId ?? 'default'}`;

  if (isCacheEnabled()) {
    const cached = permissionsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
  }

  const unidadePromise = unidadeId
    ? db
        .select({
          perfilAcesso: usuarioUnidade.perfilAcesso,
          situacao: usuarioUnidade.situacao,
          cargo: usuarioUnidade.cargo,
          departamento: usuarioUnidade.departamento,
        })
        .from(usuarioUnidade)
        .where(
          and(
            eq(usuarioUnidade.pessoaId, userId),
            eq(usuarioUnidade.unidadeId, unidadeId)
          )
        )
    : Promise.resolve(null);

  const [pessoaRows, classificacoes, funcRows, unidadeRows] = await Promise.all([
    db
      .select({ situacao: pessoa.situacao })
      .from(pessoa)
      .where(eq(pessoa.id, userId)),
    db
      .select({ tipo: pessoaClassificacao.tipo })
      .from(pessoaClassificacao)
      .where(eq(pessoaClassificacao.pessoaId, userId)),
    db
      .select({
        perfilAcesso: dadosFuncionario.perfilAcesso,
        cargo: dadosFuncionario.cargo,
        departamento: dadosFuncionario.departamento,
      })
      .from(dadosFuncionario)
      .where(eq(dadosFuncionario.pessoaId, userId)),
    unidadePromise,
  ]);

  const vinculoUnidade = unidadeRows?.[0] ?? null;
  const situacao = vinculoUnidade?.situacao ?? pessoaRows[0]?.situacao ?? null;
  const tipos = classificacoes.map(c => c.tipo);
  const isFuncionario = tipos.includes('funcionario');
  const isAluno = tipos.includes('aluno');
  const isResponsavel = tipos.includes('responsavel');

  let result: UserPermissions;

  // Se a pessoa existe e não está ativa (na unidade ativa ou no global), bloqueia todas as permissões de módulo
  if (situacao && situacao !== 'ativo') {
    result = {
      ...DEFAULT_PERMISSIONS,
      isFuncionario,
      isAluno,
      isResponsavel,
      situacao,
    };
  } else if (!isFuncionario) {
    result = {
      ...DEFAULT_PERMISSIONS,
      isAluno,
      isResponsavel,
      situacao,
    };
  } else {
    const funcData = funcRows[0];
    const perfil: PerfilAcesso | null =
      (vinculoUnidade?.perfilAcesso as PerfilAcesso | null) ??
      (funcData?.perfilAcesso as PerfilAcesso | null) ??
      resolvePerfilLegado(
        vinculoUnidade?.cargo ?? funcData?.cargo,
        vinculoUnidade?.departamento ?? funcData?.departamento
      );

    const isAdmin = perfil === 'admin';
    const canAccessSecretaria = isAdmin || perfil === 'secretaria';
    const canAccessPedagogico = isAdmin || perfil === 'coordenacao' || perfil === 'professor';
    const canManagePedagogico = isAdmin || perfil === 'coordenacao';
    const canAccessAee = isAdmin || perfil === 'coordenacao' || perfil === 'professor' || perfil === 'aee';
    const canManageAee = isAdmin || perfil === 'coordenacao' || perfil === 'aee';
    const canAccessFinanceiro = isAdmin || perfil === 'financeiro';
    const canAccessRh = isAdmin || perfil === 'rh';
    const canAccessCadastros = isAdmin || perfil === 'secretaria' || perfil === 'coordenacao' || perfil === 'rh';

    result = {
      isFuncionario: true,
      isAdmin,
      isAluno,
      isResponsavel,
      situacao,
      perfilAcesso: perfil,
      canAccessCadastros,
      canAccessSecretaria,
      canAccessPedagogico,
      canManagePedagogico,
      canAccessAee,
      canManageAee,
      canAccessFinanceiro,
      canAccessRh,
      canAccessConfiguracoes: isAdmin,
    };
  }

  if (isCacheEnabled()) {
    permissionsCache.set(cacheKey, {
      value: result,
      expiresAt: Date.now() + PERMISSIONS_CACHE_TTL_MS,
    });
  }

  return result;
}
