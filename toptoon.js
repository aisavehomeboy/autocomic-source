/** @type {import('./_venera_.js')} */

function resolveUrl(base, raw) {
  if (!raw) return "";
  const val = String(raw).trim();
  if (!val) return "";
  if (val.startsWith("data:") || val.startsWith("blob:")) return val;
  if (/^https?:\/\//i.test(val)) return val;
  const originMatch = /^(https?:)\/\/([^\/?#]+)/i.exec(base);
  const proto = originMatch ? originMatch[1] : "https:";
  const origin = originMatch ? `${proto}//${originMatch[2]}` : base.replace(/\/+$/, "");
  if (val.startsWith("//")) return `${proto}${val}`;
  if (val.startsWith("/")) return `${origin}${val}`;
  const cleanBase = base.split("#")[0].split("?")[0];
  const dir = cleanBase.endsWith("/") ? cleanBase : cleanBase.replace(/[^\/]*$/, "");
  return `${dir}${val}`;
}

function toPath(raw) {
  if (!raw) return "";
  const val = String(raw).trim();
  if (/^https?:\/\//i.test(val)) {
    const m = /^https?:\/\/[^\/]+(.*)$/i.exec(val);
    return m ? (m[1] || "/") : "/";
  }
  return val.startsWith("/") ? val : `/${val}`;
}

const TOPTOON_IMAGE_HOST = "https://tw-contents-image.toptoon.net";
const TOPTOON_PAGE_SIZE = 30;
const TOPTOON_TIMEOUT_MS = 25000;

class Toptoon extends ComicSource {
  name = "TOPTOON頂通";

  key = "toptoon";

  version = "1.0.1";

  minAppVersion = "1.0.0";

  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/toptoon.js";

  settings = {
    domains: {
      title: "域名",
      type: "input",
      default: "www.toptoon.net",
    },
    adult: {
      title: "18+ 内容",
      type: "switch",
      default: true,
    },
    cookie: {
      title: "登录 Cookie（Web/CLI/手动导入，格式：net_session=...; userKeyToken=...; adultStatus=1）",
      type: "input",
      default: "",
    },
    verifyLoginAction: {
      title: "验证/同步 Toptoon 登录状态（同步上方 Cookie 并检查账号会话）",
      type: "callback",
      buttonText: "验证/同步登录",
      callback: async () => {
        try {
          const raw = String(this._readSetting("cookie", "") || "").trim();
          if (raw) {
            const pairs = this._parseCookiePairs(raw);
            if (pairs.length === 0) {
              UI.showMessage("Cookie 格式无效，请输入 name=value; ... 格式");
              return;
            }
            this._syncCookies(true);
          } else {
            this._syncCookies(false);
          }
          if (this.isWeb) {
            UI.showMessage("已保存 Cookie 配置（注意：Web 端浏览器与 CORS 中转会剥离 Cookie，成人/登录章节请改用桌面或 Android 客户端）");
            return;
          }
          const status = await this._checkLoginStatus();
          UI.showMessage(
            status.loggedIn
              ? "Toptoon 已登录，会话状态有效"
              : "Toptoon 当前未登录（游客态）：请在「账号管理」使用密码 / WebView / Cookie 登录，或在上方填写包含 net_session 的有效 Cookie"
          );
        } catch (e) {
          UI.showMessage(`登录验证失败: ${e && e.message ? e.message : String(e)}`);
        }
      },
    },
    logoutAction: {
      title: "退出登录并清除会话 Cookie",
      type: "callback",
      buttonText: "退出登录/清除 Cookie",
      callback: () => {
        this.account.logout();
        UI.showMessage("已退出 Toptoon 登录并清除会话 Cookie");
      },
    },
  };

  _allCache = null;
  _allCacheAt = 0;
  _fallbackCookieHeader = "";

  _readSetting(key, fallback) {
    try {
      const value = this.loadSetting(key);
      return value === undefined || value === null ? fallback : value;
    } catch (e) {
      return fallback;
    }
  }

  get isWeb() {
    try {
      return APP.platform === "web";
    } catch (e) {
      return false;
    }
  }

  get baseUrl() {
    const val = this._readSetting("domains", "");
    if (val && String(val).trim()) {
      return `https://${String(val).trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
    }
    return "https://www.toptoon.net";
  }

  get cookieDomain() {
    const host = this.baseUrl.replace(/^https?:\/\//i, "").split("/")[0].split(":")[0].toLowerCase();
    return host.startsWith("www.") ? `.${host.slice(4)}` : host;
  }

  get isAdult() {
    const val = this._readSetting("adult", true);
    return val !== undefined && val !== null ? Boolean(val) : true;
  }

  _parseCookiePairs(rawCookie) {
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
    const pairs = [];
    for (const [name, value] of byName.entries()) {
      pairs.push({ name, value });
    }
    return pairs;
  }

  _setCookiesOnStore(pairs, includeAdult = true) {
    const domain = this.cookieDomain;
    const byName = new Map();
    if (includeAdult) {
      byName.set("adultStatus", this.isAdult ? "1" : "0");
    }
    for (const item of pairs || []) {
      if (item && item.name) {
        byName.set(item.name, item.value);
      }
    }
    const cookies = [];
    const headerParts = [];
    for (const [name, value] of byName.entries()) {
      cookies.push(new Cookie({ name, value, domain }));
      headerParts.push(`${name}=${value}`);
    }
    if (cookies.length === 0) {
      this._fallbackCookieHeader = "";
      return true;
    }
    try {
      Network.setCookies(this.baseUrl, cookies);
      this._fallbackCookieHeader = "";
      return true;
    } catch (e) {
      this._fallbackCookieHeader = headerParts.join("; ");
      return false;
    }
  }

  _ensureAdultCookie() {
    this._setCookiesOnStore([], true);
  }

  _syncCookies(force = false) {
    const settingCookie = String(this._readSetting("cookie", "") || "").trim();
    const lastSettingCookie = this.loadData("_last_setting_cookie");
    const clearedCookieVal = this.loadData("_cleared_cookie_val");

    if (force) {
      const target = settingCookie || String(this.loadData("_active_cookie") || "").trim();
      this.deleteData("_cleared_cookie_val");
      this.saveData("_last_setting_cookie", settingCookie);
      if (target) {
        const pairs = this._parseCookiePairs(target);
        if (pairs.length > 0) {
          this.saveData("_active_cookie", target);
          this._setCookiesOnStore(pairs, true);
          return pairs.length;
        }
      }
      this._ensureAdultCookie();
      return 0;
    }

    if (lastSettingCookie === undefined) {
      this.saveData("_last_setting_cookie", settingCookie);
      if (settingCookie && settingCookie !== clearedCookieVal) {
        const pairs = this._parseCookiePairs(settingCookie);
        if (pairs.length > 0) {
          this.saveData("_active_cookie", settingCookie);
          this._setCookiesOnStore(pairs, true);
          return pairs.length;
        }
      }
    } else if (settingCookie !== lastSettingCookie) {
      this.saveData("_last_setting_cookie", settingCookie);
      this.deleteData("_cleared_cookie_val");
      if (settingCookie) {
        const pairs = this._parseCookiePairs(settingCookie);
        if (pairs.length > 0) {
          this.saveData("_active_cookie", settingCookie);
          this._setCookiesOnStore(pairs, true);
          return pairs.length;
        }
      } else {
        this.deleteData("_active_cookie");
        this._fallbackCookieHeader = "";
        try {
          Network.deleteCookies(this.baseUrl);
        } catch (e) {}
        this._ensureAdultCookie();
        return 0;
      }
    }

    const activeCookie = String(this.loadData("_active_cookie") || "").trim();
    if (activeCookie) {
      const pairs = this._parseCookiePairs(activeCookie);
      if (pairs.length > 0) {
        this._setCookiesOnStore(pairs, true);
        return pairs.length;
      }
    }
    this._ensureAdultCookie();
    return 0;
  }

  get headers() {
    this._syncCookies();
    const h = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Referer: `${this.baseUrl}/`,
    };
    if (this._fallbackCookieHeader) {
      h.Cookie = this._fallbackCookieHeader;
    }
    return h;
  }

  init() {
    this._syncCookies();
  }

  async _checkLoginStatus(skipSync = false) {
    const reqHeaders = skipSync
      ? {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Referer: `${this.baseUrl}/`,
          "cache-time": "no",
          ...(this._fallbackCookieHeader ? { Cookie: this._fallbackCookieHeader } : {}),
        }
      : { ...this.headers, "cache-time": "no" };
    const res = await Network.get(`${this.baseUrl}/my/getLoginToken`, reqHeaders, { timeoutMs: TOPTOON_TIMEOUT_MS });
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const json = JSON.parse(String(res.body || "{}"));
    return {
      loggedIn: Number(json?.nowLogined) === 1,
      userKey: String(json?.userKey || ""),
    };
  }

  get account() {
    return {
      login: async (account, pwd) => {
        const acct = String(account || "").trim();
        const pass = String(pwd || "");
        if (!acct || !pass) {
          throw "请输入账号与密码";
        }
        this._ensureAdultCookie();
        let userId = "";
        let phoneCountryNo = "886";
        let phoneNo = "";
        if (acct.includes("@")) {
          userId = acct;
        } else {
          const cleaned = acct.replace(/[\s-]+/g, "");
          const intl = /^\+(886|852|82|65|62|60)(\d+)$/.exec(cleaned);
          if (intl) {
            phoneCountryNo = intl[1];
            phoneNo = intl[2];
          } else {
            phoneNo = cleaned.replace(/^\+/, "");
          }
        }
        const body = [
          "redirect=",
          `userId=${encodeURIComponent(userId)}`,
          `phoneCountryNo=${encodeURIComponent(phoneCountryNo)}`,
          `phoneNo=${encodeURIComponent(phoneNo)}`,
          `userPw=${encodeURIComponent(pass)}`,
          "saveId=1",
          "autoLogin=1",
        ].join("&");

        const res = await Network.post(
          `${this.baseUrl}/member/login_proc`,
          {
            ...this.headers,
            Origin: this.baseUrl,
            Referer: `${this.baseUrl}/`,
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "X-Requested-With": "XMLHttpRequest",
          },
          body
        );
        if (res.status !== 200) {
          throw `Toptoon 登录请求失败 (HTTP ${res.status})`;
        }
        let json;
        try {
          json = JSON.parse(String(res.body || "{}"));
        } catch (e) {
          throw "Toptoon 登录响应异常，可能遇到安全校验，请改用 WebView 或 Cookie 登录";
        }
        if (!json || !json.result) {
          throw json?.message || "Toptoon 账号或密码错误";
        }
        this.deleteData("_cleared_cookie_val");
        this.deleteData("_active_cookie");
        this.saveData("_last_setting_cookie", String(this._readSetting("cookie", "") || "").trim());
        this._ensureAdultCookie();
        return "ok";
      },
      loginWithWebview: {
        url: `${this.baseUrl}/`,
        checkStatus: (url) => {
          return /\/my(?:\/|$|\?)/i.test(String(url || ""));
        },
        onLoginSuccess: () => {
          this.deleteData("_cleared_cookie_val");
          this.deleteData("_active_cookie");
          this.saveData("_last_setting_cookie", String(this._readSetting("cookie", "") || "").trim());
          this._ensureAdultCookie();
        },
      },
      loginWithCookies: {
        fields: ["Cookie (如: net_session=...; userKeyToken=...)"],
        validate: async (values) => {
          const raw = Array.isArray(values) ? String(values[0] || "").trim() : "";
          const pairs = this._parseCookiePairs(raw);
          if (pairs.length === 0) return false;
          this._setCookiesOnStore(pairs, true);
          try {
            const status = await this._checkLoginStatus(true);
            if (status.loggedIn) {
              this.deleteData("_cleared_cookie_val");
              this.saveData("_last_setting_cookie", String(this._readSetting("cookie", "") || "").trim());
              this.saveData("_active_cookie", raw);
              return true;
            }
          } catch (e) {}
          this._fallbackCookieHeader = "";
          try {
            Network.deleteCookies(this.baseUrl);
          } catch (e) {}
          this._ensureAdultCookie();
          return false;
        },
      },
      logout: () => {
        const settingCookie = String(this._readSetting("cookie", "") || "").trim();
        this.saveData("_cleared_cookie_val", settingCookie);
        this.saveData("_last_setting_cookie", settingCookie);
        this.deleteData("_active_cookie");
        this.deleteData("account");
        this._fallbackCookieHeader = "";
        try {
          Network.deleteCookies(this.baseUrl);
        } catch (e) {}
        this._ensureAdultCookie();
      },
      registerWebsite: `${this.baseUrl}/`,
    };
  }

  _toComicSummary(item) {
    const std = item && item.thumbnail && item.thumbnail.standard;
    const rawThumb = Array.isArray(std) ? std[0] : std;
    const cover = rawThumb ? resolveUrl(TOPTOON_IMAGE_HOST, rawThumb) : "";
    const meta = (item && item.meta) || {};
    const author = meta.author && meta.author.authorString ? String(meta.author.authorString).trim() : "";
    const pubDate = item && item.lastUpdated && !Array.isArray(item.lastUpdated)
      ? String(item.lastUpdated.pubDate || "0")
      : "0";
    return {
      id: `/comic/epList/${item.id}`,
      title: String(meta.title || "").trim(),
      subTitle: author,
      cover: cover,
      pubDate: pubDate,
    };
  }

  _toComic(summary) {
    return new Comic({
      id: summary.id,
      title: summary.title,
      subTitle: summary.subTitle,
      cover: summary.cover,
    });
  }

  parseMangaDto(item) {
    return this._toComic(this._toComicSummary(item));
  }

  async _get(url, headers) {
    const baseHeaders = this.headers;
    const mergedHeaders = headers ? { ...baseHeaders, ...headers } : baseHeaders;
    const res = await Network.get(url, mergedHeaders, { timeoutMs: TOPTOON_TIMEOUT_MS });
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    return res;
  }

  async fetchRanking() {
    const res = await this._get(`${this.baseUrl}/ranking`);
    const body = String(res.body || "");
    const m = /jsonFileUrl:\s*\["([^"]+)"/.exec(body);
    if (!m) throw "无法解析排行数据地址";
    const jsonUrl = resolveUrl("https://", m[1].replace(/\\\//g, "/"));
    const dataRes = await this._get(jsonUrl);
    const json = JSON.parse(dataRes.body);
    const list = this.isAdult
      ? (Array.isArray(json.adult) ? json.adult : [])
      : (Array.isArray(json.non_adult) ? json.non_adult : Array.isArray(json.adult) ? json.adult : []);
    return list.map((item) => this.parseMangaDto(item));
  }

  async fetchAllManga() {
    const now = Date.now();
    if (this._allCache && now - this._allCacheAt < 5 * 60 * 1000) {
      return this._allCache;
    }
    const res = await this._get(`${this.baseUrl}/search`);
    const body = String(res.body || "");
    const m = /var\s+jsonFileUrl\s*=\s*'([^']+)'/.exec(body);
    if (!m) throw "无法解析漫画索引地址";
    const jsonUrl = resolveUrl("https://", m[1].replace(/\\\//g, "/"));
    const dataRes = await this._get(jsonUrl);
    const map = JSON.parse(dataRes.body);
    const items = Object.values(map || {}).map((item) => this._toComicSummary(item));
    this._allCache = items;
    this._allCacheAt = now;
    return items;
  }

  async fetchLatestRaw() {
    const items = await this.fetchAllManga();
    const sorted = [...items].sort((a, b) => {
      if (b.pubDate > a.pubDate) return 1;
      if (b.pubDate < a.pubDate) return -1;
      return 0;
    });
    return sorted.map((item) => this._toComic(item));
  }

  paginate(list, page) {
    const p = Math.max(1, Number(page || 1));
    const maxPage = Math.max(1, Math.ceil(list.length / TOPTOON_PAGE_SIZE));
    const start = (p - 1) * TOPTOON_PAGE_SIZE;
    return {
      comics: list.slice(start, start + TOPTOON_PAGE_SIZE),
      maxPage: maxPage,
    };
  }

  explore = [
    {
      title: "热门排行",
      type: "multiPageComicList",
      load: async (page) => {
        const ranking = await this.fetchRanking();
        return this.paginate(ranking, page);
      },
    },
    {
      title: "最新更新",
      type: "multiPageComicList",
      load: async (page) => {
        const latest = await this.fetchLatestRaw();
        return this.paginate(latest, page);
      },
    },
  ];

  category = {
    title: "TOPTOON頂通",
    parts: [
      {
        name: "分类",
        type: "fixed",
        categories: ["热门排行", "最新更新"],
        itemType: "category",
        categoryParams: ["ranking", "latest"],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const list = param === "latest" ? await this.fetchLatestRaw() : await this.fetchRanking();
      return this.paginate(list, page);
    },
  };

  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim().toLowerCase();
      const items = await this.fetchAllManga();
      const matched = items
        .filter((c) => {
          if (!q) return true;
          return (
            c.title.toLowerCase().includes(q) ||
            (c.subTitle && c.subTitle.toLowerCase().includes(q))
          );
        })
        .map((c) => this._toComic(c));
      return this.paginate(matched, page);
    },
  };

  comic = {
    loadInfo: async (id) => {
      let path = toPath(id);
      if (/^\d+$/.test(path.replace(/^\//, ""))) {
        path = `/comic/epList/${path.replace(/^\//, "")}`;
      }
      const detailUrl = `${this.baseUrl}${path}`;
      const res = await this._get(detailUrl, { "cache-time": "no" });
      const doc = new HtmlDocument(res.body);
      try {
        const titleEl = doc.querySelector("section.infoContent div.title");
        const title = titleEl ? String(titleEl.text || "").trim() : "";
        const coverEl = doc.querySelector("div.comicThumb img");
        const cover = coverEl ? resolveUrl(this.baseUrl, coverEl.attributes["src"] || coverEl.attributes["data-src"]) : "";

        const etcEl = doc.querySelector("section.infoContent div.etc");
        let author = "";
        if (etcEl) {
          const etcText = String(etcEl.text || "");
          if (etcText.includes("作家 :")) {
            author = etcText.split("作家 :")[1].split("|")[0].trim();
          }
        }

        const descEl = doc.querySelector("div.comic_story div.desc");
        const description = descEl ? String(descEl.text || "").trim() : "";

        const genres = [];
        const seenTags = new Set();
        for (const a of doc.querySelectorAll("section.infoContent div.hashTag a")) {
          const t = String(a.text || "").replace(/^#/, "").trim();
          if (t && !seenTags.has(t)) {
            seenTags.add(t);
            genres.push(t);
          }
        }

        const isOngoing = doc.querySelector("div.etc span.comicDayBox") !== null;

        const chapters = new Map();
        for (const li of doc.querySelectorAll("section.episode_area ul.list_area li.episodeBox")) {
          const a = li.querySelector("a");
          if (!a) continue;
          const href = a.attributes["href"];
          if (!href) continue;
          const locked = li.querySelector("button.coin, button.gift, button.waitFree") !== null;
          const tEl = li.querySelector("div.title");
          const stEl = li.querySelector("div.subTitle");
          const chName = `${locked ? "🔒" : ""}${tEl ? String(tEl.text || "").trim() : ""} ${stEl ? String(stEl.text || "").trim() : ""}`.trim();
          chapters.set(toPath(href), chName || href);
        }

        const hasInfoPage = Boolean(doc.querySelector("section.infoContent")) || Boolean(doc.querySelector("section.episode_area"));
        if (!hasInfoPage || chapters.size === 0) {
          if (this.isWeb) {
            throw "无法加载漫画章节列表（站点可能因缺少成人确认或登录 Cookie 重定向至首页）：Web 端浏览器与 CORS 中转无法携带 Cookie，请改用 Android / 桌面端并在「漫画源设置」中开启 18+ 或登录。";
          }
          throw "无法加载漫画章节列表（站点已重定向或需成人确认/登录）：请在「漫画源设置」中开启「18+ 内容」、填写 Cookie，或在「账号管理」使用 WebView / 密码登录。";
        }

        const tags = {};
        if (author) tags["作者"] = [author];
        if (genres.length > 0) tags["标签"] = genres;
        if (isOngoing) tags["状态"] = ["连载中"];

        return new ComicDetails({
          title: title,
          subtitle: author,
          cover: cover,
          description: description,
          tags: tags,
          chapters: chapters,
          url: detailUrl,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const chPath = toPath(epId);
      if (/^\/?ch_\d+$/i.test(chPath)) {
        throw this.isWeb
          ? "无法读取章节：Web 端无法透传成人/登录 Cookie 导致目录未加载；请改用 Android / 桌面端并在「漫画源设置」登录后重新进入作品。"
          : "无法读取章节：目录未成功加载，请先在「漫画源设置」或「账号管理」登录并开启 18+ 内容后刷新详情页。";
      }
      const res = await this._get(`${this.baseUrl}${chPath}`, { "cache-time": "no" });
      const doc = new HtmlDocument(res.body);
      try {
        const images = [];
        for (const img of doc.querySelectorAll("article.epContent section.imgWrap div.cImg img")) {
          const src = resolveUrl(this.baseUrl, img.attributes["data-src"] || img.attributes["src"]);
          if (src) images.push(src);
        }
        if (images.length === 0) {
          const redirectedToList =
            doc.querySelector("section.episode_area") !== null ||
            doc.querySelector("[data-alert_page*='formLogin']") !== null ||
            /\/comic\/epList\//i.test(String(res.finalUrl || ""));
          if (redirectedToList) {
            throw this.isWeb
              ? "需要登录 Toptoon 账号后才能阅读：Web 端浏览器与 CORS 中转无法携带 Cookie，请改用 Android / 桌面端并在「漫画源设置」或「账号管理」登录。"
              : "需要登录 Toptoon 账号后才能阅读（站点已重定向或要求登录）：请在「漫画源设置」填写 Cookie，或在「账号管理」使用密码 / Cookie / WebView 登录。";
          }
          throw "未找到章节图片，请确认已完成登录或该章节已解锁";
        }
        return { images: images };
      } finally {
        doc.dispose();
      }
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: this.headers,
      };
    },

    link: {
      domains: ["www.toptoon.net", "toptoon.net"],
      linkToId: (url) => {
        const m = /\/comic\/(?:epList|epView)\/(\d+)/.exec(String(url || ""));
        return m ? `/comic/epList/${m[1]}` : null;
      },
    },
  };
}
