export const INPUT_LIMITS = {
  MEMBER_NAME: 60,
  DIVISION: 60,
  SUGGESTION_TEXT: 500,
  TREASURER_NAME: 60,
  PIN: 32,
  ORDER_ID: 64,
  MIN_AMOUNT: 1000,
  MAX_AMOUNT: 100_000_000,
  MAX_EXPECTED_TOTAL: 1_000_000_000,
} as const;

export const ORDER_ID_REGEX = /^CWU-\d{10,16}-[A-F0-9]{6}$/;
export const WEBHOOK_ORDER_ID_REGEX = /^[A-Za-z0-9_-]{4,100}$/;

const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const ZERO_WIDTH_REGEX = /[\u200B-\u200D\uFEFF]/g;
const SAFE_NAME_REGEX = /^[a-zA-Z0-9\s.,'()-]+$/;

const DANGEROUS_PATTERNS: Array<{ regex: RegExp; reason: string }> = [
  {
    regex: /[<>]/,
    reason: 'Karakter tag HTML (< atau >) tidak diizinkan.',
  },
  {
    regex: /<\s*\?|\?>|<%|%>/i,
    reason: 'Sintaks kode PHP/server-side tidak diizinkan.',
  },
  {
    regex: /\b(javascript|vbscript|data\s*:\s*text\/html|data\s*:\s*application)\s*:/i,
    reason: 'Skema script berbahaya tidak diizinkan.',
  },
  {
    regex: /\bon(click|load|error|mouseover|focus|blur|submit|input|change)\s*=/i,
    reason: 'Atribut event handler HTML tidak diizinkan.',
  },
  {
    regex: /\b(document\.cookie|window\.location|localStorage|sessionStorage)\b/i,
    reason: 'Akses DOM/script berbahaya tidak diizinkan.',
  },
  {
    regex: /\{\{[\s\S]*\}\}|\$\{[\s\S]*\}/,
    reason: 'Sintaks template injection tidak diizinkan.',
  },
  {
    regex:
      /\b(eval|exec|system|shell_exec|passthru|proc_open|popen|base64_decode|phpinfo|assert|create_function)\s*\(/i,
    reason: 'Pemanggilan fungsi eksekusi kode tidak diizinkan.',
  },
  {
    regex:
      /\.(php\d?|phtml|phar|html?|xhtml|shtml|jsp|jspx|asp|aspx|exe|sh|bash|bat|cmd|ps1|vbs|cgi|pl|py|rb|htaccess|htpasswd|env|sql)\b/i,
    reason: 'Nama atau ekstensi file skrip/sistem (.php, .html, .sql, dll) tidak diizinkan.',
  },
  {
    regex: /\.\.[\\/]/,
    reason: 'Pola path traversal tidak diizinkan.',
  },
  {
    regex:
      /\bunion\s+(all\s+)?select\b|\bselect\b[\s\S]+\bfrom\b|\b(drop|alter|truncate)\s+(table|database|schema|view)\b|\bdelete\s+from\b|\binsert\s+into\b|\bupdate\b[\s\S]+\bset\b/i,
    reason: 'Pola perintah SQL Injection tidak diizinkan.',
  },
  {
    regex:
      /\binformation_schema\b|\b(sleep|benchmark|load_file|pg_sleep|waitfor)\s*\(|\binto\s+(out|dump)file\b/i,
    reason: 'Pola eksploitasi database tidak diizinkan.',
  },
  {
    regex: /--\s|\/\*|\*\/|;\s*(select|drop|delete|insert|update|alter|union|exec|shutdown)\b/i,
    reason: 'Komentar atau chaining query SQL tidak diizinkan.',
  },
  {
    regex: /['"`]\s*(or|and)\s+['"`\d(]|['"`]\s*=\s*['"`]/i,
    reason: 'Pola logika injeksi SQL tidak diizinkan.',
  },
];

export function sanitizeInputText(value: string, allowNewlines = false): string {
  const normalized = value.normalize('NFC').replace(ZERO_WIDTH_REGEX, '');
  if (allowNewlines) {
    return normalized
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  return normalized.replace(/\s+/g, ' ').trim();
}

export function findDangerousPayloadReason(value: string): string | null {
  if (CONTROL_CHARS_REGEX.test(value)) {
    return 'Karakter kontrol terlarang terdeteksi pada input.';
  }

  for (const rule of DANGEROUS_PATTERNS) {
    if (rule.regex.test(value)) {
      return rule.reason;
    }
  }

  return null;
}

export function validateSafeText(
  rawValue: unknown,
  options: {
    label: string;
    min: number;
    max: number;
    allowNewlines?: boolean;
    nameOnly?: boolean;
  }
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof rawValue !== 'string') {
    return { ok: false, error: `${options.label} harus berupa teks.` };
  }

  if (CONTROL_CHARS_REGEX.test(rawValue)) {
    return { ok: false, error: `${options.label} mengandung karakter kontrol tidak valid.` };
  }

  const cleaned = sanitizeInputText(rawValue, Boolean(options.allowNewlines));

  if (cleaned.length < options.min) {
    return {
      ok: false,
      error: `${options.label} minimal ${options.min} karakter.`,
    };
  }

  if (cleaned.length > options.max) {
    return {
      ok: false,
      error: `${options.label} maksimal ${options.max} karakter.`,
    };
  }

  const dangerReason = findDangerousPayloadReason(cleaned);
  if (dangerReason) {
    return {
      ok: false,
      error: `${options.label} ditolak: ${dangerReason}`,
    };
  }

  if (options.nameOnly && !SAFE_NAME_REGEX.test(cleaned)) {
    return {
      ok: false,
      error: `${options.label} hanya boleh berisi huruf, angka, spasi, dan tanda baca standar (. , ' ( ) -).`,
    };
  }

  return { ok: true, value: cleaned };
}

export function isSafeMidtransQrUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'api.midtrans.com' || parsed.hostname === 'api.sandbox.midtrans.com')
    );
  } catch {
    return false;
  }
}
