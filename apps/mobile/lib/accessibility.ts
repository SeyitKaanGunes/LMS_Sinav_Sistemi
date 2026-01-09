/**
 * Accessibility Utilities for React Native
 * WCAG 2.1 AA Compliant Helpers
 */

import { AccessibilityInfo, Platform } from 'react-native';

/**
 * Common accessibility props for buttons
 */
export function buttonAccessibility(label: string, hint?: string) {
    return {
        accessible: true,
        accessibilityLabel: label,
        accessibilityHint: hint,
        accessibilityRole: 'button' as const,
    };
}

/**
 * Common accessibility props for links
 */
export function linkAccessibility(label: string, hint?: string) {
    return {
        accessible: true,
        accessibilityLabel: label,
        accessibilityHint: hint,
        accessibilityRole: 'link' as const,
    };
}

/**
 * Common accessibility props for images
 */
export function imageAccessibility(label: string) {
    return {
        accessible: true,
        accessibilityLabel: label,
        accessibilityRole: 'image' as const,
    };
}

/**
 * Common accessibility props for headers
 */
export function headerAccessibility(label: string, level: 1 | 2 | 3 = 1) {
    return {
        accessible: true,
        accessibilityLabel: label,
        accessibilityRole: 'header' as const,
        ...(Platform.OS === 'ios' && { accessibilityLevel: level }),
    };
}

/**
 * Common accessibility props for text inputs
 */
export function inputAccessibility(label: string, hint?: string, isRequired?: boolean) {
    return {
        accessible: true,
        accessibilityLabel: isRequired ? `${label}, required` : label,
        accessibilityHint: hint,
        accessibilityRole: 'none' as const, // Text inputs don't have a specific role
    };
}

/**
 * Common accessibility props for checkboxes
 */
export function checkboxAccessibility(label: string, isChecked: boolean) {
    return {
        accessible: true,
        accessibilityLabel: label,
        accessibilityRole: 'checkbox' as const,
        accessibilityState: { checked: isChecked },
    };
}

/**
 * Common accessibility props for radio buttons
 */
export function radioAccessibility(label: string, isSelected: boolean) {
    return {
        accessible: true,
        accessibilityLabel: label,
        accessibilityRole: 'radio' as const,
        accessibilityState: { selected: isSelected },
    };
}

/**
 * Common accessibility props for switches/toggles
 */
export function switchAccessibility(label: string, isOn: boolean) {
    return {
        accessible: true,
        accessibilityLabel: label,
        accessibilityRole: 'switch' as const,
        accessibilityState: { checked: isOn },
    };
}

/**
 * Common accessibility props for tabs
 */
export function tabAccessibility(label: string, isSelected: boolean, index: number, total: number) {
    return {
        accessible: true,
        accessibilityLabel: `${label}, tab ${index + 1} of ${total}`,
        accessibilityRole: 'tab' as const,
        accessibilityState: { selected: isSelected },
    };
}

/**
 * Common accessibility props for progress indicators
 */
export function progressAccessibility(label: string, value: number, max: number = 100) {
    const percentage = Math.round((value / max) * 100);
    return {
        accessible: true,
        accessibilityLabel: `${label}, ${percentage}% complete`,
        accessibilityRole: 'progressbar' as const,
        accessibilityValue: { now: value, min: 0, max },
    };
}

/**
 * Common accessibility props for alerts
 */
export function alertAccessibility(message: string) {
    return {
        accessible: true,
        accessibilityLabel: message,
        accessibilityRole: 'alert' as const,
        accessibilityLiveRegion: 'assertive' as const,
    };
}

/**
 * Announce text for screen readers
 */
export function announce(message: string) {
    AccessibilityInfo.announceForAccessibility(message);
}

/**
 * Check if screen reader is enabled
 */
export async function isScreenReaderEnabled(): Promise<boolean> {
    return AccessibilityInfo.isScreenReaderEnabled();
}

/**
 * Check if reduce motion is enabled
 */
export async function isReduceMotionEnabled(): Promise<boolean> {
    return AccessibilityInfo.isReduceMotionEnabled();
}

/**
 * Minimum touch target size (WCAG 2.1 AA: 44x44 points)
 */
export const MIN_TOUCH_TARGET = 44;

/**
 * Color contrast checker (simplified)
 * Returns true if contrast ratio is >= 4.5:1 (AA standard for normal text)
 */
export function hasGoodContrast(foreground: string, background: string): boolean {
    const getLuminance = (hex: string) => {
        const rgb = hex.replace('#', '').match(/.{2}/g)?.map(x => parseInt(x, 16) / 255) || [0, 0, 0];
        const [r, g, b] = rgb.map(c => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };

    const l1 = getLuminance(foreground);
    const l2 = getLuminance(background);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);

    return ratio >= 4.5;
}
