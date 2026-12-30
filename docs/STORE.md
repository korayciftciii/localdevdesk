# Microsoft Store ve GitHub Release

## 1. Partner Center (bir kez)

1. **Apps and games → New product → MSIX or PWA app** seç, "LocalDevDesk" adını ayır.
2. **Product management → Product identity** sayfasındaki üç değeri `package.json` → `build.appx` içine yaz:

| Partner Center | package.json |
|---|---|
| Package/Identity/Name | `identityName` |
| Package/Identity/Publisher (`CN=...`) | `publisher` |
| Package/Properties/PublisherDisplayName | `publisherDisplayName` |

Ayırdığın ad farklıysa `displayName` de aynı olmalı.

## 2. Paketi üret

```bash
npm run dist:store
```

Çıktı: `%LOCALAPPDATA%\localdevdesk-build\LocalDevDesk-<sürüm>.appx`. İmzalamak gerekmez; Store imzalar. Bu yüzden dosya elden çift tıklanarak kurulamaz.

## 3. Gönderim (Submission)

- **Packages:** `.appx` dosyasını yükle.
- **Properties:** Kategori *Developer tools* ya da *Productivity*. Gizlilik politikası adresi:
  `https://localdevdesk.korayciftci.com/en/privacy/` (site yayında değilse `https://github.com/korayciftciii/localdevdesk/blob/main/PRIVACY.md`)
- **Age ratings:** anketi doldur.
- **Store listing:** Türkçe ve İngilizce açıklama, en az 1 (önerilen 4+) ekran görüntüsü (1366x768 veya büyük).
- **Submission options → runFullTrust gerekçesi:**

> LocalDevDesk is a packaged Win32 (Electron) desktop application and cannot run without full trust. It reads and writes the project folders the user selects, opens a local PowerShell terminal in those folders, and connects to the user's own servers over SSH.

- **Notes for certification:** "No account is needed. On first launch create any username and a password of at least 10 characters. Data stays on the device."

Göndermeden önce Windows App Certification Kit ile paketi denetlemek reddedilme riskini azaltır.

## 4. İzinler

Kullanıcıdan ek izin istenmez. Store sürümü yönetici hakkı olmadan kurulur ve yalnızca `runFullTrust` bildirir. "Windows açılınca başlat" seçeneği Store sürümünde gizlidir.

## 5. Yeni sürüm yayınlama

```bash
npm version patch        # package.json sürümünü artırır, commit ve "v1.0.1" etiketi atar
git push --follow-tags
```

GitHub Actions kurulum dosyasıyla bir Release açar. Aynı çalışmanın **store-package** çıktısındaki `.appx` dosyasını indirip Partner Center'da yeni gönderi olarak yükle. Store her gönderide daha büyük bir sürüm ister.

İlk sürüm için sürüm zaten 1.0.0 olduğundan: `git tag -a v1.0.0 -m v1.0.0` ve `git push --follow-tags`.

GitHub'daki `Setup.exe` imzalı değildir; SmartScreen uyarı verebilir.
