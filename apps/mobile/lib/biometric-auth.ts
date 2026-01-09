import * as SecureStore from 'expo-secure-store';

// MOCKED Biometric Auth to prevent Native Module crashes in Expo Go

export async function isBiometricAvailable(): Promise<boolean> {
    console.log('[Biometric] Availability check skipped (Mocked)');
    return false;
}

export async function getSupportedBiometrics(): Promise<string[]> {
    return [];
}

export async function authenticateWithBiometric(
    promptMessage: string = 'Login with Biometrics'
): Promise<boolean> {
    console.log('[Biometric] Auth skipped (Mocked)');
    return false;
}

export async function storeCredentials(
    email: string,
    password: string
): Promise<void> {
    // We can still store credentials securely without biometric linkage
    console.log('[Biometric] Store credentials skipped (Mocked)');
}

export async function getStoredCredentials(): Promise<{
    email: string | null;
    password: string | null;
}> {
    return { email: null, password: null };
}

export async function clearBiometricData(): Promise<void> {
    console.log('[Biometric] Clear data skipped (Mocked)');
}

export async function isBiometricEnabled(): Promise<boolean> {
    return false;
}

export async function getBiometricTypeName(): Promise<string> {
    return 'Biometric';
}
