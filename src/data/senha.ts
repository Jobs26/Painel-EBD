/**
 * REGRA — alteração de senha (Perfil → Alterar senha), Supabase Auth
 *
 * 1. O usuário logado pede um código: `supabase.auth.reauthenticate()` faz o Supabase
 *    enviar um código de 6 dígitos ao e-mail cadastrado (template "Reauthentication",
 *    com `{{ .Token }}`). O e-mail aparece mascarado na tela: "ad***@painelebd.com".
 * 2. O código vale 5 minutos ("Email OTP Expiration" = 300 s no painel). Pode ser
 *    reenviado depois de 60 segundos (limite do próprio Supabase); o código novo
 *    invalida o anterior.
 * 3. O usuário digita o código: `rpc('conferir_codigo_senha')` confere no servidor sem
 *    gastá-lo (migration `..._conferir_codigo_alterar_senha`). Errou 5 vezes → bloqueado
 *    até pedir outro código (contagem no banco, `tentativas_codigo_senha`). Vencido → pedir outro.
 * 4. Só com o código confirmado o usuário informa: senha atual, nova senha e a
 *    confirmação da nova senha.
 * 5. A nova senha precisa ter no mínimo 8 caracteres, letras e números, ser
 *    diferente da senha atual e igual à confirmação. Senha atual errada → erro
 *    (conferida com `signInWithPassword`).
 * 6. Troca: `updateUser({ password, nonce: código, current_password })`. Deu certo → as
 *    outras sessões da conta são encerradas (`signOut({ scope: 'others' })`) e o usuário
 *    volta ao Perfil com o aviso de sucesso. Ações em `AuthContext` (`enviarCodigoSenha`,
 *    `conferirCodigoSenha`, `alterarSenha`).
 */

export const CODIGO_DIGITOS = 6;
/** Igual ao "Email OTP Expiration" do Supabase (300 s) e à função `conferir_codigo_senha`. */
export const CODIGO_VALIDADE_MS = 5 * 60 * 1000;
export const REENVIO_SEGUNDOS = 60;
/** O limite vale no banco (`conferir_codigo_senha`); aqui só para o texto da tela. */
export const MAX_TENTATIVAS_CODIGO = 5;
export const SENHA_MINIMO = 8;

/** "admin@painelebd.com" → "ad***@painelebd.com" */
export function mascararEmail(email: string) {
  const [usuario, dominio] = email.split('@');
  if (!dominio) return email;
  return `${usuario.slice(0, 2)}***@${dominio}`;
}

export const REQUISITOS_SENHA: { id: string; label: string; ok: (nova: string, atual: string) => boolean }[] = [
  { id: 'tamanho', label: `Pelo menos ${SENHA_MINIMO} caracteres`, ok: (nova) => nova.length >= SENHA_MINIMO },
  { id: 'letras-numeros', label: 'Letras e números', ok: (nova) => /[a-zA-Z]/.test(nova) && /\d/.test(nova) },
  { id: 'diferente', label: 'Diferente da senha atual', ok: (nova, atual) => nova.length > 0 && nova !== atual },
];

export const novaSenhaValida = (nova: string, atual: string) => REQUISITOS_SENHA.every((r) => r.ok(nova, atual));
