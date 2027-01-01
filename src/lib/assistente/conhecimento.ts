import type { UserPermissions } from '@/lib/auth/rbac';

export const MENSAGEM_ACESSO_NEGADO = 'ACESSO NEGADO A ESSE PERFIL DE USUÁRIO';

export type AssistenteResposta = {
  status: 'ok' | 'denied' | 'fallback' | 'sensitive_blocked';
  titulo?: string;
  mensagem: string;
  atalho?: { href: string; label: string };
  anonimizarPergunta?: boolean;
  fonte?: 'local' | 'llm';
};

export type AssistenteSugestao = {
  id: string;
  pergunta: string;
};

export type PerfilConsultaIntent =
  | 'meus_dados'
  | 'minhas_turmas'
  | 'meus_horarios'
  | 'minhas_turmas_e_horarios'
  | 'meus_dados_funcionais'
  | 'minha_vida_academica'
  | 'meus_dependentes';

type AtalhoConfig = { href: string; label: string };

type HelpTopic = {
  id: string;
  titulo: string;
  mensagem: string;
  atalho: AtalhoConfig | ((permissions: UserPermissions) => AtalhoConfig | undefined);
  requiredPermission: (permissions: UserPermissions) => boolean;
  phrases: string[];
  keywords: string[];
  sugestao?: string;
  isManagement?: boolean;
};

function resolveAtalhoEscolar(p: UserPermissions): AtalhoConfig | undefined {
  if (p.canAccessPedagogico) return { href: '/pedagogico', label: 'Abrir Pedagógico' };
  if (p.canAccessSecretaria) return { href: '/secretaria', label: 'Abrir Secretaria' };
  if (p.isAluno) return { href: '/aluno', label: 'Abrir Portal do Aluno' };
  if (p.isResponsavel) return { href: '/responsavel', label: 'Abrir Portal do Responsável' };
  return undefined;
}

function resolveAtalhoDeclaracao(p: UserPermissions): AtalhoConfig | undefined {
  if (p.canAccessSecretaria || p.isAdmin) return { href: '/secretaria', label: 'Abrir Secretaria' };
  if (p.isAluno) return { href: '/aluno', label: 'Abrir Portal do Aluno' };
  if (p.isResponsavel) return { href: '/responsavel', label: 'Abrir Portal do Responsável' };
  return undefined;
}

const MANAGEMENT_VERBS = new Set([
  'editar',
  'alterar',
  'criar',
  'cadastrar',
  'incluir',
  'adicionar',
  'remover',
  'excluir',
  'apagar',
  'alocar',
  'vincular',
  'desvincular',
  'clonar',
  'configurar',
  'planilha',
  'coordenacao',
  'gerenciar',
  'aprovar',
  'liberar',
  'bloquear',
  'reorganizar',
  'mudar',
  'atualizar',
]);

