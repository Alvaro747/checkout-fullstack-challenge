/** Puerto del generador de números de transacción. */
export const REFERENCE_GENERATOR = Symbol('ReferenceGenerator');

export interface ReferenceGenerator {
  /** Número de transacción visible para el cliente, p. ej. TX-8F2K91QZ. */
  next(): string;
}
