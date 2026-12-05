export function resetPasswordEmail(input: { name: string; link: string; siteName: string; ttlMinutes: number }) {
  const first = input.name.trim().split(/\s+/)[0] || "";
  return {
    subject: `Redefinição de senha - ${input.siteName}`,
    text: [
      `Olá${first ? `, ${first}` : ""}!`,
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
