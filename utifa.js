/** @type {import('./_venera_.js')} */

function stripOriginAndQuery(url) {
  return String(url || "")
    .replace(/^https?:\/\/[^\/]+/i, "")
    .split("#")[0]
    .split("?")[0];
}

function encodeOptVal(val) {
  return String(val || "").replace(/-/g, "_DASH_");
}

function decodeOptVal(val) {
  return String(val || "").replace(/_DASH_/g, "-");
}

const UTIFA_PAGE_SIZE = 24;
const UTIFA_RESIGNED_TTL = 25 * 60 * 1000;

class Utifa extends ComicSource {
  name = "Utifa";

  key = "utifa";

  version = "1.0.1";

  minAppVersion = "1.0.0";

  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/utifa.js";

  recommendedPlatforms = ["android", "desktop", "cli"];

  webNote = "图片流接口在 Web 公共中继易超 15 秒超时，推荐使用 Android、桌面端或 CLI 阅读。";

  settings = {
    domains: {
      title: "域名",
      type: "input",
      default: "bx.yaimer.com",
    },
  };

  _categoryTree = null;
  _categoryTreeAt = 0;
  _resigned = null;

  get baseUrl() {
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) {
        return `https://${String(val).trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
      }
    } catch (e) {}
    return "https://bx.yaimer.com";
  }

  get apiUrl() {
    return `${this.baseUrl}/api`;
  }

  get headers() {
    return {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Referer: `${this.baseUrl}/`,
    };
  }

  parseApiResponse(body) {
    const json = JSON.parse(body);
    if (json && json.data !== undefined && json.data !== null) {
      return json.data;
    }
    throw (json && json.message) || "API error";
  }

  parseMangaDto(item) {
    const cover = item.cover ? `${this.apiUrl}${item.cover}` : "";
    return new Comic({
      id: String(item.id),
      title: String(item.title || "").trim(),
      subTitle: item.author ? String(item.author).trim() : "",
      cover: cover,
      tags: Array.isArray(item.genres) ? item.genres.map((g) => String(g)) : [],
      description: item.description ? String(item.description).trim() : "",
    });
  }

  async mangaList({ page = 1, keyword = null, orderBy = "views", order = "desc", theme = null, grade = null, updateStatus = null }) {
    const payload = {
      pageNum: Number(page || 1),
      pageSize: UTIFA_PAGE_SIZE,
      keyword: keyword || null,
      orderBy: orderBy || "views",
      order: order || "desc",
      theme: theme && theme !== "all" ? theme : null,
      grade: grade && grade !== "all" ? grade : null,
      updateStatus: updateStatus && updateStatus !== "all" ? updateStatus : null,
    };
    const res = await Network.post(
      `${this.apiUrl}/manga/common/list`,
      {
        ...this.headers,
        "Content-Type": "application/json",
      },
      JSON.stringify(payload)
    );
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const data = this.parseApiResponse(res.body);
    const records = Array.isArray(data.records) ? data.records : [];
    return {
      comics: records.map((r) => this.parseMangaDto(r)),
      maxPage: Number(data.pages) || 1,
    };
  }

  async fetchCategoryTree() {
    const now = Date.now();
    if (this._categoryTree && now - this._categoryTreeAt < 10 * 60 * 1000) {
      return this._categoryTree;
    }
    const res = await Network.get(`${this.apiUrl}/manga/common/categoryTree`, this.headers);
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const tree = this.parseApiResponse(res.body);
    this._categoryTree = Array.isArray(tree) ? tree : [];
    this._categoryTreeAt = now;
    return this._categoryTree;
  }

  explore = [
    {
      title: "Utifa",
      type: "multiPartPage",
      load: async () => {
        const [popular, latest] = await Promise.all([
          this.mangaList({ page: 1, orderBy: "views" }),
          this.mangaList({ page: 1, orderBy: "updateTime" }),
        ]);
        return [
          {
            title: "热门漫画",
            comics: popular.comics,
            viewMore: {
              page: "category",
              attributes: { category: "全部", param: "all" },
            },
          },
          {
            title: "最新更新",
            comics: latest.comics,
            viewMore: {
              page: "category",
              attributes: { category: "最新更新", param: "sort:updateTime" },
            },
          },
        ];
      },
    },
  ];

  category = {
    title: "Utifa",
    parts: [
      {
        name: "分类",
        type: "dynamic",
        loader: async () => {
          const tree = await this.fetchCategoryTree();
          const themeGroup = tree.find((c) => c.key === "theme") || tree[0];
          const items = [
            {
              label: "全部",
              target: {
                page: "category",
                attributes: { category: "全部", param: "all" },
              },
            },
          ];
          if (themeGroup && Array.isArray(themeGroup.value)) {
            for (const opt of themeGroup.value) {
              if (!opt || opt.value === "all") continue;
              items.push({
                label: String(opt.label || opt.value),
                target: {
                  page: "category",
                  attributes: {
                    category: String(opt.label || opt.value),
                    param: String(opt.value),
                  },
                },
              });
            }
          }
          return items;
        },
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const tree = await this.fetchCategoryTree();
      const nonThemeKeys = tree.filter((c) => c.key !== "theme").map((c) => c.key);

      let theme = param && param !== "all" && !param.startsWith("sort:") ? param : null;
      let orderBy = param && param.startsWith("sort:") ? param.slice(5) : "views";
      let order = "desc";
      let grade = null;
      let updateStatus = null;

      if (Array.isArray(options)) {
        for (let i = 0; i < nonThemeKeys.length && i < options.length; i++) {
          const key = nonThemeKeys[i];
          const rawVal = options[i] != null ? decodeOptVal(options[i]) : "";
          if (!rawVal || rawVal === "all") continue;
          if (key === "orderBy") orderBy = rawVal;
          else if (key === "grade") grade = rawVal;
          else if (key === "updateStatus") updateStatus = rawVal;
        }
        const orderOpt = options[nonThemeKeys.length];
        if (orderOpt === "asc" || orderOpt === "desc") {
          order = orderOpt;
        }
      }

      return this.mangaList({
        page: page || 1,
        orderBy,
        order,
        theme,
        grade,
        updateStatus,
      });
    },

    optionLoader: async (category, param) => {
      const tree = await this.fetchCategoryTree();
      const groups = [];
      for (const item of tree) {
        if (item.key === "theme") continue;
        const opts = Array.isArray(item.value) ? item.value : [];
        if (opts.length === 0) continue;
        groups.push({
          label: String(item.label || item.key),
          options: opts.map((o) => `${encodeOptVal(o.value)}-${o.label}`),
          default: item.key === "orderBy" && param === "sort:updateTime" ? "updateTime" : null,
        });
      }
      groups.push({
        label: "顺序",
        options: ["desc-降序", "asc-升序"],
      });
      return groups;
    },
  };

  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim();
      return this.mangaList({
        page: page || 1,
        keyword: q || null,
        orderBy: "views",
        order: "desc",
      });
    },
  };

  async getSignedChapterUrls(chapterId) {
    const now = Date.now();
    if (this._resigned && this._resigned.chapterId === chapterId && now - this._resigned.fetchedAt < UTIFA_RESIGNED_TTL) {
      return this._resigned.urls;
    }
    const res = await Network.get(
      `${this.apiUrl}/manga/common/getChapterList?chapterId=${encodeURIComponent(chapterId)}`,
      this.headers
    );
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const data = this.parseApiResponse(res.body);
    const list = Array.isArray(data.chapters) ? data.chapters : [];
    const urls = list.map((f) => `${this.apiUrl}${f.url}`);
    this._resigned = { chapterId, fetchedAt: now, urls };
    return urls;
  }

  comic = {
    loadInfo: async (id) => {
      const cleanId = String(id).replace(/^https?:\/\/[^\/]+\/manga\/detail\//i, "").replace(/^\/+|\/+$/g, "");
      const res = await Network.get(
        `${this.apiUrl}/manga/common/get?id=${encodeURIComponent(cleanId)}`,
        this.headers
      );
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const data = this.parseApiResponse(res.body);

      const chapters = new Map();
      const chList = Array.isArray(data.chapters) ? data.chapters : [];
      for (const ch of chList) {
        chapters.set(`ch_${ch.id}`, String(ch.title || ch.id));
      }

      const tags = {};
      if (data.author) tags["作者"] = [String(data.author).trim()];
      if (Array.isArray(data.genres) && data.genres.length > 0) {
        tags["标签"] = data.genres.map((g) => String(g));
      }
      if (data.updateStatus === "0") tags["状态"] = ["连载中"];
      else if (data.updateStatus === "1") tags["状态"] = ["已完结"];

      return new ComicDetails({
        title: String(data.title || "").trim(),
        subtitle: data.author ? String(data.author).trim() : "",
        cover: data.cover ? `${this.apiUrl}${data.cover}` : "",
        description: data.description || "",
        tags: tags,
        chapters: chapters,
        url: `${this.baseUrl}/manga/detail/${cleanId}`,
      });
    },

    loadEp: async (comicId, epId) => {
      const chapterId = String(epId || "").replace(/^ch_/, "");
      const urls = await this.getSignedChapterUrls(chapterId);
      return { images: urls };
    },

    onImageLoad: (url, comicId, epId) => {
      const chapterId = String(epId || "").replace(/^ch_/, "");
      const targetPath = stripOriginAndQuery(url);
      return {
        headers: this.headers,
        onLoadFailed: async () => {
          if (!chapterId) return null;
          this._resigned = null;
          const urls = await this.getSignedChapterUrls(chapterId);
          const refreshed = urls.find((u) => stripOriginAndQuery(u) === targetPath);
          if (!refreshed) return null;
          return {
            url: refreshed,
            headers: this.headers,
          };
        },
      };
    },

    link: {
      domains: ["bx.yaimer.com"],
      linkToId: (url) => {
        const m = /\/manga\/detail\/(\d+)/.exec(String(url || ""));
        return m ? m[1] : null;
      },
    },
  };
}