const HELP_TOPICS: HelpTopic[] = [
  // ===== PEDAGÓGICO: CONSULTA / PROFESSOR =====
  {
    id: 'diario-docente',
    titulo: 'Diário de Classe (Frequência, Aulas e Notas)',
    mensagem:
      'Acesse o módulo Pedagógico na aba "Diário de Classe". Selecione sua turma, disciplina e período avaliativo para registrar aulas ministradas, fazer chamada (frequência mínima de 75%) e lançar avaliações parciais (prova, trabalho, seminário, participação), recuperação bimestral ou recuperação final. Na aba "Avaliações e Notas", a coluna "Média do Bimestre" é calculada ao vivo (com pesos, recuperação (Média + Rec) / 2 e arredondamento no 0,5) e você pode alternar para "Resumo dos Bimestres" para ver do 1º ao 4º bimestre da turma.',
    atalho: { href: '/pedagogico', label: 'Abrir Pedagógico' },
    requiredPermission: (p) => p.canAccessPedagogico,
    phrases: [
      'diario de classe',
      'lancar notas',
      'lancar frequencia',
      'fazer chamada',
      'registrar aula',
      'minhas turmas',
      'lancar falta',
      'recuperacao',
    ],
    keywords: [
      'diario',
      'chamada',
      'frequencia',
      'falta',
      'faltas',
      'presenca',
      'aula',
      'aulas',
      'nota',
      'notas',
      'recuperacao',
      'avaliacao',
      'parecer',
      'conceito',
      'conceitual',
    ],
    sugestao: 'Como lançar notas e frequência no Diário de Classe?',
  },
  {
    id: 'boletins-individuais',
    titulo: 'Boletins Individuais',
    mensagem:
      'No módulo Pedagógico, abra a aba "Boletins Individuais" para consultar o desempenho consolidado de cada estudante por bimestre/trimestre, faltas, percentual de frequência e situação final.',
    atalho: { href: '/pedagogico', label: 'Ver Boletins' },
    requiredPermission: (p) => p.canAccessPedagogico,
    phrases: ['boletim individual', 'boletins individuais', 'ver boletim', 'consultar boletim', 'consultar nota'],
    keywords: ['boletim', 'boletins', 'desempenho', 'media'],
    sugestao: 'Onde consultar o boletim individual de um aluno?',
  },
  {
    id: 'calendario-consulta',
    titulo: 'Calendário Escolar (Consulta)',
    mensagem:
      'No módulo Pedagógico, consulte a aba "Calendário Escolar" para acompanhar início e término das unidades (bimestres/trimestres), feriados, conselhos e datas de encerramento do ano letivo.',
    atalho: { href: '/pedagogico', label: 'Ver Calendário' },
    requiredPermission: (p) => p.canAccessPedagogico,
    phrases: ['calendario escolar', 'ver calendario', 'consultar calendario', 'datas letivas', 'inicio das aulas'],
    keywords: ['calendario', 'feriado', 'feriados', 'bimestre', 'trimestre', 'evento', 'eventos', 'datas'],
    sugestao: 'Onde consultar o calendário escolar?',
  },

  // ===== PEDAGÓGICO: GESTÃO (ADMIN / COORDENAÇÃO) =====
  {
    id: 'pedagogico-alocar-professor',
    titulo: 'Alocar Professores em Disciplinas e Turmas',
    mensagem:
      'No módulo Pedagógico, acesse a gestão de "Turmas" ou "Quadro de Horários" para vincular cada professor(a) à disciplina e turma correspondente. As alocações definem quem visualiza e lança notas no Diário de Classe.',
    atalho: { href: '/pedagogico', label: 'Gerenciar Alocações' },
    requiredPermission: (p) => p.canManagePedagogico,
    isManagement: true,
    phrases: [
      'alocar professor',
      'atribuir professor',
      'vincular professor',
      'professor na disciplina',
      'trocar professor',
      'realocar professor',
    ],
    keywords: ['alocar', 'alocacao', 'alocacoes', 'atribuir', 'vincular', 'realocar', 'docente', 'docentes'],
    sugestao: 'Como alocar um professor em uma disciplina?',
  },
  {
    id: 'pedagogico-estrutura',
    titulo: 'Níveis, Séries, Disciplinas e Salas',
    mensagem:
      'No módulo Pedagógico, a coordenação/administração gerencia a estrutura acadêmica: níveis de ensino, séries/anos, disciplinas (oficiais obrigatórias ou complementares) e salas de aula.',
    atalho: { href: '/pedagogico', label: 'Gerenciar Estrutura' },
    requiredPermission: (p) => p.canManagePedagogico,
    isManagement: true,
    phrases: [
      'criar disciplina',
      'cadastrar disciplina',
      'editar disciplina',
      'criar turma',
      'editar turma',
      'excluir turma',
      'nivel de ensino',
      'criar serie',
      'cadastrar sala',
      'cadastrar disciplina complementar',
    ],
    keywords: ['turma', 'turmas', 'disciplina', 'disciplinas', 'serie', 'series', 'nivel', 'niveis', 'sala', 'salas'],
  },
  {
    id: 'pedagogico-grade',
    titulo: 'Grade Curricular, Clonagem e Forma de Avaliação',
    mensagem:
      'Em Pedagógico > Grade Curricular, defina quais disciplinas pertencem a cada série/ano, se são obrigatórias (compõem a média oficial) ou complementares, e escolha a forma de avaliação (por nota 0-10 ou conceitual) para disciplinas não obrigatórias. Use "Clonar Matriz" para virar o ano preservando históricos antigos.',
    atalho: { href: '/pedagogico', label: 'Abrir Grade Curricular' },
    requiredPermission: (p) => p.canManagePedagogico,
    isManagement: true,
    phrases: [
      'grade curricular',
      'matriz curricular',
      'clonar matriz',
      'forma de avaliacao',
      'alterar grade',
      'editar grade',
      'alterar compoe media',
      'configurar disciplina complementar',
    ],
    keywords: ['grade', 'matriz', 'clonar', 'clonagem', 'obrigatoria', 'curriculo'],
    sugestao: 'Como configurar a grade curricular e clonar a matriz?',
  },
  {
    id: 'pedagogico-quadro-horario',
    titulo: 'Quadro de Horários',
    mensagem:
      'Em Pedagógico > Quadro de Horários, monte a grade semanal por turma informando disciplina, professor, dia da semana, início/fim e intervalo. Cada turma pode ter sua própria estrutura de horários (inclusive Educação Infantil).',
    atalho: { href: '/pedagogico', label: 'Abrir Quadro de Horários' },
    requiredPermission: (p) => p.canManagePedagogico,
    isManagement: true,
    phrases: ['quadro de horarios', 'grade de horarios', 'editar horario', 'criar horario', 'incluir aula'],
    keywords: ['horario', 'horarios', 'intervalo', 'turno'],
  },
  {
    id: 'pedagogico-planilha',
    titulo: 'Planilha de Notas da Coordenação',
    mensagem:
      'A aba "Planilha de Notas" (Coordenação/Admin) permite visualizar e ajustar em lote as notas ou conceitos de toda a turma por disciplina e período avaliativo.',
    atalho: { href: '/pedagogico', label: 'Abrir Planilha' },
    requiredPermission: (p) => p.canManagePedagogico,
    isManagement: true,
    phrases: ['planilha de notas', 'planilha da coordenacao', 'lancar notas em lote', 'editar notas da turma'],
    keywords: ['planilha', 'coordenacao', 'lote'],
  },
  {
    id: 'pedagogico-calendario-editar',
    titulo: 'Editar Calendário e Configurar Períodos Avaliativos',
    mensagem:
      'Com perfil de Coordenação ou Administração, edite eventos no Calendário Escolar (criar, alterar ou remover) e configure os períodos avaliativos do ano letivo (4 bimestres ou 3 trimestres).',
    atalho: { href: '/pedagogico', label: 'Configurar Calendário' },
    requiredPermission: (p) => p.canManagePedagogico,
    isManagement: true,
    phrases: [
      'editar calendario',
      'editar o calendario',
      'alterar calendario',
      'alterar o calendario',
      'mudar o calendario',
      'criar evento',
      'excluir evento',
      'remover evento',
      'configurar periodos',
      'mudar bimestre',
      'mudar trimestre',
      'alterar periodo',
    ],
    keywords: ['calendario', 'periodo', 'periodos', 'configurar', 'trimestres', 'bimestres'],
  },

  // ===== SECRETARIA =====
  {
    id: 'secretaria-matriculas',
    titulo: 'Matrículas, Rematrícula e Ano Letivo',
    mensagem:
      'No módulo Secretaria, gerencie o ano letivo (encerramento automático dos contratos em 30/12), efetue novas matrículas e realize rematrículas migrando o estudante para a nova turma do contrato seguinte sem perder o histórico anterior.',
    atalho: { href: '/secretaria', label: 'Abrir Secretaria' },
    requiredPermission: (p) => p.canAccessSecretaria,
    phrases: [
      'fazer matricula',
      'nova matricula',
      'rematricula',
      'rematricular aluno',
      'ano letivo',
      'encerrar ano',
      'transferencia',
      'contrato escolar',
    ],
    keywords: ['secretaria', 'matricula', 'matriculas', 'matricular', 'rematricula', 'rematricular', 'transferencia', 'contrato', 'encerramento'],
    sugestao: 'Como fazer matrícula ou rematrícula de aluno?',
  },
  {
    id: 'secretaria-documentos',
    titulo: 'Emissão e Impressão de Documentos A4',
    mensagem:
      'Na Secretaria, emita declarações, boletins e históricos com hash de validação. Ao abrir o documento gerado, clique em "Imprimir" para formatar automaticamente em folha A4 retrato limpa, sem menus laterais.',
    atalho: { href: '/secretaria', label: 'Emitir Documentos' },
    requiredPermission: (p) => p.canAccessSecretaria,
    phrases: [
      'emitir documento',
      'gerar documento',
      'imprimir documento',
      'imprimir boletim',
      'declaracao escolar',
      'impressao a4',
    ],
    keywords: ['documento', 'documentos', 'declaracao', 'emitir', 'imprimir', 'impressao', 'hash', 'a4'],
    sugestao: 'Como emitir e imprimir documentos em A4?',
  },
  {
    id: 'secretaria-historico',
    titulo: 'Histórico Escolar Automático',
    mensagem:
      'Em Secretaria > Histórico Escolar, os resultados de anos cursados internamente são carregados automaticamente a partir dos lançamentos pedagógicos (fonte única da verdade). A média oficial considera apenas disciplinas obrigatórias da base nacional. A digitação manual é bloqueada para evitar duplicidade.',
    atalho: { href: '/secretaria', label: 'Ver Histórico Escolar' },
    requiredPermission: (p) => p.canAccessSecretaria,
    phrases: ['historico escolar', 'consolidar historico', 'emitir historico', 'media oficial'],
    keywords: ['historico', 'consolidar', 'consolidacao'],
  },
  {
    id: 'secretaria-ocorrencias',
    titulo: 'Ocorrências, Mural e Vínculos de Responsáveis',
    mensagem:
      'Na Secretaria, registre ocorrências disciplinares/pedagógicas, publique comunicados no Mural e gerencie o vínculo entre estudantes e seus responsáveis legais (o que libera o acesso ao Portal do Responsável).',
    atalho: { href: '/secretaria', label: 'Gerenciar Vínculos' },
    requiredPermission: (p) => p.canAccessSecretaria,
    phrases: ['mural de avisos', 'registrar ocorrencia', 'vincular responsavel', 'vinculo responsavel'],
    keywords: ['ocorrencia', 'ocorrencias', 'mural', 'comunicado', 'vinculo', 'vinculos'],
  },
  {
    id: 'secretaria-auditoria-censo',
    titulo: 'Auditoria / Censo Escolar (Secretaria)',
    mensagem:
      'Em Secretaria > Auditoria / Censo, verifique pendências cadastrais de alunos ativos (CPF, data de nascimento, endereço/CEP e vínculo de responsável) e turmas ativas sem grade curricular vinculada. Clique em "Corrigir" para abrir diretamente o cadastro do estudante.',
    atalho: { href: '/secretaria', label: 'Abrir Auditoria / Censo' },
    requiredPermission: (p) => p.canAccessSecretaria,
    isManagement: true,
    phrases: [
      'auditoria censo',
      'auditoria da secretaria',
      'censo escolar',
      'educacenso',
      'pendencia cadastral',
      'pendencias do censo',
      'alunos sem cpf',
      'alunos sem responsavel',
    ],
    keywords: ['censo', 'educacenso'],
  },
  {
    id: 'pedagogico-auditoria-alertas',
    titulo: 'Auditoria & Alertas Pedagógicos',
    mensagem:
      'Em Pedagógico > Auditoria & Alertas (Coordenação/Admin), acompanhe 3 painéis automáticos: Risco Acadêmico (frequência < 75%/80%, média oficial < 6,0 ou queda >= 2,0), Notas em Aberto (disciplinas obrigatórias de períodos já iniciados) e Choques de Horário (conflitos de professor ou sobreposição na turma).',
    atalho: { href: '/pedagogico', label: 'Abrir Auditoria & Alertas' },
    requiredPermission: (p) => p.canManagePedagogico,
    isManagement: true,
    phrases: [
      'auditoria pedagogica',
      'alertas pedagogicos',
      'risco academico',
      'notas em aberto',
      'choque de horario',
      'choques de horario',
      'conflito de horario',
    ],
    keywords: ['choque', 'choques', 'conflito', 'risco'],
  },

  // ===== FAQ INSTITUCIONAL (CUSTO ZERO) =====
  {
    id: 'faq-aprovacao-frequencia',
    titulo: 'Regras de Aprovação, Recuperação e Frequência',
    mensagem:
      'As notas (Fundamental/Técnico) vão de 0 a 10 com arredondamento no 0,5 mais próximo. A recuperação segue a fórmula (Média Anterior + Nota Recuperação) / 2. A aprovação exige frequência mínima de 75% e apenas disciplinas obrigatórias da base comum compõem a média geral e o resultado oficial (complementares ficam visíveis sem alterar a média).',
    atalho: resolveAtalhoEscolar,
    requiredPermission: (p) =>
      p.isAluno || p.isResponsavel || p.canAccessPedagogico || p.canAccessSecretaria || p.isAdmin,
    phrases: [
      'frequencia minima',
      'regra de aprovacao',
      'regras de aprovacao',
      'media minima',
      'como funciona a recuperacao',
      'formula de recuperacao',
      'arredondamento de nota',
      'disciplina complementar conta',
      'disciplina complementar compoe media',
      'compoe media',
    ],
    keywords: ['aprovacao', 'arredondamento', 'reprovacao'],
  },
  {
    id: 'faq-segunda-chamada',
    titulo: 'Segunda Chamada de Avaliação',
    mensagem:
      'Para solicitar segunda chamada de prova ou avaliação perdida, apresente justificativa ou atestado na Secretaria/Coordenação dentro do prazo previsto no regimento escolar para agendamento junto ao professor.',
    atalho: resolveAtalhoEscolar,
    requiredPermission: (p) =>
      p.isAluno || p.isResponsavel || p.canAccessPedagogico || p.canAccessSecretaria || p.isAdmin,
    phrases: [
      'segunda chamada',
      'perdi a prova',
      'perdeu a prova',
      'faltei na prova',
      'reposicao de avaliacao',
    ],
    keywords: ['reposicao'],
  },
  {
    id: 'faq-justificativa-falta',
    titulo: 'Justificativa de Falta e Atestado Médico',
    mensagem:
      'Atestados médicos e justificativas de ausência devem ser entregues presencialmente ou encaminhados à Secretaria Escolar para registro oficial e ciência da Coordenação Pedagógica.',
    atalho: resolveAtalhoEscolar,
    requiredPermission: (p) =>
      p.isAluno || p.isResponsavel || p.canAccessPedagogico || p.canAccessSecretaria || p.isAdmin,
    phrases: [
      'justificar falta',
      'justificativa de falta',
      'atestado medico',
      'abonar falta',
      'entregar atestado',
    ],
    keywords: ['atestado', 'justificativa'],
  },
  {
    id: 'faq-solicitacao-declaracao',
    titulo: 'Como Solicitar Declarações Escolares',
    mensagem:
      'Alunos e responsáveis podem solicitar declarações (matrícula, frequência, transferência ou conclusão) diretamente à Secretaria Escolar informando o nome completo do estudante e a finalidade do documento.',
    atalho: resolveAtalhoDeclaracao,
    requiredPermission: (p) => p.isAluno || p.isResponsavel || p.canAccessSecretaria || p.isAdmin,
    phrases: [
      'solicitar declaracao',
      'pedir declaracao',
      'como pedir declaracao',
      'atestado de matricula',
      'preciso de declaracao',
    ],
    keywords: ['solicitacao', 'declaracoes'],
  },

  // ===== CADASTROS =====
  {
    id: 'cadastros-pessoas',
    titulo: 'Cadastros de Pessoas',
    mensagem:
      'No módulo Cadastros, pesquise, crie e atualize dados de alunos, responsáveis e funcionários (incluindo classificações, endereços, contatos e anexos). Exclusões automáticas não são permitidas por política de retenção e auditoria.',
    atalho: { href: '/cadastros/pessoas', label: 'Abrir Cadastros' },
    requiredPermission: (p) => p.canAccessCadastros,
    phrases: [
      'cadastrar pessoa',
      'cadastrar aluno',
      'cadastrar responsavel',
      'cadastrar funcionario',
      'editar cadastro',
      'buscar pessoa',
    ],
    keywords: ['cadastro', 'cadastros', 'cadastrar', 'pessoas', 'pessoa', 'cpf', 'endereco', 'contato'],
    sugestao: 'Como cadastrar ou atualizar uma pessoa?',
  },

  // ===== AEE =====
  {
    id: 'aee-consulta',
    titulo: 'AEE — Consulta e Observações de Evolução',
    mensagem:
      'No módulo AEE, consulte o prontuário pedagógico e o Plano Educacional Individualizado (PEI) dos alunos acompanhados. Professores podem registrar observações na aba Evolução (com identificação automática do papel Professor).',
    atalho: { href: '/aee', label: 'Abrir AEE' },
    requiredPermission: (p) => p.canAccessAee,
    phrases: ['consultar aee', 'ver pei', 'registrar evolucao', 'observacao aee', 'prontuario aee'],
    keywords: ['aee', 'inclusao', 'acessibilidade', 'pei', 'evolucao', 'adaptacao', 'acessivel'],
    sugestao: 'Como consultar o AEE e registrar evolução?',
  },
  {
    id: 'aee-gestao',
    titulo: 'AEE — Gestão de Prontuário, PEI, Metas e Atendimentos',
    mensagem:
      'Com perfil AEE, Coordenação ou Administração, você pode criar e editar prontuários, necessidades especiais, PEI, metas, atendimentos realizados e documentos de inclusão.',
    atalho: { href: '/aee', label: 'Gerenciar AEE' },
    requiredPermission: (p) => p.canManageAee,
    isManagement: true,
    phrases: [
      'editar prontuario',
      'editar pei',
      'criar pei',
      'adicionar meta',
      'alterar meta',
      'necessidade especial',
      'registrar atendimento aee',
      'salvar documento aee',
    ],
    keywords: ['prontuario', 'meta', 'metas', 'atendimento', 'atendimentos', 'laudo', 'necessidade', 'necessidades'],
    sugestao: 'Como editar prontuário, PEI e metas no AEE?',
  },

  // ===== FINANCEIRO =====
  {
    id: 'financeiro',
    titulo: 'Módulo Financeiro',
    mensagem:
      'O módulo Financeiro centraliza cobranças, mensalidades, baixas e acompanhamento de inadimplência da unidade ativa. Use sempre filtros por período para conferência.',
    atalho: { href: '/financeiro', label: 'Abrir Financeiro' },
    requiredPermission: (p) => p.canAccessFinanceiro,
    phrases: ['abrir financeiro', 'ver mensalidade', 'gerar cobranca', 'baixa de pagamento', 'inadimplencia'],
    keywords: ['financeiro', 'mensalidade', 'mensalidades', 'boleto', 'boletos', 'cobranca', 'cobrancas', 'pagamento', 'pagamentos', 'inadimplencia', 'caixa', 'tesouraria', 'receita', 'despesa'],
    sugestao: 'O que posso gerenciar no módulo Financeiro?',
  },

  // ===== RH =====
  {
    id: 'rh',
    titulo: 'Módulo de Recursos Humanos (RH)',
    mensagem:
      'O módulo RH concentra informações de colaboradores, cargos, departamentos, vínculos funcionais e histórico profissional da unidade ativa.',
    atalho: { href: '/rh', label: 'Abrir RH' },
    requiredPermission: (p) => p.canAccessRh,
    phrases: ['recursos humanos', 'abrir rh', 'folha de pagamento', 'dados de funcionario', 'ferias'],
    keywords: ['rh', 'folha', 'salario', 'salarios', 'ponto', 'ferias', 'colaborador', 'colaboradores', 'cargo', 'cargos', 'departamento'],
    sugestao: 'Quais informações estão disponíveis no RH?',
  },

  // ===== CONFIGURAÇÕES / ADMIN =====
  {
    id: 'configuracoes-admin',
    titulo: 'Configurações, Acessos e Trilha de Auditoria',
    mensagem:
      'No módulo Configurações (exclusivo de Administradores), use a aba Gestão de Acessos para aprovar ou bloquear contas e atribuir perfis RBAC por unidade, e a aba Trilha de Auditoria (/configuracoes?tab=auditoria) para inspecionar eventos append-only (com PII redigida) e clicar em "Verificar Integridade da Cadeia" (HMAC-SHA256).',
    atalho: { href: '/configuracoes?tab=auditoria', label: 'Abrir Auditoria' },
    requiredPermission: (p) => p.canAccessConfiguracoes,
    isManagement: true,
    phrases: [
      'aprovar acesso',
      'aprovar acessos',
      'liberar professor',
      'liberar usuario',
      'bloquear usuario',
      'mudar permissao',
      'perfil de acesso',
      'configuracoes do sistema',
      'log de auditoria',
      'trilha de auditoria',
      'verificar integridade',
      'cadeia de auditoria',
      'multi unidade',
    ],
    keywords: [
      'configuracao',
      'configuracoes',
      'admin',
      'administrador',
      'permissao',
      'permissoes',
      'rbac',
      'aprovar',
      'liberar',
      'bloquear',
      'auditoria',
      'audit',
      'integridade',
      'unidade',
      'unidades',
      'seguranca',
    ],
    sugestao: 'Como consultar a trilha de auditoria e verificar a cadeia?',
  },
  {
    id: 'validar-documento-publico',
    titulo: 'Validação de Documentos Oficiais',
    mensagem:
      'Qualquer pessoa com o código de autenticidade de 64 caracteres impresso no rodapé de boletins, históricos ou declarações pode verificar se o documento é autêntico ou se foi revogado em /validar (exibe apenas dados mascarados, preservando a LGPD).',
    atalho: { href: '/validar', label: 'Validar Documento' },
    requiredPermission: (p) => p.isFuncionario || p.isAluno || p.isResponsavel,
    phrases: [
      'validar documento',
      'verificar autenticidade',
      'codigo de autenticidade',
      'hash do documento',
      'documento revogado',
      'confirmar boletim',
    ],
    keywords: ['validar', 'autenticidade', 'hash', 'revogado', 'comprovante'],
    sugestao: 'Como validar a autenticidade de um documento?',
  },

  // ===== PORTAL DO ALUNO =====
  {
    id: 'portal-aluno',
    titulo: 'Portal do Aluno',
    mensagem:
      'No Portal do Aluno, acompanhe suas notas por bimestre/trimestre, percentual de frequência, ocorrências e comunicados publicados pela escola.',
    atalho: { href: '/aluno', label: 'Abrir Portal do Aluno' },
    requiredPermission: (p) =>
      p.isAluno || p.isAdmin || p.canAccessSecretaria || p.canManagePedagogico,
    phrases: ['portal do aluno', 'minhas notas', 'minha frequencia', 'meu boletim', 'area do aluno'],
    keywords: ['aluno', 'estudante', 'boletim', 'notas', 'frequencia', 'faltas'],
    sugestao: 'Onde vejo minhas notas e frequência?',
  },

  // ===== PORTAL DO RESPONSÁVEL =====
  {
    id: 'portal-responsavel',
    titulo: 'Portal do Responsável',
    mensagem:
      'No Portal do Responsável, selecione o estudante vinculado para consultar boletim completo, notas, conceitos, frequência, ocorrências e avisos escolares.',
    atalho: { href: '/responsavel', label: 'Abrir Portal do Responsável' },
    requiredPermission: (p) =>
      p.isResponsavel || p.isAdmin || p.canAccessSecretaria || p.canManagePedagogico,
    phrases: [
      'portal do responsavel',
      'notas do meu filho',
      'boletim do filho',
      'boletim do meu filho',
      'ver o boletim do meu filho',
      'notas do meu dependente',
      'boletim do meu dependente',
      'frequencia do filho',
      'area do responsavel',
    ],
    keywords: ['responsavel', 'responsaveis', 'filho', 'filha', 'dependente', 'boletim', 'notas', 'frequencia', 'faltas'],
    sugestao: 'Como acompanhar o boletim do meu dependente?',
  },
];

