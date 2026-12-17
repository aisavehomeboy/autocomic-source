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

function toSecureUrl(url) {
  if (!url) return "";
  return String(url).replace(/^http:\/\//i, "https://");
}

function extractQueryParam(url, name) {
  const qIdx = String(url || "").indexOf("?");
  if (qIdx < 0) return null;
  const query = url.slice(qIdx + 1).split("#")[0];
  for (const part of query.split("&")) {
    const eqIdx = part.indexOf("=");
    const k = eqIdx >= 0 ? part.slice(0, eqIdx) : part;
    if (decodeURIComponent(k) === name) {
      return eqIdx >= 0 ? decodeURIComponent(part.slice(eqIdx + 1).replace(/\+/g, " ")) : "";
    }
  }
  return null;
}

function unescapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#039;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

const YIQIQI_CATEGORIES = [
  { name: "全部", id: null, path: "" },
  { name: "中文成人H漫畫", id: 30, path: "html/category/tt" },
  { name: "日文成人H漫畫", id: 24, path: "html/category/jj" },
  { name: "全彩CG", id: 32, path: "html/category/cg" },
  { name: "全彩CG(中文全彩)", id: 36, path: "html/category/cg/cg-cn" },
  { name: "全彩CG(日文全彩)", id: 37, path: "html/category/cg/cg-jp" },
  { name: "全彩CG(純圖無字)", id: 35, path: "html/category/cg/cg-no" },
];

class YiqiqiManhua extends ComicSource {
  name = "177漫畫";

  key = "yiqiqimanhua";

  version = "1.0.1";

  minAppVersion = "1.0.0";

  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/yiqiqimanhua.js";

  recommendedPlatforms = ["android", "desktop", "cli"];

  webNote = "图床直连在浏览器下易中断且受防盗链限制，推荐使用 Android、桌面端或 CLI 阅读。";

  settings = {
    domains: {
      title: "域名",
      type: "input",
      default: "www.177pica.com",
    },
  };

  get baseUrl() {
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) {
        return `https://${String(val).trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
      }
    } catch (e) {}
    return "https://www.177pica.com";
  }

  get headers() {
    return {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Referer: `${this.baseUrl}/`,
    };
  }

  async getWithRetry429(url) {
    const res = await Network.get(url, this.headers);
    if (res.status === 429) {
      const rawRetry = (res.headers && (res.headers["retry-after"] || res.headers["Retry-After"])) || "";
      const waitSec = parseInt(String(rawRetry), 10);
      if (Number.isFinite(waitSec) && waitSec > 0 && waitSec <= 60) {
        await new Promise((resolve) => setTimeout(resolve, waitSec * 1000));
        const retryRes = await Network.get(url, this.headers);
        if (retryRes.status !== 200) throw `Invalid status code: ${retryRes.status}`;
        return retryRes;
      }
    }
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    return res;
  }

  parsePostManga(link, img) {
    if (!link) return null;
    const href = String(link.attributes["href"] || "");
    const m = /\/(\d+)\.html/.exec(href);
    if (!m) return null;
    let cover = "";
    if (img) {
      const rawSrc = resolveUrl(this.baseUrl, img.attributes["src"] || img.attributes["data-src"]);
      const thumbSrc = extractQueryParam(rawSrc, "src");
      cover = toSecureUrl(thumbSrc || rawSrc);
    }
    const title = String(link.text || link.attributes["title"] || "").trim();
    return new Comic({
      id: m[1],
      title: title,
      cover: cover,
    });
  }

  parseArticleElement(article) {
    if (!article) return null;
    const link =
      article.querySelector(".entry-title a") ||
      article.querySelector(".grid-title a") ||
      article.querySelector("a.gp-grid-cover");
    const img =
      article.querySelector("a.gp-grid-cover img") ||
      article.querySelector("figure img") ||
      article.querySelector("img");
    return this.parsePostManga(link, img);
  }

  listUrl(path, page) {
    const clean = String(path || "").replace(/^\/+|\/+$/g, "");
    let url = clean ? `${this.baseUrl}/${clean}/` : `${this.baseUrl}/`;
    if (Number(page || 1) > 1) {
      url += `page/${Number(page)}/`;
    }
    return url;
  }

  async getPostList(url, page) {
    const res = await this.getWithRetry429(url);
    const doc = new HtmlDocument(res.body);
    try {
      const comics = [];
      for (const article of doc.querySelectorAll("#main article")) {
        const c = this.parseArticleElement(article);
        if (c) comics.push(c);
      }
      const hasNext = doc.querySelector("a.next.page-numbers") !== null;
      const p = Number(page || 1);
      return {
        comics: comics,
        maxPage: hasNext ? p + 1 : p,
      };
    } finally {
      doc.dispose();
    }
  }

  async fetchExploreSections() {
    const res = await this.getWithRetry429(this.listUrl("", 1));
    const doc = new HtmlDocument(res.body);
    try {
      const parts = [];
      for (const sec of doc.querySelectorAll("#main section.gp-home-cat-section")) {
        const titleLink = sec.querySelector(".gp-home-cat-title a");
        const secTitle = titleLink ? String(titleLink.text || "").trim() : "最新更新";
        const href = titleLink ? String(titleLink.attributes["href"] || "") : "";
        const catPath = href
          .replace(/^https?:\/\/[^\/]+/i, "")
          .replace(/^\/+|\/+$/g, "");
        const comics = [];
        for (const article of sec.querySelectorAll("article")) {
          const c = this.parseArticleElement(article);
          if (c) comics.push(c);
        }
        if (comics.length > 0) {
          parts.push({
            title: secTitle,
            comics: comics,
            viewMore: {
              page: "category",
              attributes: { category: secTitle, param: catPath },
            },
          });
        }
      }
      if (parts.length > 0) return parts;

      const fallbackComics = [];
      for (const article of doc.querySelectorAll("#main article")) {
        const c = this.parseArticleElement(article);
        if (c) fallbackComics.push(c);
      }
      return [
        {
          title: "最新更新",
          comics: fallbackComics,
          viewMore: {
            page: "category",
            attributes: { category: "全部", param: "" },
          },
        },
      ];
    } finally {
      doc.dispose();
    }
  }

  explore = [
    {
      title: "177漫畫",
      type: "multiPartPage",
      load: async () => {
        return this.fetchExploreSections();
      },
    },
  ];

  category = {
    title: "177漫畫",
    parts: [
      {
        name: "分類",
        type: "fixed",
        categories: YIQIQI_CATEGORIES.map((c) => c.name),
        itemType: "category",
        categoryParams: YIQIQI_CATEGORIES.map((c) => c.path),
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const p = Number(page || 1);
      return this.getPostList(this.listUrl(param || "", p), p);
    },
  };

  search = {
    load: async (keyword, options, page) => {
      const p = Number(page || 1);
      const q = String(keyword || "").trim();
      const cat = options && options[0] && options[0] !== "all" ? options[0] : "";
      if (!q) {
        const found = YIQIQI_CATEGORIES.find((c) => String(c.id) === cat);
        return this.getPostList(this.listUrl(found ? found.path : "", p), p);
      }
      let url = `${this.listUrl("", p)}?s=${encodeURIComponent(q)}`;
      if (cat) url += `&cat=${encodeURIComponent(cat)}`;
      return this.getPostList(url, p);
    },
    optionList: [
      {
        label: "分類",
        options: YIQIQI_CATEGORIES.map((c) => `${c.id == null ? "all" : c.id}-${c.name}`),
      },
    ],
  };

  async fetchPost(id) {
    const route = `/wp/v2/posts/${encodeURIComponent(String(id))}`;
    const res = await this.getWithRetry429(
      `${this.baseUrl}/?rest_route=${encodeURIComponent(route)}&_fields=title,date_gmt,categories,content`
    );
    return JSON.parse(res.body);
  }

  extractImagesFromContent(html) {
    if (!html) return [];
    const doc = new HtmlDocument(String(html));
    try {
      const images = [];
      for (const img of doc.querySelectorAll("img")) {
        const raw = img.attributes["src"] || img.attributes["data-src"];
        const src = toSecureUrl(resolveUrl(this.baseUrl, raw));
        if (src) images.push(src);
      }
      return images;
    } finally {
      doc.dispose();
    }
  }

  comic = {
    loadInfo: async (id) => {
      const cleanId = String(id).replace(/^.*\/(\d+)\.html.*$/, "$1").replace(/^\/+|\/+$/g, "");
      const post = await this.fetchPost(cleanId);
      const title = unescapeHtml(post && post.title && post.title.rendered ? post.title.rendered : "").trim();
      const images = this.extractImagesFromContent(post && post.content ? post.content.rendered : "");
      const catNames = Array.isArray(post && post.categories)
        ? post.categories
            .map((cid) => {
              const found = YIQIQI_CATEGORIES.find((c) => c.id === Number(cid));
              return found ? found.name : null;
            })
            .filter(Boolean)
        : [];

      const chapters = new Map();
      chapters.set(`p_${cleanId}`, "Ch. 1");

      const tags = {};
      if (catNames.length > 0) tags["分類"] = catNames;
      tags["狀態"] = ["已完結"];

      return new ComicDetails({
        title: title,
        cover: images[0] || "",
        tags: tags,
        chapters: chapters,
        updateTime: post && post.date_gmt ? String(post.date_gmt).slice(0, 10) : null,
        url: `${this.baseUrl}/?p=${encodeURIComponent(cleanId)}`,
      });
    },

    loadEp: async (comicId, epId) => {
      const cleanId = String(epId || comicId || "").replace(/^p_/, "");
      const post = await this.fetchPost(cleanId);
      return {
        images: this.extractImagesFromContent(post && post.content ? post.content.rendered : ""),
      };
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: this.headers,
      };
    },

    link: {
      domains: ["www.177pica.com", "177pica.com"],
      linkToId: (url) => {
        const raw = String(url || "");
        const p = extractQueryParam(raw, "p");
        if (p && /^\d+$/.test(p)) return p;
        const m = /\/(\d+)\.html/.exec(raw);
        return m ? m[1] : null;
      },
    },
  };
}
