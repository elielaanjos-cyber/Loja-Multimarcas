export type Role = "CUSTOMER" | "ADMIN";

/** ADMIN satisfaz qualquer papel; CUSTOMER só satisfaz CUSTOMER. Base para o futuro painel administrativo. */
export function roleAllows(userRole: Role, required: Role): boolean {
  return required === "CUSTOMER" ? true : userRole === "ADMIN";
}
