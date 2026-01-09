import crypto from 'crypto';

/**
 * Plagiarism Detection Service
 * Text similarity analysis using multiple algorithms
 */
export class PlagiarismService {
    private readonly MIN_SIMILARITY_THRESHOLD = 0.3; // 30%
    private readonly SHINGLE_SIZE = 5; // For Jaccard similarity

    /**
     * Check text similarity against a set of source texts
     */
    async checkSimilarity(
        submittedText: string,
        sourcesTexts: Array<{ id: string; text: string; source: string }>
    ): Promise<PlagiarismResult> {
        const normalizedSubmission = this.normalizeText(submittedText);
        const submissionFingerprint = this.generateFingerprint(normalizedSubmission);

        const matches: SimilarityMatch[] = [];
        let highestSimilarity = 0;

        for (const source of sourcesTexts) {
            const normalizedSource = this.normalizeText(source.text);

            // Calculate multiple similarity metrics
            const jaccardSim = this.jaccardSimilarity(normalizedSubmission, normalizedSource);
            const cosineSim = this.cosineSimilarity(normalizedSubmission, normalizedSource);
            const lcsPercentage = this.longestCommonSubsequencePercentage(normalizedSubmission, normalizedSource);

            // Weighted average
            const overallSimilarity = (jaccardSim * 0.4) + (cosineSim * 0.3) + (lcsPercentage * 0.3);

            if (overallSimilarity >= this.MIN_SIMILARITY_THRESHOLD) {
                const matchedPhrases = this.findMatchedPhrases(normalizedSubmission, normalizedSource);

                matches.push({
                    sourceId: source.id,
                    sourceName: source.source,
                    similarity: Math.round(overallSimilarity * 100),
                    matchedPhrases,
                    metrics: {
                        jaccard: Math.round(jaccardSim * 100),
                        cosine: Math.round(cosineSim * 100),
                        lcs: Math.round(lcsPercentage * 100),
                    },
                });

                if (overallSimilarity > highestSimilarity) {
                    highestSimilarity = overallSimilarity;
                }
            }
        }

        // Sort by similarity descending
        matches.sort((a, b) => b.similarity - a.similarity);

        return {
            overallScore: Math.round(highestSimilarity * 100),
            originalityScore: Math.round((1 - highestSimilarity) * 100),
            matches,
            flags: this.generateFlags(highestSimilarity, matches.length),
            fingerprint: submissionFingerprint,
            wordCount: normalizedSubmission.split(/\s+/).length,
            analyzedAt: new Date().toISOString(),
        };
    }

    /**
     * Compare two submissions against each other
     */
    async compareSubmissions(
        text1: string,
        text2: string
    ): Promise<{ similarity: number; metrics: SimilarityMetrics }> {
        const norm1 = this.normalizeText(text1);
        const norm2 = this.normalizeText(text2);

        return {
            similarity: Math.round(this.jaccardSimilarity(norm1, norm2) * 100),
            metrics: {
                jaccard: Math.round(this.jaccardSimilarity(norm1, norm2) * 100),
                cosine: Math.round(this.cosineSimilarity(norm1, norm2) * 100),
                lcs: Math.round(this.longestCommonSubsequencePercentage(norm1, norm2) * 100),
            },
        };
    }

    /**
     * Check submission against all previous submissions in quiz
     */
    async checkAgainstQuizSubmissions(
        submissionText: string,
        previousSubmissions: Array<{ id: string; text: string; userId: string; userName: string }>
    ): Promise<PlagiarismResult> {
        const sources = previousSubmissions.map(sub => ({
            id: sub.id,
            text: sub.text,
            source: `Student: ${sub.userName}`,
        }));

        return this.checkSimilarity(submissionText, sources);
    }

    // ============= Algorithm Implementations =============

    /**
     * Normalize text for comparison
     */
    private normalizeText(text: string): string {
        return text
            .toLowerCase()
            .replace(/[^\w\s]/g, '') // Remove punctuation
            .replace(/\s+/g, ' ')    // Normalize whitespace
            .trim();
    }

    /**
     * Generate document fingerprint using hashing
     */
    private generateFingerprint(text: string): string {
        return crypto.createHash('sha256').update(text).digest('hex').substring(0, 16);
    }

    /**
     * Jaccard Similarity using shingles (n-grams)
     */
    private jaccardSimilarity(text1: string, text2: string): number {
        const shingles1 = this.getShingles(text1);
        const shingles2 = this.getShingles(text2);

        const intersection = new Set([...shingles1].filter(x => shingles2.has(x)));
        const union = new Set([...shingles1, ...shingles2]);

        if (union.size === 0) return 0;
        return intersection.size / union.size;
    }

