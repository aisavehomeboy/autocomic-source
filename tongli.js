/** @type {import('./_venera_.js')} */

const TONGLI_API_KEY = "AIzaSyAJbYmo7KyhM_7CDXjjFXnp8bdRTNgbUIE";
const TONGLI_IDENTITY_URL = "https://www.googleapis.com/identitytoolkit/v3/relyingparty";
const TONGLI_REFRESH_URL = `https://securetoken.googleapis.com/v1/token?key=${TONGLI_API_KEY}`;
const TONGLI_TOKEN_EXPIRES_MS = 3600000;

function extractQueryParam(url, name) {
  const qIdx = String(url || "").indexOf("?");
  if (qIdx < 0) return null;
  const query = url.slice(qIdx + 1).split("#")[0];
  for (const part of query.split("&")) {
    const eqIdx = part.indexOf("=");
    const k = eqIdx >= 0 ? part.slice(0, eqIdx) : part;
    if (decodeURIComponent(k) === name) {
      return eqIdx >= 0 ? decodeURIComponent(part.slice(eqIdx + 1).replace(/\+/g, " ")) : "";
    }
  }
  return null;
}

class Tongli extends ComicSource {
  name = "東立";

  key = "tongli";

  version = "1.0.0";

  minAppVersion = "1.0.0";

  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/tongli.js";

  settings = {
    domains: {
      title: "主域名",
      type: "input",
      default: "ebook.tongli.com.tw",
    },
    apiDomains: {
      title: "API 域名",
      type: "input",
      default: "api.tongli.tw",
    },
  };

