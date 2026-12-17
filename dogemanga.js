/** @type {import('./_venera_.js')} */
class DogeManga extends ComicSource {
  name = "漫畫狗";
  key = "dogemanga";
  version = "1.0.1";
  minAppVersion = "1.0.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/dogemanga.js";

  recommendedPlatforms = ["android", "desktop", "cli"];

  webNote =
    "dogemanga.com 对部分出口 IP 及 Web 公共 CORS 中继返回 Cloudflare 403 WAF 拦截（非人机验证码跳转）；推荐使用 Android、桌面端或 CLI 搭配可用网络节点访问，或在设置中配置自定义镜像域名。";

  settings = {
    domains: {
      title: "主域名 / 自定义镜像域名",
      type: "input",
      default: "dogemanga.com",
    },
    checkConnection: {
      title: "检测站点连通性",
      type: "callback",
      buttonText: "立即检测",
      callback: async () => {
        try {
          const data = await this.fetchCards(`${this.baseUrl}/_search`);
          UI.showMessage(`连接正常：${this.baseUrl}（返回 ${data.comics.length} 条结果）`);
        } catch (err) {
          UI.showMessage(String(err));
        }
      },
    },
  };

  _categoryCursors = new Map();

  get baseUrl() {
    let domain = "dogemanga.com";
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) domain = String(val).trim();
    } catch (_) {}
    if (!/^https?:\/\//i.test(domain)) domain = "https://" + domain;
    return domain.replace(/\/+$/, "");
  }

  get headers() {
    return {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      Referer: this.baseUrl + "/",
    };
  }

  resolveUrl(url) {
    if (!url) return "";
    const s = String(url).trim();
    if (!s) return "";
    if (s.startsWith("//")) return "https:" + s;
    if (/^https?:\/\//i.test(s)) return s;
    if (s.startsWith("/")) return this.baseUrl + s;
    return this.baseUrl + "/" + s;
  }

  get isWeb() {
    try {
      return typeof APP !== "undefined" && APP && APP.platform === "web";
    } catch (_) {
      return false;
    }
  }

  get host() {
    return this.baseUrl.replace(/^https?:\/\//i, "").split("/")[0];
  }

  _getHeader(headers, name) {
    if (!headers || typeof headers !== "object") return "";
    const target = String(name || "").toLowerCase();
    for (const k of Object.keys(headers)) {
      if (String(k).toLowerCase() === target) {
        return String(headers[k] || "");
      }
    }
    return "";
  }

  _isCfChallengeResponse(res) {
    if (!res) return false;
    const cfMitigated = this._getHeader(res.headers, "cf-mitigated").toLowerCase();
    if (cfMitigated.includes("challenge")) return true;
    const status = Number(res.status || 0);
    if (status !== 202 && status !== 403 && status !== 429 && status !== 503) return false;
    const body = String(res.body || "").toLowerCase();
    return (
      body.includes("_cf_chl_opt") ||
      body.includes("challenge-platform/h/") ||
      body.includes("cf-browser-verification") ||
      (body.includes("just a moment") && body.includes("cloudflare"))
    );
  }

  _isCfWafBlockResponse(res) {
    if (!res || Number(res.status) !== 403) return false;
    const body = String(res.body || "");
    return (
      body.includes("Sorry, you have been blocked") ||
      body.includes("Attention Required!") ||
      body.includes("You are unable to access") ||
      body.includes("cf-error") ||
      this._getHeader(res.headers, "server").toLowerCase().includes("cloudflare")
    );
  }

  _assertResponse(res, url) {
    if (this._isCfChallengeResponse(res)) {
      if (this.isWeb) {
        throw `Cloudflare 验证拦截 (${url})：Web 端无法弹出内置验证窗口，请在漫画源「登录 → Cookie」导入 cf_clearance，或改用 Android / 桌面端 / CLI 客户端。`;
      }
      throw `Cloudflare 人机验证拦截 (${url})：请通过验证弹窗或漫画源「登录」中的内置浏览器完成验证后重试。`;
    }
    if (this._isCfWafBlockResponse(res) || res.status === 403) {
      throw "Cloudflare 拦截了当前出口 IP 访问（非人机验证码跳转），请尝试切换网络节点、代理或使用桌面/安卓端后重试";
    }
    if (res.status !== 200) {
      throw `HTTP ${res.status} 请求失败 (${url})`;
    }
  }

  account = (() => {
    const self = this;
    return {
      loginWithWebview: {
        get url() {
          return self.baseUrl + "/";
        },
        checkStatus: (url, title) => {
          const t = String(title || "");
          if (
            t.includes("Just a moment") ||
            t.includes("Attention Required") ||
            t.includes("Cloudflare")
          ) {
            return false;
          }
          const u = String(url || "");
          return /^https?:\/\//i.test(u) && u.includes(self.host);
        },
        onLoginSuccess: async () => {
          try {
            const cookies = await Network.getCookies(self.baseUrl);
            if (Array.isArray(cookies) && cookies.some((c) => c && c.name === "cf_clearance")) {
              self.saveData("has_cf_clearance", true);
            }
          } catch (_) {}
        },
      },
      loginWithCookies: {
        fields: ["cf_clearance"],
        validate: async (values) => {
          const token = values && values[0] ? String(values[0]).trim() : "";
          if (!token) return false;
          Network.setCookies(self.baseUrl, [
            new Cookie({
              name: "cf_clearance",
              value: token,
              domain: self.host,
              path: "/",
            }),
          ]);
          const res = await Network.get(`${self.baseUrl}/_search`, {
            ...self.headers,
            Accept: "application/json, text/javascript, */*; q=0.01",
            "X-Requested-With": "XMLHttpRequest",
          });
          if (res.status !== 200 || self._isCfChallengeResponse(res) || self._isCfWafBlockResponse(res)) {
            return false;
          }
          self.saveData("has_cf_clearance", true);
          return true;
        },
      },
      logout: () => {
        try {
          Network.deleteCookies(self.baseUrl);
        } catch (_) {}
        try {
          self.deleteData("has_cf_clearance");
        } catch (_) {}
      },
    };
  })();

  parseCardsDto(json) {
    const cards = Array.isArray(json && json.manga_cards) ? json.manga_cards : [];
    const html = cards.join("");
    const comics = [];
    if (html) {
      const doc = new HtmlDocument(html);
      try {
        for (const card of doc.querySelectorAll(".site-card[data-manga-id]")) {
          const id = String(card.attributes["data-manga-id"] || "").trim();
          const titleEl = card.querySelector(".site-card__manga-title");
          const title = titleEl ? String(titleEl.text || "").trim() : "";
          if (!id || !title) continue;
          const img = card.querySelector("img.card-img-top") || card.querySelector("img");
          const cover = img ? this.resolveUrl(img.attributes["src"]) : "";
          comics.push(
            new Comic({
              id: id,
              title: title,
              cover: cover,
            })
          );
        }
      } finally {
        doc.dispose();
      }
    }
    return {
      comics: comics,
      next: json && json.next ? String(json.next) : null,
    };
  }

  async fetchCards(url) {
    const targetUrl = this.resolveUrl(url);
    const res = await Network.get(targetUrl, {
      ...this.headers,
      Accept: "application/json, text/javascript, */*; q=0.01",
      "X-Requested-With": "XMLHttpRequest",
    });
    this._assertResponse(res, targetUrl);
    let json;
    try {
      json = JSON.parse(res.body);
    } catch (_) {
      throw "Cloudflare 拦截了当前出口 IP 访问（非人机验证码跳转），请尝试切换网络节点、代理或使用桌面/安卓端后重试";
    }
    return this.parseCardsDto(json);
  }

  explore = [
    {
      title: "热门漫画",
      type: "multiPageComicList",
      loadNext: async (next) => {
        const target = next ? next : `${this.baseUrl}/_search`;
        return await this.fetchCards(target);
      },
    },
    {
      title: "最新更新",
      type: "multiPageComicList",
      loadNext: async (next) => {
        const target = next ? next : `${this.baseUrl}/_search?s=1`;
        return await this.fetchCards(target);
      },
    },
  ];

  category = {
    title: "漫畫狗",
    parts: [
      {
        name: "浏览",
        type: "fixed",
        categories: ["热门漫画", "最新更新"],
        itemType: "category",
        categoryParams: ["popular", "latest"],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const p = Math.max(1, Number(page || 1));
      let sortKey = options && options[0] ? options[0] : "popular";
      if (param === "popular" || param === "latest") {
        sortKey = param;
      }
      const firstUrl =
        sortKey === "latest" ? `${this.baseUrl}/_search?s=1` : `${this.baseUrl}/_search`;

      let urls = this._categoryCursors.get(sortKey);
      if (p === 1 || !urls) {
        urls = [firstUrl];
        this._categoryCursors.set(sortKey, urls);
      }
      while (urls.length < p) {
        const prevUrl = urls[urls.length - 1];
        const prevData = await this.fetchCards(prevUrl);
        if (!prevData.next) {
          return { comics: [], maxPage: urls.length };
        }
        urls.push(prevData.next);
      }
      const targetUrl = urls[p - 1];
      const data = await this.fetchCards(targetUrl);
      if (data.next && urls.length === p) {
        urls.push(data.next);
      }
      return {
        comics: data.comics,
        maxPage: data.next ? p + 1 : p,
      };
    },
    optionList: [
      {
        label: "排序",
        options: ["popular-热门", "latest-最新"],
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const p = Math.max(1, Number(page || 1));
      const q = String(keyword || "").trim();
      let url = `${this.baseUrl}/_search?q=${encodeURIComponent(q)}`;
      if (p > 1) {
        url += `&o=${(p - 1) * 24}`;
      }
      const data = await this.fetchCards(url);
      return {
        comics: data.comics,
        maxPage: data.next ? p + 1 : p,
      };
    },
    optionList: [],
    enableTagsSuggestions: false,
  };

  comic = {
    loadInfo: async (id) => {
      const comicId = String(id || "")
        .replace(/^https?:\/\/[^/]+/i, "")
        .replace(/^\/?m\//, "")
        .split(/[?#]/)[0];
      const pageUrl = `${this.baseUrl}/m/${comicId}?l=en`;
      const res = await Network.get(pageUrl, this.headers);
      this._assertResponse(res, pageUrl);
      const doc = new HtmlDocument(res.body);
      try {
        const card = doc.querySelector(".site-main-content > .site-card") || doc;
        const titleEl = card.querySelector(".site-card__manga-title");
        const title = titleEl ? String(titleEl.text || "").trim() : comicId;
        const authors = card
          .querySelectorAll("h4 a")
          .map((a) => String(a.text || "").trim())
          .filter(Boolean);
        const descEl = card.querySelector(".site-card__brief");
        const description = descEl ? String(descEl.text || "").trim() : "";
        const coverEl = card.querySelector("img.site-manga__cover-image");
        const cover = coverEl ? this.resolveUrl(coverEl.attributes["src"]) : "";
        const smallEl = card.querySelector("small");
        const infoText = smallEl ? String(smallEl.text || "") : "";
        let status = "";
        if (infoText.includes("status: Ongoing")) status = "连载中";
        else if (infoText.includes("status: Finished")) status = "已完结";

        const chapters = new Map();
        for (const link of doc.querySelectorAll("#site-manga__tab-pane-all .site-manga-thumbnail__link")) {
          const href = String(link.attributes["href"] || "").split(/[?#]/)[0];
          const epId = href.split("/").filter(Boolean).pop();
          if (!epId) continue;
          const span = link.querySelector("span.text-center") || link;
          const name = String(span.text || "").trim() || epId;
          chapters.set(`/p/${epId}`, name);
        }

        const tags = {};
        if (authors.length > 0) tags["作者"] = authors;
        if (status) tags["状态"] = [status];

        return new ComicDetails({
          title: title,
          subTitle: authors.join(", "),
          cover: cover,
          description: description,
          tags: tags,
          chapters: chapters,
          url: `${this.baseUrl}/m/${comicId}`,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const clean = String(epId || "");
      const path = clean.startsWith("/") ? clean : `/p/${clean}`;
      const epUrl = this.resolveUrl(path);
      const res = await Network.get(epUrl, this.headers);
      this._assertResponse(res, epUrl);
      const doc = new HtmlDocument(res.body);
      try {
        const images = [];
        for (const img of doc.querySelectorAll("img.site-reader__image[data-page-image-url]")) {
          const src = this.resolveUrl(img.attributes["data-page-image-url"]);
          if (src) images.push(src);
        }
        return { images: images };
      } finally {
        doc.dispose();
      }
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
      domains: ["dogemanga.com"],
      linkToId: (url) => {
        const match = /^https?:\/\/[^/]+\/m\/([^/?#]+)/i.exec(String(url || ""));
        return match ? match[1] : null;
      },
    },
  };
}
