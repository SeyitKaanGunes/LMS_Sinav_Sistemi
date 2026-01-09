/**
 * OMR WebView Component
 * Opens the web OMR page in a WebView - uses the exact same code as web
 */

import React, { useRef, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ActivityIndicator,
} from 'react-native';
import { WebView } from 'react-native-webview';
import Constants from 'expo-constants';
import { useAuth } from '@/context/AuthContext';

const API_BASE = Constants.expoConfig?.extra?.apiUrl?.replace('/api', '') || 'http://10.0.2.2:4000';
const WEB_URL = API_BASE.replace(':4000', ':3000'); // Web runs on port 3000

interface OMRWebViewProps {
    onComplete: (result: any, imageUri: string) => void;
    onCancel: () => void;
}

export default function OMRWebView({ onComplete, onCancel }: OMRWebViewProps) {
    const { token } = useAuth();
    const webViewRef = useRef<WebView>(null);
    const [loading, setLoading] = useState(true);

    // Inject token for authentication
    const injectedJS = `
        (function() {
            localStorage.setItem('token', '${token}');
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ready' }));
        })();
        true;
    `;

    // Handle messages from WebView
    const handleMessage = (event: any) => {
        try {
            const data = JSON.parse(event.nativeEvent.data);

            if (data.type === 'omr_result') {
                onComplete(data.result, data.imageUri || '');
            } else if (data.type === 'omr_cancel') {
                onCancel();
            }
        } catch (e) {
            console.log('WebView message:', event.nativeEvent.data);
        }
    };

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={onCancel}>
                    <Text style={styles.cancelText}>Kapat</Text>
                </TouchableOpacity>
                <Text style={styles.title}>OMR Tarama</Text>
                <View style={{ width: 50 }} />
            </View>

            {loading && (
                <View style={styles.loadingOverlay}>
                    <ActivityIndicator size="large" color="#3b82f6" />
                    <Text style={styles.loadingText}>Yukleniyor...</Text>
                </View>
            )}

            <WebView
                ref={webViewRef}
                source={{ uri: `${WEB_URL}/omr` }}
                style={styles.webview}
                injectedJavaScript={injectedJS}
                onMessage={handleMessage}
                onLoadEnd={() => setLoading(false)}
                javaScriptEnabled={true}
                domStorageEnabled={true}
                startInLoadingState={true}
                scalesPageToFit={true}
                allowFileAccess={true}
                allowFileAccessFromFileURLs={true}
                mixedContentMode="always"
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#fff',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 50,
        paddingBottom: 16,
        paddingHorizontal: 16,
        backgroundColor: '#fff',
        borderBottomWidth: 1,
        borderBottomColor: '#e5e5e5',
    },
    title: {
        fontSize: 18,
        fontWeight: '600',
        color: '#111',
    },
    cancelText: {
        fontSize: 16,
        color: '#3b82f6',
    },
    webview: {
        flex: 1,
    },
    loadingOverlay: {
        position: 'absolute',
        top: 100,
        left: 0,
        right: 0,
        bottom: 0,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#fff',
        zIndex: 10,
    },
    loadingText: {
        marginTop: 16,
        fontSize: 16,
        color: '#666',
    },
});
