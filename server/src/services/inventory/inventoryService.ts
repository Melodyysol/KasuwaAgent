import { StockMovementType } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { ConflictError, NotFoundError, ValidationError } from '../../utils/errors.js';
import { formatNaira, normalizeText, parseAliases, serializeAliases } from '../../utils/format.js';

export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

export interface ProductDTO {
  id: number;
  name: string;
  aliases: string[];
  unit: string;
  priceNaira: number;
  stockQty: number;
  lowStockLimit: number;
  stockStatus: StockStatus;
  isLowStock: boolean;
  isOutOfStock: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function computeStockStatus(stockQty: number, lowStockLimit: number): StockStatus {
  if (stockQty <= 0) return 'OUT_OF_STOCK';
  if (stockQty <= lowStockLimit) return 'LOW_STOCK';
  return 'IN_STOCK';
}

export function toProductDTO(product: {
  id: number;
  name: string;
  aliases: string;
  unit: string;
  priceNaira: number;
  stockQty: number;
  lowStockLimit: number;
  createdAt: Date;
  updatedAt: Date;
}): ProductDTO {
  const stockStatus = computeStockStatus(product.stockQty, product.lowStockLimit);
  return {
    id: product.id,
    name: product.name,
    aliases: parseAliases(product.aliases),
    unit: product.unit,
    priceNaira: product.priceNaira,
    stockQty: product.stockQty,
    lowStockLimit: product.lowStockLimit,
    stockStatus,
    isLowStock: product.stockQty <= product.lowStockLimit,
    isOutOfStock: product.stockQty <= 0,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

export async function listProducts(filters?: {
  search?: string;
  status?: 'ALL' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'IN_STOCK';
}): Promise<ProductDTO[]> {
  const rows = await prisma.product.findMany({
    orderBy: [{ name: 'asc' }],
  });

  let products = rows.map(toProductDTO);

  if (filters?.search && filters.search.trim().length > 0) {
    const q = normalizeText(filters.search);
    products = products.filter((p) => {
      const nameMatch = normalizeText(p.name).includes(q);
      const unitMatch = normalizeText(p.unit).includes(q);
      const aliasMatch = p.aliases.some((alias) => normalizeText(alias).includes(q));
      return nameMatch || unitMatch || aliasMatch;
    });
  }

  if (filters?.status && filters.status !== 'ALL') {
    products = products.filter((p) => {
      if (filters.status === 'LOW_STOCK') return p.isLowStock;
      if (filters.status === 'OUT_OF_STOCK') return p.isOutOfStock;
      if (filters.status === 'IN_STOCK') return p.stockStatus === 'IN_STOCK';
      return true;
    });
  }

  return products;
}

export async function getProductById(id: number): Promise<ProductDTO> {
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product) {
    throw new NotFoundError(`Product with ID ${id} was not found.`);
  }
  return toProductDTO(product);
}

const STOP_WORDS = new Set([
  'of',
  'the',
  'a',
  'an',
  'and',
  'in',
  'for',
  'to',
  'do',
  'you',
  'have',
  'how',
  'much',
  'be',
  'is',
  'are',
  'give',
  'me',
  'want',
  'wan',
  'buy',
  'abeg',
  'please',
  'elo',
  'ni',
]);

export interface InventorySearchResult {
  query: string;
  matches: Array<{
    id: number;
    name: string;
    unit: string;
    priceNaira: number;
    stockQty: number;
    lowStockLimit: number;
    stockStatus: StockStatus;
    aliases: string[];
    matchScore: number;
  }>;
  ambiguous: boolean;
  message: string;
}

export async function searchInventory(query: string): Promise<InventorySearchResult> {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) {
    return {
      query,
      matches: [],
      ambiguous: false,
      message: 'Empty search query provided.',
    };
  }

  const allProducts = await listProducts();
  const queryTokens = normalizedQuery
    .split(' ')
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));

  const scored = allProducts
    .map((product) => {
      const normName = normalizeText(product.name);
      const normUnit = normalizeText(product.unit);
      const normAliases = product.aliases.map(normalizeText);

      let score = 0;
      const isExactName = normName === normalizedQuery;
      const isExactAlias = normAliases.includes(normalizedQuery);

      if (isExactName) {
        score += 120;
      } else if (isExactAlias) {
        score += 100;
      }

      if (normName.includes(normalizedQuery)) {
        score += 60;
      }

      if (normUnit.includes(normalizedQuery)) {
        score += 45;
      }

      if (normAliases.some((alias) => alias.includes(normalizedQuery) || normalizedQuery.includes(alias))) {
        score += 50;
      }

      for (const token of queryTokens) {
        if (normName.includes(token)) score += 20;
        if (normUnit.includes(token)) score += 10;
        if (normAliases.some((a) => a.includes(token))) score += 18;
      }

      return { product, score, isExactName, isExactAlias };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const topEntry = scored[0];
  const topScore = topEntry?.score ?? 0;
  // Consider ambiguous if multiple distinct products score closely and top match isn't an exact product name/alias
  const closeMatches = scored.filter((s) => s.score >= Math.max(20, topScore * 0.4));
  const ambiguous = closeMatches.length > 1 && !(topEntry?.isExactName || topEntry?.isExactAlias);

  const matches = scored.map(({ product, score }) => ({
    id: product.id,
    name: product.name,
    unit: product.unit,
    priceNaira: product.priceNaira,
    stockQty: product.stockQty,
    lowStockLimit: product.lowStockLimit,
    stockStatus: product.stockStatus,
    aliases: product.aliases,
    matchScore: score,
  }));

  let message = `Found ${matches.length} matching product(s).`;
  if (matches.length === 0) {
    message = `No product in inventory matched "${query}".`;
  } else if (ambiguous) {
    message = `Multiple products matched "${query}". Verify exact product and unit with the customer.`;
  }

  return {
    query,
    matches,
    ambiguous,
    message,
  };
}

export async function getLowStockAlerts(): Promise<ProductDTO[]> {
  const products = await listProducts();
  return products
    .filter((p) => p.stockQty <= p.lowStockLimit)
    .sort((a, b) => a.stockQty - b.stockQty);
}

export async function createProduct(input: {
  name: string;
  aliases: string[];
  unit: string;
  priceNaira: number;
  stockQty: number;
  lowStockLimit: number;
}): Promise<ProductDTO> {
  if (!Number.isInteger(input.priceNaira) || input.priceNaira <= 0) {
    throw new ValidationError('priceNaira must be a positive integer.');
  }
  if (!Number.isInteger(input.stockQty) || input.stockQty < 0) {
    throw new ValidationError('stockQty must be a non-negative integer.');
  }
  if (!Number.isInteger(input.lowStockLimit) || input.lowStockLimit < 0) {
    throw new ValidationError('lowStockLimit must be a non-negative integer.');
  }

  // Normalize the input name for comparison
  const normalizedName = normalizeText(input.name);
  
  // Find existing product with normalized name matching
  const allProducts = await prisma.product.findMany();
  const existing = allProducts.find(
    (p) => normalizeText(p.name) === normalizedName
  );

  if (existing) {
    // Product with same normalized name exists
    if (existing.priceNaira === input.priceNaira) {
      // Same price - return existing product with explanation
      throw new ConflictError(
        `Product "${existing.name}" already exists with the same price of ${formatNaira(input.priceNaira)}.`,
        {
          productId: existing.id,
          existingProductName: existing.name,
          existingPrice: existing.priceNaira,
          action: 'USE_EXISTING'
        }
      );
    } else {
      // Different price - return both prices for vendor decision
      throw new ConflictError(
        `Product "${existing.name}" already exists but with a different price.`,
        {
          productId: existing.id,
          existingProductName: existing.name,
          existingPrice: existing.priceNaira,
          proposedPrice: input.priceNaira,
          action: 'PRICE_CONFLICT'
        }
      );
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: {
        name: input.name.trim(),
        aliases: serializeAliases(input.aliases),
        unit: input.unit.trim(),
        priceNaira: input.priceNaira,
        stockQty: input.stockQty,
        lowStockLimit: input.lowStockLimit,
      },
    });

    if (input.stockQty > 0) {
      await tx.stockMovement.create({
        data: {
          productId: product.id,
          type: StockMovementType.RESTOCK,
          quantity: input.stockQty,
          note: 'Initial stock on product creation',
        },
      });
    }

    return product;
  });

  return toProductDTO(created);
}

