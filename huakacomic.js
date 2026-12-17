/** @type {import('./_venera_.js')} */
class HuakaComic extends ComicSource {
  name = "花咔漫畫";
  key = "huakacomic";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/huakacomic.js";

  static LANGUAGES = {
    zh_cn: "简体中文",
    zh_tw: "繁体中文",
    ja: "日语",
    ko: "韩语",
    en: "英语",
    other: "其他",
  };

  settings = {
    domains: {
      title: "主域名",
      type: "input",
      default: "app.huakacomic.com",
    },
  };

  _cursors = new Map();

  get baseUrl() {
    let domain = "app.huakacomic.com";
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) domain = String(val).trim();
    } catch (_) {}
    if (!/^https?:\/\//i.test(domain)) domain = "https://" + domain;
    return domain.replace(/\/+$/, "");
  }

  get apiUrl() {
    return `${this.baseUrl}/api/bff`;
  }

  get siteUrl() {
    return `${this.baseUrl}/zh-CN`;
  }

  get headers() {
    return {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      Referer: this.baseUrl + "/",
    };
  }

  buildQueryPairs(pairs) {
    return pairs
      .filter((p) => p[1] !== undefined && p[1] !== null && p[1] !== "")
      .map((p) => encodeURIComponent(p[0]) + "=" + encodeURIComponent(String(p[1])))
      .join("&");
  }

  async fetchJson(url) {
    const res = await Network.get(url, {
      ...this.headers,
      "X-Requested-With": "XMLHttpRequest",
    });
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const parsed = JSON.parse(res.body);
    return parsed && parsed.data !== undefined ? parsed.data : parsed;
  }

  toComic(dto) {
    const cover = dto.thumbnailUrl
      ? String(dto.thumbnailUrl).replace("_thumb.", "_read.")
      : "";
    const authors = Array.isArray(dto.authors) ? dto.authors.join(", ") : "";
    const cats = Array.isArray(dto.categories) ? dto.categories : [];
    const tags = Array.isArray(dto.tags) ? dto.tags : [];
    const allTags = [];
    for (const t of cats.concat(tags)) {
      if (t && !allTags.includes(t)) allTags.push(t);
    }
    return new Comic({
      id: String(dto.id || dto.huaCode || ""),
      title: String(dto.title || ""),
      subTitle: authors,
      cover: cover,
      tags: allTags,
      description: dto.description ? String(dto.description) : "",
    });
  }

  async fetchPagedWithCursor(baseUrl, page) {
    const p = Math.max(1, Number(page || 1));
    let tokens = this._cursors.get(baseUrl);
    if (p === 1 || !tokens) {
      tokens = [""];
      this._cursors.set(baseUrl, tokens);
    }
    while (tokens.length < p) {
      const prevToken = tokens[tokens.length - 1];
      const url = prevToken
        ? `${baseUrl}&pageToken=${encodeURIComponent(prevToken)}`
        : baseUrl;
      const data = await this.fetchJson(url);
      if (!data.nextPageToken) {
        return { comics: [], maxPage: tokens.length };
      }
      tokens.push(String(data.nextPageToken));
    }
    const token = tokens[p - 1];
    const targetUrl = token
      ? `${baseUrl}&pageToken=${encodeURIComponent(token)}`
      : baseUrl;
    const data = await this.fetchJson(targetUrl);
    if (data.nextPageToken && tokens.length === p) {
      tokens.push(String(data.nextPageToken));
    }
    const list = Array.isArray(data.comics) ? data.comics : [];
    return {
      comics: list.map((c) => this.toComic(c)),
      maxPage: data.nextPageToken ? p + 1 : p,
    };
  }

  explore = [
    {
      title: "熱門漫畫",
      type: "multiPageComicList",
      loadNext: async (next) => {
        let url = `${this.apiUrl}/comics?pageSize=25&sort=most_read`;
        if (next) url += `&pageToken=${encodeURIComponent(next)}`;
        const data = await this.fetchJson(url);
        const list = Array.isArray(data.comics) ? data.comics : [];
        return {
          comics: list.map((c) => this.toComic(c)),
          next: data.nextPageToken ? String(data.nextPageToken) : null,
        };
      },
    },
    {
      title: "最近更新",
      type: "multiPageComicList",
      loadNext: async (next) => {
        let url = `${this.apiUrl}/comics?pageSize=25&sort=updated`;
        if (next) url += `&pageToken=${encodeURIComponent(next)}`;
        const data = await this.fetchJson(url);
        const list = Array.isArray(data.comics) ? data.comics : [];
        return {
          comics: list.map((c) => this.toComic(c)),
          next: data.nextPageToken ? String(data.nextPageToken) : null,
        };
      },
    },
  ];

  category = {
    title: "花咔漫畫",
    parts: [
      {
        name: "排序",
        type: "fixed",
        categories: ["最多阅读", "最近更新", "最多收藏", "最多点赞"],
        itemType: "category",
        categoryParams: [
          "sort:most_read",
          "sort:latest",
          "sort:most_bookmarked",
          "sort:most_liked",
        ],
      },
      {
        name: "分类",
        type: "dynamic",
        loader: async () => {
          const data = await this.fetchJson(`${this.apiUrl}/categories`);
          const categories = Array.isArray(data.categories) ? data.categories : [];
          return categories
            .filter((c) => c && c.title)
            .map((c) => ({
              label: String(c.title),
              target: {
                page: "category",
                attributes: {
                  category: String(c.title),
                  param: `cat:${c.title}`,
                },
              },
            }));
        },
      },
      {
        name: "语言",
        type: "fixed",
        categories: ["简体中文", "繁体中文", "日语", "韩语", "英语", "其他"],
        itemType: "category",
        categoryParams: [
          "lang:zh_cn",
          "lang:zh_tw",
          "lang:ja",
          "lang:ko",
          "lang:en",
          "lang:other",
        ],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      let sort = options && options[0] ? options[0] : "most_read";
      const finished = options && options[1] && options[1] !== "all" ? options[1] : "";
      let cat = "";
      let lang = "";

      if (param && param.startsWith("sort:")) {
        sort = param.slice(5);
      } else if (param && param.startsWith("cat:")) {
        cat = param.slice(4);
      } else if (param && param.startsWith("lang:")) {
        lang = param.slice(5);
      }

      if (!finished && !cat && !lang) {
        const listUrl = `${this.apiUrl}/comics?pageSize=25&sort=${encodeURIComponent(sort)}`;
        return await this.fetchPagedWithCursor(listUrl, page);
      }

      const pairs = [
        ["pageSize", "25"],
        ["sort", sort],
      ];
      if (finished) pairs.push(["finished", finished]);
      if (cat) pairs.push(["categories", cat]);
      if (lang) pairs.push(["languages", lang]);
      const searchUrl = `${this.apiUrl}/comic-search?${this.buildQueryPairs(pairs)}`;
      return await this.fetchPagedWithCursor(searchUrl, page);
    },
    optionList: [
      {
        label: "排序",
        options: [
          "most_read-最多阅读",
          "latest-最近更新",
          "most_bookmarked-最多收藏",
          "most_liked-最多点赞",
        ],
      },
      {
        label: "连载状态",
        options: ["all-全部", "false-连载中", "true-完结"],
      },
    ],
  };

  search = {
    loadNext: async (keyword, options, next) => {
      const q = String(keyword || "").trim();
      const sortOpt = options && options[0] ? options[0] : "relevance";
      const finished = options && options[1] && options[1] !== "all" ? options[1] : "";
      const langOpt = options && options[2] ? options[2] : "all";

      let langs = [];
      if (langOpt && langOpt !== "all") {
        if (langOpt.startsWith("[")) {
          try {
            const parsed = JSON.parse(langOpt);
            if (Array.isArray(parsed)) langs = parsed.filter(Boolean);
          } catch (_) {}
        } else {
          langs = [langOpt];
        }
      }

      let url = "";
      if (!q && !finished && langs.length === 0) {
        const listSort = sortOpt === "relevance" ? "most_read" : sortOpt;
        url = `${this.apiUrl}/comics?pageSize=25&sort=${encodeURIComponent(listSort)}`;
      } else {
        const pairs = [
          ["pageSize", "25"],
          ["sort", sortOpt === "relevance" && !q ? "most_read" : sortOpt],
        ];
        if (q) pairs.push(["query", q]);
        if (finished) pairs.push(["finished", finished]);
        for (const l of langs) pairs.push(["languages", l]);
        url = `${this.apiUrl}/comic-search?${this.buildQueryPairs(pairs)}`;
      }
      if (next) url += `&pageToken=${encodeURIComponent(next)}`;

      const data = await this.fetchJson(url);
      const list = Array.isArray(data.comics) ? data.comics : [];
      return {
        comics: list.map((c) => this.toComic(c)),
        next: data.nextPageToken ? String(data.nextPageToken) : null,
      };
    },
    optionList: [
      {
        label: "排序",
        options: [
          "relevance-相关度",
          "latest-最近更新",
          "most_read-最多阅读",
          "most_bookmarked-最多收藏",
          "most_liked-最多点赞",
        ],
      },
      {
        label: "连载状态",
        options: ["all-全部", "false-连载中", "true-完结"],
      },
      {
        label: "语言",
        options: [
          "all-全部",
          "zh_cn-简体中文",
          "zh_tw-繁体中文",
          "ja-日语",
          "ko-韩语",
          "en-英语",
          "other-其他",
        ],
      },
    ],
    enableTagsSuggestions: false,
  };

  async resolveComicId(idOrCode) {
    const raw = String(idOrCode || "").trim();
    if (/^HC\d+$/i.test(raw)) {
      const data = await this.fetchJson(
        `${this.apiUrl}/comic-search?query=${encodeURIComponent(raw)}`
      );
      const list = Array.isArray(data.comics) ? data.comics : [];
      const matched = list.find((c) => c.huaCode === raw) || list[0];
      if (matched && matched.id) return String(matched.id);
    }
    return raw;
  }

  comic = {
    loadInfo: async (id) => {
      const comicId = await this.resolveComicId(id);

      const fetchEpisodes = async () => {
        const all = [];
        let token = null;
        do {
          let url = `${this.apiUrl}/episodes?comicId=${encodeURIComponent(comicId)}&sortOrder=desc&pageSize=25`;
          if (token) url += `&pageToken=${encodeURIComponent(token)}`;
          const data = await this.fetchJson(url);
          const eps = Array.isArray(data.episodes) ? data.episodes : [];
          for (const ep of eps) all.push(ep);
          token = data.nextPageToken ? String(data.nextPageToken) : null;
        } while (token);
        return all.reverse();
      };

      const fetchRelated = async () => {
        try {
          const data = await this.fetchJson(`${this.apiUrl}/recommendations/comics/${encodeURIComponent(comicId)}`);
          const list = Array.isArray(data.comics) ? data.comics : [];
          return list.map((c) => this.toComic(c));
        } catch (_) {
          return [];
        }
      };

      const [detailsData, episodeList, recommend] = await Promise.all([
        this.fetchJson(`${this.apiUrl}/comics/${encodeURIComponent(comicId)}`),
        fetchEpisodes(),
        fetchRelated(),
      ]);

      const dto = detailsData.comic || detailsData;
      const creator = detailsData.creator || null;
      const cover = dto.thumbnailUrl
        ? String(dto.thumbnailUrl).replace("_thumb.", "_read.")
        : "";
      const authors = Array.isArray(dto.authors) ? dto.authors : [];
      const cats = Array.isArray(dto.categories) ? dto.categories : [];
      const rawTags = Array.isArray(dto.tags) ? dto.tags : [];
      const teams = Array.isArray(dto.translationTeams) ? dto.translationTeams : [];
      const langs = Array.isArray(dto.languages)
        ? dto.languages.map((l) => HuakaComic.LANGUAGES[l] || l)
        : [];

      const descParts = [];
      const stats = [];
      if (dto.totalReads != null) stats.push(`${dto.totalReads} 阅读`);
      if (dto.totalLikes != null) stats.push(`${dto.totalLikes} 点赞`);
      if (dto.totalBookmarks != null) stats.push(`${dto.totalBookmarks} 收藏`);
      if (stats.length > 0) descParts.push(stats.join(" · "));
      if (dto.description) descParts.push(String(dto.description));
      if (dto.huaCode) descParts.push(`花号：${dto.huaCode}`);
      if (creator && creator.displayName) descParts.push(`骑士：${creator.displayName}`);

      const chapters = new Map();
      let updateTime = "";
      for (const ep of episodeList) {
        if (!ep || !ep.id) continue;
        chapters.set(String(ep.id), String(ep.title || ep.id));
        if (ep.createdAt) updateTime = String(ep.createdAt).slice(0, 10);
      }

      const tags = {};
      if (authors.length > 0) tags["作者"] = authors;
      tags["状态"] = [dto.finished ? "已完结" : "连载中"];
      if (cats.length > 0) tags["分类"] = cats;
      if (rawTags.length > 0) tags["标签"] = rawTags;
      if (teams.length > 0) tags["汉化组"] = teams;
      if (langs.length > 0) tags["语言"] = langs;

      return new ComicDetails({
        title: String(dto.title || ""),
        subTitle: authors.join(", "),
        cover: cover,
        description: descParts.join("\n\n"),
        tags: tags,
        chapters: chapters,
        recommend: recommend,
        updateTime: updateTime,
        url: `${this.siteUrl}/comics/${dto.huaCode || comicId}`,
      });
    },

    loadEp: async (comicId, epId) => {
      const images = [];
      let token = null;
      do {
        let url = `${this.apiUrl}/comic-pages?episodeId=${encodeURIComponent(epId)}&pageSize=25&mediaSize=read_hd`;
        if (token) url += `&pageToken=${encodeURIComponent(token)}`;
        const data = await this.fetchJson(url);
        const pages = Array.isArray(data.pages) ? data.pages : [];
        for (const page of pages) {
          if (page && page.mediaUrl) images.push(String(page.mediaUrl));
        }
        token = data.nextPageToken ? String(data.nextPageToken) : null;
      } while (token);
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
      domains: ["app.huakacomic.com"],
      linkToId: (url) => {
        const match = /^https?:\/\/[^/]+(?:\/[^/]+)?\/comics\/([^/?#]+)/i.exec(String(url || ""));
        return match ? match[1] : null;
      },
    },
  };
}
