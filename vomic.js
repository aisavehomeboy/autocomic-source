class Vomic extends ComicSource {
  name = "vomic";
  key = "vomic";
  version = "1.0.1";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/vomic.js";

  static BASE_URL = "https://vomicmh.com";
  static BASE_HOST = "vomicmh.com";
  static API_BASE = "https://api.vomicmh.com/pics_new/pics";
  static SALT = "hhhasda";
  static INITIAL_HASH = -1640531527;
  static MANGA_LIMIT = 20;
  static SEARCH_LIMIT = 10;
  static UPDATE_LIMIT = 15;

  static BASE_HEADERS = {
    "user-agent": "Dart/3.13 (dart:io)",
    platform: "android",
    "hide-content": "0",
    name: "pics",
    version: "1.2.1",
  };

  rotateLeft(n, d) {
    return ((n << d) | (n >>> (32 - d))) | 0;
  }

  computeSignHash(data, timestamp) {
    const keyBytes = new Uint8Array(Convert.encodeUtf8(Vomic.SALT));
    let hash = Vomic.INITIAL_HASH | 0;

    for (let i = 0; i < keyBytes.length; i++) {
      hash = this.rotateLeft((hash ^ (keyBytes[i] & 0xff)) | 0, 7);
    }

    const msgBytes = new Uint8Array(Convert.encodeUtf8(`${data}${timestamp}${Vomic.SALT}`));
    for (let i = 0; i < msgBytes.length; i++) {
      const k = keyBytes[i % keyBytes.length] & 0xff;
      const mix = i % 2 === 0 ? k * 8 : k >>> 1;
      hash = (this.rotateLeft((hash ^ (msgBytes[i] & 0xff)) | 0, 5) ^ mix) | 0;
    }

    for (let i = 0; i < keyBytes.length; i++) {
      hash = this.rotateLeft((hash ^ ((keyBytes[i] & 0xff) * 16)) | 0, 9);
    }

    return (hash >>> 0).toString(16).padStart(8, "0");
  }

  buildSignHeaders(queryParams, bodyParams, extraHeaders) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const merged = Object.create(null);
    if (queryParams) {
      for (const [k, v] of Object.entries(queryParams)) {
        if (v !== undefined && v !== null) merged[k] = String(v);
      }
    }
    if (bodyParams) {
      for (const [k, v] of Object.entries(bodyParams)) {
        if (v !== undefined && v !== null) merged[k] = String(v);
      }
    }
    const payload = Object.keys(merged)
      .sort()
      .filter((k) => merged[k] !== "")
      .map((k) => `${k}=${merged[k]}`)
      .join("&");

    const encoded = Convert.encodeBase64(Convert.encodeUtf8(`${payload}${timestamp}${Vomic.SALT}`));
    const signature = this.computeSignHash(encoded, timestamp);

    return {
      ...Vomic.BASE_HEADERS,
      ...(extraHeaders || {}),
      t: timestamp,
      s: signature,
    };
  }

  buildApiUrl(path, queryParams) {
    const entries = Object.entries(queryParams || {}).filter(
      ([, v]) => v !== undefined && v !== null
    );
    const qs = entries
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join("&");
    return qs ? `${Vomic.API_BASE}/${path}?${qs}` : `${Vomic.API_BASE}/${path}`;
  }

  async apiGet(path, queryParams, extraHeaders) {
    const url = this.buildApiUrl(path, queryParams);
    const headers = this.buildSignHeaders(queryParams, null, extraHeaders);
    const res = await Network.get(url, headers);
    return res;
  }

  parseResult(res) {
    if (res.status !== 200) {
      throw `Invalid status code: ${res.status}`;
    }
    const json = JSON.parse(String(res.body || "{}"));
    if (json.code !== 200) {
      throw json.message || `请求失败 (${json.code})`;
    }
    return json.data;
  }

  toComicSummary(m) {
    const tagList = [];
    const seen = new Set();
    const pushTag = (t) => {
      const s = String(t || "").trim();
      if (s && !seen.has(s)) {
        seen.add(s);
        tagList.push(s);
      }
    };
    for (const c of m.cat || []) pushTag(c && c.name);
    for (const t of m.tag || []) pushTag(t && t.name);
    if (typeof m.tags === "string") {
      for (const s of m.tags.split(" ")) pushTag(s);
    }
    return new Comic({
      id: String(m.id),
      title: String(m.name || ""),
      subTitle: String(m.author || ""),
      cover: String(m.cover || ""),
      tags: tagList,
      description: String(m.intro || ""),
    });
  }

  _readSetting(key, fallback) {
    try {
      const value = this.loadSetting(key);
      return value === undefined || value === null ? fallback : value;
    } catch (e) {
      return fallback;
    }
  }

  _cleanToken(raw) {
    return String(raw || "")
      .trim()
      .replace(/^Bearer\s+/i, "")
      .trim();
  }

  _resolveToken() {
    const settingToken = this._cleanToken(this._readSetting("token", ""));
    const lastSettingToken = this.loadData("_last_setting_token");
    let savedToken = this._cleanToken(this.loadData("token") || "");

    if (lastSettingToken === undefined) {
      this.saveData("_last_setting_token", settingToken);
      if (settingToken && !savedToken) {
        this.saveData("token", settingToken);
        savedToken = settingToken;
      }
    } else if (settingToken !== lastSettingToken) {
      this.saveData("_last_setting_token", settingToken);
      if (settingToken) {
        this.saveData("token", settingToken);
        savedToken = settingToken;
      } else {
        this.deleteData("token");
        savedToken = "";
      }
    }

    return savedToken || "";
  }

  init() {
    this._resolveToken();
  }

  get settings() {
    const savedToken = this._cleanToken(this.loadData("token") || "");
    return {
      token: {
        title: "登录 Token（Bearer Token，可直接粘贴保存，或通过下方/账号管理登录后自动同步）",
        type: "input",
        default: savedToken,
      },
      loginAction: {
        title: "账号密码登录（弹窗输入账号密码后自动保存并同步 Token）",
        type: "callback",
        buttonText: "账号登录",
        callback: async () => {
          try {
            const username = await UI.showInputDialog(
              "Vomic 登录 - 请输入账号（邮箱/手机号/用户名）",
              (val) => (val && String(val).trim() ? null : "账号不能为空")
            );
            if (username == null) return;
            const trimmedUser = String(username).trim();
            if (!trimmedUser) return;
            const password = await UI.showInputDialog(
              "Vomic 登录 - 请输入密码",
              (val) => (val ? null : "密码不能为空")
            );
            if (password == null || !password) return;
            await this.account.login(trimmedUser, password);
            this.saveData("account", [trimmedUser, password]);
            UI.showMessage("登录成功，Token 已自动保存并同步");
          } catch (e) {
            UI.showMessage(`登录失败: ${e && e.message ? e.message : String(e)}`);
          }
        },
      },
      logoutAction: {
        title: "退出登录并清除已保存的 Token",
        type: "callback",
        buttonText: "清除 Token",
        callback: () => {
          this.account.logout();
          UI.showMessage("已退出登录并清除 Vomic Token");
        },
      },
    };
  }

  account = {
    login: async (account, pwd) => {
      const bodyObj = {
        identity: String(account || ""),
        password: String(pwd || ""),
      };
      const headers = this.buildSignHeaders(null, bodyObj, {
        "content-type": "application/json",
      });
      const res = await Network.post(
        this.buildApiUrl("login"),
        headers,
        JSON.stringify(bodyObj)
      );
      if (res.status !== 200) {
        throw `登录失败 (${res.status})`;
      }
      const json = JSON.parse(String(res.body || "{}"));
      if (json.code !== 200 || !json.token) {
        throw json.message || `登录失败 (${json.code})`;
      }
      const clean = this._cleanToken(json.token);
      this.saveData("token", clean);
      const curSetting = this._cleanToken(this._readSetting("token", ""));
      this.saveData("_last_setting_token", curSetting);
      return "ok";
    },
    logout: () => {
      this.deleteData("token");
      this.deleteData("account");
      const curSetting = this._cleanToken(this._readSetting("token", ""));
      this.saveData("_last_setting_token", curSetting);
    },
    registerWebsite: Vomic.BASE_URL,
  };

  explore = [
    {
      title: "vomic 最热",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Number(page || 1);
        const list = this.parseResult(
          await this.apiGet("c/getCartoonList", {
            page: String(p),
            limit: String(Vomic.MANGA_LIMIT),
            sort: "hot_value",
          })
        );
        const items = Array.isArray(list) ? list : [];
        return {
          comics: items.map((m) => this.toComicSummary(m)),
          maxPage: items.length >= Vomic.MANGA_LIMIT ? p + 1 : p,
        };
      },
    },
    {
      title: "vomic 最新",
      type: "multiPageComicList",
      load: async (page) => {
        const p = Number(page || 1);
        const list = this.parseResult(
          await this.apiGet("c/getUpdateBook", {
            page: String(p),
            limit: String(Vomic.UPDATE_LIMIT),
          })
        );
        const items = Array.isArray(list) ? list : [];
        return {
          comics: items.map((m) => this.toComicSummary(m)),
          maxPage: items.length >= Vomic.UPDATE_LIMIT ? p + 1 : p,
        };
      },
    },
  ];

  category = {
    title: "vomic",
    parts: [
      {
        name: "分类",
        type: "dynamic",
        loader: async () => {
          const list = this.parseResult(await this.apiGet("c/getCatList"));
          const items = [
            {
              label: "全部",
              target: {
                page: "category",
                attributes: {
                  category: "全部",
                  param: "0",
                },
              },
            },
          ];
          for (const cat of Array.isArray(list) ? list : []) {
            items.push({
              label: String(cat.name || ""),
              target: {
                page: "category",
                attributes: {
                  category: String(cat.name || ""),
                  param: String(cat.id),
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
      const p = Number(page || 1);
      const query = {
        page: String(p),
        limit: String(Vomic.MANGA_LIMIT),
        cat_id: param || "0",
        sort: (options && options[0]) || "",
        process: (options && options[1]) || "",
        creativity: (options && options[2]) || "",
        region: (options && options[3]) || "",
        dis_type: (options && options[4]) || "",
      };
      const list = this.parseResult(await this.apiGet("c/getCartoonList", query));
      const items = Array.isArray(list) ? list : [];
      return {
        comics: items.map((m) => this.toComicSummary(m)),
        maxPage: items.length >= Vomic.MANGA_LIMIT ? p + 1 : p,
      };
    },
    optionList: [
      {
        label: "排序",
        options: ["-默认", "hot_value-最热", "process_at-最新"],
      },
      {
        label: "状态",
        options: ["-全部", "连载中-连载中", "已完结-已完结"],
      },
      {
        label: "来源",
        options: ["-全部", "原创-原创", "汉化-汉化", "转载-转载"],
      },
      {
        label: "地区",
        options: ["-全部", "大陆-大陆", "日本-日本", "韩国-韩国", "港台-港台", "欧美-欧美", "其他-其他"],
      },
      {
        label: "类型",
        options: ["-全部", "条漫-条漫", "页漫-页漫", "其他-其他"],
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const p = Number(page || 1);
      const q = String(keyword || "").trim();
      const limit = q ? Vomic.SEARCH_LIMIT : Vomic.MANGA_LIMIT;
      const query = {
        page: String(p),
        limit: String(limit),
      };
      if (q) query.keyword = q;
      const list = this.parseResult(await this.apiGet("c/getCartoonList", query));
      const items = Array.isArray(list) ? list : [];
      return {
        comics: items.map((m) => this.toComicSummary(m)),
        maxPage: items.length >= limit ? p + 1 : p,
      };
    },
    optionList: [],
  };

  comic = {
    loadInfo: async (id) => {
      const mangaId = String(id || "").trim();
      const [m, recList] = await Promise.all([
        this.apiGet("c/getCartoonInfoV1", { car_id: mangaId }).then((r) => this.parseResult(r)),
        this.apiGet("c/getDetailRecommendList")
          .then((r) => this.parseResult(r))
          .catch(() => []),
      ]);

      const tagList = [];
      const seen = new Set();
      const pushTag = (t) => {
        const s = String(t || "").trim();
        if (s && !seen.has(s)) {
          seen.add(s);
          tagList.push(s);
        }
      };
      for (const c of m.cat || []) pushTag(c && c.name);
      for (const t of m.tag || []) pushTag(t && t.name);
      if (typeof m.tags === "string") {
        for (const s of m.tags.split(" ")) pushTag(s);
      }

      const tags = {};
      if (m.author) tags["作者"] = [String(m.author)];
      if (m.process) tags["状态"] = [String(m.process)];
      if (tagList.length > 0) tags["标签"] = tagList;

      const groups = Array.isArray(m.chapter_list) ? m.chapter_list : [];
      const allChapters = groups.flatMap((g) => (Array.isArray(g.values) ? g.values : []));
      const namedGroups = new Set(
        allChapters.map((ch) => String(ch.group_name || "").trim()).filter(Boolean)
      );

      let chapters = new Map();
      let updateTime = "";
      if (namedGroups.size > 1) {
        for (const ch of allChapters) {
          const groupTitle = String(ch.group_name || "").trim() || "默认";
          if (!chapters.has(groupTitle)) {
            chapters.set(groupTitle, new Map());
          }
          chapters.get(groupTitle).set(String(ch.id), String(ch.name || ch.id));
          if (ch.created_at || ch.updated_at) {
            updateTime = String(ch.created_at || ch.updated_at);
          }
        }
      } else {
        for (const ch of allChapters) {
          chapters.set(String(ch.id), String(ch.name || ch.id));
          if (ch.created_at || ch.updated_at) {
            updateTime = String(ch.created_at || ch.updated_at);
          }
        }
      }

      const views = Number(m.view_num || 0);
      const likes = Number(m.likes_num || 0);
      const stats = `👁️ ${views}  ❤️ ${likes}`;
      const description = m.intro ? `${stats}\n\n${m.intro}` : stats;

      const recommend = (Array.isArray(recList) ? recList : []).map((r) => this.toComicSummary(r));

      return new ComicDetails({
        title: String(m.name || ""),
        cover: String(m.cover || ""),
        description,
        tags,
        chapters,
        recommend,
        updateTime,
        url: `${Vomic.BASE_URL}/detail/${mangaId}`,
      });
    },

    loadEp: async (comicId, epId) => {
      const chapterId = String(epId || "").split("/").pop();
      let token = this._resolveToken();

      const fetchPages = async (tok) => {
        return this.apiGet(
          "c/getChapterInfo",
          { c_id: chapterId },
          { Authorization: `Bearer ${tok}`, "cache-time": "no" }
        );
      };

      if (!token) {
        const creds = this.loadData("account");
        if (Array.isArray(creds) && creds.length >= 2) {
          await this.account.login(creds[0], creds[1]);
          token = this._resolveToken();
        } else {
          throw "请先在「账号管理」或「漫画源设置」中登录或填写 Token";
        }
      }

      let res = await fetchPages(token);
      let needRelogin = res.status === 401;
      if (!needRelogin && res.status === 200) {
        try {
          const probeJson = JSON.parse(String(res.body || "{}"));
          if (probeJson.code === 401) needRelogin = true;
        } catch (e) {}
      }
      if (needRelogin) {
        const creds = this.loadData("account");
        if (Array.isArray(creds) && creds.length >= 2) {
          await this.account.login(creds[0], creds[1]);
          token = this._resolveToken();
          res = await fetchPages(token);
        } else {
          throw "登录已过期或 Token 无效，请在「账号管理」或「漫画源设置」重新登录或更新 Token";
        }
      }

      const data = this.parseResult(res);
      const imgList = (data && data.img_list) || [];
      return {
        images: imgList.map((img) => img && img.url).filter(Boolean),
      };
    },

    link: {
      domains: ["vomicmh.com", "www.vomicmh.com"],
      linkToId: (url) => {
        const match = /^https?:\/\/(?:www\.)?vomicmh\.com\/(?:detail|chapter)\/(\d+)/i.exec(url);
        return match ? match[1] : null;
      },
    },
  };
}
