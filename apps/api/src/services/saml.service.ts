import { Strategy as SamlStrategy, Profile, VerifiedCallback } from 'passport-saml';
import { prisma } from '../lib/prisma';
import bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';

interface SamlProfile extends Profile {
    email?: string;
    firstName?: string;
    lastName?: string;
    [key: string]: any;
}

// Cache for SAML strategies (configId -> Strategy)
const samlStrategies = new Map<string, SamlStrategy>();

export class SamlService {
    /**
     * Get or create SAML strategy for a config
     */
    async getStrategy(configId: string): Promise<SamlStrategy> {
        // Return cached strategy
        if (samlStrategies.has(configId)) {
            return samlStrategies.get(configId)!;
        }

        // Load config
        const config = await prisma.samlConfig.findUnique({
            where: { id: configId },
        });

        if (!config) {
            throw new Error('SAML config not found');
        }

        // Create strategy
        const strategy = new SamlStrategy(
            {
                entryPoint: config.idpSsoUrl,
                issuer: config.spEntityId,
                callbackUrl: config.spCallbackUrl,
                cert: config.idpCertificate,
                identifierFormat: config.nameIdFormat,
                signatureAlgorithm: 'sha256',
                acceptedClockSkewMs: 5000,
                // Optional: sign requests
                ...(config.signRequest && {
                    privateCert: process.env.SAML_PRIVATE_KEY,
                }),
            },
            async (profile: SamlProfile, done: VerifiedCallback) => {
                try {
                    const user = await this.syncSamlUser(profile, config);
                    done(null, user);
                } catch (error) {
                    done(error as Error);
                }
            }
        );

        // Cache strategy
        samlStrategies.set(configId, strategy);
        return strategy;
    }

    /**
     * Create or update user from SAML profile
     */
    private async syncSamlUser(profile: SamlProfile, config: any): Promise<any> {
        // Extract attributes using config mapping
        const nameId = profile.nameID || profile.email;
        const email =
            profile[config.emailAttr] ||
            profile.email ||
            profile.nameID;
        const firstName =
            profile[config.firstNameAttr] ||
            profile.firstName ||
            profile.givenName ||
            '';
        const lastName =
            profile[config.lastNameAttr] ||
            profile.lastName ||
            profile.surname ||
            '';

        if (!email) {
            throw new Error('Email attribute not found in SAML assertion');
        }

        // Check if user exists
        let user = await prisma.user.findUnique({
            where: { email },
        });

        if (user) {
            // Update existing user
            user = await prisma.user.update({
                where: { email },
                data: {
                    name: `${firstName} ${lastName}`.trim() || email.split('@')[0],
                    samlNameId: nameId,
                    samlSource: config.id,
                    isSamlUser: true,
                    emailVerified: true, // SAML users are pre-verified
                },
            });
        } else {
            // Create new user if autoCreateUsers is enabled
            if (!config.autoCreateUsers) {
                throw new Error('User not found and auto-creation is disabled');
            }

            user = await prisma.user.create({
                data: {
                    email,
                    name: `${firstName} ${lastName}`.trim() || email.split('@')[0],
                    passwordHash: await bcrypt.hash(Math.random().toString(), 10), // Dummy password
                    role: config.defaultRole as Role,
                    samlNameId: nameId,
                    samlSource: config.id,
                    isSamlUser: true,
                    emailVerified: true,
                },
            });
        }

        return user;
    }

    /**
     * Generate SP metadata XML
     */
    async generateMetadata(configId: string): Promise<string> {
        const strategy = await this.getStrategy(configId);

        // Type assertion to access generateServiceProviderMetadata
        const metadata = (strategy as any).generateServiceProviderMetadata(
            null, // decryptionCert
            null  // signingCert
        );

        return metadata;
    }

    /**
     * Clear cached strategy (useful when config is updated)
     */
    clearStrategyCache(configId?: string): void {
        if (configId) {
            samlStrategies.delete(configId);
        } else {
            samlStrategies.clear();
        }
    }

    /**
     * Parse IdP metadata XML and extract required fields
     */
    async parseIdpMetadata(metadataXml: string): Promise<{
        entityId?: string;
        ssoUrl: string;
        certificate: string;
        logoutUrl?: string;
    }> {
        // Simple XML parsing (production should use xml2js or similar)
        const entityIdMatch = metadataXml.match(/entityID="([^"]+)"/);
        const ssoUrlMatch = metadataXml.match(/Location="([^"]+)"[^>]*Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST"/);
        const logoutUrlMatch = metadataXml.match(/Location="([^"]+)"[^>]*Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect"[^>]*SingleLogoutService/);

        // Extract certificate (remove BEGIN/END lines and whitespace)
        const certMatch = metadataXml.match(/<X509Certificate>([^<]+)<\/X509Certificate>/);
        const certificate = certMatch
            ? certMatch[1].replace(/\s/g, '')
            : '';

        if (!ssoUrlMatch || !certificate) {
            throw new Error('Invalid IdP metadata: SSO URL or certificate not found');
        }

        return {
            entityId: entityIdMatch?.[1],
            ssoUrl: ssoUrlMatch[1],
            certificate,
            logoutUrl: logoutUrlMatch?.[1],
        };
    }
}

export const samlService = new SamlService();
