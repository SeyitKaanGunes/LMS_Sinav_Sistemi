/**
 * H5P File Parser
 * Parses .h5p files and extracts metadata
 */

import JSZip from 'jszip';
import fs from 'fs/promises';
import path from 'path';

export interface H5PMetadata {
    title: string;
    libraryName: string;
    majorVersion: number;
    minorVersion: number;
    parameters: any;
    metadata: any;
}

/**
 * Parse H5P file and extract metadata
 */
export async function parseH5PFile(filePath: string): Promise<H5PMetadata> {
    const zip = new JSZip();
    const data = await fs.readFile(filePath);
    const contents = await zip.loadAsync(data);

    // Read h5p.json
    const h5pJsonFile = contents.file('h5p.json');
    if (!h5pJsonFile) throw new Error('Invalid H5P file: missing h5p.json');

    const h5pJson = await h5pJsonFile.async('text');
    const h5pData = JSON.parse(h5pJson);

    // Read content/content.json
    const contentJsonFile = contents.file('content/content.json');
    if (!contentJsonFile) throw new Error('Invalid H5P file: missing content.json');

    const contentJson = await contentJsonFile.async('text');
    const contentData = JSON.parse(contentJson);

    // Get main library info
    const mainLibrary = h5pData.mainLibrary;
    const mainLib = h5pData.preloadedDependencies?.find(
        (dep: any) => dep.machineName === mainLibrary
    );

    return {
        title: h5pData.title || 'Untitled H5P Content',
        libraryName: mainLibrary,
        majorVersion: mainLib?.majorVersion || 1,
        minorVersion: mainLib?.minorVersion || 0,
        parameters: contentData,
        metadata: h5pData,
    };
}

/**
 * Extract H5P file to a directory
 */
export async function extractH5PFile(
    filePath: string,
    extractPath: string
): Promise<void> {
    const zip = new JSZip();
    const data = await fs.readFile(filePath);
    const contents = await zip.loadAsync(data);

    const resolvedExtractPath = path.resolve(extractPath);

    // Extract all files
    for (const filename in contents.files) {
        const file = contents.files[filename];
        if (!file.dir) {
            const content = await file.async('nodebuffer');
            const targetPath = path.resolve(extractPath, filename);

            // Prevent Zip Slip (path traversal)
            if (!targetPath.startsWith(resolvedExtractPath + path.sep)) {
                throw new Error(`Invalid H5P file path: ${filename}`);
            }

            await fs.mkdir(path.dirname(targetPath), { recursive: true });
            await fs.writeFile(targetPath, content);
        }
    }
}

/**
 * Validate H5P file structure
 */
export async function validateH5PFile(filePath: string): Promise<boolean> {
    try {
        const zip = new JSZip();
        const data = await fs.readFile(filePath);
        const contents = await zip.loadAsync(data);

        // Check required files
        const hasH5pJson = contents.file('h5p.json') !== null;
        const hasContentJson = contents.file('content/content.json') !== null;

        return hasH5pJson && hasContentJson;
    } catch (error) {
        return false;
    }
}
