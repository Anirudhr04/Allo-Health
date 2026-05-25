import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { acquireLock, releaseLock } from '@/lib/redis';

const reservationSchema = z.object({
  productId: z.string().uuid(),
  warehouseId: z.string().uuid(),
});

export async function POST(request: Request) {
  try {
    // 1. Extract the Idempotency Key from the headers
    const idempotencyKey = request.headers.get('Idempotency-Key') || request.headers.get('x-idempotency-key');

    // 2. IDEMPOTENCY CHECK: If the key exists, check if we already processed this exact request
    if (idempotencyKey) {
      const existingReservation = await prisma.reservation.findUnique({
        where: { idempotency_key: idempotencyKey },
      });

      // If found, return the cached result immediately (Status 200 instead of 201)
      if (existingReservation) {
        return NextResponse.json(existingReservation, { status: 200 });
      }
    }

    const body = await request.json();
    const parsed = reservationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request data' }, { status: 400 });
    }

    const { productId, warehouseId } = parsed.data;
    const lockKey = `lock:inventory:${productId}:${warehouseId}`;

    const locked = await acquireLock(lockKey, 5);
    
    if (!locked) {
      return NextResponse.json(
        { error: 'High traffic. Please try again in a moment.' }, 
        { status: 409 }
      );
    }

    try {
      const result = await prisma.$transaction(async (tx) => {
        const inventory = await tx.inventory.findUnique({
          where: {
            product_id_warehouse_id: {
              product_id: productId,
              warehouse_id: warehouseId,
            }
          }
        });

        if (!inventory) throw new Error('NOT_FOUND');
        if (inventory.total_units - inventory.reserved_units <= 0) throw new Error('OUT_OF_STOCK');

        const expiresAt = new Date();
        expiresAt.setMinutes(expiresAt.getMinutes() + 10);

        await tx.inventory.update({
          where: { id: inventory.id },
          data: { reserved_units: { increment: 1 } },
        });

        // 3. Include the idempotency key when creating the reservation
        const reservation = await tx.reservation.create({
          data: {
            product_id: productId,
            warehouse_id: warehouseId,
            status: 'pending',
            expires_at: expiresAt,
            idempotency_key: idempotencyKey, // Save it for future duplicate checks
          }
        });

        return reservation;
      });

      return NextResponse.json(result, { status: 201 });

    } catch (error: any) {
      // Handle Prisma's unique constraint violation just in case two requests 
      // bypass the initial idempotency check at the exact same millisecond
      if (error.code === 'P2002' && error.meta?.target?.includes('idempotency_key')) {
         const existing = await prisma.reservation.findUnique({
            where: { idempotency_key: idempotencyKey as string },
         });
         return NextResponse.json(existing, { status: 200 });
      }

      if (error.message === 'NOT_FOUND') return NextResponse.json({ error: 'Inventory not found' }, { status: 404 });
      if (error.message === 'OUT_OF_STOCK') return NextResponse.json({ error: 'Not enough stock available' }, { status: 409 });
      throw error;
    } finally {
      await releaseLock(lockKey);
    }

  } catch (error) {
    console.error('Reservation error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}