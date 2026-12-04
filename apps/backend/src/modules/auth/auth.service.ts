import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '@slack-mcp/database';
import { AppError, UnauthorizedError } from '@slack-mcp/shared';
import { getEnv } from '../../config/env.js';

export interface AuthResult {
  user: {
    id: string;
    email: string;
    name: string;
  };
  token: string;
}

export class AuthService {
  async register(email: string, password: string, name: string): Promise<AuthResult> {
    const normalizedEmail = email.trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      throw new AppError('An account with this email already exists', 409, 'CONFLICT');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        name: name.trim(),
      },
      select: { id: true, email: true, name: true },
    });

    const token = this.signToken(user);
    return { user, token };
  }

  async login(email: string, password: string): Promise<AuthResult> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const token = this.signToken({ id: user.id, email: user.email, name: user.name });
    return {
      user: { id: user.id, email: user.email, name: user.name },
      token,
    };
  }

  async getProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, createdAt: true },
    });
    if (!user) {
      throw new UnauthorizedError('User not found');
    }
    return user;
  }

  generateMcpToken(user: { id: string; email: string; name: string }): string {
    const env = getEnv();
    return jwt.sign(
      { email: user.email, name: user.name, scope: 'mcp' },
      env.MCP_API_TOKEN_SECRET,
      { subject: user.id, expiresIn: '30d' }
    );
  }

  private signToken(user: { id: string; email: string; name: string }): string {
    const env = getEnv();
    return jwt.sign(
      { email: user.email, name: user.name },
      env.JWT_SECRET,
      { subject: user.id, expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
    );
  }
}

export const authService = new AuthService();
