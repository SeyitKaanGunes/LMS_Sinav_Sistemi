import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

/**
 * Check if biometric authentication is available on device
 */
export async function isBiometricAvailable(): Promise<boolean> {
    try {
        const compatible = await LocalAuthentication.hasHardwareAsync();
        if (!compatible) {
            return false;
        }

        const enrolled = await LocalAuthentication.isEnrolledAsync();
        return enrolled;
    } catch (error) {
        console.error('[Biometric] Availability check error:', error);
        return false;
    }
}

/**
 * Get supported biometric types
 */
export async function getSupportedBiometrics(): Promise<string[]> {
    try {
        const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
        return types.map(type => {
            switch (type) {
                case LocalAuthentication.AuthenticationType.FINGERPRINT:
                    return 'Fingerprint';
                case LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION:
                    return 'Face Recognition';
                case LocalAuthentication.AuthenticationType.IRIS:
                    return 'Iris';
                default:
                    return 'Unknown';
            }
        });
    } catch (error) {
        console.error('[Biometric] Get types error:', error);
        return [];
    }
}

/**
 * Authenticate with biometric
 */
export async function authenticateWithBiometric(
    promptMessage: string = 'Login with Biometrics'
): Promise<boolean> {
    try {
        const result = await LocalAuthentication.authenticateAsync({
            promptMessage,
            cancelLabel: 'Use Password',
            disableDeviceFallback: false,
            fallbackLabel: 'Enter Password',
        });

        if (result.success) {
            console.log('[Biometric] Authentication successful');
            return true;
        } else {
            console.log('[Biometric] Authentication failed:', result.error);
            return false;
        }
    } catch (error) {
        console.error('[Biometric] Authentication error:', error);
        return false;
    }
}

/**
 * Store user credentials securely for biometric login
 */
export async function storeCredentials(
    email: string,
    password: string
): Promise<void> {
    try {
        await SecureStore.setItemAsync('biometric_email', email);
        await SecureStore.setItemAsync('biometric_password', password);
        await SecureStore.setItemAsync('biometric_enabled', 'true');
        console.log('[Biometric] Credentials stored securely');
    } catch (error) {
        console.error('[Biometric] Store credentials error:', error);
        throw error;
    }
}

/**
 * Get stored credentials
 */
export async function getStoredCredentials(): Promise<{
    email: string | null;
    password: string | null;
}> {
    try {
        const email = await SecureStore.getItemAsync('biometric_email');
        const password = await SecureStore.getItemAsync('biometric_password');
        return { email, password };
    } catch (error) {
        console.error('[Biometric] Get credentials error:', error);
        return { email: null, password: null };
    }
}

/**
 * Clear biometric data (disable biometric login)
 */
export async function clearBiometricData(): Promise<void> {
    try {
        await SecureStore.deleteItemAsync('biometric_email');
        await SecureStore.deleteItemAsync('biometric_password');
        await SecureStore.deleteItemAsync('biometric_enabled');
        console.log('[Biometric] Data cleared');
    } catch (error) {
        console.error('[Biometric] Clear data error:', error);
    }
}

/**
 * Check if biometric login is enabled
 */
export async function isBiometricEnabled(): Promise<boolean> {
    try {
        const enabled = await SecureStore.getItemAsync('biometric_enabled');
        return enabled === 'true';
    } catch (error) {
        console.error('[Biometric] Check enabled error:', error);
        return false;
    }
}

/**
 * Get biometric type name for UI
 */
export async function getBiometricTypeName(): Promise<string> {
    const types = await getSupportedBiometrics();

    if (types.includes('Face Recognition')) {
        return 'Face ID';
    } else if (types.includes('Fingerprint')) {
        return 'Touch ID';
    } else if (types.includes('Iris')) {
        return 'Iris';
    }

    return 'Biometric';
}
