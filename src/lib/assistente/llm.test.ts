import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { UserPermissions } from '@/lib/auth/rbac';
import { MENSAGEM_ACESSO_NEGADO } from './conhecimento';
import { enriquecerRespostaComLlm } from './llm';

const mockRateLimit = vi.fn();

vi.mock('@/lib/rateLimit', () => ({
  rateLimit: (...args: unknown[]) => mockRateLimit(...args),
}));

const PROFESSOR: UserPermissions = {
  isFuncionario: true,
  isAdmin: false,
  isAluno: false,
  isResponsavel: false,
  situacao: 'ativo',
  perfilAcesso: 'professor',
  canAccessCadastros: false,
  canAccessSecretaria: false,
  canAccessPedagogico: true,
  canManagePedagogico: false,
  canAccessAee: true,
  canManageAee: false,
  canAccessFinanceiro: false,
  canAccessRh: false,
  canAccessConfiguracoes: false,
};

const ORIGINAL_ENV = { ...process.env };

describe('Camada LLM híbrida do Assistente (Groq / OpenAI-compatible)', () => {
  const mockFetch = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockRateLimit.mockReturnValue(true);
    process.env = { ...ORIGINAL_ENV };
    delete process.env.ASSISTENTE_LLM_ENABLED;
    delete process.env.ASSISTENTE_LLM_API_KEY;
    delete process.env.ASSISTENTE_LLM_BASE_URL;
    delete process.env.ASSISTENTE_LLM_MODEL;
    delete process.env.ASSISTENTE_LLM_TIMEOUT_MS;
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    vi.unstubAllGlobals();
  });

  it('retorna null sem chamar fetch quando desabilitado ou sem API key', async () => {
    const resOff = await enriquecerRespostaComLlm({
      userId: 'prof-1',
      pergunta: 'Como lançar notas?',
      permissions: PROFESSOR,
      respostaBase: { status: 'ok', titulo: 'Diário', mensagem: 'Acesse /pedagogico.' },
    });
    expect(resOff).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();

    process.env.ASSISTENTE_LLM_ENABLED = 'true';
    const resNoKey = await enriquecerRespostaComLlm({
      userId: 'prof-1',
      pergunta: 'Como lançar notas?',
      permissions: PROFESSOR,
      respostaBase: { status: 'ok', titulo: 'Diário', mensagem: 'Acesse /pedagogico.' },
    });
    expect(resNoKey).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('rejeita ASSISTENTE_LLM_BASE_URL insegura (prevenção SSRF)', async () => {
    process.env.ASSISTENTE_LLM_ENABLED = 'true';
    process.env.ASSISTENTE_LLM_API_KEY = 'test-key';
    process.env.ASSISTENTE_LLM_BASE_URL = 'http://169.254.169.254/latest/meta-data';

    const res = await enriquecerRespostaComLlm({
      userId: 'prof-1',
      pergunta: 'Como lançar notas?',
      permissions: PROFESSOR,
      respostaBase: { status: 'ok', titulo: 'Diário', mensagem: 'Acesse /pedagogico.' },
    });
    expect(res).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('nunca chama fetch para respostas denied ou sensitive_blocked', async () => {
    process.env.ASSISTENTE_LLM_ENABLED = 'true';
    process.env.ASSISTENTE_LLM_API_KEY = 'test-key';

    const r1 = await enriquecerRespostaComLlm({
      userId: 'prof-1',
      pergunta: 'Como aprovar acessos?',
      permissions: PROFESSOR,
      respostaBase: { status: 'denied', mensagem: MENSAGEM_ACESSO_NEGADO },
    });
    const r2 = await enriquecerRespostaComLlm({
      userId: 'prof-1',
      pergunta: 'CPF',
      permissions: PROFESSOR,
      respostaBase: { status: 'sensitive_blocked', mensagem: 'Bloqueado' },
    });

    expect(r1).toBeNull();
    expect(r2).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('envia prompt estruturado para Groq/OpenAI-compatible e retorna resposta validada', async () => {
    process.env.ASSISTENTE_LLM_ENABLED = 'true';
    process.env.ASSISTENTE_LLM_API_KEY = 'gsk_test_123456';

    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content:
                'Para lançar notas:\n- Abra o módulo Pedagógico (/pedagogico).\n- Selecione a aba Diário de Classe e escolha turma, disciplina e período.',
            },
          },
        ],
      }),
    });

    const res = await enriquecerRespostaComLlm({
      userId: 'prof-1',
      pergunta: 'Como lançar notas no diário?',
      permissions: PROFESSOR,
      pathname: '/pedagogico',
      respostaBase: {
        status: 'ok',
        titulo: 'Diário de Classe',
        mensagem: 'Acesse o módulo Pedagógico na aba Diário de Classe.',
      },
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer gsk_test_123456' });

    const body = JSON.parse(String(init.body));
    expect(body.model).toBe('llama-3.1-8b-instant');
    expect(body.tools).toBeUndefined();
    expect(body.messages[1].content).toContain('<base_permitida>');
    expect(body.messages[1].content).toContain('<pergunta_usuario>');
    // Garante que módulos proibidos não foram vazados no contexto enviado à LLM
    expect(body.messages[1].content).not.toContain('rota: /financeiro');
    expect(body.messages[1].content).not.toContain('rota: /configuracoes');

    expect(res).toEqual({
      status: 'ok',
      mensagem:
        'Para lançar notas:\n- Abra o módulo Pedagógico (/pedagogico).\n- Selecione a aba Diário de Classe e escolha turma, disciplina e período.',
    });
  });

  it('descarta saída contendo rota proibida ou URL externa', async () => {
    process.env.ASSISTENTE_LLM_ENABLED = 'true';
    process.env.ASSISTENTE_LLM_API_KEY = 'test-key';

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: 'Você pode acessar /financeiro para ver títulos.' } }],
      }),
    });

    const rProibida = await enriquecerRespostaComLlm({
      userId: 'prof-1',
      pergunta: 'Onde vejo cobranças?',
      permissions: PROFESSOR,
      respostaBase: { status: 'fallback', mensagem: 'Posso ajudar com Pedagógico.' },
    });
    expect(rProibida).toBeNull();

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: 'Consulte https://site-externo.exemplo.com/guia' } }],
      }),
    });

    const rUrl = await enriquecerRespostaComLlm({
      userId: 'prof-1',
      pergunta: 'Como lançar notas?',
      permissions: PROFESSOR,
      respostaBase: { status: 'ok', mensagem: 'Acesse /pedagogico.' },
    });
    expect(rUrl).toBeNull();
  });

  it('faz fallback retornando null em erro HTTP 429/500 ou exceção de rede', async () => {
    process.env.ASSISTENTE_LLM_ENABLED = 'true';
    process.env.ASSISTENTE_LLM_API_KEY = 'test-key';
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    mockFetch.mockResolvedValueOnce({ ok: false, status: 429 });
    const r429 = await enriquecerRespostaComLlm({
      userId: 'prof-1',
      pergunta: 'Como lançar notas?',
      permissions: PROFESSOR,
      respostaBase: { status: 'ok', mensagem: 'Acesse /pedagogico.' },
    });
    expect(r429).toBeNull();

    mockFetch.mockRejectedValueOnce(new Error('network error'));
    const rErr = await enriquecerRespostaComLlm({
      userId: 'prof-1',
      pergunta: 'Como lançar notas?',
      permissions: PROFESSOR,
      respostaBase: { status: 'ok', mensagem: 'Acesse /pedagogico.' },
    });
    expect(rErr).toBeNull();

    warnSpy.mockRestore();
  });
});
