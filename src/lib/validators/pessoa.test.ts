import { describe, it, expect } from 'vitest'
import {
  createPessoaSchema,
  updatePessoaSchema,
  validateResponsavelFinanceiroCompleto,
} from './pessoa'

const enderecoValido = {
  cep: '01310-100',
  logradouro: 'Avenida Paulista',
  numero: '1000',
  bairro: 'Bela Vista',
  cidade: 'São Paulo',
  uf: 'SP',
}

describe('Validador de Cadastro de Pessoa e Responsável Financeiro', () => {
  it('deve rejeitar cadastro sem nome válido ou sem classificações', () => {
    const semNome = createPessoaSchema.safeParse({
      nomeCompleto: 'Jo',
      classificacoes: ['interessado'],
    })
    expect(semNome.success).toBe(false)

    const semClassificacao = createPessoaSchema.safeParse({
      nomeCompleto: 'João da Silva',
      classificacoes: [],
    })
    expect(semClassificacao.success).toBe(false)
  })

  it('deve rejeitar CPF matematicamente inválido e data de nascimento futura', () => {
    const cpfInvalido = createPessoaSchema.safeParse({
      nomeCompleto: 'João da Silva',
      cpf: '123.456.789-00',
      classificacoes: ['interessado'],
    })
    expect(cpfInvalido.success).toBe(false)

    const futuro = new Date(Date.now() + 86400000 * 30)
    const nascFutura = createPessoaSchema.safeParse({
      nomeCompleto: 'João da Silva',
      dataNascimento: futuro,
      classificacoes: ['interessado'],
    })
    expect(nascFutura.success).toBe(false)
  })

  it('deve rejeitar contato com e-mail ou telefone em formato inválido', () => {
    const emailInvalido = createPessoaSchema.safeParse({
      nomeCompleto: 'João da Silva',
      classificacoes: ['interessado'],
      contatos: [{ tipo: 'email', valor: 'email-sem-arroba' }],
    })
    expect(emailInvalido.success).toBe(false)

    const telCurto = createPessoaSchema.safeParse({
      nomeCompleto: 'João da Silva',
      classificacoes: ['interessado'],
      contatos: [{ tipo: 'celular', valor: '12345' }],
    })
    expect(telCurto.success).toBe(false)
  })

  it('deve exigir CPF válido, endereço completo e telefone para responsável financeiro', () => {
    const respSemCpf = createPessoaSchema.safeParse({
      nomeCompleto: 'Maria Responsável',
      classificacoes: ['responsavel'],
      endereco: enderecoValido,
      contatos: [{ tipo: 'whatsapp', valor: '(11) 99999-8888' }],
    })
    expect(respSemCpf.success).toBe(false)

    const respSemEndereco = createPessoaSchema.safeParse({
      nomeCompleto: 'Maria Responsável',
      cpf: '529.982.247-25',
      classificacoes: ['responsavel'],
      contatos: [{ tipo: 'whatsapp', valor: '(11) 99999-8888' }],
    })
    expect(respSemEndereco.success).toBe(false)

    const respSemTelefone = createPessoaSchema.safeParse({
      nomeCompleto: 'Maria Responsável',
      cpf: '529.982.247-25',
      classificacoes: ['responsavel'],
      endereco: enderecoValido,
      contatos: [{ tipo: 'email', valor: 'maria@exemplo.com' }],
    })
    expect(respSemTelefone.success).toBe(false)

    const respCompleto = createPessoaSchema.safeParse({
      nomeCompleto: 'Maria Responsável',
      cpf: '529.982.247-25',
      classificacoes: ['responsavel'],
      endereco: enderecoValido,
      contatos: [{ tipo: 'whatsapp', valor: '(11) 99999-8888' }],
    })
    expect(respCompleto.success).toBe(true)
  })

  it('deve exigir ao menos 1 vínculo com responsavelFinanceiro=true no cadastro de aluno', () => {
    const alunoSemVinculo = createPessoaSchema.safeParse({
      nomeCompleto: 'Pedro Aluno',
      classificacoes: ['aluno'],
    })
    expect(alunoSemVinculo.success).toBe(false)

    const alunoSemFinanceiro = createPessoaSchema.safeParse({
      nomeCompleto: 'Pedro Aluno',
      classificacoes: ['aluno'],
      dadosAluno: {
        vinculos: [
          {
            responsavelId: 'resp-1',
            grauParentesco: 'Mãe',
            responsavelFinanceiro: false,
            responsavelPedagogico: true,
            autorizadoRetirada: true,
          },
        ],
      },
    })
    expect(alunoSemFinanceiro.success).toBe(false)

    const alunoValido = createPessoaSchema.safeParse({
      nomeCompleto: 'Pedro Aluno',
      classificacoes: ['aluno'],
      dadosAluno: {
        vinculos: [
          {
            responsavelId: 'resp-1',
            grauParentesco: 'Mãe',
            responsavelFinanceiro: true,
            responsavelPedagogico: true,
            autorizadoRetirada: true,
          },
        ],
      },
    })
    expect(alunoValido.success).toBe(true)
  })

  it('deve validar dados completos de um responsável financeiro existente no banco', () => {
    const incompleto = validateResponsavelFinanceiroCompleto({
      nomeCompleto: 'Carlos',
      cpf: null,
      endereco: null,
      contatos: [],
    })
    expect(incompleto.valid).toBe(false)
    expect(incompleto.errors.length).toBeGreaterThanOrEqual(3)

    const completo = validateResponsavelFinanceiroCompleto({
      nomeCompleto: 'Carlos Eduardo',
      cpf: '52998224725',
      endereco: enderecoValido,
      contatos: [{ tipo: 'celular', valor: '11988887777' }],
    })
    expect(completo.valid).toBe(true)
  })

  it('deve rejeitar CPF inválido em updatePessoaSchema', () => {
    const res = updatePessoaSchema.safeParse({
      cpf: '111.111.111-11',
    })
    expect(res.success).toBe(false)
  })
})
