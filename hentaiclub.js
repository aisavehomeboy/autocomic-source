/** @type {import('./_venera_.js')} */
class HentaiClub extends ComicSource {
  name = "绅士会所";
  key = "hentaiclub";
  version = "1.0.1";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/hentaiclub.js";
  recommendedPlatforms = ["android", "desktop", "cli"];
  webNote = "图床触发浏览器跨站 ORB 拦截或连接重置，推荐使用 Android、桌面端或 CLI 阅读。";

  settings = {
    domains: {
      title: "主域名",
      type: "input",
      default: "www.hentaiclub.net",
    },
  };

  get baseUrl() {
    let domain = "www.hentaiclub.net";
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) domain = String(val).trim();
    } catch (_) {}
    if (!/^https?:\/\//i.test(domain)) domain = "https://" + domain;
    return domain.replace(/\/+$/, "");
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

  async parseMangaList(url, page, allowPaging = true) {
    const p = Math.max(1, Number(page || 1));
    const res = await Network.get(url, this.headers);
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const doc = new HtmlDocument(res.body);
    try {
      const comics = [];
      for (const el of doc.querySelectorAll("div.item")) {
        const link = el.querySelector("a.tile[href]");
        const titleEl = el.querySelector(".item-link-text");
        if (!link || !titleEl) continue;
        const href = link.attributes["href"];
        if (!href) continue;
        const img = el.querySelector("img.item-img") || el.querySelector("img");
        const cover = img
          ? this.resolveUrl(img.attributes["data-original"] || img.attributes["src"])
          : "";
        comics.push(
          new Comic({
            id: this.toPath(href),
            title: String(titleEl.text || "").trim(),
            cover: cover,
          })
        );
      }
      const hasNext = allowPaging && comics.length >= 24;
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
      title: "最新作品",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Math.max(1, Number(page || 1));
        const url = p === 1 ? `${this.baseUrl}/` : `${this.baseUrl}/page/${p}/`;
        return await this.parseMangaList(url, p, true);
      },
    },
  ];

  category = {
    title: "绅士会所",
    parts: [
      {
        name: "分类",
        type: "fixed",
        categories: ["全部", "R-15", "R-18"],
        itemType: "category",
        categoryParams: ["all", "r15", "r18"],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const p = Math.max(1, Number(page || 1));
      if (param === "r15" || param === "r18") {
        return await this.parseMangaList(`${this.baseUrl}/sort/${param}.html`, p, false);
      }
      if (param && param.startsWith("tag:")) {
        const tag = encodeURIComponent(param.slice(4));
        const url = p > 1 ? `${this.baseUrl}/tag/${tag}/${p}/` : `${this.baseUrl}/tag/${tag}/`;
        return await this.parseMangaList(url, p, true);
      }
      const url = p === 1 ? `${this.baseUrl}/` : `${this.baseUrl}/page/${p}/`;
      return await this.parseMangaList(url, p, true);
    },
    optionList: [],
  };

  search = {
    load: async (keyword, options, page) => {
      const p = Math.max(1, Number(page || 1));
      const q = String(keyword || "").trim();
      if (q !== "") {
        const base = `${this.baseUrl}/search/${encodeURIComponent(q)}`;
        const url = p > 1 ? `${base}/${p}/` : `${base}/`;
        return await this.parseMangaList(url, p, true);
      }
      const sortOpt = options && options[0] ? options[0] : "all";
      if (sortOpt === "r15" || sortOpt === "r18") {
        return await this.parseMangaList(`${this.baseUrl}/sort/${sortOpt}.html`, p, false);
      }
      const url = p === 1 ? `${this.baseUrl}/` : `${this.baseUrl}/page/${p}/`;
      return await this.parseMangaList(url, p, true);
    },
    optionList: [
      {
        label: "分类",
        options: ["all-全部", "r15-R-15", "r18-R-18"],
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
      try {
        const htmlTitleEl = doc.querySelector("title");
        const rawTitle = htmlTitleEl ? String(htmlTitleEl.text || "") : "";
        const title = rawTitle.split(" - 绅士会所")[0].trim();

        const contentEl = doc.querySelector(".content") || doc;
        const firstImg = contentEl.querySelector("img.post-item-img[data-original]") ||
          contentEl.querySelector("img.post-item-img");
        const cover = firstImg
          ? this.resolveUrl(firstImg.attributes["data-original"] || firstImg.attributes["src"])
          : "";

        const tagLinks = contentEl.querySelectorAll("a[href*='/tag/']");
        const tagNames = tagLinks
          .map((a) => String(a.text || "").trim())
          .filter(Boolean);
        const author = tagNames.length > 0 ? tagNames[0] : "";

        const contentText = String(contentEl.text || "");
        const viewsMatch = /浏览[：:]\s*(\d+)次/.exec(contentText);
        const description = viewsMatch ? `浏览量：${viewsMatch[1]}次` : "";
        const status = path.includes("/r18/") ? "已完结" : "连载中";

        const chapters = new Map();
        chapters.set(path, "章节 1");

        const tags = {};
        if (author) tags["作者"] = [author];
        tags["状态"] = [status];
        if (tagNames.length > 0) tags["标签"] = tagNames;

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
        for (const a of doc.querySelectorAll(".content a.gallery-item[href]")) {
          const src = this.resolveUrl(a.attributes["href"]);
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
      if (namespace === "标签" || namespace === "作者") {
        return {
          action: "category",
          keyword: tag,
          param: `tag:${tag}`,
        };
      }
      return {
        action: "search",
        keyword: tag,
      };
    },
  };
}
