# Mini LMS - Learning Management System

Kısa sürede teslim edilebilir, çalışan bir Mini-LMS sistemi: Web Admin/Eğitmen Paneli + Öğrenci Mobil Uygulaması + Backend API + SEB-lite config.

## Proje Yapısı

```
finalodev/
├── apps/
│   ├── api/          # Express + Prisma Backend (Port: 4000)
│   ├── web/          # Next.js Web Uygulaması (Port: 3000)
│   └── mobile/       # Expo React Native Mobil Uygulama
├── docker-compose.yml
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

## Teknolojiler

### Backend (API)
- Node.js + Express + TypeScript
- Prisma ORM
- PostgreSQL (Docker)
- JWT Authentication (access + refresh token)
- Zod validation
- Helmet, CORS, Rate Limiting

### Web
- Next.js 14 (App Router)
- TypeScript
- Tailwind CSS
- Light/Dark tema desteği
- TR/EN dil desteği

### Mobile
- React Native (Expo)
- TypeScript
- Expo Router
- SecureStore (token)
- WebView (PDF/Video görüntüleme)
- **3 Dil Desteği**: Türkçe, English, Deutsch
- **Quiz Timer**: Countdown + auto-submit on expiry

## Kurulum

### Gereksinimler
- Node.js 18+
- pnpm (`npm install -g pnpm`)
- Docker Desktop

### 1. Repository'yi Klonla
```bash
cd finalodev
```

### 2. Environment Dosyalarını Oluştur
```bash
# Root .env
cp .env.example .env

