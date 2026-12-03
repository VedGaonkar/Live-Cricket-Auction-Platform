import { prisma } from '../server/src/db.js';
import { seedDatabase } from '../server/src/services/seedService.js';

seedDatabase()
  .then(async () => {
    console.log('Database seeded successfully with 6 teams and 30 players.');
    await prisma.$disconnect();
  })
  .catch(async (err) => {
    console.error('Seed error:', err);
    await prisma.$disconnect();
    process.exit(1);
  });
