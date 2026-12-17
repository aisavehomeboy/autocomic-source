/** @type {import('./_venera_.js')} */
class Manhuashe extends ComicSource {
  name = "漫画社";
  key = "manhuashe";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/manhuashe.js";

  settings = {
    domains: {
      title: "主域名",
      type: "select",
      options: [
        { value: "https://www.311s.com", text: "www.311s.com" },
        { value: "https://www.m206.com", text: "www.m206.com" },
      ],
      default: "https://www.311s.com",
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
    let selected = "https://www.311s.com";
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

  async parseManga(url, page) {
    const p = Math.max(1, Number(page || 1));
    const res = await Network.get(url, this.headers);
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const doc = new HtmlDocument(res.body);
    try {
      const comics = [];
      for (const el of doc.querySelectorAll("div.comic-list > div.comic-item")) {
        const titleEl = el.querySelector("h3 a");
        const link = el.querySelector("a");
        if (!titleEl || !link) continue;
        const href = link.attributes["href"];
        if (!href) continue;
        const img = el.querySelector("img");
        const cover = img
          ? this.resolveUrl(img.attributes["src"] || img.attributes["data-src"])
          : "";
        comics.push(
          new Comic({
            id: this.toPath(href),
            title: String(titleEl.text || "").trim(),
            cover: cover,
          })
        );
      }
      const nextEl = doc.querySelector("div.pagination > a.next");
      const currentEl = doc.querySelector("div.pagination > a.on");
      const hasNext =
        nextEl !== null &&
        currentEl !== null &&
        nextEl.attributes["href"] !== currentEl.attributes["href"];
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
      title: "热门漫画",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Math.max(1, Number(page || 1));
        return await this.parseManga(`${this.baseUrl}/category/order/hits/page/${p}`, p);
      },
    },
    {
      title: "最新更新",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Math.max(1, Number(page || 1));
        return await this.parseManga(`${this.baseUrl}/category/order/addtime/page/${p}`, p);
      },
    },
  ];

  category = {
    title: "漫画社",
    parts: [
      {
        name: "排序",
        type: "fixed",
        categories: ["热门漫画", "最新更新"],
        itemType: "category",
        categoryParams: ["hits", "addtime"],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const p = Math.max(1, Number(page || 1));
      const order = param || (options && options[0]) || "hits";
      return await this.parseManga(`${this.baseUrl}/category/order/${order}/page/${p}`, p);
    },
    optionList: [
      {
        label: "排序",
        options: ["hits-热门漫画", "addtime-最新更新"],
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const p = Math.max(1, Number(page || 1));
      const q = String(keyword || "").trim();
      if (!q) {
        return await this.parseManga(`${this.baseUrl}/category/order/hits/page/${p}`, p);
      }
      return await this.parseManga(
        `${this.baseUrl}/search/${encodeURIComponent(q)}/${p}`,
        p
      );
    },
    optionList: [],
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
        const titleEl = doc.querySelector("div.comic-meta-info > h1");
        const title = titleEl ? String(titleEl.text || "").trim() : "";
        const coverEl = doc.querySelector("div.comic-cover-large > img");
        const cover = coverEl
          ? this.resolveUrl(coverEl.attributes["src"] || coverEl.attributes["data-src"])
          : "";

        let author = "";
        for (const stat of doc.querySelectorAll("div.comic-stats > div.stat-item")) {
          const text = String(stat.text || "").trim();
          if (text.includes("作者：")) {
            author = text.replace(/^.*作者：/, "").trim();
            break;
          }
        }

        const tagSpans = doc.querySelectorAll("div.comic-meta-info > div.comic-tags > span");
        const genreTags =
          tagSpans.length > 0
            ? String(tagSpans[0].text || "")
                .split(" ")
                .map((t) => t.trim())
                .filter(Boolean)
            : [];
        const status =
          tagSpans.length > 0
            ? String(tagSpans[tagSpans.length - 1].text || "").trim()
            : "";

        const descEl = doc.querySelector("div.comic-description > p");
        const description = descEl ? String(descEl.text || "").trim() : "";

        const chapters = new Map();
        for (const a of doc.querySelectorAll("#chapter-list > div.chapter-item > a")) {
          const href = a.attributes["href"];
          if (!href) continue;
          const chPath = this.toPath(href);
          const name = String(a.text || "").trim() || chPath;
          chapters.set(chPath, name);
        }

        const tags = {};
        if (author) tags["作者"] = [author];
        if (status) tags["状态"] = [status];
        if (genreTags.length > 0) tags["标签"] = genreTags;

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
      const res = await Network.get(this.resolveUrl(epId), this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const doc = new HtmlDocument(res.body);
      try {
        const images = [];
        for (const img of doc.querySelectorAll("div.comic-content > img")) {
          const src = this.resolveUrl(img.attributes["src"] || img.attributes["data-src"]);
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
      domains: ["www.311s.com", "www.m206.com"],
      linkToId: (url) => {
        const match = /^https?:\/\/[^/]+(\/comic_[^?#]+)/i.exec(String(url || ""));
        return match ? match[1] : null;
      },
    },
  };
}
