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

function unescapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

const MHKAMI_TAGS = [
  "全部", "长条", "大女主", "百合", "耽美", "纯爱", "後宫", "韩漫", "奇幻", "轻小说",
  "生活", "悬疑", "格斗", "搞笑", "伪娘", "竞技", "职场", "萌系", "冒险", "治愈",
  "都市", "霸总", "神鬼", "侦探", "爱情", "古风", "欢乐向", "科幻", "穿越", "性转换",
  "校园", "美食", "剧情", "热血", "节操", "励志", "异世界", "历史", "战争", "恐怖",
];

const MHKAMI_AREAS = [
  { label: "全部", value: "9" },
  { label: "日漫", value: "1" },
  { label: "港台", value: "2" },
  { label: "美漫", value: "3" },
  { label: "国漫", value: "4" },
  { label: "韩漫", value: "5" },
  { label: "未分类", value: "6" },
];

const MHKAMI_STATUSES = [
  { label: "全部", value: "3" },
  { label: "连载中", value: "4" },
  { label: "已完结", value: "1" },
];

const MHKAMI_MIRRORS = [
  "manshen.mikeno.xyz",
  "manshen.kakeno.xyz",
  "manshen.rasoya.xyz",
  "manshen.ratuno.xyz",
  "manshen.tomoya.xyz",
  "m.mhkami.com",
  "2cycomic.com",
];

class MHkami extends ComicSource {
  name = "漫神";

  key = "mhkami";

  version = "1.0.1";

  minAppVersion = "1.0.0";

  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/mhkami.js";

  recommendedPlatforms = ["android", "desktop", "cli"];

  webNote =
    "漫神全部镜像仅限特定区域 IP 访问（其余地区返回 403），且站点未开放浏览器 CORS；推荐使用 Android、桌面端或 CLI 搭配可访问地区节点，或在设置中切换可用镜像域名。";

  _activeMirror = "";
  _activeMirrorFor = "";
  _mirrorProbePromise = null;
  _mirrorProbePreferred = "";

  settings = {
    domains: {
      title: "镜像域名选择",
      type: "select",
      options: MHKAMI_MIRRORS.map((value) => ({ value })),
      default: "manshen.mikeno.xyz",
    },
    customDomain: {
      title: "自定义镜像域名（优先于上方选择，留空则使用下拉镜像）",
      type: "input",
      default: "",
    },
    checkMirrors: {
      title: "检测全部镜像连通性",
      type: "callback",
      buttonText: "检测可用镜像",
      callback: () => this.probeAllMirrors(true),
    },
  };

