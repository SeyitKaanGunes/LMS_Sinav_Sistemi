import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import { prisma } from '../lib/prisma';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  getRefreshTokenExpiry
} from '../lib/jwt';
import { logAudit } from '../lib/audit';
import { AppError } from '../middleware/errorHandler';
import { authenticate } from '../middleware/auth';
import { csrfTokenMiddleware, csrfProtectionMiddleware, getCsrfToken } from '../middleware/csrf';
import { registerSchema, loginSchema, refreshSchema } from '../validators/auth.validator';
import { emailService } from '../services/email.service';
import { twoFactorService } from '../services/twoFactor.service';
import { LdapService } from '../services/ldap.service';
import jwt from 'jsonwebtoken';

// Helper: Generate verification token
function generateVerificationToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

// Helper: Get token expiry (24 hours)
function getTokenExpiry(): Date {
  return new Date(Date.now() + 24 * 60 * 60 * 1000);
}

const router = Router();

// GET /api/auth/csrf - Get CSRF token
router.get('/csrf', csrfTokenMiddleware, getCsrfToken);

// POST /api/auth/register
router.post('/register', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = registerSchema.parse(req.body);

    const existingUser = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (existingUser) {
      throw new AppError(400, 'Email already registered');
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const verificationToken = generateVerificationToken();

    const user = await prisma.user.create({
      data: {
        email: data.email,
        name: data.name,
        passwordHash,
        role: data.role || 'STUDENT',
        emailVerified: false,
        verificationToken,
        tokenExpiresAt: getTokenExpiry(),
      },
    });

    // Send verification email (non-blocking)
    emailService.sendVerificationEmail(user.email, user.name, verificationToken)
      .catch(err => console.error('[Email] Verification email failed:', err));

    await logAudit('USER_REGISTERED', user.id, { email: user.email, role: user.role });

    res.status(201).json({
      message: 'Kayıt başarılı! Lütfen email adresinizi doğrulayın.',
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        emailVerified: user.emailVerified,
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/verify-email
router.post('/verify-email', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { token } = req.body;

    if (!token) {
      throw new AppError(400, 'Doğrulama token\'ı gerekli');
    }

    const user = await prisma.user.findUnique({
      where: { verificationToken: token },
    });

    if (!user) {
      throw new AppError(400, 'Geçersiz doğrulama token\'ı');
    }

    if (user.emailVerified) {
      throw new AppError(400, 'Email zaten doğrulanmış');
    }

    if (user.tokenExpiresAt && user.tokenExpiresAt < new Date()) {
      throw new AppError(400, 'Doğrulama token\'ı süresi dolmuş. Lütfen yeni bir doğrulama maili isteyin.');
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        verificationToken: null,
        tokenExpiresAt: null,
      },
    });

    await logAudit('EMAIL_VERIFIED', user.id, { email: user.email });

    res.json({ message: 'Email adresiniz başarıyla doğrulandı!' });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/resend-verification
router.post('/resend-verification', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email } = req.body;

    if (!email) {
      throw new AppError(400, 'Email adresi gerekli');
    }

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      // Don't reveal if user exists
      res.json({ message: 'Eğer bu email kayıtlıysa, doğrulama maili gönderildi.' });
      return;
    }

    if (user.emailVerified) {
      throw new AppError(400, 'Email zaten doğrulanmış');
    }

    const verificationToken = generateVerificationToken();

    await prisma.user.update({
      where: { id: user.id },
      data: {
        verificationToken,
        tokenExpiresAt: getTokenExpiry(),
      },
    });

    // Send verification email
    emailService.sendVerificationEmail(user.email, user.name, verificationToken)
      .catch(err => console.error('[Email] Resend verification failed:', err));

    res.json({ message: 'Doğrulama maili gönderildi.' });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/login (sets CSRF token)
router.post('/login', csrfTokenMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = loginSchema.parse(req.body);

    // 1. Try to find local user first
    let user = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (user && !user.isLdapUser) {
      // Local user - authenticate with password hash
      if (!user.passwordHash) {
        throw new AppError(401, 'Please use Google login for this account');
      }

      const validPassword = await bcrypt.compare(data.password, user.passwordHash);
      if (!validPassword) {
        throw new AppError(401, 'Invalid credentials');
      }

      // Check if email is verified
      if (!user.emailVerified) {
        throw new AppError(403, 'Lütfen önce email adresinizi doğrulayın. Doğrulama maili gelen kutunuzda olmalı.');
      }
    } else {
      // 2. Try LDAP authentication (if no local user found OR user is LDAP user)
      const ldapService = new LdapService();
      const ldapUser = await ldapService.authenticate(data.email, data.password);

      if (!ldapUser) {
        throw new AppError(401, 'Invalid credentials');
      }

      user = ldapUser;
    }

    // Check if 2FA is enabled
    if (user.twoFactorEnabled && user.twoFactorSecret) {
      // Generate temporary token for 2FA verification
      const tempToken = jwt.sign(
        { userId: user.id, purpose: '2fa' },
        process.env.JWT_ACCESS_SECRET!,
        { expiresIn: '5m' }
      );

      return res.json({
        requiresTwoFactor: true,
        tempToken,
        message: 'Please provide 2FA code',
      });
    }

    const payload = { userId: user.id, email: user.email, role: user.role };
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    // Store refresh token
    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        expiresAt: getRefreshTokenExpiry(),
      },
    });

    await logAudit('USER_LOGIN', user.id, { email: user.email, authMethod: user.isLdapUser ? 'LDAP' : 'LOCAL' });

    res.json({
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        emailVerified: user.emailVerified,
        twoFactorEnabled: user.twoFactorEnabled,
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/google/mobile - Handle Google OAuth from mobile app
router.post('/google/mobile', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { accessToken, userInfo } = req.body;

    if (!accessToken || !userInfo) {
      throw new AppError(400, 'Access token and user info are required');
    }

    // Verify the Google access token by fetching user info
    const googleResponse = await fetch('https://www.googleapis.com/userinfo/v2/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!googleResponse.ok) {
      throw new AppError(401, 'Invalid Google access token');
    }

    const googleUser = await googleResponse.json();

    // Check if user exists
    let user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: googleUser.email },
          { googleId: googleUser.id },
        ],
      },
    });

    if (!user) {
      // Create new user with Google info
      user = await prisma.user.create({
        data: {
          email: googleUser.email,
          name: googleUser.name || googleUser.email.split('@')[0],
          googleId: googleUser.id,
          emailVerified: true, // Google accounts are already verified
          role: 'STUDENT',
          passwordHash: '', // No password for Google users
        },
      });

      await logAudit('USER_REGISTERED', user.id, { email: user.email, authMethod: 'GOOGLE' });
    } else if (!user.googleId) {
      // Link Google account to existing user
      user = await prisma.user.update({
        where: { id: user.id },
        data: { googleId: googleUser.id },
      });
    }

    // Check 2FA
    if (user.twoFactorEnabled && user.twoFactorSecret) {
      const tempToken = jwt.sign(
        { userId: user.id, purpose: '2fa' },
        process.env.JWT_ACCESS_SECRET!,
        { expiresIn: '5m' }
      );

      return res.json({
        requiresTwoFactor: true,
        tempToken,
        message: 'Please provide 2FA code',
      });
    }

    // Generate tokens
    const payload = { userId: user.id, email: user.email, role: user.role };
    const jwtAccessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    // Store refresh token
    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        expiresAt: getRefreshTokenExpiry(),
      },
    });

    await logAudit('USER_LOGIN', user.id, { email: user.email, authMethod: 'GOOGLE_MOBILE' });

    res.json({
      accessToken: jwtAccessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        emailVerified: user.emailVerified,
        twoFactorEnabled: user.twoFactorEnabled,
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/refresh (CSRF protected)
router.post('/refresh', csrfProtectionMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);

    const storedToken = await prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: { user: true },
    });

    if (!storedToken || storedToken.expiresAt < new Date()) {
      throw new AppError(401, 'Invalid or expired refresh token');
    }

    const payload = verifyRefreshToken(refreshToken);
    const newAccessToken = generateAccessToken({
      userId: storedToken.user.id,
      email: storedToken.user.email,
      role: storedToken.user.role,
    });

    res.json({ accessToken: newAccessToken });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/logout (CSRF protected)
