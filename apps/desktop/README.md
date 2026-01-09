# Mini LMS Desktop

Mini LMS masaüstü uygulaması - Electron ile geliştirilmiş.

## Özellikler

- ✅ Windows 10/11 ve macOS 11+ desteği
- ✅ Sistem tepsisi (arka planda çalışma)
- ✅ Otomatik güncelleme
- ✅ Dosya indirme yöneticisi
- ✅ Çevrimdışı erişim (SQLite önbellek)
- ✅ Webcam/Mikrofon desteği

## Geliştirme

```bash
# Bağımlılıkları yükle
pnpm install

# Geliştirme modunda çalıştır
pnpm dev

# Üretim için derle
pnpm build
```

## Dağıtım

```bash
# Windows için
pnpm dist:win

# macOS için
pnpm dist:mac

# Linux için
pnpm dist:linux
```

## Code Signing (Opsiyonel)

Bu repo sertifika dosyalarını içermez. Ancak `electron-builder` ortam değişkenleri ile kod imzalama kolayca etkinleştirilebilir:

- Windows (PFX): `CSC_LINK` (dosya yolu / base64) + `CSC_KEY_PASSWORD`
- macOS (P12): `CSC_LINK` + `CSC_KEY_PASSWORD`
- macOS notarization (opsiyonel): `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`

Örnek (PowerShell):

```powershell
$env:CSC_LINK="C:\\certs\\codesign.pfx"
$env:CSC_KEY_PASSWORD="***"
pnpm --filter desktop dist:win
```

## Yapılandırma

Uygulama ayarları `electron-store` ile saklanır:

- `apiUrl`: API sunucu adresi (varsayılan: http://localhost:4000)
- `webUrl`: Web uygulama adresi (varsayılan: http://localhost:3000)
- `minimizeToTray`: Kapatınca tepsiye küçült
- `autoUpdate`: Otomatik güncelleme

## İkon Oluşturma

`resources/` klasörüne aşağıdaki dosyaları ekleyin:

- `icon.ico` - Windows için (256x256)
- `icon.icns` - macOS için
- `icon.png` - Linux/Tray için (512x512)
