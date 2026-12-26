# İş Yönetim

Lokal çalışan iş yönetim uygulaması (Electron + React + shadcn/Radix + SQLite).

## İlk kullanım

İlk açılışta kullanıcı adı ve şifre (en az 10 karakter, iki kez) sorulur. Sonradan
Profil sayfasındaki **Şifre değiştir** ile değiştirilir.

## Komutlar

    npm install
    npm run dev     # geliştirme modu
    npm run dist    # %LOCALAPPDATA%\is-yonetim-build\IsYonetim-Kurulum.exe üretir

## Veriler

`data/app.db` ve `data/objects/`. Kurulu uygulama da bu proje klasörünü kullanır
(yol build sırasında gömülür; klasörü taşırsan yeniden `npm run dist` ve kurulum yap).
Uygulamayı kaldırmak veya güncellemek verilere dokunmaz.

## Dosyalar

Her projenin klasör yapısı vardır: yeni klasör, sürükleyip taşıma, sağ tık menüsü, arama.
Bilgisayardan klasör sürüklersen alt klasörleriyle yüklenir. Açtığın dosyada yaptığın
değişiklik geri kaydedilmez; güncel halini yeniden yükle.

## Görevler ve hatırlatmalar

Görevler sütunlar arasında sürüklenir. "Hatırlat" alanı Windows bildirimi gönderir. Uygulama
kapalıysa bildirim gelmez. Çarpıya basınca arka planda çalışsın mı, tamamen kapansın mı diye sorulur
(Profil sayfasından değiştirilebilir).
Kasa kilitliyken bildirimde görev başlığı gösterilmez.

## Görevler ve dashboard

Sütunlar workspace'e özeldir: ekle, adlandır, sırala, sil. "Tamamlanmış sayılsın" işaretli sütundaki
görevler biter. Karta tıklayınca detay sayfası: alt görevler, dosyalar, yorumlar.
Proje ilerlemesi: ana görevlerin ortalaması; bitmemiş görev, biten alt görevleri oranında sayılır.

## Görünüm ve dil

Profil → Görünüm: koyu / açık / sistem teması, Türkçe / English. Çeviriler `src/shared/i18n.ts` içinde;
anahtar Türkçe metnin kendisidir. Takvimde biten görevler, geçmiş etkinlikler ve ödenen
yenilemeler üstü çizili kalır.

## Proje sayfası, WBS ve zaman takibi

Proje sekmeleri: Genel Bakış, İş Planı (iş paketi → görev → alt görev, 1.2.3), Pano, Zaman, Dosyalar, Notlar.
Sayaç aynı anda tek görevde çalışır; kasa kilitlenince, bilgisayar uyuyunca ve uygulama kapanınca durur.
Zaman sayfasında raporlar ve CSV çıktısı var. Bir kayıt, başladığı güne yazılır.

## Notlar, yapışkan notlar, widget

Editör: başlık, liste, onay listesi, tablo, kod bloğu, görsel (şifreli saklanır).
`Ctrl+Alt+Shift+N` hızlı yapışkan not, `Ctrl+Alt+Shift+W` widget. Kısayollar Profil → Kısayollar'dan değişir.
Loglar sayfası canlı akış gösterir; diske (`data/logs`) yalnızca genel mesajlar yazılır, ayrıntılar bellekte kalır.
Kasa kilitliyken masaüstü pencereleri içerik göstermez.

## Takvim, abonelikler, web siteleri

Takvimde etkinlikler, görev son tarihleri ve yenilemeler birlikte görünür (güne çift tık: yeni etkinlik).
Abonelikte "Yenilendi" tarihi bir dönem ileri alır. Site önizlemesi, sayfanın o anki ekran
görüntüsüdür; tıklayınca varsayılan tarayıcıda açılır.

## Yedekleme

Profil ve ayarlar sayfasından. Varsayılan otomatik yedek: `Belgeler\IsYonetim-Yedek`, günde bir.
Düzen: `snapshots/<tarih>/app.db` ve ortak `objects/`. Son 30 yedek tutulur.
Yeni bilgisayarda: ilk kurulum ekranında "Yedekten geri yükle" de.

## Güvenlik

- Adlar, açıklamalar, notlar, sunucu bilgileri ve yüklenen dosyalar AES-256-GCM ile şifrelidir.
- Rastgele veri anahtarı, kullanıcı adı + şifreden scrypt ile türetilen anahtarla kilitlenip
  SQLite'a yazılır. Şifre saklanmaz. **Unutulursa veriler geri gelmez.**
- Şifrelenmeyenler: kayıtlar arası ilişkiler, tarih ve dosya boyutları, workspace rengi.
- Bir dokümanı "Aç" deyince çözülmüş kopyası geçici klasöre yazılır; kilitleyince ve kapatınca silinir.

## Lisans

[MIT](LICENSE)
