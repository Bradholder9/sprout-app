import { getAuth } from "@clerk/express";
import { Request, Response, NextFunction } from "express";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

declare global {
  namespace Express {
    interface Request {
      dbUser?: typeof usersTable.$inferSelect;
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const { userId: clerkUserId } = getAuth(req);

  if (!clerkUserId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    let user = await db.query.usersTable.findFirst({
      where: eq(usersTable.clerkUserId, clerkUserId),
    });

    if (!user) {
      const clerkUser = await fetchClerkUser(clerkUserId);
      const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? `${clerkUserId}@sprout.app`;
      const firstName = clerkUser?.firstName ?? null;

      const [newUser] = await db.insert(usersTable).values({
        clerkUserId,
        email,
        firstName,
      }).returning();
      user = newUser;
    }

    req.dbUser = user;
    next();
  } catch (err) {
    req.log.error({ err }, "Error in requireAuth middleware");
    res.status(500).json({ error: "Internal server error" });
  }
}

async function fetchClerkUser(clerkUserId: string) {
  try {
    const secretKey = process.env.CLERK_SECRET_KEY;
    if (!secretKey) return null;

    const response = await fetch(`https://api.clerk.com/v1/users/${clerkUserId}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });

    if (!response.ok) return null;
    return response.json() as Promise<{
      emailAddresses: { emailAddress: string }[];
      firstName: string;
    }>;
  } catch {
    return null;
  }
}
