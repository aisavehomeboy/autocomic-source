/** @type {import('./_venera_.js')} */
class BudingManhua extends ComicSource {
  name = "布丁漫画";
  key = "budingmanhua";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/budingmanhua.js";

  settings = {
    domains: {
      title: "主域名",
      type: "select",
      options: [
        { value: "https://hxy4.com", text: "hxy4.com" },
        { value: "https://qimeitj.com", text: "qimeitj.com" },
        { value: "https://hxy10.com", text: "hxy10.com" },
      ],
      default: "https://hxy4.com",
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
    let selected = "https://hxy4.com";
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

  buildQuery(params) {
    const parts = [];
    for (const k in params) {
      const v = params[k];
      if (v !== undefined && v !== null && v !== "") {
        parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(v)));
      }
    }
    return parts.join("&");
  }

  extractBgCover(style) {
    if (!style) return "";
    const m = /url\(\s*['"]?([^'")]+)['"]?\s*\)/i.exec(String(style));
    if (!m || !m[1]) return "";
    return this.resolveUrl(m[1].replace(/&amp;/g, "&").replace(/&amp;/g, "&"));
  }

  parseBookCards(doc) {
    const comics = [];
    const mhItems = doc.querySelectorAll("ul.mh-list > li");
    if (mhItems.length > 0) {
      for (const item of mhItems) {
        const link =
          item.querySelector("h2.title a[href]") ||
          item.querySelector("a[href^='/manhua/']") ||
          item.querySelector("a[href]");
        if (!link) continue;
        const href = link.attributes["href"];
        if (!href) continue;
        const title = String(link.attributes["title"] || link.text || "").trim();
        if (!title) continue;
        const bgEl = item.querySelector("p.mh-cover");
        let cover = bgEl ? this.extractBgCover(bgEl.attributes["style"]) : "";
        if (!cover) {
          const img = item.querySelector("img");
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

    for (const item of doc.querySelectorAll("ul.manga-list-2 li")) {
      const link = item.querySelector("p.manga-list-2-title a");
      if (!link) continue;
      const href = link.attributes["href"];
      if (!href) continue;
      const img = item.querySelector("img.manga-list-2-cover-img") || item.querySelector("img");
      const cover = img
        ? this.resolveUrl(img.attributes["src"] || img.attributes["data-original"])
        : "";
      comics.push(
        new Comic({
          id: this.toPath(href),
          title: String(link.text || "").trim(),
          cover: cover,
        })
      );
    }
    return comics;
  }

  hasNextListPage(doc) {
    const nextLink =
      doc.querySelector(".pagination a#nextPage[href]") ||
      doc.querySelector(".pagination a[title='下一页'][href]") ||
      doc.querySelector("ul.pagination li:last-child a[href]");
    const nextHref = nextLink ? String(nextLink.attributes["href"] || "") : "";
    return nextHref.includes("page=");
  }

  async fetchBookList(page, cate, area, status) {
    const p = Math.max(1, Number(page || 1));
    const qs = this.buildQuery({
      cate: cate || "",
      area: area || "",
      end: status || "",
      page: p,
    });
    const res = await Network.get(`${this.baseUrl}/booklist?${qs}`, this.headers);
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const doc = new HtmlDocument(res.body);
    try {
      const comics = this.parseBookCards(doc);
      return {
        comics: comics,
        maxPage: this.hasNextListPage(doc) ? p + 1 : p,
      };
    } finally {
      doc.dispose();
    }
  }

  parseEpPage(html) {
    const doc = new HtmlDocument(html);
    try {
      const pageImages = [];
      let imgs = doc.querySelectorAll("div.comicpage img");
      if (imgs.length === 0) {
        imgs = doc.querySelectorAll("div.readForm img");
      }
      for (const img of imgs) {
        const raw = img.attributes["data-original"] || img.attributes["src"] || "";
        const s = String(raw).trim();
        if (!s || s.startsWith("data:image/")) continue;
        const resolved = this.resolveUrl(s);
        if (resolved) pageImages.push(resolved);
      }
      const nextEl =
        doc.querySelector("a#nextPage[href]") ||
        doc.querySelector("a.view-bottom-bar-item[title='下一页'][href]");
      const href = nextEl ? String(nextEl.attributes["href"] || "").trim() : "";
      const nextUrl =
        href && href !== "#" && !href.startsWith("javascript:") ? this.resolveUrl(href) : null;
      return { pageImages, nextUrl };
    } finally {
      doc.dispose();
    }
  }

  explore = [
    {
      title: "更新榜",
      type: "multiPageComicList",
      load: async (page) => {
        return await this.fetchBookList(page || 1, null, null, null);
      },
    },
  ];

  category = {
    title: "布丁漫画",
    parts: [
      {
        name: "题材",
        type: "fixed",
        categories: [
          "全部",
          "恐怖",
          "科幻",
          "悬疑",
          "真人",
          "穿越",
          "战争",
          "后宫",
          "霸总",
          "搞笑",
          "生活",
          "恋爱",
          "校园",
          "修真",
          "玄幻",
          "热血",
        ],
        itemType: "category",
        categoryParams: [
          "",
          "恐怖",
          "科幻",
          "悬疑",
          "真人",
          "穿越",
          "战争",
          "后宫",
          "霸总",
          "搞笑",
          "生活",
          "恋爱",
          "校园",
          "修真",
          "玄幻",
          "热血",
        ],
      },
      {
        name: "地区",
        type: "fixed",
        categories: ["韩漫", "日漫", "国漫"],
        itemType: "category",
        categoryParams: ["area:3", "area:2", "area:1"],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      let cate = "";
      let area = options && options[0] && options[0] !== "all" ? options[0] : "";
      const status = options && options[1] && options[1] !== "all" ? options[1] : "";
      if (param && param.startsWith("area:")) {
        area = param.slice(5);
      } else if (param) {
        cate = param;
      }
      return await this.fetchBookList(page || 1, cate, area, status);
    },
    optionList: [
      {
        label: "地区",
        options: ["all-全部", "3-韩漫", "2-日漫", "1-国漫"],
      },
      {
        label: "进度",
        options: ["all-全部", "2-连载", "1-完结"],
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim();
      if (q !== "") {
        const p = Math.max(1, Number(page || 1));
        const searchUrl =
          p > 1
            ? `${this.baseUrl}/search?keyword=${encodeURIComponent(q)}&page=${p}`
            : `${this.baseUrl}/search?keyword=${encodeURIComponent(q)}`;
        const res = await Network.get(searchUrl, this.headers);
        if (res.status !== 200) throw `Invalid status code: ${res.status}`;
        const doc = new HtmlDocument(res.body);
        try {
          let comics = this.parseBookCards(doc);
          if (comics.length === 0) {
            for (const link of doc.querySelectorAll("div.book-list-cover a")) {
              const href = link.attributes["href"];
              if (!href) continue;
              const img = link.querySelector("img");
              const title = String(link.attributes["title"] || link.text || "").trim();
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
          }
          return {
            comics: comics,
            maxPage: this.hasNextListPage(doc) ? p + 1 : p,
          };
        } finally {
          doc.dispose();
        }
      }
      const cate = options && options[0] && options[0] !== "all" ? options[0] : "";
      const area = options && options[1] && options[1] !== "all" ? options[1] : "";
      const status = options && options[2] && options[2] !== "all" ? options[2] : "";
      return await this.fetchBookList(page || 1, cate, area, status);
    },
    optionList: [
      {
        label: "题材",
        options: [
          "all-全部",
          "恐怖-恐怖",
          "科幻-科幻",
          "悬疑-悬疑",
          "真人-真人",
          "穿越-穿越",
          "战争-战争",
          "后宫-后宫",
          "霸总-霸总",
          "搞笑-搞笑",
          "生活-生活",
          "恋爱-恋爱",
          "校园-校园",
          "修真-修真",
          "玄幻-玄幻",
          "热血-热血",
        ],
      },
      {
        label: "地区",
        options: ["all-全部", "3-韩漫", "2-日漫", "1-国漫"],
      },
      {
        label: "进度",
        options: ["all-全部", "2-连载", "1-完结"],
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
            chDoc.querySelector("div.crumbs a.comic-name[href^='/manhua/']") ||
            chDoc.querySelector("a.view-fix-bottom-bar-item[href^='/manhua/']");
          if (backLink && backLink.attributes["href"]) {
            path = this.toPath(backLink.attributes["href"]);
          }
        } finally {
          chDoc.dispose();
        }
      }
      const res = await Network.get(this.resolveUrl(path), this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const doc = new HtmlDocument(res.body);
      try {
        const banner = doc.querySelector("section.banner_detail") || doc.querySelector("div.banner_detail_form");
        if (banner) {
          const infoBox = banner.querySelector("div.info") || banner;
          const titleEl = infoBox.querySelector("h1");
          const title = titleEl ? String(titleEl.text || "").trim() : "";
          const coverEl = banner.querySelector("div.cover img");
          const rawCover = coverEl
            ? coverEl.attributes["data-original"] || coverEl.attributes["src"] || ""
            : "";
          const cover = rawCover
            ? this.resolveUrl(String(rawCover).replace(/&amp;/g, "&").replace(/&amp;/g, "&"))
            : "";

          let author = "";
          for (const el of infoBox.querySelectorAll("p.subtitle")) {
            const t = String(el.text || "").trim();
            if (t.startsWith("作者")) {
              author = t.replace(/^作者[:：\s]*/, "").trim();
            }
          }

          let status = "";
          let region = "";
          let updateTime = "";
          let genreTags = [];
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
              genreTags = block
                .querySelectorAll("a")
                .map((a) => String(a.text || "").trim())
                .filter(Boolean);
            }
          }

          const descEl = infoBox.querySelector("p.content");
          const description = descEl ? String(descEl.text || "").trim() : "";

          const chapters = new Map();
          for (const link of doc.querySelectorAll("ul#detail-list-select a")) {
            const href = String(link.attributes["href"] || "").trim();
            if (!href || href === "#" || href.startsWith("javascript:")) continue;
            const chPath = this.toPath(href);
            const name = String(link.text || "").trim() || chPath;
            chapters.set(chPath, name);
          }

          const tags = {};
          if (author) tags["作者"] = [author];
          if (status) tags["状态"] = [status];
          if (region) tags["地区"] = [region];
          if (genreTags.length > 0) tags["标签"] = genreTags;

          return new ComicDetails({
            title: title,
            subtitle: author || undefined,
            cover: cover,
            description: description,
            tags: tags,
            chapters: chapters,
            updateTime: updateTime || undefined,
            url: this.resolveUrl(path),
          });
        }

        // Legacy template fallback (qimeitj.com / hxy10.com)
        const titleEl = doc.querySelector("p.detail-main-info-title");
        const title = titleEl ? String(titleEl.text || "").trim() : "";
        const coverEl = doc.querySelector("div.detail-main-cover img");
        const cover = coverEl
          ? this.resolveUrl(coverEl.attributes["data-original"] || coverEl.attributes["src"])
          : "";

        let region = "";
        for (const el of doc.querySelectorAll("p.detail-main-info-author")) {
          if (String(el.text || "").includes("地区")) {
            const a = el.querySelector("a");
            if (a) region = String(a.text || "").trim();
            break;
          }
        }

        const genreTags = doc
          .querySelectorAll("p.detail-main-info-class a")
          .map((a) => String(a.text || "").trim())
          .filter(Boolean);

        const descEl = doc.querySelector("p.detail-desc");
        const description = descEl ? String(descEl.text || "").trim() : "";

        const updateEl = doc.querySelector("span.detail-list-title-3");
        const updateTime = updateEl
          ? String(updateEl.text || "").replace(/更新\s*$/, "").trim()
          : "";

        const chapters = new Map();
        for (const link of doc.querySelectorAll("#detail-list-select a")) {
          const href = link.attributes["href"];
          if (!href) continue;
          const chPath = this.toPath(href);
          const name = String(link.text || "").trim() || chPath;
          chapters.set(chPath, name);
        }

        const tags = {};
        if (region) tags["地区"] = [region];
        if (genreTags.length > 0) tags["标签"] = genreTags;

        return new ComicDetails({
          title: title,
          cover: cover,
          description: description,
          tags: tags,
          chapters: chapters,
          updateTime: updateTime,
          url: this.resolveUrl(path),
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const firstUrl = this.resolveUrl(epId);
      const firstRes = await Network.get(firstUrl, this.headers);
      if (firstRes.status !== 200) throw `Invalid status code: ${firstRes.status}`;
      const first = this.parseEpPage(firstRes.body);
      const images = first.pageImages.slice();

      let nextUrl = first.nextUrl;
      if (!nextUrl || nextUrl === firstUrl) {
        return { images };
      }

      // Fast parallel batching when pagination follows ?page=2(&id=...)
      const pageMatch = /[?&]page=2(?:&|$)/i.exec(nextUrl);
      if (pageMatch) {
        const visited = new Set([firstUrl]);
        const batchSize = 5;
        let currentPage = 2;
        const maxPages = 200;
        while (currentPage <= maxPages) {
          const batchNums = [];
          for (let i = 0; i < batchSize && currentPage + i <= maxPages; i++) {
            batchNums.push(currentPage + i);
          }
          const batchUrls = batchNums.map((p) => nextUrl.replace(/([?&]page=)\d+/i, `$1${p}`));
          const responses = await Promise.all(
            batchUrls.map((u) =>
              visited.has(u)
                ? Promise.resolve(null)
                : Network.get(u, this.headers).catch(() => null)
            )
          );
          let stop = false;
          for (let i = 0; i < responses.length; i++) {
            visited.add(batchUrls[i]);
            const r = responses[i];
            if (!r || r.status !== 200) {
              stop = true;
              break;
            }
            const parsed = this.parseEpPage(r.body);
            if (parsed.pageImages.length === 0) {
              stop = true;
              break;
            }
            for (const u of parsed.pageImages) images.push(u);
            if (!parsed.nextUrl || visited.has(parsed.nextUrl)) {
              stop = true;
              break;
            }
          }
          if (stop) break;
          currentPage += batchSize;
        }
        return { images };
      }

      const visited = new Set([firstUrl]);
      while (nextUrl && !visited.has(nextUrl) && visited.size < 200) {
        visited.add(nextUrl);
        const res = await Network.get(nextUrl, this.headers);
        if (res.status !== 200) throw `Invalid status code: ${res.status}`;
        const parsed = this.parseEpPage(res.body);
        for (const u of parsed.pageImages) images.push(u);
        nextUrl = parsed.nextUrl;
      }
      return { images };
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
      domains: ["hxy4.com", "qimeitj.com", "hxy10.com"],
      linkToId: (url) => {
        const match = /^https?:\/\/[^/]+(\/(?:manhua|chapter)\/[^?#]+)/i.exec(String(url || ""));
        return match ? match[1] : null;
      },
    },
  };
}
