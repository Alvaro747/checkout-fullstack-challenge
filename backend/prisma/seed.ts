import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

// Catálogo de la tienda de ejemplo. Precios en centavos de COP ($189.900 = 18_990_000).
// Es idempotente y NO destructivo: solo crea los productos que falten, así correrlo en cada
// despliegue nunca borra el efecto de las compras. Con --reset (npm run db:seed:reset)
// restaura precios y stock iniciales; pensado solo para desarrollo local.
const products = [
  {
    sku: 'MOL-CER-01',
    name: 'Molino manual cerámico',
    description:
      'Muelas cerámicas ajustables en 18 pasos, del espresso a la prensa francesa. Capacidad de 30 g.',
    imageUrl: '/images/products/molino-manual.webp',
    priceInCents: 18_990_000,
    stock: 12,
  },
  {
    sku: 'PRE-FRA-600',
    name: 'Prensa francesa 600 ml',
    description:
      'Vidrio borosilicato y filtro de acero de doble malla. Cuatro tazas en cuatro minutos.',
    imageUrl: '/images/products/prensa-francesa.webp',
    priceInCents: 12_990_000,
    stock: 8,
  },
  {
    sku: 'HER-CIS-01',
    name: 'Hervidor cuello de cisne',
    description:
      'Pico de precisión para métodos de filtrado, termómetro integrado y capacidad de 1 litro.',
    imageUrl: '/images/products/hervidor-cisne.webp',
    priceInCents: 24_990_000,
    stock: 2,
  },
  {
    sku: 'GOT-V60-40',
    name: 'Gotero V60 + 40 filtros',
    description:
      'Gotero cónico de cerámica para 1 a 4 tazas, con 40 filtros de papel incluidos.',
    imageUrl: '/images/products/gotero-v60.webp',
    priceInCents: 7_990_000,
    stock: 15,
  },
  {
    sku: 'BAS-TMP-01',
    name: 'Báscula con temporizador',
    description:
      'Precisión de 0,1 g y temporizador automático para controlar cada extracción.',
    imageUrl: '/images/products/bascula-temporizador.webp',
    priceInCents: 15_990_000,
    stock: 20,
  },
];

async function main(): Promise<void> {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  const reset = process.argv.includes('--reset');
  try {
    for (const product of products) {
      await prisma.product.upsert({
        where: { sku: product.sku },
        update: reset ? product : {},
        create: product,
      });
    }
    console.log(
      `Seed completo: ${products.length} productos${reset ? ' (stock restaurado)' : ''}.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
