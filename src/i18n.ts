const en = {
  privateTitle: 'Ezeli is private',
  quoteGame: 'Who said it?',
  quoteContinue: 'Continue',
  quoteScore: (score: string) => `Correct guesses: ${score}`,
  quoteUnavailable: 'This game is no longer available.',
  quoteReveal: (author: string) => `${author} wrote this.`,
  quoteGuess: (guess: string) => `You guessed ${guess}.`,
  quoteOpenMemory: 'Open memory',
  privateBody: 'This place is only for our friends. Ask an owner for your personal link.',
  privateMemoryBody: 'Open your personal link first. After that, this address will work.',
  badLinkTitle: 'This link does not work',
  badLinkBody: 'It has been replaced or it is not complete. Ask an owner for a new personal link.',
  failedTitle: 'Could not load',
  failedBody: 'Something went wrong. Check your connection and try again.',
  retry: 'Try again',
  loading: 'Loading',
  menu: 'Menu',
  places: 'Pages',
  close: 'Close',
  signedInAs: 'Signed in as',
  owner: 'Owner',
  signOut: 'Sign out on this device',
  language: 'Language',
  saveFailed: 'Could not save. Try again.',
  emptyTitle: 'No memories yet',
  emptyBody: 'They will show up here once the owners load the chats.',
  sentBy: (names: string) => `Sent by ${names}`,
  photoBy: (name: string) => `Photo sent by ${name}`,
  photoGone: 'Photo could not load',
  photoCount: (n: string) => (n === '1' ? '1 photo' : `${n} photos`),
  commentCount: (n: string) => (n === '1' ? '1 comment' : `${n} comments`),
  allMemories: 'All memories',
  otherYears: 'Other years',
  conversation: 'Conversation',
  olderMemory: 'Older memory',
  newerMemory: 'Newer memory',
  moveBetween: 'Move between memories',
  play: 'Play',
  older: 'Older',
  newer: 'Newer',
  timeline: 'Timeline',
  timelineBars: 'Memories over time',
  timelineLevel: 'Timeline level',
  allYears: 'All years',
  memoryCount: (n: string) => (n === '1' ? '1 memory' : `${n} memories`),
  ofTotal: (all: string) => `of ${all}`,
  everyone: 'Everyone',
  keep: 'Keep',
  kept: 'Kept',
  keptScope: 'Kept',
  keepFailed: 'Could not save your keep. Try again.',
  keptOf: (n: string, all: string) => `${n} kept of ${all} ${all === '1' ? 'memory' : 'memories'}`,
  nothingKeptTitle: 'Nothing kept yet',
  keepHow: 'The Keep button under the conversation keeps a memory.',
  scope: 'Whose memories',
  inMemories: (n: string, all: string) => `In ${n} of ${all} ${all === '1' ? 'memory' : 'memories'}`,
  sinceMonth: (month: string) => ` since ${month}`,
  nowShowing: (date: string) => `Now showing ${date}`,
  relatedMemories: 'Related memories',
  relatedSameChat: 'Same chat, within 24 hours',
  relatedSamePlace: 'Same recorded place',
  relatedNearbyPhotos: 'Photos taken nearby',
  memoryMissingTitle: 'This memory is not here',
  memoryMissingBody: 'The address may be wrong, or the memory is not there any more.',
  photo: 'Photo',
  photos: 'Photos',
  previousPhoto: 'Previous photo',
  nextPhoto: 'Next photo',
  openPhoto: (n: string) => `Open photo ${n}`,
  earlierMessages: (n: string) => (n === '1' ? 'Show 1 earlier message' : `Show ${n} earlier messages`),
  laterMessages: (n: string) => (n === '1' ? 'Show 1 later message' : `Show ${n} later messages`),
  video: 'Video',
  voice: 'Voice message',
  document: 'Document',
  gif: 'GIF',
  comments: 'Comments',
  commentsApart: 'Written here in Ezeli, later. Not part of the old chat.',
  writeComment: 'Add your note',
  addComment: 'Add comment',
  deleteComment: 'Delete',
  deleteAsk: 'Delete this comment?',
  deleteYes: 'Yes, delete',
  deleteNo: 'Keep it',
  deleteFailed: 'Could not delete. Try again.',
  mediaNotInExport: 'Media (not in the export)',
  search: 'Search',
  searchLabel: 'Search the memories',
  searchHint: 'Type a word from the messages or comments, or a name. Words of one or two letters, and signs, are searched when you press Enter.',
  searchCut: 'Only the first 8 words were searched.',
  searching: 'Searching',
  nothingFound: 'Nothing found',
  nothingFoundBody: 'Try another word, or fewer words.',
  importPhotos: 'Import photos',
  importShort: 'Import',
  globe: 'Globe',
  globeMap: 'World map',
  globeEmpty: 'No located photos yet',
  globeCount: (n: string) => n === '1' ? '1 located photo' : `${n} located photos`,
  globeUnavailable: 'Could not load the globe',
  globeReset: 'Reset view',
  globeNext: 'Next location',
  globeKeys: 'Use the arrow keys to rotate the globe.',
  globeArea: (n: string) => n === '1' ? '1 photo in this area' : `${n} photos in this area`,
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  openLocatedPhoto: (name: string) => `Open photo sent by ${name}`,
  choosePhotos: 'Choose photos',
  takenAt: 'Date and time taken',
  photoPlace: 'Place',
  photoCaption: 'Comment',
  cancelPhoto: 'Cancel',
  savePhoto: 'Save photo',
  savingPhoto: 'Saving…',
  photoSaved: 'Photo saved.',
  photoFormat: 'This photo could not be read. Try a JPG, PNG or WebP file.',
  photosSent: (n: string) => (n === '1' ? '1 photo sent' : `${n} photos sent`),
  personMissingTitle: 'This person is not here',
  personMissingBody: 'The address may be wrong, or they are not in the group.',
}

