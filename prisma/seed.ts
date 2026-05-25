import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seed...');

  // 1. Clear existing data to prevent duplicates on multiple runs
  await prisma.reservation.deleteMany();
  await prisma.inventory.deleteMany();
  await prisma.product.deleteMany();
  await prisma.warehouse.deleteMany();

  // 2. Create Warehouses
  const eastCoast = await prisma.warehouse.create({
    data: { name: 'East Coast Hub', location: 'New York, NY' },
  });

  const westCoast = await prisma.warehouse.create({
    data: { name: 'West Coast Hub', location: 'Los Angeles, CA' },
  });

  // 3. Create Products
  const ergonomicChair = await prisma.product.create({
    data: { name: 'Herman Miller Aeron Chair', description: 'Premium ergonomic office chair', price: 1299.99 },
  });

  const standingDesk = await prisma.product.create({
    data: { name: 'Uplift V2 Standing Desk', description: 'Motorized standing desk', price: 799.00 },
  });

  const monitorArm = await prisma.product.create({
    data: { name: 'Ergotron LX Monitor Arm', description: 'Single display desk mount', price: 189.50 },
  });

  // 4. Populate Inventory Levels
  await prisma.inventory.createMany({
    data: [
      // Chairs: 5 in NY, 2 in LA
      { product_id: ergonomicChair.id, warehouse_id: eastCoast.id, total_units: 5, reserved_units: 0 },
      { product_id: ergonomicChair.id, warehouse_id: westCoast.id, total_units: 2, reserved_units: 0 },
      
      // Desks: 0 in NY (Out of stock testing), 10 in LA
      { product_id: standingDesk.id, warehouse_id: eastCoast.id, total_units: 0, reserved_units: 0 },
      { product_id: standingDesk.id, warehouse_id: westCoast.id, total_units: 10, reserved_units: 0 },
      
      // Monitor Arms: 1 in NY (Perfect for testing race conditions)
      { product_id: monitorArm.id, warehouse_id: eastCoast.id, total_units: 1, reserved_units: 0 },
    ],
  });

  console.log('✅ Database seeded successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Failed to seed database:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });