import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const reservationId = params.id;

    const result = await prisma.$transaction(async (tx) => {
      const reservation = await tx.reservation.findUnique({
        where: { id: reservationId },
      });

      if (!reservation) throw new Error('NOT_FOUND');
      if (reservation.status !== 'pending') throw new Error('INVALID_STATUS');

      // 1. Mark as released
      const released = await tx.reservation.update({
        where: { id: reservationId },
        data: { status: 'released' },
      });

      // 2. Decrement the reserved stock (making it available to others)
      await tx.inventory.update({
        where: {
          product_id_warehouse_id: {
            product_id: reservation.product_id,
            warehouse_id: reservation.warehouse_id,
          }
        },
        data: { reserved_units: { decrement: 1 } },
      });

      return released;
    });

    return NextResponse.json(result, { status: 200 });

  } catch (error: any) {
    if (error.message === 'NOT_FOUND') return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (error.message === 'INVALID_STATUS') return NextResponse.json({ error: 'Reservation already processed' }, { status: 400 });
    
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}