export type Labels = typeof en

const tr: Labels = {
  privateTitle: 'Ezeli özel',
  quoteGame: 'Kim söyledi?',
  quoteContinue: 'Devam et',
  quoteScore: (score: string) => `Doğru tahmin: ${score}`,
  quoteUnavailable: 'Bu oyun artık mevcut değil.',
  quoteReveal: (author: string) => `Bunu ${author} yazdı.`,
  quoteGuess: (guess: string) => `Tahminin: ${guess}.`,
  quoteOpenMemory: 'Anıyı aç',
  privateBody: 'Burası sadece arkadaşlarımız için. Kişisel bağlantın için sahiplerden birine yaz.',
  privateMemoryBody: 'Önce kişisel bağlantını aç. Ondan sonra bu adres çalışacak.',
  badLinkTitle: 'Bu bağlantı çalışmıyor',
  badLinkBody: 'Yenilenmiş ya da eksik olabilir. Sahiplerden yeni bir kişisel bağlantı iste.',
  failedTitle: 'Yüklenemedi',
  failedBody: 'Bir şeyler ters gitti. Bağlantını kontrol edip tekrar dene.',
  retry: 'Tekrar dene',
  loading: 'Yükleniyor',
  menu: 'Menü',
  places: 'Sayfalar',
  close: 'Kapat',
  signedInAs: 'Giriş yapan',
  owner: 'Sahip',
  signOut: 'Bu cihazdan çık',
  language: 'Dil',
  saveFailed: 'Kaydedilemedi. Tekrar dene.',
  emptyTitle: 'Henüz anı yok',
  emptyBody: 'Sahipler sohbetleri yükleyince burada görünecek.',
  sentBy: (names: string) => `${names} gönderdi`,
  photoBy: (name: string) => `${name} gönderdi`,
  photoGone: 'Fotoğraf yüklenemedi',
  photoCount: (n: string) => `${n} fotoğraf`,
  commentCount: (n: string) => `${n} yorum`,
  allMemories: 'Tüm anılar',
  otherYears: 'Diğer yıllar',
  conversation: 'Konuşma',
  olderMemory: 'Daha eski anı',
  newerMemory: 'Daha yeni anı',
  moveBetween: 'Anılar arasında gez',
  play: 'Oynat',
  older: 'Eski',
  newer: 'Yeni',
  timeline: 'Zaman çizgisi',
  timelineBars: 'Zamana göre anılar',
  timelineLevel: 'Zaman çizgisi düzeyi',
  allYears: 'Tüm yıllar',
  memoryCount: (n: string) => `${n} anı`,
  ofTotal: (all: string) => `/ ${all}`,
  everyone: 'Herkes',
  keep: 'Sakla',
  kept: 'Saklandı',
  keptScope: 'Saklananlar',
  keepFailed: 'Saklama kaydedilemedi. Tekrar dene.',
  keptOf: (n: string, all: string) => `${all} anıdan ${n} tanesi saklandı`,
  nothingKeptTitle: 'Henüz saklanan anı yok',
  keepHow: 'Konuşmanın altındaki Sakla düğmesi bir anıyı saklar.',
  scope: 'Kimin anıları',
  inMemories: (n: string, all: string) => `${all} anıdan ${n} tanesinde`,
  sinceMonth: (month: string) => `, ${month} tarihinden beri`,
  nowShowing: (date: string) => `Gösterilen anı: ${date}`,
  relatedMemories: 'Bağlantılı anılar',
  relatedSameChat: 'Aynı sohbet, 24 saat içinde',
  relatedSamePlace: 'Kayıtlı yer aynı',
  relatedNearbyPhotos: 'Fotoğraflar yakın konumlarda çekilmiş',
  memoryMissingTitle: 'Bu anı burada yok',
  memoryMissingBody: 'Adres yanlış olabilir ya da anı artık yerinde değil.',
  photo: 'Fotoğraf',
  photos: 'Fotoğraflar',
  previousPhoto: 'Önceki fotoğraf',
  nextPhoto: 'Sonraki fotoğraf',
  openPhoto: (n: string) => `${n}. fotoğrafı aç`,
  earlierMessages: (n: string) => `${n} önceki mesajı göster`,
  laterMessages: (n: string) => `${n} sonraki mesajı göster`,
  video: 'Video',
  voice: 'Sesli mesaj',
  document: 'Belge',
  gif: 'GIF',
  comments: 'Yorumlar',
  commentsApart: "Ezeli'de sonradan yazıldı. Eski sohbetin parçası değil.",
  writeComment: 'Notunu ekle',
  addComment: 'Yorum ekle',
  deleteComment: 'Sil',
  deleteAsk: 'Bu yorum silinsin mi?',
  deleteYes: 'Evet, sil',
  deleteNo: 'Vazgeç',
  deleteFailed: 'Silinemedi. Tekrar dene.',
  mediaNotInExport: 'Medya (dışa aktarımda yok)',
  search: 'Ara',
  searchLabel: 'Anılarda ara',
  searchHint: "Mesajlardan ya da yorumlardan bir kelime, ya da bir isim yaz. Bir ya da iki harfli kelimeler ve işaretler Enter'a basınca aranır.",
  searchCut: 'Yalnızca ilk 8 kelime arandı.',
  searching: 'Aranıyor',
  nothingFound: 'Hiçbir şey bulunamadı',
  nothingFoundBody: 'Başka bir kelime dene, ya da daha az kelime.',
  importPhotos: 'Fotoğraf aktar',
  importShort: 'Aktar',
  globe: 'Küre',
  globeMap: 'Dünya haritası',
  globeEmpty: 'Henüz konumu bilinen fotoğraf yok',
  globeCount: (n: string) => `Konumu bilinen ${n} fotoğraf`,
  globeUnavailable: 'Küre yüklenemedi',
  globeReset: 'Görünümü sıfırla',
  globeNext: 'Sonraki konum',
  globeKeys: 'Küreyi döndürmek için ok tuşlarını kullan.',
  globeArea: (n: string) => `Bu bölgede ${n} fotoğraf`,
  zoomIn: 'Yakınlaştır',
  zoomOut: 'Uzaklaştır',
  openLocatedPhoto: (name: string) => `${name} tarafından gönderilen fotoğrafı aç`,
  choosePhotos: 'Fotoğraf seç',
  takenAt: 'Çekildiği tarih ve saat',
  photoPlace: 'Yer',
  photoCaption: 'Yorum',
  cancelPhoto: 'Vazgeç',
  savePhoto: 'Fotoğrafı kaydet',
  savingPhoto: 'Kaydediliyor…',
  photoSaved: 'Fotoğraf kaydedildi.',
  photoFormat: 'Bu fotoğraf okunamadı. JPG, PNG veya WebP dosyası dene.',
  photosSent: (n: string) => `${n} fotoğraf gönderdi`,
  personMissingTitle: 'Bu kişi burada yok',
  personMissingBody: 'Adres yanlış olabilir ya da bu kişi grupta değil.',
}

