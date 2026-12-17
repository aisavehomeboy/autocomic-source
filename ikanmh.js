/** @type {import('./_venera_.js')} */
class Ikanmh extends ComicSource {
  name = "漫小肆韓漫";
  key = "ikanmh";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/ikanmh.js";

  settings = {
    domains: {
      title: "主域名",
      type: "select",
      options: [
        { value: "https://ikanmh.xyz", text: "ikanmh.xyz" },
        { value: "https://ikanmh.cc", text: "ikanmh.cc" },
        { value: "https://www.jjmhw12.top", text: "www.jjmhw12.top" },
      ],
      default: "https://ikanmh.xyz",
    },
    customDomain: {
      title: "自定义域名（优先）",
      type: "input",
      default: "",
    },
  };

  get baseUrl() {
    let custom = "";
    try {
      custom = String(this.loadSetting("customDomain") || "").trim();
    } catch (_) {}
    if (custom) {
      if (!/^https?:\/\//i.test(custom)) custom = "https://" + custom;
      return custom.replace(/\/+$/, "");
    }
    let selected = "https://ikanmh.xyz";
    try {
      const val = this.loadSetting("domains");
      if (val) selected = String(val).trim();
    } catch (_) {}
    if (!/^https?:\/\//i.test(selected)) selected = "https://" + selected;
    return selected.replace(/\/+$/, "");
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

  extractBgCover(style) {
    if (!style) return "";
    const m = /url\(\s*['"]?([^'")]+)['"]?\s*\)/i.exec(String(style));
    if (!m || !m[1]) return "";
    return this.resolveUrl(m[1].replace(/&amp;/g, "&").replace(/&amp;/g, "&"));
  }

  parseMhListCards(doc) {
    const comics = [];
    for (const item of doc.querySelectorAll("ul.mh-list > li")) {
      const link =
        item.querySelector("h2.title a[href]") ||
        item.querySelector("a[href^='/book/']") ||
        item.querySelector("a[href]");
      if (!link) continue;
      const href = link.attributes["href"];
      if (!href) continue;
      const title = String(link.attributes["title"] || link.text || "").trim();
      if (!title) continue;
      const bgEl = item.querySelector("p.mh-cover");
      let cover = bgEl ? this.extractBgCover(bgEl.attributes["style"]) : "";
      if (!cover) {
        const img = item.querySelector("img[data-original]") || item.querySelector("img");
        cover = img
          ? this.resolveUrl(img.attributes["data-original"] || img.attributes["src"])
          : "";
      }
      comics.push(
        new Comic({
          id: this.toPath(href),
          title: title,
          cover: cover,
        })
      );
    }
    return comics;
  }

  parseMangaListCards(doc) {
    const mhComics = this.parseMhListCards(doc);
    if (mhComics.length > 0) return mhComics;

    const comics = [];
    for (const item of doc.querySelectorAll("ul.manga-list-2 > li")) {
      const link =
        item.querySelector(".manga-list-2-title a[href]") || item.querySelector("a[href]");
      if (!link) continue;
      const href = link.attributes["href"];
      if (!href) continue;
      const titleEl = item.querySelector(".manga-list-2-title");
      const title = String(link.text || (titleEl ? titleEl.text : "") || "").trim();
      if (!title) continue;
      const img = item.querySelector("img[data-original]") || item.querySelector("img");
      const cover = img
        ? this.resolveUrl(img.attributes["data-original"] || img.attributes["src"])
        : "";
      comics.push(
        new Comic({
          id: this.toPath(href),
          title: title,
          cover: cover,
        })
      );
    }
    return comics;
  }

  parseSearchCards(doc) {
    const mhComics = this.parseMhListCards(doc);
    if (mhComics.length > 0) return mhComics;

    const comics = [];
    for (const item of doc.querySelectorAll("ul.book-list > li")) {
      const link = item.querySelector("a[href]");
      if (!link) continue;
      const href = link.attributes["href"];
      if (!href) continue;
      const titleEl = item.querySelector("p.book-list-info-title");
      const title = titleEl ? String(titleEl.text || "").trim() : "";
      if (!title) continue;
      const img = item.querySelector("img.book-list-cover-img") || item.querySelector("img");
      const cover = img
        ? this.resolveUrl(img.attributes["data-original"] || img.attributes["src"])
        : "";
      comics.push(
        new Comic({
          id: this.toPath(href),
          title: title,
          cover: cover,
        })
      );
    }
    return comics;
  }

  hasNextPage(doc) {
    const nextEl =
      doc.querySelector(".pagination a#nextPage[href]") ||
      doc.querySelector(".pagination a[title='下一页'][href]") ||
      doc.querySelector("div.pagination a.paginate-btn[title='下一页']");
    if (!nextEl) return false;
    const href = String(nextEl.attributes["href"] || "").trim();
    return Boolean(href && href !== "#" && !href.startsWith("javascript:"));
  }

  async browseBooklist(page, tag, area, end) {
    const p = Math.max(1, Number(page || 1));
    let url = `${this.baseUrl}/booklist/?tag=${encodeURIComponent(tag || "全部")}&area=${encodeURIComponent(area || "-1")}&end=${encodeURIComponent(end || "-1")}`;
    if (p > 1) url += `&page=${p}`;
    const res = await Network.get(url, this.headers);
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const doc = new HtmlDocument(res.body);
    try {
      const comics = this.parseMangaListCards(doc);
      return {
        comics: comics,
        maxPage: this.hasNextPage(doc) ? p + 1 : p,
      };
    } finally {
      doc.dispose();
    }
  }

  explore = [
    {
      title: "热门漫画",
      type: "multiPageComicList",
      load: async (page) => {
        return await this.browseBooklist(page || 1, "全部", "-1", "-1");
      },
    },
    {
      title: "最新更新",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Math.max(1, Number(page || 1));
        const url = p > 1 ? `${this.baseUrl}/update?page=${p}` : `${this.baseUrl}/update`;
        const res = await Network.get(url, this.headers);
        if (res.status !== 200) throw `Invalid status code: ${res.status}`;
        const doc = new HtmlDocument(res.body);
        try {
          const comics = this.parseMangaListCards(doc);
          return {
            comics: comics,
            maxPage: this.hasNextPage(doc) ? p + 1 : p,
          };
        } finally {
          doc.dispose();
        }
      },
    },
  ];

  category = {
    title: "漫小肆韓漫",
    parts: [
      {
        name: "分类",
        type: "fixed",
        categories: [
          "全部",
          "青春",
          "性感",
          "长腿",
          "多人",
          "御姐",
          "巨乳",
          "新婚",
          "媳妇",
          "暧昧",
          "清纯",
          "调教",
          "少妇",
          "风骚",
          "同居",
          "淫乱",
          "好友",
          "女神",
          "诱惑",
          "偷情",
          "出轨",
          "正妹",
          "家教",
        ],
        itemType: "category",
        categoryParams: [
          "全部",
          "青春",
          "性感",
          "长腿",
          "多人",
          "御姐",
          "巨乳",
          "新婚",
          "媳妇",
          "暧昧",
          "清纯",
          "调教",
          "少妇",
          "风骚",
          "同居",
          "淫乱",
          "好友",
          "女神",
          "诱惑",
          "偷情",
          "出轨",
          "正妹",
          "家教",
        ],
      },
      {
        name: "地区",
        type: "fixed",
        categories: ["韩国", "日本", "台湾"],
        itemType: "category",
        categoryParams: ["area:1", "area:2", "area:3"],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      let tag = "全部";
      const optArea = options && options[0] ? options[0] : "all";
      const optEnd = options && options[1] ? options[1] : "all";
      let area = optArea === "all" ? "-1" : optArea;
      const end = optEnd === "all" ? "-1" : optEnd;

      if (param && param.startsWith("area:")) {
        area = param.slice(5);
      } else if (param) {
        tag = param;
      }
      return await this.browseBooklist(page || 1, tag, area, end);
    },
    optionList: [
      {
        label: "地区",
        options: ["all-全部", "1-韩国", "2-日本", "3-台湾"],
      },
      {
        label: "进度",
        options: ["all-全部", "0-连载中", "1-已完结"],
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim();
      if (q !== "") {
        const p = Math.max(1, Number(page || 1));
        const url =
          p > 1
            ? `${this.baseUrl}/search?keyword=${encodeURIComponent(q)}&page=${p}`
            : `${this.baseUrl}/search?keyword=${encodeURIComponent(q)}`;
        const res = await Network.get(url, this.headers);
        if (res.status !== 200) throw `Invalid status code: ${res.status}`;
        const doc = new HtmlDocument(res.body);
        try {
          return {
            comics: this.parseSearchCards(doc),
            maxPage: this.hasNextPage(doc) ? p + 1 : p,
          };
        } finally {
          doc.dispose();
        }
      }
      const tag = options && options[0] ? options[0] : "全部";
      const optArea = options && options[1] ? options[1] : "all";
      const optEnd = options && options[2] ? options[2] : "all";
      const area = optArea === "all" ? "-1" : optArea;
      const end = optEnd === "all" ? "-1" : optEnd;
      return await this.browseBooklist(page || 1, tag, area, end);
    },
    optionList: [
      {
        label: "分类",
        options: [
          "全部-全部",
          "青春-青春",
          "性感-性感",
          "长腿-长腿",
          "多人-多人",
          "御姐-御姐",
          "巨乳-巨乳",
          "新婚-新婚",
          "媳妇-媳妇",
          "暧昧-暧昧",
          "清纯-清纯",
          "调教-调教",
          "少妇-少妇",
          "风骚-风骚",
          "同居-同居",
          "淫乱-淫乱",
          "好友-好友",
          "女神-女神",
          "诱惑-诱惑",
          "偷情-偷情",
          "出轨-出轨",
          "正妹-正妹",
          "家教-家教",
        ],
      },
      {
        label: "地区",
        options: ["all-全部", "1-韩国", "2-日本", "3-台湾"],
      },
      {
        label: "进度",
        options: ["all-全部", "0-连载中", "1-已完结"],
      },
    ],
    enableTagsSuggestions: false,
  };

  comic = {
    loadInfo: async (id) => {
      let path = this.toPath(id);
      if (path.startsWith("/chapter/")) {
        const chRes = await Network.get(this.resolveUrl(path), this.headers);
        if (chRes.status !== 200) throw `Invalid status code: ${chRes.status}`;
        const chDoc = new HtmlDocument(chRes.body);
        try {
          const backLink =
            chDoc.querySelector("div.crumbs a.comic-name[href^='/book/']") ||
            chDoc.querySelector("a.view-fix-bottom-bar-item[href^='/book/']");
          if (backLink && backLink.attributes["href"]) {
            path = this.toPath(backLink.attributes["href"]);
          }
        } finally {
          chDoc.dispose();
        }
      }
      const fullUrl = this.resolveUrl(path);
      const res = await Network.get(fullUrl, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const doc = new HtmlDocument(res.body);
      try {
        const banner = doc.querySelector("section.banner_detail") || doc.querySelector("div.banner_detail_form");
        if (banner) {
          const infoBox = banner.querySelector("div.info") || banner;
          const titleEl = infoBox.querySelector("h1");
          const title = titleEl ? String(titleEl.text || "").trim() : "";
          const coverEl = banner.querySelector("div.cover img");
          const cover = coverEl
            ? this.resolveUrl(coverEl.attributes["data-original"] || coverEl.attributes["src"])
            : "";
          const descEl = infoBox.querySelector("p.content");
          const description = descEl ? String(descEl.text || "").trim() : "";

          let author = "";
          let alias = "";
          for (const el of infoBox.querySelectorAll("p.subtitle")) {
            const t = String(el.text || "").trim();
            if (t.startsWith("作者")) {
              author = t.replace(/^作者[:：\s]*/, "").trim();
            } else if (t.startsWith("别名")) {
              alias = t.replace(/^别名[:：\s]*/, "").trim();
            }
          }

          let status = "";
          let region = "";
          let updateTime = "";
          let genres = [];
          for (const block of infoBox.querySelectorAll("p.tip span.block")) {
            const t = String(block.text || "").trim();
            if (t.startsWith("状态")) {
              status = t.replace(/^状态[:：\s]*/, "").trim();
            } else if (t.startsWith("地区")) {
              const a = block.querySelector("a");
              region = (a ? String(a.text || "") : t.replace(/^地区[:：\s]*/, "")).trim();
            } else if (t.startsWith("更新时间")) {
              updateTime = t.replace(/^更新时间[:：\s]*/, "").trim();
            } else if (t.startsWith("标签")) {
              genres = block
                .querySelectorAll("a")
                .map((a) => String(a.text || "").trim())
                .filter(Boolean);
            }
          }

          const chapters = new Map();
          for (const el of doc.querySelectorAll("ul#detail-list-select a")) {
            const href = String(el.attributes["href"] || "").trim();
            if (!href || href === "#" || href.startsWith("javascript:")) continue;
            const chPath = this.toPath(href);
            const name = String(el.text || "").trim() || chPath;
            chapters.set(chPath, name);
          }

          const tags = {};
          if (author) tags["作者"] = [author];
          if (status) tags["状态"] = [status];
          if (region) tags["地区"] = [region];
          if (genres.length > 0) tags["标签"] = genres;

          return new ComicDetails({
            title: title,
            subtitle: author || undefined,
            cover: cover,
            description: alias && alias !== description ? `${alias}\n\n${description}` : description,
            tags: tags,
            chapters: chapters,
            updateTime: updateTime || undefined,
            url: fullUrl,
          });
        }

        // Legacy template fallback (ikanmh.cc / jjmhw12.top)
        const titleEl = doc.querySelector("p.detail-main-info-title");
        const title = titleEl ? String(titleEl.text || "").trim() : "";
        const coverEl = doc.querySelector(".detail-main-cover img");
        const cover = coverEl
          ? this.resolveUrl(coverEl.attributes["data-original"] || coverEl.attributes["src"])
          : "";
        const descEl = doc.querySelector("p.detail-desc");
        const description = descEl ? String(descEl.text || "").trim() : "";
        const genres = doc
          .querySelectorAll("p.detail-main-info-class a")
          .map((a) => String(a.text || "").trim())
          .filter(Boolean);

        let author = "";
        for (const el of doc.querySelectorAll("p.detail-main-info-author")) {
          if (this.ownText(el).startsWith("作者")) {
            const a = el.querySelector("a");
            if (a) author = String(a.text || "").trim();
            break;
          }
        }

        const statusEl = doc.querySelector("span.detail-list-title-1");
        const status = statusEl ? String(statusEl.text || "").trim() : "";
        const updateEl = doc.querySelector("span.detail-list-title-3");
        const updateTime = updateEl
          ? String(updateEl.text || "").replace(/更新\s*$/, "").trim()
          : "";

        const chapters = new Map();
        for (const el of doc.querySelectorAll("ul#detail-list-select a")) {
          const href = el.attributes["href"];
          if (!href) continue;
          const chPath = this.toPath(href);
          const name = String(el.text || "").trim() || chPath;
          chapters.set(chPath, name);
        }

        const tags = {};
        if (author) tags["作者"] = [author];
        if (status) tags["状态"] = [status];
        if (genres.length > 0) tags["标签"] = genres;

        return new ComicDetails({
          title: title,
          subTitle: author,
          cover: cover,
          description: description,
          tags: tags,
          chapters: chapters,
          updateTime: updateTime,
          url: fullUrl,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const images = [];
      let nextUrl = this.resolveUrl(epId);
      const visited = new Set();
      while (nextUrl && !visited.has(nextUrl) && visited.size < 100) {
        visited.add(nextUrl);
        const res = await Network.get(nextUrl, this.headers);
        if (res.status !== 200) throw `Invalid status code: ${res.status}`;
        const doc = new HtmlDocument(res.body);
        try {
          let imgs = doc.querySelectorAll("div.comicpage img");
          if (imgs.length === 0) {
            imgs = doc.querySelectorAll("#cp_img img[data-original]");
          }
          if (imgs.length === 0) {
            imgs = doc.querySelectorAll("#cp_img img");
          }
          for (const img of imgs) {
            const raw = img.attributes["data-original"] || img.attributes["src"] || "";
            const s = String(raw).trim();
            if (!s || s.startsWith("data:image/")) continue;
            const resolved = this.resolveUrl(s);
            if (resolved) images.push(resolved);
          }
          const nextEl = doc.querySelector("a#nextPage[href]");
          const href = nextEl ? String(nextEl.attributes["href"] || "").trim() : "";
          nextUrl =
            href && href !== "#" && !href.startsWith("javascript:") ? this.resolveUrl(href) : null;
        } finally {
          doc.dispose();
        }
      }
      return { images: images };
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
      domains: [
        "ikanmh.xyz",
        "www.ikanmh.xyz",
        "ikanmh.cc",
        "www.ikanmh.cc",
        "jjmhw12.top",
        "www.jjmhw12.top",
      ],
      linkToId: (url) => {
        const match = /^https?:\/\/[^/]+(\/(?:book|chapter)\/[^?#]+)/i.exec(String(url || ""));
        return match ? match[1] : null;
      },
    },
  };
}
