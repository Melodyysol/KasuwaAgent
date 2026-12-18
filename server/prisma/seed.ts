import 'dotenv/config';
import { PrismaClient, StockMovementType } from '@prisma/client';

const prisma = new PrismaClient();

export interface SeedProductInput {
  name: string;
  aliases: string[];
  unit: string;
  priceNaira: number;
  stockQty: number;
  lowStockLimit: number;
}

export const INITIAL_PRODUCTS: SeedProductInput[] = [
  {
    name: '50kg Mama Gold Rice',
    aliases: [
      'rice',
      'mama gold',
      'mama gold rice',
      '50kg rice',
      'bag of rice',
      'iresi',
      'apo iresi',
      'bag rice',
      'foreign rice',
    ],
    unit: '50kg bag',
    priceNaira: 78000,
    stockQty: 12,
    lowStockLimit: 4,
  },
  {
    name: '5L Kings Vegetable Oil',
    aliases: [
      'kings oil',
      'king oil',
      'vegetable oil',
      'groundnut oil',
      'cooking oil',
      '5l oil',
      '5 litre oil',
      'gallon of kings oil',
      'gallon oil',
      'ororo',
      'epo ororo',
      'kegs of oil',
    ],
    unit: '5-litre container',
    priceNaira: 14500,
    stockQty: 14,
    lowStockLimit: 5,
  },
  {
    name: '1 Carton Indomie Bellefull',
    aliases: [
      'indomie',
      'indomie bellefull',
      'bellefull',
      'noodles',
      'carton of indomie',
      'indomie carton',
      'kaaton indomie',
    ],
    unit: 'carton',
    priceNaira: 9200,
    stockQty: 8,
    lowStockLimit: 5,
  },
  {
    name: 'Derica Tin Beans Oloyin',
    aliases: [
      'beans',
      'oloyin',
      'oloyin beans',
      'derica beans',
      'derica tin beans',
      'ewa',
      'ewa oloyin',
      'honey beans',
      'derica',
    ],
    unit: 'derica tin',
    priceNaira: 1800,
    stockQty: 40,
    lowStockLimit: 10,
  },
  {
    name: 'Peak Milk Refill 400g',
    aliases: [
      'peak',
      'peak milk',
      'milk',
      'milk refill',
      'peak 400g',
      'sachet milk',
      'powdered milk',
      'miliki',
    ],
    unit: '400g refill',
    priceNaira: 4500,
    stockQty: 3,
    lowStockLimit: 5,
  },
  {
    name: 'Golden Penny Semovita 5kg',
    aliases: [
      'semo',
      'semovita',
      'golden penny',
      'golden penny semovita',
      '5kg semo',
      'semo 5kg',
      'semolina',
    ],
    unit: '5kg bag',
    priceNaira: 8000,
    stockQty: 10,
    lowStockLimit: 4,
  },
];

export async function seedDatabase(client: PrismaClient = prisma) {
  for (const item of INITIAL_PRODUCTS) {
    const existing = await client.product.findUnique({
      where: { name: item.name },
    });

    if (!existing) {
      const created = await client.product.create({
        data: {
          name: item.name,
          aliases: JSON.stringify(item.aliases),
          unit: item.unit,
          priceNaira: item.priceNaira,
          stockQty: item.stockQty,
          lowStockLimit: item.lowStockLimit,
        },
      });

      await client.stockMovement.create({
        data: {
          productId: created.id,
          type: StockMovementType.RESTOCK,
          quantity: item.stockQty,
          note: 'Initial market inventory seed',
        },
      });
    }
  }
}

const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].endsWith('seed.ts');

if (isDirectRun) {
  seedDatabase()
    .then(async () => {
      const count = await prisma.product.count();
      console.log(`Seed complete. Total products in inventory: ${count}`);
      await prisma.$disconnect();
    })
    .catch(async (error) => {
      console.error('Seed failed:', error);
      await prisma.$disconnect();
      process.exit(1);
    });
}
