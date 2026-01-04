/**
 * Passport.js OAuth Configuration
 * Google and Microsoft OAuth 2.0 Strategies
 */

import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { prisma } from '../lib/prisma';

// Check if OAuth is configured
const isGoogleConfigured = process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET;
const isMicrosoftConfigured = process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET;

// Google OAuth Strategy
if (isGoogleConfigured) {
    passport.use(
        new GoogleStrategy(
            {
                clientID: process.env.GOOGLE_CLIENT_ID || '',
                clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
                callbackURL: '/api/auth/google/callback',
            },
            async (accessToken, refreshToken, profile, done) => {
                try {
                    const email = profile.emails?.[0]?.value;
                    if (!email) {
                        return done(new Error('No email from Google'));
                    }

                    // Find existing user by Google ID
                    let user = await prisma.user.findUnique({
                        where: { googleId: profile.id },
                    });

                    if (!user) {
                        // Try to link with existing email
                        user = await prisma.user.findUnique({
                            where: { email },
                        });

                        if (user) {
                            // Link Google account to existing user
                            user = await prisma.user.update({
                                where: { id: user.id },
                                data: {
                                    googleId: profile.id,
                                    oauthProvider: 'google',
                                    emailVerified: true,
                                    avatar: profile.photos?.[0]?.value,
                                    oauthRaw: profile._json as any,
                                },
                            });
                        } else {
                            // Create new user with Google
                            user = await prisma.user.create({
                                data: {
                                    email,
                                    name: profile.displayName || email.split('@')[0],
                                    googleId: profile.id,
                                    oauthProvider: 'google',
                                    emailVerified: true,
                                    avatar: profile.photos?.[0]?.value,
                                    oauthRaw: profile._json as any,
                                    role: 'STUDENT',
                                },
                            });
                        }
                    }

                    return done(null, user);
                } catch (error) {
                    return done(error as Error);
                }
            }
        )
    );
}

// Microsoft OAuth Strategy
if (isMicrosoftConfigured) {
    // Note: passport-microsoft types may not be complete, using any for now
    const MicrosoftStrategy = require('passport-microsoft').Strategy;

    passport.use(
        new MicrosoftStrategy(
            {
                clientID: process.env.MICROSOFT_CLIENT_ID || '',
                clientSecret: process.env.MICROSOFT_CLIENT_SECRET || '',
                callbackURL: '/api/auth/microsoft/callback',
                scope: ['user.read'],
            },
            async (accessToken: string, refreshToken: string, profile: any, done: any) => {
                try {
                    const email = profile.emails?.[0]?.value || profile.userPrincipalName;
                    if (!email) {
                        return done(new Error('No email from Microsoft'));
                    }

                    let user = await prisma.user.findUnique({
                        where: { microsoftId: profile.id },
                    });

                    if (!user) {
                        user = await prisma.user.findUnique({
                            where: { email },
                        });

                        if (user) {
                            user = await prisma.user.update({
                                where: { id: user.id },
                                data: {
                                    microsoftId: profile.id,
                                    oauthProvider: 'microsoft',
                                    emailVerified: true,
                                    avatar: profile.photos?.[0]?.value,
                                    oauthRaw: profile._json as any,
                                },
                            });
                        } else {
                            user = await prisma.user.create({
                                data: {
                                    email,
                                    name: profile.displayName || email.split('@')[0],
                                    microsoftId: profile.id,
                                    oauthProvider: 'microsoft',
                                    emailVerified: true,
                                    avatar: profile.photos?.[0]?.value,
                                    oauthRaw: profile._json as any,
                                    role: 'STUDENT',
                                },
                            });
                        }
                    }

                    return done(null, user);
                } catch (error) {
                    return done(error);
                }
            }
        )
    );
}

export default passport;