  get baseUrl() {
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) {
        return `https://${String(val).trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
      }
    } catch (e) {}
    return "https://ebook.tongli.com.tw";
  }

  get apiUrl() {
    try {
      const val = this.loadSetting("apiDomains");
      if (val && String(val).trim()) {
        return `https://${String(val).trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
      }
    } catch (e) {}
    return "https://api.tongli.tw";
  }

  get headers() {
    return {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Referer: `${this.baseUrl}/`,
    };
  }

  saveTokenResponse(body) {
    const dto = JSON.parse(body);
    const idToken = dto.idToken || dto.id_token || "";
    const refreshToken = dto.refreshToken || dto.refresh_token || "";
    if (!idToken) throw "获取令牌失败";
    this.saveData("token", idToken);
    this.saveData("refreshToken", refreshToken);
    this.saveData("expires", String(Date.now() + TONGLI_TOKEN_EXPIRES_MS));
    return idToken;
  }

  async loginWithPassword(email, password) {
    const res = await Network.post(
      `${TONGLI_IDENTITY_URL}/verifyPassword?key=${TONGLI_API_KEY}`,
      { "Content-Type": "application/json" },
      JSON.stringify({ email, password, returnSecureToken: true })
    );
    if (res.status !== 200) {
      throw "登录失败";
    }
    return this.saveTokenResponse(res.body);
  }

  async loginAnonymous() {
    const res = await Network.post(
      `${TONGLI_IDENTITY_URL}/signupNewUser?key=${TONGLI_API_KEY}`,
      { "Content-Type": "application/json" },
      JSON.stringify({ returnSecureToken: true })
    );
    if (res.status !== 200) throw `Anonymous login failed: ${res.status}`;
    return this.saveTokenResponse(res.body);
  }

  async refreshAuthToken(refreshToken) {
    const res = await Network.post(
      TONGLI_REFRESH_URL,
      { "Content-Type": "application/json" },
      JSON.stringify({ grant_type: "refresh_token", refresh_token: refreshToken })
    );
    if (res.status !== 200) throw `Refresh token failed: ${res.status}`;
    return this.saveTokenResponse(res.body);
  }

  async getToken() {
    const token = String(this.loadData("token") || "");
    const expires = Number(this.loadData("expires") || 0);
    if (!token) {
      const email = String(this.loadData("email") || "");
      const pwd = String(this.loadData("password") || "");
      if (email && pwd) {
        try {
          return await this.loginWithPassword(email, pwd);
        } catch (e) {
          this.deleteData("email");
          this.deleteData("password");
          throw e;
        }
      }
      return this.loginAnonymous();
    }
    if (expires < Date.now()) {
      const refreshToken = String(this.loadData("refreshToken") || "");
      if (refreshToken) {
        try {
          return await this.refreshAuthToken(refreshToken);
        } catch (e) {
          this.deleteData("token");
          this.deleteData("refreshToken");
          return this.loginAnonymous();
        }
      }
      return this.loginAnonymous();
    }
    return token;
  }

  account = {
    login: async (account, pwd) => {
      const token = await this.loginWithPassword(account, pwd);
      this.saveData("email", account);
      this.saveData("password", pwd);
      return token ? "ok" : "ok";
    },
    logout: () => {
      this.deleteData("token");
      this.deleteData("refreshToken");
      this.deleteData("expires");
      this.deleteData("email");
      this.deleteData("password");
    },
    get registerWebsite() {
      return `${this.baseUrl}/`;
    },
  };

  parseMangaDto(item) {
    const title = item.BookTitle || item.Title || "";
    const cover = item.BookCoverURL || item.CoverURL || "";
    const id = `${item.BookGroupID},${Boolean(item.IsSerial)}`;
    return new Comic({
      id: id,
      title: String(title).trim(),
      cover: cover,
    });
  }

  async fetchRanking() {
    const res = await Network.get(`${this.apiUrl}/SellRanking/1`, this.headers);
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const json = JSON.parse(res.body);
    const week = json && json.RankingSet && json.RankingSet[0] && Array.isArray(json.RankingSet[0].Week)
      ? json.RankingSet[0].Week
      : [];
    return week.map((item) => this.parseMangaDto(item));
  }

  async fetchLatest(page) {
    const res = await Network.get(
      `${this.apiUrl}/SellShelf/6e7e5b75-1acd-4b7c-0097-08d6179fc10a/${page || 1}?pageSize=20`,
      this.headers
    );
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const json = JSON.parse(res.body);
    const books = Array.isArray(json.Books) ? json.Books : [];
    return {
      comics: books.map((item) => this.parseMangaDto(item)),
      maxPage: Number(json.TotalPage) || 1,
    };
  }

  explore = [
    {
      title: "東立",
      type: "multiPartPage",
      load: async () => {
        const [ranking, latest] = await Promise.all([
          this.fetchRanking(),
          this.fetchLatest(1),
        ]);
        return [
          {
            title: "本周排行",
            comics: ranking,
            viewMore: {
              page: "category",
              attributes: { category: "本周排行", param: "ranking" },
            },
          },
          {
            title: "最新上架",
            comics: latest.comics,
            viewMore: {
              page: "category",
              attributes: { category: "最新上架", param: "latest" },
            },
          },
        ];
      },
    },
  ];

  category = {
    title: "東立",
    parts: [
      {
        name: "分类",
        type: "fixed",
        categories: ["本周排行", "最新上架"],
        itemType: "category",
        categoryParams: ["ranking", "latest"],
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      if (param === "ranking") {
        return {
          comics: await this.fetchRanking(),
          maxPage: 1,
        };
      }
      return this.fetchLatest(page || 1);
    },
  };

  search = {
    load: async (keyword, options, page) => {
      const boundary = "----AutoComicTongliBoundary7MA4YWxk";
      const body =
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="SearchStr"\r\n\r\n` +
        `${String(keyword || "")}\r\n` +
        `--${boundary}--\r\n`;
      const res = await Network.post(
        `${this.apiUrl}/Search`,
        {
          ...this.headers,
          "Content-Type": `multipart/form-data; boundary=${boundary}`,
        },
        body
      );
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const list = JSON.parse(res.body);
      return {
        comics: (Array.isArray(list) ? list : []).map((item) => this.parseMangaDto(item)),
        maxPage: 1,
      };
    },
  };

  comic = {
    loadInfo: async (id) => {
      const raw = String(id || "");
      const commaIdx = raw.indexOf(",");
      const bookGroupID = commaIdx >= 0 ? raw.slice(0, commaIdx) : raw;
      const isSerial = commaIdx >= 0 ? raw.slice(commaIdx + 1) : "false";
      const token = await this.getToken();

      const [detailsRes, volRes, relatedRes] = await Promise.all([
        Network.get(`${this.apiUrl}/Book?bookGroupID=${encodeURIComponent(bookGroupID)}&isSerial=${encodeURIComponent(isSerial)}`, this.headers),
        Network.get(`${this.apiUrl}/Book/BookVol/${encodeURIComponent(bookGroupID)}?bookID=null&isSerial=${encodeURIComponent(isSerial)}`, {
          ...this.headers,
          Authorization: `Bearer ${token}`,
        }),
        Network.get(`${this.apiUrl}/Book/MutualsLike/${encodeURIComponent(bookGroupID)}`, this.headers).catch(() => null),
      ]);

      if (detailsRes.status !== 200) throw `Invalid status code: ${detailsRes.status}`;
      if (volRes.status !== 200) throw `Invalid status code: ${volRes.status}`;

      const details = JSON.parse(detailsRes.body);
      const vols = JSON.parse(volRes.body);

      const authors = Array.isArray(details.Authors)
        ? details.Authors.map((a) => (a.Title ? `${a.Title}：${a.Name}` : String(a.Name || ""))).filter(Boolean)
        : [];

      const chapters = new Map();
      if (Array.isArray(vols)) {
        for (const ch of vols) {
          if (ch.IsUpcoming) continue;
          const volName = ch.IsFree || ch.IsPurchased ? String(ch.Vol || ch.BookID) : `🔒 ${ch.Vol}`;
          chapters.set(`vol_${ch.BookID}`, volName);
        }
      }

      let recommend = [];
      if (relatedRes && relatedRes.status === 200) {
        try {
          const relJson = JSON.parse(relatedRes.body);
          if (Array.isArray(relJson)) {
            recommend = relJson.map((item) => this.parseMangaDto(item));
          }
        } catch (e) {}
      }

      const tags = {};
      if (authors.length > 0) tags["作者"] = authors;

      return new ComicDetails({
        title: String(details.Title || "").trim(),
        subtitle: authors.join(", "),
        cover: details.CoverURL || "",
        description: details.Introduction || "",
        tags: tags,
        chapters: chapters,
        recommend: recommend,
        url: `${this.baseUrl}/book?id=${encodeURIComponent(bookGroupID)}&isGroup=true&isSerials=${encodeURIComponent(isSerial)}`,
      });
    },

    loadEp: async (comicId, epId) => {
      const bookId = String(epId || "").replace(/^vol_/, "");
      const token = await this.getToken();
      const res = await Network.get(`${this.apiUrl}/Comic/sas/${encodeURIComponent(bookId)}`, {
        ...this.headers,
        Authorization: `Bearer ${token}`,
      });
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const json = JSON.parse(res.body);
      const pages = Array.isArray(json.Pages) ? json.Pages : [];
      return {
        images: pages.map((p) => p.ImageURL).filter(Boolean),
      };
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: this.headers,
      };
    },

    link: {
      domains: ["ebook.tongli.com.tw"],
      linkToId: (url) => {
        const id = extractQueryParam(url, "id");
        const isSerials = extractQueryParam(url, "isSerials");
        if (!id || isSerials === null) return null;
        return `${id},${isSerials}`;
      },
    },
  };
}