    /**
     * Get word shingles (n-grams)
     */
    private getShingles(text: string): Set<string> {
        const words = text.split(/\s+/);
        const shingles = new Set<string>();

        for (let i = 0; i <= words.length - this.SHINGLE_SIZE; i++) {
            const shingle = words.slice(i, i + this.SHINGLE_SIZE).join(' ');
            shingles.add(shingle);
        }

        return shingles;
    }

    /**
     * Cosine Similarity using TF-IDF like approach
     */
    private cosineSimilarity(text1: string, text2: string): number {
        const words1 = text1.split(/\s+/);
        const words2 = text2.split(/\s+/);

        const wordSet = new Set([...words1, ...words2]);
        const vec1: number[] = [];
        const vec2: number[] = [];

        for (const word of wordSet) {
            vec1.push(words1.filter(w => w === word).length);
            vec2.push(words2.filter(w => w === word).length);
        }

        const dotProduct = vec1.reduce((sum, val, i) => sum + val * vec2[i], 0);
        const mag1 = Math.sqrt(vec1.reduce((sum, val) => sum + val * val, 0));
        const mag2 = Math.sqrt(vec2.reduce((sum, val) => sum + val * val, 0));

        if (mag1 === 0 || mag2 === 0) return 0;
        return dotProduct / (mag1 * mag2);
    }

    /**
     * Longest Common Subsequence percentage
     */
    private longestCommonSubsequencePercentage(text1: string, text2: string): number {
        const words1 = text1.split(/\s+/);
        const words2 = text2.split(/\s+/);
        const lcsLength = this.lcsLength(words1, words2);

        const maxLength = Math.max(words1.length, words2.length);
        if (maxLength === 0) return 0;

        return lcsLength / maxLength;
    }

    /**
     * Calculate LCS length using dynamic programming
     */
    private lcsLength(arr1: string[], arr2: string[]): number {
        const m = arr1.length;
        const n = arr2.length;

        // Use rolling array for memory efficiency
        const dp: number[][] = Array(2).fill(null).map(() => Array(n + 1).fill(0));

        for (let i = 1; i <= m; i++) {
            for (let j = 1; j <= n; j++) {
                if (arr1[i - 1] === arr2[j - 1]) {
                    dp[i % 2][j] = dp[(i - 1) % 2][j - 1] + 1;
                } else {
                    dp[i % 2][j] = Math.max(dp[(i - 1) % 2][j], dp[i % 2][j - 1]);
                }
            }
        }

        return dp[m % 2][n];
    }

    /**
     * Find matched phrases between texts
     */
    private findMatchedPhrases(text1: string, text2: string): string[] {
        const phrases: string[] = [];
        const words1 = text1.split(/\s+/);
        const words2Set = new Set(text2.split(/\s+/));

        let currentPhrase: string[] = [];

        for (const word of words1) {
            if (words2Set.has(word)) {
                currentPhrase.push(word);
            } else {
                if (currentPhrase.length >= 4) {
                    phrases.push(currentPhrase.join(' '));
                }
                currentPhrase = [];
            }
        }

        if (currentPhrase.length >= 4) {
            phrases.push(currentPhrase.join(' '));
        }

        return phrases.slice(0, 10); // Return top 10 matches
    }

    /**
     * Generate flags based on similarity
     */
    private generateFlags(similarity: number, matchCount: number): PlagiarismFlag[] {
        const flags: PlagiarismFlag[] = [];

        if (similarity >= 0.8) {
            flags.push({ level: 'critical', message: 'Very high similarity detected (>80%)' });
        } else if (similarity >= 0.5) {
            flags.push({ level: 'warning', message: 'Significant similarity detected (50-80%)' });
        } else if (similarity >= 0.3) {
            flags.push({ level: 'info', message: 'Some similarity detected (30-50%)' });
        }

        if (matchCount >= 3) {
            flags.push({ level: 'warning', message: `Multiple sources matched (${matchCount})` });
        }

        return flags;
    }
}

// ============= Interfaces =============

export interface PlagiarismResult {
    overallScore: number; // 0-100, higher = more similar
    originalityScore: number; // 0-100, higher = more original
    matches: SimilarityMatch[];
    flags: PlagiarismFlag[];
    fingerprint: string;
    wordCount: number;
    analyzedAt: string;
}

export interface SimilarityMatch {
    sourceId: string;
    sourceName: string;
    similarity: number;
    matchedPhrases: string[];
    metrics: SimilarityMetrics;
}

export interface SimilarityMetrics {
    jaccard: number;
    cosine: number;
    lcs: number;
}

export interface PlagiarismFlag {
    level: 'info' | 'warning' | 'critical';
    message: string;
}

export const plagiarismService = new PlagiarismService();
