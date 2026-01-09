import { Client, Entry } from 'ldapts';
import { prisma } from '../lib/prisma';
import bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';

interface LdapUserData {
    dn: string;
    email: string;
    username: string;
    firstName: string;
    lastName: string;
}

export class LdapService {
    /**
     * Authenticate user against one or more LDAP servers
     * Returns user object if successful, null otherwise
     */
    async authenticate(
        username: string,
        password: string,
        configId?: string
    ): Promise<any | null> {
        // 1. Get LDAP config(s)
        const configs = configId
            ? [await prisma.ldapConfig.findUnique({ where: { id: configId } })]
            : await prisma.ldapConfig.findMany({ where: { enabled: true } });

        if (!configs || configs.length === 0) {
            return null;
        }

        // 2. Try each enabled config
        for (const config of configs) {
            if (!config) continue;

            try {
                const ldapUser = await this.tryAuthenticateWithConfig(
                    username,
                    password,
                    config
                );

                if (ldapUser) {
                    // 6. Success! Create or update local user
                    return await this.syncUser(ldapUser, config);
                }
            } catch (error) {
                console.error(`LDAP auth failed for "${config.name}":`, error);
                continue; // Try next config
            }
        }

        return null; // All configs failed
    }

    /**
     * Try to authenticate with a specific LDAP config
     */
    private async tryAuthenticateWithConfig(
        username: string,
        password: string,
        config: any
    ): Promise<LdapUserData | null> {
        const client = new Client({
            url: config.url,
            tlsOptions: config.tlsEnabled
                ? {
                    minVersion: 'TLSv1.2',
                    rejectUnauthorized: false, // TODO: remove in production
                }
                : undefined,
        });

        try {
            // 3. Bind as admin/service account
            await client.bind(config.bindDn, config.bindPassword);

            // 4. Search for user
            const searchFilter = config.searchFilter.replace('{{username}}', username);
            const { searchEntries } = await client.search(config.baseDn, {
                filter: searchFilter,
                scope: 'sub',
                attributes: [
                    config.usernameAttr,
                    config.emailAttr,
                    config.firstNameAttr,
                    config.lastNameAttr,
                ],
            });

            if (searchEntries.length === 0) {
                console.log(`User "${username}" not found in LDAP "${config.name}"`);
                return null;
            }

            const userEntry = searchEntries[0];
            const userDn = userEntry.dn;

            // Extract user attributes
            const email = this.extractAttribute(userEntry, config.emailAttr);
            const firstName = this.extractAttribute(userEntry, config.firstNameAttr);
            const lastName = this.extractAttribute(userEntry, config.lastNameAttr);
            const usernameAttr = this.extractAttribute(userEntry, config.usernameAttr);

            if (!email) {
                throw new Error(`Email attribute "${config.emailAttr}" not found for user`);
            }

            await client.unbind();

            // 5. Authenticate as the user (bind with user credentials)
            const authClient = new Client({
                url: config.url,
                tlsOptions: config.tlsEnabled
                    ? {
                        minVersion: 'TLSv1.2',
                        rejectUnauthorized: false,
                    }
                    : undefined,
            });

            try {
                await authClient.bind(userDn, password);
                await authClient.unbind();

                // Authentication successful
                return {
                    dn: userDn,
                    email,
                    username: usernameAttr || username,
                    firstName: firstName || '',
                    lastName: lastName || '',
                };
            } catch (bindError) {
                console.error('User bind failed (invalid password):', bindError);
                return null;
            }
        } catch (error) {
            console.error('LDAP authentication error:', error);
            throw error;
        } finally {
            try {
                await client.unbind();
            } catch (e) {
                // Ignore unbind errors
            }
        }
    }

    /**
     * Extract attribute value from LDAP entry
     */
    private extractAttribute(entry: Entry, attributeName: string): string {
        const value = (entry as any)[attributeName];
        if (Array.isArray(value)) {
            return value[0]?.toString() || '';
        }
        return value?.toString() || '';
    }

    /**
     * Create or update local user from LDAP data
     */
    private async syncUser(ldapUser: LdapUserData, config: any): Promise<any> {
        const { email, firstName, lastName, dn } = ldapUser;

        // Check if user exists
        let user = await prisma.user.findUnique({
            where: { email },
        });

        if (user) {
            // Update existing user
            user = await prisma.user.update({
                where: { email },
                data: {
                    name: `${firstName} ${lastName}`.trim(),
                    ldapDn: dn,
                    ldapSource: config.id,
                    isLdapUser: true,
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
                    name: `${firstName} ${lastName}`.trim(),
                    passwordHash: await bcrypt.hash(Math.random().toString(), 10), // Dummy password
                    role: config.defaultRole as Role,
                    ldapDn: dn,
                    ldapSource: config.id,
                    isLdapUser: true,
                    emailVerified: true, // LDAP users are pre-verified
                },
            });
        }

        return user;
    }

    /**
     * Test LDAP connection
     */
    async testConnection(configId: string): Promise<{ success: boolean; error?: string }> {
        const config = await prisma.ldapConfig.findUnique({ where: { id: configId } });

        if (!config) {
            return { success: false, error: 'Config not found' };
        }

        const client = new Client({
            url: config.url,
            tlsOptions: config.tlsEnabled
                ? {
                    minVersion: 'TLSv1.2',
                    rejectUnauthorized: false,
                }
                : undefined,
        });

        try {
            await client.bind(config.bindDn, config.bindPassword);
            await client.unbind();
            return { success: true };
        } catch (error: any) {
            return {
                success: false,
                error: error.message || 'Connection failed',
            };
        }
    }

    /**
     * Bulk sync users from LDAP
     * TODO: Implement pagination and filtering
     */
    async syncAllUsers(configId: string): Promise<{ success: boolean; synced: number; errors: number }> {
        const config = await prisma.ldapConfig.findUnique({ where: { id: configId } });

        if (!config) {
            throw new Error('Config not found');
        }

        const client = new Client({
            url: config.url,
            tlsOptions: config.tlsEnabled
                ? {
                    minVersion: 'TLSv1.2',
                    rejectUnauthorized: false,
                }
                : undefined,
        });

        let synced = 0;
        let errors = 0;

        try {
            await client.bind(config.bindDn, config.bindPassword);

            // Search for all users (modify filter as needed)
            const { searchEntries } = await client.search(config.baseDn, {
                filter: '(objectClass=person)', // Generic filter, customize as needed
                scope: 'sub',
                attributes: [
                    config.usernameAttr,
                    config.emailAttr,
                    config.firstNameAttr,
                    config.lastNameAttr,
                ],
            });

            for (const entry of searchEntries) {
                try {
                    const email = this.extractAttribute(entry, config.emailAttr);
                    const firstName = this.extractAttribute(entry, config.firstNameAttr);
                    const lastName = this.extractAttribute(entry, config.lastNameAttr);

                    if (!email) continue; // Skip users without email

                    await this.syncUser(
                        {
                            dn: entry.dn,
                            email,
                            username: this.extractAttribute(entry, config.usernameAttr),
                            firstName: firstName || '',
                            lastName: lastName || '',
                        },
                        config
                    );

                    synced++;
                } catch (error) {
                    console.error(`Failed to sync user:`, error);
                    errors++;
                }
            }

            await client.unbind();

            // Update last sync time
            await prisma.ldapConfig.update({
                where: { id: configId },
                data: { lastSyncAt: new Date() },
            });

            return { success: true, synced, errors };
        } catch (error: any) {
            return { success: false, synced, errors: errors + 1 };
        }
    }
}
