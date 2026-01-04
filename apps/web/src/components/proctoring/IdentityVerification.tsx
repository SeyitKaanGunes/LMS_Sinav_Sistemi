'use client';

import React, { useState, useRef, useCallback } from 'react';

interface IdentityVerificationProps {
  onComplete: (idDocument: File, faceCapture: File) => Promise<void>;
  onSkip?: () => void;
  required?: boolean;
}

type Step = 'intro' | 'id-document' | 'face-capture' | 'review' | 'submitting' | 'complete';

export const IdentityVerification: React.FC<IdentityVerificationProps> = ({
  onComplete,
  onSkip,
  required = true,
}) => {
  const [step, setStep] = useState<Step>('intro');
  const [idDocument, setIdDocument] = useState<File | null>(null);
  const [idPreview, setIdPreview] = useState<string | null>(null);
  const [faceCapture, setFaceCapture] = useState<File | null>(null);
  const [facePreview, setFacePreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isWebcamActive, setIsWebcamActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Start webcam for face capture
  const startWebcam = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setIsWebcamActive(true);
      setError(null);
    } catch (err) {
      setError('Kameraya erisilemedi. Lutfen izin verin.');
      console.error('Webcam error:', err);
    }
  }, []);

  // Stop webcam
  const stopWebcam = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setIsWebcamActive(false);
  }, []);

  // Capture face photo from webcam
  const captureFace = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    // Mirror the image
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0);

    canvas.toBlob((blob) => {
      if (blob) {
        const file = new File([blob], 'face-capture.jpg', { type: 'image/jpeg' });
        setFaceCapture(file);
        setFacePreview(canvas.toDataURL('image/jpeg'));
        stopWebcam();
      }
    }, 'image/jpeg', 0.9);
  }, [stopWebcam]);

  // Handle ID document file selection
  const handleIdFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      setError('Lutfen bir gorsel dosyasi secin (JPG, PNG)');
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      setError('Dosya boyutu 10MB\'dan kucuk olmalidir');
      return;
    }

    setIdDocument(file);
    setError(null);

    // Create preview
    const reader = new FileReader();
    reader.onload = (e) => {
      setIdPreview(e.target?.result as string);
    };
    reader.readAsDataURL(file);
  }, []);

  // Handle ID document camera capture
  const handleIdCameraCapture = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'environment', // Use back camera for documents
        },
      });

      // Create a temporary video element
      const video = document.createElement('video');
      video.srcObject = stream;
      video.play();

      // Wait for video to be ready
      await new Promise((resolve) => {
        video.onloadedmetadata = resolve;
      });

      // Capture frame
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(video, 0, 0);

      // Stop stream
      stream.getTracks().forEach(track => track.stop());

      // Convert to file
      canvas.toBlob((blob) => {
        if (blob) {
          const file = new File([blob], 'id-document.jpg', { type: 'image/jpeg' });
          setIdDocument(file);
          setIdPreview(canvas.toDataURL('image/jpeg'));
          setError(null);
        }
      }, 'image/jpeg', 0.9);
    } catch (err) {
      setError('Kamera kullanilamadi. Lutfen dosya yuklemeyi deneyin.');
      console.error('Camera capture error:', err);
    }
  }, []);

  // Submit verification
  const handleSubmit = useCallback(async () => {
    if (!idDocument || !faceCapture) {
      setError('Hem kimlik belgesi hem de yuz fotografı gereklidir');
      return;
    }

    setStep('submitting');
    try {
      await onComplete(idDocument, faceCapture);
      setStep('complete');
    } catch (err) {
      setError('Dogrulama gonderilemedi. Lutfen tekrar deneyin.');
      setStep('review');
    }
  }, [idDocument, faceCapture, onComplete]);

  // Reset a specific capture
  const resetIdDocument = () => {
    setIdDocument(null);
    setIdPreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const resetFaceCapture = () => {
    setFaceCapture(null);
    setFacePreview(null);
  };

  // Render step content
  const renderStep = () => {
    switch (step) {
      case 'intro':
        return (
          <div className="text-center">
            <div className="w-20 h-20 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center mx-auto mb-6">
              <svg className="w-10 h-10 text-blue-600 dark:text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
              </svg>
            </div>
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
              Kimlik Dogrulama
            </h2>
            <p className="text-gray-600 dark:text-gray-400 mb-6">
              Sinava baslamadan once kimliginizi dogrulamamiz gerekmektedir.
              Bu islem bir kez yapilir ve bilgileriniz guvenli sekilde saklanir.
            </p>
            <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 mb-6 text-left">
              <h3 className="font-medium text-gray-900 dark:text-white mb-2">Ihtiyaciniz olanlar:</h3>
              <ul className="space-y-2 text-sm text-gray-600 dark:text-gray-400">
                <li className="flex items-center gap-2">
                  <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Fotografli kimlik belgesi (Nufus cuzdani, ehliyet veya pasaport)
                </li>
                <li className="flex items-center gap-2">
                  <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Calisir durumda bir web kamerasi
                </li>
                <li className="flex items-center gap-2">
                  <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Iyi aydinlatilmis bir ortam
                </li>
              </ul>
            </div>
            <div className="flex gap-3 justify-center">
              {!required && onSkip && (
                <button
                  onClick={onSkip}
                  className="btn btn-secondary"
                >
                  Atla
                </button>
              )}
              <button
                onClick={() => setStep('id-document')}
                className="btn btn-primary"
              >
                Basla
              </button>
            </div>
          </div>
        );

      case 'id-document':
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
              Adim 1: Kimlik Belgesi
            </h2>
            <p className="text-gray-600 dark:text-gray-400 mb-6">
              Kimlik belgenizin on yuzunun fotografini cekin veya yukleyin.
            </p>

            {!idPreview ? (
              <div className="space-y-4">
                {/* Camera capture option */}
                <button
                  onClick={handleIdCameraCapture}
                  className="w-full p-6 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg hover:border-blue-500 dark:hover:border-blue-400 transition-colors"
                >
                  <div className="flex flex-col items-center">
                    <svg className="w-12 h-12 text-gray-400 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    <span className="text-gray-700 dark:text-gray-300 font-medium">Kamera ile Cek</span>
                    <span className="text-sm text-gray-500">Arka kamerayi kullanir</span>
                  </div>
                </button>

                {/* File upload option */}
                <div className="relative">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleIdFileSelect}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <div className="w-full p-6 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg hover:border-blue-500 dark:hover:border-blue-400 transition-colors">
                    <div className="flex flex-col items-center">
                      <svg className="w-12 h-12 text-gray-400 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      <span className="text-gray-700 dark:text-gray-300 font-medium">Dosya Yukle</span>
                      <span className="text-sm text-gray-500">JPG, PNG - Maks. 10MB</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="relative aspect-[3/2] bg-gray-100 dark:bg-gray-800 rounded-lg overflow-hidden">
                  <img
                    src={idPreview}
                    alt="ID Document"
                    className="w-full h-full object-contain"
                  />
                  <button
                    onClick={resetIdDocument}
                    className="absolute top-2 right-2 p-2 bg-red-600 text-white rounded-full hover:bg-red-700"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
                <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-3">
                  <div className="flex items-center gap-2 text-green-700 dark:text-green-400">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span className="font-medium">Kimlik belgesi yuklendi</span>
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-400 text-sm">
                {error}
              </div>
            )}

            <div className="mt-6 flex justify-between">
              <button
                onClick={() => setStep('intro')}
                className="btn btn-secondary"
              >
                Geri
              </button>
              <button
                onClick={() => {
                  if (idDocument) {
                    setStep('face-capture');
                    setError(null);
                  } else {
                    setError('Lutfen kimlik belgenizi yukleyin');
                  }
                }}
                className="btn btn-primary"
                disabled={!idDocument}
              >
                Devam
              </button>
            </div>
          </div>
        );

      case 'face-capture':
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
              Adim 2: Yuz Fotografı
            </h2>
            <p className="text-gray-600 dark:text-gray-400 mb-6">
              Yuzunuzun net bir fotografini cekin. Kimlik belgenizle eslestirilecektir.
            </p>

            {!facePreview ? (
              <div className="space-y-4">
                {/* Webcam view */}
                <div className="relative aspect-video bg-black rounded-lg overflow-hidden">
                  {isWebcamActive ? (
                    <>
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-cover scale-x-[-1]"
                      />
                      {/* Face guide overlay */}
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="w-48 h-64 border-4 border-white/50 rounded-full"></div>
                      </div>
                    </>
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
                      <svg className="w-16 h-16 mb-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                      </svg>
                      <p className="text-gray-400">Kamera kapalı</p>
                    </div>
                  )}
                </div>

                {/* Hidden canvas for capture */}
                <canvas ref={canvasRef} className="hidden" />

                {/* Controls */}
                <div className="flex justify-center gap-4">
                  {!isWebcamActive ? (
                    <button
                      onClick={startWebcam}
                      className="btn btn-primary flex items-center gap-2"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                      </svg>
                      Kamerayi Ac
                    </button>
                  ) : (
                    <button
                      onClick={captureFace}
                      className="btn btn-primary flex items-center gap-2 px-8"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                      Fotograf Cek
                    </button>
                  )}
                </div>

                {/* Tips */}
                <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4">
                  <h4 className="font-medium text-blue-800 dark:text-blue-200 mb-2">Ipuclari:</h4>
                  <ul className="text-sm text-blue-700 dark:text-blue-300 space-y-1">
                    <li>• Yuzunuz tamamen gorunur olmali</li>
                    <li>• Iyi aydinlatilmis bir ortamda olun</li>
                    <li>• Gozluk ve sapka cikartin</li>
                    <li>• Kameraya dogru bakin</li>
                  </ul>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="relative aspect-video bg-gray-100 dark:bg-gray-800 rounded-lg overflow-hidden">
                  <img
                    src={facePreview}
                    alt="Face Capture"
                    className="w-full h-full object-contain"
                  />
                  <button
                    onClick={resetFaceCapture}
                    className="absolute top-2 right-2 p-2 bg-red-600 text-white rounded-full hover:bg-red-700"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
                <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-3">
                  <div className="flex items-center gap-2 text-green-700 dark:text-green-400">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span className="font-medium">Yuz fotografı alindi</span>
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-400 text-sm">
                {error}
              </div>
            )}

            <div className="mt-6 flex justify-between">
              <button
                onClick={() => {
                  stopWebcam();
                  setStep('id-document');
                }}
                className="btn btn-secondary"
              >
                Geri
              </button>
              <button
                onClick={() => {
                  if (faceCapture) {
                    stopWebcam();
                    setStep('review');
                    setError(null);
                  } else {
                    setError('Lutfen yuz fotografınızı cekin');
                  }
                }}
                className="btn btn-primary"
                disabled={!faceCapture}
              >
                Devam
              </button>
            </div>
          </div>
        );

      case 'review':
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
              Adim 3: Onay
            </h2>
            <p className="text-gray-600 dark:text-gray-400 mb-6">
              Yuklediklerinizi kontrol edin ve onaylayin.
            </p>

            <div className="grid grid-cols-2 gap-4 mb-6">
              {/* ID Document */}
              <div>
                <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Kimlik Belgesi</h4>
                <div className="relative aspect-[3/2] bg-gray-100 dark:bg-gray-800 rounded-lg overflow-hidden">
                  {idPreview && (
                    <img
                      src={idPreview}
                      alt="ID Document"
                      className="w-full h-full object-contain"
                    />
                  )}
                </div>
                <button
                  onClick={() => setStep('id-document')}
                  className="mt-2 text-sm text-blue-600 hover:underline"
                >
                  Degistir
                </button>
              </div>

              {/* Face Capture */}
              <div>
                <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Yuz Fotografı</h4>
                <div className="relative aspect-[3/2] bg-gray-100 dark:bg-gray-800 rounded-lg overflow-hidden">
                  {facePreview && (
                    <img
                      src={facePreview}
                      alt="Face Capture"
                      className="w-full h-full object-contain"
                    />
                  )}
                </div>
                <button
                  onClick={() => setStep('face-capture')}
                  className="mt-2 text-sm text-blue-600 hover:underline"
                >
                  Degistir
                </button>
              </div>
            </div>

            {/* Consent */}
            <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 mb-6">
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Gonderme butonuna tiklayarak, kimlik bilgilerinizin sinav
                guvenligi amaciyla kullanilmasini ve saklanmasini kabul
                etmis olursunuz.
              </p>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-400 text-sm">
                {error}
              </div>
            )}

            <div className="flex justify-between">
              <button
                onClick={() => setStep('face-capture')}
                className="btn btn-secondary"
              >
                Geri
              </button>
              <button
                onClick={handleSubmit}
                className="btn btn-primary"
              >
                Onayla ve Gonder
              </button>
            </div>
          </div>
        );

      case 'submitting':
        return (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600 mx-auto mb-6"></div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
              Dogrulama Gonderiliyor
            </h2>
            <p className="text-gray-600 dark:text-gray-400">
              Lutfen bekleyin...
            </p>
          </div>
        );

      case 'complete':
        return (
          <div className="text-center py-12">
            <div className="w-20 h-20 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center mx-auto mb-6">
              <svg className="w-10 h-10 text-green-600 dark:text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
              Kimlik Dogrulamasi Tamamlandi
            </h2>
            <p className="text-gray-600 dark:text-gray-400">
              Bilgileriniz basariyla alindi. Simdi sinava baslayabilirsiniz.
            </p>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="bg-white dark:bg-gray-900 rounded-xl shadow-lg p-6 max-w-lg mx-auto">
      {/* Progress indicator */}
      {step !== 'intro' && step !== 'submitting' && step !== 'complete' && (
        <div className="flex items-center justify-center mb-6">
          <div className="flex items-center">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
              step === 'id-document' || step === 'face-capture' || step === 'review'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-200 dark:bg-gray-700 text-gray-500'
            }`}>
              1
            </div>
            <div className={`w-12 h-1 ${
              step === 'face-capture' || step === 'review'
                ? 'bg-blue-600'
                : 'bg-gray-200 dark:bg-gray-700'
            }`}></div>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
              step === 'face-capture' || step === 'review'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-200 dark:bg-gray-700 text-gray-500'
            }`}>
              2
            </div>
            <div className={`w-12 h-1 ${
              step === 'review'
                ? 'bg-blue-600'
                : 'bg-gray-200 dark:bg-gray-700'
            }`}></div>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
              step === 'review'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-200 dark:bg-gray-700 text-gray-500'
            }`}>
              3
            </div>
          </div>
        </div>
      )}

      {renderStep()}
    </div>
  );
};

export default IdentityVerification;
