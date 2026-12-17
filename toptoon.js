/** @type {import('./_venera_.js')} */

function resolveUrl(base, raw) {
  if (!raw) return "";
  const val = String(raw).trim();
  if (!val) return "";
  if (val.startsWith("data:") || val.startsWith("blob:")) return val;
  if (/^https?:\/\//i.test(val)) return val;
  const originMatch = /^(https?:)\/\/([^\/?#]+)/i.exec(base);
  const proto = originMatch ? originMatch[1] : "https:";
  const origin = originMatch ? `${proto}//${originMatch[2]}` : base.replace(/\/+$/, "");
  if (val.startsWith("//")) return `${proto}${val}`;
  if (val.startsWith("/")) return `${origin}${val}`;
  const cleanBase = base.split("#")[0].split("?")[0];
  const dir = cleanBase.endsWith("/") ? cleanBase : cleanBase.replace(/[^\/]*$/, "");
  return `${dir}${val}`;
}

function toPath(raw) {
  if (!raw) return "";
  const val = String(raw).trim();
  if (/^https?:\/\//i.test(val)) {
    const m = /^https?:\/\/[^\/]+(.*)$/i.exec(val);
    return m ? (m[1] || "/") : "/";
  }
  return val.startsWith("/") ? val : `/${val}`;
}

const TOPTOON_IMAGE_HOST = "https://tw-contents-image.toptoon.net";
const TOPTOON_PAGE_SIZE = 30;
const TOPTOON_TIMEOUT_MS = 25000;

class Toptoon extends ComicSource {
  name = "TOPTOON頂通";

  key = "toptoon";

  version = "1.0.0";

  minAppVersion = "1.0.0";

  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/toptoon.js";

  settings = {
    domains: {
      title: "域名",
      type: "input",
      default: "www.toptoon.net",
    },
    adult: {
      title: "18+ 内容",
      type: "switch",
      default: true,
    },
  };

  _allCache = null;
  _allCacheAt = 0;

  get baseUrl() {
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) {
        return `https://${String(val).trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
      }
    } catch (e) {}
    return "https://www.toptoon.net";
  }

  get isAdult() {
    try {
      const val = this.loadSetting("adult");
      if (val !== undefined && val !== null) return Boolean(val);
    } catch (e) {}
    return true;
  }

  get headers() {
    return {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Referer: `${this.baseUrl}/`,
      Cookie: `adultStatus=${this.isAdult ? "1" : "0"}`,
    };
  }

  init() {
    try {
      const domain = this.baseUrl.replace(/^https?:\/\//i, "");
      Network.setCookies(this.baseUrl, [
        new Cookie({ name: "adultStatus", value: this.isAdult ? "1" : "0", domain }),
      ]);
    } catch (e) {}
  }

  _toComicSummary(item) {
    const std = item && item.thumbnail && item.thumbnail.standard;
    const rawThumb = Array.isArray(std) ? std[0] : std;
    const cover = rawThumb ? resolveUrl(TOPTOON_IMAGE_HOST, rawThumb) : "";
    const meta = (item && item.meta) || {};
    const author = meta.author && meta.author.authorString ? String(meta.author.authorString).trim() : "";
    const pubDate = item && item.lastUpdated && !Array.isArray(item.lastUpdated)
      ? String(item.lastUpdated.pubDate || "0")
      : "0";
    return {
      id: `/comic/epList/${item.id}`,
      title: String(meta.title || "").trim(),
      subTitle: author,
      cover: cover,
      pubDate: pubDate,
    };
  }

  _toComic(summary) {
    return new Comic({
      id: summary.id,
      title: summary.title,
      subTitle: summary.subTitle,
      cover: summary.cover,
    });
  }

  parseMangaDto(item) {
    return this._toComic(this._toComicSummary(item));
  }

  async _get(url, headers) {
    const res = await Network.get(url, headers || this.headers, { timeoutMs: TOPTOON_TIMEOUT_MS });
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    return res;
  }

  async fetchRanking() {
    const res = await this._get(`${this.baseUrl}/ranking`);
    const body = String(res.body || "");
    const m = /jsonFileUrl:\s*\["([^"]+)"/.exec(body);
    if (!m) throw "无法解析排行数据地址";
    const jsonUrl = resolveUrl("https://", m[1].replace(/\\\//g, "/"));
    const dataRes = await this._get(jsonUrl);
    const json = JSON.parse(dataRes.body);
    const list = this.isAdult
      ? (Array.isArray(json.adult) ? json.adult : [])
      : (Array.isArray(json.non_adult) ? json.non_adult : Array.isArray(json.adult) ? json.adult : []);
    return list.map((item) => this.parseMangaDto(item));
  }

  async fetchAllManga() {
    const now = Date.now();
    if (this._allCache && now - this._allCacheAt < 5 * 60 * 1000) {
      return this._allCache;
    }
    const res = await this._get(`${this.baseUrl}/search`);
    const body = String(res.body || "");
    const m = /var\s+jsonFileUrl\s*=\s*'([^']+)'/.exec(body);
    if (!m) throw "无法解析漫画索引地址";
    const jsonUrl = resolveUrl("https://", m[1].replace(/\\\//g, "/"));
    const dataRes = await this._get(jsonUrl);
    const map = JSON.parse(dataRes.body);
    const items = Object.values(map || {}).map((item) => this._toComicSummary(item));
    this._allCache = items;
    this._allCacheAt = now;
    return items;
  }

  async fetchLatestRaw() {
    const items = await this.fetchAllManga();
    const sorted = [...items].sort((a, b) => {
      if (b.pubDate > a.pubDate) return 1;
      if (b.pubDate < a.pubDate) return -1;
      return 0;
    });
    return sorted.map((item) => this._toComic(item));
  }

  paginate(list, page) {
    const p = Math.max(1, Number(page || 1));
    const maxPage = Math.max(1, Math.ceil(list.length / TOPTOON_PAGE_SIZE));
    const start = (p - 1) * TOPTOON_PAGE_SIZE;
    return {
      comics: list.slice(start, start + TOPTOON_PAGE_SIZE),
      maxPage: maxPage,
    };
  }

  explore = [
    {
      title: "热门排行",
      type: "multiPageComicList",
      load: async (page) => {
        const ranking = await this.fetchRanking();
        return this.paginate(ranking, page);
      },
    },
    {
      title: "最新更新",
      type: "multiPageComicList",
      load: async (page) => {
        const latest = await this.fetchLatestRaw();
        return this.paginate(latest, page);
      },
    },
  ];

  category = {
    title: "TOPTOON頂通",
    parts: [
      {
        name: "分类",
        type: "fixed",
        categories: ["热门排行", "最新更新"],
        itemType: "category",
        categoryParams: ["ranking", "latest"],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const list = param === "latest" ? await this.fetchLatestRaw() : await this.fetchRanking();
      return this.paginate(list, page);
    },
  };

  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim().toLowerCase();
      const items = await this.fetchAllManga();
      const matched = items
        .filter((c) => {
          if (!q) return true;
          return (
            c.title.toLowerCase().includes(q) ||
            (c.subTitle && c.subTitle.toLowerCase().includes(q))
          );
        })
        .map((c) => this._toComic(c));
      return this.paginate(matched, page);
    },
  };

  comic = {
    loadInfo: async (id) => {
      let path = toPath(id);
      if (/^\d+$/.test(path.replace(/^\//, ""))) {
        path = `/comic/epList/${path.replace(/^\//, "")}`;
      }
      const detailUrl = `${this.baseUrl}${path}`;
      const res = await this._get(detailUrl);
      const doc = new HtmlDocument(res.body);
      try {
        const titleEl = doc.querySelector("section.infoContent div.title");
        const title = titleEl ? String(titleEl.text || "").trim() : "";
        const coverEl = doc.querySelector("div.comicThumb img");
        const cover = coverEl ? resolveUrl(this.baseUrl, coverEl.attributes["src"] || coverEl.attributes["data-src"]) : "";

        const etcEl = doc.querySelector("section.infoContent div.etc");
        let author = "";
        if (etcEl) {
          const etcText = String(etcEl.text || "");
          if (etcText.includes("作家 :")) {
            author = etcText.split("作家 :")[1].split("|")[0].trim();
          }
        }

        const descEl = doc.querySelector("div.comic_story div.desc");
        const description = descEl ? String(descEl.text || "").trim() : "";

        const genres = [];
        const seenTags = new Set();
        for (const a of doc.querySelectorAll("section.infoContent div.hashTag a")) {
          const t = String(a.text || "").replace(/^#/, "").trim();
          if (t && !seenTags.has(t)) {
            seenTags.add(t);
            genres.push(t);
          }
        }

        const isOngoing = doc.querySelector("div.etc span.comicDayBox") !== null;

        const chapters = new Map();
        for (const li of doc.querySelectorAll("section.episode_area ul.list_area li.episodeBox")) {
          const a = li.querySelector("a");
          if (!a) continue;
          const href = a.attributes["href"];
          if (!href) continue;
          const locked = li.querySelector("button.coin, button.gift, button.waitFree") !== null;
          const tEl = li.querySelector("div.title");
          const stEl = li.querySelector("div.subTitle");
          const chName = `${locked ? "🔒" : ""}${tEl ? String(tEl.text || "").trim() : ""} ${stEl ? String(stEl.text || "").trim() : ""}`.trim();
          chapters.set(toPath(href), chName || href);
        }

        const tags = {};
        if (author) tags["作者"] = [author];
        if (genres.length > 0) tags["标签"] = genres;
        if (isOngoing) tags["状态"] = ["连载中"];

        return new ComicDetails({
          title: title,
          subtitle: author,
          cover: cover,
          description: description,
          tags: tags,
          chapters: chapters,
          url: detailUrl,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const chPath = toPath(epId);
      const res = await this._get(`${this.baseUrl}${chPath}`);
      const doc = new HtmlDocument(res.body);
      try {
        const images = [];
        for (const img of doc.querySelectorAll("article.epContent section.imgWrap div.cImg img")) {
          const src = resolveUrl(this.baseUrl, img.attributes["data-src"] || img.attributes["src"]);
          if (src) images.push(src);
        }
        if (images.length === 0) {
          if (doc.querySelector("section.episode_area")) {
            throw "需要登录 Toptoon 账号后才能阅读（站点已重定向回目录页）";
          }
          throw "No images found";
        }
        return { images: images };
      } finally {
        doc.dispose();
      }
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: this.headers,
      };
    },

    link: {
      domains: ["www.toptoon.net", "toptoon.net"],
      linkToId: (url) => {
        const m = /\/comic\/(?:epList|epView)\/(\d+)/.exec(String(url || ""));
        return m ? `/comic/epList/${m[1]}` : null;
      },
    },
  };
}
