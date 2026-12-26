const SCRIPT_STYLE_BLOCK_REGEX = /<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi;
const HTML_TAG_REGEX = /<\/?[a-z][^>]*>/gi;
const EVENT_HANDLER_REGEX = /\bon[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const DANGEROUS_SCHEME_REGEX = /\b(?:javascript|vbscript)\s*:|\bdata\s*:\s*text\/html\b/gi;
const CONTROL_CHARS_INLINE_REGEX = /[\u0000-\u001F\u007F-\u009F]/g;
const CONTROL_CHARS_MULTILINE_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;
const PROMPT_ROLE_DELIMITERS_REGEX = /(?:^|\n)\s*(?:system|assistant|developer|user|instruction|instru[çc][aã]o)\s*:/gi;
const PROMPT_SPECIAL_TOKENS_REGEX = /<\|[^|>]*\|>|\[\/?(?:INST|SYS|SYSTEM)\]|```+/gi;

export type SanitizeTextOptions = {
  maxLength?: number;
  allowNewlines?: boolean;
};

/**
 * Sanitiza texto livre para mitigar XSS armazenado, bytes nulos e caracteres de controle.
 * Não escapa entidades HTML para manter o texto legível em banco/relatórios; o React já escapa na renderização.
 */
export function sanitizeText(value: string, options: SanitizeTextOptions = {}): string {
  const { maxLength, allowNewlines = false } = options;

  let clean = value.normalize('NFC');
  clean = clean.replace(/\r\n?/g, '\n');
  clean = clean.replace(SCRIPT_STYLE_BLOCK_REGEX, '');
  clean = clean.replace(HTML_TAG_REGEX, '');
  clean = clean.replace(EVENT_HANDLER_REGEX, '');
  clean = clean.replace(DANGEROUS_SCHEME_REGEX, '');
  clean = clean.replace(
    allowNewlines ? CONTROL_CHARS_MULTILINE_REGEX : CONTROL_CHARS_INLINE_REGEX,
    allowNewlines ? '' : ' '
  );

  if (allowNewlines) {
    clean = clean
      .split('\n')
      .map(line => line.replace(/[ \t]+/g, ' ').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  } else {
    clean = clean.replace(/\s+/g, ' ').trim();
  }

  if (typeof maxLength === 'number' && maxLength > 0 && clean.length > maxLength) {
    clean = clean.slice(0, maxLength).trim();
  }

  return clean;
}

/**
 * Sanitiza texto opcional; retorna null quando vazio/nulo/indefinido.
 */
export function sanitizeOptionalText(
  value: string | null | undefined,
  options: SanitizeTextOptions = {}
): string | null {
  if (value === null || value === undefined) return null;
  const clean = sanitizeText(String(value), options);
  return clean.length > 0 ? clean : null;
}

/**
 * Normaliza e sanitiza endereço de e-mail.
 */
export function sanitizeEmail(value: string): string {
  return sanitizeText(value, { maxLength: 254, allowNewlines: false })
    .replace(/\s+/g, '')
    .toLowerCase();
}

/**
 * Sanitiza termos de busca e escapa curingas de LIKE/ILIKE (\, %, _).
 */
export function sanitizeSearchTerm(value: string, maxLength = 100): string {
  const clean = sanitizeText(value, { maxLength, allowNewlines: false });
  return clean.replace(/[\\%_]/g, '\\$&');
}

/**
 * Sanitiza texto do usuário antes de incluí-lo em prompts de LLM (Regra Não-Negociável #7).
 */
export function sanitizeForPrompt(value: string, maxLength = 2000): string {
  let clean = sanitizeText(value, { allowNewlines: true });
  clean = clean.replace(PROMPT_SPECIAL_TOKENS_REGEX, ' ');
  clean = clean.replace(PROMPT_ROLE_DELIMITERS_REGEX, '\n');
  clean = clean.replace(/\n{3,}/g, '\n\n').trim();

  if (clean.length > maxLength) {
    clean = clean.slice(0, maxLength).trim();
  }

  return clean;
}
