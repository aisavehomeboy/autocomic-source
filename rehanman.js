/** @type {import('./_venera_.js')} */

const REHANMAN_ENTRIES_QUERY = `
  query ($inputs: InputEntries) {
    entries(inputs: $inputs) {
      docs {
        title
        title_normalized
        thumbnail
      }
      totalPages
    }
  }
`;

const REHANMAN_ENTRY_QUERY = `
  query ($inputs: InputEntries) {
    entry(inputs: $inputs) {
      title
      title_normalized
      thumbnail
      description
      status
      modified_date
      authors { name }
      genres { name }
      entries_setting { premium }
      entries_data {
        volume_name
        chapters {
          name
          index
        }
      }
    }
  }
`;

const REHANMAN_PAGES_QUERY = `
  query ($inputs: InputEntries) {
    entry(inputs: $inputs) {
      title
      title_normalized
      entries_data {
        volume_name
        chapters {
          name
          index
          images
        }
      }
    }
  }
`;

const REHANMAN_GENRES_QUERY = `
  query ($limit: Int) {
    genres(limit: $limit) {
      name
      uid
    }
  }
`;

class Rehanman extends ComicSource {
  name = "Rehanman";

  key = "rehanman";

  version = "1.0.0";

  minAppVersion = "1.0.0";

  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/rehanman.js";

  settings = {
    domains: {
      title: "主域名",
      type: "input",
      default: "rehanman.com",
    },
    apiUrl: {
      title: "GraphQL API 地址",
      type: "input",
      default: "https://api.rehanman.com/manga-graphql",
    },
    cdnUrl: {
      title: "图片 CDN 地址",
      type: "input",
      default: "https://img.rehanman.com/uploads/data/china18sky",
    },
  };

