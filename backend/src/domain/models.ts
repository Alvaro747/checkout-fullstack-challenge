/**
 * Modelos del negocio. TypeScript puro: no importa Nest, Prisma ni nada de infraestructura.
 * Los montos siempre van en centavos (enteros) para evitar errores de redondeo.
 */

export const CURRENCY = 'COP';

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string;
  imageUrl: string;
  priceInCents: number;
  currency: string;
  stock: number;
}
