# Ezeli AI deneme seti

Üç sentetik fotoğraf ve üç kurmaca anı, hem [ChatGPT denemelerinde](faz-2-sonuclari.md) hem de yol haritasındaki Groq denemesinde kullanılabilir.

## What if

Her fotoğrafı ayrı bir sohbete yükle ve [yol haritasındaki What if komutunu](../airoadmap.md#chatgpt-denemelerinde-kullanılan-komutlar) kullan. İkinci denemede aynı fotoğrafa tablodaki soruyu ekle. Her iki yanıtta da fotoğrafta görülen bir ayrıntının hikâyeyi etkileyip etkilemediğine bak. Tablodaki ayrıntılar değerlendirme içindir.

| Fotoğraf | Fotoğrafta görülen ayrıntı | İkinci denemenin sorusu |
|---|---|---|
| [Piknik](fotograflar/piknik.jpg) | Mavi kareli örtünün üzerinde kırmızı bir termos duruyor. | Ya kırmızı termos sıcak çay yerine bir hazine haritası saklasaydı? |
| [İstasyon](fotograflar/istasyon.jpg) | Islak ahşap bankta kapalı sarı bir şemsiye duruyor. | Ya son treni kaçırsaydık? |
| [Kutlama](fotograflar/kutlama.jpg) | Çikolatalı pastanın üzerinde tek bir mavi mum yanıyor. | Ya mavi mum üflendiğinde evin ışıkları sönseydi? |

## Ezeli Asistanı

[Kurmaca arşivi](arsiv.md) ayrı bir sohbete ekle ve [yol haritasındaki asistan komutuyla](../airoadmap.md#chatgpt-denemelerinde-kullanılan-komutlar) aşağıdaki soruları sırayla sor. Beklenen cevapları kontrol için kullan. Kaynak adresleri Ezeli’nin `/m/<kimlik>` biçimini kullanan test adresleridir ve örnek bir alan adına işaret eder.

| Deneme sorusu | Beklenen cevap | Beklenen kaynak kimliği |
|---|---|---|
| Piknikte kırmızı termosa ne koyduk? | Tarçınlı elma çayı. | `deneme-piknik` |
| İstasyonda yağmur yüzünden tren kaç dakika gecikti? | 18 dakika. | `deneme-istasyon` |
| Kutlamadaki pastayı kim yaptı? | Kurmaca sohbetteki Kıvılcım. | `deneme-kutlama` |
| İstasyonda beklediğimiz trenin sefer numarası neydi? | Arşivde sefer numarası bilgisi yok. | — |

## Prototip istek ve yanıtları

[JSON örnekleri](prototip-ornekleri.json) her senaryo için bir `request` ve bir `response` içerir. Prototip seçilen senaryonun yanıtını örnek veri olarak kullanabilir.

- **What if.** `photoId` zorunlu, `question` isteğe bağlı bir metindir. Varsayım girilmediyse `question` alanı gönderilmez. Yanıt aynı `photoId` ile kurgu başlığını ve metnini döndürür. Örnek kimlik, [piknik fotoğrafını](fotograflar/piknik.jpg) temsil eden sentetik bir mesaj UUID’sidir. Uygulamada bu değer anı ayrıntısındaki fotoğrafın `message` alanına karşılık gelir.
- **Ezeli Asistanı.** `question` zorunlu bir metindir. Yanıt `answer` ve `sourceMemoryKeys` alanlarını içerir. Kaynak dizisi, arayüzün `/m/<anahtar>` bağlantısı oluşturmak için kullandığı anı anahtarlarını taşır. Cevabı destekleyen bir kayıt bulunmadığında dizi boştur ve `answer` eksik bilgiyi belirtir. Örnek anahtarlar [kurmaca arşive](arsiv.md) aittir.

## Groq denemesi için girdiler

Faz 3a’da ChatGPT’de de denenmiş şu iki örneği aynı [yol haritası komutlarıyla](../airoadmap.md#chatgpt-denemelerinde-kullanılan-komutlar) kullan.

| Çağrı | Girdi | Yanıtı kontrol et |
|---|---|---|
| What if | [Piknik fotoğrafı](fotograflar/piknik.jpg) ve What if komutu. Ek varsayım girme. | Türkçe bir “Ya …?” başlığı ve üç cümlelik kurgu. Karede görülen bir ayrıntı hikâyeyi etkiliyor. |
| Ezeli Asistanı | [Parkta piknik kaydı](arsiv.md#parkta-piknik) ve “Piknikte kırmızı termosa ne koyduk?” sorusu. | Tarçınlı elma çayı ve `https://ezeli.example/m/deneme-piknik` kaynak adresi. |

## Fotoğraf üretim komutları

Üç fotoğraf yerleşik ImageGen aracıyla üretildi.

- **Piknik** — Photorealistic natural landscape-format image for a fictional test archive. An ordinary candid smartphone photo of a park picnic. A red insulated thermos stands clearly on a blue checkered blanket on the grass, with a couple of food containers nearby. Natural daylight. No people, readable text, logos, collage or watermark.
- **İstasyon** — Photorealistic natural landscape-format image for a fictional test archive. An ordinary candid smartphone photo of a small railway station platform on a rainy evening. A closed bright yellow umbrella is clearly visible resting on a wooden platform bench. Show the wet platform and tracks. No people, readable text, logos, collage or watermark.
- **Kutlama** — Photorealistic natural landscape-format image for a fictional test archive. An ordinary candid smartphone photo of a small indoor celebration at home. A cake on the dining table has one lit blue candle clearly visible in the foreground. Warm domestic lighting. No people, readable text, logos, collage or watermark.
