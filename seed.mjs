import { seedDatabase } from './lib/db.js';

await seedDatabase();
console.log('Artigos de exemplo cadastrados.');
