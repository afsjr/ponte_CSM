import type { UserPermissions } from '@/lib/auth/rbac';
import {
  MENSAGEM_ACESSO_NEGADO,
  type AssistenteResposta,
  type AssistenteSugestao,
} from './conhecimento';

export type CampoAjuda = {
  campo: string;
  obrigatorio?: boolean;
  orientacao: string;
  exemplo?: string;
};

export type SugestaoRotaContexto = {
  telaLabel: string;
  sugestoes: AssistenteSugestao[];
};

export type MapaSugestoesContextuais = Record<string, SugestaoRotaContexto>;

type FormularioGuia = {
  id: string;
  rotaPrefixo: string;
  telaLabel: string;
  titulo: string;
  resumo: string;
  sugestao: string;
  atalho: { href: string; label: string };
  requiredPermission: (permissions: UserPermissions) => boolean;
  isManagement?: boolean;
  phrases: string[];
  keywords: string[];
  campos: CampoAjuda[];
};

const FORMULARIOS_GUIA: FormularioGuia[] = [
  {
    id: 'campos-cadastros-pessoa',
    rotaPrefixo: '/cadastros/pessoas',
    telaLabel: 'Cadastros',
    titulo: 'Campos — Cadastro de Pessoa',
    resumo: 'Orientações para preencher o cadastro de alunos, responsáveis, funcionários e interessados.',
    sugestao: 'Como preencher os campos do cadastro de pessoa?',
    atalho: { href: '/cadastros/pessoas', label: 'Abrir Cadastros' },
    requiredPermission: (p) => p.canAccessCadastros,
    phrases: [
      'cadastro de pessoa',
      'cadastrar pessoa',
      'dados pessoais',
      'dados do aluno',
      'dados do funcionario',
      'novo cadastro',
    ],
    keywords: [
      'pessoa',
      'pessoas',
      'cadastro',
      'cadastros',
      'cpf',
      'cep',
      'endereco',
      'contato',
      'contatos',
      'classificacao',
      'classificacoes',
    ],
    campos: [
      {
        campo: 'Nome Completo',
        obrigatorio: true,
        orientacao: 'Informe o nome civil completo sem abreviações.',
        exemplo: 'Ana Beatriz Souza Lima',
      },
      {
        campo: 'CPF',
        orientacao: 'Digite os 11 dígitos no formato padrão com pontuação.',
        exemplo: '000.000.000-00',
      },
      {
        campo: 'RG e Data de Nascimento',
        orientacao: 'Preencha conforme documento oficial; a data define validações etárias e documentos escolares.',
      },
      {
        campo: 'Situação',
        obrigatorio: true,
        orientacao: 'Use "ativo" para liberar o acesso ao sistema. Perfis inativos ou suspensos ficam bloqueados.',
      },
      {
        campo: 'Classificações',
        obrigatorio: true,
        orientacao:
          'Marque um ou mais papéis (aluno, responsavel, funcionario, interessado, fornecedor). Apenas Admin pode criar ou editar "funcionario".',
      },
      {
        campo: 'Endereço',
        orientacao: 'Informe CEP (00000-000), logradouro, número, bairro, cidade e UF com 2 letras.',
        exemplo: 'CEP 01001-000 • UF SP',
      },
      {
        campo: 'Contatos',
        orientacao: 'Marque 1 contato como principal. Para acesso ao sistema, o e-mail deve coincidir com o login.',
      },
      {
        campo: 'Dados do Aluno',
        orientacao: 'RA, Nº de Matrícula, Turma Atual e permissão de Biblioteca (quando classificado como aluno).',
      },
      {
        campo: 'Dados do Funcionário',
        orientacao: 'Cargo, Departamento, Data de Admissão e Carga Horária (quando classificado como funcionário).',
      },
    ],
  },
  {
    id: 'campos-pedagogico-diario',
    rotaPrefixo: '/pedagogico',
    telaLabel: 'Pedagógico',
    titulo: 'Campos — Diário de Classe (Frequência e Notas)',
    resumo: 'Passo a passo dos campos disponíveis para chamada, aulas ministradas e avaliações.',
    sugestao: 'Como preencher os campos do Diário de Classe?',
    atalho: { href: '/pedagogico', label: 'Abrir Diário de Classe' },
    requiredPermission: (p) => p.canAccessPedagogico,
    phrases: [
      'diario de classe',
      'frequencia e chamada',
      'avaliacoes e notas',
      'conteudo ministrado',
      'lancar notas',
      'fazer chamada',
    ],
    keywords: [
      'diario',
      'chamada',
      'frequencia',
      'falta',
      'faltas',
      'presenca',
      'nota',
      'notas',
      'avaliacao',
      'avaliacoes',
      'peso',
      'recuperacao',
      'justificativa',
    ],
    campos: [
      {
        campo: 'Filtros (Turma, Disciplina e Período Avaliativo)',
        obrigatorio: true,
        orientacao: 'Selecione os três filtros antes de registrar chamadas ou avaliações.',
      },
      {
        campo: 'Data da Aula e Aulas Dadas',
        obrigatorio: true,
        orientacao: 'Informe a data real da aula e a quantidade de tempos ministrados no dia.',
        exemplo: '2 aulas dadas',
      },
      {
        campo: 'Conteúdo Ministrado',
        obrigatorio: true,
        orientacao: 'Descreva de forma objetiva o tema trabalhado em sala.',
      },
      {
        campo: 'Presença / Falta e Justificativa',
        orientacao: 'Desmarque para registrar falta e adicione justificativa quando houver. Aprovação exige >= 75% de presença.',
      },
      {
        campo: 'Avaliação (Categoria, Tipo, Peso e Data)',
        obrigatorio: true,
        orientacao:
          'Escolha entre Avaliação Parcial (Regular — com tipo prova, trabalho, seminário, participação ou outro e peso >= 1), Recuperação do Bimestre ou Recuperação Final (Anual). Notas consolidadas importadas aparecem com o selo "Nota Consolidada".',
      },
      {
        campo: 'Nota, Média do Bimestre e Resumo dos Bimestres',
        orientacao:
          'Notas numéricas de 0 a 10 são arredondadas em 0,5 e a coluna Média do Bimestre atualiza ao vivo aplicando pesos e recuperação (Média + Rec) / 2. Use o botão "Resumo dos Bimestres" para conferir os 4 bimestres e a situação anual da turma. Na Educação Infantil e disciplinas conceituais, use o campo de conceito/observação.',
        exemplo: '7,5 (numérica) ou A / B / C (conceitual)',
      },
    ],
  },
  {
    id: 'campos-pedagogico-grade',
    rotaPrefixo: '/pedagogico',
    telaLabel: 'Pedagógico',
    titulo: 'Campos — Grade Curricular e Clonagem de Matriz',
    resumo: 'Regras de preenchimento para vincular disciplinas à série/ano e definir avaliação.',
    sugestao: 'Como preencher os campos da grade curricular?',
    atalho: { href: '/pedagogico', label: 'Abrir Grade Curricular' },
    requiredPermission: (p) => p.canManagePedagogico,
    isManagement: true,
    phrases: [
      'grade curricular',
      'grades curriculares',
      'matriz curricular',
      'clonar matriz',
      'forma de avaliacao',
      'compoe media',
    ],
    keywords: ['grade', 'matriz', 'clonar', 'clonagem', 'obrigatoria', 'complementar', 'curriculo'],
    campos: [
      {
        campo: 'Ano Letivo e Série',
        obrigatorio: true,
        orientacao: 'Escolha a matriz do ano e a série antes de incluir ou editar disciplinas.',
      },
      {
        campo: 'Disciplina',
        obrigatorio: true,
        orientacao: 'Selecione uma disciplina já cadastrada na aba Disciplinas.',
      },
      {
        campo: 'Carga Horária Semanal e Aulas por Semana',
        obrigatorio: true,
        orientacao: 'Informe números inteiros positivos representando a carga semanal da série.',
        exemplo: '4 aulas/semana',
      },
      {
        campo: 'Obrigatória e Compõe Média',
        orientacao:
          'Somente disciplinas obrigatórias da base nacional compõem a média oficial e o resultado final. Disciplinas complementares não reduzem a média.',
      },
      {
        campo: 'Forma de Avaliação',
        orientacao:
          'Para disciplinas não obrigatórias/complementares, escolha explicitamente entre "Por nota (0 a 10)" ou "Conceitual (A, B, C / parecer)".',
      },
      {
        campo: 'Clonagem de Matriz (Ano Origem → Ano Destino)',
        orientacao: 'Use para iniciar novo ano letivo preservando intactas as matrizes e históricos dos anos anteriores.',
      },
    ],
  },
  {
    id: 'campos-pedagogico-turma-horario',
    rotaPrefixo: '/pedagogico',
    telaLabel: 'Pedagógico',
    titulo: 'Campos — Turmas, Alocação de Professores e Horários',
    resumo: 'Campos para criação de turmas, vínculo docente e montagem do quadro de horários.',
    sugestao: 'Como preencher turma, alocação e quadro de horários?',
    atalho: { href: '/pedagogico', label: 'Gerenciar Turmas' },
    requiredPermission: (p) => p.canManagePedagogico,
    isManagement: true,
    phrases: [
      'quadro de horarios',
      'quadro de horario',
      'alocar professor',
      'alocacao de professores',
      'criar turma',
      'editar turma',
    ],
    keywords: ['turma', 'turmas', 'horario', 'horarios', 'alocar', 'alocacao', 'turno', 'sala', 'intervalo'],
    campos: [
      {
        campo: 'Turma (Nome, Ano Letivo, Série, Turno)',
        obrigatorio: true,
        orientacao: 'Defina identificação clara da turma, ano letivo, série e turno (manha, tarde, noite ou integral).',
      },
      {
        campo: 'Capacidade Máxima, Sala e Situação',
        orientacao: 'Informe limite de vagas, sala vinculada (opcional) e situação (aberta, em_andamento, encerrada ou cancelada).',
      },
      {
        campo: 'Alocação de Professores',
        obrigatorio: true,
        orientacao: 'Vincule Disciplina + Professor(a) + flag Titular. Isso controla quem lança notas e chamada no Diário.',
      },
      {
        campo: 'Quadro de Horários',
        orientacao:
          'Informe Dia da Semana, Ordem da Aula, Início/Fim no formato HH:MM, Quantidade de Aulas e marque Intervalo (com rótulo) quando aplicável.',
        exemplo: '07:30 às 08:20',
      },
    ],
  },
  {
    id: 'campos-pedagogico-calendario',
    rotaPrefixo: '/pedagogico',
    telaLabel: 'Pedagógico',
    titulo: 'Campos — Calendário Escolar e Períodos Avaliativos',
    resumo: 'Orientação para eventos do calendário e divisão do ano letivo (bimestres/trimestres).',
    sugestao: 'Como preencher eventos e períodos no calendário?',
    atalho: { href: '/pedagogico', label: 'Abrir Calendário' },
    requiredPermission: (p) => p.canManagePedagogico,
    isManagement: true,
    phrases: [
      'calendario escolar',
      'calendario pedagogico',
      'periodos avaliativos',
      'periodo avaliativo',
      'criar evento',
      'editar calendario',
    ],
    keywords: ['calendario', 'evento', 'eventos', 'periodo', 'periodos', 'bimestre', 'trimestre'],
    campos: [
      {
        campo: 'Evento (Título e Tipo)',
        obrigatorio: true,
        orientacao: 'Defina título curto e tipo (feriado, reuniao_pais, conselho_classe, prova, evento_escolar ou outro).',
      },
      {
        campo: 'Data Início e Data Fim do Evento',
        obrigatorio: true,
        orientacao: 'A data final deve ser igual ou posterior à inicial.',
      },
      {
        campo: 'Descrição e Cor',
        orientacao: 'Complemente com detalhes do evento e cor em formato hexadecimal (#RRGGBB).',
        exemplo: '#4A90E2',
      },
      {
        campo: 'Períodos Avaliativos',
        obrigatorio: true,
        orientacao: 'Escolha 4 bimestres ou 3 trimestres, com Nome, Número sequencial e Data Início/Fim sem sobreposição.',
      },
    ],
  },
  {
    id: 'campos-secretaria-matricula',
    rotaPrefixo: '/secretaria',
    telaLabel: 'Secretaria',
    titulo: 'Campos — Ano Letivo, Matrícula e Rematrícula',
    resumo: 'Como preencher o ciclo letivo, novas matrículas e migração por rematrícula.',
    sugestao: 'Como preencher os campos de matrícula e rematrícula?',
    atalho: { href: '/secretaria', label: 'Abrir Secretaria' },
    requiredPermission: (p) => p.canAccessSecretaria,
    phrases: [
      'ano letivo',
      'nova matricula',
      'campos de matricula',
      'matricula e rematricula',
      'rematricular aluno',
    ],
    keywords: ['matricula', 'matriculas', 'rematricula', 'rematricular', 'ano', 'letivo', 'contrato', 'saida', 'motivo'],
    campos: [
      {
        campo: 'Ano Letivo',
        obrigatorio: true,
        orientacao: 'Informe Ano, Data Início/Fim, Encerramento dos Contratos (padrão 30/12) e marque se está ativo.',
      },
      {
        campo: 'Aluno, Ano Letivo e Turma (Nova Matrícula)',
        obrigatorio: true,
        orientacao: 'O aluno deve estar cadastrado em Cadastros > Pessoas e a turma deve pertencer ao ano selecionado.',
      },
      {
        campo: 'Número da Matrícula e Data',
        obrigatorio: true,
        orientacao: 'O número da matrícula deve ser único por unidade e ano letivo.',
        exemplo: 'MAT20260001',
      },
      {
        campo: 'Status, Data de Saída e Motivo de Saída',
        orientacao: 'Use ativo para matrículas vigentes. Ao alterar para transferido/cancelado/trancado, informe data e motivo.',
      },
      {
        campo: 'Rematrícula',
        orientacao:
          'Selecione Ano Destino e Turma Destino, escolha se encerra a matrícula anterior, se renova contrato e se clona PEI/AEE.',
      },
    ],
  },
  {
    id: 'campos-secretaria-documentos-avisos',
    rotaPrefixo: '/secretaria',
    telaLabel: 'Secretaria',
    titulo: 'Campos — Documentos, Ocorrências, Avisos e Vínculos',
    resumo: 'Campos para emissão de documentos A4, ocorrências, mural e vínculos familiares.',
    sugestao: 'Como preencher documentos, avisos e vínculos?',
    atalho: { href: '/secretaria', label: 'Abrir Secretaria' },
    requiredPermission: (p) => p.canAccessSecretaria,
    phrases: [
      'emissao de documentos',
      'mural de avisos',
      'vinculos familiares',
      'vinculo familiar',
      'registro de ocorrencia',
    ],
    keywords: ['documento', 'documentos', 'ocorrencia', 'ocorrencias', 'aviso', 'avisos', 'mural', 'vinculo', 'vinculos', 'parentesco'],
    campos: [
      {
        campo: 'Emissão de Documentos (Aluno e Tipo)',
        obrigatorio: true,
        orientacao:
          'Escolha aluno e tipo (declaração, boletim, histórico etc.). O sistema congela um snapshot imutável assinado com HMAC-SHA256 (v2) e disponibiliza validação pública mascarada em /validar/[hash] e revogação com justificativa obrigatória.',
      },
      {
        campo: 'Ocorrências (Aluno, Data, Título, Descrição, Providência)',
        obrigatorio: true,
        orientacao: 'Registre os fatos de forma objetiva e documente a providência tomada.',
      },
      {
        campo: 'Mural de Avisos',
        obrigatorio: true,
        orientacao: 'Informe Título, Conteúdo e Destinatário (geral, turma, serie ou individual). Se não for geral, selecione o alvo correspondente.',
      },
      {
        campo: 'Vínculos Familiares',
        obrigatorio: true,
        orientacao:
          'Vincule Aluno + Responsável + Grau de Parentesco e marque as flags: Financeiro, Pedagógico e Autorizado para Retirada.',
      },
    ],
  },
  {
    id: 'campos-aee-evolucao',
    rotaPrefixo: '/aee',
    telaLabel: 'AEE',
    titulo: 'Campos — AEE (Evolução do Professor)',
    resumo: 'Orientação para registro de observações pedagógicas no acompanhamento AEE.',
    sugestao: 'Como preencher o campo de evolução no AEE?',
    atalho: { href: '/aee', label: 'Abrir AEE' },
    requiredPermission: (p) => p.canAccessAee,
    phrases: ['aba evolucao', 'evolucao do aee', 'evolucao no aee', 'registrar evolucao', 'observacao aee'],
    keywords: ['aee', 'evolucao', 'observacao', 'observacoes'],
    campos: [
      {
        campo: 'Descrição (Aba Evolução)',
        obrigatorio: true,
        orientacao:
          'Registre relato objetivo sobre observações pedagógicas em sala, avanços do estudante e adaptações que funcionaram bem.',
      },
      {
        campo: 'Papel do Autor',
        orientacao: 'Para o perfil Professor, o sistema grava automaticamente o papel como "Professor".',
      },
    ],
  },
  {
    id: 'campos-aee-prontuario-pei',
    rotaPrefixo: '/aee',
    telaLabel: 'AEE',
    titulo: 'Campos — AEE (Prontuário, PEI, Metas e Atendimentos)',
    resumo: 'Orientação para preenchimento clínico/pedagógico do prontuário, PEI e sessões AEE.',
    sugestao: 'Como preencher prontuário, PEI e metas no AEE?',
    atalho: { href: '/aee', label: 'Gerenciar AEE' },
    requiredPermission: (p) => p.canManageAee,
    isManagement: true,
    phrases: [
      'prontuario e pei',
      'prontuario aee',
      'ficha geral',
      'metas do pei',
      'atendimento aee',
      'registro de sessao',
    ],
    keywords: [
      'prontuario',
      'pei',
      'meta',
      'metas',
      'atendimento',
      'atendimentos',
      'diagnostico',
      'medicacoes',
      'laudo',
      'adaptacoes',
    ],
    campos: [
      {
        campo: 'Ficha Geral (Prontuário)',
        orientacao:
          'Preencha Diagnóstico, Medicações em uso, Aspectos Positivos, Dificuldades, Adaptações de Atividades, Horário de Atendimento, Relatórios e Feedback de Reuniões.',
      },
      {
        campo: 'PEI (Ano Letivo, Início/Fim, Objetivos e Recursos)',
        obrigatorio: true,
        orientacao: 'Selecione o ano letivo, vigência do plano, objetivos gerais e recursos de acessibilidade necessários.',
      },
      {
        campo: 'Metas do PEI',
        obrigatorio: true,
        orientacao: 'Informe Área (pedagogica, social, motora, tecnica ou autonomia), Descrição da Meta, Estratégias Pedagógicas e Status.',
      },
      {
        campo: 'Atendimentos',
        obrigatorio: true,
        orientacao: 'Registre Data/Hora, Duração em minutos (padrão 50), Registro da Sessão e Recursos utilizados.',
      },
    ],
  },
  {
    id: 'campos-financeiro-titulos',
    rotaPrefixo: '/financeiro',
    telaLabel: 'Financeiro',
    titulo: 'Campos — Títulos Financeiros e Baixa',
    resumo: 'Regras de preenchimento para contas a pagar/receber e registro de liquidação.',
    sugestao: 'Como preencher novo título e baixa financeira?',
    atalho: { href: '/financeiro', label: 'Abrir Financeiro' },
    requiredPermission: (p) => p.canAccessFinanceiro,
    phrases: ['novo titulo', 'titulo financeiro', 'baixa de titulo', 'contas a pagar', 'contas a receber'],
    keywords: ['financeiro', 'titulo', 'titulos', 'baixa', 'receita', 'despesa', 'vencimento', 'pagamento', 'plano', 'centro'],
    campos: [
      {
        campo: 'Tipo',
        obrigatorio: true,
        orientacao: 'Selecione "receita" (entrada) ou "despesa" (saída).',
      },
      {
        campo: 'Descrição',
        obrigatorio: true,
        orientacao: 'Identifique claramente a origem do título (ex.: conta de energia, mensalidade, material).',
      },
      {
        campo: 'Valor Original (R$)',
        obrigatorio: true,
        orientacao: 'Informe o valor em reais com vírgula ou ponto para centavos.',
        exemplo: '750,00',
      },
      {
        campo: 'Data de Vencimento',
        obrigatorio: true,
        orientacao: 'Defina a data limite usada nos alertas de próximos 7 dias e atrasos.',
      },
      {
        campo: 'Plano de Contas e Centro de Custo',
        orientacao: 'Associe para classificação correta no relatório de DRE.',
      },
      {
        campo: 'Baixa (Valor Pago, Data e Forma de Pagamento)',
        orientacao: 'Informe o valor efetivamente liquidado, data real da baixa e meio (ex.: PIX/Transferência, Boleto).',
      },
    ],
  },
  {
    id: 'campos-rh-colaborador',
    rotaPrefixo: '/rh',
    telaLabel: 'RH',
    titulo: 'Campos — Dossiê, Férias e Ocorrência Funcional (RH)',
    resumo: 'Orientação para preenchimento de dados contratuais, férias e registros de RH.',
    sugestao: 'Como preencher dossiê, férias e ocorrências no RH?',
    atalho: { href: '/rh', label: 'Abrir RH' },
    requiredPermission: (p) => p.canAccessRh,
    phrases: ['dossie colaborador', 'dossie de colaborador', 'ocorrencia funcional', 'programar ferias'],
    keywords: ['rh', 'dossie', 'salario', 'jornada', 'admissao', 'ferias', 'aquisitivo', 'gozo', 'cargo'],
    campos: [
      {
        campo: 'Dossiê (Cargo, Salário Base, Jornada e Admissão)',
        obrigatorio: true,
        orientacao: 'Informe cargo, salário base em R$, jornada semanal em horas (ex.: 40) e data de admissão.',
        exemplo: '40h semanais • 3500,00',
      },
      {
        campo: 'Férias (Período Aquisitivo e Gozo)',
        obrigatorio: true,
        orientacao: 'Preencha início/fim do período aquisitivo e início/fim do período de gozo.',
      },
      {
        campo: 'Ocorrência Funcional',
        obrigatorio: true,
        orientacao:
          'Selecione Tipo (elogio, advertencia_verbal, advertencia_escrita, suspensao, promocao ou gratificacao), Descrição e Valor de Impacto (opcional).',
      },
    ],
  },
  {
    id: 'campos-configuracoes-acessos',
    rotaPrefixo: '/configuracoes',
    telaLabel: 'Configurações',
    titulo: 'Campos — Gestão de Acessos e Permissões',
    resumo: 'Como configurar perfil RBAC, situação e vínculo de unidade de cada usuário.',
    sugestao: 'Como preencher a gestão de acessos?',
    atalho: { href: '/configuracoes', label: 'Abrir Configurações' },
    requiredPermission: (p) => p.canAccessConfiguracoes,
    isManagement: true,
    phrases: ['gestao de acessos', 'perfil de acesso', 'liberar acesso', 'configurar permissoes'],
    keywords: ['acesso', 'acessos', 'perfil', 'rbac', 'unidade', 'configuracoes', 'permissao', 'permissoes'],
    campos: [
      {
        campo: 'Perfil de Acesso (RBAC)',
        obrigatorio: true,
        orientacao: 'Escolha um perfil: admin, secretaria, coordenacao, professor, aee, financeiro ou rh.',
      },
      {
        campo: 'Situação',
        obrigatorio: true,
        orientacao: 'Use "ativo" para liberar o login, "inativo" para análise ou "suspenso" para bloquear.',
      },
      {
        campo: 'Unidade de Negócio Vinculada',
        obrigatorio: true,
        orientacao: 'Defina em qual unidade o usuário pode entrar (Educação Básica, Técnico ou ambas).',
      },
      {
        campo: 'Aba Trilha de Auditoria (Admin)',
        orientacao:
          'Filtre por categoria (autenticação, segurança, documentos, acadêmico, clínico ou operação), ação ou tabela/motivo e clique em "Verificar Integridade da Cadeia" para conferir o encadeamento HMAC-SHA256.',
      },
    ],
  },
];

const FIELD_HELP_TRIGGERS = [
  'campo',
  'campos',
  'preencher',
  'preenchimento',
  'formulario',
  'formularios',
  'formato',
  'obrigatorio',
  'obrigatorios',
];

const FIELD_HELP_PHRASES = [
  'o que colocar',
  'o que informar',
  'como preencher',
  'desta tela',
  'nesta tela',
  'ajuda nos campos',
];

const MANAGEMENT_FIELD_TERMS = new Set([
  'grade',
  'matriz',
  'turma',
  'turmas',
  'horario',
  'horarios',
  'prontuario',
  'pei',
  'meta',
  'metas',
  'atendimento',
  'atendimentos',
  'calendario',
  'periodo',
  'periodos',
  'alocar',
  'alocacao',
  'acessos',
  'acesso',
]);

function normalizeText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isContaAtiva(permissions: UserPermissions): boolean {
  if (permissions.situacao && permissions.situacao !== 'ativo') {
    return false;
  }
  return permissions.isFuncionario || permissions.isAluno || permissions.isResponsavel;
}

function hasFieldHelpIntent(normalized: string, tokens: string[]): boolean {
  if (FIELD_HELP_PHRASES.some((p) => normalized.includes(p))) {
    return true;
  }
  return tokens.some((t) => FIELD_HELP_TRIGGERS.includes(t));
}

