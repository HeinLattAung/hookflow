import { inject } from 'vitest';

// Runs before each test file imports AppModule, which reads the environment.
process.env.DATABASE_URL = inject('databaseUrl');
