/** @type {import('./_venera_.js')} */
class Longjinman extends ComicSource {
  name = "龙禁漫";
  key = "longjinman";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/longjinman.js";

  settings = {
    domains: {
      title: "主域名",
      type: "select",
      options: [
        { value: "https://long52.com", text: "long52.com" },
        { value: "https://long92.org", text: "long92.org" },
        { value: "https://long91.xyz", text: "long91.xyz" },
        { value: "https://long91.org", text: "long91.org" },
        { value: "https://long91.com", text: "long91.com" },
        { value: "https://long7.org", text: "long7.org" },
        { value: "https://long5.org", text: "long5.org" },
        { value: "https://longjm.org", text: "longjm.org" },
        { value: "https://52longjm.com", text: "52longjm.com" },
        { value: "https://long9.xyz", text: "long9.xyz" },
        { value: "https://long6.xyz", text: "long6.xyz" },
        { value: "https://long82.com", text: "long82.com" },
        { value: "https://long81.com", text: "long81.com" },
        { value: "https://long7.xyz", text: "long7.xyz" },
        { value: "https://longjm.com", text: "longjm.com" },
      ],
      default: "https://long52.com",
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
    let selected = "https://long52.com";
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

  decodeEntities(str) {
    if (!str) return "";
    let out = String(str);
    for (let i = 0; i < 2; i++) {
      out = out
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&nbsp;/g, " ")
        .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    }
    return out.trim();
  }

  listUrl(path, key, sort, status, page) {
    const p = Math.max(1, Number(page || 1));
    return `${this.baseUrl}/${path}/${encodeURIComponent(key)}/ob/${encodeURIComponent(sort)}/st/${encodeURIComponent(status)}/page/${p}`;
  }

  async getMangaList(url, page) {
    const p = Math.max(1, Number(page || 1));
    const res = await Network.get(url, this.headers);
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const doc = new HtmlDocument(res.body);
    try {
      const comics = [];
      for (const el of doc.querySelectorAll("a.module-poster-item")) {
        const href = el.attributes["href"];
        if (!href) continue;
        const titleEl = el.querySelector(".module-poster-item-title");
        const title = titleEl ? String(titleEl.text || "").trim() : "";
        if (!title) continue;
        const img = el.querySelector("img");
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
      const hasNext = doc.querySelector("#page a[title='下一页']") !== null;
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
        return await this.getMangaList(this.listUrl("bookcata", "all", "hits", "all", p), p);
      },
    },
    {
      title: "最新更新",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Math.max(1, Number(page || 1));
        return await this.getMangaList(this.listUrl("bookcata", "all", "time", "all", p), p);
      },
    },
  ];

  category = {
    title: "龙禁漫",
    parts: [
      {
        name: "分类",
        type: "fixed",
        categories: ["全部", "韩漫", "日漫", "3D漫画", "美女", "单本"],
        itemType: "category",
        categoryParams: ["all", "韩漫", "日漫", "3D漫画", "美女", "单本"],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const p = Math.max(1, Number(page || 1));
      const key = param || "all";
      const status = options && options[0] ? options[0] : "all";
      const sort = options && options[1] ? options[1] : "hits";
      return await this.getMangaList(this.listUrl("bookcata", key, sort, status, p), p);
    },
    optionList: [
      {
        label: "进度",
        options: ["all-全部", "completed-已完结", "serialized-更新中"],
      },
      {
        label: "排序",
        options: ["hits-按阅读", "time-按时间"],
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const p = Math.max(1, Number(page || 1));
      const q = String(keyword || "").trim();
      const cate = options && options[0] ? options[0] : "all";
      const status = options && options[1] ? options[1] : "all";
      const sort = options && options[2] ? options[2] : "hits";
      const url = q
        ? this.listUrl("search", q, sort, status, p)
        : this.listUrl("bookcata", cate, sort, status, p);
      return await this.getMangaList(url, p);
    },
    optionList: [
      {
        label: "分类",
        options: [
          "all-全部",
          "韩漫-韩漫",
          "日漫-日漫",
          "3D漫画-3D漫画",
          "美女-美女",
          "单本-单本",
        ],
      },
      {
        label: "进度",
        options: ["all-全部", "completed-已完结", "serialized-更新中"],
      },
      {
        label: "排序",
        options: ["hits-按阅读", "time-按时间"],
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
        const info = doc.querySelector(".module-info-main") || doc;
        const h1 = info.querySelector(".module-info-heading h1");
        const title = h1
          ? String(h1.text || "").trim().replace(/^《/, "").replace(/》$/, "")
          : "";
        const posterImg = doc.querySelector(".module-info-poster img");
        const cover = posterImg
          ? this.resolveUrl(posterImg.attributes["data-original"] || posterImg.attributes["src"])
          : "";

        const findItem = (label) => {
          for (const item of info.querySelectorAll(".module-info-item")) {
            const titleEl = item.querySelector(".module-info-item-title");
            if (titleEl && String(titleEl.text || "").trim() === label) {
              return item.querySelector(".module-info-item-content");
            }
          }
          return null;
        };

        const authorEl = findItem("作者：");
        const authors = authorEl
          ? authorEl
              .querySelectorAll("a")
              .map((a) => String(a.text || "").trim())
              .filter((t) => t && t !== "不知名作者")
          : [];
        const genres = info
          .querySelectorAll(".module-info-tag-link a")
          .map((a) => String(a.text || "").trim())
          .filter(Boolean);
        const descEl = info.querySelector(".module-info-introduction-content");
        const description = descEl ? String(descEl.text || "").trim() : "";

        const updateEl = findItem("更新：");
        const updateRaw = this.ownText(updateEl);
        const status = updateRaw.split(" ")[0] || "";

        const chapters = new Map();
        for (const a of doc.querySelectorAll("a.module-play-list-link")) {
          const href = a.attributes["href"];
          if (!href) continue;
          const chPath = this.toPath(href);
          const name = this.decodeEntities(a.text) || chPath;
          chapters.set(chPath, name);
        }

        const tags = {};
        if (authors.length > 0) tags["作者"] = authors;
        if (status) tags["状态"] = [status];
        if (genres.length > 0) tags["标签"] = genres;

        return new ComicDetails({
          title: title,
          subTitle: authors.join(", "),
          cover: cover,
          description: description,
          tags: tags,
          chapters: chapters,
          updateTime: updateRaw,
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
        for (const img of doc.querySelectorAll("#m_r_imgbox_0 img[data-src]")) {
          const src = this.resolveUrl(img.attributes["data-src"] || img.attributes["src"]);
          if (src) images.push(src);
        }
        if (images.length === 0) {
          for (const img of doc.querySelectorAll("#m_r_imgbox_0 img")) {
            const src = this.resolveUrl(img.attributes["data-src"] || img.attributes["src"]);
            if (src) images.push(src);
          }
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
      domains: [
        "long52.com",
        "long92.org",
        "long91.xyz",
        "long91.org",
        "long91.com",
        "long7.org",
        "long5.org",
        "longjm.org",
        "52longjm.com",
        "long9.xyz",
        "long6.xyz",
        "long82.com",
        "long81.com",
        "long7.xyz",
        "longjm.com",
      ],
      linkToId: (url) => {
        const match = /^https?:\/\/[^/]+(\/manhua\/\d+\.html)/i.exec(String(url || ""));
        return match ? match[1] : null;
      },
    },
  };
}
