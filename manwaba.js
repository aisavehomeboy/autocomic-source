/** @type {import('./_venera_.js')} */
class ManWaBa extends ComicSource {
  // Note: The fields which are marked as [Optional] should be removed if not used

  // name of the source
  name = "漫蛙吧";

  // unique id of the source
  key = "manwaba";

  version = "1.0.4";

  minAppVersion = "1.4.0";

  // update url
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/manwaba.js";

  static SITE_URL = "https://www.manwacs.cc";
  static IMAGE_SOURCE = "https://tu.mhttu.cc";
  static IMAGE_KEY = "0B6666A0-BB59-1381-B746-a0E4C9AC";
  static IMAGE_PAGE_SIZE = 100;
  static USER_AGENT =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

  // 原 mwuu.cc 会两次 301 重定向至 www.manwacs.cc，导致 POST /api/cate 变为 GET 失败
  api = `${ManWaBa.SITE_URL}/api`;

  logger = {
    error: (msg) => {
      log("error", this.name, msg);
    },
    info: (msg) => {
      log("info", this.name, msg);
    },
    warn: (msg) => {
      log("warning", this.name, msg);
    },
  };

  /**
   * Sends an HTTP request and parses JSON response.
   * Defined as a class method so callers work even if init() was skipped.
   */
  async fetchJson(
    url,
    { method = "GET", params, headers, payload } = {}
  ) {
    if (params) {
      const paramsStr = Object.keys(params)
        .filter((key) => params[key] !== undefined && params[key] !== null)
        .map(
          (key) =>
            `${encodeURIComponent(key)}=${encodeURIComponent(String(params[key]))}`
        )
        .join("&");
      if (paramsStr) {
        url += (url.includes("?") ? "&" : "?") + paramsStr;
      }
    }
    const reqHeaders = {
      "User-Agent": ManWaBa.USER_AGENT,
      Referer: `${ManWaBa.SITE_URL}/`,
      ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
      ...(headers || {}),
    };
    const res = await Network.sendRequest(method, url, reqHeaders, payload);
    if (res.status !== 200) {
      throw `Invalid status code: ${res.status}, body: ${res.body}`;
    }
    return JSON.parse(res.body);
  }

  _isPlainImageBytes(bytes) {
    if (bytes.length < 2) return false;
    return (
      (bytes[0] === 0xff && bytes[1] === 0xd8) || // JPEG
      (bytes[0] === 0x89 && bytes[1] === 0x50) || // PNG
      (bytes[0] === 0x47 && bytes[1] === 0x49) || // GIF
      (bytes[0] === 0x52 && bytes[1] === 0x49) // WEBP (RIFF)
    );
  }

  _stripPkcs7Padding(buf) {
    const bytes = new Uint8Array(buf);
    if (bytes.length === 0) return bytes.buffer;
    const pad = bytes[bytes.length - 1];
    if (pad >= 1 && pad <= 16 && pad <= bytes.length) {
      let valid = true;
      for (let i = bytes.length - pad; i < bytes.length; i++) {
        if (bytes[i] !== pad) {
          valid = false;
          break;
        }
      }
      if (valid) {
        return bytes.slice(0, bytes.length - pad).buffer;
      }
    }
    return bytes.buffer;
  }

  _decryptEnImage(buffer) {
    const bytes = new Uint8Array(buffer);
    if (this._isPlainImageBytes(bytes)) {
      return buffer;
    }
    if (bytes.length <= 16) {
      throw "加密图片数据长度不足";
    }
    const iv = bytes.slice(0, 16).buffer;
    const ciphertext = bytes.slice(16).buffer;
    const key = Convert.encodeUtf8(ManWaBa.IMAGE_KEY);
    const decrypted = Convert.decryptAesCbc(ciphertext, key, iv);
    if (!decrypted) {
      throw "漫蛙吧图片 AES-256-CBC 解密失败";
    }
    return this._stripPkcs7Padding(decrypted);
  }

