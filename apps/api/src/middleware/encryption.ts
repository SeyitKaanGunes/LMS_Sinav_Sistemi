import { Request, Response, NextFunction } from 'express';
import { encrypt, decrypt, encryptFields, decryptFields } from '../utils/encryption';

/**
 * Fields that should be encrypted in database
 */
const ENCRYPTED_FIELDS = {
    user: ['ssn', 'taxId', 'bankAccount'],
    payment: ['cardNumber', 'cvv'],
    oauth: ['accessToken', 'refreshToken', 'secret'],
    saml: ['privateKey', 'certificate'],
    ldap: ['bindPassword'],
    bbb: ['secret'],
    ms365: ['clientSecret'],
    calendar: ['googleCalendarToken'],
};

/**
 * Middleware to encrypt sensitive request data before saving
 */
export const encryptRequestData = (fields: string[]) => {
    return (req: Request, res: Response, next: NextFunction) => {
        if (req.body && typeof req.body === 'object') {
            req.body = encryptFields(req.body, fields as any);
        }
        next();
    };
};

/**
 * Middleware to decrypt sensitive response data
 */
export const decryptResponseData = (fields: string[]) => {
    return (req: Request, res: Response, next: NextFunction) => {
        const originalJson = res.json;

        res.json = function (data: any) {
            if (data && typeof data === 'object') {
                if (Array.isArray(data)) {
                    data = data.map(item => decryptFields(item, fields as any));
                } else {
                    data = decryptFields(data, fields as any);
                }
            }

            return originalJson.call(this, data);
        };

        next();
    };
};

/**
 * Encrypt user model sensitive fields
 */
export function encryptUserData(user: any) {
    return encryptFields(user, ENCRYPTED_FIELDS.user);
}

/**
 * Decrypt user model sensitive fields
 */
export function decryptUserData(user: any) {
    return decryptFields(user, ENCRYPTED_FIELDS.user);
}

/**
 * Encrypt OAuth tokens
 */
export function encryptOAuthTokens(tokens: any) {
    return encryptFields(tokens, ENCRYPTED_FIELDS.oauth);
}

/**
 * Decrypt OAuth tokens
 */
export function decryptOAuthTokens(tokens: any) {
    return decryptFields(tokens, ENCRYPTED_FIELDS.oauth);
}
