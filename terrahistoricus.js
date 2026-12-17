class TerraHistoricus extends ComicSource {
  name = "泰拉记事社";
  key = "terrahistoricus";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/terrahistoricus.js";

  static BASE_URL = "https://comic.hypergryph.com";
  static TOPIC_KEYS = ["terra-historicus", "talos-ii-historicus"];
  static EPISODE_TYPES = ["", "正篇", "番外", "贺图", "公告"];

  async fetchApi(path) {
    const target = path.startsWith("http") ? path : `${TerraHistoricus.BASE_URL}${path}`;
    const res = await Network.get(target, {
      Referer: `${TerraHistoricus.BASE_URL}/`,
    });
    if (res.status !== 200) {
      throw `Invalid status code: ${res.status}`;
    }
    const json = JSON.parse(String(res.body || "{}"));
    return json.data;
  }

  normalizeComicId(id) {
    const raw = String(id || "").trim();
    const match = /\/comic\/([^/?#]+)/.exec(raw);
    return match ? match[1] : raw;
  }

  toComicSummary(item) {
    const typeTags = item.type === 2 ? ["相簿"] : item.type === 3 ? ["四格"] : [];
    const keywords = Array.isArray(item.keywords)
      ? item.keywords
          .flatMap((k) => String(k).split("，"))
          .map((k) => k.trim())
          .filter(Boolean)
      : [];
    return new Comic({
      id: String(item.cid || item.comicCid || ""),
      title: String(item.title || ""),
      subTitle: Array.isArray(item.authors) ? item.authors.join("、") : "",
      cover: String(item.cover || item.coverUrl || ""),
      tags: [...typeTags, ...keywords],
      description: item.subtitle ? `「${item.subtitle}」` : "",
    });
  }

  formatTimestamp(sec) {
    if (!sec) return "";
    const d = new Date(Number(sec) * 1000);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }

  explore = [
    {
      title: "泰拉记事社",
      type: "multiPageComicList",
      load: async (page) => {
        const idx = Number(page || 1) - 1;
        const topicKey = TerraHistoricus.TOPIC_KEYS[idx];
        if (!topicKey) {
          return { comics: [], maxPage: TerraHistoricus.TOPIC_KEYS.length };
        }
        const list = await this.fetchApi(`/api/comic?topicKey=${encodeURIComponent(topicKey)}`);
        return {
          comics: (Array.isArray(list) ? list : []).map((item) => this.toComicSummary(item)),
          maxPage: TerraHistoricus.TOPIC_KEYS.length,
        };
      },
    },
    {
      title: "最近更新",
      type: "multiPageComicList",
      load: async (page) => {
        const idx = Number(page || 1) - 1;
        const topicKey = TerraHistoricus.TOPIC_KEYS[idx];
        if (!topicKey) {
          return { comics: [], maxPage: TerraHistoricus.TOPIC_KEYS.length };
        }
        const list = await this.fetchApi(`/api/recentUpdate?topicKey=${encodeURIComponent(topicKey)}`);
        return {
          comics: (Array.isArray(list) ? list : []).map((item) => this.toComicSummary(item)),
          maxPage: TerraHistoricus.TOPIC_KEYS.length,
        };
      },
    },
  ];

  category = {
    title: "泰拉记事社",
    parts: [
      {
        name: "专栏",
        type: "fixed",
        categories: ["泰拉记事社", "塔卫二记事社"],
        itemType: "category",
        categoryParams: ["terra-historicus", "talos-ii-historicus"],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const topicKey = param || TerraHistoricus.TOPIC_KEYS[0];
      const list = await this.fetchApi(`/api/comic?topicKey=${encodeURIComponent(topicKey)}`);
      return {
        comics: (Array.isArray(list) ? list : []).map((item) => this.toComicSummary(item)),
        maxPage: 1,
      };
    },
    optionList: [],
  };

  search = {
    load: async (keyword, options, page) => {
      const idx = Number(page || 1) - 1;
      const topicKey = TerraHistoricus.TOPIC_KEYS[idx];
      if (!topicKey) {
        return { comics: [], maxPage: TerraHistoricus.TOPIC_KEYS.length };
      }
      const q = String(keyword || "").trim().toLowerCase();
      const list = await this.fetchApi(`/api/comic?topicKey=${encodeURIComponent(topicKey)}`);
      const comics = (Array.isArray(list) ? list : [])
        .filter((item) => !q || String(item.title || "").toLowerCase().includes(q))
        .map((item) => this.toComicSummary(item));
      return {
        comics,
        maxPage: TerraHistoricus.TOPIC_KEYS.length,
      };
    },
    optionList: [],
  };

  comic = {
    loadInfo: async (id) => {
      const cid = this.normalizeComicId(id);
      const comic = await this.fetchApi(`/api/comic/${encodeURIComponent(cid)}`);

      let description = "";
      if (comic.subtitle) description += `「${comic.subtitle}」\n`;
      if (comic.introduction) description += comic.introduction;

      const typeTags = comic.type === 2 ? ["相簿"] : comic.type === 3 ? ["四格"] : [];
      const keywords = Array.isArray(comic.keywords)
        ? comic.keywords
            .flatMap((k) => String(k).split("，"))
            .map((k) => k.trim())
            .filter(Boolean)
        : [];
      const tags = {};
      if (Array.isArray(comic.authors) && comic.authors.length > 0) {
        tags["作者"] = comic.authors.map((a) => String(a));
      }
      if (typeTags.length + keywords.length > 0) {
        tags["标签"] = [...typeTags, ...keywords];
      }

      const chapters = new Map();
      for (const ep of Array.isArray(comic.episodes) ? comic.episodes : []) {
        let epName;
        if (ep.type !== 1) {
          const prefix = TerraHistoricus.EPISODE_TYPES[ep.type] || "";
          epName = prefix ? `${prefix} ${ep.title}` : ep.title;
        } else if (!ep.shortTitle || !String(ep.shortTitle).trim()) {
          epName = ep.title;
        } else {
          epName = `${ep.shortTitle} ${ep.title}`;
        }
        chapters.set(`${cid}/episode/${ep.cid}`, epName);
      }

      return new ComicDetails({
        title: comic.title || "",
        cover: comic.cover || "",
        description: description.trim(),
        tags,
        chapters,
        updateTime: this.formatTimestamp(comic.updateTime),
        url: `${TerraHistoricus.BASE_URL}/comic/${cid}`,
      });
    },

    loadEp: async (comicId, epId) => {
      const raw = String(epId || "").replace(/^\/api\/comic\//, "");
      const epApiPath = raw.includes("/episode/")
        ? `/api/comic/${raw}`
        : `/api/comic/${this.normalizeComicId(comicId)}/episode/${raw}`;
      const episode = await this.fetchApi(epApiPath);
      const count = Array.isArray(episode.pageInfos) ? episode.pageInfos.length : 0;
      const images = [];
      for (let i = 0; i < count; i++) {
        images.push(`${TerraHistoricus.BASE_URL}${epApiPath}/page?pageNum=${i + 1}`);
      }
      return { images };
    },

    onImageLoad: async (url, comicId, epId) => {
      const pageData = await this.fetchApi(url);
      return {
        url: pageData.url,
        headers: {
          Referer: `${TerraHistoricus.BASE_URL}/`,
        },
        onLoadFailed: async () => {
          const sep = url.includes("?") ? "&" : "?";
          const fresh = await this.fetchApi(`${url}${sep}_=${Date.now()}`);
          return {
            url: fresh.url,
            headers: {
              Referer: `${TerraHistoricus.BASE_URL}/`,
            },
          };
        },
      };
    },

    link: {
      domains: ["comic.hypergryph.com"],
      linkToId: (url) => {
        const match = /^https?:\/\/comic\.hypergryph\.com\/(?:[^/]+\/)?comic\/([^/?#]+)/i.exec(url);
        return match ? match[1] : null;
      },
    },
  };
}