function normalizeText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasManagementIntent(tokens: string[]): boolean {
  return tokens.some((t) => MANAGEMENT_VERBS.has(t));
}

function scoreTopic(topic: HelpTopic, normalized: string, tokens: string[], managementIntent: boolean): number {
  let score = 0;

  for (const phrase of topic.phrases) {
    const pNorm = normalizeText(phrase);
    if (pNorm && normalized.includes(pNorm)) {
      score += 5;
    }
  }

  for (const keyword of topic.keywords) {
    const kNorm = normalizeText(keyword);
    if (!kNorm) continue;

    if (tokens.includes(kNorm)) {
      score += 2;
    } else if (kNorm.length >= 5 && tokens.some((t) => t.startsWith(kNorm))) {
      score += 1;
    }
  }

  if (score > 0 && managementIntent && topic.isManagement) {
    score += 5;
  }

  return score;
}

const FIRST_PERSON_TOKENS = new Set([
  'meu',
  'minha',
  'meus',
  'minhas',
  'eu',
  'estou',
  'sou',
  'tenho',
  'mim',
  'proprio',
  'propria',
]);

const THIRD_PARTY_REGEX =
  /\b(outro|outra|outros|outras|terceiros|todos os|todas as|folha de pagamento|dos alunos|dos professores|dos funcionarios|do professor|da professora|do funcionario|da funcionaria)\b/;

