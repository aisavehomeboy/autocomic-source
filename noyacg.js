class NoyAcg extends ComicSource {
  name = "NoyAcg";
  key = "noyacg";
  version = "1.0.1";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/noyacg.js";

  static WEB_BASE_URL = "https://noymanga.com";
  static MIRRORS = [
    "https://api.noyteam.online",
    "https://api.noymanga.com",
    "https://api.noy.asia",
  ];
  static LISTING_PAGE_SIZE = 20;

  _fallbackCookieHeader = "";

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
    cookie: {
      title: "登录 Cookie / 会话凭证（可选，支持 key=val; ... 格式，保存后自动同步至多镜像域名）",
      type: "input",
      default: "",
    },
    loginAction: {
      title: "账号登录 / 同步 Cookie 至全部镜像域名",
      type: "callback",
      buttonText: "登录/同步 Cookie",
      callback: async () => {
        try {
          const rawCookie = this.setting("cookie", "").trim();
          if (rawCookie) {
            const pairs = this.parseCookiePairs(rawCookie);
            if (pairs.length === 0) {
              UI.showMessage("Cookie 格式无效，请输入 key=val; ... 格式");
              return;
            }
            this.syncConfiguredCookies(true);
            await this.syncSessionCookies(null, rawCookie);
            const active = await this.verifySessionActive().catch(() => false);
            UI.showMessage(
              active
                ? "Cookie 已同步至全部镜像域名，会话验证有效"
                : "Cookie 已同步至全部镜像域名，但当前会话未通过登录校验（请确认凭证未过期）"
            );
            return;
          }

          const firstInput = await UI.showInputDialog(
            "NoyAcg 登录 - 请输入账号（或直接粘贴完整 Cookie：key=val; ...）",
            (v) => (v && String(v).trim() ? null : "输入不能为空")
          );
          if (firstInput == null) return;
          const trimmed = String(firstInput).trim();
          if (!trimmed) return;

          if (/^cookie\s*:/i.test(trimmed) || (trimmed.includes("=") && trimmed.includes(";"))) {
            const pairs = this.parseCookiePairs(trimmed);
            if (pairs.length === 0) {
              UI.showMessage("Cookie 格式无效，请输入 key=val; ... 格式");
              return;
            }
            this.deleteData("_cleared_cookie_val");
            this.saveData("_active_cookie", trimmed);
            await this.syncSessionCookies(null, trimmed);
            const active = await this.verifySessionActive().catch(() => false);
            UI.showMessage(
              active
                ? "Cookie 已同步至全部镜像域名，会话验证有效"
                : "Cookie 已同步至全部镜像域名，但当前会话未通过登录校验"
            );
            return;
          }

          const password = await UI.showInputDialog(
            "NoyAcg 登录 - 请输入密码",
            (v) => (v ? null : "密码不能为空")
          );
          if (password == null || !password) return;
          await this.account.login(trimmed, password);
          this.saveData("account", [trimmed, password]);
          UI.showMessage("NoyAcg 登录成功，已同步会话 Cookie 至全部镜像域名");
        } catch (e) {
          UI.showMessage(`操作失败: ${e && e.message ? e.message : String(e)}`);
        }
      },
    },
    logoutAction: {
      title: "退出登录并清除全部镜像域名的 Cookie",
      type: "callback",
      buttonText: "退出登录/清除 Cookie",
      callback: () => {
        this.account.logout();
        UI.showMessage("已退出登录并清除 NoyAcg 全部镜像 Cookie");
      },
    },
  };

  init() {
    this.syncConfiguredCookies();
  }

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
    this.syncConfiguredCookies();
    const h = {
      "User-Agent": "NoyAcg/3.0",
      "allow-adult": this.allowAdult,
    };
    if (this._fallbackCookieHeader) {
      h.Cookie = this._fallbackCookieHeader;
    }
    return h;
  }

  extractHost(url) {
    const match = /^https?:\/\/([^/]+)/i.exec(url);
    return match ? match[1].toLowerCase() : "";
  }

  _mirrorTargets() {
    const set = new Set([NoyAcg.WEB_BASE_URL, ...NoyAcg.MIRRORS, this.baseUrl, this.imgBaseUrl]);
    for (const mirror of NoyAcg.MIRRORS) {
      set.add(mirror.replace("api", "img"));
    }
    return Array.from(set);
  }

  parseCookiePairs(rawCookie) {
    if (!rawCookie) return [];
    let raw = String(rawCookie).trim();
    if (!raw) return [];
    if (/^cookie\s*:/i.test(raw)) {
      raw = raw.replace(/^cookie\s*:/i, "").trim();
    }
    const skipAttrs = {
      path: true,
      domain: true,
      expires: true,
      "max-age": true,
      samesite: true,
      secure: true,
      httponly: true,
    };
    const byName = new Map();
    for (const part of raw.split(/[;\r\n]+/)) {
      const seg = part.trim();
      if (!seg) continue;
      const eqIdx = seg.indexOf("=");
      if (eqIdx <= 0) continue;
      const name = seg.slice(0, eqIdx).trim();
      const value = seg.slice(eqIdx + 1).trim();
      if (!name || skipAttrs[name.toLowerCase()]) continue;
      byName.set(name, value);
    }
    const items = [];
    for (const [name, value] of byName.entries()) {
      items.push({ name, value });
    }
    return items;
  }

  _setCookiesAcrossMirrors(cookieEntries) {
    if (!Array.isArray(cookieEntries) || cookieEntries.length === 0) {
      this._fallbackCookieHeader = "";
      return true;
    }
    let anyFailed = false;
    for (const targetUrl of this._mirrorTargets()) {
      const host = this.extractHost(targetUrl);
      if (!host) continue;
      const cookies = cookieEntries.map(
        (item) => new Cookie({ name: item.name, value: item.value, domain: host })
      );
      try {
        Network.setCookies(targetUrl, cookies);
      } catch (e) {
        anyFailed = true;
      }
    }
    if (anyFailed) {
      this._fallbackCookieHeader = cookieEntries
        .map((item) => `${item.name}=${item.value}`)
        .join("; ");
      return false;
    }
    this._fallbackCookieHeader = "";
    return true;
  }

  syncConfiguredCookies(force = false) {
    const settingCookie = this.setting("cookie", "").trim();
    const lastSettingCookie = this.loadData("_last_setting_cookie");
    const clearedCookieVal = this.loadData("_cleared_cookie_val");

    if (force) {
      const target = settingCookie || String(this.loadData("_active_cookie") || "").trim();
      this.deleteData("_cleared_cookie_val");
      this.saveData("_last_setting_cookie", settingCookie);
      if (target) {
        const pairs = this.parseCookiePairs(target);
        if (pairs.length > 0) {
          this.saveData("_active_cookie", target);
          this._setCookiesAcrossMirrors(pairs);
          return pairs.length;
        }
      }
      return 0;
    }

    if (lastSettingCookie === undefined) {
      this.saveData("_last_setting_cookie", settingCookie);
      if (settingCookie && settingCookie !== clearedCookieVal) {
        const pairs = this.parseCookiePairs(settingCookie);
        if (pairs.length > 0) {
          this.saveData("_active_cookie", settingCookie);
          this._setCookiesAcrossMirrors(pairs);
          return pairs.length;
        }
      }
    } else if (settingCookie !== lastSettingCookie) {
      this.saveData("_last_setting_cookie", settingCookie);
      this.deleteData("_cleared_cookie_val");
      if (settingCookie) {
        const pairs = this.parseCookiePairs(settingCookie);
        if (pairs.length > 0) {
          this.saveData("_active_cookie", settingCookie);
          this._setCookiesAcrossMirrors(pairs);
          return pairs.length;
        }
      } else {
        this.deleteData("_active_cookie");
        this._fallbackCookieHeader = "";
        for (const targetUrl of this._mirrorTargets()) {
          try {
            Network.deleteCookies(targetUrl);
          } catch (e) {}
        }
        return 0;
      }
    }

    const activeCookie = String(this.loadData("_active_cookie") || "").trim();
    if (activeCookie) {
      const pairs = this.parseCookiePairs(activeCookie);
      if (pairs.length > 0) {
        this._setCookiesAcrossMirrors(pairs);
        return pairs.length;
      }
    }
    return 0;
  }

  parseSetCookiePairs(setCookieHeader) {
    if (!setCookieHeader) return [];
    const rawList = Array.isArray(setCookieHeader) ? setCookieHeader : [String(setCookieHeader)];
    const items = [];
    for (const rawHeader of rawList) {
      const parts = String(rawHeader).split(/,\s*(?=[A-Za-z0-9_!#$%&'*+.^`|~-]+=)/);
      for (const part of parts) {
        const firstSeg = part.split(";")[0];
        if (!firstSeg) continue;
        const eqIdx = firstSeg.indexOf("=");
        if (eqIdx <= 0) continue;
        const name = firstSeg.slice(0, eqIdx).trim();
        const value = firstSeg.slice(eqIdx + 1).trim();
        if (name) items.push({ name, value });
      }
    }
    return items;
  }

  async syncSessionCookies(setCookieHeader, extraCookieRaw) {
    const cookieMap = new Map();
    const readUrls = [NoyAcg.WEB_BASE_URL, this.baseUrl];
    for (const targetUrl of readUrls) {
      try {
        const stored = await Network.getCookies(targetUrl);
        for (const c of stored || []) {
          if (c && c.name) cookieMap.set(c.name, c.value || "");
        }
      } catch (e) {
        // ignore cookie read errors
      }
    }
    for (const item of this.parseSetCookiePairs(setCookieHeader)) {
      cookieMap.set(item.name, item.value);
    }
    const manualRaw =
      extraCookieRaw !== undefined
        ? extraCookieRaw
        : String(this.loadData("_active_cookie") || "").trim();
    if (manualRaw) {
      for (const item of this.parseCookiePairs(manualRaw)) {
        cookieMap.set(item.name, item.value);
      }
    }
    if (cookieMap.size === 0) return;

    const entries = [];
    for (const [name, value] of cookieMap.entries()) {
      entries.push({ name, value });
    }
    this._setCookiesAcrossMirrors(entries);
  }

  async verifySessionActive(skipSync = false) {
    if (!skipSync) {
      this.syncConfiguredCookies();
    }
    const headers = {
      "User-Agent": "NoyAcg/3.0",
      "allow-adult": this.allowAdult,
      "Content-Type": "application/x-www-form-urlencoded",
      ...(this._fallbackCookieHeader ? { Cookie: this._fallbackCookieHeader } : {}),
    };
    const res = await Network.post(
      `${this.baseUrl}/api/readLeaderboard`,
      headers,
      "type=day&page=1"
    );
    if (res.status !== 200) return false;
    const json = JSON.parse(String(res.body || "{}"));
    return Boolean(json && json.status !== "login");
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
        throw "请在「账号管理」或「漫画源设置」中登录、填写 Cookie 或使用 WebView 登录";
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
      this.deleteData("_cleared_cookie_val");
      this.deleteData("_active_cookie");
      this.saveData("_last_setting_cookie", this.setting("cookie", "").trim());
      await this.syncSessionCookies(res.headers && res.headers["set-cookie"]);
      return "ok";
    },

    loginWithWebview: {
      url: NoyAcg.WEB_BASE_URL,
      checkStatus: (url, title) => {
        return url.indexOf("noymanga.com") !== -1 && url.indexOf("/user") !== -1;
      },
      onLoginSuccess: async () => {
        this.deleteData("_cleared_cookie_val");
        this.deleteData("_active_cookie");
        this.saveData("_last_setting_cookie", this.setting("cookie", "").trim());
        await this.syncSessionCookies(null);
      },
    },

    loginWithCookies: {
      fields: ["Cookie (如: key1=val1; key2=val2)"],
      validate: async (values) => {
        const raw = Array.isArray(values) ? String(values[0] || "").trim() : "";
        const pairs = this.parseCookiePairs(raw);
        if (pairs.length === 0) return false;
        this._setCookiesAcrossMirrors(pairs);
        try {
          const ok = await this.verifySessionActive(true);
          if (ok) {
            this.deleteData("_cleared_cookie_val");
            this.saveData("_last_setting_cookie", this.setting("cookie", "").trim());
            this.saveData("_active_cookie", raw);
            return true;
          }
        } catch (e) {}
        this._fallbackCookieHeader = "";
        for (const targetUrl of this._mirrorTargets()) {
          try {
            Network.deleteCookies(targetUrl);
          } catch (e) {}
        }
        return false;
      },
    },

    logout: () => {
      const settingCookie = this.setting("cookie", "").trim();
      this.saveData("_cleared_cookie_val", settingCookie);
      this.saveData("_last_setting_cookie", settingCookie);
      this.deleteData("_active_cookie");
      this.deleteData("account");
      this._fallbackCookieHeader = "";
      for (const targetUrl of this._mirrorTargets()) {
        try {
          Network.deleteCookies(targetUrl);
        } catch (e) {}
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
