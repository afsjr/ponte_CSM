import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

const mockRedirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
const mockRequireUser = vi.fn();
const mockGetUserPermissions = vi.fn();

vi.mock('next/navigation', () => ({
  redirect: (url: string) => mockRedirect(url),
}));

vi.mock('./guards', () => ({
  requireUser: () => mockRequireUser(),
}));

vi.mock('./rbac', () => ({
  getUserPermissions: (...args: unknown[]) => mockGetUserPermissions(...args),
}));

import {
  DASHBOARD_MODULE_PERMISSIONS,
  canAccessDashboardModule,
  canAccessPortalAluno,
  canAccessPortalResponsavel,
  getDefaultHomeForPermissions,
  assertDashboardModuleAccess,
  assertPortalRouteAccess,
} from './route-policy';
import type { UserPermissions } from './rbac';

function makePerms(overrides: Partial<UserPermissions> = {}): UserPermissions {
  return {
    isFuncionario: false,
    isAdmin: false,
    isAluno: false,
    isResponsavel: false,
    situacao: 'ativo',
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
    ...overrides,
  };
}

describe('route-policy (blindagem centralizada de rotas)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ id: 'u-1', email: 'teste@csmeducacao.com' });
  });

  it('professor acessa apenas pedagogico e aee no dashboard', () => {
    const prof = makePerms({
      isFuncionario: true,
      perfilAcesso: 'professor',
      canAccessPedagogico: true,
      canAccessAee: true,
    });

    expect(canAccessDashboardModule(prof, 'pedagogico')).toBe(true);
    expect(canAccessDashboardModule(prof, 'aee')).toBe(true);
    expect(canAccessDashboardModule(prof, 'financeiro')).toBe(false);
    expect(canAccessDashboardModule(prof, 'rh')).toBe(false);
    expect(canAccessDashboardModule(prof, 'secretaria')).toBe(false);
    expect(canAccessDashboardModule(prof, 'cadastros')).toBe(false);
    expect(canAccessDashboardModule(prof, 'configuracoes')).toBe(false);
    expect(canAccessPortalAluno(prof)).toBe(false);
    expect(canAccessPortalResponsavel(prof)).toBe(false);
  });

  it('admin acessa todos os módulos e portais', () => {
    const admin = makePerms({
      isFuncionario: true,
      isAdmin: true,
      perfilAcesso: 'admin',
      canAccessCadastros: true,
      canAccessSecretaria: true,
      canAccessPedagogico: true,
      canManagePedagogico: true,
      canAccessAee: true,
      canManageAee: true,
      canAccessFinanceiro: true,
      canAccessRh: true,
      canAccessConfiguracoes: true,
    });

    for (const key of Object.keys(DASHBOARD_MODULE_PERMISSIONS) as Array<
      keyof typeof DASHBOARD_MODULE_PERMISSIONS
    >) {
      expect(canAccessDashboardModule(admin, key)).toBe(true);
    }
    expect(canAccessPortalAluno(admin)).toBe(true);
    expect(canAccessPortalResponsavel(admin)).toBe(true);
  });

  it('professor inativo é redirecionado para /em-analise', async () => {
    mockGetUserPermissions.mockResolvedValue(
      makePerms({
        isFuncionario: true,
        situacao: 'inativo',
        perfilAcesso: 'professor',
      })
    );

    await expect(assertDashboardModuleAccess('pedagogico')).rejects.toThrow(
      'NEXT_REDIRECT:/em-analise'
    );
  });

  it('usuário suspenso é redirecionado para /acesso-bloqueado', async () => {
    mockGetUserPermissions.mockResolvedValue(
      makePerms({
        isFuncionario: true,
        situacao: 'suspenso',
        perfilAcesso: 'professor',
      })
    );

    await expect(assertDashboardModuleAccess('pedagogico')).rejects.toThrow(
      'NEXT_REDIRECT:/acesso-bloqueado'
    );
  });

  it('professor tentando acessar /financeiro é redirecionado para /acesso-bloqueado', async () => {
    mockGetUserPermissions.mockResolvedValue(
      makePerms({
        isFuncionario: true,
        perfilAcesso: 'professor',
        canAccessPedagogico: true,
        canAccessAee: true,
      })
    );

    await expect(assertDashboardModuleAccess('financeiro')).rejects.toThrow(
      'NEXT_REDIRECT:/acesso-bloqueado'
    );
  });

  it('aluno acessa apenas /aluno e é redirecionado se tentar /responsavel', async () => {
    const aluno = makePerms({ isAluno: true });
    mockGetUserPermissions.mockResolvedValue(aluno);

    expect(canAccessPortalAluno(aluno)).toBe(true);
    expect(canAccessPortalResponsavel(aluno)).toBe(false);
    expect(getDefaultHomeForPermissions(aluno)).toBe('/aluno');

    await expect(assertPortalRouteAccess('responsavel')).rejects.toThrow(
      'NEXT_REDIRECT:/aluno'
    );
  });

  it('responsável acessa apenas /responsavel e é redirecionado se tentar /aluno', async () => {
    const resp = makePerms({ isResponsavel: true });
    mockGetUserPermissions.mockResolvedValue(resp);

    expect(canAccessPortalResponsavel(resp)).toBe(true);
    expect(canAccessPortalAluno(resp)).toBe(false);
    expect(getDefaultHomeForPermissions(resp)).toBe('/responsavel');

    await expect(assertPortalRouteAccess('aluno')).rejects.toThrow(
      'NEXT_REDIRECT:/responsavel'
    );
  });

  it('garante que usuário sem sessão redireciona para /login', async () => {
    mockRequireUser.mockRejectedValue(new Error('Unauthorized'));

    await expect(assertDashboardModuleAccess('secretaria')).rejects.toThrow(
      'NEXT_REDIRECT:/login'
    );
  });
});

