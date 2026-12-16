const { PrismaClient } = require('../../generated/prisma');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');

// Em produção (Neon) a conexão é sempre criptografada e o certificado é conferido.
// Só um banco na própria máquina (desenvolvimento e testes) dispensa SSL.
const url = process.env.DATABASE_URL || '';
const isLocalDatabase = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(url);

const pool = new Pool({
  connectionString: url,
  ssl: isLocalDatabase ? false : { rejectUnauthorized: true },
});

const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

module.exports = prisma;