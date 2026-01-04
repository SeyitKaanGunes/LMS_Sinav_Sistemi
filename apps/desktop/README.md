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
