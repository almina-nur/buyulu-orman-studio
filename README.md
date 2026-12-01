---
title: Büyülü Orman Çiçek Tasarlama Stüdyosu
emoji: 🌸
colorFrom: green
colorTo: purple
sdk: docker
app_port: 8000
short_description: El hareketlerinle bir çiçek tasarla ve 3D bukete ekle.
---

# Büyülü Orman Çiçek Tasarlama Stüdyosu

[Canlı stüdyoyu aç](https://buyulu-orman-studio.onrender.com/)

Kameraya gösterilen dört hareket, bir tohumu katmanlı bir çiçeğe dönüştürür. Açık avuçla bitirdiğinde sahnede **Büyülü Çiçek Kartı** belirir. Kartı bağımsız bir SVG dosyası olarak indirebilir, çiçeklerini koleksiyona ekleyip döndürülebilir bir 3D bukette birleştirebilirsin.

## 1. Mimari ve veri akışı

```text
Veri toplama
Kamera → MediaPipe Hand Landmarker → 64 özellik + elle verilen etiket → oturum CSV'si

Eğitim
Dengeli oturumlar → train / validation / test → Random Forest → joblib + metrikler

Canlı kullanım
Tarayıcı kamerası → JPEG → FastAPI → aynı özellik çıkarıcı → kendi sınıflandırıcın
 → etiket + güven + sunucu süresi → tarayıcıda güvene göre kare onayı ve nötr kilidi
 → SVG dönüşümü + telemetri + zaman damgalı günlük
```

MediaPipe elin 21 anatomik noktasını çıkarır. Hareket sınıflarını, senin etiketlediğin örnekler üzerinde eğitilen scikit-learn Random Forest belirler. Özellikler bir el varlığı bayrağı ile 21 × 3 bileşenden oluşur. Koordinatlar bileğe göre merkezlenir ve avuç boyutuna göre ölçeklenir. Uygulama tek el bekler. Boş kareler veri setinde sıfır vektörle temsil edilir. Canlıda el yoksa, el sayısı birden fazlaysa veya ölçüm geçersizse o kare komut olarak kabul edilmez. Yerel toplayıcı yalnızca özellik CSV’leri kaydeder. Canlı tahmin JPEG’leri FastAPI’de bellekte işlenir ve uygulama tarafından saklanmaz. [Google MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker)

| Model etiketi | İşaret | Sahnedeki karşılığı |
| --- | --- | --- |
| `FILIZLEN` | İşaret parmağı yukarı, diğerleri kapalı | İlk harekette filizlenir, tekrarlandığında sap uzar ve yeni yaprak eklenir. Üç boy var. |
| `TAC_YAPRAK` | İşaret ve orta parmakla V | Altı form arasında ilerler. İlk üç kullanımda taç yaprak katmanları da açılır. |
| `RENK_ISILTI` | Başparmak yukarı, diğerleri kapalı | Pastel palet ile aura yoğunluğu değişir |
| `TAMAMLA` | Beş parmak açık, avuç görünür | Çiçek tam açılır ve indirilebilir kart oluşur |
| `BEKLEME` | Boş kadraj veya nötr el | Üç nötr kare bir sonraki hareket için kilidi bırakır |

## 2. Veri toplama, eğitim ve dışa aktarım

Yayımdaki başlangıç sınıflandırıcısı bu proje için **HaGRID** verilerinden eğitildi. Veri kaynağı, sınıf eşlemesi, kişi bazında ayrılmış test sonuçları ve yeniden eğitim adımları [model kartında](MODEL_CARD.md) yer alıyor. Aşağıdaki kamera toplama hattıyla kendi veri setini oluşturup projede başka bir model de eğitebilirsin.

### Windows kurulumu

ZIP’i çıkar ve terminali içinde aç. Python 3.12 x64 kullan. İlk paket ve algılayıcı indirmesi internet gerektirir.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m forest.prepare
```

macOS/Linux üzerinde ortamı `python3.12 -m venv .venv` ile kur ve sonraki komutlarda `.venv/bin/python` kullan. Donanım/mimari için uygun MediaPipe paketinin bulunduğunu kontrol et. [MediaPipe paket dosyaları](https://pypi.org/project/mediapipe/0.10.21/)

### Kendi örneklerini kaydet

```powershell
.\.venv\Scripts\python.exe -m forest.collect --samples 40 --note "gunduz, sag el, duz"
```

- Kamera penceresi odaktayken her poz için **Boşluk** tuşuna bas. Sayaç başlamadan hazırlık süresi var. **Esc**, tamamlanmamış oturumu atar. Kamera bulunmazsa `--camera 1` gibi farklı bir indeks seç.
- Komut başına **bir çekim oturumu** oluşur. En az 10 oturum tamamla. Başlangıç hedefi 12–20 oturum ve sınıf başına 40–60 kare. 15 × 40 × 5 yaklaşık 3.000 satır eder. Her oturumda tüm sınıfları çek. Oturumlar arasında ışığı, açıyı, mesafeyi ve arka planı değiştir. İki eli de desteklemek istiyorsan ayrı oturumlarda sağ ve sol elle çek.
- `BEKLEME` iki kısımdan oluşur. Önce yumruk, yan duran el ve yarım pozlar gibi algılanabilir nötr örnekler ver. Ardından ellerini kadrajdan çıkar. Parmak uçlarını diğer dört sınıfta kadraj içinde tut.
- Birkaç koşulu özellikle zorlaştır. Örneğin arka planı değiştir veya eli kameraya çapraz tut. Başka kişilere genelleme iddiasında bulunacaksan kişi kimliğine göre ayrı bir değerlendirme yap. Bu başlangıç hattı çekim oturumuna göre ayırır.

### Eğit ve ölç

```powershell
.\.venv\Scripts\python.exe -m forest.train
```

`random_state=42` ile oturumların yaklaşık %60’ı eğitim, %20’si doğrulama, %20’si test için ayrılır. Bir CSV tek oturumdur ve beş sınıfın her birinden eşit örnek içermesi zorunludur. Böylece sınıf dağılımı her bölümde tam dengeli kalır ve ardışık kareler tek bölüme düşer. 10 oturum, 6/2/2 olarak ayrılır.

Model yalnızca eğitim kümesinde öğrenir. Doğrulama kümesinde 0,60–0,90 arası eşik adayları macro F1 ile karşılaştırılır. Eşitlikte daha düşük nötr yanlış komut oranı, ardından daha yüksek eşik seçilir. Test raporu ham ve eşik uygulanmış kare bazlı sonuçları içerir. Oylama ve nötr kilidi için ayrıca kesintisiz bir canlı prova yap. Random Forest güven değeri ağaç oylamasından gelir ve kalibre edilmiş olasılık olarak yorumlanmamalıdır.

| Üretilen dosya | İçeriği |
| --- | --- |
| `models/gesture_model.joblib` | Sıkıştırılmış sınıflandırıcı, seçilen eşik ve özellik sürümü |
| `models/metrics.json` | Accuracy, macro F1, sınıf bazında precision/recall/F1, nötr hata oranı, eşik taraması ve oturum ayrımı |
| `models/confusion_matrix.csv` | Eşik uygulanmış test matrisi. Satır gerçek, sütun tahmin |

Kendi oluşturduğun güvenilir joblib dosyasını kullan. Sunucuda eğitimdeki paket sürümlerini ve aynı `hand_landmarker.task` dosyasını koru. [scikit-learn model kaydetme rehberi](https://scikit-learn.org/stable/model_persistence.html)

## 3. Web arayüzü, çıkarım ve HTTPS alan adı

```powershell
.\.venv\Scripts\python.exe -m uvicorn forest.api:app --host 127.0.0.1 --port 8000
```

Tarayıcıda [http://localhost:8000](http://localhost:8000) adresini aç. Paketteki sınıflandırıcıyla canlı tahmin için ilk açılıştan önce `forest.prepare` komutuyla el noktası algılayıcısını indir. **Kamerayı aç** düğmesine basıp tarayıcı iznini ver. Model dosyalarını sonradan eklediğinde sunucuyu yeniden başlat. Yayındaki model hazırken de sahneyi düğmelerle denemek için **Prova modu**nu açabilirsin.

| Uç | Girdi ve çıktı |
| --- | --- |
| `GET /api/health` | Model hazır mı, doğrulama eşiği, sınıflar ve durum mesajı |
| `POST /api/predict` | Gövde `image/jpeg`. JSON olarak `label`, `confidence` (0–1), `processing_ms` ve `has_hand` |
| `GET /docs` | FastAPI arayüzü ve yanıt şeması |

Tarayıcı en uzun kenarı 416 piksel olan JPEG'leri en az 115 ms arayla ve birer birer gönderir. Sunucu işlem süresi JPEG çözme, nokta çıkarma ve sınıflandırmayı içerir. Gidiş-dönüş süresi JPEG hazırlandıktan sonra HTTP isteği ve JSON yanıtını kapsar. En az 180 ms’ye yayılan üç ardışık tahmin, aynı hareketi en az %80 güvenle ve model eşiğinin üzerinde gösterirse hareket uygulanır. Diğer tahminlerde son beş karenin en az dördü, son kare dahil, eşik üstünde aynı hareketi göstermeli. Tetikten sonra üç boş ya da eşik üstü nötr kare gelene kadar yeni komut kilitli kalır. Düşük güven tek başına kilidi açmaz. Pencere, tahminler arası uzun boşluk veya bağlantı hatasında temizlenir. Yarım kalan sahneyi **Yeni çiçek** ile sıfırla.

### Çiçek Koleksiyonu ve 3D buket

1. Çiçeği tamamladığında kart açılır ve tasarım **Çiçek Koleksiyonu**’na otomatik kaydolur. Her kayıtta form, sap boyu, renk paletinin adı ve renkleri, 1–3 arası aura seviyesi ve oluşturma zamanı bulunur. Kartı oluşturmadan önce aynı işaret parmağını tekrar göstererek sapı kısa, orta veya uzun yapabilirsin. V işareti altı form arasında ilerler. Başparmak renk ve aura seviyesini değiştirir.
2. Karttaki **3D buketi gör** seçeneği yalnızca o çiçeği açar. **Yeni çiçek** ile sahneye dönüp koleksiyonunu büyütebilirsin. Üstteki **Koleksiyon** bağlantısından kayıtlarına ulaş. İstediğin kayıtları işaretle ve **3D Buket Oluştur** düğmesine bas.
3. 3D sahnede sürükleyerek döndür veya eğ. Klavyede sahneye odaklanıp ok tuşlarını kullanabilirsin. Düğmelerle sola/sağa döndür veya başlangıç açısına dön. Bukette çiçekler farklı yükseklik, eğim ve derinliklere yerleşir. Yeşillikler ve kurdele de 3D geometriden üretilir.
4. Koleksiyon, aynı tarayıcı ve site adresinde sayfa yenilendiğinde korunur. `localhost` ile yayımlanan alan adı ayrı koleksiyonlar tutar. Tarayıcı depolamayı engellerse çiçekler sayfa açıkken kullanılabilir. 3D görünüm açıldığında kamera kapatılır.

Buket sahnesi gerçek 3D yüzleri perspektifle Canvas’a çizer. Kurulumdan sonra bu sahne tarayıcıda çalışır ve harici grafik kaynağına ihtiyaç duymaz. [Web Storage](https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API) · [Canvas API](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API)

### Alan adında çalıştır

1. `models/hand_landmarker.task` ve kendi `models/gesture_model.joblib` dosyanı dağıtım paketine dahil et. `.gitignore` modelleri varsayılan olarak dışarıda bırakır. Git üzerinden dağıtıyorsan yalnızca bu iki dosyayı bilinçli olarak ekle veya barındırma sisteminde imaja al. Çekim CSV’lerini yerelde tut.
2. Docker destekleyen bir Python web hizmetinde proje kökündeki `Dockerfile` ile dağıt. Örneğin Render’da bu depoyu bir Docker **Web Service** olarak bağla. Hizmet `0.0.0.0` üzerinde `PORT` değişkenini dinler. [Render Docker web hizmeti](https://render.com/docs/docker)
3. Hizmetin HTTPS adresini aç. Özel alan adın varsa hizmete ekleyip DNS doğrulamasını tamamla. Telefonda da **HTTPS** adresini kullan. Düz HTTP yerel ağ IP’si kamera izni için yeterli değildir. Ayrı bir frontend, API alan adı veya CORS ayarı gerekmez. [Render özel alan adı](https://render.com/docs/custom-domains) · [Tarayıcı kamera gereksinimi](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
4. Dağıtım sonrası **/api/health** üzerinden `model_ready: true` durumunu ve, kamera izni verdikten sonra, beş sınıfı doğrula. Büyük ekran ve telefonla ayrı ayrı dene. Model ve el noktası dosyaları olmadan web arayüzü prova modunda çalışır.

### GitHub ve Hugging Face Spaces

1. Kaynak deposunu GitHub’da oluştur ve `Buyulu-Orman` klasörünün **içeriğini** depo köküne ekle. `README.md`, `Dockerfile`, `requirements.txt`, `forest/`, `web/` ve `models/.gitkeep` aynı kökün altında olmalı. Eğitim CSV’leri `data/` içinde yerelde kalır.
2. [Yeni Space](https://huggingface.co/new-space) aç ve SDK olarak **Docker** seç. Mevcut proje içeriğini Space deposunun köküne aktar. Space ilk açıldığında demo paylaşılacaksa uygun görünürlüğü seç. Docker Space oluşturmak için Hugging Face’in hesap planı koşullarını kontrol et. CPU Basic donanımının saatlik ücretiyle Space oluşturma koşulları farklıdır. [Spaces planları ve donanım](https://huggingface.co/docs/hub/spaces-overview)
3. Paketteki `models/gesture_model.joblib` dosyasını Space deposunda aynı yola ekle. Docker, bu dosya varsa ve `hand_landmarker.task` dahil edilmemişse doğrulanmış el noktası algılayıcısını derleme sırasında indirir. Dağıtım bittikten sonra `/api/health` üzerinde `model_ready: true` olduğunu kontrol et.
4. Sunumda Hugging Face Space sayfasındaki seçenekler menüsünden uygulamanın doğrudan **HTTPS** adresini kopyala. Adres `https://<space-alt-alanı>.hf.space` biçimindedir. Kamerayı bu adreste aç, izin ver ve tanınan hareketleri dene. [Space’in doğrudan adresi](https://huggingface.co/docs/hub/spaces-embed)

GitHub kaynak kodunu ve sürüm geçmişini gösterir. İzleyiciye tek demo bağlantısı olarak Space’in doğrudan adresini ver. GitHub değişikliklerinin Space’e otomatik aktarılması istenirse Hugging Face’in GitHub Actions yöntemi kullanılabilir. [Space dağıtımını GitHub Actions ile eşitleme](https://huggingface.co/docs/hub/spaces-github-actions)

### Ücretsiz Render bağlantısı

GitHub deposunun kökündeki `render.yaml`, Frankfurt bölgesinde **Free** planlı bir Docker web hizmeti tanımlar. Render’da **New → Blueprint** seçerek GitHub deposunu bağla. Dağıtım tamamlandığında hizmetin gösterdiği HTTPS adresini paylaş. `/api/health` açılış durumunu ve modelin hazır olup olmadığını gösterir. Eğitimden sonra yalnızca kendi `models/gesture_model.joblib` dosyanı depoya ekleyip dağıtımı yenile. Ücretsiz hizmet boşta uykuya geçebildiği için sunumdan önce adresi açıp kamerayı dene. [Render Blueprint](https://render.com/docs/infrastructure-as-code) · [Render Free Web Services](https://render.com/docs/free)

### Kaynak dosyalar

| Dosya | Sorumluluk |
| --- | --- |
| `forest/prepare.py`, `forest/features.py` | El noktası algılayıcısı ve ortak özellik dönüşümü |
| `forest/collect.py`, `forest/train.py` | Kamera verisi, oturum bazında değerlendirme ve model aktarımı |
| `forest/api.py` | JPEG doğrulama, FastAPI, çıkarım ve aynı adresten web servis etme |
| `web/index.html`, `web/style.css`, `web/scene.mjs` | Uyarlanabilir arayüz, orman çizimi, animasyonlar ve SVG kartı |
| `web/app.mjs`, `web/gate.mjs` | Kamera ve telemetri, güven eşiği, oy ve hareket kilidi |
| `web/flower-design.mjs`, `web/collection-store.mjs`, `web/collection.mjs` | Paylaşılan çiçek tasarımları, kalıcı kayıt ve buket seçimi |
| `web/bouquet-mesh.mjs`, `web/bouquet-view.mjs` | Üç boyutlu buket geometrisi, perspektif ve fare, dokunma, klavye kontrolleri |

## 4. Sınıf sunumu kontrol listesi

- Ders öncesi aynı bilgisayar, tarayıcı, kamera ve ağ ile HTTPS adresini aç. Servisi uyandır, kamerayı aç, izin ve telemetriyi doğrula. Kurulumu önceden tamamlanmış **localhost** adresini internet kesilmesine karşı hazır tut.
- Işığı yüzüne ve eline al. Arkadan gelen güçlü ışıktan kaçın. Kamerayı kullanan toplantı uygulamalarını kapat. Tek el kullan, avuç ve parmak uçları kadrajda kalsın.
- **Tek parmak → V → başparmak → açık avuç.** Her hareketi yaklaşık bir saniye veya dönüşüm kaydı çıkana kadar tut. Arada elini indirip kısa süre bekle. Birkaç ek V veya başparmak hamlesiyle katman/palet geçişlerini göster.
- Canlı prova sırasında kısa bir ölçüm yap. 30 saniye nötr dur, yanlış dönüşüm sayısını yaz. Sonra her komutu 10 kez dene, kabul edilenleri ve sunucu/gidiş-dönüş sürelerini not et. Sunumda ölçtüğün değerleri göster.
- 90 saniyelik akış: öncelikle kendi etiketli verinin ve test matrisinin bir görüntüsünü göster. Kamerada dört hareketi sırayla uygula. Kartı indir ve son olarak gözlemlenen güven ile gecikmeyi açıkla. Kamera izin sorunu çıkarsa **Prova modu** ile sahneyi göster ve bunun manuel prova olduğunu belirt.

### Portföy metni

> **Büyülü Orman Çiçek Tasarlama Stüdyosu** — Kendi etiketlediğim kamera verisiyle beş sınıflı bir el hareketi sınıflandırıcısı eğittim. Oturum bazında ayrılmış test kümesinde modeli değerlendirdim ve FastAPI üzerinden canlı SVG sahnesine entegre ettim. Ardışık kare oylaması ve nötr poz kilidiyle yinelenen komutları kontrol ettim.

Etkileşimli demo için iki farklı çiçeği koleksiyona ekle, 3D buketi aç ve yan açıya döndür. Portföye kendi test accuracy/macro F1 değerlerini, canlı gecikme ölçümünü, kaynak deposunu ve HTTPS proje adresini ekle.
