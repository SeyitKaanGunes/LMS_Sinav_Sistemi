/**
 * Hotspot Question Validator & Grader
 * 
 * Görseller üzerinde belirli bölgeleri tıklatma soruları
 * 
 * Format:
 * {
 *   imageUrl: "https://...",
 *   hotspots: [
 *     { x: 100, y: 150, radius: 20, label: "A" },
 *     { x: 300, y: 200, radius: 25, label: "B" }
 *   ],
 *   correctHotspots: ["A"],
 *   imageWidth: 800,
 *   imageHeight: 600
 * }
 */

export interface HotspotQuestionData {
    imageUrl: string;
    hotspots: {
        x: number;           // X koordinatı (piksel)
        y: number;           // Y koordinatı (piksel)
        radius: number;      // Tıklanabilir alan yarıçapı
        label: string;       // Hotspot etiketi (A, B, C...)
    }[];
    correctHotspots: string[];  // Doğru hotspot etiketleri
    imageWidth: number;         // Görsel genişliği
    imageHeight: number;        // Görsel yüksekliği
    isMultiple?: boolean;       // Çoklu seçim (default: false)
}

export interface HotspotAnswer {
    selectedHotspots: string[];  // Seçilen hotspot etiketleri
}

/**
 * Validate hotspot question data
 */
export function validateHotspotQuestion(data: any): {
    valid: boolean;
    error?: string;
    data?: HotspotQuestionData;
} {
    if (!data || typeof data !== 'object') {
        return { valid: false, error: 'Invalid question data' };
    }

    const { imageUrl, hotspots, correctHotspots, imageWidth, imageHeight, isMultiple } = data;

    // Image URL zorunlu
    if (!imageUrl || typeof imageUrl !== 'string') {
        return { valid: false, error: 'Image URL is required' };
    }

    // Hotspots array olmalı
    if (!Array.isArray(hotspots) || hotspots.length === 0) {
        return { valid: false, error: 'At least one hotspot is required' };
    }

    // Her hotspot'u validate et
    for (const hotspot of hotspots) {
        if (typeof hotspot !== 'object' || hotspot === null) {
            return { valid: false, error: 'Invalid hotspot format' };
        }

        const { x, y, radius, label } = hotspot;

        if (typeof x !== 'number' || typeof y !== 'number') {
            return { valid: false, error: 'Hotspot x and y must be numbers' };
        }

        if (typeof radius !== 'number' || radius <= 0) {
            return { valid: false, error: 'Hotspot radius must be a positive number' };
        }

        if (!label || typeof label !== 'string') {
            return { valid: false, error: 'Hotspot label is required' };
        }
    }

    // Correct hotspots array olmalı
    if (!Array.isArray(correctHotspots) || correctHotspots.length === 0) {
        return { valid: false, error: 'At least one correct hotspot is required' };
    }

    // Correct hotspots mevcut hotspot'lardan olmalı
    const hotspotLabels = hotspots.map(h => h.label);
    for (const label of correctHotspots) {
        if (!hotspotLabels.includes(label)) {
            return { valid: false, error: `Correct hotspot "${label}" not found in hotspots` };
        }
    }

    // Image dimensions
    if (typeof imageWidth !== 'number' || imageWidth <= 0) {
        return { valid: false, error: 'Valid image width is required' };
    }

    if (typeof imageHeight !== 'number' || imageHeight <= 0) {
        return { valid: false, error: 'Valid image height is required' };
    }

    return {
        valid: true,
        data: {
            imageUrl,
            hotspots,
            correctHotspots,
            imageWidth,
            imageHeight,
            isMultiple: isMultiple ?? false,
        },
    };
}

/**
 * Grade hotspot question
 */
export function gradeHotspotQuestion(
    questionData: HotspotQuestionData,
    studentAnswer: HotspotAnswer,
    maxPoints: number
): {
    score: number;
    feedback: string;
} {
    const { correctHotspots, isMultiple } = questionData;
    const { selectedHotspots } = studentAnswer;

    if (!selectedHotspots || !Array.isArray(selectedHotspots)) {
        return {
            score: 0,
            feedback: 'No hotspots selected',
        };
    }

    if (isMultiple) {
        // Çoklu seçim - tüm doğruları seçmeli, yanlış seçmemeli
        const correctSet = new Set(correctHotspots);
        const selectedSet = new Set(selectedHotspots);

        const correctSelected = selectedHotspots.filter(s => correctSet.has(s)).length;
        const incorrectSelected = selectedHotspots.filter(s => !correctSet.has(s)).length;
        const missedCorrect = correctHotspots.filter(c => !selectedSet.has(c)).length;

        // Tam doğru
        if (correctSelected === correctHotspots.length && incorrectSelected === 0) {
            return {
                score: maxPoints,
                feedback: `Doğru! Tüm hot spotları buldunuz.`,
            };
        }

        // Kısmi puan
        const partialScore = (correctSelected / correctHotspots.length) * maxPoints;

        return {
            score: Math.max(0, partialScore - (incorrectSelected * (maxPoints / correctHotspots.length))),
            feedback: `Kısmi doğru. ${correctSelected}/${correctHotspots.length} doğru, ${incorrectSelected} yanlış seçtiniz.`,
        };
    } else {
        // Tek seçim
        const isCorrect = selectedHotspots.length === 1 && correctHotspots.includes(selectedHotspots[0]);

        if (isCorrect) {
            return {
                score: maxPoints,
                feedback: 'Doğru!',
            };
        } else {
            return {
                score: 0,
                feedback: `Yanlış. Doğru cevap: ${correctHotspots.join(', ')}`,
            };
        }
    }
}