const DEPENDENTE_POSSESSIVO_REGEX =
  /\b(meu|minha|meus|minhas)\s+(filho|filha|filhos|filhas|dependente|dependentes)\b/;

const PROCEDIMENTO_GESTAO_REGEX =
  /\bcomo\s+(cadastrar|alocar|editar|alterar|aprovar|liberar|bloquear|emitir|gerar|fazer matricula|matricular|rematricular|lancar|configurar|clonar|excluir|remover|incluir|criar)\b/;

export function detectarConsultaPerfil(perguntaRaw: string): PerfilConsultaIntent | null {
  const normalized = normalizeText(perguntaRaw);
  if (!normalized) return null;

  if (THIRD_PARTY_REGEX.test(normalized)) {
    return null;
  }

  const hasDependentePossessivo = DEPENDENTE_POSSESSIVO_REGEX.test(normalized);
  if (/\b(do aluno|da aluna)\b/.test(normalized) && !hasDependentePossessivo) {
    return null;
  }

  if (PROCEDIMENTO_GESTAO_REGEX.test(normalized)) {
    return null;
  }

  const tokens = normalized.split(' ').filter(Boolean);
  const hasDirectSelfPhrase =
    normalized.includes('qual meu perfil') ||
    normalized.includes('quem sou eu') ||
    normalized.includes('aulas de hoje');
  const hasFirstPerson = hasDirectSelfPhrase || tokens.some((t) => FIRST_PERSON_TOKENS.has(t));

  if (!hasFirstPerson) {
    return null;
  }

  // 1. Dependentes (Responsável)
  if (hasDependentePossessivo) {
    return 'meus_dependentes';
  }

  // 2. Turmas e horários combinados vs individuais (Docente / Pedagógico)
  const mentionsTurmaOuDisciplina =
    normalized.includes('minhas turmas') ||
    normalized.includes('minhas disciplinas') ||
    normalized.includes('minhas alocacoes') ||
    normalized.includes('em quais turmas') ||
    normalized.includes('quais disciplinas eu') ||
    normalized.includes('turmas que eu') ||
    ((tokens.includes('turma') || tokens.includes('turmas') || tokens.includes('disciplina') || tokens.includes('disciplinas') || tokens.includes('alocacao') || tokens.includes('alocacoes')) &&
      (tokens.includes('minha') || tokens.includes('minhas') || tokens.includes('eu')));

  const mentionsHorario =
    normalized.includes('meu horario') ||
    normalized.includes('meus horarios') ||
    normalized.includes('minhas aulas') ||
    normalized.includes('aulas de hoje') ||
    (normalized.includes('grade de horarios') && hasFirstPerson) ||
    ((tokens.includes('horario') || tokens.includes('horarios')) &&
      (tokens.includes('meu') || tokens.includes('meus') || tokens.includes('minha') || tokens.includes('minhas')));

  const mentionsVidaAcademica =
    normalized.includes('minha matricula') ||
    normalized.includes('meu ra') ||
    normalized.includes('minha turma') ||
    normalized.includes('minhas notas') ||
    normalized.includes('meu boletim') ||
    normalized.includes('minha frequencia') ||
    normalized.includes('minhas faltas') ||
    normalized.includes('minha media') ||
    normalized.includes('meus avisos') ||
    normalized.includes('minha situacao academica');

  // Prioriza vida acadêmica explícita para frases singulares como "minha turma" / "minha matrícula"
  if (
    normalized.includes('minha matricula') ||
    normalized.includes('meu ra') ||
    normalized.includes('minhas notas') ||
    normalized.includes('meu boletim') ||
    normalized.includes('minha frequencia') ||
    normalized.includes('minhas faltas') ||
    normalized.includes('minha media') ||
    normalized.includes('meus avisos') ||
    normalized.includes('minha situacao academica')
  ) {
    return 'minha_vida_academica';
  }

  if (mentionsTurmaOuDisciplina && mentionsHorario && !normalized.includes('minha turma')) {
    return 'minhas_turmas_e_horarios';
  }

  if (mentionsHorario) {
    return 'meus_horarios';
  }

  if (
    normalized.includes('minhas turmas') ||
    normalized.includes('minhas disciplinas') ||
    normalized.includes('minhas alocacoes') ||
    normalized.includes('em quais turmas') ||
    normalized.includes('quais disciplinas eu') ||
    normalized.includes('turmas que eu')
  ) {
    return 'minhas_turmas';
  }

  // 5. Dados funcionais (Funcionário)
  if (
    normalized.includes('ferias') ||
    normalized.includes('admissao') ||
    normalized.includes('carga horaria') ||
    normalized.includes('dados funcionais') ||
    normalized.includes('registro profissional') ||
    tokens.includes('cargo') ||
    tokens.includes('departamento')
  ) {
    if (normalized.includes('qual meu perfil') && !normalized.includes('ferias') && !normalized.includes('cargo')) {
      return 'meus_dados';
    }
    return 'meus_dados_funcionais';
  }

  // 6. "minha turma" (singular) -> vida acadêmica do aluno
  if (mentionsVidaAcademica) {
    return 'minha_vida_academica';
  }

  // 7. Dados pessoais/perfil/permissões/unidades
  if (
    normalized.includes('meus dados') ||
    normalized.includes('meu perfil') ||
    normalized.includes('meu cadastro') ||
    normalized.includes('minha conta') ||
    normalized.includes('minhas permissoes') ||
    normalized.includes('meu email') ||
    normalized.includes('meu cpf') ||
    normalized.includes('meu telefone') ||
    normalized.includes('minha unidade') ||
    normalized.includes('minhas unidades') ||
    normalized.includes('quem sou eu') ||
    normalized.includes('o que posso acessar')
  ) {
    return 'meus_dados';
  }

  return null;
}

