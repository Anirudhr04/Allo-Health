import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic'; // Ensures Vercel doesn't aggressively cache real-time inventory

export async function GET() {
  try {
    const products = await prisma.product.findMany({
      include: {
        // This pulls in the related inventory rows and the warehouse details for each product
        inventory: {
          include: {
            warehouse: true,
          }
        }
      }
    });

    // Flatten and map the data into the exact structure our frontend CatalogPage expects
    const formattedProducts = products.flatMap((product) =>
      product.inventory.map((inv) => ({
        productId: product.id,
        warehouseId: inv.warehouse_id,
        productName: product.name,
        warehouseName: inv.warehouse.name,
        price: Number(product.price), // Prisma returns Decimals as objects, so we cast to Number
        availableStock: inv.total_units - inv.reserved_units,
      }))
    );

    return NextResponse.json(formattedProducts, { status: 200 });
  } catch (error) {
    console.error('Failed to fetch products:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}