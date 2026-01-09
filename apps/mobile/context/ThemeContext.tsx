import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useColorScheme, ColorSchemeName } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_KEY = 'app_theme';
const LEGACY_DARK_MODE_KEY = 'dark_mode';

export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeColors {
    // Backgrounds
    background: string;
    surface: string;
    surfaceVariant: string;
    card: string;

    // Text
    text: string;
    textSecondary: string;
    textMuted: string;

    // Primary
    primary: string;
    primaryLight: string;
    primaryDark: string;
    onPrimary: string;

    // Semantic
    success: string;
    warning: string;
    error: string;
    info: string;

    // Borders
    border: string;
    divider: string;

    // Input
    inputBackground: string;
    inputBorder: string;
    placeholder: string;

    // Tab bar
    tabBarBackground: string;
    tabBarBorder: string;
    tabBarActive: string;
    tabBarInactive: string;
}

const lightColors: ThemeColors = {
    background: '#f5f5f5',
    surface: '#ffffff',
    surfaceVariant: '#f3f4f6',
    card: '#ffffff',

    text: '#111827',
    textSecondary: '#374151',
    textMuted: '#6b7280',

    primary: '#2563eb',
    primaryLight: '#3b82f6',
    primaryDark: '#1d4ed8',
    onPrimary: '#ffffff',

    success: '#22c55e',
    warning: '#f59e0b',
    error: '#ef4444',
    info: '#3b82f6',

    border: '#e5e7eb',
    divider: '#d1d5db',

    inputBackground: '#ffffff',
    inputBorder: '#d1d5db',
    placeholder: '#9ca3af',

    tabBarBackground: '#ffffff',
    tabBarBorder: '#e5e7eb',
    tabBarActive: '#2563eb',
    tabBarInactive: '#6b7280',
};

const darkColors: ThemeColors = {
    background: '#0f172a',
    surface: '#1e293b',
    surfaceVariant: '#334155',
    card: '#1e293b',

    text: '#f8fafc',
    textSecondary: '#e2e8f0',
    textMuted: '#94a3b8',

    primary: '#3b82f6',
    primaryLight: '#60a5fa',
    primaryDark: '#2563eb',
    onPrimary: '#ffffff',

    success: '#22c55e',
    warning: '#f59e0b',
    error: '#ef4444',
    info: '#60a5fa',

    border: '#334155',
    divider: '#475569',

    inputBackground: '#1e293b',
    inputBorder: '#475569',
    placeholder: '#64748b',

    tabBarBackground: '#1e293b',
    tabBarBorder: '#334155',
    tabBarActive: '#60a5fa',
    tabBarInactive: '#94a3b8',
};

interface ThemeContextType {
    themeMode: ThemeMode;
    isDark: boolean;
    colors: ThemeColors;
    setThemeMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
    const systemColorScheme = useColorScheme();
    const [themeMode, setThemeModeState] = useState<ThemeMode>('system');

    // Load saved theme preference
    useEffect(() => {
        const load = async () => {
            const saved = await AsyncStorage.getItem(THEME_KEY);
            if (saved === 'light' || saved === 'dark' || saved === 'system') {
                setThemeModeState(saved);
                return;
            }

            const legacyDarkMode = await AsyncStorage.getItem(LEGACY_DARK_MODE_KEY);
            if (legacyDarkMode === null) return;

            const migrated: ThemeMode = legacyDarkMode === 'true' ? 'dark' : 'light';
            setThemeModeState(migrated);
            await AsyncStorage.setItem(THEME_KEY, migrated);
            await AsyncStorage.removeItem(LEGACY_DARK_MODE_KEY).catch(() => {});
        };

        load().catch((err) => console.error('[Theme] Failed to load theme:', err));
    }, []);

    // Determine if dark mode should be active
    const isDark = themeMode === 'system'
        ? systemColorScheme === 'dark'
        : themeMode === 'dark';

    const colors = isDark ? darkColors : lightColors;

    const setThemeMode = async (mode: ThemeMode) => {
        setThemeModeState(mode);
        await AsyncStorage.setItem(THEME_KEY, mode);
    };

    return (
        <ThemeContext.Provider value={{ themeMode, isDark, colors, setThemeMode }}>
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
}

// Export colors for direct access
export { lightColors, darkColors };
export type { ThemeColors };
