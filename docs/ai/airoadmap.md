# airoadmap

Ezeli’nin AI bölümü için hazırlık ve yazılım planı. Prototip tasarlanırken iki AI özelliği de arayüzden bağımsız geliştirilebilir.

ChatGPT’yi geliştirme ve elle deneme aşamasında kullanıyoruz. Ezeli’de What if ve asistan için Groq’un ücretsiz planındaki Qwen 3.8 27B modelini (`qwen/qwen3.8-27b`) kullanacağız.

**What if** seçilen fotoğraftaki görünür bir ayrıntıdan kısa bir alternatif hikâye üretir. Tek fotoğraf yeterlidir. Kullanıcı isterse hikâyeye yön veren bir “Ya … olsaydı?” sorusu ekleyebilir.

**Ezeli Asistanı** için ilk hedef, arşiv hakkında bir soruya kullanıcının açabildiği anılardan yanıt vermek ve ilgili anıya bağlantı sunmaktır.

## Grubun paylaşacağı ücretsiz kota

| Süre | İstek sınırı | Token sınırı |
|---|---:|---:|
| Dakikada | 30 | 8.000 (girdide 7.000) |
| Günde | 1.000 | 200.000 |

Bu sınırlar Groq organizasyonu düzeyinde uygulanır. İki özellik ve tüm arkadaşlar aynı modelin kotasını paylaşır. Herhangi bir sınır dolduğunda API 429 yanıtı verir. Ezeli bu durumda bekleme süresini gösterir ve arşiv kullanılabilir kalır. [Groq kota tablosu](https://console.groq.com/docs/rate-limits)

What if hikâye başına tek Groq çağrısı kullanıyor. 11 Aralık 2026’da gerçek sohbet fotoğraflarıyla yapılan ölçümde Groq’un ret mesajı bu model için dakikada 7.000 girdi tokenı sınırı bildirdi. Groq her fotoğraflı çağrıyı, fotoğrafın gerçek boyutu ne olursa olsun (1.004–2.093 token), bu sınırda yaklaşık 2.300 token saydı. Bu, bütün grup için dakikada üç fotoğraflı çağrı, yani en çok üç hikâye demek. Faz 3a’daki tek anılı asistan çağrısı 314 token kullandı. 10 kişinin her biri günde iki hikâye üretip beş soru sorarsa 70 istek yapılır. Fotoğraflı çağrılar günlük kotada da 2.300 token sayılırsa bu yaklaşık 61.700 token, yani günlük token kotasının %31’i eder. [11 Aralık ölçümü](ai-deneme-seti/faz-3a-sonuclari.md#gerçek-fotoğraflarla-ölçüm-ve-tek-çağrı)

## Takip listesi

Süreler, Ezeli’nin koduna aşina tek geliştirici için yaklaşık iş günüdür. Zorluk ölçeğinde 1 kolay, 5 çok zordur. Her kutuyu son sütundaki sonucu gördüğünde işaretle.

| Durum | İş | Ön koşul | Süre · Zorluk | Bitiş ölçütü |
|---|---|---|---|---|
| ☑ 1 | [Deneme seti hazır.](ai-deneme-seti/README.md) Piknik, istasyon ve kutlama için üç sentetik fotoğraf ve üç kurmaca anı var. Faz 3a için kullanılacak fotoğraf ve arşiv sorusu da seçildi. | Hemen | ½ gün · 1/5 | Her fotoğraf için görünür bir ayrıntı, her anı için cevabı bilinen bir soru yazılı. |
| ☑ 2 | [ChatGPT denemeleri tamamlandı.](ai-deneme-seti/faz-2-sonuclari.md) Her fotoğraf önce tek başına, sonra bir varsayımla kullanıldı. Asistana üç bilinen soru ve arşivde cevabı olmayan bir soru soruldu. | 1 | ½–1 gün · 2/5 | Altı hikâyenin her biri kendi fotoğrafına uyuyor. Asistan bilinen üç soruyu doğru kaynağa bağlıyor ve eksik bilgiyi açıkça söylüyor. |
| ☑ 3 | [Prototip için örnek istek ve yanıtlar hazır.](ai-deneme-seti/README.md#prototip-istek-ve-yanıtları) What if isteği fotoğraf kimliği ve isteğe bağlı soru alır. Asistan isteği soru alır. | 1 | ½ gün · 2/5 | Prototipte kullanılabilecek birer örnek yanıt hazır. Biri kurgu metni ve fotoğraf kimliği, diğeri cevap ve kaynak anı kimliklerini içeriyor. |
| ☑ 3a | [Canlı Groq denemeleri ve ölçümler kaydedildi.](ai-deneme-seti/faz-3a-sonuclari.md) Sentetik fotoğraf ve kurmaca anıyla iki başarılı çağrı yapıldı. API kota başlıkları ücretsiz plan tablosuyla eşleşti ve yayımlanan veri kullanım koşulları incelendi. | 2 | ½–1 gün · 2/5 | İki deneme de ücretsiz planda sonuç veriyor. Her çağrının token tüketimi kaydedildi ve grup tahmini ölçüme göre güncellendi. |
| ☑ 4 | [What if sunucu işlevi](../../README.md#run-what-if-from-the-terminal) yerel Supabase ve canlı Groq ile doğrulandı. Sentetik piknik fotoğrafıyla hem tek başına hem varsayımla Türkçe hikâye alındı. Geçersiz ve iptal edilmiş oturumlar `401`, gizlenmiş fotoğraf `404` döndürdü. | 3, 3a | 1–2 gün · 3/5 | Arayüz olmadan yalnızca fotoğraf kimliğiyle hikâye alınabiliyor. Gizlenmiş fotoğraf veya geçersiz oturum kullanıldığında model çağrısı yapılmıyor. |
| ☑ 5 | [Arşiv asistanı](../../README.md#ask-the-archive-from-the-terminal) Ezeli aramasına bağlandı. Görülebilen alıntılar Groq’a gönderiliyor, kaynak kimlikleri ve alıntı erişimi yanıt verilmeden önce doğrulanıyor. Yerel Supabase ve canlı Groq’la kaynak, gizleme ve eşleşme bulunmaması kontrolleri geçti. | 2, 3 ve 4’teki oturum kontrolü | 2–3 gün · 4/5 | Kaynak bağlantısı doğru anıyı açıyor. Gizlenen anı yanıttan ve kaynaklardan çıkıyor. Eşleşme bulunmadığında asistan bunu belirtiyor. |
| ☑ 6 | What if, Anı ekranındaki seçili fotoğrafa, Ezeli Asistanı ise Ara ekranına bağlandı. Telefon boyutlu tarayıcıda canlı Groq hikâyesi ve kaynak bağlantısı, taklit edilen `429` ile bekleme mesajı ve arşiv gezinmesi doğrulandı. | 4, 5 ve mobil taslak | 1–2 gün · 3/5 | Telefondan fotoğraf seçip hikâye alabiliyorsun. Arşiv sorusundan kaynak anıya geçebiliyorsun. 429 yanıtını taklit ettiğinde bekleme mesajı görünüyor ve anılar açılabiliyor. |
| ☐ 7 | Yayın öncesi pilot sürüyor. What if, kota düzeltmesinden sonra İngilizce varsayımla gerçek telefonda doğrulandı. Arşiv asistanının kaynak bağlantısı telefon boyutlu tarayıcıda geçti. | 6 | Pilot süresine göre | Küçük grup gerçek telefonlarda iki akışı dener. Kaynak anının açılması, kota sırasında gezinme ve yayın kararı kaydedilir. |

**Faz 1–6 toplam tahmini:** 6–10 geliştirici günü. Prototipi bekleme süresi ayrıca hesaba katılır. En zor adım asistanın doğru anıyı bulması ve söylediği her şeyi o anıdaki kayıtla desteklemesidir.

## ChatGPT denemelerinde kullanılan komutlar

**What if denemesi.** Örnek fotoğrafı yükle ve şu metni gönder:

> Bu fotoğrafı Ezeli için bir “Ya … olsaydı?” hikâyesinin başlangıcı olarak kullan. Karede açıkça görülen bir ayrıntı seç. O ayrıntı farklı gelişseydi ne olabileceğini, “Ya … olsaydı?” diye başlayan bir başlık ve üç cümlelik Türkçe bir kurgu olarak yaz. Fotoğraftaki kişilerin kimliklerini tahmin etme.

Aynı fotoğrafla ikinci turda kendi varsayımını ekle. Örneğin bir istasyon fotoğrafı için “Ya son treni kaçırsaydık?” diye sor. İki çıktıda da kareye özgü bir ayrıntının hikâyeyi nasıl etkilediğine bak.

**Asistan denemesi.** Ayrı bir sohbete üç kurmaca anının kimliğini, bağlantısını ve kısa sohbetini ekle. Ardından şu komutu gönder:

> Ezeli arşiv asistanısın. Sorumu paylaştığım anılardaki kayıtlara dayanarak yanıtla. Yanıtın sonuna kullandığın anının bağlantısını ekle. Kayıtlar soruyu yanıtlamaya yetmiyorsa hangi bilginin eksik olduğunu söyle. Sorum şu: [deneme sorunu yaz].

**Groq API denemesi.** [Seçilen girdiler](ai-deneme-seti/README.md#groq-denemesi-için-girdiler) ve [ölçüm sonuçları](ai-deneme-seti/faz-3a-sonuclari.md) deneme setinde.
