export function stripCpf(cpf: string): string {
  return (cpf || '').replace(/\D/g, '')
}

export function isValidCpf(cpf: string): boolean {
  const digits = stripCpf(cpf)
  if (digits.length !== 11) return false

  // Rejeita sequências de dígitos repetidos (000..., 111..., etc.)
  if (/^(\d)\1{10}$/.test(digits)) return false

  const calcDigit = (sliceLen: number): number => {
    let sum = 0
    for (let i = 0; i < sliceLen; i++) {
      sum += Number(digits[i]) * (sliceLen + 1 - i)
    }
    const mod = (sum * 10) % 11
    return mod === 10 ? 0 : mod
  }

  const d1 = calcDigit(9)
  const d2 = calcDigit(10)
  return d1 === Number(digits[9]) && d2 === Number(digits[10])
}

export function formatCpf(cpf: string): string {
  const digits = stripCpf(cpf)
  if (digits.length !== 11) return cpf
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`
}
