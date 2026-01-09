import { Request, Response, NextFunction } from 'express';

/**
 * Simple HTML sanitizer - strips potentially dangerous HTML tags and attributes
 * For a production environment, consider using a library like 'xss' or 'sanitize-html'
 */
function sanitizeString(input: string): string {
  if (typeof input !== 'string') return input;

  return input
    // Remove script tags and their content
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    // Remove on* event handlers
    .replace(/\s*on\w+\s*=\s*["'][^"']*["']/gi, '')
    .replace(/\s*on\w+\s*=\s*[^\s>]+/gi, '')
    // Remove javascript: URLs
    .replace(/javascript\s*:/gi, '')
    // Remove data: URLs in href/src (except for data:image which is generally safe)
    .replace(/(?:href|src)\s*=\s*["']?\s*data:(?!image)/gi, '')
    // Remove iframe, object, embed tags
    .replace(/<(iframe|object|embed)[^>]*>.*?<\/\1>/gi, '')
    .replace(/<(iframe|object|embed)[^>]*\/?>/gi, '')
    // Remove style attributes with expression
    .replace(/style\s*=\s*["'][^"']*expression[^"']*["']/gi, '')
    // Encode remaining < and > to prevent new tag injection
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function sanitizeObject(obj: any): any {
  if (obj === null || obj === undefined) return obj;

  if (typeof obj === 'string') {
    return sanitizeString(obj);
  }

  if (Array.isArray(obj)) {
    return obj.map(item => sanitizeObject(item));
  }

  if (typeof obj === 'object') {
    const sanitized: Record<string, any> = {};
    for (const key of Object.keys(obj)) {
      // Don't sanitize password fields
      if (key.toLowerCase().includes('password')) {
        sanitized[key] = obj[key];
      } else {
        sanitized[key] = sanitizeObject(obj[key]);
      }
    }
    return sanitized;
  }

  return obj;
}

/**
 * Middleware to sanitize request body to prevent XSS attacks
 */
export const sanitizeMiddleware = (req: Request, res: Response, next: NextFunction) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObject(req.body);
  }

  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeObject(req.query as any);
  }

  next();
};

/**
 * Sanitize a single value (for use in specific places)
 */
export function sanitize(value: string): string {
  return sanitizeString(value);
}
