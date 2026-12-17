class Kanman extends ComicSource {
  name = "看漫画";
  key = "kanman";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/kanman.js";

  static BASE_URL = "https://www.kanman.com";
  static PAGE_SIZE = 48;
  static BUNDLE_SIZE = 4;

  _listingLastPage = null;
  _fullListEnds = {};
  _fullListStarts = {};

  init() {
    this._listingLastPage = null;
    this._fullListEnds = {};
    this._fullListStarts = {};
  }

  resolveUrl(base, raw) {
    if (!raw) return "";
    const str = String(raw).trim();
    if (!str) return "";
    if (/^https?:\/\//i.test(str)) return str;
    if (str.startsWith("//")) return "https:" + str;
    if (str.startsWith("/")) return Kanman.BASE_URL + str;
    const dir = base.replace(/[?#].*$/, "").replace(/\/[^/]*$/, "/");
    return dir + str;
  }

  normalizeComicId(id) {
    const raw = String(id || "").trim();
    const match = /(\d+)/.exec(raw);
    return match ? match[1] : raw;
  }

  async getText(url, headers) {
    const res = await Network.get(url, {
      Referer: `${Kanman.BASE_URL}/`,
      ...(headers || {}),
    });
    if (res.status !== 200) {
      throw `Invalid status code: ${res.status}`;
    }
    return String(res.body || "");
  }

  async getListingLastPage() {
    if (this._listingLastPage !== null) return this._listingLastPage;
    const html = await this.getText(`${Kanman.BASE_URL}/sort/all.html`);
    const doc = new HtmlDocument(html);
    try {
      let max = 1;
      for (const a of doc.querySelectorAll("div.J_pages a")) {
        const n = parseInt(String(a.text || "").trim(), 10);
        if (Number.isFinite(n) && n > max) {
          max = n;
        }
      }
      this._listingLastPage = max;
      return max;
    } finally {
      doc.dispose();
    }
  }

  async getListPage(sort, category, query, page) {
    const params = [
      `orderby=${encodeURIComponent(sort)}`,
      `search_key=${encodeURIComponent(query || "")}`,
      ...(category ? [`comic_sort=${encodeURIComponent(category)}`] : []),
      `page=${page}`,
      `size=${Kanman.PAGE_SIZE}`,
    ].join("&");
    const body = await this.getText(`${Kanman.BASE_URL}/api/getsortlist/?${params}`);
    const json = JSON.parse(body);
    const list = (json && json.data && json.data.data) || [];
    return list.map(
      (c) =>
        new Comic({
          id: String(c.comic_id),
          title: String(c.comic_name || ""),
          cover: String(c.cover_img || "").replace(/^http:\/\//i, "https://"),
        })
    );
  }

  async getListPages(sort, start, end) {
    const tasks = [];
    for (let p = start; p <= end; p++) {
      tasks.push(this.getListPage(sort, null, "", p));
    }
    return Promise.all(tasks);
  }

  async findFullListEnd(sort) {
    if (this._fullListEnds[sort] !== undefined) {
      return this._fullListEnds[sort];
    }
    let end = await this.getListingLastPage();
    while (end > 1) {
      const start = Math.max(end - Kanman.BUNDLE_SIZE + 1, 1);
      const pages = await this.getListPages(sort, start, end);
      let lastNonEmpty = -1;
      for (let i = pages.length - 1; i >= 0; i--) {
        if (pages[i].length > 0) {
          lastNonEmpty = i;
          break;
        }
      }
      if (lastNonEmpty >= 0) {
        const result = start + lastNonEmpty;
        this._fullListEnds[sort] = result;
        return result;
      }
      end = start - 1;
    }
    this._fullListEnds[sort] = 1;
    return 1;
  }

  async getFullList(page, sort) {
    const p = Number(page || 1);
    const lastPage = await this.findFullListEnd(sort);
    let start =
      p === 1
        ? 1
        : this._fullListStarts[`${sort}:${p}`] || (p - 1) * Kanman.BUNDLE_SIZE + 1;
    const comics = [];
    const seen = new Set();

    while (comics.length === 0 && start <= lastPage) {
      const end = Math.min(start + Kanman.BUNDLE_SIZE - 1, lastPage);
      const batch = await this.getListPages(sort, start, end);
      for (const list of batch) {
        for (const c of list) {
          if (!seen.has(c.id)) {
            seen.add(c.id);
            comics.push(c);
          }
        }
      }
      start = end + 1;
    }
    this._fullListStarts[`${sort}:${p + 1}`] = start;
    return {
      comics,
      maxPage: start <= lastPage ? p + 1 : p,
    };
  }

  explore = [
    {
      title: "看漫画 人气",
      type: "multiPageComicList",
      load: async (page) => {
        return this.getFullList(page, "click");
      },
    },
    {
      title: "看漫画 更新",
      type: "multiPageComicList",
      load: async (page) => {
        return this.getFullList(page, "date");
      },
    },
  ];

  category = {
    title: "看漫画",
    parts: [
      {
        name: "分类",
        type: "fixed",
        categories: [
          "全部",
          "热血",
          "冒险",
          "搞笑",
          "战争",
          "神魔",
          "悬疑",
          "社会",
          "恋爱",
          "吸血",
          "萝莉",
          "霸总",
          "玄幻",
          "古风",
          "历史",
          "漫改",
          "游戏",
          "穿越",
          "科幻",
          "都市",
          "武侠",
          "修真",
          "生活",
          "动作",
          "精品",
          "连载",
          "完结",
        ],
        itemType: "category",
        categoryParams: [
          "",
          "rexue",
          "maoxian",
          "gaoxiao",
          "zhanzhen",
          "shenmo",
          "xuanyi",
          "shehui",
          "lianai",
          "xixue",
          "luoli",
          "bazong",
          "xuanhuan",
          "gufeng",
          "lishi",
          "mangai",
          "youxi",
          "chuanyue",
          "kehuan",
          "dushi",
          "wuxia",
          "xiuzhen",
          "shenghuo",
          "dongzuo",
          "jingpin",
          "lianzai",
          "wanjie",
        ],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const p = Number(page || 1);
      const sort = (options && options[0]) || "click";
      if (!param) {
        return this.getFullList(p, sort);
      }
      const comics = await this.getListPage(sort, param, "", p);
      return {
        comics,
        maxPage: comics.length > 0 ? p + 1 : p,
      };
    },
    optionList: [
      {
        label: "排序",
        options: ["click-人气", "date-更新", "shoucang-收藏"],
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const p = Number(page || 1);
      const sort = (options && options[0]) || "click";
      const q = String(keyword || "").trim();
      if (!q) {
        return this.getFullList(p, sort);
      }
      const comics = await this.getListPage(sort, null, q, p);
      return {
        comics,
        maxPage: comics.length > 0 ? p + 1 : p,
      };
    },
    optionList: [
      {
        label: "排序",
        options: ["click-人气", "date-更新", "shoucang-收藏"],
      },
    ],
  };

  comic = {
    loadInfo: async (id) => {
      const comicId = this.normalizeComicId(id);
      const pageUrl = `${Kanman.BASE_URL}/${comicId}/`;
      const html = await this.getText(pageUrl);
      const doc = new HtmlDocument(html);
      try {
        const meta = (prop) => {
          const el = doc.querySelector(`meta[property="og:${prop}"]`);
          return el ? String(el.attributes["content"] || "").trim() : "";
        };

        const titleEl = doc.querySelector("div.description h1.title");
        const title = titleEl ? String(titleEl.text || "").trim() : meta("title");
        const cover = this.resolveUrl(pageUrl, meta("image"));
        const author = meta("novel:author");
        const categories = meta("novel:category")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const statusRaw = meta("novel:status");
        const status =
          statusRaw === "连载"
            ? "连载中"
            : statusRaw === "完结"
              ? "已完结"
              : statusRaw;
        const updateTime = meta("novel:update_time");

        const intro = doc.querySelector("div.mhjj");
        const descEl = intro ? intro.querySelector(".desc-box .content") : null;
        const updateDateEl = intro ? intro.querySelector(".update-date") : null;
        let description = descEl ? String(descEl.text || "").trim() : "";
        if (updateDateEl) {
          const upd = String(updateDateEl.text || "").trim();
          if (upd) {
            description = description ? `${description}\n更新：${upd}` : `更新：${upd}`;
          }
        }

        const chapters = new Map();
        for (const item of doc.querySelectorAll("#j_chapter_list > li.item")) {
          const locked = item.classNames.includes("lock");
          const a = item.querySelector("a");
          const nameEl = item.querySelector("p.name");
          if (!a || !nameEl) continue;
          const href = String(a.attributes["href"] || "").trim();
          const clean = href.replace(/^https?:\/\/[^/]+/i, "").replace(/^\/+|\/+$/g, "");
          const parts = clean.split("/");
          const file = parts[parts.length - 1] || "";
          const chapterNewId = file.replace(/\.html$/i, "");
          if (!chapterNewId) continue;
          const epKey = locked ? `locked:${chapterNewId}` : chapterNewId;
          const chName = (locked ? "🔒 " : "") + String(nameEl.text || "").trim();
          chapters.set(epKey, chName);
        }

        const tags = {};
        if (author) tags["作者"] = [author];
        if (status) tags["状态"] = [status];
        if (categories.length > 0) tags["标签"] = categories;

        return new ComicDetails({
          title,
          cover,
          description,
          tags,
          chapters,
          updateTime,
          url: pageUrl,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const id = this.normalizeComicId(comicId);
      const rawEp = String(epId || "").trim();
      if (rawEp.startsWith("locked:")) {
        throw "此章节为付费章节";
      }
      const chapterNewId = rawEp.replace(/^\/+|\/+$/g, "").split("/").pop().replace(/\.html$/i, "");
      const referer = `${Kanman.BASE_URL}/${id}/${chapterNewId}.html`;
      const url = `${Kanman.BASE_URL}/api/getchapterinfov2?comic_id=${encodeURIComponent(id)}&chapter_newid=${encodeURIComponent(chapterNewId)}`;
      const body = await this.getText(url, {
        Referer: referer,
        "Cache-Control": "no-cache",
      });
      const json = JSON.parse(body);
      const images =
        (json &&
          json.data &&
          json.data.current_chapter &&
          json.data.current_chapter.chapter_img_list) ||
        [];
      return {
        images: images.map((img) => String(img)).filter(Boolean),
      };
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: {
          Referer: `${Kanman.BASE_URL}/`,
        },
      };
    },

    link: {
      domains: ["www.kanman.com", "kanman.com", "m.kanman.com"],
      linkToId: (url) => {
        const match = /^https?:\/\/(?:www\.|m\.)?kanman\.com\/(\d+)\/?/i.exec(url);
        return match ? match[1] : null;
      },
    },
  };
}