export async function updateProduct(
  id: number,
  input: {
    name?: string;
    aliases?: string[];
    unit?: string;
    lowStockLimit?: number;
    stockQty?: number;
    adjustmentNote?: string;
  },
): Promise<ProductDTO> {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.product.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError(`Product with ID ${id} was not found.`);
    }

    if (input.lowStockLimit !== undefined && (!Number.isInteger(input.lowStockLimit) || input.lowStockLimit < 0)) {
      throw new ValidationError('lowStockLimit must be a non-negative integer.');
    }

    if (input.stockQty !== undefined && (!Number.isInteger(input.stockQty) || input.stockQty < 0)) {
      throw new ValidationError('stockQty cannot be negative.');
    }

    const product = await tx.product.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.aliases !== undefined ? { aliases: serializeAliases(input.aliases) } : {}),
        ...(input.unit !== undefined ? { unit: input.unit.trim() } : {}),
        ...(input.lowStockLimit !== undefined ? { lowStockLimit: input.lowStockLimit } : {}),
        ...(input.stockQty !== undefined ? { stockQty: input.stockQty } : {}),
      },
    });

    if (input.stockQty !== undefined && input.stockQty !== existing.stockQty) {
      const delta = input.stockQty - existing.stockQty;
      await tx.stockMovement.create({
        data: {
          productId: id,
          type: StockMovementType.ADJUSTMENT,
          quantity: delta,
          note:
            input.adjustmentNote?.trim() ||
            `Stock adjusted from ${existing.stockQty} to ${input.stockQty}`,
        },
      });
    }

    return product;
  });

  return toProductDTO(updated);
}

export async function updateProductPrice(id: number, priceNaira: number): Promise<ProductDTO> {
  if (!Number.isInteger(priceNaira) || priceNaira <= 0) {
    throw new ValidationError('priceNaira must be a positive integer.');
  }

  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError(`Product with ID ${id} was not found.`);
  }

  const updated = await prisma.product.update({
    where: { id },
    data: { priceNaira },
  });

  return toProductDTO(updated);
}

export async function restockProduct(
  id: number,
  quantity: number,
  note?: string,
): Promise<ProductDTO> {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new ValidationError('Restock quantity must be a positive integer.');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.product.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError(`Product with ID ${id} was not found.`);
    }

    const product = await tx.product.update({
      where: { id },
      data: {
        stockQty: {
          increment: quantity,
        },
      },
    });

    await tx.stockMovement.create({
      data: {
        productId: id,
        type: StockMovementType.RESTOCK,
        quantity,
        note: note?.trim() || `Restocked +${quantity} ${existing.unit}(s)`,
      },
    });

    return product;
  });

  return toProductDTO(updated);
}

export async function listStockMovements(options?: {
  productId?: number;
  limit?: number;
}) {
  const limit = Math.min(Math.max(options?.limit ?? 50, 1), 200);
  return prisma.stockMovement.findMany({
    where: options?.productId ? { productId: options.productId } : undefined,
    include: {
      product: {
        select: {
          id: true,
          name: true,
          unit: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
}
