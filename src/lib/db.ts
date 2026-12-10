import dns from "dns";

// Force Node.js DNS resolution to prioritize IPv4 over IPv6. This prevents transient
// getaddrinfo ENOTFOUND (DatabaseNotReachable/P1001) errors on local development environments.
dns.setDefaultResultOrder("ipv4first");

import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is not defined.");
}

const globalForPrisma = global as unknown as { prisma: PrismaClient; prisma1: PrismaClient };

let prismaInstance: PrismaClient;

if (globalForPrisma.prisma1) {
  prismaInstance = globalForPrisma.prisma1;
} else {
  // Use ssl: { rejectUnauthorized: false } to prevent SSL validation failures on Windows dev machines.
  // Add connectionTimeoutMillis to handle database cold-starts.
  const pool = new Pool({
    connectionString,
    ssl: {
      rejectUnauthorized: false,
    },
    connectionTimeoutMillis: 15000,
    // Opening a connection takes over a second, so keep them between clicks.
    // The default closes them after 10 seconds.
    idleTimeoutMillis: 5 * 60_000,
    keepAlive: true,
  });
  // The database may close a connection that is resting. The pool opens a new
  // one by itself; without this handler the error would stop the server.
  pool.on("error", (err) => console.warn("[db] idle connection closed:", err.message));
  
  const adapter = new PrismaPg(pool);
  prismaInstance = new PrismaClient({
    adapter,
    log: ["error", "warn"],
  });

  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma1 = prismaInstance;
  }
}

export const prisma = prismaInstance;