# API .env
cp apps/api/.env.example apps/api/.env
# (Örnek .env zaten mevcut)
```

### 3. PostgreSQL'i Başlat
```bash
docker compose up -d
```

### 4. Bağımlılıkları Yükle
```bash
pnpm install
```

### 5. Veritabanını Oluştur ve Seed Et
```bash
cd apps/api
pnpm prisma migrate dev
pnpm prisma db seed
cd ../..
```

### 6. Servisleri Başlat

**Terminal 1 - API:**
```bash
cd apps/api
pnpm dev
```
API http://localhost:4000 adresinde çalışacak.

**Terminal 2 - Web:**
```bash
cd apps/web
pnpm dev
```
Web http://localhost:3000 adresinde çalışacak.

**Terminal 3 - Mobile (opsiyonel):**
```bash
cd apps/mobile
pnpm start
```
Expo DevTools açılacak. Android/iOS emulator veya Expo Go uygulamasıyla test edebilirsiniz.

## Demo Kullanıcılar

| Rol | E-posta | Şifre |
|-----|---------|-------|
| Super Admin | superadmin@demo.com | Demo123! |
| Admin | admin@demo.com | Demo123! |
| Instructor | instructor@demo.com | Demo123! |
| Assistant | assistant@demo.com | Demo123! |
| Student | student@demo.com | Demo123! |
| Student 2 | student2@demo.com | Demo123! |
| Guest | guest@demo.com | Demo123! |

## Demo Senaryosu

### 1. Admin Girişi
1. http://localhost:3000 adresine git
2. `superadmin@demo.com / Demo123!` ile giriş yap
3. Dashboard'da kullanıcı istatistiklerini gör
4. Users sayfasından kullanıcıları yönet
5. Audit Logs sayfasından sistem loglarını incele

### 2. Instructor Akışı
1. `instructor@demo.com / Demo123!` ile giriş yap
2. Dashboard'da kendi derslerini gör
3. "Dersler" sayfasına git
4. "+ Ders Oluştur" butonuyla yeni ders ekle
5. Ders detayına gir → "Modül Oluştur"
6. Modüle içerik ekle:
   - Video: YouTube URL yapıştır
   - PDF: Dosya yükle
7. Quiz oluştur:
   - Süre belirle
   - SEB gerekli seçeneğini işaretle (opsiyonel)
8. Sorular ekle (5 farklı tip):
   - Tek Seçim
   - Çoklu Seçim
   - Doğru/Yanlış
   - Boşluk Doldurma
   - Kısa Cevap
9. SEB config indir (SEB gerekliyse)
10. Sonuçlar sayfasından öğrenci puanlarını gör

### 3. Student Akışı (Web)
1. `student@demo.com / Demo123!` ile giriş yap
2. Kayıtlı dersleri gör
3. "Mevcut Dersler" bölümünden yeni derse kayıt ol
4. Ders detayına gir
5. İçerikleri görüntüle (PDF/Video)
6. Quiz'e başla:
   - **seb_required=false**: Normal başlar
   - **seb_required=true**: 403 hatası alır (SEB gerekli)
7. Soruları cevapla, süre bitene kadar veya manuel gönder
8. Sonucu gör

### 4. Student Akışı (Mobile)
1. Expo Go uygulamasını aç
2. `student@demo.com / Demo123!` ile giriş yap
3. "Dersler" sekmesinde kayıtlı dersleri gör
4. Derse tıkla → Modülleri ve içerikleri gör
5. Video içeriği izle / PDF görüntüle
6. Quiz'e başla ve tamamla
   - Timer ekranda görünür
   - Süre bitince otomatik gönderim yapılır
   - Arka plana alınsa bile süre doğru hesaplanır
7. "Quizler" sekmesinde tüm denemelerini gör
8. "Profil" sekmesinden:
   - Dil değiştir (TR/EN/DE)
   - Çıkış yap

### 5. SEB-lite Simülasyonu
SEB gerektiren quizlerde:
1. Instructor quiz oluştururken "SEB Gerekli" seçeneğini işaretler
2. Sistem otomatik `examKey` oluşturur
3. "SEB Config İndir" butonu bir JSON dosyası indirir
4. Gerçek SEB bu config ile quizi açar ve header'ları gönderir
5. API, `X-Safe-Exam-Browser: 1` ve `X-Exam-Key: <key>` header'larını kontrol eder
6. Header yoksa 403 döner

## API Endpoints

### Auth
```
POST /api/auth/register
POST /api/auth/login
POST /api/auth/refresh  (CSRF protected)
POST /api/auth/logout   (CSRF protected)
GET  /api/auth/me
GET  /api/auth/csrf     (Get CSRF token)
```

### Users (Admin)
```
GET   /api/users
GET   /api/users/:id
PATCH /api/users/:id
DELETE /api/users/:id
```

### Courses
```
POST   /api/courses
GET    /api/courses
GET    /api/courses/available
GET    /api/courses/:id
PATCH  /api/courses/:id
DELETE /api/courses/:id
POST   /api/courses/:id/enroll
GET    /api/courses/:id/stats
```

### Modules & Contents
```
POST   /api/modules
GET    /api/modules/:id
PATCH  /api/modules/:id
DELETE /api/modules/:id
POST   /api/modules/:id/contents
GET    /api/modules/:id/contents
DELETE /api/modules/:moduleId/contents/:contentId
```

### Quizzes & Questions
```
POST   /api/quizzes
GET    /api/quizzes/:id
PATCH  /api/quizzes/:id
DELETE /api/quizzes/:id
POST   /api/quizzes/:id/questions
DELETE /api/quizzes/:quizId/questions/:questionId
GET    /api/quizzes/:id/seb-config
GET    /api/quizzes/:id/results
```

### Attempts
```
POST /api/attempts/start/:quizId
POST /api/attempts/:id/submit
GET  /api/attempts/:id
GET  /api/attempts
```

### Audit (Admin)
```
GET /api/audit
```

## Veritabanı Şeması

- **User**: Kullanıcılar (SUPER_ADMIN, ADMIN, INSTRUCTOR, STUDENT)
- **Course**: Dersler
- **Enrollment**: Ders kayıtları
- **Module**: Haftalık/ünite modülleri
- **Content**: PDF/Video içerikler
- **Quiz**: Sınavlar
- **Question**: Sorular (5 tip)
- **Attempt**: Quiz denemeleri
- **AttemptAnswer**: Cevaplar
- **AuditLog**: Sistem logları
- **RefreshToken**: JWT refresh token'ları

## Özellikler

### RBAC (Role-Based Access Control)
- **SUPER_ADMIN/ADMIN**: Tüm yönetim yetkileri
- **INSTRUCTOR**: Kendi derslerini yönetme
- **ASSISTANT**: İçerik ve quiz yönetimi (kullanıcı/ders silme yetkisi yok)
- **STUDENT**: Ders görüntüleme, quiz çözme
- **GUEST**: Sadece görüntüleme (quiz çözemez)

### Quiz Soru Tipleri
1. **SINGLE_CHOICE**: Tek doğru cevaplı
2. **MULTI_CHOICE**: Çoklu doğru cevaplı
3. **TRUE_FALSE**: Doğru/Yanlış
4. **FILL_BLANK**: Boşluk doldurma
5. **SHORT_ANSWER**: Kısa cevap (manuel puanlama)

### Güvenlik
- JWT access/refresh token
- Bcrypt password hashing
- Helmet security headers
- CORS yapılandırması
- Rate limiting (auth endpoints)
- Zod request validation
- **XSS Protection**: Request body sanitization middleware
- **CSP (Content Security Policy)**: Strict policy with nonce support
- **CSRF Protection**: Double-submit cookie pattern for sensitive endpoints

### UI/UX
- Responsive tasarım
- Light/Dark tema
- TR/EN dil desteği
- Loading states
- Error handling

## Klasör Yapısı

```
apps/api/
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
├── src/
│   ├── index.ts
│   ├── lib/
│   │   ├── prisma.ts
│   │   ├── jwt.ts
│   │   └── audit.ts
│   ├── middleware/
│   │   ├── auth.ts
│   │   ├── errorHandler.ts
│   │   ├── requestLogger.ts
│   │   └── upload.ts
│   ├── routes/
│   │   ├── auth.routes.ts
│   │   ├── user.routes.ts
│   │   ├── course.routes.ts
│   │   ├── module.routes.ts
│   │   ├── quiz.routes.ts
│   │   ├── attempt.routes.ts
│   │   └── audit.routes.ts
│   └── validators/
│       ├── auth.validator.ts
│       ├── course.validator.ts
│       └── quiz.validator.ts
└── storage/uploads/

