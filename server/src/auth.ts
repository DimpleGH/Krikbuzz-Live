import "dotenv/config";
import { Router, Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomUUID } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

const router = Router();

const DATA_DIR = path.join(process.cwd(), "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");

const JWT_SECRET = process.env.JWT_SECRET || "development-secret-change-this";

type User = {
  id: string;
  name: string;
  email: string;
  password: string;
  createdAt: string;
};

type PublicUser = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
};

interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
  };
}

async function readUsers(): Promise<User[]> {
  await mkdir(DATA_DIR, { recursive: true });

  try {
    const data = await readFile(USERS_FILE, "utf-8");
    return JSON.parse(data) as User[];
  } catch {
    return [];
  }
}

async function saveUsers(users: User[]) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(USERS_FILE, JSON.stringify(users, null, 2));
}

function publicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt
  };
}

function createToken(user: User) {
  return jwt.sign(
    { email: user.email },
    JWT_SECRET,
    {
      subject: user.id,
      expiresIn: "7d"
    }
  );
}

// SIGN UP
router.post("/signup", async (req: Request, res: Response) => {
  try {
    const { name, email, password } = req.body;

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !name.trim() ||
      !email.trim() ||
      !password
    ) {
      res.status(400).json({
        error: "Name, email and password are required."
      });
      return;
    }

    if (password.length < 8) {
      res.status(400).json({
        error: "Password must contain at least 8 characters."
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const users = await readUsers();

    if (users.some(user => user.email === normalizedEmail)) {
      res.status(409).json({
        error: "An account with this email already exists."
      });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user: User = {
      id: randomUUID(),
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      createdAt: new Date().toISOString()
    };

    users.push(user);
    await saveUsers(users);

    res.status(201).json({
      message: "Account created successfully.",
      token: createToken(user),
      user: publicUser(user)
    });
  } catch (error) {
    console.error("Signup error:", error);
    res.status(500).json({ error: "Could not create account." });
  }
});

// LOGIN
router.post("/login", async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      res.status(400).json({
        error: "Email and password are required."
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const users = await readUsers();

    const user = users.find(
      item => item.email === normalizedEmail
    );

    if (!user || !(await bcrypt.compare(password, user.password))) {
      res.status(401).json({
        error: "Invalid email or password."
      });
      return;
    }

    res.json({
      message: "Login successful.",
      token: createToken(user),
      user: publicUser(user)
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ error: "Could not log in." });
  }
});

// VERIFY TOKEN
export function authenticate(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }

  const token = authorization.slice(7);

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;

    if (typeof decoded.sub !== "string" || typeof decoded.email !== "string") {
      res.status(401).json({ error: "Invalid authentication token." });
      return;
    }

    req.user = {
      id: decoded.sub,
      email: decoded.email
    };

    next();
  } catch {
    res.status(401).json({
      error: "Invalid or expired authentication token."
    });
  }
}

// CURRENT USER PROFILE
router.get("/me", authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const users = await readUsers();
    const user = users.find(item => item.id === req.user?.id);

    if (!user) {
      res.status(404).json({ error: "User not found." });
      return;
    }

    res.json({ user: publicUser(user) });
  } catch (error) {
    console.error("Profile error:", error);
    res.status(500).json({ error: "Could not load profile." });
  }
});

export default router;
