class NoyAcg extends ComicSource {
  name = "NoyAcg";
  key = "noyacg";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/noyacg.js";

  static WEB_BASE_URL = "https://noymanga.com";
  static MIRRORS = [
    "https://api.noyteam.online",
    "https://api.noymanga.com",
    "https://api.noy.asia",
  ];
  static LISTING_PAGE_SIZE = 20;

  settings = {
    domain: {
      title: "API 镜像",
      type: "select",
      options: [
        { value: "https://api.noyteam.online", text: "api.noyteam.online" },
        { value: "https://api.noymanga.com", text: "api.noymanga.com" },
        { value: "https://api.noy.asia", text: "api.noy.asia" },
      ],
      default: "https://api.noyteam.online",
    },
    popularType: {
      title: "热门漫画显示内容",
      type: "select",
      options: [
        { value: "day", text: "日阅读榜" },
        { value: "week", text: "周阅读榜" },
        { value: "month", text: "月阅读榜" },
      ],
      default: "day",
    },
    allowAdult: {
      title: "漫画内容类型",
      type: "select",
      options: [
        { value: "both", text: "显示所有内容" },
        { value: "false", text: "仅显示全年龄内容" },
        { value: "true", text: "仅显示成人内容" },
      ],
      default: "both",
    },
  };

  setting(key, fallback) {
    try {
      const value = this.loadSetting(key);
      if (value === undefined || value === null || value === "") return fallback;
      return String(value);
    } catch (e) {
      return fallback;
    }
  }

  get baseUrl() {
    return this.setting("domain", NoyAcg.MIRRORS[0]);
  }

  get imgBaseUrl() {
    return this.baseUrl.replace("api", "img");
  }

  get allowAdult() {
    return this.setting("allowAdult", "both");
  }

  get commonHeaders() {
    return {
      "User-Agent": "NoyAcg/3.0",
      "allow-adult": this.allowAdult,
    };
  }

  extractHost(url) {
    const match = /^https?:\/\/([^/]+)/i.exec(url);
    return match ? match[1].toLowerCase() : "";
  }