apps/web/
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── login/
│   │   └── (dashboard)/
│   │       ├── dashboard/
│   │       ├── courses/
│   │       ├── quizzes/
│   │       ├── users/
│   │       └── audit/
│   ├── components/
│   ├── context/
│   └── lib/

apps/mobile/
├── app/
│   ├── _layout.tsx
│   ├── index.tsx
│   ├── login.tsx
│   ├── (tabs)/
│   ├── course/
│   ├── content/
│   └── quiz/
├── context/
└── lib/
```

## Geliştirici Notları

### Veritabanını Sıfırlama
```bash
cd apps/api
pnpm prisma migrate reset
```

### Prisma Studio (Veritabanı Görüntüleme)
```bash
cd apps/api
pnpm prisma studio
```

### Mobile için API URL
- Android Emulator: `http://10.0.2.2:4000/api`
- iOS Simulator: `http://localhost:4000/api`
- Gerçek cihaz: Bilgisayar IP adresi (`http://192.168.x.x:4000/api`)

## Email Bildirimleri

Sistem, aşağıdaki durumlarda e-posta bildirimi gönderir:

1. **Kursa Kayıt**: Öğrenci bir kursa kaydolduğunda onay e-postası
2. **Quiz Sonucu**: Quiz tamamlandığında sonuç bilgisi

### SMTP Yapılandırması

E-posta göndermek için `.env` dosyasına SMTP ayarlarını ekleyin:

```bash
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
SMTP_FROM=Mini LMS <noreply@minilms.local>
WEB_URL=http://localhost:3000
```

**Not:** SMTP ayarları yapılandırılmamışsa, e-postalar konsola yazdırılır (geliştirme için uygun).

## Password Policy

