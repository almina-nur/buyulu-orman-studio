# Kurulum, eğitim ve dağıtım

[Proje ana sayfasına dön](../README.md)

## Yerel veri toplama ve model eğitimi


Yayımdaki başlangıç sınıflandırıcısı bu proje için **HaGRID** verilerinden eğitildi. Veri kaynağı, sınıf eşlemesi, kişi bazında ayrılmış test sonuçları ve yeniden eğitim adımları [model kartında](../MODEL_CARD.md) yer alıyor. Aşağıdaki kamera toplama hattıyla kendi veri setini oluşturup projede başka bir model de eğitebilirsin.

### Windows kurulumu

Depoyu klonla veya proje ZIP’ini çıkar. Terminali proje kökünde aç. Python 3.12 x64 kullan. İlk paket ve algılayıcı indirmesi internet gerektirir.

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

## Dağıtım

### Alan adında çalıştır

1. Dağıtımda depodaki `models/gesture_model.joblib` kullanılır. Docker, eşleşen `hand_landmarker.task` dosyası pakette yoksa derleme sırasında indirir ve doğrular. Kendi modelini eğittiğinde yalnızca sınıflandırıcı dosyasını güncelle. Çekim CSV’lerini yerelde tut.
2. Docker destekleyen bir Python web hizmetinde proje kökündeki `Dockerfile` ile dağıt. Örneğin Render’da bu depoyu bir Docker **Web Service** olarak bağla. Hizmet `0.0.0.0` üzerinde `PORT` değişkenini dinler. [Render Docker web hizmeti](https://render.com/docs/docker)
3. Hizmetin HTTPS adresini aç. Özel alan adın varsa hizmete ekleyip DNS doğrulamasını tamamla. Telefonda da **HTTPS** adresini kullan. Düz HTTP yerel ağ IP’si kamera izni için yeterli değildir. Ayrı bir frontend, API alan adı veya CORS ayarı gerekmez. [Render özel alan adı](https://render.com/docs/custom-domains) · [Tarayıcı kamera gereksinimi](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
4. Dağıtım sonrası **/api/health** üzerinden `model_ready: true` durumunu ve, kamera izni verdikten sonra, beş sınıfı doğrula. Büyük ekran ve telefonla ayrı ayrı dene. Model ve el noktası dosyaları olmadan web arayüzü prova modunda çalışır.

### GitHub ve Hugging Face Spaces

1. Kaynak deposunu GitHub’da oluştur ve `Buyulu-Orman` klasörünün **içeriğini** depo köküne ekle. `README.md`, `Dockerfile`, `requirements.txt`, `forest/`, `web/` ve `models/.gitkeep` aynı kökün altında olmalı. Eğitim CSV’leri `data/` içinde yerelde kalır.
2. [Yeni Space](https://huggingface.co/new-space) aç ve SDK olarak **Docker** seç. Mevcut proje içeriğini Space deposunun köküne aktar. Space ilk açıldığında demo paylaşılacaksa uygun görünürlüğü seç. Docker Space oluşturmak için Hugging Face’in hesap planı koşullarını kontrol et. CPU Basic donanımının saatlik ücretiyle Space oluşturma koşulları farklıdır. [Spaces planları ve donanım](https://huggingface.co/docs/hub/spaces-overview)
3. Paketteki `models/gesture_model.joblib` dosyasını Space deposunda aynı yola ekle. Docker, bu dosya varsa ve `hand_landmarker.task` dahil edilmemişse doğrulanmış el noktası algılayıcısını derleme sırasında indirir. Dağıtım bittikten sonra `/api/health` üzerinde `model_ready: true` olduğunu kontrol et.
4. Sunumda Hugging Face Space sayfasındaki seçenekler menüsünden uygulamanın doğrudan **HTTPS** adresini kopyala. Adres `https://<space-alt-alanı>.hf.space` biçimindedir. Kamerayı bu adreste aç, izin ver ve tanınan hareketleri dene. [Space’in doğrudan adresi](https://huggingface.co/docs/hub/spaces-embed)

Space deposundaki `README.md` dosyasının başına Docker ayarlarını ekle. [Spaces yapılandırması](https://huggingface.co/docs/hub/spaces-config-reference)

```yaml
---
title: Büyülü Orman Çiçek Tasarlama Stüdyosu
emoji: 🌸
colorFrom: green
colorTo: purple
sdk: docker
app_port: 8000
short_description: El hareketlerinle bir çiçek tasarla ve 3D bukete ekle.
---
```

GitHub kaynak kodunu ve sürüm geçmişini gösterir. İzleyiciye tek demo bağlantısı olarak Space’in doğrudan adresini ver. GitHub değişikliklerinin Space’e otomatik aktarılması istenirse Hugging Face’in GitHub Actions yöntemi kullanılabilir. [Space dağıtımını GitHub Actions ile eşitleme](https://huggingface.co/docs/hub/spaces-github-actions)

### Ücretsiz Render bağlantısı

GitHub deposunun kökündeki `render.yaml`, Frankfurt bölgesinde **Free** planlı bir Docker web hizmeti tanımlar. Render’da **New → Blueprint** seçerek GitHub deposunu bağla. Dağıtım tamamlandığında hizmetin gösterdiği HTTPS adresini paylaş. `/api/health` açılış durumunu ve modelin hazır olup olmadığını gösterir. Eğitimden sonra yalnızca kendi `models/gesture_model.joblib` dosyanı depoya ekleyip dağıtımı yenile. Ücretsiz hizmet boşta uykuya geçebildiği için sunumdan önce adresi açıp kamerayı dene. [Render Blueprint](https://render.com/docs/infrastructure-as-code) · [Render Free Web Services](https://render.com/docs/free)
