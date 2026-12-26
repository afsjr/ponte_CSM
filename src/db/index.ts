import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL!;

// Reutilizar conexão em ambientes serverless (Vercel) e desenvolvimento (HMR)
declare global {
  // eslint-disable-next-line no-var
  var postgresClient: postgres.Sql | undefined;
}

if (!global.postgresClient) {
  global.postgresClient = postgres(connectionString, {
    prepare: false, // Obrigatório para Supabase Transaction Pooler (porta 6543)
    ssl: "require",
    max: 5,
    idle_timeout: 20,
    connect_timeout: 15,
  });
}

export const db = drizzle(global.postgresClient, { schema });
