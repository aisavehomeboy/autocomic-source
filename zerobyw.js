/** @type {import('./_venera_.js')} */

function resolveUrl(base, raw) {
  if (!raw) return "";
  const val = String(raw).trim();
  if (!val) return "";
  if (val.startsWith("data:") || val.startsWith("blob:")) return val;
  if (/^https?:\/\//i.test(val)) return val;
  const originMatch = /^(https?:)\/\/([^\/?#]+)/i.exec(base);
  const proto = originMatch ? originMatch[1] : "http:";
  const origin = originMatch ? `${proto}//${originMatch[2]}` : base.replace(/\/+$/, "");
  if (val.startsWith("//")) return `${proto}${val}`;
  if (val.startsWith("/")) return `${origin}${val}`;
  const cleanBase = base.split("#")[0].split("?")[0];
  const dir = cleanBase.endsWith("/") ? cleanBase : cleanBase.replace(/[^\/]*$/, "");
  return `${dir}${val}`;
}

function toPathWithQuery(raw) {
  if (!raw) return "";
  const val = String(raw).trim();
  if (/^https?:\/\//i.test(val)) {
    const m = /^https?:\/\/[^\/]+(.*)$/i.exec(val);
    return m ? (m[1] || "/") : "/";
  }
  return val.startsWith("/") ? val : `/${val}`;
}

function cleanZeroTitle(rawTitle) {
  const title = String(rawTitle || "").trim();
  const m = /【\d+/.exec(title);
  if (m) return title.slice(0, m.index).trim();
  const idx = title.indexOf("【");
  return idx >= 0 ? title.slice(0, idx).trim() : title;
}

const ZEROBYW_LATEST_DOMAIN_URL = "https://stevenyomi.github.io/source-domains/zerobyw.txt";

const ZEROBYW_CATEGORIES = [
  { label: "全部", value: "" },
  { label: "卖肉", value: "1" },
  { label: "战斗", value: "15" },
  { label: "日常", value: "32" },
  { label: "后宫", value: "6" },
  { label: "搞笑", value: "13" },
  { label: "日常(28)", value: "28" },
  { label: "爱情", value: "31" },
  { label: "冒险", value: "22" },
  { label: "奇幻", value: "23" },
  { label: "战斗(26)", value: "26" },
  { label: "体育", value: "29" },
  { label: "机战", value: "34" },
  { label: "职业", value: "35" },
  { label: "汉化组跟上，不再更新", value: "36" },
];

const ZEROBYW_STATUSES = [
  { label: "全部", value: "all" },
  { label: "连载中", value: "0" },
  { label: "已完结", value: "1" },
];

const ZEROBYW_ATTRIBUTES = [
  { label: "全部", value: "all" },
  { label: "全中文", value: "全中文" },
  { label: "一半中文一半生肉", value: "一半中文一半生肉" },
  { label: "全生肉", value: "全生肉" },
];

class Zerobyw extends ComicSource {
  name = "zero搬运网";

  key = "zerobyw";

  version = "1.0.0";

  minAppVersion = "1.0.0";

  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/zerobyw.js";

  settings = {
    domains: {
      title: "域名",
      type: "input",
      default: "http://www.zerobyw33.com",
    },
    autoDomain: {
      title: "自动获取最新域名",
      type: "switch",
      default: true,
    },
  };

  _resolvedBaseUrl = null;
  _resolvedAt = 0;

  get fallbackBaseUrl() {
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) {
        const clean = String(val).trim().replace(/\/+$/, "");
        return /^https?:\/\//i.test(clean) ? clean : `http://${clean}`;
      }
    } catch (e) {}
    return "http://www.zerobyw33.com";
  }

  get useAutoDomain() {
    try {
      const val = this.loadSetting("autoDomain");
      if (val !== undefined && val !== null) return Boolean(val);
    } catch (e) {}
    return true;
  }

  async getBaseUrl() {
    if (!this.useAutoDomain) return this.fallbackBaseUrl;
    const now = Date.now();
    if (this._resolvedBaseUrl && now - this._resolvedAt < 30 * 60 * 1000) {
      return this._resolvedBaseUrl;
    }
    try {
      const res = await Network.get(ZEROBYW_LATEST_DOMAIN_URL, {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/121.0",
      });
      if (res.status === 200 && res.body) {
        const candidate = String(res.body).trim().split(/\r?\n/)[0].trim().replace(/\/+$/, "");
        if (/^https?:\/\/\S+$/i.test(candidate)) {
          this._resolvedBaseUrl = candidate;
          this._resolvedAt = now;
          return candidate;
        }
      }
    } catch (e) {}
    return this.fallbackBaseUrl;
  }

  headersFor(base) {
    return {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/121.0",
      Referer: `${base}/`,
    };
  }

  async fetchMangaList(url, base, page) {
    const res = await Network.get(url, this.headersFor(base));
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const doc = new HtmlDocument(res.body);
    try {
      const comics = [];
      for (const a of doc.querySelectorAll('a[href*="/details/?kuid="]')) {
        const href = a.attributes["href"];
        if (!href) continue;
        const h3 = a.querySelector("h3");
        const img = a.querySelector("img");
        const cover = img ? resolveUrl(base, img.attributes["src"] || img.attributes["data-src"]) : "";
        comics.push(
          new Comic({
            id: toPathWithQuery(href),
            title: cleanZeroTitle(h3 ? h3.text : a.text),
            cover: cover,
          })
        );
      }
      let hasNext = false;
      for (const a of doc.querySelectorAll("a")) {
        if (String(a.text || "").includes("下一页")) {
          hasNext = true;
          break;
        }
      }
      const p = Number(page || 1);
      return {
        comics: comics,
        maxPage: hasNext ? p + 1 : p,
      };
    } finally {
      doc.dispose();
    }
  }

  explore = [
    {
      title: "zero搬运网",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Number(page || 1);
        const base = await this.getBaseUrl();
        return this.fetchMangaList(`${base}/pc/pc/?page=${p}`, base, p);
      },
    },
  ];

  category = {
    title: "zero搬运网",
    parts: [
      {
        name: "分类",
        type: "fixed",
        categories: ZEROBYW_CATEGORIES.map((c) => c.label),
        itemType: "category",
        categoryParams: ZEROBYW_CATEGORIES.map((c) => c.value),
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const p = Number(page || 1);
      const base = await this.getBaseUrl();
      const qs = [];
      if (param) qs.push(`category_id=${encodeURIComponent(param)}`);
      const jindu = options && options[0];
      if (jindu && jindu !== "all") qs.push(`jindu=${encodeURIComponent(jindu)}`);
      const shuxing = options && options[1];
      if (shuxing && shuxing !== "all") qs.push(`shuxing=${encodeURIComponent(shuxing)}`);
      qs.push(`page=${p}`);
      return this.fetchMangaList(`${base}/pc/pc/?${qs.join("&")}`, base, p);
    },
    optionList: [
      {
        label: "进度",
        options: ZEROBYW_STATUSES.map((s) => `${s.value}-${s.label}`),
      },
      {
        label: "性质",
        options: ZEROBYW_ATTRIBUTES.map((a) => `${a.value}-${a.label}`),
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const p = Number(page || 1);
      const base = await this.getBaseUrl();
      const q = String(keyword || "").trim();
      const url = q
        ? `${base}/pc/pc/?keyword=${encodeURIComponent(q)}&page=${p}`
        : `${base}/pc/pc/?page=${p}`;
      return this.fetchMangaList(url, base, p);
    },
  };

  comic = {
    loadInfo: async (id) => {
      const base = await this.getBaseUrl();
      const path = toPathWithQuery(id);
      const detailUrl = `${base}${path}`;
      const res = await Network.get(detailUrl, this.headersFor(base));
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const doc = new HtmlDocument(res.body);
      try {
        const h1 = doc.querySelector("main h1");
        const title = cleanZeroTitle(h1 ? h1.text : "");
        const coverEl = doc.querySelector("main img.object-contain") || doc.querySelector("main img");
        const cover = coverEl ? resolveUrl(base, coverEl.attributes["src"] || coverEl.attributes["data-src"]) : "";

        const labs = doc
          .querySelectorAll("main div.flex-wrap.text-sm > span")
          .map((e) => String(e.text || "").trim())
          .filter(Boolean);
        const author = labs.length > 0 ? labs[0].replace(/^作者:\s*/, "").trim() : "";

        const descEl = doc.querySelector('p[x-ref="summaryText"]');
        const description = descEl
          ? String(descEl.innerHTML || "")
              .replace(/<br\s*\/?>/gi, "\n")
              .replace(/<[^>]+>/g, "")
              .trim()
          : "";

        const chapters = new Map();
        for (const a of doc.querySelectorAll('div.grid a[href*="/view/index.php"]')) {
          const href = a.attributes["href"];
          if (!href) continue;
          chapters.set(toPathWithQuery(href), String(a.text || "").trim() || href);
        }

        const tags = {};
        if (author) tags["作者"] = [author];
        if (labs.length > 0) tags["标签"] = labs;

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
      const base = await this.getBaseUrl();
      const chPath = toPathWithQuery(epId);
      const res = await Network.get(`${base}${chPath}`, this.headersFor(base));
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const doc = new HtmlDocument(res.body);
      try {
        const imgs = doc.querySelectorAll("#image-container img.manga-image");
        if (imgs.length === 0) {
          let msg = doc.querySelectorAll("div#messagetext > p");
          if (msg.length === 0) msg = doc.querySelectorAll("main + div p");
          if (msg.length > 0) {
            const errText = msg.map((p) => String(p.text || "").trim()).filter(Boolean).join("\n");
            if (errText) throw errText;
          }
        }
        const images = [];
        for (const img of imgs) {
          const src = resolveUrl(base, img.attributes["src"] || img.attributes["data-src"]);
          if (src) images.push(src);
        }
        return { images: images };
      } finally {
        doc.dispose();
      }
    },

    onImageLoad: async (url, comicId, epId) => {
      const base = await this.getBaseUrl();
      return {
        headers: this.headersFor(base),
      };
    },

    link: {
      domains: ["www.zerobyw33.com"],
      linkToId: (url) => {
        const m = /(\/[^?#]*\/details\/\?kuid=\d+[^#]*)/.exec(String(url || ""));
        return m ? m[1] : null;
      },
    },
  };
}
