---
title: Büyülü Orman Çiçek Tasarlama Stüdyosu
emoji: 🌸
colorFrom: green
colorTo: purple
sdk: docker
app_port: 8000
short_description: El hareketlerinle bir çiçek tasarla ve 3D bukete ekle.
---

# 🌸 Büyülü Orman Çiçek Tasarlama Stüdyosu

Kamerada el hareketleriyle bir tohumu büyüt, çiçeğinin biçimini ve ışıltısını seç, tasarımlarını döndürülebilir bir 3D bukette birleştir.

**[▶ Canlı stüdyoyu aç](https://buyulu-orman-studio.onrender.com/)** · [Hareket rehberi](#hareket-rehberi) · [Model sonuçları](#model-ve-sonuçlar) · [Yerel kurulum](#yerelde-çalıştır)

![Büyülü Orman uygulamasından iki görünüm. Solda orman sahnesinde tamamlanmış bir çiçek ve SVG kartı. Sağda farklı boy ve renklerde çiçeklerden oluşan, kurdeleli 3D buket.](docs/images/studyo.webp)

## Bir tohumdan bukete

- **Çiçeğini biçimlendir.** Üç sap boyu, altı çiçek formu, dört renk paleti ve üç aura seviyesiyle kendi tasarımını oluştur.
- **Kartını sakla.** Tamamlanan tasarım koleksiyona eklenir ve bağımsız bir SVG kartı olarak indirilebilir.
- **3D buketini kur.** Koleksiyondan çiçek seç. Buketi fare, dokunma veya klavyeyle döndür ve farklı açılardan incele.
- **Tahmini izle.** Telemetri panelinde hareket sınıfı, güven skoru, sunucu işlem süresi, gidiş-dönüş süresi ve dönüşüm günlüğü görünür.

Canlı demo tarayıcıda açılır. **Kamerayı aç** seçeneği için kamera izni ver. Sahneyi düğmelerle denemek için **Prova modu**nu aç. Ücretsiz Render hizmeti boşta kaldıysa ilk açılış biraz sürebilir.

## Hareket rehberi

| Göster | Sonuç | Model etiketi |
| --- | --- | --- |
| ☝️ İşaret parmağı | Tohumu filizlendirir. İkinci ve üçüncü gösterişte sap uzar, yeni yaprak açılır. | `FILIZLEN` |
| ✌️ V işareti | Taç yaprak katmanlarını açar. Tekrarladıkça altı form arasında dolaşır. | `TAC_YAPRAK` |
| 👍 Başparmak yukarı | Renk paletini ve aura yoğunluğunu değiştirir. | `RENK_ISILTI` |
| ✋ Açık avuç | Çiçeği tamamlar, SVG kartını açar ve koleksiyona kaydeder. | `TAMAMLA` |
| El kadraj dışında veya nötr pozda | Sonraki komut için hareket kilidini açar. | `BEKLEME` |

Tek el kullan ve her hareket arasında elini kısa süre indir. Form seçenekleri **Ay Çanağı, Orman Yıldızı, İpek Rozet, Ay Zambağı, Çiy Papatyası ve Kalp Yoncası**.

## Model ve sonuçlar

| Ölçüt | Sonuç |
| --- | ---: |
| Test doğruluğu | **%97,5** |
| Macro F1 | **0,977** |
| Test görüntüsü | **640** |
| Kullanılabilir HaGRID görüntüsü | **3.138** |

Sınıflandırıcı, HaGRID’in 384p alt kümesinden çıkarılan el noktalarıyla bu proje için eğitilen bir Random Forest modelidir. Eğitim, doğrulama ve test kümeleri kişi bazında ayrıldı. Sonuçlar, el algılayıcının tek el bulduğu durağan fotoğraflara aittir. [Model kartı](MODEL_CARD.md) · [Karışıklık matrisi](models/hagrid_confusion_matrix.csv) · [Ayrıntılı ölçümler](models/hagrid_metrics.json)

## Nasıl çalışıyor?

```mermaid
flowchart LR
    A["Tarayıcı kamerası"] --> B["FastAPI ve MediaPipe<br/>21 el noktası"]
    B --> C["Random Forest<br/>Hareket ve güven skoru"]
    C --> D["Kare onayı<br/>ve hareket kilidi"]
    D --> E["SVG sahnesi<br/>Kart, koleksiyon ve 3D buket"]
```

Tarayıcı yüksek güvenli hareketi üç ardışık karede doğrular. Diğer tahminlerde son beş karenin en az dördünün uyuşması gerekir. Tekrarlanan komutlar arasında nötr poz beklenir. Kamera kareleri tahmin için sunucuda bellekte işlenir. Çiçek koleksiyonu tarayıcının yerel depolamasında saklanır.

**Teknolojiler** · Python 3.12, MediaPipe, scikit-learn, FastAPI, JavaScript, SVG, Canvas ve Docker.

[Eğitim ve çıkarım kodu](forest/) · [Tarayıcı arayüzü ve 3D sahne](web/) · [Render dağıtım ayarı](render.yaml)

## Yerelde çalıştır

Windows’ta proje kökünde PowerShell’i aç ve Python 3.12 ile başlat:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m forest.prepare
.\.venv\Scripts\python.exe -m uvicorn forest.api:app --host 127.0.0.1 --port 8000
```

Tarayıcıda [localhost:8000](http://localhost:8000) adresini aç. macOS veya Linux’ta ortamı `python3.12 -m venv .venv` ile kur ve sonraki adımlarda `.venv/bin/python` kullan.

[Kendi verini toplama, modeli yeniden eğitme ve HTTPS dağıtımı](docs/kurulum-ve-egitim.md) · [Canlı API durumu](https://buyulu-orman-studio.onrender.com/api/health) · [API belgeleri](https://buyulu-orman-studio.onrender.com/docs)

## Sınıfta göster

1. Sunumdan birkaç dakika önce [canlı demoyu](https://buyulu-orman-studio.onrender.com/) açıp kamera iznini ve ışığı kontrol et.
2. İşaret parmağıyla sapı uzat, V işaretini tekrarlayarak yeni bir form seç, başparmakla paleti değiştir ve açık avuçla bitir.
3. Kartı indir. İki farklı çiçeği koleksiyondan seçip 3D buketi döndür. Telemetri panelinde güven skoru ve gecikmeyi göster.
