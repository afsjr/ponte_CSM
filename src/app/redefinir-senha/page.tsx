import { sendResetLink } from './actions'
import { LucideGraduationCap, LucideAlertCircle, LucideCheckCircle, LucideArrowLeft } from 'lucide-react'
import Link from 'next/link'

const fieldClass =
  'w-full px-4 py-3 rounded-lg border border-gray-200 bg-white text-gray-900 placeholder:text-gray-400 focus:border-[var(--color-csm-red)] focus:ring-2 focus:ring-[var(--color-csm-red)]/20 transition-colors outline-none'

export default async function RedefinirSenhaPage(props: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const searchParams = await props.searchParams;
  const error = searchParams?.error as string | undefined;
  const success = searchParams?.success === 'true';

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50/50 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8 border border-gray-100">

        <Link href="/login" className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-[var(--color-csm-red)] transition-colors mb-6">
          <LucideArrowLeft size={16} />
          <span>Voltar para o Login</span>
        </Link>

        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 bg-[var(--color-csm-red)] text-white rounded-2xl flex items-center justify-center mb-4 shadow-lg shadow-red-200 ring-2 ring-[var(--color-csm-yellow)]">
            <LucideGraduationCap size={32} />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Recuperar Senha</h1>
          <p className="text-gray-500 text-sm mt-2 text-center">
            Digite seu e-mail cadastrado e enviaremos um link para você redefinir sua senha.
          </p>
        </div>

        {error && (
          <div role="alert" aria-live="polite" className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
            <LucideAlertCircle className="text-red-500 shrink-0 mt-0.5" size={20} />
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        {success ? (
          <div role="status" aria-live="polite" className="p-6 bg-green-50 border border-green-200 rounded-xl text-center">
            <div className="mx-auto w-12 h-12 bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-3">
              <LucideCheckCircle size={24} />
            </div>
            <h3 className="text-green-800 font-semibold mb-2">Link Enviado!</h3>
            <p className="text-sm text-green-700">
              Verifique a caixa de entrada do seu e-mail para continuar a redefinição de senha. Lembre-se de checar a caixa de spam.
            </p>
          </div>
        ) : (
          <form className="flex flex-col gap-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="email">
                E-mail
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="seu@email.com"
                className={fieldClass}
              />
            </div>

            <button
              formAction={sendResetLink}
              className="w-full bg-[var(--color-csm-red)] hover:bg-red-700 text-white font-medium py-3 rounded-lg transition-colors shadow-md shadow-red-200 mt-2"
            >
              Enviar link de recuperação
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
