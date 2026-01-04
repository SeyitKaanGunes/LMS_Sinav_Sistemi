/**
 * OMR Bubble Detector
 * Detects and reads filled bubbles from processed form images
 * Enhanced with adaptive thresholding and multi-level detection
 */

import { ProcessedImage } from './processor';
import { OMRTemplate, BubbleRegion } from './template';

export interface BubbleResult {
    value: string | number;
    confidence: number;
    isFilled: boolean;
    fillPercentage?: number;
}

export interface OMRScanResult {
    scanId: string;
    timestamp: string;
    templateId: string;
    booklet?: string;
    classNumber?: string;
    studentNumber?: string;
    answers: Array<{
        question: number;
        answer: string;
        confidence: number;
        fillPercentage?: number;
    }>;
    name?: {
        raw: string;
        confidence: number;
    };
    quality: {
        overall: number;
        alignment: number;
        clarity: number;
    };
}

export class BubbleDetector {
    /**
     * Extract and analyze a single bubble region with multi-level detection
     */
    static async analyzeBubble(
        imageData: ProcessedImage,
        x: number,
        y: number,
        width: number,
        height: number
    ): Promise<{ filled: boolean; confidence: number; fillPercentage: number }> {
        // Extract ROI
        const roi = this.extractROI(imageData, x, y, width, height);

        // Count black pixels
        const totalPixels = width * height;
        let blackPixels = 0;

        for (let i = 0; i < roi.data.length; i++) {
            if (roi.data[i] < 128) { // Threshold for "black"
                blackPixels++;
            }
        }

        const fillPercentage = (blackPixels / totalPixels) * 100;

        // Multi-level detection with confidence scoring
        return this.classifyBubble(fillPercentage);
    }

    /**
     * Classify bubble based on fill percentage
     * Returns filled status and confidence score
     */
    private static classifyBubble(fillPercentage: number): {
        filled: boolean;
        confidence: number;
        fillPercentage: number;
    } {
        // Multi-level thresholds for better accuracy
        if (fillPercentage > 70) {
            // Definitely filled
            return { filled: true, confidence: 0.95, fillPercentage };
        } else if (fillPercentage > 50) {
            // Likely filled
            return { filled: true, confidence: 0.75, fillPercentage };
        } else if (fillPercentage > 30) {
            // Possibly filled (ambiguous)
            return { filled: true, confidence: 0.5, fillPercentage };
        } else if (fillPercentage > 15) {
            // Possibly empty (ambiguous)
            return { filled: false, confidence: 0.5, fillPercentage };
        } else {
            // Definitely empty
            return { filled: false, confidence: 0.95, fillPercentage };
        }
    }

    /**
     * Extract Region of Interest from image
     */
    private static extractROI(
        imageData: ProcessedImage,
        x: number,
        y: number,
        width: number,
        height: number
    ): ProcessedImage {
        const roi = new Uint8ClampedArray(width * height);
        const { width: imgWidth, data } = imageData;

        for (let row = 0; row < height; row++) {
            for (let col = 0; col < width; col++) {
                const srcIdx = (y + row) * imgWidth + (x + col);
                const dstIdx = row * width + col;
                roi[dstIdx] = data[srcIdx] || 0;
            }
        }

        return { width, height, data: roi };
    }

    /**
     * Read bubbles from a bubble region (e.g., answers, class number)
     */
    static async readBubbleRegion(
        imageData: ProcessedImage,
        region: BubbleRegion,
        template: OMRTemplate
    ): Promise<BubbleResult[]> {
        const results: BubbleResult[] = [];
        const bubbleWidth = Math.floor(region.width / region.cols);
        const bubbleHeight = Math.floor(region.height / region.rows);

        for (let row = 0; row < region.rows; row++) {
            let filled: string | null = null;
            let maxConfidence = 0;
            let maxFillPercentage = 0;

            for (let col = 0; col < region.cols; col++) {
                const x = Math.floor(region.x + col * (bubbleWidth + region.spacing.col));
                const y = Math.floor(region.y + row * (bubbleHeight + region.spacing.row));

                const bubble = await this.analyzeBubble(
                    imageData,
                    x,
                    y,
                    bubbleWidth,
                    bubbleHeight
                );

                if (bubble.filled && bubble.confidence > maxConfidence) {
                    filled = String.fromCharCode(65 + col); // A, B, C, D, E
                    maxConfidence = bubble.confidence;
                    maxFillPercentage = bubble.fillPercentage;
                }
            }

            results.push({
                value: filled || '',
                confidence: maxConfidence,
                isFilled: filled !== null,
                fillPercentage: maxFillPercentage,
            });
        }

        return results;
    }

    /**
     * Scan complete form and extract all data
     */
    static async scanForm(
        imageData: ProcessedImage,
        template: OMRTemplate
    ): Promise<OMRScanResult> {
        const scanId = `scan_${Date.now()}`;
        const timestamp = new Date().toISOString();

        // Read answers
        const answerResults = await this.readBubbleRegion(
            imageData,
            template.answers,
            template
        );

        const answers = answerResults.map((result, index) => ({
            question: index + 1,
            answer: result.value as string,
            confidence: result.confidence,
            fillPercentage: result.fillPercentage,
        }));

        // Calculate quality metrics
        const avgConfidence = answers.reduce((sum, a) => sum + a.confidence, 0) / answers.length;

        return {
            scanId,
            timestamp,
            templateId: template.id,
            answers,
            quality: {
                overall: avgConfidence,
                alignment: 0.0, // Will be calculated from corner detection
                clarity: avgConfidence,
            },
        };
    }
}