  parseSetCookiePairs(setCookieHeader) {
    if (!setCookieHeader) return [];
    const items = [];
    const parts = String(setCookieHeader).split(/,\s*(?=[A-Za-z0-9_!#$%&'*+.^`|~-]+=)/);
    for (const part of parts) {
      const firstSeg = part.split(";")[0];
      if (!firstSeg) continue;
      const eqIdx = firstSeg.indexOf("=");
      if (eqIdx <= 0) continue;
      const name = firstSeg.slice(0, eqIdx).trim();
      const value = firstSeg.slice(eqIdx + 1).trim();
      if (name) items.push({ name, value });
    }
    return items;
  }

  async syncSessionCookies(setCookieHeader) {
    const cookieMap = new Map();
    for (const item of this.parseSetCookiePairs(setCookieHeader)) {
      cookieMap.set(item.name, item.value);
    }
    try {
      const stored = await Network.getCookies(NoyAcg.WEB_BASE_URL);
      for (const c of stored || []) {
        if (c && c.name) cookieMap.set(c.name, c.value || "");
      }
    } catch (e) {
      // ignore cookie read errors
    }
    if (cookieMap.size === 0) return;

    const targets = [NoyAcg.WEB_BASE_URL, ...NoyAcg.MIRRORS];
    for (const targetUrl of targets) {
      const host = this.extractHost(targetUrl);
      if (!host) continue;
      const cookies = [];
      for (const [name, value] of cookieMap.entries()) {
        cookies.push(new Cookie({ name, value, domain: host }));
      }
      Network.setCookies(targetUrl, cookies);
    }
  }

  async performApiRequest(method, path, formObj) {
    const send = async () => {
      const url = `${this.baseUrl}${path}`;
      if (method === "POST") {
        const body = Object.entries(formObj || {})
          .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v ?? ""))}`)
          .join("&");
        return Network.post(
          url,
          {
            ...this.commonHeaders,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body
        );
      }
      return Network.get(url, this.commonHeaders);
    };

    let res = await send();
    if (res.status !== 200) {
      throw `Invalid status code: ${res.status}`;
    }
    let json = JSON.parse(String(res.body || "{}"));
    if (json && json.status === "login") {
      const creds = this.loadData("account");
      if (Array.isArray(creds) && creds.length >= 2) {
        await this.account.login(creds[0], creds[1]);
        res = await send();
        if (res.status !== 200) {
          throw `Invalid status code: ${res.status}`;
        }
        json = JSON.parse(String(res.body || "{}"));
        if (json && json.status === "login") {
          throw "登录失败，请检查账号与密码";
        }
      } else {
        throw "请在账号管理中登录，或使用 WebView 登录";
      }
    }
    return json;
  }

  formatAuthors(raw) {
    if (!raw) return "";
    return String(raw)
      .split(" ")
      .filter(Boolean)
      .map((name) =>
        name
          .split("-")
          .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
          .join(" ")
      )
      .join(", ");
  }

  formatTimestamp(sec) {
    if (!sec) return "";
    const d = new Date(Number(sec) * 1000);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
  }

  parseBookFields(info) {
    const id = info.Bid ?? info.id;
    const mode = info.Mode ?? info.mode ?? 0;
    const name = info.Bookname ?? info.name ?? "";
    const description = info.Description ?? info.description ?? "";
    const author = info.Author ?? info.author ?? "";
    const time = info.Time ?? info.time ?? 0;
    const status = info.Status ?? info.status ?? 0;
    const rating = info.RatingSUM ?? info.rating_sum ?? 0;
    const len = info.Len ?? info.len ?? 0;
    const pName = info.Pname ?? info.pname;
    const pTag = info.Ptag;
    const oTag = info.Otag ?? info.otag;
    const tagsArr = info.tags;

    const tags =
      typeof pTag === "string"
        ? pTag.split(" ").filter(Boolean)
        : Array.isArray(tagsArr)
          ? tagsArr.map((t) => String(t)).filter(Boolean)
          : [];

    const fmtNames = (val) => {
      if (Array.isArray(val)) return val.join(", ");
      if (typeof val === "string") return val.split(" ").filter(Boolean).join(", ");
      return "";
    };

    const formattedDesc =
      String(description).trim() ||
      `时间：${this.formatTimestamp(time)}\n评分：${rating}\n原作：${fmtNames(oTag)}\n角色：${fmtNames(pName)}`;

    const statusText = mode === 0 || status === 1 ? "已完结" : "连载中";

    return {
      id: String(id),
      title: String(name),
      author: this.formatAuthors(author),
      description: formattedDesc,
      tags,
      statusText,
      cover: `${this.imgBaseUrl}/${id}/m1.webp`,
      len: Number(len || 0),
      time: Number(time || 0),
    };
  }

  parseListing(json, page) {
    const list = json.info || json.data || [];
    const count = Number(json.len ?? json.count ?? 0);
    const comics = (Array.isArray(list) ? list : []).map((item) => {
      const b = this.parseBookFields(item);
      return new Comic({
        id: b.id,
        title: b.title,
        subTitle: b.author,
        cover: b.cover,
        tags: b.tags,
        description: b.description,
      });
    });
    return {
      comics,
      maxPage: page * NoyAcg.LISTING_PAGE_SIZE < count ? page + 1 : page,
    };
  }

  account = {
    login: async (account, pwd) => {
      const body = `user=${encodeURIComponent(String(account || ""))}&pass=${encodeURIComponent(String(pwd || ""))}`;
      const res = await Network.post(
        `${NoyAcg.WEB_BASE_URL}/api/login`,
        {
          ...this.commonHeaders,
          Origin: NoyAcg.WEB_BASE_URL,
          Referer: `${NoyAcg.WEB_BASE_URL}/`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body
      );
      if (res.status !== 200) {
        throw `Invalid status code: ${res.status}`;
      }
      const json = JSON.parse(String(res.body || "{}"));
      if (json.status === "error") {
        throw "账号或密码错误";
      }
      if (json.status === "danger") {
        throw "账号或密码包含不允许的字符";
      }
      await this.syncSessionCookies(res.headers && res.headers["set-cookie"]);
      return "ok";
    },

    loginWithWebview: {
      url: NoyAcg.WEB_BASE_URL,
      checkStatus: (url, title) => {
        return url.indexOf("noymanga.com") !== -1 && url.indexOf("/user") !== -1;
      },
      onLoginSuccess: async () => {
        await this.syncSessionCookies(null);
      },
    },

    logout: () => {
      Network.deleteCookies(NoyAcg.WEB_BASE_URL);
      for (const mirror of NoyAcg.MIRRORS) {
        Network.deleteCookies(mirror);
      }
    },

    registerWebsite: NoyAcg.WEB_BASE_URL,
  };

  explore = [
    {
      title: "NoyAcg 热门",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Number(page || 1);
        const type = this.setting("popularType", "day");
        const json = await this.performApiRequest("POST", "/api/readLeaderboard", {
          type,
          page: String(p),
        });
        return this.parseListing(json, p);
      },
    },
    {
      title: "NoyAcg 最新",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Number(page || 1);
        const json = await this.performApiRequest("POST", "/api/b1/booklist", {
          page: String(p),
          sort: "new",
        });
        return this.parseListing(json, p);
      },
    },
  ];

  search = {
    load: async (keyword, options, page) => {
      const p = Number(page || 1);
      const mode = (options && options[0]) || "default";
      const sort = (options && options[1]) || "";
      const finished = (options && options[2]) || "";
      const json = await this.performApiRequest("POST", "/api/v4/search/fetch", {
        value: String(keyword || ""),
        page: String(p),
        type: "book",
        mode,
        sort,
        finished,
      });
      return this.parseListing(json, p);
    },
    optionList: [
      {
        label: "类型",
        options: ["default-预设", "tag-标签", "author-作者"],
      },
      {
        label: "排序方式",
        options: ["-时间", "views-阅读", "favorites-收藏", "rating-评分"],
      },
      {
        label: "完结状态",
        options: ["-全部", "false-连载中", "true-已完结"],
      },
    ],
  };

  comic = {
    loadInfo: async (id) => {
      const mangaId = String(id || "").trim();
      const json = await this.performApiRequest("GET", `/api/v4/book/${mangaId}?comment=false`);
      const book = json.book || {};
      const info = book.info || {};
      const b = this.parseBookFields(info);

      const tags = {};
      if (b.author) tags["作者"] = [b.author];
      if (b.statusText) tags["状态"] = [b.statusText];
      if (b.tags.length > 0) tags["标签"] = b.tags;

      const chObj = json.chapters || {};
      const categories = Array.isArray(chObj.categories) ? chObj.categories : [];
      const chData = chObj.data || {};
      let chapters = new Map();

      if (categories.length === 0) {
        chapters.set(`${mangaId}::${b.len}`, `单章节（${b.len}P）`);
      } else if (categories.length === 1) {
        const cat = categories[0];
        const list = Array.isArray(chData[String(cat.id)]) ? chData[String(cat.id)] : [];
        for (const ch of list) {
          chapters.set(`${mangaId}/${ch.id}::${ch.count}`, `${ch.name}（${ch.count}P）`);
        }
      } else {
        for (const cat of categories) {
          const list = Array.isArray(chData[String(cat.id)]) ? chData[String(cat.id)] : [];
          const inner = new Map();
          for (const ch of list) {
            inner.set(`${mangaId}/${ch.id}::${ch.count}`, `${ch.name}（${ch.count}P）`);
          }
          if (inner.size > 0) {
            chapters.set(String(cat.name || cat.id), inner);
          }
        }
      }

      const recommend = (Array.isArray(book.recommend) ? book.recommend : []).map((r) => {
        const recTags = typeof r.tags === "string" ? r.tags.split(" ").filter(Boolean) : [];
        return new Comic({
          id: String(r.bid),
          title: String(r.bookname || ""),
          subTitle: this.formatAuthors(r.author),
          cover: `${this.imgBaseUrl}/${r.bid}/m1.webp`,
          tags: recTags,
        });
      });

      return new ComicDetails({
        title: b.title,
        cover: b.cover,
        description: b.description,
        tags,
        chapters,
        recommend,
        updateTime: this.formatTimestamp(b.time),
        url: `${NoyAcg.WEB_BASE_URL}/manga/${mangaId}`,
      });
    },

    loadEp: async (comicId, epId) => {
      const raw = String(epId || "");
      const sepIdx = raw.lastIndexOf("::");
      const path = sepIdx !== -1 ? raw.slice(0, sepIdx) : raw;
      const size = sepIdx !== -1 ? parseInt(raw.slice(sepIdx + 2), 10) : 0;
      const images = [];
      for (let i = 1; i <= size; i++) {
        images.push(`${this.imgBaseUrl}/${path}/${i}.webp`);
      }
      return { images };
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: this.commonHeaders,
      };
    },

    link: {
      domains: ["noymanga.com", "beta.noyteam.online"],
      linkToId: (url) => {
        const match = /\/manga\/(\d+)/i.exec(url);
        return match ? match[1] : null;
      },
    },
  };
}
