const hello = (name: string) => {
  const first = name.trim().split(/\s+/)[0] || "";
  return `Olá${first ? `, ${first}` : ""}!`;
};

export function resetPasswordEmail(input: { name: string; link: string; siteName: string; ttlMinutes: number }) {
  return {
    subject: `Redefinição de senha - ${input.siteName}`,
    text: [
      hello(input.name),
      "",
      `Recebemos um pedido para redefinir a senha da sua conta na ${input.siteName}.`,
      `Para criar uma nova senha, acesse o link abaixo (válido por ${input.ttlMinutes} minutos e de uso único):`,
      "",
      input.link,
      "",
      "Se você não fez esse pedido, ignore este e-mail: sua senha continua a mesma.",
    ].join("\n"),
  };
}

export function verifyEmailEmail(input: { name: string; link: string; siteName: string; ttlHours: number }) {
  return {
    subject: `Confirme seu e-mail - ${input.siteName}`,
    text: [
      hello(input.name),
      "",
      `Para confirmar que este e-mail é seu e concluir o cadastro na ${input.siteName}, acesse o link abaixo`,
      `(válido por ${input.ttlHours} horas e de uso único):`,
      "",
      input.link,
      "",
      "Se você não criou uma conta, ignore este e-mail.",
    ].join("\n"),
  };
}

/** Alguém tentou cadastrar um e-mail que já tem conta. O site responde igual nos dois casos; só o dono fica sabendo. */
export function alreadyRegisteredEmail(input: { name: string; loginLink: string; resetLink: string; siteName: string }) {
  return {
    subject: `Você já tem uma conta - ${input.siteName}`,
    text: [
      hello(input.name),
      "",
      `Alguém tentou criar uma conta na ${input.siteName} com este e-mail, mas ele já está cadastrado.`,
      "",
      `Se foi você, entre por aqui: ${input.loginLink}`,
      `Esqueceu a senha? Crie uma nova aqui: ${input.resetLink}`,
      "",
      "Se não foi você, ignore este e-mail: nada foi alterado na sua conta.",
    ].join("\n"),
  };
}

/** Aviso aos administradores quando uma conta passa a ser ADMIN. */
export function newAdminEmail(input: { adminName: string; adminEmail: string; siteName: string; when: string }) {
  return {
    subject: `Novo administrador no painel - ${input.siteName}`,
    text: [
      "Olá!",
      "",
      `A conta ${input.adminName} <${input.adminEmail}> passou a ser ADMINISTRADORA do painel da ${input.siteName} em ${input.when}.`,
      "",
      "Se você não reconhece essa pessoa, remova o e-mail dela da variável ADMIN_EMAILS e rebaixe a conta com:",
      `  npm run user:role -- ${input.adminEmail} CUSTOMER`,
    ].join("\n"),
  };
}
