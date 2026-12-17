/** @type {import('./_venera_.js')} */
class Guazimanhua extends ComicSource {
  name = "瓜子漫画";
  key = "guazimanhua";
  version = "1.0.1";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/guazimanhua.js";
  recommendedPlatforms = ["android", "desktop", "cli"];
  webNote = "图床无 CORS 响应且触发浏览器 ORB 拦截，推荐使用 Android、桌面端或 CLI 阅读。";

  settings = {
    domains: {
      title: "主域名",
      type: "input",
      default: "www.guazimanhua.com",
    },
  };

  get baseUrl() {
    let domain = "www.guazimanhua.com";
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) domain = String(val).trim();
    } catch (_) {}
    if (!/^https?:\/\//i.test(domain)) domain = "https://" + domain;
    return domain.replace(/\/+$/, "");
  }

  get headers() {
    // Must use a desktop UA; mobile UA triggers an "app download" page for latest chapters.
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

  async fetchMangaList(url, page) {
    const p = Math.max(1, Number(page || 1));
    const res = await Network.get(url, this.headers);
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const doc = new HtmlDocument(res.body);
    try {
      const comics = [];
      for (const el of doc.querySelectorAll("article.card")) {
        const titleEl = el.querySelector("h3 a");
        const coverLink = el.querySelector("a.cover-wrap");
        if (!titleEl || !coverLink) continue;
        const href = coverLink.attributes["href"];
        if (!href) continue;
        const img = el.querySelector("img.cover") || el.querySelector("img");
        const cover = img ? this.resolveUrl(img.attributes["src"] || img.attributes["data-src"]) : "";
        const metaEl = el.querySelector("div.meta");
        const rawMeta = this.ownText(metaEl);
        const author = rawMeta ? rawMeta.split(" · ")[0].trim() : "";
        comics.push(
          new Comic({
            id: this.toPath(href),
            title: String(titleEl.text || "").trim(),
            subTitle: author,
            cover: cover,
          })
        );
      }
      let hasNext = false;
      for (const a of doc.querySelectorAll("nav.pager a")) {
        if (String(a.text || "").trim() === ">") {
          hasNext = true;
          break;
        }
      }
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
      title: "人气漫画",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Math.max(1, Number(page || 1));
        return await this.fetchMangaList(
          `${this.baseUrl}/category.php?sort=hits&page=${p}`,
          p
        );
      },
    },
    {
      title: "最新更新",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Math.max(1, Number(page || 1));
        return await this.fetchMangaList(
          `${this.baseUrl}/category.php?sort=update&page=${p}`,
          p
        );
      },
    },
  ];

  category = {
    title: "瓜子漫画",
    parts: [
      {
        name: "分类",
        type: "fixed",
        categories: [
          "全部",
          "耽美",
          "恋爱",
          "校园",
          "霸总",
          "都市",
          "穿越",
          "古风",
          "玄幻",
          "奇幻",
          "科幻",
          "灵异",
          "动作",
          "悬疑",
          "冒险",
          "搞笑",
          "热血",
          "恐怖",
          "系统",
          "逆袭",
          "脑洞",
          "复仇",
          "真人",
          "其它",
        ],
        itemType: "category",
        categoryParams: [
          "0",
          "41",
          "9",
          "29",
          "5",
          "42",
          "8",
          "23",
          "25",
          "31",
          "22",
          "21",
          "54",
          "11",
          "30",
          "15",
          "13",
          "14",
          "148",
          "97",
          "55",
          "61",
          "17",
          "27",
        ],
      },
      {
        name: "地区",
        type: "fixed",
        categories: ["大陆", "欧美", "港台", "日韩", "国漫"],
        itemType: "category",
        categoryParams: ["city:42", "city:43", "city:77", "city:78", "city:338"],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const p = Math.max(1, Number(page || 1));
      let cid = "0";
      let city = options && options[0] ? options[0] : "0";
      const audience = options && options[1] ? options[1] : "0";
      const isEnd = options && options[2] ? options[2] : "0";
      const sort = options && options[3] ? options[3] : "hits";

      if (param && param.startsWith("city:")) {
        city = param.slice(5);
      } else if (param) {
        cid = param;
      }

      const query = {
        sort: sort,
        page: p,
      };
      if (cid !== "0") query.cid = cid;
      if (city !== "0") query.city = city;
      if (audience !== "0") query.audience = audience;
      if (isEnd !== "0") query.is_end = isEnd;

      return await this.fetchMangaList(
        `${this.baseUrl}/category.php?${this.buildQuery(query)}`,
        p
      );
    },
    optionList: [
      {
        label: "地区",
        options: ["0-全部", "42-大陆", "43-欧美", "77-港台", "78-日韩", "338-国漫"],
      },
      {
        label: "受众",
        options: ["0-全部", "1-男频", "2-女频"],
      },
      {
        label: "进度",
        options: ["0-全部", "2-连载中", "1-已完结"],
      },
      {
        label: "排序",
        options: ["hits-人气", "daily-今日热门", "update-更新", "score-评分"],
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const p = Math.max(1, Number(page || 1));
      const q = String(keyword || "").trim();
      const cid = options && options[0] ? options[0] : "0";
      const city = options && options[1] ? options[1] : "0";
      const audience = options && options[2] ? options[2] : "0";
      const isEnd = options && options[3] ? options[3] : "0";
      const sort = options && options[4] ? options[4] : "hits";

      const query = {
        sort: sort,
        page: p,
      };
      if (q) query.keyword = q;
      if (cid !== "0") query.cid = cid;
      if (city !== "0") query.city = city;
      if (audience !== "0") query.audience = audience;
      if (isEnd !== "0") query.is_end = isEnd;

      return await this.fetchMangaList(
        `${this.baseUrl}/category.php?${this.buildQuery(query)}`,
        p
      );
    },
    optionList: [
      {
        label: "分类",
        options: [
          "0-全部",
          "41-耽美",
          "9-恋爱",
          "29-校园",
          "5-霸总",
          "42-都市",
          "8-穿越",
          "23-古风",
          "25-玄幻",
          "31-奇幻",
          "22-科幻",
          "21-灵异",
          "54-动作",
          "11-悬疑",
          "30-冒险",
          "15-搞笑",
          "13-热血",
          "14-恐怖",
          "148-系统",
          "97-逆袭",
          "55-脑洞",
          "61-复仇",
          "17-真人",
          "27-其它",
        ],
      },
      {
        label: "地区",
        options: ["0-全部", "42-大陆", "43-欧美", "77-港台", "78-日韩", "338-国漫"],
      },
      {
        label: "受众",
        options: ["0-全部", "1-男频", "2-女频"],
      },
      {
        label: "进度",
        options: ["0-全部", "2-连载中", "1-已完结"],
      },
      {
        label: "排序",
        options: ["hits-人气", "daily-今日热门", "update-更新", "score-评分"],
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
        const titleEl = doc.querySelector("div.mobile-comic-title");
        const title = titleEl ? String(titleEl.text || "").trim() : "";
        const coverEl = doc.querySelector("img.mobile-comic-cover");
        const cover = coverEl ? this.resolveUrl(coverEl.attributes["src"]) : "";
        const descEl = doc.querySelector("p.mobile-comic-desc");
        const description = descEl ? String(descEl.text || "").trim() : "";
        const tagsEl = doc.querySelector("p.mobile-comic-tags");
        const genreTags = tagsEl
          ? String(tagsEl.text || "")
              .split("/")
              .map((g) => g.trim())
              .filter(Boolean)
          : [];

        let author = "";
        for (const item of doc.querySelectorAll("div.cinema-strip > div")) {
          const span = item.querySelector("span");
          if (span && String(span.text || "").trim() === "作者") {
            const b = item.querySelector("b");
            if (b) author = String(b.text || "").trim();
            break;
          }
        }

        const metaEl = doc.querySelector("p.mobile-comic-meta");
        const meta = metaEl ? String(metaEl.text || "") : "";
        let status = "";
        if (meta.includes("完结")) status = "已完结";
        else if (meta.includes("连载")) status = "连载中";

        const chapters = new Map();
        for (const el of doc.querySelectorAll(
          "section.mobile-comic-all-chapters div.mobile-chapter-grid a"
        )) {
          const href = el.attributes["href"];
          if (!href) continue;
          const chPath = this.toPath(href);
          const name = String(el.text || "").trim() || chPath;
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
        for (const img of doc.querySelectorAll("section[data-reader-images] img")) {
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
      domains: ["guazimanhua.com", "www.guazimanhua.com"],
      linkToId: (url) => {
        const match = /^https?:\/\/[^/]+(\/comic\.php[^#]*)/i.exec(String(url || ""));
        return match ? match[1] : null;
      },
    },
  };
}