router.post('/logout', authenticate, csrfProtectionMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { refreshToken } = req.body;

    if (refreshToken) {
      await prisma.refreshToken.deleteMany({
        where: { token: refreshToken },
      });
    }

    await logAudit('USER_LOGOUT', req.user?.userId);

    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
        googleId: true,
        twoFactorEnabled: true,
      },
    });

    if (!user) {
      throw new AppError(404, 'User not found');
    }

    res.json({ user });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/change-password
router.post('/change-password', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      throw new AppError(400, 'Mevcut şifre ve yeni şifre gerekli');
    }

    // Password strength validation
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]).{8,}$/;
    if (!passwordRegex.test(newPassword)) {
      throw new AppError(400, 'Şifre en az 8 karakter, 1 büyük harf, 1 küçük harf, 1 rakam ve 1 özel karakter içermelidir');
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
    });

    if (!user) {
      throw new AppError(404, 'Kullanıcı bulunamadı');
    }

    if (!user.passwordHash) {
      throw new AppError(400, 'OAuth kullanıcıları için şifre değiştirilemez');
    }

    const validPassword = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!validPassword) {
      throw new AppError(401, 'Mevcut şifre yanlış');
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 10);

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newPasswordHash },
    });

    await logAudit('PASSWORD_CHANGED', user.id, { email: user.email });

    res.json({ message: 'Şifre başarıyla değiştirildi' });
  } catch (error) {
    next(error);
  }
});

