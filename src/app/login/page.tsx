import { login } from './actions'
import { LucideGraduationCap, LucideAlertCircle } from 'lucide-react'
import Link from 'next/link'

const fieldClass =
  'w-full px-4 py-3 rounded-lg border border-gray-200 bg-white text-gray-900 placeholder:text-gray-400 focus:border-[var(--color-csm-red)] focus:ring-2 focus:ring-[var(--color-csm-red)]/20 transition-colors outline-none'

export default async function LoginPage(props: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const searchParams = await props.searchParams;
  const error = searchParams?.error as string | undefined;
  const motivo = searchParams?.motivo as string | undefined;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50/50 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8 border border-gray-100">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 bg-[var(--color-csm-red)] text-white rounded-2xl flex items-center justify-center mb-4 shadow-lg shadow-red-200 ring-2 ring-[var(--color-csm-yellow)]">
            <LucideGraduationCap size={32} />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">CSM | Gestão Escolar</h1>
          <p className="text-gray-500 text-sm mt-2 text-center">
            Acesse o portal da Secretaria, Corpo Docente ou Administração.
          </p>
        </div>

        {motivo === 'inatividade' && !error && (
          <div role="status" aria-live="polite" className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
            <LucideAlertCircle className="text-amber-600 shrink-0 mt-0.5" size={20} />
            <p className="text-sm text-amber-900">
              Sua sessão foi encerrada automaticamente após 5 minutos de inatividade por segurança. Faça login novamente para continuar.
            </p>
          </div>
        )}

        {error && (
          <div role="alert" aria-live="polite" className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
            <LucideAlertCircle className="text-red-500 shrink-0 mt-0.5" size={20} />
            <p className="text-sm text-red-700">
              {error === 'Invalid credentials' ? 'E-mail ou senha incorretos.' : error}
            </p>
          </div>
        )}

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
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="password">
              Senha
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              className={fieldClass}
            />
            <div className="flex justify-end mt-2">
              <Link href="/redefinir-senha" className="text-sm font-medium text-[var(--color-csm-red)] hover:text-red-700 transition-colors">
                Esqueceu a senha?
              </Link>
            </div>
          </div>
          <button
            formAction={login}
            className="w-full bg-[var(--color-csm-red)] hover:bg-red-700 text-white font-medium py-3 rounded-lg transition-colors shadow-md shadow-red-200 mt-2"
          >
            Entrar no Sistema
          </button>

          <div className="relative flex items-center py-2">
            <div className="flex-grow border-t border-gray-200"></div>
            <span className="flex-shrink-0 mx-4 text-gray-400 text-sm">ou</span>
            <div className="flex-grow border-t border-gray-200"></div>
          </div>

          <Link
            href="/signup"
            className="w-full text-center bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 font-medium py-3 rounded-lg transition-colors"
          >
            Criar conta de acesso
          </Link>

          <div className="mt-2 bg-slate-50 p-4 rounded-xl border border-slate-200 flex items-start gap-3">
            <div className="text-[var(--color-csm-red)] shrink-0 mt-0.5">ℹ️</div>
            <div className="text-sm text-slate-700">
              <span className="font-semibold block mb-1 text-slate-900">Dúvidas sobre o sistema?</span>
              Conheça os perfis de acesso e recursos da plataforma. <Link href="/apresentacao" className="text-[var(--color-csm-red)] underline font-medium hover:text-red-700">Acessar Guia de Treinamento &rarr;</Link>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
