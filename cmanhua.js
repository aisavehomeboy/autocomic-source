/** @type {import('./_venera_.js')} */
class CManhua extends ComicSource {
  name = "CManhua";
  key = "cmanhua";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/cmanhua.js";

  settings = {
    domains: {
      title: "主域名",
      type: "input",
      default: "cmanhua.com",
    },
  };

  _lastListing = null;

  get baseUrl() {
    let domain = "cmanhua.com";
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

  resolveUrl(url, base) {
    if (!url) return "";
    const s = String(url).trim().replace(/&amp;/g, "&");
    if (!s) return "";
    if (s.startsWith("//")) return "https:" + s;
    if (/^https?:\/\//i.test(s)) return s;
    if (s.startsWith("/")) return this.baseUrl + s;
    if (s.startsWith("?")) {
      const ref = String(base || this.baseUrl + "/Browse").split("?")[0];
      return ref + s;
    }
    return this.baseUrl + "/" + s.replace(/^\.\//, "");
  }

  browseUrl(sort, status) {
    let url = `${this.baseUrl}/Browse?orderBy=${encodeURIComponent(sort || "views_desc")}`;
    if (status) {
      url += `&status=${encodeURIComponent(status)}`;
    }
    return url;
  }

  extractPostBackTarget(href) {
    if (!href) return null;
    const match = /__doPostBack\('([^']+)'/.exec(String(href));
    return match ? match[1] : null;
  }

  findNextPageTarget(doc) {
    for (const a of doc.querySelectorAll("a[id^='MainContent_rptPager_lnkPage']")) {
      if (String(a.text || "").trim() === ">") {
        return this.extractPostBackTarget(a.attributes["href"]);
      }
    }
    return null;
  }

  async postBack(doc, target, currentUrl) {
    const form = doc.querySelector("form#ctl01");
    if (!form) throw "Form #ctl01 not found";
    const pairs = [];
    const pushField = (name, value) => {
      pairs.push(encodeURIComponent(name) + "=" + encodeURIComponent(value == null ? "" : String(value)));
    };
    pushField("__EVENTTARGET", target);

    for (const input of form.querySelectorAll("input[name]")) {
      const name = String(input.attributes["name"] || "");
      if (!name || name === "__EVENTTARGET") continue;
      const type = String(input.attributes["type"] || "").toLowerCase();
      if (type === "submit" || type === "button" || type === "image" || type === "file") {
        continue;
      }
      if (type === "checkbox" || type === "radio") {
        if (input.attributes["checked"] !== undefined) {
          pushField(name, input.attributes["value"] || "");
        }
      } else {
        pushField(name, input.attributes["value"] || "");
      }
    }

    for (const sel of form.querySelectorAll("select[name]")) {
      const name = String(sel.attributes["name"] || "");
      if (!name) continue;
      let selectedOpt = null;
      for (const opt of sel.querySelectorAll("option")) {
        if (opt.attributes["selected"] !== undefined) {
          selectedOpt = opt;
          break;
        }
      }
      if (!selectedOpt) selectedOpt = sel.querySelector("option");
      pushField(name, selectedOpt ? selectedOpt.attributes["value"] || "" : "");
    }

    const actionAttr = form.attributes["action"] || "";
    const postUrl = this.resolveUrl(actionAttr, currentUrl) || currentUrl;
    const res = await Network.post(
      postUrl,
      {
        ...this.headers,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      pairs.join("&")
    );
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    return res.body;
  }

  async fetchMangaList(url, page) {
    const targetPage = Math.max(1, Number(page || 1));
    let current = 1;
    let html = "";

    if (
      this._lastListing &&
      this._lastListing.url === url &&
      this._lastListing.page <= targetPage
    ) {
      current = this._lastListing.page;
      html = this._lastListing.html;
    } else {
      const res = await Network.get(url, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      html = res.body;
    }

    while (current < targetPage) {
      const doc = new HtmlDocument(html);
      let nextTarget = null;
      try {
        nextTarget = this.findNextPageTarget(doc);
      } finally {
        doc.dispose();
      }
      if (!nextTarget) {
        return { comics: [], maxPage: current };
      }
      const nextHtml = await this.postBackFromHtml(html, nextTarget, url);
      html = nextHtml;
      current++;
    }

    this._lastListing = { url: url, page: current, html: html };

    const doc = new HtmlDocument(html);
    try {
      const comics = [];
      for (const el of doc.querySelectorAll("#browseSection a[href^='/comic/']")) {
        const href = String(el.attributes["href"] || "");
        const slug = href.split("/").filter(Boolean)[1];
        if (!slug) continue;
        const titleEl = el.querySelector(".comic-title");
        const title = titleEl ? String(titleEl.text || "").trim() : slug;
        const img = el.querySelector("img");
        const cover = img ? this.resolveUrl(img.attributes["src"]) : "";
        comics.push(
          new Comic({
            id: slug,
            title: title,
            cover: cover,
          })
        );
      }
      const hasNext = this.findNextPageTarget(doc) !== null;
      return {
        comics: comics,
        maxPage: hasNext ? current + 1 : current,
      };
    } finally {
      doc.dispose();
    }
  }

  async postBackFromHtml(html, target, currentUrl) {
    const doc = new HtmlDocument(html);
    try {
      return await this.postBack(doc, target, currentUrl);
    } finally {
      doc.dispose();
    }
  }

  explore = [
    {
      title: "热门漫画",
      type: "multiPageComicList",
      load: async (page) => {
        return await this.fetchMangaList(this.browseUrl("views_desc", ""), page);
      },
    },
    {
      title: "最新更新",
      type: "multiPageComicList",
      load: async (page) => {
        return await this.fetchMangaList(this.browseUrl("updated_desc", ""), page);
      },
    },
  ];

  category = {
    title: "CManhua",
    parts: [
      {
        name: "排序",
        type: "fixed",
        categories: ["更新时间", "浏览量", "收藏数", "章节数"],
        itemType: "category",
        categoryParams: ["updated_desc", "views_desc", "bookmark_desc", "chapter_desc"],
      },
      {
        name: "状态",
        type: "fixed",
        categories: ["连载中", "已完结", "休刊"],
        itemType: "category",
        categoryParams: ["status:ongoing", "status:completed", "status:hiatus"],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      let sort = options && options[0] ? options[0] : "updated_desc";
      let status = options && options[1] && options[1] !== "all" ? options[1] : "";
      if (param && param.startsWith("status:")) {
        status = param.slice(7);
      } else if (param) {
        sort = param;
      }
      return await this.fetchMangaList(this.browseUrl(sort, status), page);
    },
    optionList: [
      {
        label: "排序",
        options: [
          "updated_desc-更新时间",
          "views_desc-浏览量",
          "bookmark_desc-收藏数",
          "chapter_desc-章节数",
        ],
      },
      {
        label: "状态",
        options: ["all-全部", "ongoing-连载中", "completed-已完结", "hiatus-休刊"],
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim();
      if (q !== "") {
        const res = await Network.get(
          `${this.baseUrl}/Modules/Search/SearchHandler.ashx?q=${encodeURIComponent(q)}`,
          this.headers
        );
        if (res.status !== 200) throw `Invalid status code: ${res.status}`;
        const list = JSON.parse(res.body);
        const comics = (Array.isArray(list) ? list : []).map(
          (item) =>
            new Comic({
              id: String(item.slug || ""),
              title: String(item.title || ""),
              cover: this.resolveUrl(item.cover),
            })
        );
        return { comics: comics, maxPage: 1 };
      }
      const sort = options && options[0] ? options[0] : "updated_desc";
      const status = options && options[1] && options[1] !== "all" ? options[1] : "";
      return await this.fetchMangaList(this.browseUrl(sort, status), page);
    },
    optionList: [
      {
        label: "排序",
        options: [
          "updated_desc-更新时间",
          "views_desc-浏览量",
          "bookmark_desc-收藏数",
          "chapter_desc-章节数",
        ],
      },
      {
        label: "状态",
        options: ["all-全部", "ongoing-连载中", "completed-已完结", "hiatus-休刊"],
      },
    ],
    enableTagsSuggestions: false,
  };

  parseChaptersFromHtml(html, chapters, seen) {
    const doc = new HtmlDocument(html);
    try {
      for (const el of doc.querySelectorAll("li.cd-chapter-item")) {
        const link = el.querySelector("a.cd-chapter-link");
        if (!link) continue;
        const href = String(link.attributes["href"] || "").replace(/&amp;/g, "&");
        const idMatch = /[?&]id=([^&]+)/.exec(href);
        if (!idMatch) continue;
        const chId = idMatch[1];
        if (seen.has(chId)) continue;
        seen.add(chId);
        const rawText = String(link.text || "").trim();
        const chMatch = /^\D*?(\d+(?:\.\d+)?)\s*:\s*(.*)$/.exec(rawText);
        const name = chMatch ? `Chapter ${chMatch[1]}: ${chMatch[2]}` : rawText;
        chapters.set(`/ReadComic?id=${chId}`, name || chId);
      }
    } finally {
      doc.dispose();
    }
  }

  comic = {
    loadInfo: async (id) => {
      const slug = String(id).replace(/^\/?comic\//, "").replace(/^\/+/, "");
      const comicUrl = `${this.baseUrl}/comic/${slug}`;
      const res = await Network.get(comicUrl, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;

      let title = "";
      let author = "";
      let statusText = "";
      let genreTags = [];
      let description = "";
      let cover = "";
      const rangeTargets = [];

      const doc = new HtmlDocument(res.body);
      try {
        const titleEl = doc.querySelector("#MainContent_lblTitle");
        title = titleEl ? String(titleEl.text || "").trim() : slug;
        const authorEl = doc.querySelector("#MainContent_lblAuthor");
        author = authorEl ? String(authorEl.text || "").trim() : "";
        const statusEl = doc.querySelector("#MainContent_lblStatus");
        statusText = statusEl ? String(statusEl.text || "").trim() : "";
        genreTags = doc
          .querySelectorAll(".cd-tag")
          .map((t) => String(t.text || "").trim())
          .filter(Boolean);
        const descEl = doc.querySelector("#MainContent_lblDescription");
        const altEl = doc.querySelector("#MainContent_lblOtherName");
        description = descEl ? String(descEl.text || "").trim() : "";
        const alt = altEl ? String(altEl.text || "").trim() : "";
        if (alt) {
          description = description ? `${description}\n\nAlternative name: ${alt}` : `Alternative name: ${alt}`;
        }
        const coverEl = doc.querySelector("#MainContent_imgCover");
        cover = coverEl ? this.resolveUrl(coverEl.attributes["src"]) : "";

        for (const a of doc.querySelectorAll("#MainContent_ctl12 a[href*='rptChapterRanges']")) {
          if (Array.isArray(a.classNames) && a.classNames.includes("btn-primary")) continue;
          const target = this.extractPostBackTarget(a.attributes["href"]);
          if (target) rangeTargets.push(target);
        }
      } finally {
        doc.dispose();
      }

      const chapters = new Map();
      const seen = new Set();
      this.parseChaptersFromHtml(res.body, chapters, seen);
      for (const target of rangeTargets) {
        const rangeHtml = await this.postBackFromHtml(res.body, target, comicUrl);
        this.parseChaptersFromHtml(rangeHtml, chapters, seen);
      }

      const tags = {};
      if (author) tags["作者"] = [author];
      if (statusText) tags["状态"] = [statusText];
      if (genreTags.length > 0) tags["标签"] = genreTags;

      return new ComicDetails({
        title: title,
        subTitle: author,
        cover: cover,
        description: description,
        tags: tags,
        chapters: chapters,
        url: comicUrl,
      });
    },

    loadEp: async (comicId, epId) => {
      const epPath = String(epId || "").startsWith("/")
        ? String(epId)
        : `/ReadComic?id=${epId}`;
      const res = await Network.get(this.resolveUrl(epPath), this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const doc = new HtmlDocument(res.body);
      try {
        const images = [];
        for (const img of doc.querySelectorAll("img.chapter-image")) {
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
  };
}
