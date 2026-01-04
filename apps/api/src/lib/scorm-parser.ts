import AdmZip from 'adm-zip';
import { parseStringPromise } from 'xml2js';
import path from 'path';
import fs from 'fs/promises';
import { SCORMVersion } from '@prisma/client';

export interface SCORMManifest {
    version: SCORMVersion;
    identifier: string;
    title: string;
    description?: string;
    launchUrl: string;
    manifestXml: string;
    metadata?: any;
}

/**
 * Parse SCORM package from ZIP file
 */
export async function parseSCORMPackage(zipPath: string): Promise<SCORMManifest> {
    const zip = new AdmZip(zipPath);

    // Extract manifest.xml
    const manifestEntry = zip.getEntry('imsmanifest.xml');
    if (!manifestEntry) {
        throw new Error('Invalid SCORM package: imsmanifest.xml not found');
    }

    const manifestXml = manifestEntry.getData().toString('utf8');
    const manifest = await parseStringPromise(manifestXml);

    // Detect SCORM version
    const version = detectSCORMVersion(manifest);

    // Extract metadata
    const { identifier, title, description } = extractMetadata(manifest);

    // Find launch URL
    const launchUrl = findLaunchUrl(manifest);

    return {
        version,
        identifier,
        title,
        description,
        launchUrl,
        manifestXml,
        metadata: manifest,
    };
}

/**
 * Detect SCORM version from manifest
 */
function detectSCORMVersion(manifest: any): SCORMVersion {
    try {
        const schemaversion = manifest.manifest?.metadata?.[0]?.schemaversion?.[0];

        if (schemaversion) {
            if (schemaversion.includes('1.2')) return 'SCORM_1_2' as SCORMVersion;
            if (schemaversion.includes('2004') || schemaversion.includes('1.3')) {
                return 'SCORM_2004' as SCORMVersion;
            }
        }

        // Check namespace for SCORM 2004
        const namespace = manifest.manifest?.$?.xmlns;
        if (namespace?.includes('2004')) {
            return 'SCORM_2004' as SCORMVersion;
        }

        // Default to SCORM 1.2 (most common)
        return 'SCORM_1_2' as SCORMVersion;
    } catch (error) {
        console.error('Error detecting SCORM version:', error);
        return 'SCORM_1_2' as SCORMVersion;
    }
}

/**
 * Extract metadata from manifest
 */
function extractMetadata(manifest: any): {
    identifier: string;
    title: string;
    description?: string;
} {
    const meta = manifest.manifest?.metadata?.[0];
    const manifestAttr = manifest.manifest?.$;

    const title = meta?.['lom']?.[0]?.general?.[0]?.title?.[0]?.string?.[0]?._
        || meta?.title?.[0]
        || 'Untitled SCORM Package';

    const description = meta?.['lom']?.[0]?.general?.[0]?.description?.[0]?.string?.[0]?._
        || meta?.description?.[0]
        || undefined;

    const identifier = manifestAttr?.identifier || `scorm_${Date.now()}`;

    return { identifier, title, description };
}

/**
 * Find launch URL from manifest resources
 */
function findLaunchUrl(manifest: any): string {
    try {
        // Get default organization
        const organizations = manifest.manifest?.organizations?.[0];
        const defaultOrg = organizations?.$?.default;

        // Find the organization
        const orgList = organizations?.organization || [];
        const org = orgList.find((o: any) => o.$?.identifier === defaultOrg) || orgList[0];

        if (!org) {
            throw new Error('No organization found in manifest');
        }

        // Get first item's resource reference
        const item = org.item?.[0];
        const resourceRef = item?.$?.identifierref;

        if (!resourceRef) {
            throw new Error('No resource reference found');
        }

        // Find resource by identifier
        const resources = manifest.manifest?.resources?.[0]?.resource || [];
        const resource = resources.find((r: any) => r.$?.identifier === resourceRef);

        if (!resource) {
            throw new Error(`Resource ${resourceRef} not found`);
        }

        const href = resource.$?.href;

        if (!href) {
            throw new Error('Launch URL not found in resource');
        }

        return href;
    } catch (error) {
        console.error('Error finding launch URL:', error);
        // Fallback to common entry points
        return 'index.html';
    }
}

/**
 * Extract SCORM package to destination directory
 */
export async function extractSCORMPackage(
    zipPath: string,
    destinationPath: string
): Promise<void> {
    const zip = new AdmZip(zipPath);

    // Create destination directory
    await fs.mkdir(destinationPath, { recursive: true });

    // Extract all files
    zip.extractAllTo(destinationPath, true);
}

/**
 * Validate SCORM package structure
 */
export async function validateSCORMPackage(zipPath: string): Promise<boolean> {
    try {
        const manifest = await parseSCORMPackage(zipPath);

        // Basic validation
        if (!manifest.identifier || !manifest.title || !manifest.launchUrl) {
            return false;
        }

        return true;
    } catch (error) {
        console.error('SCORM validation error:', error);
        return false;
    }
}

/**
 * Get SCORM package size
 */
export async function getSCORMPackageSize(zipPath: string): Promise<number> {
    const stats = await fs.stat(zipPath);
    return stats.size;
}