  _normalizeHost(raw) {
    return String(raw || "")
      .trim()
      .replace(/^https?:\/\//i, "")
      .replace(/\/.*$/, "");
  }

  get configuredDomain() {
    try {
      const custom = this._normalizeHost(this.loadSetting("customDomain"));
      if (custom) return custom;
    } catch (_) {}
    try {
      const val = this._normalizeHost(this.loadSetting("domains"));
      if (val) return val;
    } catch (_) {}
    return "manshen.mikeno.xyz";
  }

  get domain() {
    const preferred = this.configuredDomain;
    if (this._activeMirror && this._activeMirrorFor === preferred) {
      return this._activeMirror;
    }
    return preferred;
  }

  get baseUrl() {
    return `https://${this.domain}`;
  }

  _headersForBase(base) {
    return {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Referer: `${base}/`,
    };
  }

  get headers() {
    return this._headersForBase(this.baseUrl);
  }

  _isRegionDeniedResponse(res) {
    if (!res) return false;
    if (Number(res.status) === 403) return true;
    const body = String(res.body || "");
    return body.includes("The region has been denied") || body.includes("当前区域禁止访问");
  }

  _mirrorCandidates(preferred) {
    const seen = new Set();
    const list = [];
    for (const host of [preferred, ...MHKAMI_MIRRORS]) {
      const h = this._normalizeHost(host);
      if (h && !seen.has(h)) {
        seen.add(h);
        list.push(h);
      }
    }
    return list;
  }

  async probeAllMirrors(showMessage) {
    const preferred = this.configuredDomain;
    const candidates = this._mirrorCandidates(preferred);
    const results = await Promise.all(
      candidates.map(async (host) => {
        const base = `https://${host}`;
        try {
          const res = await Network.get(`${base}/`, this._headersForBase(base));
          return {
            host,
            status: Number(res.status || 0),
            regionDenied: this._isRegionDeniedResponse(res),
          };
        } catch (err) {
          return {
            host,
            status: 0,
            regionDenied: false,
            error: String(err || ""),
          };
        }
      })
    );

    const live = results.find((r) => r.status === 200 && !r.regionDenied);
    if (live) {
      this._activeMirror = live.host;
      this._activeMirrorFor = preferred;
      if (showMessage) {
        UI.showMessage(`检测到可用镜像：${live.host}（共测试 ${results.length} 个镜像）`);
      }
      return live.host;
    }

    if (showMessage) {
      const has403 = results.some((r) => r.regionDenied || r.status === 403);
      if (has403) {
        UI.showMessage("全部镜像均返回地区访问受限 (403)，请切换至可访问节点/代理并在源设置中切换镜像域名");
      } else {
        UI.showMessage("全部镜像均无法连接，请检查网络节点或填写自定义可用镜像域名");
      }
    }
    return null;
  }

  async _findWorkingMirror(preferred) {
    if (this._mirrorProbePromise && this._mirrorProbePreferred === preferred) {
      return this._mirrorProbePromise;
    }
    this._mirrorProbePreferred = preferred;
    this._mirrorProbePromise = this.probeAllMirrors(false).finally(() => {
      this._mirrorProbePromise = null;
    });
    return this._mirrorProbePromise;
  }

  async _requestWithMirrorFallback(method, path, extraHeaders, body) {
    const preferred = this.configuredDomain;
    const base = this.baseUrl;
    const targetUrl = `${base}${path}`;
    const reqHeaders = {
      ...this._headersForBase(base),
      ...(extraHeaders || {}),
    };
    const res =
      method === "POST"
        ? await Network.post(targetUrl, reqHeaders, body)
        : await Network.get(targetUrl, reqHeaders);

    if (res.status === 200 && !this._isRegionDeniedResponse(res)) {
      return res;
    }

    if (this._isRegionDeniedResponse(res)) {
      const working = await this._findWorkingMirror(preferred);
      if (working && `https://${working}` !== base) {
        const retryBase = `https://${working}`;
        const retryHeaders = {
          ...this._headersForBase(retryBase),
          ...(extraHeaders || {}),
        };
        const retryRes =
          method === "POST"
            ? await Network.post(`${retryBase}${path}`, retryHeaders, body)
            : await Network.get(`${retryBase}${path}`, retryHeaders);
        if (retryRes.status === 200 && !this._isRegionDeniedResponse(retryRes)) {
          return retryRes;
        }
      }
      throw "全部镜像均返回地区访问受限 (403)，请切换至可访问节点/代理并在源设置中切换镜像域名";
    }

    throw `HTTP ${res.status} 请求失败 (${targetUrl})`;
  }

  parseDtoComic(item) {
    return new Comic({
      id: String(item.id),
      title: String(item.name || "").trim(),
      subTitle: String(item.author || "").replace(/\\,/g, ", ").trim(),
      cover: resolveUrl(this.baseUrl, item.cover),
      tags: Array.isArray(item.tags) ? item.tags.map((t) => String(t)) : [],
      description: unescapeHtml(item.content || "").trim(),
    });
  }

  async fetchList(area, tags, full, page) {
    const body = `area=${encodeURIComponent(area)}&tags=${encodeURIComponent(tags)}&full=${encodeURIComponent(full)}&page=${encodeURIComponent(String(page || 1))}`;
    const res = await this._requestWithMirrorFallback(
      "POST",
      "/api/comic/index/lists",
      {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "X-Requested-With": "XMLHttpRequest",
      },
      body
    );
    const json = JSON.parse(res.body);
    const list = Array.isArray(json.data) ? json.data : [];
    return {
      comics: list.map((item) => this.parseDtoComic(item)),
      maxPage: Number(json.end) || 1,
    };
  }

  async fetchUpdateDay(day) {
    let res;
    try {
      res = await this._requestWithMirrorFallback("GET", `/update/${day}.html`);
    } catch (err) {
      if (String(err || "").includes("403")) throw err;
      return [];
    }
    const doc = new HtmlDocument(res.body);
    try {
      const comics = [];
      for (const el of doc.querySelectorAll(".update-body li.comic-item")) {
        const a = el.querySelector("a");
        const titleEl = el.querySelector("p.title");
        if (!a || !titleEl) continue;
        const href = String(a.attributes["href"] || "");
        const id = href.replace(/^\/book\//, "").replace(/^\/+|\/+$/g, "");
        if (!id) continue;
        const img = el.querySelector("img");
        const cover = img ? resolveUrl(this.baseUrl, img.attributes["src"] || img.attributes["data-src"]) : "";
        comics.push(
          new Comic({
            id: id,
            title: String(titleEl.text || "").trim(),
            cover: cover,
          })
        );
      }
      return comics;
    } finally {
      doc.dispose();
    }
  }

  explore = [
    {
      title: "漫神",
      type: "multiPartPage",
      load: async () => {
        const jsDay = new Date().getDay();
        const today = jsDay === 0 ? 7 : jsDay;
        const days = [today, today - 1, today - 2].filter((d) => d >= 1);
        const [popularRes, ...dayLists] = await Promise.all([
          this.fetchList("9", "全部", "3", 1),
          ...days.map((d) => this.fetchUpdateDay(d)),
        ]);
        const latest = [];
        const seen = new Set();
        for (const list of dayLists) {
          for (const c of list) {
            if (seen.has(c.id)) continue;
            seen.add(c.id);
            latest.push(c);
          }
        }
        return [
          {
            title: "热门推荐",
            comics: popularRes.comics,
            viewMore: {
              page: "category",
              attributes: { category: "全部", param: "全部" },
            },
          },
          {
            title: "最近更新",
            comics: latest,
            viewMore: null,
          },
        ];
      },
    },
  ];

  category = {
    title: "漫神",
    parts: [
      {
        name: "剧情",
        type: "fixed",
        categories: MHKAMI_TAGS,
        itemType: "category",
        categoryParams: MHKAMI_TAGS,
      },
      {
        name: "地区",
        type: "fixed",
        categories: MHKAMI_AREAS.map((a) => a.label),
        itemType: "category",
        categoryParams: MHKAMI_AREAS.map((a) => `area:${a.value}`),
      },
      {
        name: "进度",
        type: "fixed",
        categories: MHKAMI_STATUSES.map((s) => s.label),
        itemType: "category",
        categoryParams: MHKAMI_STATUSES.map((s) => `full:${s.value}`),
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      let tag = "全部";
      let area = (options && options[0]) || "9";
      let full = (options && options[1]) || "3";

      if (param) {
        if (param.startsWith("area:")) {
          area = param.slice(5);
        } else if (param.startsWith("full:")) {
          full = param.slice(5);
        } else {
          tag = param;
        }
      }
      return this.fetchList(area, tag, full, page || 1);
    },
    optionList: [
      {
        label: "地区",
        options: MHKAMI_AREAS.map((a) => `${a.value}-${a.label}`),
      },
      {
        label: "进度",
        options: MHKAMI_STATUSES.map((s) => `${s.value}-${s.label}`),
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim();
      const res = await this._requestWithMirrorFallback(
        "POST",
        "/api/front/index/search",
        {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "X-Requested-With": "XMLHttpRequest",
        },
        `key=${encodeURIComponent(q)}&page=${encodeURIComponent(String(page || 1))}`
      );
      const json = JSON.parse(res.body);
      const list = Array.isArray(json.data) ? json.data : [];
      return {
        comics: list.map((item) => this.parseDtoComic(item)),
        maxPage: Number(json.end) || 1,
      };
    },
  };

  comic = {
    loadInfo: async (id) => {
      const cleanId = String(id).replace(/^https?:\/\/[^\/]+/i, "").replace(/^\/book\//, "").replace(/^\/+|\/+$/g, "");
      const detailPath = `/book/${cleanId}`;
      const res = await this._requestWithMirrorFallback("GET", detailPath);
      const detailUrl = `${this.baseUrl}${detailPath}`;
      const doc = new HtmlDocument(res.body);
      try {
        const titleEl = doc.querySelector("#js_comic-title");
        const title = titleEl ? String(titleEl.text || "").trim() : "";
        const authorEl = doc.querySelector("span.author");
        const author = authorEl ? String(authorEl.text || "").replace(/\\,/g, ", ").trim() : "";
        const descEl = doc.querySelector("#js_desc_content");
        const description = descEl ? String(descEl.text || "").trim() : "";
        const genres = doc
          .querySelectorAll(".types a.type")
          .map((e) => String(e.text || "").trim())
          .filter(Boolean);
        const originEl = doc.querySelector("span.origin");
        const statusText = originEl ? String(originEl.text || "").trim() : "";
        const coverEl = doc.querySelector(".book-cover img");
        const cover = coverEl ? resolveUrl(this.baseUrl, coverEl.attributes["src"] || coverEl.attributes["data-src"]) : "";
        const updateEl = doc.querySelector(".update_time");
        const updateTime = updateEl ? String(updateEl.text || "").trim() : "";

        const chapters = new Map();
        for (const a of doc.querySelectorAll("a.comic-chapter-link")) {
          const href = String(a.attributes["href"] || "").trim();
          if (!href) continue;
          const chPath = href.startsWith("http") ? href.replace(/^https?:\/\/[^\/]+/i, "") : (href.startsWith("/") ? href : `/${href}`);
          chapters.set(chPath, String(a.text || "").trim() || chPath);
        }

        const tags = {};
        if (author) tags["作者"] = [author];
        if (genres.length > 0) tags["类型"] = genres;
        if (statusText) tags["状态"] = [statusText];

        return new ComicDetails({
          title: title,
          subtitle: author,
          cover: cover,
          description: description,
          tags: tags,
          chapters: chapters,
          updateTime: updateTime || null,
          url: detailUrl,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const chPath = String(epId).startsWith("/") ? epId : `/${epId}`;
      const res = await this._requestWithMirrorFallback("GET", chPath);
      const doc = new HtmlDocument(res.body);
      try {
        const images = [];
        for (const img of doc.querySelectorAll("#img-box img")) {
          const src = resolveUrl(this.baseUrl, img.attributes["src"] || img.attributes["data-src"]);
          if (src) images.push(src);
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
      domains: [
        "manshen.mikeno.xyz",
        "manshen.kakeno.xyz",
        "manshen.rasoya.xyz",
        "manshen.ratuno.xyz",
        "manshen.tomoya.xyz",
        "m.mhkami.com",
        "2cycomic.com",
      ],
      linkToId: (url) => {
        const m = /\/book\/(\d+)/.exec(String(url || ""));
        return m ? m[1] : null;
      },
    },
  };
}
