// Настройки сайта, общие для всех языков. После правки — node build.mjs
export default {
  phoneDisplay: "+66 81 730 6020",
  phoneLocal: "081 730 6020",
  phoneE164: "66817306020", // для tel: и wa.me — без плюса и без нуля после кода страны
  telegram: "https://t.me/+66817306020",
  line: "", // ссылка вида https://line.me/ti/p/~ID; пока пусто — кнопка LINE показывает номер
  instagram: "https://www.instagram.com/bst.phuket",
  facebook: "https://www.facebook.com/bst.ads.th",
  youtube: "https://www.youtube.com/@bstcreativeadvertising",
  tiktok: "", // пусто — значок скрыт
  // Карта района Чалонг без метки: точного адреса для сайта пока нет
  mapEmbed: "https://www.openstreetmap.org/export/embed.html?bbox=98.305%2C7.822%2C98.372%2C7.872&layer=mapnik",
  mapLink: "", // ссылка на точку BST в Google Maps; пусто — ссылка скрыта
  metaPixelId: "", // пусто — пиксель Meta не загружается
  ga4Id: "G-Q0PY91Y8R1", // Google Analytics 4, ресурс BST Phuket; пусто: счётчик не загружается
  clarityId: "zxvuj96xhu", // Microsoft Clarity: записи визитов и тепловые карты
  googleVerify: "googlea2a7fad05c45a1ca.html", // файл подтверждения Google Search Console
  assistUrl: "", // адрес сервера с нейросетью для помощника-бота; пусто — бот отвечает по готовым ответам
  noindex: false, // true — сайт закрыт от поисковиков (так было, пока это был показ заказчику)
  domain: "bst-ads.com", // свой домен: сборка кладёт его в docs/CNAME, по нему GitHub показывает сайт; пусто — адрес a1exxx.github.io
  baseUrl: "https://bst-ads.com/"
};
