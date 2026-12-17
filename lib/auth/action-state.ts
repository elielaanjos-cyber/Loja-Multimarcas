/** Estado devolvido pelas Server Actions aos formulários (useActionState). Arquivo à parte: módulos "use server" só exportam funções. */
export interface FormState {
  ok?: boolean;
  message?: string;
  fieldErrors?: Record<string, string[]>;
  /** Valores a repovoar (nunca senhas). */
  values?: Record<string, string>;
  /** Códigos de recuperação da verificação em duas etapas, mostrados UMA vez logo depois de ativar. */
  recoveryCodes?: string[];
}
