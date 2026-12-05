/** Banco inacessível, mal configurado ou consulta falhou. NUNCA deve virar 404. */
export class CatalogUnavailableError extends Error {
  readonly name = "CatalogUnavailableError";
}

/** Registro existe mas está incompleto/inconsistente (ex.: produto sem variações). */
export class CatalogDataError extends Error {
  readonly name = "CatalogDataError";
}