function scoreGuia(
  guia: FormularioGuia,
  normalized: string,
  tokens: string[],
  hasManagementTerm: boolean
): number {
  let score = 0;

  for (const phrase of guia.phrases) {
    const pNorm = normalizeText(phrase);
    if (pNorm && normalized.includes(pNorm)) {
      score += 6;
    }
  }

  for (const keyword of guia.keywords) {
    const kNorm = normalizeText(keyword);
    if (!kNorm) continue;
    if (tokens.includes(kNorm)) {
      score += 2;
    } else if (kNorm.length >= 5 && tokens.some((t) => t.startsWith(kNorm))) {
      score += 1;
    }
  }

  if (score > 0 && hasManagementTerm && guia.isManagement) {
    score += 5;
  }

  return score;
}

function formatarGuiaCampos(guia: FormularioGuia, extrasPermitidos: FormularioGuia[] = []): AssistenteResposta {
  const linhas: string[] = [guia.resumo, ''];
  for (const c of guia.campos) {
    const tag = c.obrigatorio ? ' (obrigatório)' : '';
    const ex = c.exemplo ? ` Ex.: ${c.exemplo}.` : '';
    linhas.push(`• ${c.campo}${tag}: ${c.orientacao}${ex}`);
  }

  if (extrasPermitidos.length > 0) {
    linhas.push('');
    linhas.push(
      `Outros formulários desta tela que você pode consultar: ${extrasPermitidos
        .map((e) => e.titulo.replace(/^Campos — /, ''))
        .join(', ')}.`
    );
  }

  return {
    status: 'ok',
    titulo: guia.titulo,
    mensagem: linhas.join('\n'),
    atalho: guia.atalho,
  };
}

function matchPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(prefix + '/');
}

export function getSugestoesContextuaisPorRota(permissions: UserPermissions): MapaSugestoesContextuais {
  if (!isContaAtiva(permissions)) return {};

  const mapa: MapaSugestoesContextuais = {};
  for (const guia of FORMULARIOS_GUIA) {
    if (!guia.requiredPermission(permissions)) continue;
    const current = mapa[guia.rotaPrefixo] ?? { telaLabel: guia.telaLabel, sugestoes: [] };
    if (current.sugestoes.length < 4) {
      current.sugestoes.push({ id: guia.id, pergunta: guia.sugestao });
    }
    mapa[guia.rotaPrefixo] = current;
  }
  return mapa;
}

export function resolverContextoRota(
  pathname: string | null | undefined,
  mapa: MapaSugestoesContextuais
): SugestaoRotaContexto | null {
  if (!pathname) return null;

  let bestPrefix = '';
  for (const prefix of Object.keys(mapa)) {
    if (matchPrefix(pathname, prefix) && prefix.length > bestPrefix.length) {
      bestPrefix = prefix;
    }
  }

  return bestPrefix ? mapa[bestPrefix] : null;
}

export function responderAjudaCampos(
  perguntaRaw: string,
  permissions: UserPermissions,
  pathname?: string | null
): AssistenteResposta | null {
  const normalized = normalizeText(perguntaRaw);
  if (!normalized) return null;

  const tokens = normalized.split(' ').filter(Boolean);
  if (!hasFieldHelpIntent(normalized, tokens)) {
    return null;
  }

  if (!isContaAtiva(permissions)) {
    return {
      status: 'denied',
      mensagem: MENSAGEM_ACESSO_NEGADO,
    };
  }

  const hasManagementTerm = tokens.some((t) => MANAGEMENT_FIELD_TERMS.has(t));

  // Caso 1: formulário específico mencionado na pergunta
  const scored = FORMULARIOS_GUIA.map((guia) => ({
    guia,
    score: scoreGuia(guia, normalized, tokens, hasManagementTerm),
    allowed: guia.requiredPermission(permissions),
  }))
    .filter((item) => item.score >= 2)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      // Em empate exato, negar prevalece (deny-wins)
      if (a.allowed !== b.allowed) return a.allowed ? 1 : -1;
      return 0;
    });

  if (scored.length > 0) {
    const best = scored[0];
    if (!best.allowed) {
      return {
        status: 'denied',
        mensagem: MENSAGEM_ACESSO_NEGADO,
      };
    }
    return formatarGuiaCampos(best.guia);
  }

  // Caso 2: pergunta genérica sobre "os campos desta tela" com pathname conhecido
  if (pathname) {
    const matchingPrefixes = Array.from(new Set(FORMULARIOS_GUIA.map((g) => g.rotaPrefixo)))
      .filter((prefix) => matchPrefix(pathname, prefix))
      .sort((a, b) => b.length - a.length);

    if (matchingPrefixes.length > 0) {
      const targetPrefix = matchingPrefixes[0];
      const guiasRota = FORMULARIOS_GUIA.filter((g) => g.rotaPrefixo === targetPrefix);
      const permitidos = guiasRota.filter((g) => g.requiredPermission(permissions));

      if (permitidos.length === 0) {
        return {
          status: 'denied',
          mensagem: MENSAGEM_ACESSO_NEGADO,
        };
      }

      if (permitidos.length === 1) {
        return formatarGuiaCampos(permitidos[0]);
      }

      return formatarGuiaCampos(permitidos[0], permitidos.slice(1));
    }
  }

  return null;
}

export function getGuiaCamposPermitidoParaLlm(
  permissions: UserPermissions,
  pathname?: string | null
): string {
  if (!isContaAtiva(permissions)) return '';

  const permitidos = FORMULARIOS_GUIA.filter((g) => g.requiredPermission(permissions));
  if (permitidos.length === 0) return '';

  const priorizados = pathname
    ? permitidos.filter((g) => matchPrefix(pathname, g.rotaPrefixo))
    : [];
  const demais = pathname
    ? permitidos.filter((g) => !matchPrefix(pathname, g.rotaPrefixo))
    : permitidos;

  const linhas: string[] = [];

  for (const guia of priorizados) {
    const camposResumo = guia.campos
      .map((c) => `${c.campo}${c.obrigatorio ? '*' : ''}: ${c.orientacao}`)
      .join(' | ');
    linhas.push(`- [${guia.titulo}] (rota: ${guia.rotaPrefixo}): ${guia.resumo} Campos: ${camposResumo}`);
  }

  for (const guia of demais) {
    linhas.push(`- [${guia.titulo}] (rota: ${guia.rotaPrefixo}): ${guia.resumo}`);
  }

  return linhas.join('\n');
}