export function podeConsultarPerfil(
  intent: PerfilConsultaIntent,
  permissions: UserPermissions
): boolean {
  if (!isContaAtiva(permissions)) {
    return false;
  }

  switch (intent) {
    case 'meus_dados':
      return true;
    case 'minhas_turmas':
    case 'meus_horarios':
    case 'minhas_turmas_e_horarios':
      return permissions.isFuncionario && permissions.canAccessPedagogico;
    case 'meus_dados_funcionais':
      return permissions.isFuncionario;
    case 'minha_vida_academica':
      return permissions.isAluno;
    case 'meus_dependentes':
      return permissions.isResponsavel;
    default:
      return false;
  }
}

function isContaAtiva(permissions: UserPermissions): boolean {
  if (permissions.situacao && permissions.situacao !== 'ativo') {
    return false;
  }
  return permissions.isFuncionario || permissions.isAluno || permissions.isResponsavel;
}

export function getPerfilLabel(permissions: UserPermissions): string {
  if (permissions.isFuncionario) {
    switch (permissions.perfilAcesso) {
      case 'admin':
        return 'Administração';
      case 'secretaria':
        return 'Secretaria';
      case 'coordenacao':
        return 'Coordenação';
      case 'professor':
        return 'Professor(a)';
      case 'aee':
        return 'AEE';
      case 'financeiro':
        return 'Financeiro';
      case 'rh':
        return 'RH';
      default:
        return 'Funcionário';
    }
  }
  if (permissions.isResponsavel) return 'Responsável';
  if (permissions.isAluno) return 'Aluno(a)';
  return 'Usuário';
}

