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

function toSecureUrl(url) {
  if (!url) return "";
  return String(url).replace(/^http:\/\//i, "https://");
}

const WOAIMANHUA_TAGS = [
  "全部", "恋爱", "古风", "校园", "奇幻", "大女主", "治愈", "穿越", "励志",
  "爆笑", "萌系", "玄幻", "日常", "都市", "彩虹", "灵异", "悬疑", "少年",
];

const WOAIMANHUA_AREAS = [
  { label: "全部", value: "neg1" },
  { label: "国产漫画", value: "1" },
  { label: "日本漫画", value: "2" },
  { label: "韩国漫画", value: "3" },
  { label: "欧美漫画", value: "5" },
  { label: "其他漫画", value: "7" },
  { label: "日韩小说", value: "8" },
];

const WOAIMANHUA_STATUSES = [
  { label: "全部", value: "neg1" },
  { label: "最新", value: "last" },
  { label: "连载中", value: "0" },
  { label: "已完结", value: "1" },
];

class Woaimanhua extends ComicSource {
  name = "我爱漫画";

  key = "woaimanhua";

  version = "1.0.0";

  minAppVersion = "1.0.0";

  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/woaimanhua.js";

  settings = {
    domains: {
      title: "域名",
      type: "input",
      default: "www.woimh.com",
    },
  };

  get baseUrl() {
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) {
        return `https://${String(val).trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
      }
    } catch (e) {}
    return "https://www.woimh.com";
  }

  get headers() {
    return {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Referer: `${this.baseUrl}/`,
    };
  }

  parseLinkComic(link) {
    const href = link.attributes["href"];
    if (!href) return null;
    const img = link.querySelector("img");
    const cover = img ? resolveUrl(this.baseUrl, img.attributes["data-original"] || img.attributes["src"]) : "";
    return new Comic({
      id: toPath(href),
      title: String(link.attributes["title"] || link.text || "").trim(),
      cover: cover,
    });
  }

  extractBgUrl(el) {
    if (!el) return "";
    const style = String((el.attributes && el.attributes["style"]) || "");
    const m = /url\(\s*['"]?([^)'"\s]+)['"]?\s*\)/i.exec(style);
    return m ? m[1] : "";
  }

  parseMhItem(container) {
    if (!container) return null;
    const link =
      container.querySelector("h2.title a") ||
      container.querySelector("p.manga-list-2-title a") ||
      container.querySelector("a[href^=\"/book/\"]");
    if (!link || !link.attributes["href"]) return null;
    const href = String(link.attributes["href"]);
    if (!href.includes("/book/")) return null;
    const coverEl = container.querySelector("p.mh-cover");
    const img = container.querySelector("img");
    const rawCover =
      this.extractBgUrl(coverEl) ||
      (img ? img.attributes["data-original"] || img.attributes["data-src"] || img.attributes["src"] : "");
    const title = String((link.attributes["title"] || link.text) || "").trim();
    return new Comic({
      id: toPath(href),
      title: title,
      cover: toSecureUrl(resolveUrl(this.baseUrl, rawCover)),
    });
  }

  parseMhListDoc(doc, page) {
    const comics = [];
    const seen = new Set();
    for (const item of doc.querySelectorAll("ul.mh-list > li")) {
      const card = item.querySelector("div.mh-item") || item;
      const c = this.parseMhItem(card);
      if (c && !seen.has(c.id)) {
        seen.add(c.id);
        comics.push(c);
      }
    }
    if (comics.length === 0) {
      for (const item of doc.querySelectorAll("li")) {
        if (!item.querySelector("div.manga-list-2-cover")) continue;
        const c = this.parseMhItem(item);
        if (c && !seen.has(c.id)) {
          seen.add(c.id);
          comics.push(c);
        }
      }
    }
    const p = Number(page || 1);
    const hasNext = doc.querySelector('a#nextPage, a[title="下一页"], a.paginate-btn[title="下一页"]') !== null;
    let maxPage = hasNext ? p + 1 : p;
    for (const a of doc.querySelectorAll("div.pagination li a, ul.pagination li a")) {
      const n = parseInt(String(a.text || "").trim(), 10);
      if (Number.isFinite(n) && n > maxPage) maxPage = n;
    }
    return {
      comics: comics,
      maxPage: maxPage,
    };
  }

  async getBookList(page, tag, area, status) {
    const realArea = area === "neg1" ? "-1" : area;
    const realEnd = status === "last" || status === "neg1" ? "-1" : status;
    let url = `${this.baseUrl}/booklist?tag=${encodeURIComponent(tag || "全部")}&area=${encodeURIComponent(realArea)}&end=${encodeURIComponent(realEnd)}`;
    if (status === "last") url += "&last=1";
    url += `&page=${Number(page || 1)}`;

    const res = await Network.get(url, this.headers);
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const doc = new HtmlDocument(res.body);
    try {
      return this.parseMhListDoc(doc, page);
    } finally {
      doc.dispose();
    }
  }

  async getPopularList() {
    const res = await Network.get(`${this.baseUrl}/rank`, this.headers);
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const doc = new HtmlDocument(res.body);
    try {
      const columns = doc.querySelectorAll("ul.mh-list.top-cat > li");
      if (columns.length > 0) {
        let targetCol = columns.find((col) => {
          const t = col.querySelector(".title");
          return t && String(t.text || "").includes("人气榜");
        });
        if (!targetCol) targetCol = columns[0];
        const comics = [];
        for (const item of targetCol.querySelectorAll("div.mh-item, div.mh-item-tip")) {
          const c = this.parseMhItem(item);
          if (c) comics.push(c);
        }
        if (comics.length > 0) return comics;
      }
      const comics = [];
      for (const a of doc.querySelectorAll("#rankList_2 > a")) {
        const c = this.parseLinkComic(a);
        if (c) comics.push(c);
      }
      return comics;
    } finally {
      doc.dispose();
    }
  }

  explore = [
    {
      title: "我爱漫画",
      type: "multiPartPage",
      load: async () => {
        const [popular, latest] = await Promise.all([
          this.getPopularList(),
          this.getBookList(1, "全部", "neg1", "last"),
        ]);
        return [
          {
            title: "人气排行",
            comics: popular,
            viewMore: {
              page: "category",
              attributes: { category: "全部", param: "全部" },
            },
          },
          {
            title: "最新更新",
            comics: latest.comics,
            viewMore: {
              page: "category",
              attributes: { category: "最新", param: "status:last" },
            },
          },
        ];
      },
    },
  ];

  category = {
    title: "我爱漫画",
    parts: [
      {
        name: "题材",
        type: "fixed",
        categories: WOAIMANHUA_TAGS,
        itemType: "category",
        categoryParams: WOAIMANHUA_TAGS,
      },
      {
        name: "地区",
        type: "fixed",
        categories: WOAIMANHUA_AREAS.map((a) => a.label),
        itemType: "category",
        categoryParams: WOAIMANHUA_AREAS.map((a) => `area:${a.value}`),
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      let tag = "全部";
      let area = (options && options[0]) || "neg1";
      let status = (options && options[1]) || "neg1";

      if (param) {
        if (param.startsWith("area:")) {
          area = param.slice(5);
        } else if (param.startsWith("status:")) {
          status = param.slice(7);
        } else {
          tag = param;
        }
      }
      return this.getBookList(page || 1, tag, area, status);
    },
    optionList: [
      {
        label: "地区",
        options: WOAIMANHUA_AREAS.map((a) => `${a.value}-${a.label}`),
      },
      {
        label: "进度",
        options: WOAIMANHUA_STATUSES.map((s) => `${s.value}-${s.label}`),
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const p = Number(page || 1);
      const q = String(keyword || "").trim();
      if (!q) return this.getBookList(p, "全部", "neg1", "neg1");
      let url = `${this.baseUrl}/search?keyword=${encodeURIComponent(q)}`;
      if (p > 1) url += `&page=${p}`;
      const res = await Network.get(url, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const doc = new HtmlDocument(res.body);
      try {
        const parsed = this.parseMhListDoc(doc, p);
        if (parsed.comics.length > 0) {
          return parsed;
        }
        const comics = [];
        for (const a of doc.querySelectorAll("ul.book-list div.book-list-cover a")) {
          const c = this.parseLinkComic(a);
          if (c) comics.push(c);
        }
        return {
          comics: comics,
          maxPage: 1,
        };
      } finally {
        doc.dispose();
      }
    },
  };

  comic = {
    loadInfo: async (id) => {
      let path = toPath(id);
      if (!path.startsWith("/book/")) {
        path = `/book/${path.replace(/^\/+|\/+$/g, "")}`;
      }
      const detailUrl = `${this.baseUrl}${path}`;
      const res = await Network.get(detailUrl, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const doc = new HtmlDocument(res.body);
      try {
        const banner = doc.querySelector("section.banner_detail");
        let title = "";
        let cover = "";
        let author = "";
        let region = "";
        let altTitle = "";
        let genres = [];
        let statusText = "";
        let description = "";
        let updateTime = "";

        if (banner) {
          const titleEl = banner.querySelector(".info h1");
          title = titleEl ? String(titleEl.text || "").trim() : "";
          const coverEl = banner.querySelector(".cover img");
          cover = coverEl
            ? toSecureUrl(resolveUrl(this.baseUrl, coverEl.attributes["src"] || coverEl.attributes["data-original"]))
            : "";

          for (const sub of banner.querySelectorAll(".info p.subtitle")) {
            const t = String(sub.text || "").trim();
            if (t.startsWith("作者：")) {
              const v = t.slice(3).trim();
              if (v && v !== "未知") author = v;
            } else if (t.startsWith("别名：")) {
              const v = t.slice(3).trim();
              if (v && v !== "未知" && v !== title) altTitle = v;
            }
          }

          for (const blk of banner.querySelectorAll(".info p.tip span.block")) {
            const t = String(blk.text || "").trim();
            if (t.startsWith("状态：")) {
              statusText = t.slice(3).trim();
            } else if (t.startsWith("地区：")) {
              const a = blk.querySelector("a");
              region = String((a ? a.text : t.slice(3)) || "").trim();
            } else if (t.startsWith("更新时间：")) {
              updateTime = t.slice(5).trim();
            } else if (t.startsWith("标签：")) {
              genres = blk
                .querySelectorAll("a")
                .map((a) => String(a.text || "").trim())
                .filter(Boolean);
            }
          }

          const descEl = banner.querySelector(".info p.content");
          description = descEl ? String(descEl.text || "").trim() : "";
        } else {
          const titleEl = doc.querySelector("p.detail-main-info-title");
          title = titleEl ? String(titleEl.text || "").trim() : "";
          const coverEl = doc.querySelector("div.detail-main-cover img");
          cover = coverEl ? toSecureUrl(resolveUrl(this.baseUrl, coverEl.attributes["src"] || coverEl.attributes["data-original"])) : "";

          const findInfo = (label) => {
            for (const p of doc.querySelectorAll("p.detail-main-info-author")) {
              if (String(p.text || "").includes(label)) {
                const a = p.querySelector("a");
                const val = a ? String(a.text || "").trim() : "";
                if (val && val !== "未知") return val;
              }
            }
            return "";
          };

          author = findInfo("作者");
          region = findInfo("地区");
          altTitle = findInfo("别名");
          genres = doc
            .querySelectorAll("p.detail-main-info-class a")
            .map((a) => String(a.text || "").trim())
            .filter(Boolean);

          const statusEl = doc.querySelector("span.detail-list-title-1");
          statusText = statusEl ? String(statusEl.text || "").trim() : "";

          const descEl = doc.querySelector("p.detail-desc");
          description = descEl ? String(descEl.text || "").trim() : "";

          const updateEl = doc.querySelector("span.detail-list-title-3");
          updateTime = updateEl ? String(updateEl.text || "").replace(/更新$/, "").trim() : "";
        }

        if (altTitle) {
          description = description ? `${description}\n\n别名：${altTitle}` : `别名：${altTitle}`;
        }

        const chapters = new Map();
        for (const item of doc.querySelectorAll("#detail-list-select li")) {
          const link = item.querySelector("a.chapteritem") || item.querySelector("a");
          if (!link) continue;
          const href = link.attributes["href"];
          if (!href) continue;
          const locked = item.querySelector("img.detail-list-3-info-right") !== null;
          const chName = `${locked ? "🔒 " : ""}${String(link.text || "").trim()}`;
          chapters.set(toPath(href), chName || href);
        }

        const tags = {};
        if (author) tags["作者"] = [author];
        if (region) tags["地区"] = [region];
        if (genres.length > 0) tags["标签"] = genres;
        if (statusText) tags["状态"] = [statusText];

        return new ComicDetails({
          title: title,
          subtitle: author,
          cover: cover,
          description: description,
          tags: tags,
          chapters: chapters,
          updateTime: updateTime || null,
          url: detailUrl,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const chPath = toPath(epId);
      const res = await Network.get(`${this.baseUrl}${chPath}`, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const doc = new HtmlDocument(res.body);
      try {
        const images = [];
        const containers = doc.querySelectorAll("div.comicpage > div");
        if (containers.length > 0) {
          for (const div of containers) {
            const style = String((div.attributes && div.attributes["style"]) || "");
            if (/display\s*:\s*none/i.test(style)) continue;
            const img = div.querySelector("img");
            if (!img) continue;
            const raw =
              img.attributes["data-echo"] ||
              img.attributes["data-src"] ||
              img.attributes["data-original"] ||
              img.attributes["src"];
            if (!raw || String(raw).includes("/static/images/grey.gif")) continue;
            const src = toSecureUrl(resolveUrl(this.baseUrl, raw));
            if (src) images.push(src);
          }
        }
        if (images.length === 0) {
          for (const img of doc.querySelectorAll("div.readForm img")) {
            const raw = img.attributes["data-echo"] || img.attributes["src"] || img.attributes["data-src"] || img.attributes["data-original"];
            const src = toSecureUrl(resolveUrl(this.baseUrl, raw));
            if (src) images.push(src);
          }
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
      domains: ["www.woimh.com", "woimh.com"],
      linkToId: (url) => {
        const m = /(\/book\/[^?#]+)/.exec(String(url || ""));
        return m ? m[1] : null;
      },
    },
  };
}
