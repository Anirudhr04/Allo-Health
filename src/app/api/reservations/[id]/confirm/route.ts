import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const reservationId = params.id;

    // 1. Pre-check for State-Based Idempotency
    // If the client is retrying a successful confirmation, just return it safely.
    const currentReservation = await prisma.reservation.findUnique({
      where: { id: reservationId },
    });

    if (!currentReservation) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    if (currentReservation.status === 'confirmed') {
      // It was already confirmed! Return 200 instead of an error so the UI proceeds.
      return NextResponse.json(currentReservation, { status: 200 });
    }

    if (currentReservation.status === 'released') {
      return NextResponse.json({ error: 'Reservation was released or cancelled' }, { status: 400 });
    }

    // 2. Proceed with the standard transaction if it is still pending
    const result = await prisma.$transaction(async (tx) => {
      // Re-fetch inside the transaction to lock the row and ensure fresh data
      const reservation = await tx.reservation.findUnique({
        where: { id: reservationId },
      });

      // Secondary safety check inside the transaction
      if (reservation?.status !== 'pending') {
        throw new Error('INVALID_STATUS');
      }

      // Check for expiration (410 Expired)
      if (new Date() > reservation.expires_at) {
        await tx.reservation.update({
          where: { id: reservationId },
          data: { status: 'released' },
        });
        
        await tx.inventory.update({
          where: {
            product_id_warehouse_id: {
              product_id: reservation.product_id,
              warehouse_id: reservation.warehouse_id,
            }
          },
          data: { reserved_units: { decrement: 1 } },
        });

        throw new Error('EXPIRED');
      }

      // Confirm the reservation
      const confirmed = await tx.reservation.update({
        where: { id: reservationId },
        data: { status: 'confirmed' },
      });

      // Permanently decrement total stock AND clear the reserved unit
      await tx.inventory.update({
        where: {
          product_id_warehouse_id: {
            product_id: reservation.product_id,
            warehouse_id: reservation.warehouse_id,
          }
        },
        data: {
          total_units: { decrement: 1 },
          reserved_units: { decrement: 1 },
        },
      });

      return confirmed;
    });

    return NextResponse.json(result, { status: 200 });

  } catch (error: any) {
    if (error.message === 'INVALID_STATUS') return NextResponse.json({ error: 'Reservation already processed' }, { status: 400 });
    if (error.message === 'EXPIRED') return NextResponse.json({ error: 'Reservation has expired' }, { status: 410 });
    
    console.error('Confirm error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}