export function getSugestoesPorPerfil(permissions: UserPermissions): AssistenteSugestao[] {
  if (!isContaAtiva(permissions)) return [];

  const sugestoes: AssistenteSugestao[] = [
    { id: 'perfil-meus-dados', pergunta: 'Consultar meus dados e perfil' },
  ];

  if (permissions.isFuncionario && permissions.canAccessPedagogico) {
    sugestoes.push({
      id: 'perfil-turmas-horarios',
      pergunta: 'Quais são minhas turmas e horários?',
    });
  } else if (permissions.isFuncionario && !permissions.canAccessPedagogico) {
    sugestoes.push({
      id: 'perfil-funcional',
      pergunta: 'Consultar minhas férias e dados funcionais',
    });
  }

  if (permissions.isAluno && !permissions.isFuncionario) {
    sugestoes.push({
      id: 'perfil-aluno',
      pergunta: 'Ver minha matrícula, notas e frequência',
    });
  }

  if (permissions.isResponsavel && !permissions.isFuncionario) {
    sugestoes.push({
      id: 'perfil-responsavel',
      pergunta: 'Ver dados e notas dos meus dependentes',
    });
  }

  for (const topic of HELP_TOPICS) {
    if (sugestoes.length >= 6) break;
    if (!topic.sugestao) continue;
    if (!topic.requiredPermission(permissions)) continue;
    sugestoes.push({ id: topic.id, pergunta: topic.sugestao });
  }
  return sugestoes;
}

