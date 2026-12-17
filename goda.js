/**
 * 章节图片解码器 — 移植自 keiyoushi/extensions-source (baozimhorg/Dto.kt)
 *
 * /api/v2/chapter/getinfo 接口返回的图片列表是混淆后的字符串，而非普通数组。
 * 此解码器将该字符串还原为原始 JSON 图片数组。
 *
 * 解码流程：去除 "J7r" 前缀 / "nQ" 后缀 → 按 "kD" 和 "W4s" 标记拆分为 3 段
 * → 重新排序为 段3+段1+段2 → 每隔一个 7 字符块反转 → 将自定义字母表映射回
 * 标准 base64url → base64 解码 → UTF-8 JSON。
 */
const STD = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const CUSTOM = "_-9876543210abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DECODE_PREFIX = "J7r";
const DECODE_MARKER1 = "kD";
const DECODE_MARKER2 = "W4s";
const DECODE_SUFFIX = "nQ";
const DECODE_GROUP = 7;

const DECODE_TABLE = new Array(128).fill(-1);
for (let i = 0; i < CUSTOM.length; i++) {
  DECODE_TABLE[CUSTOM.charCodeAt(i)] = STD.charCodeAt(i);
}

function decodeChapterImages(input) {
  if (typeof input !== "string" || !input.startsWith(DECODE_PREFIX) || !input.endsWith(DECODE_SUFFIX)) {
    throw "未知的章节数据格式";
  }
  const body = input.substring(DECODE_PREFIX.length, input.length - DECODE_SUFFIX.length);
  const payloadLen = body.length - DECODE_MARKER1.length - DECODE_MARKER2.length;
  if (payloadLen <= 0) {
    throw "未知的章节数据格式";
  }

  const aLen = Math.floor(payloadLen / 3);
  const bLen = Math.floor((payloadLen - aLen) / 2);
  const cLen = payloadLen - aLen - bLen;

  const part1 = body.substring(0, bLen);
  const marker1 = body.substring(bLen, bLen + DECODE_MARKER1.length);
  const part2 = body.substring(bLen + DECODE_MARKER1.length, bLen + DECODE_MARKER1.length + cLen);
  const marker2 = body.substring(bLen + DECODE_MARKER1.length + cLen, bLen + DECODE_MARKER1.length + cLen + DECODE_MARKER2.length);
  const part3 = body.substring(bLen + DECODE_MARKER1.length + cLen + DECODE_MARKER2.length);

  if (marker1 !== DECODE_MARKER1 || marker2 !== DECODE_MARKER2 || part3.length !== aLen) {
    throw "未知的章节数据格式";
  }

  const reordered = part3 + part1 + part2;

  let unzigzagged = "";
  for (let i = 0, block = 0; i < reordered.length; i += DECODE_GROUP, block++) {
    const chunk = reordered.substring(i, Math.min(i + DECODE_GROUP, reordered.length));
    unzigzagged += (block % 2 === 1) ? chunk.split("").reverse().join("") : chunk;
  }

  let standard = "";
  for (let i = 0; i < unzigzagged.length; i++) {
    const code = unzigzagged.charCodeAt(i);
    const mapped = code < DECODE_TABLE.length ? DECODE_TABLE[code] : -1;
    if (mapped < 0) {
      throw "无效的章节数据字符";
    }
    standard += String.fromCharCode(mapped);
  }

  const standardBase64 = standard.replace(/-/g, "+").replace(/_/g, "/");
  const padded = standardBase64 + "=".repeat((4 - (standardBase64.length % 4)) % 4);
  const json = Convert.decodeUtf8(Convert.decodeBase64(padded));
  return JSON.parse(json);
}

/** @type {import('./_venera_.js')} */
class Goda extends ComicSource {
  name = "GoDa漫画"

  key = "goda"

  version = "1.2.2"

  minAppVersion = "1.4.0"

  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/goda.js"

  static mirrors = [
    "baozimh.org",
    "godamh.com",
    "m.baozimh.one",
    "bzmh.org",
    "g-mh.org",
    "m.g-mh.org",
  ]

  settings = {
    domains: {
      title: "域名",
      type: "select",
      options: Goda.mirrors.map((m) => ({ value: m, text: m })),
      default: "baozimh.org"
    },
    api: {
      title: "API域名",
      type: "input",
      default: "api-get-v3.mgsearcher.com"
    },
    image: {
      title: "图片域名",
      type: "input",
      default: "c-nd2-1.6wm.top"
    }
  }

  get baseUrl() {
    const domain = String(this.loadSetting("domains") || "baozimh.org").trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    return `https://${domain || "baozimh.org"}`;
  }

  get apiHost() {
    return String(this.loadSetting("api") || "api-get-v3.mgsearcher.com").trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  }

