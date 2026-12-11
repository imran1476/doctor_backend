import { Router } from 'express';
import { z } from 'zod';
import {
  type AuthenticatedRequest,
  getEnvAdminPasscode,
  hashPassword,
  requireAuth,
  signAuthToken,
  timingSafeStringCompare,
  verifyPassword,
} from '../middleware/auth.js';
import { rateLimit } from '../middleware/security.js';
import { UserModel } from '../models/User.js';

const router = Router();

// Brute-force protection: 10 attempts / 15 min / IP on credential endpoints.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many attempts. Please wait a few minutes and try again.',
});

const setupAdminSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').toLowerCase().optional(),
  password: z.string().min(1, 'Password or passcode is required').max(128),
});

const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

router.get('/status', async (_req, res) => {
  try {
    const envPass = getEnvAdminPasscode();
    const userCount = await UserModel.countDocuments();
    res.json({
      initialized: userCount > 0 || envPass.length > 0,
      envOverride: envPass.length > 0,
    });
  } catch {
    res.status(500).json({ error: 'Unable to check authentication status.' });
  }
});

router.post('/setup', authLimiter, async (req, res) => {
  const envPass = getEnvAdminPasscode();
  if (envPass.length > 0) {
    res.status(403).json({ error: 'Admin access is configured via environment credentials.' });
    return;
  }

  const parsed = setupAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid setup input' });
    return;
  }

  try {
    const existingCount = await UserModel.countDocuments();
    if (existingCount > 0) {
      res.status(403).json({ error: 'An administrator account already exists. Please sign in.' });
      return;
    }

    const { name, email, password } = parsed.data;
    const created = await UserModel.create({
      name,
      email,
      passwordHash: hashPassword(password),
      role: 'admin',
    });

    const user = {
      id: String(created._id),
      name: created.name,
      email: created.email,
      role: created.role,
    };
    const token = signAuthToken(user);
    res.status(201).json({ token, user });
  } catch {
    res.status(500).json({ error: 'Failed to create administrator account.' });
  }
});

router.post('/login', authLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid login credentials' });
    return;
  }

  const { email, password } = parsed.data;
  const envPass = getEnvAdminPasscode();

  if (envPass.length > 0 && timingSafeStringCompare(password, envPass)) {
    const envUser = {
      id: 'env-admin',
      name: 'Clinical Administrator',
      email: email || 'admin@careguide.local',
      role: 'admin',
    };
    const token = signAuthToken(envUser);
    res.json({ token, user: envUser });
    return;
  }

  if (!email) {
    res.status(400).json({ error: 'Email address is required.' });
    return;
  }

  try {
    const userDoc = await UserModel.findOne({ email });
    if (!userDoc || !verifyPassword(password, userDoc.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const user = {
      id: String(userDoc._id),
      name: userDoc.name,
      email: userDoc.email,
      role: userDoc.role,
    };
    const token = signAuthToken(user);
    res.json({ token, user });
  } catch {
    res.status(500).json({ error: 'Authentication service error.' });
  }
});

router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

router.post('/users', requireAuth, async (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid user data' });
    return;
  }

  const { name, email, password } = parsed.data;

  try {
    const existing = await UserModel.findOne({ email });
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const created = await UserModel.create({
      name,
      email,
      passwordHash: hashPassword(password),
      role: 'admin',
    });

    res.status(201).json({
      user: {
        id: String(created._id),
        name: created.name,
        email: created.email,
        role: created.role,
      },
    });
  } catch {
    res.status(500).json({ error: 'Unable to create administrator account.' });
  }
});

export default router;
