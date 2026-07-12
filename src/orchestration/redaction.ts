const SECRET_PATTERNS: RegExp[] = [
  /\b(?:sk|ghp|github_pat|xox[baprs])[-_][A-Za-z0-9_-]{12,}\b/g,
  /\bBearer\s+[A-Za-z0-9._~+\/-]+=*\b/gi,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
  /\b(?:password|passwd|token|secret|api[_-]?key)\s*[:=]\s*[^\s,;]+/gi,
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/]+:[^\s@]+@/gi,
];

export function redactSecrets(value: string): string {
  return SECRET_PATTERNS.reduce((result, pattern) => result.replace(pattern, '[REDACTED]'), value);
}

export function assertSecretFree(value: string): void {
  if (redactSecrets(value) !== value) throw new Error('Persisted content contains a secret-like value');
}