function buildAllowedModulesSummary(permissions: UserPermissions): string {
  const modulos: string[] = [];
  if (permissions.canAccessPedagogico) {
    modulos.push(
      permissions.canManagePedagogico
        ? 'Pedagógico (gestão completa, diário, boletins e calendário)'
        : 'Pedagógico (Diário de Classe, Boletins Individuais e consulta de Calendário)'
    );
  }
  if (permissions.canAccessSecretaria) modulos.push('Secretaria');
  if (permissions.canAccessCadastros) modulos.push('Cadastros');
  if (permissions.canAccessAee) {
    modulos.push(permissions.canManageAee ? 'AEE (gestão)' : 'AEE (consulta e evolução)');
  }
  if (permissions.canAccessFinanceiro) modulos.push('Financeiro');
  if (permissions.canAccessRh) modulos.push('RH');
  if (permissions.canAccessConfiguracoes) modulos.push('Configurações');
  if (permissions.isAluno && !permissions.isFuncionario) modulos.push('Portal do Aluno');
  if (permissions.isResponsavel && !permissions.isFuncionario) modulos.push('Portal do Responsável');

  if (modulos.length === 0) {
    return 'Não encontrei ajuda para essa pergunta.';
  }

  return `Não encontrei um tópico exato para essa pergunta. Com o seu perfil, posso ajudar com: ${modulos.join(', ')}.`;
}

