# Faz 3a · Canlı Groq denemeleri

7 Aralık 2026. İki başarılı denemede `qwen/qwen3.8-27b` kullanıldı. Girdiler sentetik piknik fotoğrafı ve kurmaca piknik kaydıydı.

| Deneme | Kontrol edilen sonuç | Girdi | Çıktı | Toplam token |
|---|---|---:|---:|---:|
| What if | Türkçe başlık ve üç cümlelik kurgu. Fotoğraftaki kırmızı termos ve örtü olayların parçası. | 899 | 177 | 1.076 |
| Ezeli Asistanı | Tarçınlı elma çayı. Kaynak kimliği `deneme-piknik`, adresi `https://ezeli.example/m/deneme-piknik`. | 234 | 80 | 314 |

WebP ile yapılan bir denemede model termosa kutu dedi. Yukarıdaki fotoğraf ölçümü, özgün sentetik JPEG ve What if sunucu komutuyla yapılan tekrar çağrısına ait. Fotoğrafın boyutu, komut ve verilen alıntıların uzunluğu sonraki ölçümleri etkileyebilir. Groq’un [görsel kullanım belgesi](https://console.groq.com/docs/vision) fotoğraf başına 2.048 girdi tokenı bildiriyor. Tablodaki değerler ise bu çağrılarda API’nin döndürdüğü `usage` alanından alındı.

## Kota ve grup tahmini

Canlı yanıtların kota başlıkları 1.000 istek/gün ve 8.000 token/dakika gösterdi. Bu değerler Groq’un yayımladığı [ücretsiz plan tablosuyla](https://console.groq.com/docs/rate-limits) eşleşti. Dakikada 30 istek ve günde 200.000 token da aynı tabloda yer alıyor.

10 kişi günde ikişer hikâye ve beşer arşiv sorusu kullanırsa 70 istek ve bu örneklerle yaklaşık **37.220 token/gün** beklenir. Bu, yayımlanan günlük token kotasının yaklaşık %19’u. Daha uzun alıntılar içeren asistan çağrıları bu tek anılı örnekten daha fazla token kullanabilir.

## Veri kullanımı

Groq, çıkarım girdilerini ve çıktılarını varsayılan olarak saklamadığını, servis sorunlarını veya kötüye kullanımı incelemek için gerektiğinde 30 güne kadar tutabildiğini bildiriyor. 7 Aralık 2026’da Groq organizasyonunda **Inference APIs ZDR** etkinleştirildi ve sayfa yenilendikten sonra açık olduğu doğrulandı. Bu ayar, çıkarım girdilerinin ve çıktılarının bu amaçlarla saklanmasını kapatır. Groq kullanım metaverilerini tutmaya devam eder. [Groq veri kullanımı](https://console.groq.com/docs/your-data) · [Data Controls](https://console.groq.com/settings/data-controls)

## What if görsel doğrulaması

What if artık hikâyenin kullandığı ayrıntıyı aynı fotoğrafla ikinci bir Groq çağrısında kontrol ediyor. Bu çağrı Türkçenin anlaşılır olmasına ve varsa kullanıcının varsayımına uyuma da bakıyor. Canlı testte varsayımlı piknik hikâyesi 2.144, varsayımsız kutlama hikâyesi 2.151 token kullandı. 20 hikâye ve 50 tek anılı asistan sorusu için güncel tahmin **90 istek ve yaklaşık 58.600 token/gün**. Yukarıdaki ilk ölçüm tek çağrılı deneme düzenine ait.
