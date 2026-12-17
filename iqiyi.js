class Iqiyi extends ComicSource {
  name = "爱奇艺叭嗒";
  key = "iqiyi";
  version = "1.0.1";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/iqiyi.js";
  recommendedPlatforms = ["android", "desktop", "cli"];
  webNote = "图床 Tengine CDN 校验防盗链 Referer（Web 端触发 403），推荐使用 Android、桌面端或 CLI 阅读。";

  static BASE_URL = "https://bud.m.iqiyi.com";
  static API_HOST = "comic.iqiyi.com";
  static SIGN_SALT = "3sj8xof48xjf4tk9f4tk9ypgk9ypg5up";
  static HEX = "0123456789abcdef";

  getQiyiId() {
    let cached = null;
    try {
      cached = this.loadData("qiyiId");
    } catch (e) {
      cached = null;
    }
    if (typeof cached === "string" && cached.length === 32) {
      return cached;
    }
    let out = "";
    for (let i = 0; i < 32; i++) {
      out += Iqiyi.HEX[Math.floor(Math.random() * 16)];
    }
    try {
      this.saveData("qiyiId", out);
    } catch (e) {
      // ignore persistence failure in ephemeral contexts
    }
    return out;
  }

  async api(path, params) {
    const queryPairs = [
      ...Object.entries(params || {}),
      ["qiyiId", this.getQiyiId()],
      ["timeStamp", String(Date.now())],
      ["srcPlatform", "15"],
      ["appVer", "3.0.0"],
      ["agentVersion", "h5"],
      ["agentType", "115"],
    ];
    const encodedQuery = queryPairs
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join("&");
    const signInput = `${path}${encodedQuery}${Iqiyi.SIGN_SALT}`;
    const sign = Convert.hexEncode(Convert.md5(Convert.encodeUtf8(signInput)));
    const url = `https://${Iqiyi.API_HOST}${path}?${encodedQuery}`;
    const res = await Network.get(url, {
      md5: sign,
      Referer: `${Iqiyi.BASE_URL}/`,
    });
    if (res.status !== 200) {
      throw `Invalid status code: ${res.status}`;
    }
    return JSON.parse(String(res.body || "{}"));
  }

  extractComicId(id) {
    const raw = String(id || "").trim();
    const match = /detail_(\d+)\.html/.exec(raw);
    return match ? match[1] : raw;
  }

  explore = [
    {
      title: "爱奇艺叭嗒 人气榜",
      type: "multiPageComicList",
      load: async (page) => {
        const res = await this.api("/views/1.0/classify/popularity_list", {
          type: "1",
          pageSize: "100",
          pageNo: "1",
        });
        const list = (res && res.data && res.data.popularityList) || [];
        return {
          comics: list.map(
            (item) =>
              new Comic({
                id: String(item.comicId),
                title: String(item.title || ""),
                cover: String(item.pic || ""),
              })
          ),
          maxPage: 1,
        };
      },
    },
  ];

  search = {
    load: async (keyword, options, page) => {
      const p = Number(page || 1);
      const res = await this.api("/views/1.0/search", {
        key: String(keyword || ""),
        page_num: String(p),
      });
      const docinfos = (res && res.data && res.data.docinfos) || [];
      const comics = [];
      for (const info of docinfos) {
        const c = info && info.albumDocInfo && info.albumDocInfo.comics;
        if (!c || !c.id) continue;
        comics.push(
          new Comic({
            id: String(c.id),
            title: String(c.title || ""),
            cover: String(c.image_url || ""),
          })
        );
      }
      return {
        comics,
        maxPage: 1,
      };
    },
    optionList: [],
  };

  comic = {
    loadInfo: async (id) => {
      const comicId = this.extractComicId(id);
      const res = await this.api("/views/1.0/comicDetail", { comicId });
      const data = res && res.data;
      if (!data) {
        throw "Failed to load comic details";
      }

      const statusText =
        data.serializeStatus === 1
          ? "连载中"
          : data.serializeStatus === 2
            ? "已完结"
            : "";

      const tags = {};
      if (data.authorsName) {
        tags["作者"] = [String(data.authorsName)];
      }
      if (statusText) {
        tags["状态"] = [statusText];
      }
      if (Array.isArray(data.comicTags)) {
        const list = data.comicTags.map((t) => String(t).trim()).filter(Boolean);
        if (list.length > 0) tags["标签"] = list;
      }

      const chapters = new Map();
      for (const ep of Array.isArray(data.episodes) ? data.episodes : []) {
        chapters.set(String(ep.episodeId), `${ep.episodeOrder} ${ep.episodeTitle}`.trim());
      }

      return new ComicDetails({
        title: String(data.title || ""),
        cover: String(data.pic || ""),
        description: String(data.brief || ""),
        tags,
        chapters,
        url: `${Iqiyi.BASE_URL}/detail/${comicId}`,
      });
    },

    loadEp: async (comicId, epId) => {
      const raw = String(epId || "").trim();
      const match = /_(\d+)\.html/.exec(raw);
      const episodeId = match ? match[1] : raw;
      const res = await this.api("/read/pcw/1.0/read", { episodeId });
      const data = res && res.data;
      const content = (data && data.content) || [];
      if (!data || data.authPass !== 1 || content.length === 0) {
        throw "本章为付费章节";
      }
      return {
        images: content.map((p) => p.imageUrl).filter(Boolean),
      };
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: {
          Referer: `${Iqiyi.BASE_URL}/`,
        },
      };
    },

    link: {
      domains: ["bud.m.iqiyi.com", "comic.iqiyi.com"],
      linkToId: (url) => {
        const match = /\/detail(?:_|\/)(\d+)/i.exec(url);
        return match ? match[1] : null;
      },
    },
  };
}
