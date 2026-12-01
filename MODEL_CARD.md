# Büyülü Orman hareket modeli

Bu proje için sıfırdan eğitilen Random Forest, 21 MediaPipe el noktasından beş stüdyo sınıfını tahmin eder. Ham koordinatlara parmak doğruluğu, parmak ucu aralığı ve avuca göre yön özellikleri eklenir. Paket 96 ağaç, özellik dönüşümü ve doğrulamada seçilen %60,00 güven eşiğini içerir.

## Veri ve değerlendirme

[HaGRID (Kapitanov ve diğerleri, WACV 2024)](https://arxiv.org/abs/2206.08219) verisinin [Christian Mills tarafından yayımlanan 384p alt kümesi](https://huggingface.co/datasets/cj-mills/hagrid-sample-30k-384p/tree/40b00da827c57b98efb5bc73f5abf49307c713d4) kullanıldı. Orijinal veri ve atıf koşulları [HaGRID deposunda](https://github.com/hukenovs/hagrid) ve [HaGRID lisansında](https://github.com/hukenovs/hagrid/blob/master/license/en_us.pdf) yer alıyor. Alt kümeden 3.470 etiketli kare seçildi ve aynı canlı el algılayıcısıyla 3.138 kullanılabilir tek el örneği çıkarıldı. Arşiv fotoğrafları ve katılımcı kimlikleri yayıma eklenmedi.

HaGRID etiket eşlemesi: `one` → `FILIZLEN`, `peace` → `TAC_YAPRAK`, `like` → `RENK_ISILTI`, `palm` → `TAMAMLA`. `fist`, `ok`, `call`, `dislike`, `three` ve `two_up` nötr `BEKLEME` sınıfına alındı. Boş kadrajı temsil eden 100 sıfır vektör yalnızca eğitim kümesine eklendi.

Her kişi tek bir kümede kalacak şekilde `StratifiedGroupKFold` ve `random_state=42` kullanıldı.

| Küme | Gerçek fotoğraf | Kişi |
| --- | ---: | ---: |
| Eğitim | 1869 | 1139 |
| Doğrulama | 629 | 385 |
| Test | 640 | 388 |

**Test doğruluğu %97,50**, **macro F1 0.977**. Nötr test kareleri eşik uygulandıktan sonra komut olarak sınıflandırılmadı. Tarayıcı en az %80 güvenli üç ardışık tahmini en az 180 ms’ye yayıldığında kabul eder. Diğer tahminlerde son beş karenin dördü aranır. Komutlar arasında üç nötr kare beklenir.

| Hareket | Test örneği | Doğru yakalama |
| --- | ---: | ---: |
| FILIZLEN | 105 | %96,19 |
| TAC_YAPRAK | 117 | %93,16 |
| RENK_ISILTI | 103 | %97,09 |
| TAMAMLA | 129 | %99,22 |
| BEKLEME | 186 | %100,00 |

Bu sonuçlar algılayıcının tek el bulduğu durağan HaGRID fotoğraflarına aittir. Sınıf kamerasındaki doğruluk, ışık, açı, el boyutu ve hareketin tutuluşuyla değişebilir. Bir denemede tek el kullan, V işaretinde iki parmağını belirgin aç, kapalı yumrukla veya elini kadrajdan çıkararak hareketler arasında bekle.

[Ayrıntılı ölçümler](models/hagrid_metrics.json) · [Karışıklık matrisi](models/hagrid_confusion_matrix.csv)

## Modeli yeniden üret

Proje bağımlılıklarını kurduktan sonra aynı Python ortamında aşağıdaki komutları çalıştır. İlk çalıştırma veri arşivinden seçili byte aralıklarını okur ve yerel `data/` klasörüne yalnızca özellik çıkarım önbelleği yazar.

```text
python -m pip install remotezip==0.12.6
python -m forest.prepare
python -m forest.train_hagrid
```

Yayıma eklenen `models/gesture_model.joblib` SHA-256 değeri `aeed8e85afa719095f2a524f461503b4d6df0cdc99d7f3c33e1d9430e26f3fbb`.