  _buildImageConfig(url) {
    const headers = {
      "User-Agent": ManWaBa.USER_AGENT,
      Referer: `${ManWaBa.SITE_URL}/`,
    };
    const pathMatch = String(url || "").match(/^https?:\/\/[^/]+([^?#]*)/i);
    const pathStr = pathMatch ? pathMatch[1] : String(url || "");
    if (pathStr.includes("/en_images/")) {
      return {
        headers,
        onResponse: (buffer) => this._decryptEnImage(buffer),
      };
    }
    return { headers };
  }

  _splitTags(raw) {
    if (!raw || typeof raw !== "string") return [];
    return raw
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
  }

  init() {}

  // explore page list
  explore = [
    {
      // title of the page.
      // title is used to identify the page, it should be unique
      title: this.name,

      /// multiPartPage or multiPageComicList or mixed
      type: "singlePageWithMultiPart",

      /**
       * load function
       * @param page {number | null} - page number, null for `singlePageWithMultiPart` type
       * @returns {{}}
       * - for `multiPartPage` type, return [{title: string, comics: Comic[], viewMore: PageJumpTarget}]
       * - for `multiPageComicList` type, for each page(1-based), return {comics: Comic[], maxPage: number}
       * - for `mixed` type, use param `page` as index. for each index(0-based), return {data: [], maxPage: number?}, data is an array contains Comic[] or {title: string, comics: Comic[], viewMore: string?}
       */
      load: async (page) => {
        let params = {
          page: 1,
          pageSize: 6,
          type: "",
          flag: false,
        };
        const url = `${this.api}/home`;
        const data = await this.fetchJson(url, { params }).then(
          (res) => res.data
        );
        let magnaList = {
          热门: data.comicList,
          最新完整版: data.gufengList,
          最新更新: data.xuanhuanList,
          热门收藏: data.xiaoyuanList,
        };
        const parseComic = (comic) => {
          return new Comic({
            id: comic.id.toString(),
            title: comic.title || "",
            subTitle: comic.author || "",
            cover: comic.pic || "",
            tags: this._splitTags(comic.tags),
          });
        };
        let result = {};
        for (let key in magnaList) {
          const list = Array.isArray(magnaList[key]) ? magnaList[key] : [];
          result[key] = list.map(parseComic);
        }
        return result;
      },
    },
  ];

  // categories
  category = {
    /// title of the category page, used to identify the page, it should be unique
    title: this.name,
    parts: [
      {
        // title of the part
        name: "类型",

        // fixed or random or dynamic
        // if random, need to provide `randomNumber` field, which indicates the number of comics to display at the same time
        // if dynamic, need to provide `loader` field, which indicates the function to load comics
        type: "fixed",

        // Remove this if type is dynamic
        categories: [
          "全部",
          "热血",
          "玄幻",
          "恋爱",
          "冒险",
          "古风",
          "都市",
          "穿越",
          "奇幻",
          "其他",
          "搞笑",
          "少男",
          "战斗",
          "重生",
          "逆袭",
          "爆笑",
          "少年",
          "后宫",
          "系统",
          "BL",
          "韩漫",
          "完整版",
          "19r",
          "台版",
        ],

        itemType: "category",
        categoryParams: [
          "",
          "热血",
          "玄幻",
          "恋爱",
          "冒险",
          "古风",
          "都市",
          "穿越",
          "奇幻",
          "其他",
          "搞笑",
          "少男",
          "战斗",
          "重生",
          "逆袭",
          "爆笑",
          "少年",
          "后宫",
          "系统",
          "BL",
          "韩漫",
          "完整版",
          "19r",
          "台版",
        ],
      },
    ],
    // enable ranking page
    enableRankingPage: false,
  };

  /// category comic loading related
  categoryComics = {
    /**
     * load comics of a category
     * @param category {string} - category name
     * @param param {string?} - category param
     * @param options {string[]} - options from optionList
     * @param page {number} - page number
     * @returns {Promise<{comics: Comic[], maxPage: number}>}
     */
    load: async (category, param, options, page) => {
      let pathMap = {
        "": "/cate",
        "热血": "/cate/hotblooded",
        "玄幻": "/cate/xuanhuan",
        "恋爱": "/cate/romance",
        "冒险": "/cate/adventure",
        "古风": "/cate/historical",
        "都市": "/cate/urban",
        "穿越": "/cate/transmigration",
        "奇幻": "/cate/fantasy",
        "搞笑": "/cate/comedy",
        "少男": "/cate/shounen",
        "战斗": "/cate/action",
        "重生": "/cate/rebirth",
        "逆袭": "/cate/counterattack",
        "爆笑": "/cate/hilarious",
        "少年": "/cate/youth",
        "后宫": "/cate/harem",
        "系统": "/cate/system",
        "BL": "/cate/bl",
        "韩漫": "/cate/manhwa",
        "完整版": "/cate/fullversion",
        "19r": "/cate/19plus",
        "台版": "/cate/taiwanver",
        "其他": "/cate",
      };
      let url = this.api + (pathMap[param] || "/cate");
      let payload = JSON.stringify({
        page: {
          page: page,
          pageSize: 10,
        },
        category: "comic",
        sort: parseInt(options[2]),
        comic: {
          status: parseInt(options[0] == "2" ? -1 : options[0]),
          day: parseInt(options[1]),
          tag: param,
        },
        video: {
          year: 0,
          typeId: 0,
          typeId1: 0,
          area: "",
          lang: "",
          status: -1,
          day: 0,
        },
        novel: {
          status: -1,
          day: 0,
          sortId: 0,
        },
      });

      let data = await this.fetchJson(url, {
        method: "POST",
        payload,
      }).then((res) => (res && res.data && Array.isArray(res.data.list) ? res.data.list : []));

      const parseComic = (comic) => {
        const id =
          String(comic.url || "")
            .split("/")
            .filter(Boolean)
            .pop() || String(comic.id || "");
        return new Comic({
          id,
          title: comic.title || "",
          subTitle: comic.author || "",
          cover: comic.pic || "",
          tags: this._splitTags(comic.tags),
          description: comic.intro || "",
          status: comic.status == 0 ? "连载中" : "已完结",
        });
      };
      return {
        comics: data.map(parseComic),
        maxPage: 100,
      };
    },
    // provide options for category comic loading
    optionList: [
      {
        options: ["2-全部", "0-连载中", "1-已完结"],
      },
      {
        options: [
          "0-全部",
          "1-周一",
          "2-周二",
          "3-周三",
          "4-周四",
          "5-周五",
          "6-周六",
          "7-周日",
        ],
      },
      {
        options: ["0-更新", "1-新作", "2-畅销", "3-热门", "4-收藏"],
      },
    ],
  };

  /// search related
  search = {
    /**
     * load search result
     * @param keyword {string}
     * @param options {string[]} - options from optionList
     * @param page {number}
     * @returns {Promise<{comics: Comic[], maxPage: number}>}
     */
    load: async (keyword, options, page) => {
      const pageSize = 20;
      let url = `${this.api}/search`;
      let params = {
        keyword,
        type: "mh",
        page,
        pageSize,
      };
      let data = await this.fetchJson(url, { params }).then((res) => res.data);
      let total = Number(data.total || 0);
      let list = Array.isArray(data.list) ? data.list : [];
      let comics = list.map((item) => {
        return new Comic({
          id: item.id.toString(),
          title: item.title || "",
          subTitle: item.author || "",
          cover: item.cover || "",
          tags: this._splitTags(item.tags),
          description: item.description || "",
          status: item.status == 0 ? "连载中" : "已完结",
        });
      });
      let maxPage = Math.max(1, Math.ceil(total / pageSize));
      return {
        comics,
        maxPage,
      };
    },
  };

  /// single comic related
  comic = {
    /**
     * load comic info
     * @param id {string}
     * @returns {Promise<ComicDetails>}s
     */
    loadInfo: async (id) => {
      let url = `${this.api}/comic/${id}`;
      let data = await this.fetchJson(url).then((res) => res.data);
      let chapterId = data.id;
      let chapterApi = `${this.api}/comic/chapter`;
      let params = {
        comicId: chapterId,
        page: 1,
        pageSize: 1,
      };
      let pageRes = await this.fetchJson(chapterApi, { params });
      let total = Number(pageRes.pagination?.total || 0);
      let chapters = new Map();

      if (total > 0) {
        let chapterRes = await this.fetchJson(chapterApi, {
          params: {
            ...params,
            pageSize: total,
          },
        });
        let chapterList = Array.isArray(chapterRes.data) ? chapterRes.data : [];
        chapterList.forEach((item) => {
          chapters.set(item.id.toString(), String(item.title ?? ""));
        });
      }

      return new ComicDetails({
        title: String(data.title ?? ""),
        subTitle: String(data.author ?? ""),
        cover: data.cover || "",
        tags: {
          类型: this._splitTags(data.tags),
          状态: data.status == 0 ? "连载中" : "已完结",
        },
        chapters,
        description: data.intro || "",
        updateTime: data.editTime
          ? new Date(data.editTime * 1000).toLocaleDateString()
          : "",
      });
    },
    /**
     * load images of a chapter
     * @param comicId {string}
     * @param epId {string?}
     * @returns {Promise<{images: string[]}>}
     */
    loadEp: async (comicId, epId) => {
      const imgApi = `${this.api}/comic/image/${encodeURIComponent(String(epId))}`;
      const fetchPage = (page) =>
        this.fetchJson(imgApi, {
          params: {
            page,
            page_size: ManWaBa.IMAGE_PAGE_SIZE,
            imageSource: ManWaBa.IMAGE_SOURCE,
          },
        }).then((res) => (res && res.data ? res.data : {}));

      const first = await fetchPage(1);
      const totalPages = Number(first.pagination?.total_pages || 1);
      const pagesData = [first];
      if (totalPages > 1) {
        const restPromises = [];
        for (let p = 2; p <= totalPages; p++) {
          restPromises.push(fetchPage(p));
        }
        const rest = await Promise.all(restPromises);
        for (const r of rest) pagesData.push(r);
      }

      const images = [];
      for (const pageData of pagesData) {
        if (!Array.isArray(pageData.images)) continue;
        for (const item of pageData.images) {
          if (item && item.width !== -1 && item.url) {
            images.push(item.url);
          }
        }
      }
      return {
        images,
      };
    },
    onImageLoad: (url, comicId, epId) => {
      return this._buildImageConfig(url);
    },
    onThumbnailLoad: (url) => {
      return this._buildImageConfig(url);
    },
  };
}