  get baseUrl() {
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) {
        const clean = String(val).trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
        return `https://${clean}`;
      }
    } catch (e) {}
    return "https://rehanman.com";
  }

  get apiUrl() {
    try {
      const val = this.loadSetting("apiUrl");
      if (val && String(val).trim()) return String(val).trim().replace(/\/+$/, "");
    } catch (e) {}
    return "https://api.rehanman.com/manga-graphql";
  }

  get cdnUrl() {
    try {
      const val = this.loadSetting("cdnUrl");
      if (val && String(val).trim()) return String(val).trim().replace(/\/+$/, "");
    } catch (e) {}
    return "https://img.rehanman.com/uploads/data/china18sky";
  }

  get headers() {
    return {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Referer: `${this.baseUrl}/`,
    };
  }

  async graphQL(query, variables) {
    const res = await Network.post(
      this.apiUrl,
      {
        ...this.headers,
        "Content-Type": "application/json",
      },
      JSON.stringify({ query, variables })
    );
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const json = JSON.parse(res.body);
    if (json.errors && json.errors.length > 0) {
      throw json.errors[0].message || "GraphQL error";
    }
    return json.data;
  }

  parseEntrySummary(item) {
    return new Comic({
      id: item.title_normalized,
      title: String(item.title || "").trim(),
      cover: item.thumbnail ? `${this.cdnUrl}/${item.thumbnail}` : "",
    });
  }

  async getEntries(page, type, key, genre) {
    const inputs = {
      type: type,
      key: key || null,
      genre: genre || null,
      genres: genre ? [genre] : null,
      page: Number(page || 1),
      limit: 30,
      adult: true,
      is_hide: false,
    };
    const data = await this.graphQL(REHANMAN_ENTRIES_QUERY, { inputs });
    const entries = data && data.entries ? data.entries : { docs: [], totalPages: 1 };
    const docs = Array.isArray(entries.docs) ? entries.docs : [];
    return {
      comics: docs.map((d) => this.parseEntrySummary(d)),
      maxPage: Number(entries.totalPages) || 1,
    };
  }

  explore = [
    {
      title: "Rehanman",
      type: "multiPageComicList",
      load: async (page) => {
        return this.getEntries(page || 1, "new", null, null);
      },
    },
  ];

  category = {
    title: "Rehanman",
    parts: [
      {
        name: "分类",
        type: "dynamic",
        loader: async () => {
          const data = await this.graphQL(REHANMAN_GENRES_QUERY, { limit: 100 });
          const genres = Array.isArray(data && data.genres) ? data.genres : [];
          const items = [
            {
              label: "全部",
              target: {
                page: "category",
                attributes: { category: "全部", param: "" },
              },
            },
          ];
          for (const g of genres) {
            if (!g || !String(g.uid || "").trim()) continue;
            items.push({
              label: String(g.name || g.uid),
              target: {
                page: "category",
                attributes: {
                  category: String(g.name || g.uid),
                  param: String(g.uid),
                },
              },
            });
          }
          return items;
        },
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      if (param && String(param).trim()) {
        return this.getEntries(page || 1, "genres", null, String(param).trim());
      }
      return this.getEntries(page || 1, "new", null, null);
    },
  };

  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim();
      if (!q) return this.getEntries(page || 1, "new", null, null);
      return this.getEntries(page || 1, "search", q, null);
    },
  };

  comic = {
    loadInfo: async (id) => {
      const normalized = String(id).replace(/^https?:\/\/[^\/]+\/webtoon\//i, "").replace(/^\/webtoon\//, "").replace(/^\/+|\/+$/g, "");
      const data = await this.graphQL(REHANMAN_ENTRY_QUERY, {
        inputs: { title_normalized: normalized },
      });
      const entry = data && data.entry;
      if (!entry) throw "未找到漫画详情";

      const authors = Array.isArray(entry.authors) ? entry.authors.map((a) => String(a.name || "").trim()).filter(Boolean) : [];
      const genres = Array.isArray(entry.genres) ? entry.genres.map((g) => String(g.name || "").trim()).filter(Boolean) : [];
      const statusMap = {
        "on-going": "连载中",
        completed: "已完结",
      };
      const status = statusMap[entry.status] || "";

      const chapters = new Map();
      const entryData = entry.entries_data;
      if (entryData && Array.isArray(entryData.chapters)) {
        const premium = Array.isArray(entry.entries_setting) && entry.entries_setting[0] && entry.entries_setting[0].premium === true;
        const sorted = [...entryData.chapters].sort((a, b) => Number(a.index) - Number(b.index));
        for (const ch of sorted) {
          const chKey = `${entryData.volume_name}/ch-${Number(ch.index) + 1}`;
          const chName = premium && Number(ch.index) >= 2 ? `🔒 ${ch.name}` : String(ch.name || chKey);
          chapters.set(chKey, chName);
        }
      }

      const tags = {};
      if (authors.length > 0) tags["作者"] = authors;
      if (genres.length > 0) tags["标签"] = genres;
      if (status) tags["状态"] = [status];

      return new ComicDetails({
        title: String(entry.title || "").trim(),
        subtitle: authors.join(", "),
        cover: entry.thumbnail ? `${this.cdnUrl}/${entry.thumbnail}` : "",
        description: entry.description || "",
        tags: tags,
        chapters: chapters,
        updateTime: entry.modified_date ? String(entry.modified_date).slice(0, 10) : null,
        url: `${this.baseUrl}/webtoon/${normalized}`,
      });
    },

    loadEp: async (comicId, epId) => {
      const normalized = String(comicId).replace(/^https?:\/\/[^\/]+\/webtoon\//i, "").replace(/^\/webtoon\//, "").replace(/^\/+|\/+$/g, "");
      const m = /ch-(\d+)/.exec(String(epId || ""));
      if (!m) throw "无效的章节标识";
      const targetIndex = Number(m[1]) - 1;

      const data = await this.graphQL(REHANMAN_PAGES_QUERY, {
        inputs: { title_normalized: normalized },
      });
      const chapters = data && data.entry && data.entry.entries_data && data.entry.entries_data.chapters;
      const ch = Array.isArray(chapters) ? chapters.find((c) => Number(c.index) === targetIndex) : null;
      const rawImages = ch && Array.isArray(ch.images) ? ch.images : [];
      return {
        images: rawImages.map((path) => `${this.cdnUrl}/${path}`),
      };
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: this.headers,
      };
    },

    link: {
      domains: ["rehanman.com"],
      linkToId: (url) => {
        const m = /\/webtoon\/([^\/?#]+)/.exec(String(url || ""));
        return m ? m[1] : null;
      },
    },
  };
}