  get imageUrl() {
    const img = String(this.loadSetting("image") || "c-nd2-1.6wm.top").trim().replace(/\/+$/, "");
    return /^https?:\/\//i.test(img) ? img : `https://${img || "c-nd2-1.6wm.top"}`;
  }

  get headers() {
    return {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:144.0) Gecko/20100101 Firefox/144.0",
      "Referer": this.baseUrl + "/"
    };
  }

  resolveCover(src) {
    if (!src) return "";
    let val = String(src).trim();
    const urlMatch = /[?&]url=([^&]+)/.exec(val);
    if (urlMatch) {
      try {
        val = decodeURIComponent(urlMatch[1]);
      } catch (_) {}
    }
    if (val.startsWith("//")) return "https:" + val;
    if (val.startsWith("/")) return this.baseUrl + val;
    return val;
  }

  parseComics(doc) {
    const result = [];
    if (!doc) return result;
    for (const item of doc.querySelectorAll(".pb-2")) {
      const link = item.querySelector("a");
      const titleEl = item.querySelector("h3");
      const img = item.querySelector("img");
      const href = link && link.attributes ? link.attributes["href"] : "";
      const imgSrc = img && img.attributes ? (img.attributes["src"] || img.attributes["data-src"]) : "";
      if (href && titleEl) {
        result.push(new Comic({
          id: href,
          title: String(titleEl.text || "").trim(),
          cover: this.resolveCover(imgSrc)
        }));
      }
    }
    return result;
  }

  parseMaxPage(document, currentPage) {
    let maxPage = 0;
    try {
      const buttons = document.querySelectorAll("button.text-small");
      for (const btn of buttons) {
        const n = parseInt(String(btn.text || "").replace(/\s+/g, ""), 10);
        if (!isNaN(n) && n > maxPage) maxPage = n;
      }
    } catch (_) {}
    if (maxPage > 0) return maxPage;

    const hasNext = document.querySelector('a[aria-label="下一頁"] button') !== null
      || document.querySelector('a[aria-label="NEXT"] button') !== null;
    return hasNext ? currentPage + 1 : currentPage;
  }

  extractOwnText(el) {
    if (!el) return "";
    try {
      const nodes = el.nodes;
      if (Array.isArray(nodes) && nodes.length > 0) {
        const text = nodes
          .filter((n) => n.type === "text")
          .map((n) => String(n.text || ""))
          .join("")
          .trim();
        if (text) return text;
      }
    } catch (_) {}
    return String(el.text || "").trim().split("   ")[0].trim();
  }

  explore = [
    {
      title: this.name,
      type: "multiPartPage",
      load: async () => {
        const res = await Network.get(this.baseUrl, this.headers);
        if (res.status !== 200) {
          throw `Invalid status code: ${res.status}`;
        }
        const document = new HtmlDocument(res.body);
        try {
          const result = [{ title: "近期更新", comics: [], viewMore: { page: "category", attributes: { category: "近期更新", param: "/newss" } } }];
          const slider = document.querySelector(".pb-unit-md");
          if (slider) {
            for (const item of slider.querySelectorAll(".slicarda")) {
              const href = item.attributes ? item.attributes["href"] : "";
              const titleEl = item.querySelector("h3");
              const imgEl = item.querySelector("img");
              const imgSrc = imgEl && imgEl.attributes ? (imgEl.attributes["src"] || imgEl.attributes["data-src"]) : "";
              if (href && titleEl) {
                result[0].comics.push(new Comic({
                  id: href,
                  title: String(titleEl.text || "").trim(),
                  cover: this.resolveCover(imgSrc)
                }));
              }
            }
          }
          const cardlists = document.querySelectorAll(".cardlist");
          const hometitles = document.querySelectorAll(".hometitle");
          const count = Math.min(hometitles.length, cardlists.length);
          for (let i = 0; i < count; i++) {
            const h2 = hometitles[i].querySelector("h2");
            const sectionTitle = h2 ? String(h2.text || "").trim() : "";
            const param = hometitles[i].attributes ? hometitles[i].attributes["href"] : "";
            if (!sectionTitle) continue;
            result.push({
              title: sectionTitle,
              comics: this.parseComics(cardlists[i]),
              viewMore: param ? {
                page: "category",
                attributes: {
                  category: sectionTitle,
                  param: param
                },
              } : null
            });
          }
          return result.filter((part) => part.comics.length > 0);
        } finally {
          document.dispose();
        }
      }
    }
  ]

  category = {
    title: this.name,
    parts: [
      {
        name: "类型",
        type: "fixed",
        categories: [
          "全部",
          "人气推荐",
          "近期更新",
          "韩漫",
          "热门漫画",
          "国漫",
          "其他",
          "日漫",
          "欧美"
        ],
        itemType: "category",
        categoryParams: [
          "/manga",
          "/hots",
          "/newss",
          "/manga-genre/kr",
          "/manga-genre/hots",
          "/manga-genre/cn",
          "/manga-genre/qita",
          "/manga-genre/jp",
          "/manga-genre/ou-mei"
        ],
      },
      {
        name: "标签",
        type: "fixed",
        categories: [
          "复仇", "古风", "奇幻", "逆袭", "异能", "宅向", "穿越", "热血", "纯爱", "系统",
          "重生", "冒险", "灵异", "大女主", "剧情", "恋爱", "玄幻", "女神", "科幻", "魔幻",
          "推理", "猎奇", "治愈", "都市", "异形", "青春", "末日", "悬疑", "修仙", "战斗"
        ],
        itemType: "category",
        categoryParams: [
          "/manga-tag/fuchou", "/manga-tag/gufeng", "/manga-tag/qihuan", "/manga-tag/nixi",
          "/manga-tag/yineng", "/manga-tag/zhaixiang", "/manga-tag/chuanyue", "/manga-tag/rexue",
          "/manga-tag/chunai", "/manga-tag/xitong", "/manga-tag/zhongsheng", "/manga-tag/maoxian",
          "/manga-tag/lingyi", "/manga-tag/danvzhu", "/manga-tag/juqing", "/manga-tag/lianai",
          "/manga-tag/xuanhuan", "/manga-tag/nvshen", "/manga-tag/kehuan", "/manga-tag/mohuan",
          "/manga-tag/tuili", "/manga-tag/lieqi", "/manga-tag/zhiyu", "/manga-tag/doushi",
          "/manga-tag/yixing", "/manga-tag/qingchun", "/manga-tag/mori", "/manga-tag/xuanyi",
          "/manga-tag/xiuxian", "/manga-tag/zhandou"
        ],
      }
    ],
    enableRankingPage: false,
  }

  categoryComics = {
    load: async (category, params, options, page) => {
      const currentPage = Number(page || 1);
      const path = params || "/manga";
      const res = await Network.get(`${this.baseUrl}${path}/page/${currentPage}`, this.headers);
      if (res.status === 404) {
        throw "请将此漫画重新迁移到本图源";
      }
      if (res.status !== 200) {
        throw `Invalid status code: ${res.status}`;
      }
      const document = new HtmlDocument(res.body);
      try {
        return {
          comics: this.parseComics(document),
          maxPage: this.parseMaxPage(document, currentPage)
        };
      } finally {
        document.dispose();
      }
    }
  }

  search = {
    load: async (keyword, options, page) => {
      const currentPage = Number(page || 1);
      const res = await Network.get(`${this.baseUrl}/s/${encodeURIComponent(keyword)}?page=${currentPage}`, this.headers);
      if (res.status !== 200) {
        throw `Invalid status code: ${res.status}`;
      }
      const document = new HtmlDocument(res.body);
      try {
        return {
          comics: this.parseComics(document),
          maxPage: this.parseMaxPage(document, currentPage)
        };
      } finally {
        document.dispose();
      }
    },
    enableTagsSuggestions: false,
  }

  comic = {
    onThumbnailLoad: () => {
      return {
        headers: this.headers
      };
    },
    onImageLoad: () => {
      return {
        headers: this.headers
      };
    },
    loadInfo: async (id) => {
      const path = String(id || "").startsWith("/") ? id : `/manga/${id}`;
      const res = await Network.get(this.baseUrl + path, this.headers);
      if (res.status === 404) {
        throw "请将此漫画重新迁移到本图源";
      }
      if (res.status !== 200) {
        throw `Invalid status code: ${res.status}`;
      }
      const document = new HtmlDocument(res.body);

      let title = "";
      let cover = "";
      let description = "";
      const tags = { "作者": [], "类型": [], "标签": [], "状态": [] };
      let mangaId = null;
      const recommend = [];

      try {
        const titleEl = document.querySelector("h1.text-xl") || document.querySelector(".text-xl");
        title = this.extractOwnText(titleEl);
        if (titleEl) {
          const statusEl = titleEl.children[0];
          const statusText = statusEl ? String(statusEl.text || "").trim() : "";
          if (statusText) {
            tags["状态"].push(statusText);
          }
        }

        const coverEl = document.querySelector(".object-cover");
        const coverSrc = (coverEl && coverEl.attributes && (coverEl.attributes["src"] || coverEl.attributes["data-src"])) || "";
        cover = this.resolveCover(coverSrc);

        const descEl = document.querySelector("p.text-medium");
        description = descEl ? String(descEl.text || "").trim() : "";

        const infos = document.querySelectorAll("div.py-1");
        if (infos && infos.length >= 3) {
          if (infos[0]) {
            for (const author of infos[0].querySelectorAll("a > span")) {
              let authorName = String(author.text || "").trim();
              if (authorName.endsWith(",")) authorName = authorName.slice(0, -1).trim();
              if (authorName) tags["作者"].push(authorName);
            }
          }
          if (infos[1]) {
            for (const category of infos[1].querySelectorAll("a > span")) {
              let categoryName = String(category.text || "").trim();
              if (categoryName.endsWith(",")) categoryName = categoryName.slice(0, -1).trim();
              if (categoryName) tags["类型"].push(categoryName);
            }
          }
          if (infos[2]) {
            for (const tag of infos[2].querySelectorAll("a")) {
              const tagText = String(tag.text || "").replace(/\s+/g, "").replace("#", "");
              if (tagText) tags["标签"].push(tagText);
            }
          }
        }

        const mangaEl = document.querySelector("#mangachapters");
        mangaId = mangaEl && mangaEl.attributes ? mangaEl.attributes["data-mid"] : null;
        if (!mangaId) {
          throw "該漫畫章節已下架，建议前往源站或官网訪問";
        }

        for (const item of document.querySelectorAll("div.cardlist > div.pb-2")) {
          const recLink = item.querySelector("a");
          const recTitle = item.querySelector("h3");
          const recImg = item.querySelector("img");
          const recHref = recLink && recLink.attributes ? recLink.attributes["href"] : "";
          const recSrc = recImg && recImg.attributes ? (recImg.attributes["src"] || recImg.attributes["data-src"]) : "";
          if (recHref && recTitle) {
            recommend.push(new Comic({
              id: recHref,
              title: String(recTitle.text || "").trim(),
              cover: this.resolveCover(recSrc)
            }));
          }
        }
      } finally {
        document.dispose();
      }

      const apiHost = this.apiHost;
      const mangaEndpoint = apiHost.includes("apikk")
        ? `https://${apiHost}/api/v2/manga/get`
        : `https://${apiHost}/api/manga/get`;
      const jsonRes = await Network.get(`${mangaEndpoint}?mid=${mangaId}&mode=all&t=${Date.now()}`, this.headers);
      if (jsonRes.status !== 200) {
        throw `Invalid status code: ${jsonRes.status}`;
      }

      const chapters = new Map();
      try {
        const jsonData = JSON.parse(jsonRes.body);
        if (jsonData && jsonData["data"] && jsonData["data"]["chapters"]) {
          for (const ch of jsonData["data"]["chapters"]) {
            if (ch["id"] != null && ch["attributes"] && ch["attributes"]["title"] != null) {
              chapters.set(`${mangaId}@${ch["id"]}`, String(ch["attributes"]["title"]));
            }
          }
        }
      } catch (e) {
        throw "章节数据解析失败";
      }

      return new ComicDetails({
        title: title,
        cover: cover,
        description: description,
        tags: tags,
        chapters: chapters,
        recommend: recommend,
        url: this.baseUrl + path,
      });
    },

    loadEp: async (comicId, epId) => {
      if (!epId || (!epId.includes("@") && !epId.includes("/"))) {
        throw "无效的章节ID";
      }
      const ids = epId.includes("@") ? epId.split("@") : epId.split("/");
      const res = await Network.get(`https://${this.apiHost}/api/v2/chapter/getinfo?m=${ids[0]}&c=${ids[1]}`, this.headers);
      if (res.status !== 200) {
        throw `Invalid status code: ${res.status}`;
      }
      let jsonData;
      try {
        jsonData = JSON.parse(res.body);
      } catch (e) {
        throw "章节数据解析失败";
      }

      if (!jsonData || !jsonData["data"] || !jsonData["data"]["info"]
          || !jsonData["data"]["info"]["images"]) {
        throw "章节图片数据为空";
      }
      const imagesRaw = jsonData["data"]["info"]["images"]["images"];

      let imagesList;
      if (typeof imagesRaw === "string") {
        imagesList = decodeChapterImages(imagesRaw);
      } else if (Array.isArray(imagesRaw)) {
        imagesList = imagesRaw;
      } else {
        throw "未知的图片数据格式";
      }

      const images = [];
      for (const i of imagesList) {
        if (i && i["url"]) {
          const u = String(i["url"]);
          images.push(/^https?:\/\//i.test(u) ? u : this.imageUrl + u);
        }
      }
      return { images };
    },

    link: {
      domains: Goda.mirrors,
      linkToId: (url) => {
        const match = /\/manga\/([^\/?#]+)/.exec(String(url || ""));
        return match ? `/manga/${match[1]}` : null;
      }
    },

    enableTagsTranslate: false,
  }
}
