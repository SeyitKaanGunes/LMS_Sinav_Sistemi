import AsyncStorage from '@react-native-async-storage/async-storage';

export type Locale = 'tr' | 'en' | 'de';

const LOCALE_KEY = 'app_locale';

export const translations: Record<Locale, Record<string, string>> = {
  tr: {
    // Common
    appName: 'Mini LMS',
    loading: 'Yükleniyor...',
    error: 'Hata',
    cancel: 'İptal',
    back: 'Geri',
    save: 'Kaydet',
    delete: 'Sil',
    confirm: 'Onayla',
    retry: 'Tekrar Dene',

    // Auth
    login: 'Giriş Yap',
    logout: 'Çıkış Yap',
    register: 'Kayıt Ol',
    email: 'E-posta',
    password: 'Şifre',
    confirmPassword: 'Şifre Tekrar',
    name: 'Ad Soyad',
    loginTitle: 'Hesabınıza giriş yapın',
    registerTitle: 'Yeni hesap oluşturun',
    loginError: 'Geçersiz kimlik bilgileri',
    loggingIn: 'Giriş yapılıyor...',
    registering: 'Kayıt olunuyor...',
    emailRequired: 'E-posta ve şifre gereklidir',
    logoutConfirm: 'Çıkış yapmak istediğinize emin misiniz?',
    demoAccounts: 'Demo Hesaplar:',
    noAccount: 'Hesabınız yok mu?',
    haveAccount: 'Zaten hesabınız var mı?',
    registerSuccess: 'Kayıt başarılı! E-posta adresinizi doğrulayın.',
    checkEmail: 'Gelen kutunuzu kontrol edin',
    passwordMismatch: 'Şifreler eşleşmiyor',
    emailNotVerified: 'Lütfen e-posta adresinizi doğrulayın',
    resendVerification: 'Doğrulama mailini tekrar gönder',
    resendSuccess: 'Doğrulama maili gönderildi',
    verifyEmailTitle: 'E-posta Doğrulama',
    verifyEmailSuccess: 'E-posta adresiniz başarıyla doğrulandı!',
    verifyEmailError: 'Doğrulama başarısız. Link geçersiz veya süresi dolmuş olabilir.',
    verifyEmailLoading: 'E-posta doğrulanıyor...',

    // Navigation / Tabs
    courses: 'Dersler',
    quizzes: 'Quizler',
    profile: 'Profil',

    // Roles
    SUPER_ADMIN: 'Süper Admin',
    ADMIN: 'Admin',
    INSTRUCTOR: 'Eğitmen',
    ASSISTANT: 'Asistan',
    STUDENT: 'Öğrenci',
    GUEST: 'Misafir',

    // Courses
    noCourses: 'Kayıtlı ders bulunamadı',
    modules: 'modül',
    instructor: 'Eğitmen',
    noModules: 'Bu derste henüz modül yok',
    enrolledCourses: 'Kayıtlı Dersler',
    availableCourses: 'Mevcut Dersler',
    enroll: 'Kayıt Ol',
    enrolling: 'Kayıt olunuyor...',
    enrollSuccess: 'Derse kayıt başarılı!',
    noAvailableCourses: 'Kayıt olunabilecek ders yok',
    progress: 'İlerleme',

    // Content
    video: 'Video',
    pdf: 'PDF',
    scorm: 'SCORM',

    // Quiz
    quiz: 'Quiz',
    startQuiz: 'Quiz\'e Başla',
    submitQuiz: 'Quiz\'i Gönder',
    submitting: 'Gönderiliyor...',
    timeRemaining: 'Kalan Süre',
    points: 'puan',
    quizCompleted: 'Quiz Tamamlandı!',
    backToCourse: 'Derse Dön',
    viewResults: 'Sonuçları İncele',
    continueQuiz: 'Devam Et',
    retakeQuiz: 'Quiz\'i Tekrar Çöz',
    questionReview: 'Soru İncelemesi',
    yourAnswer: 'Senin cevabın',
    correctAnswerLabel: 'Doğru cevap',
    correct: 'Doğru',
    partial: 'Kısmi',
    incorrect: 'Yanlış',
    attemptNotCompleted: 'Bu deneme henüz tamamlanmadı.',
    attemptNoAnswers: 'Bu deneme için detaylı cevap bulunamadı.',
    percentage: 'Yüzde',
    quizStartError: 'Quiz başlatılamadı',
    quizSubmitError: 'Gönderilemedi',
    sebRequired: 'Bu quiz için Safe Exam Browser gereklidir',
    sebRequiredTitle: 'Güvenli Sınav Modu',
    sebRequiredDesc: 'Bu sınav Safe Exam Browser (SEB) ile açılmalıdır. Aşağıdaki linki kopyalayıp bilgisayarınızdaki SEB uygulamasına yapıştırın.',
    sebLink: 'SEB Linki',
    copyLink: 'Linki Kopyala',
    linkCopied: 'Link kopyalandı!',
    openInSEB: 'SEB\'de Aç',
    submitConfirm: 'Quiz\'i göndermek istediğinize emin misiniz?',
    send: 'Gönder',
    autoSubmitting: 'Süre doldu, gönderiliyor...',
    submitFailed: 'Gönderim başarısız. Tekrar deneyin.',
    writeAnswer: 'Cevabınızı yazın...',
    true: 'Doğru',
    false: 'Yanlış',
    duration: 'dk',

    // Profile
    language: 'Dil',
    version: 'Versiyon',

    // Quizzes tab
    noAttempts: 'Henüz quiz denemesi yok',
    completed: 'Tamamlandı',
    inProgress: 'Devam ediyor',

    // Dashboard
    dashboard: 'Ana Sayfa',
    welcome: 'Hoş Geldin',
    totalCourses: 'Toplam Ders',
    completedQuizzes: 'Tamamlanan Quiz',
    averageScore: 'Ortalama Puan',
    upcomingQuizzes: 'Yaklaşan Quizler',
    noUpcomingQuizzes: 'Yaklaşan quiz yok',
    recentActivity: 'Son Aktiviteler',
    noActivity: 'Henüz aktivite yok',
    dueDate: 'Bitiş',
    viewAll: 'Tümünü Gör',
    today: 'Bugün',
    tomorrow: 'Yarın',
    thisWeek: 'Bu Hafta',

    // Calendar
    calendar: 'Takvim',
    noEvents: 'Bu tarihte etkinlik yok',
    quizDeadline: 'Quiz Son Tarih',
    liveSession: 'Canlı Oturum',

    // Settings
    settings: 'Ayarlar',
    notifications: 'Bildirimler',
    darkMode: 'Karanlık Mod',
    about: 'Hakkında',
    pushNotifications: 'Push Bildirimleri',
    emailNotifications: 'E-posta Bildirimleri',

    // OMR
    omrScanner: 'Optik Okuyucu',
  },
  en: {
    // Common
    appName: 'Mini LMS',
    loading: 'Loading...',
    error: 'Error',
    cancel: 'Cancel',
    back: 'Back',
    save: 'Save',
    delete: 'Delete',
    confirm: 'Confirm',
    retry: 'Retry',

    // Auth
    login: 'Login',
    logout: 'Logout',
    register: 'Register',
    email: 'Email',
    password: 'Password',
    confirmPassword: 'Confirm Password',
    name: 'Full Name',
    loginTitle: 'Sign in to your account',
    registerTitle: 'Create a new account',
    loginError: 'Invalid credentials',
    loggingIn: 'Logging in...',
    registering: 'Registering...',
    emailRequired: 'Email and password are required',
    logoutConfirm: 'Are you sure you want to logout?',
    demoAccounts: 'Demo Accounts:',
    noAccount: "Don't have an account?",
    haveAccount: 'Already have an account?',
    registerSuccess: 'Registration successful! Please verify your email.',
    checkEmail: 'Check your inbox',
    passwordMismatch: 'Passwords do not match',
    emailNotVerified: 'Please verify your email address',
    resendVerification: 'Resend verification email',
    resendSuccess: 'Verification email sent',
    verifyEmailTitle: 'Email Verification',
    verifyEmailSuccess: 'Your email has been verified successfully!',
    verifyEmailError: 'Verification failed. The link may be invalid or expired.',
    verifyEmailLoading: 'Verifying email...',

    // Navigation / Tabs
    courses: 'Courses',
    quizzes: 'Quizzes',
    profile: 'Profile',

    // Roles
    SUPER_ADMIN: 'Super Admin',
    ADMIN: 'Admin',
    INSTRUCTOR: 'Instructor',
    ASSISTANT: 'Assistant',
    STUDENT: 'Student',
    GUEST: 'Guest',

    // Courses
    noCourses: 'No enrolled courses found',
    modules: 'modules',
    instructor: 'Instructor',
    noModules: 'No modules in this course yet',
    enrolledCourses: 'Enrolled Courses',
    availableCourses: 'Available Courses',
    enroll: 'Enroll',
    enrolling: 'Enrolling...',
    enrollSuccess: 'Successfully enrolled!',
    noAvailableCourses: 'No available courses',
    progress: 'Progress',

    // Content
    video: 'Video',
    pdf: 'PDF',
    scorm: 'SCORM',

    // Quiz
    quiz: 'Quiz',
    startQuiz: 'Start Quiz',
    submitQuiz: 'Submit Quiz',
    submitting: 'Submitting...',
    timeRemaining: 'Time Remaining',
    points: 'points',
    quizCompleted: 'Quiz Completed!',
    backToCourse: 'Back to Course',
    viewResults: 'View Results',
    continueQuiz: 'Continue',
    retakeQuiz: 'Retake Quiz',
    questionReview: 'Question Review',
    yourAnswer: 'Your answer',
    correctAnswerLabel: 'Correct answer',
    correct: 'Correct',
    partial: 'Partial',
    incorrect: 'Incorrect',
    attemptNotCompleted: 'This attempt is not completed yet.',
    attemptNoAnswers: 'No detailed answers found for this attempt.',
    percentage: 'Percentage',
    quizStartError: 'Failed to start quiz',
    quizSubmitError: 'Failed to submit',
    sebRequired: 'Safe Exam Browser is required for this quiz',
    sebRequiredTitle: 'Secure Exam Mode',
    sebRequiredDesc: 'This exam must be opened with Safe Exam Browser (SEB). Copy the link below and paste it into the SEB application on your computer.',
    sebLink: 'SEB Link',
    copyLink: 'Copy Link',
    linkCopied: 'Link copied!',
    openInSEB: 'Open in SEB',
    submitConfirm: 'Are you sure you want to submit?',
    send: 'Submit',
    autoSubmitting: 'Time is up, submitting...',
    submitFailed: 'Submit failed. Please try again.',
    writeAnswer: 'Write your answer...',
    true: 'True',
    false: 'False',
    duration: 'min',

    // Profile
    language: 'Language',
    version: 'Version',

    // Quizzes tab
    noAttempts: 'No quiz attempts yet',
    completed: 'Completed',
    inProgress: 'In Progress',

    // Dashboard
    dashboard: 'Dashboard',
    welcome: 'Welcome',
    totalCourses: 'Total Courses',
    completedQuizzes: 'Completed Quizzes',
    averageScore: 'Average Score',
    upcomingQuizzes: 'Upcoming Quizzes',
    noUpcomingQuizzes: 'No upcoming quizzes',
    recentActivity: 'Recent Activity',
    noActivity: 'No activity yet',
    dueDate: 'Due',
    viewAll: 'View All',
    today: 'Today',
    tomorrow: 'Tomorrow',
    thisWeek: 'This Week',

    // Calendar
    calendar: 'Calendar',
    noEvents: 'No events on this date',
    quizDeadline: 'Quiz Deadline',
    liveSession: 'Live Session',

    // Settings
    settings: 'Settings',
    notifications: 'Notifications',
    darkMode: 'Dark Mode',
    about: 'About',
    pushNotifications: 'Push Notifications',
    emailNotifications: 'Email Notifications',

    // OMR
    omrScanner: 'OMR Scanner',
  },
  de: {
    // Common
    appName: 'Mini LMS',
    loading: 'Laden...',
    error: 'Fehler',
    cancel: 'Abbrechen',
    back: 'Zurück',
    save: 'Speichern',
    delete: 'Löschen',
    confirm: 'Bestätigen',
    retry: 'Wiederholen',

    // Auth
    login: 'Anmelden',
    logout: 'Abmelden',
    email: 'E-Mail',
    password: 'Passwort',
    loginTitle: 'Bei Ihrem Konto anmelden',
    loginError: 'Ungültige Anmeldedaten',
    loggingIn: 'Anmeldung...',
    emailRequired: 'E-Mail und Passwort erforderlich',
    logoutConfirm: 'Möchten Sie sich wirklich abmelden?',
    demoAccounts: 'Demo-Konten:',
    verifyEmailTitle: 'E-Mail-Verifizierung',
    verifyEmailSuccess: 'Ihre E-Mail wurde erfolgreich verifiziert!',
    verifyEmailError: 'Verifizierung fehlgeschlagen. Der Link ist möglicherweise ungültig oder abgelaufen.',
    verifyEmailLoading: 'E-Mail wird verifiziert...',

    // Navigation / Tabs
    courses: 'Kurse',
    quizzes: 'Quiz',
    profile: 'Profil',

    // Roles
    SUPER_ADMIN: 'Super-Admin',
    ADMIN: 'Admin',
    INSTRUCTOR: 'Dozent',
    ASSISTANT: 'Assistent',
    STUDENT: 'Student',
    GUEST: 'Gast',

    // Courses
    noCourses: 'Keine Kurse gefunden',
    modules: 'Module',
    instructor: 'Dozent',
    noModules: 'Noch keine Module in diesem Kurs',
    enrolledCourses: 'Eingeschriebene Kurse',
    availableCourses: 'Verfügbare Kurse',
    enroll: 'Einschreiben',
    enrolling: 'Einschreibung...',
    enrollSuccess: 'Erfolgreich eingeschrieben!',
    noAvailableCourses: 'Keine verfügbaren Kurse',
    progress: 'Fortschritt',

    // Content
    video: 'Video',
    pdf: 'PDF',
    scorm: 'SCORM',

    // Quiz
    quiz: 'Quiz',
    startQuiz: 'Quiz starten',
    submitQuiz: 'Quiz absenden',
    submitting: 'Senden...',
    timeRemaining: 'Verbleibende Zeit',
    points: 'Punkte',
    quizCompleted: 'Quiz abgeschlossen!',
    backToCourse: 'Zurück zum Kurs',
    viewResults: 'Ergebnisse anzeigen',
    continueQuiz: 'Fortsetzen',
    retakeQuiz: 'Quiz erneut starten',
    questionReview: 'Fragenübersicht',
    yourAnswer: 'Deine Antwort',
    correctAnswerLabel: 'Richtige Antwort',
    correct: 'Richtig',
    partial: 'Teilweise',
    incorrect: 'Falsch',
    attemptNotCompleted: 'Dieser Versuch ist noch nicht abgeschlossen.',
    attemptNoAnswers: 'Keine detaillierten Antworten für diesen Versuch gefunden.',
    percentage: 'Prozent',
    quizStartError: 'Quiz konnte nicht gestartet werden',
    quizSubmitError: 'Senden fehlgeschlagen',
    sebRequired: 'Safe Exam Browser ist für dieses Quiz erforderlich',
    sebRequiredTitle: 'Sicherer Prüfungsmodus',
    sebRequiredDesc: 'Diese Prüfung muss mit Safe Exam Browser (SEB) geöffnet werden. Kopieren Sie den untenstehenden Link und fügen Sie ihn in die SEB-Anwendung auf Ihrem Computer ein.',
    sebLink: 'SEB-Link',
    copyLink: 'Link kopieren',
    linkCopied: 'Link kopiert!',
    openInSEB: 'In SEB öffnen',
    submitConfirm: 'Möchten Sie wirklich absenden?',
    send: 'Senden',
    autoSubmitting: 'Zeit abgelaufen, wird gesendet...',
    submitFailed: 'Senden fehlgeschlagen. Bitte erneut versuchen.',
    writeAnswer: 'Schreiben Sie Ihre Antwort...',
    true: 'Richtig',
    false: 'Falsch',
    duration: 'Min',

    // Profile
    language: 'Sprache',
    version: 'Version',

    // Quizzes tab
    noAttempts: 'Noch keine Quiz-Versuche',
    completed: 'Abgeschlossen',
    inProgress: 'In Bearbeitung',

    // Dashboard
    dashboard: 'Startseite',
    welcome: 'Willkommen',
    totalCourses: 'Kurse gesamt',
    completedQuizzes: 'Abgeschlossene Quiz',
    averageScore: 'Durchschnittsnote',
    upcomingQuizzes: 'Bevorstehende Quiz',
    noUpcomingQuizzes: 'Keine bevorstehenden Quiz',
    recentActivity: 'Letzte Aktivitäten',
    noActivity: 'Noch keine Aktivitäten',
    dueDate: 'Fällig',
    viewAll: 'Alle anzeigen',
    today: 'Heute',
    tomorrow: 'Morgen',
    thisWeek: 'Diese Woche',

    // Calendar
    calendar: 'Kalender',
    noEvents: 'Keine Ereignisse an diesem Tag',
    quizDeadline: 'Quiz-Deadline',
    liveSession: 'Live-Sitzung',

    // Settings
    settings: 'Einstellungen',
    notifications: 'Benachrichtigungen',
    darkMode: 'Dunkelmodus',
    about: 'Über',
    pushNotifications: 'Push-Benachrichtigungen',
    emailNotifications: 'E-Mail-Benachrichtigungen',

    // OMR
    omrScanner: 'Optischer Leser',
  },
};

export const LOCALE_NAMES: Record<Locale, string> = {
  tr: 'Türkçe',
  en: 'English',
  de: 'Deutsch',
};

export async function getStoredLocale(): Promise<Locale> {
  try {
    const stored = await AsyncStorage.getItem(LOCALE_KEY);
    if (stored && (stored === 'tr' || stored === 'en' || stored === 'de')) {
      return stored as Locale;
    }
  } catch (e) {
    console.error('Failed to get stored locale:', e);
  }
  return 'tr'; // Default to Turkish
}

export async function setStoredLocale(locale: Locale): Promise<void> {
  try {
    await AsyncStorage.setItem(LOCALE_KEY, locale);
  } catch (e) {
    console.error('Failed to store locale:', e);
  }
}

export function t(key: string, locale: Locale): string {
  return translations[locale]?.[key] || translations.en[key] || key;
}
