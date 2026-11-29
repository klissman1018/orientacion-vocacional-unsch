import { existsSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'prisma/config';

// Con un prisma.config.ts, Prisma ya no carga .env por su cuenta: se usa el de la raíz del
// monorepo. Las variables ya definidas (CI, contenedores, pruebas) tienen prioridad.
const envRaiz = path.resolve(__dirname, '..', '.env');
if (existsSync(envRaiz)) process.loadEnvFile(envRaiz);

export default defineConfig({
  schema: path.join('prisma', 'schema.prisma'),
  migrations: {
    path: path.join('prisma', 'migrations'),
    seed: 'tsx prisma/seed.ts',
  },
});
