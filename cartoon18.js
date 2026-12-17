/** @type {import('./_venera_.js')} */
class Cartoon18 extends ComicSource {
  name = "Cartoon18";
  key = "cartoon18";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/cartoon18.js";

  settings = {
    zhHant: {
      title: "使用繁体中文",
      type: "switch",
      default: false,
    },
    domains: {
      title: "主域名",
      type: "input",
      default: "www.cartoon18.com",
    },
  };

  get useTrad() {
    try {
      return Boolean(this.loadSetting("zhHant"));
    } catch (_) {
      return false;
    }
  }

  get baseUrl() {
    let domain = "www.cartoon18.com";
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) domain = String(val).trim();
    } catch (_) {}
    if (!/^https?:\/\//i.test(domain)) domain = "https://" + domain;
    return domain.replace(/\/+$/, "");
  }

  get baseUrlWithLang() {
    return this.useTrad ? this.baseUrl : `${this.baseUrl}/zh-hans`;
  }

  get headers() {
    return {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      Referer: this.baseUrl + "/",
    };
  }

  resolveUrl(url) {
    if (!url) return "";
    const s = String(url).trim();
    if (!s) return "";
    if (s.startsWith("//")) return "https:" + s;
    if (/^https?:\/\//i.test(s)) return s;
    if (s.startsWith("/")) return this.baseUrl + s;
    return this.baseUrl + "/" + s;
  }

  toPath(url) {
    if (!url) return "";
    const s = String(url).trim();
    const match = /^https?:\/\/[^/]+(\/.*)$/i.exec(s);
    if (match) return match[1];
    return s.startsWith("/") ? s : "/" + s;
  }

  ownText(el) {
    if (!el) return "";
    try {
      return el.nodes
        .filter((n) => n.type === "text")
        .map((n) => n.text)
        .join("")
        .trim();
    } catch (_) {
      return String(el.text || "").trim();
    }
  }

  parseMangaList(html, page) {
    const doc = new HtmlDocument(html);
    try {
      const comics = [];
      for (const card of doc.querySelectorAll("#videos div.card")) {
        const link = card.querySelector(".lines-2 a") || card.querySelector("a.visited");
        if (!link) continue;
        const title = String(link.text || "").trim();
        const href = link.attributes["href"];
        if (!title || !href) continue;
        const img = card.querySelector(".embed-responsive img") || card.querySelector("img");
        const cover = img
          ? this.resolveUrl(img.attributes["data-src"] || img.attributes["src"])
          : "";
        const tags = card
          .querySelectorAll(".card-body div a.badge")
          .map((el) => String(el.text || "").trim())
          .filter(Boolean);
        comics.push(
          new Comic({
            id: this.toPath(href),
            title: title,
            cover: cover,
            tags: tags,
          })
        );
      }
      const nextEl = doc.querySelector("nav .pagination .next");
      const isLast = !nextEl || (Array.isArray(nextEl.classNames) && nextEl.classNames.includes("disabled"));
      return {
        comics: comics,
        maxPage: isLast ? page : page + 1,
      };
    } finally {
      doc.dispose();
    }
  }

  async fetchList(url, page) {
    const p = Math.max(1, Number(page || 1));
    const res = await Network.get(url, this.headers);
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    return this.parseMangaList(res.body, p);
  }

  explore = [
    {
      title: "热门漫画",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Math.max(1, Number(page || 1));
        return await this.fetchList(`${this.baseUrlWithLang}?sort=hits&page=${p}`, p);
      },
    },
    {
      title: "最新漫画",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Math.max(1, Number(page || 1));
        return await this.fetchList(`${this.baseUrlWithLang}?sort=created&page=${p}`, p);
      },
    },
  ];

  category = {
    title: "Cartoon18",
    parts: [
      {
        name: "排序",
        type: "fixed",
        categories: ["推荐", "热门", "最新", "最佳"],
        itemType: "category",
        categoryParams: ["sort:score", "sort:hits", "sort:created", "sort:likes"],
      },
      {
        name: "标签",
        type: "dynamic",
        loader: async () => {
          const res = await Network.get(`${this.baseUrlWithLang}/category`, this.headers);
          if (res.status !== 200) throw `Invalid status code: ${res.status}`;
          const doc = new HtmlDocument(res.body);
          const root = doc.querySelector("div.app-content") || doc.querySelector("div.content") || doc.querySelector("main.app-main") || doc;
          try {
            const items = [];
            for (const btn of root.querySelectorAll("a.btn")) {
              const href = String(btn.attributes["href"] || "").trim();
              const name = String(btn.text || "").trim();
              if (!name || !href) continue;
              const rawSeg = href.split("/").filter(Boolean).pop() || "";
              let value = rawSeg;
              try {
                value = decodeURIComponent(rawSeg);
              } catch (_) {}
              items.push({
                label: name,
                target: {
                  page: "category",
                  attributes: {
                    category: name,
                    param: `q:${value}`,
                  },
                },
              });
            }
            return items;
          } finally {
            doc.dispose();
          }
        },
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const p = Math.max(1, Number(page || 1));
      let sort = options && options[0] ? options[0] : "score";
      const parts = [`page=${p}`];
      if (param && param.startsWith("sort:")) {
        sort = param.slice(5);
      } else if (param && param.startsWith("q:")) {
        const kw = param.slice(2);
        if (kw) parts.push(`q=${encodeURIComponent(kw)}`);
      } else if (category && category !== "全部" && !["推荐", "热门", "最新", "最佳"].includes(category)) {
        parts.push(`q=${encodeURIComponent(category)}`);
      }
      if (sort) parts.push(`sort=${encodeURIComponent(sort)}`);
      return await this.fetchList(`${this.baseUrlWithLang}?${parts.join("&")}`, p);
    },
    optionList: [
      {
        label: "排序",
        options: ["score-推荐", "hits-热门", "created-最新", "likes-最佳"],
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const p = Math.max(1, Number(page || 1));
      const q = String(keyword || "").trim();
      const sort = options && options[0] ? options[0] : "score";
      const parts = [`page=${p}`];
      if (q) parts.push(`q=${encodeURIComponent(q)}`);
      if (sort) parts.push(`sort=${encodeURIComponent(sort)}`);
      return await this.fetchList(`${this.baseUrlWithLang}?${parts.join("&")}`, p);
    },
    optionList: [
      {
        label: "排序",
        options: ["score-推荐", "hits-热门", "created-最新", "likes-最佳"],
      },
    ],
    enableTagsSuggestions: false,
  };

  comic = {
    loadInfo: async (id) => {
      const path = this.toPath(id);
      const fullUrl = this.resolveUrl(path);
      const res = await Network.get(fullUrl, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const doc = new HtmlDocument(res.body);
      const contentRoot =
        doc.querySelector("div.app-content") ||
        doc.querySelector("div.content") ||
        doc.querySelector("main.app-main") ||
        doc;
      try {
        const titleEl = contentRoot.querySelector("h1.title") || doc.querySelector("h1.title");
        const title = this.ownText(titleEl) || (titleEl ? String(titleEl.text || "").trim() : "");
        const coverEl =
          contentRoot.querySelector("div.row a img") ||
          contentRoot.querySelector("div.row img") ||
          contentRoot.querySelector("img");
        const cover = coverEl
          ? this.resolveUrl(coverEl.attributes["data-src"] || coverEl.attributes["src"])
          : "";

        let author = "";
        let description = "";
        let genres = [];
        for (const row of contentRoot.querySelectorAll("div.row div.my-2")) {
          if (row.querySelector("i.fa-user")) {
            const spans = row.querySelectorAll("span");
            if (spans.length > 1) {
              author = String(spans[1].text || "").trim().replace(/,(\S)/g, ", $1");
            }
          } else if (row.querySelector("i.fa-list")) {
            const spans = row.querySelectorAll("span");
            if (spans.length > 1) {
              description = String(spans[1].text || "").trim();
            }
          } else if (row.querySelector("i.fa-tag")) {
            genres = row
              .querySelectorAll("span a")
              .map((a) => String(a.text || "").trim())
              .filter(Boolean);
          }
        }

        const chapters = new Map();
        const chContainer = titleEl
          ? titleEl.nextElementSibling
          : contentRoot.querySelector("h1.title + div");
        if (chContainer) {
          for (const a of chContainer.querySelectorAll("a")) {
            const name = String(a.text || "").trim();
            const href = a.attributes["href"];
            if (!name || !href) continue;
            chapters.set(this.toPath(href), name);
          }
        }
        if (chapters.size === 0) {
          for (const a of contentRoot.querySelectorAll("a[href*='/story/']")) {
            const name = String(a.text || "").trim();
            const href = a.attributes["href"];
            if (!name || !href) continue;
            chapters.set(this.toPath(href), name);
          }
        }

        const tags = {};
        if (author) {
          tags["作者"] = author.split(",").map((s) => s.trim()).filter(Boolean);
        }
        if (genres.length > 0) tags["标签"] = genres;

        return new ComicDetails({
          title: title,
          subTitle: author,
          cover: cover,
          description: description,
          tags: tags,
          chapters: chapters,
          url: fullUrl,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const res = await Network.get(this.resolveUrl(epId || comicId), this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const doc = new HtmlDocument(res.body);
      try {
        const images = [];
        for (const img of doc.querySelectorAll("div#app img")) {
          const src = this.resolveUrl(img.attributes["data-src"] || img.attributes["src"]);
          if (src) images.push(src);
        }
        return { images: images };
      } finally {
        doc.dispose();
      }
    },

    onImageLoad: (url, comicId, epId) => {
      return { headers: this.headers };
    },

    onThumbnailLoad: (url) => {
      return { headers: this.headers };
    },

    onClickTag: (namespace, tag) => {
      return {
        action: "search",
        keyword: tag,
      };
    },

    link: {
      domains: ["www.cartoon18.com", "cartoon18.com"],
      linkToId: (url) => {
        const match = /^https?:\/\/[^/]+(\/(?:zh-hans\/)?v\/[^?#]+)/i.exec(String(url || ""));
        return match ? match[1] : null;
      },
    },
  };
}