export function responderAssistente(perguntaRaw: string, permissions: UserPermissions): AssistenteResposta {
  if (!isContaAtiva(permissions)) {
    return {
      status: 'denied',
      mensagem: MENSAGEM_ACESSO_NEGADO,
    };
  }

  const normalized = normalizeText(perguntaRaw);
  if (!normalized) {
    return {
      status: 'fallback',
      mensagem: buildAllowedModulesSummary(permissions),
    };
  }

  const tokens = normalized.split(' ').filter(Boolean);
  const managementIntent = hasManagementIntent(tokens);

  const scored = HELP_TOPICS.map((topic) => ({
    topic,
    score: scoreTopic(topic, normalized, tokens, managementIntent),
    allowed: topic.requiredPermission(permissions),
  }))
    .filter((item) => item.score >= 2)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      // Em empate exato, negar prevalece (deny-wins)
      if (a.allowed !== b.allowed) return a.allowed ? 1 : -1;
      return 0;
    });

  if (scored.length === 0) {
    return {
      status: 'fallback',
      mensagem: buildAllowedModulesSummary(permissions),
    };
  }

  const best = scored[0];
  if (!best.allowed) {
    return {
      status: 'denied',
      mensagem: MENSAGEM_ACESSO_NEGADO,
    };
  }

  const atalho =
    typeof best.topic.atalho === 'function'
      ? best.topic.atalho(permissions)
      : best.topic.atalho;

  return {
    status: 'ok',
    titulo: best.topic.titulo,
    mensagem: best.topic.mensagem,
    ...(atalho ? { atalho } : {}),
  };
}

export function getDocumentacaoPermitidaParaLlm(permissions: UserPermissions): string {
  if (!isContaAtiva(permissions)) return '';

  const linhas: string[] = [];
  for (const topic of HELP_TOPICS) {
    if (!topic.requiredPermission(permissions)) continue;
    const atalho =
      typeof topic.atalho === 'function' ? topic.atalho(permissions) : topic.atalho;
    const rota = atalho?.href ? ` (rota: ${atalho.href})` : '';
    linhas.push(`- [${topic.titulo}]${rota}: ${topic.mensagem}`);
  }

  return linhas.join('\n');
}