// ==================== GOOGLE OAUTH ====================

// POST /api/auth/google - Login/Register with Google
router.post('/google', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { idToken, credential } = req.body;
    const token = idToken || credential;

    if (!token) {
      throw new AppError(400, 'Google ID token is required');
    }

    // Verify Google token
    const googleClientId = process.env.GOOGLE_CLIENT_ID;
    if (!googleClientId) {
      throw new AppError(500, 'Google OAuth not configured');
    }

    // Decode and verify the JWT token from Google
    const tokenParts = token.split('.');
    if (tokenParts.length !== 3) {
      throw new AppError(400, 'Invalid Google token format');
    }

    const payload = JSON.parse(Buffer.from(tokenParts[1], 'base64').toString());

    // Verify token claims
    if (payload.aud !== googleClientId) {
      throw new AppError(401, 'Invalid Google token audience');
    }

    if (payload.exp * 1000 < Date.now()) {
      throw new AppError(401, 'Google token expired');
    }

    if (!payload.email_verified) {
      throw new AppError(401, 'Google email not verified');
    }

    const { email, name, sub: googleId } = payload;

    // Check if user exists
    let user = await prisma.user.findFirst({
      where: {
        OR: [
          { googleId },
          { email },
        ],
      },
    });

    if (user) {
      // Update googleId if not set
      if (!user.googleId) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { googleId, emailVerified: true },
        });
      }
    } else {
      // Create new user
      user = await prisma.user.create({
        data: {
          email,
          name: name || email.split('@')[0],
          googleId,
          emailVerified: true,
          role: 'STUDENT',
        },
      });

      await logAudit('USER_REGISTERED_GOOGLE', user.id, { email });
    }

    // Check 2FA
    if (user.twoFactorEnabled && user.twoFactorSecret) {
      const tempToken = jwt.sign(
        { userId: user.id, purpose: '2fa' },
        process.env.JWT_ACCESS_SECRET!,
        { expiresIn: '5m' }
      );

      return res.json({
        requiresTwoFactor: true,
        tempToken,
        message: 'Please provide 2FA code',
      });
    }

    const jwtPayload = { userId: user.id, email: user.email, role: user.role };
    const accessToken = generateAccessToken(jwtPayload);
    const refreshToken = generateRefreshToken(jwtPayload);

    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        expiresAt: getRefreshTokenExpiry(),
      },
    });

    await logAudit('USER_LOGIN_GOOGLE', user.id, { email });

    res.json({
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        emailVerified: user.emailVerified,
        twoFactorEnabled: user.twoFactorEnabled,
      },
    });
  } catch (error) {
    next(error);
  }
});

// ==================== TWO-FACTOR AUTHENTICATION ====================

// POST /api/auth/2fa/setup - Setup 2FA
router.post('/2fa/setup', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { userId } = req.user!;

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new AppError(404, 'User not found');
    }

    if (user.twoFactorEnabled) {
      throw new AppError(400, '2FA is already enabled');
    }

    // Generate secret
    const secret = twoFactorService.generateSecret();
    const qrCodeUri = twoFactorService.generateQRCodeUri(secret, user.email);

    // Store encrypted secret temporarily (not enabled yet)
    const encryptedSecret = twoFactorService.encryptSecret(secret);

    await prisma.user.update({
      where: { id: userId },
      data: { twoFactorSecret: encryptedSecret },
    });

    res.json({
      secret, // Show to user for manual entry
      qrCodeUri, // For QR code generation
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/2fa/verify - Verify and enable 2FA
router.post('/2fa/verify', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { userId } = req.user!;
    const { code } = req.body;

    if (!code || code.length !== 6) {
      throw new AppError(400, 'Valid 6-digit code is required');
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !user.twoFactorSecret) {
      throw new AppError(400, 'Please run 2FA setup first');
    }

    if (user.twoFactorEnabled) {
      throw new AppError(400, '2FA is already enabled');
    }

    // Verify code
    const secret = twoFactorService.decryptSecret(user.twoFactorSecret);
    const isValid = twoFactorService.verifyToken(secret, code);

    if (!isValid) {
      throw new AppError(401, 'Invalid verification code');
    }

    // Enable 2FA
    await prisma.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: true },
    });

    await logAudit('2FA_ENABLED', userId, {});

    res.json({ message: '2FA has been enabled successfully' });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/2fa/login - Complete login with 2FA code
