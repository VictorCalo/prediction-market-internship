import { eq } from "drizzle-orm";
import db from "../db";
import { usersTable } from "../db/schema";
import { hashPassword, verifyPassword, type AuthTokenPayload } from "../lib/auth";
import { validateLogin, validateRegistration } from "../lib/validation";

/**
 * Register a new user account and return a JWT token.
 */
export async function handleRegister(context: any) {
  const { body, jwt, set } = context;
  const { username, email, password } = body;
  const errors = validateRegistration(username, email, password);

  if (errors.length > 0) {
    set.status = 400;
    return { error: errors.map((e: any) => e.message).join(", ") };
  }

  const existingUser = await db.query.usersTable.findFirst({
    where: (users: any, { or, eq }: any) => or(eq(users.email, email), eq(users.username, username)),
  });

  if (existingUser) {
    set.status = 409;
    return { error: "Username or email already taken" };
  }

  const passwordHash = await hashPassword(password);

  const newUser = await db.insert(usersTable).values({ username, email, passwordHash }).returning();

  const token = await jwt.sign({ userId: newUser[0]!.id } as AuthTokenPayload);

  set.status = 201;
  return {
    id: newUser[0]!.id,
    username: newUser[0]!.username,
    email: newUser[0]!.email,
    role: newUser[0]!.role,
    balance: newUser[0]!.balance,
    totalWinnings: newUser[0]!.totalWinnings,
    token,
  };
}

/**
 * Authenticate a user by email or username and return a JWT token.
 */
export async function handleLogin(context: any) {
  const { body, jwt, set } = context;
  const { identifier, password } = body;

  if (!identifier || !password) {
    set.status = 400;
    return { error: "Email/username and password are required" };
  }

  // Try to find user by email or username
  const isEmail = identifier.includes("@");
  const user = await db.query.usersTable.findFirst({
    where: isEmail
      ? eq(usersTable.email, identifier)
      : eq(usersTable.username, identifier),
  });

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    set.status = 401;
    return { error: "Invalid credentials" };
  }

  const token = await jwt.sign({ userId: user.id } as AuthTokenPayload);

  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    balance: user.balance,
    totalWinnings: user.totalWinnings,
    token,
  };
}

