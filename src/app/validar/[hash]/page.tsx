import { headers } from 'next/headers';
import Link from 'next/link';
import {
  LucideShieldCheck,
  LucideShieldAlert,
  LucideShieldX,
  LucideSearchX,
  LucideClock,
  LucideArrowLeft,
  LucideGraduationCap,
} from 'lucide-react';
import { validarDocumentoPublico } from '@/lib/security/validar-documento';

export const dynamic = 'force-dynamic';

export default async function ValidarDocumentoHashPage({
  params,
}: {
  params: Promise<{ hash: string }>;
}) {
  const { hash } = await params;
  const headersList = await headers();
  const ip = headersList.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '127.0.0.1';

  const resultado = await validarDocumentoPublico(hash, ip);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-red-50 text-[#b91c1c] flex items-center justify-center">
              <LucideGraduationCap size={22} aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Validação Oficial
              </p>
              <h1 className="text-base sm:text-lg font-bold text-slate-900">
                Colégio Santa Mônica
              </h1>
            </div>
          </div>

          <Link
            href="/validar"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <LucideArrowLeft size={16} aria-hidden="true" />
            Nova consulta
          </Link>
        </div>

        {resultado.status === 'rate_limited' && (
          <div
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 p-5 flex items-start gap-3"
          >
            <LucideClock size={24} className="text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="font-bold text-amber-900">Muitas consultas em sequência</h2>
              <p className="text-sm text-amber-800 mt-1">
                Aguarde alguns instantes antes de realizar uma nova verificação de documento.
              </p>
            </div>
          </div>
        )}

        {resultado.status === 'nao_encontrado' && (
          <div
            role="alert"
            className="rounded-xl border border-slate-200 bg-slate-50 p-5 flex items-start gap-3"
          >
            <LucideSearchX size={24} className="text-slate-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="font-bold text-slate-900">Documento não encontrado</h2>
              <p className="text-sm text-slate-600 mt-1">
                Não localizamos nenhum documento emitido com o código informado. Confira se os 64
                caracteres foram copiados corretamente.
              </p>
            </div>
          </div>
        )}

        {(resultado.status === 'valido' ||
          resultado.status === 'revogado' ||
          resultado.status === 'adulterado') && (
          <div className="space-y-5">
            {resultado.status === 'valido' && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 flex items-start gap-3">
                <LucideShieldCheck
                  size={28}
                  className="text-emerald-700 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-lg font-bold text-emerald-900">Documento Autêntico</h2>
                  <p className="text-sm text-emerald-800 mt-0.5">
                    {resultado.ehLegado
                      ? 'Registro localizado e ativo (emissão legada v1 — sem snapshot congelado).'
                      : 'Assinatura HMAC-SHA256 íntegra e snapshot imutável confirmado.'}
                  </p>
                </div>
              </div>
            )}

            {resultado.status === 'revogado' && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 p-5 flex items-start gap-3"
              >
                <LucideShieldAlert
                  size={28}
                  className="text-red-700 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-lg font-bold text-red-900">DOCUMENTO REVOGADO</h2>
                  <p className="text-sm text-red-800 mt-0.5">
                    Este documento foi invalidado pela instituição
                    {resultado.revogadoEm
                      ? ` em ${new Date(resultado.revogadoEm).toLocaleString('pt-BR')}`
                      : ''}
                    . Não utilize este exemplar como comprovante válido.
                  </p>
                </div>
              </div>
            )}

            {resultado.status === 'adulterado' && (
              <div
                role="alert"
                className="rounded-xl border border-red-400 bg-red-100 p-5 flex items-start gap-3"
              >
                <LucideShieldX
                  size={28}
                  className="text-red-800 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-lg font-bold text-red-950">Integridade Comprometida</h2>
                  <p className="text-sm text-red-900 mt-0.5">
                    A assinatura criptográfica não confere com o snapshot armazenado. Procure a
                    secretaria escolar para confirmação presencial.
                  </p>
                </div>
              </div>
            )}

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Tipo de Documento
                </dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{resultado.tipoLabel}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Unidade Emissora
                </dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{resultado.unidadeNome}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Titular (mascarado)
                </dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{resultado.alunoMascarado}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  CPF (mascarado)
                </dt>
                <dd className="font-semibold text-slate-900 mt-0.5">
                  {resultado.cpfMascarado ?? 'Não informado'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Emitido em
                </dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {new Date(resultado.geradoEm).toLocaleString('pt-BR')}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Versão da Assinatura
                </dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {resultado.ehLegado ? 'Legado v1' : `Imutável v${resultado.signatureVersion} (HMAC-SHA256)`}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Código de Autenticidade
                </dt>
                <dd className="font-mono text-xs text-slate-800 break-all mt-1">
                  {resultado.hashVerificacao}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}