describe('cobertura arquitetural de guarda de rotas (anti-esquecimento)', () => {
  const dashboardDir = path.resolve(process.cwd(), 'src/app/(dashboard)');
  const portalDir = path.resolve(process.cwd(), 'src/app/(portal)');

  function hasPageFile(dir: string): boolean {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile() && entry.name === 'page.tsx') return true;
      if (entry.isDirectory() && hasPageFile(path.join(dir, entry.name))) return true;
    }
    return false;
  }

  it('todo módulo em (dashboard) está mapeado em DASHBOARD_MODULE_PERMISSIONS e possui layout.tsx com guarda', () => {
    const dirs = fs
      .readdirSync(dashboardDir, { withFileTypes: true })
      .filter(d => d.isDirectory() && !d.name.startsWith('_') && hasPageFile(path.join(dashboardDir, d.name)))
      .map(d => d.name)
      .sort();

    expect(dirs.length).toBeGreaterThan(0);

    for (const mod of dirs) {
      expect(
        Object.prototype.hasOwnProperty.call(DASHBOARD_MODULE_PERMISSIONS, mod),
        `Módulo "(dashboard)/${mod}" não está registrado em DASHBOARD_MODULE_PERMISSIONS!`
      ).toBe(true);

      const layoutPath = path.join(dashboardDir, mod, 'layout.tsx');
      expect(
        fs.existsSync(layoutPath),
        `Módulo "(dashboard)/${mod}" está sem layout.tsx de guarda!`
      ).toBe(true);

      const content = fs.readFileSync(layoutPath, 'utf-8');
      expect(
        content.includes(`assertDashboardModuleAccess('${mod}')`),
        `layout.tsx de "(dashboard)/${mod}" deve chamar assertDashboardModuleAccess('${mod}')`
      ).toBe(true);
    }
  });

  it('(portal) possui layout base e layouts de guarda em cada portal (aluno, responsavel)', () => {
    const baseLayoutPath = path.join(portalDir, 'layout.tsx');
    expect(fs.existsSync(baseLayoutPath)).toBe(true);
    expect(fs.readFileSync(baseLayoutPath, 'utf-8')).toContain('assertPortalBaseAccess()');

    const portals = fs
      .readdirSync(portalDir, { withFileTypes: true })
      .filter(d => d.isDirectory() && hasPageFile(path.join(portalDir, d.name)))
      .map(d => d.name)
      .sort();

    expect(portals).toEqual(['aluno', 'responsavel']);

    for (const portal of portals) {
      const layoutPath = path.join(portalDir, portal, 'layout.tsx');
      expect(
        fs.existsSync(layoutPath),
        `Portal "(portal)/${portal}" está sem layout.tsx de guarda!`
      ).toBe(true);
      expect(fs.readFileSync(layoutPath, 'utf-8')).toContain(
        `assertPortalRouteAccess('${portal}')`
      );
    }
  });
});