export type Language = 'tr' | 'en'
export const labels: Record<Language, Labels> = { en, tr }

export function browserLanguage(): Language {
  return navigator.language.toLowerCase().startsWith('tr') ? 'tr' : 'en'
}

// The language of the screen, and its labels. Both are live bindings: setLanguage changes them and
// tells the subscribers, App re-renders, and everything below it reads the new `t` and `language`.
// A screen just imports `t` and `language`; a new label is a key in `en` and in `tr`.
export let language: Language = browserLanguage()
export let t: Labels = labels[language]

const listeners = new Set<() => void>()
export function setLanguage(next: Language) {
  if (next === language) return
  language = next
  t = labels[next]
  listeners.forEach((listener) => listener())
}
export function subscribeLanguage(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const getLanguage = () => language

// Use the chat's time zone so the displayed day stays the same wherever the reader is.
export function formatDate(lang: Language, moment: string | number | Date, zone: string): string {
  const options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: zone }
  return new Intl.DateTimeFormat(lang, options).format(new Date(moment))
}

export function formatDateTime(lang: Language, moment: string | number | Date, zone?: string, timeStyle: 'short' | 'long' = 'short'): string {
  return new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle, timeZone: zone }).format(new Date(moment))
}

// "Karpuz, Limon and Fıstık" / "Karpuz, Limon ve Fıstık", in parts: the names are the chats' own
// words (marked Turkish by the screen), the commas and the "and" are the labels'.
export function formatNameParts(lang: Language, names: string[]): { text: string; name: boolean }[] {
  return new Intl.ListFormat(lang, { style: 'long', type: 'conjunction' }).formatToParts(names).map((part) => ({ text: part.value, name: part.type === 'element' }))
}

export const formatCount = (lang: Language, n: number) => new Intl.NumberFormat(lang).format(n)

// "July" / "Temmuz" for a month key such as 2023-07, with no year.
export const monthName = (lang: Language, month: string) => new Intl.DateTimeFormat(lang, { month: 'long', timeZone: 'UTC' }).format(new Date(`${month}-15T12:00:00Z`))

// "July 2023" / "Temmuz 2023" for a month key such as 2023-07; the short form is "Jul" / "Tem".
export function formatMonth(lang: Language, month: string, short = false): string {
  const options: Intl.DateTimeFormatOptions = short ? { month: 'short' } : { month: 'long', year: 'numeric' }
  return new Intl.DateTimeFormat(lang, { ...options, timeZone: 'UTC' }).format(new Date(`${month}-15T12:00:00Z`))
}