router.post('/2fa/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { tempToken, code } = req.body;

    if (!tempToken || !code) {
      throw new AppError(400, 'Temp token and code are required');
    }

    // Verify temp token
    let decoded: any;
    try {
      decoded = jwt.verify(tempToken, process.env.JWT_ACCESS_SECRET!);
    } catch {
      throw new AppError(401, 'Invalid or expired temp token');
    }

    if (decoded.purpose !== '2fa') {
      throw new AppError(401, 'Invalid token purpose');
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
    });

    if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) {
      throw new AppError(400, '2FA not enabled for this user');
    }

    // Verify code
    const secret = twoFactorService.decryptSecret(user.twoFactorSecret);
    const isValid = twoFactorService.verifyToken(secret, code);

    if (!isValid) {
      throw new AppError(401, 'Invalid 2FA code');
    }

    // Generate tokens
    const payload = { userId: user.id, email: user.email, role: user.role };
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        expiresAt: getRefreshTokenExpiry(),
      },
    });

    await logAudit('USER_LOGIN_2FA', user.id, { email: user.email });

    res.json({
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        emailVerified: user.emailVerified,
        twoFactorEnabled: user.twoFactorEnabled,
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/2fa/disable - Disable 2FA
router.post('/2fa/disable', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { userId } = req.user!;
    const { code } = req.body;

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) {
      throw new AppError(400, '2FA is not enabled');
    }

    // Verify code before disabling
    const secret = twoFactorService.decryptSecret(user.twoFactorSecret);
    const isValid = twoFactorService.verifyToken(secret, code);

    if (!isValid) {
      throw new AppError(401, 'Invalid 2FA code');
    }

    await prisma.user.update({
      where: { id: userId },
      data: {
        twoFactorEnabled: false,
        twoFactorSecret: null,
      },
    });

    await logAudit('2FA_DISABLED', userId, {});

    res.json({ message: '2FA has been disabled' });
  } catch (error) {
    next(error);
  }
});

// ==================== PASSPORT OAUTH ROUTES ====================

import passport from '../config/passport';

// Google OAuth - Initiate
router.get(
  '/google/oauth',
  passport.authenticate('google', {
    scope: ['profile', 'email'],
    session: false
  })
);

// Google OAuth - Callback
router.get(
  '/google/callback',
  passport.authenticate('google', {
    session: false,
    failureRedirect: `${process.env.WEB_URL || 'http://localhost:3000'}/login?error=google_failed`
  }),
  async (req: Request, res: Response) => {
    const user = req.user as any;

    const payload = { userId: user.id, email: user.email, role: user.role };
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        expiresAt: getRefreshTokenExpiry(),
      },
    });

    await logAudit('USER_LOGIN_GOOGLE_OAUTH', user.id, { email: user.email });

    // Redirect to frontend with tokens
    const redirectUrl = `${process.env.WEB_URL || 'http://localhost:3000'}/auth/callback?token=${accessToken}&refresh=${refreshToken}`;
    res.redirect(redirectUrl);
  }
);

// Microsoft OAuth - Initiate
router.get(
  '/microsoft/oauth',
  passport.authenticate('microsoft', { session: false })
);

// Microsoft OAuth - Callback
router.get(
  '/microsoft/callback',
  passport.authenticate('microsoft', {
    session: false,
    failureRedirect: `${process.env.WEB_URL || 'http://localhost:3000'}/login?error=microsoft_failed`
  }),
  async (req: Request, res: Response) => {
    const user = req.user as any;

    const payload = { userId: user.id, email: user.email, role: user.role };
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        expiresAt: getRefreshTokenExpiry(),
      },
    });

    await logAudit('USER_LOGIN_MICROSOFT_OAUTH', user.id, { email: user.email });

    const redirectUrl = `${process.env.WEB_URL || 'http://localhost:3000'}/auth/callback?token=${accessToken}&refresh=${refreshToken}`;
    res.redirect(redirectUrl);
  }
);

export default router;