Tüm şifreler aşağıdaki kurallara uymalıdır:
- En az 8 karakter
- En az 1 büyük harf (A-Z)
- En az 1 küçük harf (a-z)
- En az 1 rakam (0-9)
- En az 1 özel karakter (!@#$%^&* vb.)

Zayıf şifreyle kayıt/güncelleme yapılmaya çalışıldığında 400 hatası ve açıklayıcı mesaj döner.

## Browser Compatibility (Tarayıcı Uyumu)

### Desteklenen Tarayıcılar

| Tarayıcı | Versiyon | Platform |
|----------|----------|----------|
| Chrome | Son 2 major | Windows, macOS, Linux |
| Edge | Son 2 major | Windows, macOS |
| Firefox | Son 2 major | Windows, macOS, Linux |
| Safari | Son 2 major | macOS only |

### Mobil Tarayıcılar

| Tarayıcı | Platform |
|----------|----------|
| Chrome | Android |
| Safari | iOS |

**Not:** Internet Explorer desteklenmemektedir.

## PWA (Progressive Web App)

Web uygulaması PWA olarak yüklenebilir:

1. Chrome'da `http://localhost:3000` adresine gidin
2. Adres çubuğundaki "Install" (Yükle) ikonuna tıklayın
3. Veya menüden "Install Mini LMS" seçin

### PWA Özellikleri
- Offline shell caching
- Static asset caching
- Installable (masaüstüne eklenebilir)
- Standalone mode

## Lighthouse

Lighthouse performans raporu almak için:

```bash
# Web uygulaması için rapor oluştur
pnpm --filter web lighthouse

# veya
cd apps/web
npm run lighthouse
```

Rapor `apps/web/reports/` klasörüne kaydedilir.

**Hedef Skorlar:**
- Performance: 90+
- Accessibility: 90+
- Best Practices: 90+
- SEO: 90+
- PWA: 90+

## Rol Yetki Matrisi ve Test Kontrol Listesi

### Rol Yetkileri Özeti

| Özellik | SUPER_ADMIN | ADMIN | INSTRUCTOR | ASSISTANT | STUDENT | GUEST |
|---------|:-----------:|:-----:|:----------:|:---------:|:-------:|:-----:|
| Kullanıcı Yönetimi | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Tüm Dersleri Görme | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Ders Oluşturma | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Ders Silme | ✅ | ✅ | ✅* | ❌ | ❌ | ❌ |
| Modül/İçerik/Quiz Yönetimi | ✅ | ✅ | ✅ | ✅** | ❌ | ❌ |
| Quiz Çözme | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| İçerik Görüntüleme | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Denetim Logları | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |

*INSTRUCTOR sadece kendi derslerini silebilir
**ASSISTANT sadece kayıtlı olduğu derslerde yönetim yapabilir

### Test Senaryoları

#### 1. GUEST Testi
```
E-posta: guest@demo.com
Şifre: Demo123!
```

- [ ] Giriş yapabilir ✅
- [ ] Dashboard'u görebilir ✅
- [ ] Kayıtlı dersleri listeleyebilir ✅
- [ ] Ders içeriklerini (video/PDF) görüntüleyebilir ✅
- [ ] Users menüsünü göremez ✅
- [ ] Audit Logs menüsünü göremez ✅
- [ ] "Ders Oluştur" butonunu göremez ✅
- [ ] Quiz başlatmaya çalışırsa hata alır (403) ✅
- [ ] Quiz sayfasında "Misafirler Quiz Çözemez" mesajı görür ✅

#### 2. ASSISTANT Testi
```
E-posta: assistant@demo.com
Şifre: Demo123!
```

- [ ] Giriş yapabilir ✅
- [ ] Dashboard'u görebilir ✅
- [ ] Kayıtlı olduğu dersleri görebilir ✅
- [ ] Users menüsünü göremez ✅
- [ ] Audit Logs menüsünü göremez ✅
- [ ] "Ders Oluştur" butonunu göremez ✅
- [ ] Kayıtlı olduğu derste:
  - [ ] Modül oluşturabilir ✅
  - [ ] İçerik ekleyebilir ✅
  - [ ] Quiz oluşturabilir ✅
  - [ ] Soru ekleyebilir ✅
  - [ ] Quiz sonuçlarını görebilir ✅
- [ ] Kayıtlı olmadığı derste işlem yapamaz (403) ✅
- [ ] Quiz çözmeye çalışırsa hata alır (403) ✅
- [ ] Quiz sayfasında "Asistanlar Quiz Çözemez" mesajı görür ✅

#### 3. STUDENT Testi
```
E-posta: student@demo.com
Şifre: Demo123!
```

- [ ] Giriş yapabilir ✅
- [ ] Kayıtlı dersleri görebilir ✅
- [ ] "Mevcut Dersler"den yeni derse kayıt olabilir ✅
- [ ] İçerikleri görüntüleyebilir ✅
- [ ] Quiz çözebilir ✅
- [ ] Users menüsünü göremez ✅
- [ ] "Ders Oluştur" butonunu göremez ✅
- [ ] Modül/İçerik/Quiz ekleme butonlarını göremez ✅

#### 4. INSTRUCTOR Testi
```
E-posta: instructor@demo.com
Şifre: Demo123!
```

- [ ] Giriş yapabilir ✅
- [ ] Kendi derslerini görebilir ✅
- [ ] Yeni ders oluşturabilir ✅
- [ ] Kendi dersini silebilir ✅
- [ ] Başka instructor'ın dersini silemez (403) ✅
- [ ] Modül/İçerik/Quiz yönetimi yapabilir ✅
- [ ] Quiz sonuçlarını görebilir ✅
- [ ] Users menüsünü göremez ✅
- [ ] Quiz çözemez (buton yok) ✅

#### 5. ADMIN/SUPER_ADMIN Testi
```
E-posta: admin@demo.com / superadmin@demo.com
Şifre: Demo123!
```

- [ ] Giriş yapabilir ✅
- [ ] Tüm dersleri görebilir ✅
- [ ] Users menüsünü görebilir ✅
- [ ] Audit Logs menüsünü görebilir ✅
- [ ] Kullanıcı oluşturabilir/düzenleyebilir/silebilir ✅
- [ ] Herhangi bir dersi yönetebilir ✅
- [ ] Herhangi bir kullanıcıyı herhangi bir derse kaydedebilir ✅

### API Test Komutları (cURL)

```bash
# 1. GUEST Quiz Attempt (403 beklenir)
curl -X POST http://localhost:4000/api/attempts/start/QUIZ_ID \
  -H "Authorization: Bearer GUEST_TOKEN"

# 2. ASSISTANT Quiz Attempt (403 beklenir)
curl -X POST http://localhost:4000/api/attempts/start/QUIZ_ID \
  -H "Authorization: Bearer ASSISTANT_TOKEN"

# 3. ASSISTANT - Kayıtlı olmadığı derste modül oluşturma (403 beklenir)
curl -X POST http://localhost:4000/api/modules \
  -H "Authorization: Bearer ASSISTANT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"courseId": "NOT_ENROLLED_COURSE_ID", "title": "Test"}'

# 4. ASSISTANT - Kayıtlı olduğu derste modül oluşturma (201 beklenir)
curl -X POST http://localhost:4000/api/modules \
  -H "Authorization: Bearer ASSISTANT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"courseId": "ENROLLED_COURSE_ID", "title": "Test"}'
```

---

# ZOR PAKET ÖZELLİKLERİ

Bu bölüm, ZOR paket kapsamında eklenen gelişmiş özellikleri açıklar.

## 16) Değerlendirme Modülü

### Soru Bankası (Question Bank)
Kurs bazlı soru bankası oluşturma ve yönetme.

```bash
# Soru bankası oluştur
POST /api/courses/:courseId/banks
{ "name": "Matematik Soruları", "description": "Temel matematik" }

# Bankaya soru ekle
POST /api/banks/:bankId/questions
{
  "type": "SINGLE_CHOICE",
  "prompt": "2 + 2 = ?",
  "options": ["3", "4", "5", "6"],
  "answer": 1,
  "points": 1,
  "difficulty": "EASY",
  "tags": ["aritmetik", "toplama"]
}

# Soruları listele (filtreli)
GET /api/banks/:bankId/questions?type=SINGLE_CHOICE&difficulty=EASY&tag=aritmetik
```

### Rastgele Soru Seçimi (Random Quiz)
Quiz oluşturul bankadan rastgele soru çekilir:

```bash
PATCH /api/quizzes/:id
{
  "useQuestionBank": true,
  "questionBankId": "bank-uuid",
  "randomQuestionCount": 10,
  "shuffleQuestions": true,
  "shuffleOptions": true,
  "randomFiltersJson": "{\"types\": [\"SINGLE_CHOICE\"], \"difficulties\": [\"EASY\", \"MEDIUM\"]}"
}
```

### Not Defteri (Gradebook)
Kurs bazlı öğrenci notlarını görüntüleme ve dışa aktarma:

```bash
# Gradebook görüntüle
GET /api/courses/:courseId/gradebook

# CSV olarak indir
GET /api/courses/:courseId/gradebook.csv
```

**Web UI:** `/courses/:id/gradebook` sayfasından erişilebilir.

### Rubrik ile Puanlama
Long answer sorular için kriter bazlı puanlama:

```bash
# Rubrik oluştur
POST /api/courses/:courseId/rubrics
{
  "name": "Kompozisyon Değerlendirme",
  "criteria": [
    {
      "title": "İçerik",
      "weight": 1,
      "levels": [
        { "label": "Yetersiz", "points": 0 },
        { "label": "Orta", "points": 5 },
        { "label": "İyi", "points": 10 }
      ]
    }
  ]
}

# Rubrik ile puanla
PATCH /api/attempt-answers/:id/grade-rubric
{
  "scores": [
    { "criterionId": "criterion-uuid", "levelId": "level-uuid", "points": 10 }
  ]
}
```

---

## 17) SEB Ek Özellikleri (Exam Mode)

### Web Exam Mode
Quiz sayfasında otomatik aktif olan güvenlik özellikleri:

- **Fullscreen Mode**: Otomatik tam ekran
- **Context Menu Block**: Sağ tık engeli
- **Copy/Paste Block**: Ctrl+C/V/X engeli
- **DevTools Detection**: F12, Ctrl+Shift+I engeli
- **Tab Change Detection**: Sekme değişikliği kaydı
- **URL Whitelist**: İzinli domain kontrolü

```typescript
// Exam mode hook kullanımı
import { useExamMode } from '@/hooks/useExamMode';

const { isFullscreen, violations, warningCount } = useExamMode({
  enabled: quiz.examModeEnabled,
  allowedDomains: ['docs.example.com'],
  onViolation: (type) => logAudit('EXAM_VIOLATION', { type })
});
```

### Quiz Ayarları
```bash
PATCH /api/quizzes/:id
{
  "examModeEnabled": true,
  "allowedDomainsJson": "[\"docs.example.com\", \"youtube.com\"]"
}
```

**Not:** Bu bir simülasyondur, gerçek OS-level kiosk değildir.

---

## 18) Push Bildirimleri

### Mobile Token Kaydı
```bash
POST /api/push/register
{ "token": "ExponentPushToken[xxx]", "platform": "android" }

DELETE /api/push/unregister
{ "token": "ExponentPushToken[xxx]" }
```

### Otomatik Bildirimler
- **Enrollment**: Kursa kaydolunca
- **Quiz Result**: Quiz tamamlanınca

### ENV Yapılandırması
```bash
EXPO_PUSH_ENABLED=true
EXPO_ACCESS_TOKEN=  # opsiyonel
```

---

## 19) Google OAuth + 2FA

### Google ile Giriş
```bash
POST /api/auth/google
{ "credential": "google-id-token" }
```

**Web:** Login sayfasında "Google ile Giriş" butonu.

### 2FA (TOTP)
```bash
# Setup
POST /api/auth/2fa/setup
Response: { "secret": "ABC123", "qrCodeUri": "otpauth://..." }

# Verify and Enable
POST /api/auth/2fa/verify
{ "code": "123456" }

# Login with 2FA
POST /api/auth/2fa/login
{ "tempToken": "...", "code": "123456" }

# Disable
POST /api/auth/2fa/disable
{ "code": "123456" }
```

**Web:** `/profile/security` sayfasından 2FA yönetimi.

### ENV Yapılandırması
```bash
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
TWO_FACTOR_ENCRYPTION_KEY=  # opsiyonel
```

---

## 20) Entegrasyonlar

### 1. Jitsi Meeting (Çalışan)
```bash
POST /api/integrations/jitsi/create
{ "title": "Canlı Ders", "moduleId": "module-uuid" }

Response: { "meetingUrl": "https://meet.jit.si/lms-abc123" }
```

İçerik tipi `MEETING` olarak oluşturulur.

### 2. SCORM (Çalışan)
```bash
# Upload
POST /api/scorm/upload
Content-Type: multipart/form-data
file: scorm-package.zip
courseId: course-uuid

# Launch
GET /api/scorm/:id/launch
Response: { "launchUrl": "/scorm/abc123/index.html" }
```

### 3. Webhook - Mattermost/Slack (Çalışan)
```bash
# ENV
WEBHOOK_ENABLED=true
WEBHOOK_URL=https://hooks.slack.com/services/xxx

# Otomatik tetikler:
# - Enrollment
# - Quiz submission
```

### 4. xAPI (İskelet)
```bash
POST /api/integrations/xapi/statement
{ "statement": { ... } }

# veya quiz tamamlanınca statement oluştur
POST /api/integrations/xapi/quiz-completed
{ "attemptId": "attempt-uuid" }

# ENV
LRS_URL=https://lrs.example.com/data/xAPI
LRS_USER=user
LRS_PASS=pass
```

### 5. QTI Export (İskelet)
```bash
GET /api/integrations/qti/export/:quizId
# MCQ sorularını QTI 2.1 XML olarak indirir
```

### 6. BigBlueButton (İskelet)
```bash
POST /api/integrations/bbb/create
# ENV: BBB_URL, BBB_SECRET
```

### 7. H5P (İskelet)
```bash
POST /api/integrations/h5p/upload
# Planned feature
```

### Entegrasyon Durumunu Kontrol
```bash
GET /api/integrations/status
```

---

## Test Talimatları

### Soru Bankası + Random Quiz Test
```bash
# 1. Soru bankası oluştur
curl -X POST http://localhost:4000/api/courses/COURSE_ID/banks \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "Test Bank"}'

# 2. Sorular ekle (5+ tane)
curl -X POST http://localhost:4000/api/banks/BANK_ID/questions \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"type": "SINGLE_CHOICE", "prompt": "Q1?", "options": ["A","B"], "answer": 0}'

# 3. Quiz'i random moda al
curl -X PATCH http://localhost:4000/api/quizzes/QUIZ_ID \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"useQuestionBank": true, "questionBankId": "BANK_ID", "randomQuestionCount": 3}'

# 4. Attempt başlat - her seferinde farklı sorular gelir
```

### Gradebook Test
```bash
# Web: http://localhost:3000/courses/COURSE_ID/gradebook
# CSV: Indirilebilir
```

### 2FA Test
```bash
# 1. Login yap
# 2. /profile/security sayfasına git
# 3. "2FA Etkinleştir" tıkla
# 4. QR kodu Google Authenticator ile tara
# 5. 6 haneli kodu gir
# 6. Logout yap
# 7. Tekrar login - 2FA kodu istenir
```

### Push Notification Test
```bash
# 1. Mobile uygulamayı fiziksel cihazda aç
# 2. Login yap (token kaydedilir)
# 3. Web'den kursa kayıt ol
# 4. Push notification gelir
```

### Webhook Test
```bash
# 1. .env'de WEBHOOK_ENABLED=true, WEBHOOK_URL ayarla
# 2. Kursa kayıt ol veya quiz tamamla
# 3. Slack/Mattermost'ta mesaj görünür
```

---

## Yeni API Endpoints Özeti

### Question Bank
```
POST   /api/courses/:courseId/banks
GET    /api/courses/:courseId/banks
POST   /api/banks/:bankId/questions
GET    /api/banks/:bankId/questions
PATCH  /api/banks/:bankId/questions/:questionId
DELETE /api/banks/:bankId/questions/:questionId
POST   /api/banks/:bankId/categories
GET    /api/tags
```

### Gradebook
```
GET    /api/courses/:courseId/gradebook
GET    /api/courses/:courseId/gradebook.csv
```

### Rubric
```
POST   /api/courses/:courseId/rubrics
GET    /api/courses/:courseId/rubrics
GET    /api/rubrics/:id
POST   /api/rubrics/:rubricId/criteria
PATCH  /api/attempt-answers/:id/grade-rubric
DELETE /api/rubrics/:id
```

### Push
```
POST   /api/push/register
DELETE /api/push/unregister
```

### Auth (ek)
```
POST   /api/auth/google
POST   /api/auth/2fa/setup
POST   /api/auth/2fa/verify
POST   /api/auth/2fa/login
POST   /api/auth/2fa/disable
```

### SCORM
```
POST   /api/scorm/upload
GET    /api/scorm/:id/launch
GET    /api/scorm
DELETE /api/scorm/:id
```

### Integrations
```
POST   /api/integrations/jitsi/create
POST   /api/integrations/xapi/statement
POST   /api/integrations/xapi/quiz-completed
GET    /api/integrations/qti/export/:quizId
POST   /api/integrations/qti/import (planned)
POST   /api/integrations/bbb/create (skeleton)
POST   /api/integrations/h5p/upload (skeleton)
GET    /api/integrations/status
```

---

## ENV Değişkenleri (ZOR Paket)

```bash
# Google OAuth
GOOGLE_CLIENT_ID=

# 2FA
TWO_FACTOR_ENCRYPTION_KEY=

# Push Notifications
EXPO_PUSH_ENABLED=false
EXPO_ACCESS_TOKEN=

# Webhook
WEBHOOK_ENABLED=false
WEBHOOK_URL=

# Jitsi
JITSI_DOMAIN=meet.jit.si

# xAPI / LRS
LRS_URL=
LRS_USER=
LRS_PASS=

# BigBlueButton
BBB_URL=
BBB_SECRET=
```

## Lisans

MIT
