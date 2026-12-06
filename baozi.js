class Baozi extends ComicSource {
  // 此漫画源的名称
  name = "包子漫画";

  // 唯一标识符
  key = "baozi";

  version = "1.1.9";

  minAppVersion = "1.0.0";

  // 更新链接
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/baozi.js";

  // Web 端使用的 CORS 中转前缀，留空表示直连
  static defaultRelay = "https://proxy.corsfix.com/?";

  static fallbackRelays = [
    "https://proxy.corsfix.com/?",
    "https://api.allorigins.win/raw?url=",
  ];

  // 章节图片 CDN，页面默认引用 s1.bzcdn.net，该域名在部分网络会跳转到不可用节点
  static defaultCdn = "as.baozimh.com";

  settings = {
    language: {
      title: "简繁切换",
      type: "select",
      options: [
        { value: "cn", text: "简体" },
        { value: "tw", text: "繁體" },
      ],
      default: "cn",
    },
    domains: {
      title: "主域名",
      type: "select",
      options: [
        { value: "kukuc.co" },
        { value: "webmota.com" },
        { value: "twmanga.com" },
        { value: "dinnerku.com" },
        { value: "bzmgcn.com" },
        { value: "baozimhcn.com" },
      ],
      default: "kukuc.co",
    },
    cdn_domains: {
      title: "图片资源站域名",
      type: "select",
      options: [
        { value: "as.baozimh.com" },
        { value: "as-rsa1-usla.baozicdn.com" },
        { value: "ascn-a3.bzcdn.net" },
        { value: "asgb-a3.bzcdn.net" },
        { value: "s1.baozicdn.com" },
        { value: "", text: "默认（页面原始地址）" },
      ],
      default: "as.baozimh.com",
    },
    image_quality: {
      title: "图片质量",
      type: "select",
      options: [
        {
          value: "/w640",
          text: "640p"
        },
        {
          value: "",
          text: "原图"
        }
      ],
      default: "/w640",
    },
    webRelay: {
      title: "Web CORS Relay",
      type: "input",
      validator: String.raw`^(|https?:\/\/\S+)$`,
      default: Baozi.defaultRelay,
    },
  };

  get isWeb() {
    try {
      return APP.platform === "web";
    } catch (e) {
      return false;
    }
  }

  setting(key, fallback) {
    try {
      const value = this.loadSetting(key);
      if (value === undefined || value === null) return fallback;
      return value;
    } catch (e) {
      return fallback;
    }
  }

  // 动态生成完整域名
  get lang() {
    return String(this.setting("language", "cn"));
  }

  get baseUrl() {
    const domain = String(this.setting("domains", "kukuc.co"));
    return `https://${this.lang}.${domain}`;
  }

  get webRelay() {
    try {
      const relay = this.loadSetting("webRelay");
      if (relay === undefined || relay === null) return Baozi.defaultRelay;
      return String(relay).trim();
    } catch (e) {
      return Baozi.defaultRelay;
    }
  }

  relayTarget(relay, url) {
    if (!relay) return url;
    if (/[?&](url|quest|target|q)=$/.test(relay)) {
      return relay + encodeURIComponent(url);
    }
    return relay + url;
  }

  /**
   * 加载页面或接口。
   *
   * 站点不返回 CORS 头，浏览器里必须经过 CORS 中转；原生平台仍直接请求。
   */
  async get(url) {
    const target = /^https?:\/\//.test(url) ? url : this.baseUrl + url;
    if (!this.isWeb) {
      const res = await Network.get(target, {});
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      return res;
    }

    const relays = [];
    const configured = this.webRelay;
    if (configured) {
      relays.push(configured);
      for (const relay of Baozi.fallbackRelays) {
        if (!relays.includes(relay)) relays.push(relay);
      }
    }

    let lastError = null;
    for (const relay of relays) {
      try {
        const res = await Network.get(this.relayTarget(relay, target), {});
        if (res.status >= 200 && res.status < 400 && res.body && res.body.length > 32) {
          return { status: res.status, headers: res.headers || {}, body: res.body };
        }
        lastError = `HTTP ${res.status}`;
      } catch (e) {
        lastError = String(e);
      }
    }
    if (relays.length === 0) {
      const res = await Network.get(target, {});
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      return res;
    }
    throw `Failed to load ${target} (Web): ${lastError || "network error"}`;
  }

  resolveImage(src) {
    if (!src) return src;
    const value = String(src).trim();
    if (value === "") return value;
    if (value.startsWith("data:") || value.startsWith("blob:")) return value;
    if (value.startsWith("//")) return "https:" + value;
    return value;
  }

  /**
   * 把章节图片改写到可用的图片 CDN 上。
   * 例：https://s1.bzcdn.net/scomic/a/1/2.jpg -> https://as.baozimh.com/w640/scomic/a/1/2.jpg
   */
  rewriteImageUrl(src) {
    let url = this.resolveImage(src);
    if (!url) return url;
    const match = /^(https?:\/\/)([^\/]+)(\/.*)$/.exec(url);
    if (!match) return url;
    const domain = String(this.setting("cdn_domains", Baozi.defaultCdn)).trim();
    const quality = String(this.setting("image_quality", "")).trim();
    let host = domain === "" ? match[2] : domain;
    let path = match[3];
    if (quality && !path.startsWith(quality + "/")) {
      path = quality + path;
    }
    return `${match[1]}${host}${path}`;
  }

  /// 账号。网页版中转无法保存 Cookie，登录仅原生可用
  account = {
    login: async (account, pwd) => {
      if (this.isWeb) {
        throw "Login is not available on Web: the CORS relay cannot keep cookies";
      }
      let res = await Network.post(
        `${this.baseUrl}/api/bui/signin`,
        {
          "content-type":
            "multipart/form-data; boundary=----WebKitFormBoundaryFUNUxpOwyUaDop8s",
        },
        '------WebKitFormBoundaryFUNUxpOwyUaDop8s\r\nContent-Disposition: form-data; name="username"\r\n\r\n' +
        account +
        '\r\n------WebKitFormBoundaryFUNUxpOwyUaDop8s\r\nContent-Disposition: form-data; name="password"\r\n\r\n' +
        pwd +
        "\r\n------WebKitFormBoundaryFUNUxpOwyUaDop8s--\r\n"
      );
      if (res.status !== 200) {
        throw "Invalid status code: " + res.status;
      }
      let json = JSON.parse(res.body);
      let token = json.data;
      Network.setCookies(this.baseUrl, [
        new Cookie({
          name: "TSID",
          value: token,
          domain: String(this.setting("domains", "kukuc.co")),
        }),
      ]);
      return "ok";
    },

    logout: function () {
      Network.deleteCookies(String(this.setting("domains", "kukuc.co")));
    },

    get registerWebsite() {
      return `${this.baseUrl}/user/signup`;
    },
  };

  /// 解析漫画列表
  parseComic(element) {
    const linkElement = element.querySelector("a");
    const url = linkElement ? String(linkElement.attributes["href"] || "") : "";
    const id = url.split("/").filter((part) => part !== "").pop();
    if (!id) throw "Invalid comic item";
    const titleElement = element.querySelector("h3");
    let title = titleElement ? String(titleElement.text || "").trim() : "";
    if (title === "") title = String(element.querySelector("a").attributes["title"] || "").trim();
    const imageElement = element.querySelector("a > amp-img") || element.querySelector("amp-img");
    const cover = imageElement
      ? this.resolveImage(imageElement.attributes["src"] || imageElement.attributes["data-src"])
      : "";
    const tags = element
      .querySelectorAll("div.tabs > span")
      .map((e) => String(e.text || "").trim())
      .filter((e) => e !== "");
    const descriptionElement = element.querySelector("small");
    const description = descriptionElement ? String(descriptionElement.text || "").replace(/\s+/g, " ").trim() : "";
    return {
      id: id,
      title: title,
      cover: cover,
      tags: tags,
      description: description,
    };
  }

  parseJsonComic(e) {
    const coverName = e.topic_img ? String(e.topic_img) : "";
    return {
      id: e.comic_id,
      title: e.name,
      subTitle: e.author,
      cover: coverName === "" ? "" : `https://static-tw.baozimh.com/cover/${coverName}?w=285&h=375&q=100`,
      tags: e.type_names,
    };
  }

  /// 探索页面
  explore = [
    {
      title: "包子漫画",

      type: "singlePageWithMultiPart",

      load: async () => {
        const res = await this.get(this.baseUrl);
        const document = new HtmlDocument(res.body);
        const result = {};
        const document_sections = document.querySelectorAll("div.index-recommend-items").length;
        const card_count = document.querySelectorAll("div.comics-card").length;
        try {
          for (const part of document.querySelectorAll("div.index-recommend-items")) {
            const titleElement = part.querySelector(".catalog-title");
            let title = titleElement ? String(titleElement.text || "").replace(/\s+/g, " ").trim() : "";
            if (title === "") continue;
            if (result[title] !== undefined) title = `${title} (${Object.keys(result).length + 1})`;
            const comics = [];
            for (const element of part.querySelectorAll("div.comics-card")) {
              try {
                comics.push(this.parseComic(element));
              } catch (e) {
                // 跳过无法解析的卡片
              }
            }
            if (comics.length > 0) result[title] = comics;
          }
        } finally {
          document.dispose();
        }
        if (Object.keys(result).length === 0) {
          throw `Failed to load explore page (sections=${document_sections}, cards=${card_count})`;
        }
        return result;
      },
    },
  ];

  /// 分类页面
  category = {
    title: "包子漫画",
    parts: [
      {
        name: "类型",
        type: "fixed",
        categories: [
          "全部",
          "恋爱",
          "纯爱",
          "古风",
          "异能",
          "悬疑",
          "剧情",
          "科幻",
          "奇幻",
          "玄幻",
          "穿越",
          "冒险",
          "推理",
          "武侠",
          "格斗",
          "战争",
          "热血",
          "搞笑",
          "大女主",
          "都市",
          "总裁",
          "后宫",
          "日常",
          "韩漫",
          "少年",
          "其它",
        ],
        itemType: "category",
        categoryParams: [
          "all",
          "lianai",
          "chunai",
          "gufeng",
          "yineng",
          "xuanyi",
          "juqing",
          "kehuan",
          "qihuan",
          "xuanhuan",
          "chuanyue",
          "mouxian",
          "tuili",
          "wuxia",
          "gedou",
          "zhanzheng",
          "rexie",
          "gaoxiao",
          "danuzhu",
          "dushi",
          "zongcai",
          "hougong",
          "richang",
          "hanman",
          "shaonian",
          "qita",
        ],
      },
    ],
    enableRankingPage: false,
  };

  /// 分类漫画页面
  categoryComics = {
    load: async (category, param, options, page) => {
      const index = Number(page || 1);
      const current = index < 1 ? 1 : index;
      const type = param && param !== "" ? param : "all";
      const region = options && options[0] ? options[0] : "all";
      const state = options && options[1] ? options[1] : "all";
      const url = `${this.baseUrl}/api/bzmhq/amp_comic_list?type=${type}&region=${region}&state=${state}&filter=%2a&page=${current}&limit=36&language=${this.lang}&__amp_source_origin=${this.baseUrl}`;
      const res = await this.get(url);
      let json = null;
      try {
        json = JSON.parse(res.body);
      } catch (e) {
        throw "Invalid response from comic list api";
      }
      const items = Array.isArray(json.items) ? json.items : [];
      return {
        comics: items.map((e) => this.parseJsonComic(e)),
        maxPage: json.next ? current + 1 : current,
      };
    },
    optionList: [
      {
        options: ["all-全部", "cn-国漫", "jp-日本", "kr-韩国", "en-欧美"],
      },
      {
        options: ["all-全部", "serial-连载中", "pub-已完结"],
      },
    ],
  };

  /// 搜索
  search = {
    load: async (keyword, options, page) => {
      const res = await this.get(`${this.baseUrl}/search?q=${encodeURIComponent(keyword)}`);
      const document = new HtmlDocument(res.body);
      try {
        const comics = [];
        for (const element of document.querySelectorAll("div.comics-card")) {
          try {
            comics.push(this.parseComic(element));
          } catch (e) {
            // 跳过无法解析的卡片
          }
        }
        return {
          comics: comics,
          maxPage: 1,
        };
      } finally {
        document.dispose();
      }
    },

    optionList: [],
  };

  /// 收藏
  favorites = {
    multiFolder: false,
    addOrDelFavorite: async (comicId, folderId, isAdding) => {
      if (this.isWeb) throw "Favorites are not available on Web (cookies are required)";
      if (!isAdding) {
        let res = await Network.post(
          `${this.baseUrl}/user/operation_v2?op=del_bookmark&comic_id=${comicId}`
        );
        if (!res.status || res.status >= 400) {
          throw "Invalid status code: " + res.status;
        }
        return "ok";
      } else {
        let res = await Network.post(
          `${this.baseUrl}/user/operation_v2?op=set_bookmark&comic_id=${comicId}&chapter_slot=0`
        );
        if (!res.status || res.status >= 400) {
          throw "Invalid status code: " + res.status;
        }
        return "ok";
      }
    },
    loadFolders: null,
    loadComics: async (page, folder) => {
      if (this.isWeb) throw "Favorites are not available on Web (cookies are required)";
      let res = await Network.get(`${this.baseUrl}/user/my_bookshelf`);
      if (res.status !== 200) {
        throw "Invalid status code: " + res.status;
      }
      let document = new HtmlDocument(res.body);
      try {
        const parse = (element) => {
          const titleElement = element.querySelector("h4 > a");
          const url = titleElement ? String(titleElement.attributes["href"] || "") : "";
          const id = url.split("/").filter((part) => part !== "").pop();
          const infoList = element.querySelector("div.info > ul");
          const children = infoList ? infoList.children : [];
          const author = children[1] ? String(children[1].text || "").split("：")[1] || "" : "";
          const descriptionElement = children[4] ? children[4].children[0] : null;
          const imageElement = element.querySelector("amp-img");
          return {
            id: id,
            title: titleElement ? String(titleElement.text || "").trim() : "",
            subTitle: author.trim(),
            description: descriptionElement ? String(descriptionElement.text || "").trim() : "",
            cover: imageElement ? this.resolveImage(imageElement.attributes["src"]) : "",
          };
        };
        const comics = [];
        for (const element of document.querySelectorAll("div.bookshelf-items")) {
          try {
            const comic = parse(element);
            if (comic.id) comics.push(comic);
          } catch (e) {
            // 跳过无法解析的书架条目
          }
        }
        return {
          comics: comics,
          maxPage: 1,
        };
      } finally {
        document.dispose();
      }
    },
  };

  /// 单个漫画相关
  comic = {
    loadInfo: async (id) => {
      const res = await this.get(`${this.baseUrl}/comic/${id}`);
      const document = new HtmlDocument(res.body);

      let title = "";
      let cover = "";
      let author = "";
      let tags = [];
      let updateTime = "";
      let description = "";
      const chapters = new Map();
      const recommend = [];

      try {
        const titleElement = document.querySelector("h1.comics-detail__title");
        title = titleElement ? String(titleElement.text || "").replace(/\s+/g, " ").trim() : "";

        const coverElement = document.querySelector("div.l-content > div > div > amp-img")
          || document.querySelector(".comics-detail amp-img")
          || document.querySelector("amp-img");
        cover = coverElement ? this.resolveImage(coverElement.attributes["src"]) : "";

        const authorElement = document.querySelector("div.comics-detail__author")
          || document.querySelector("h2.comics-detail__author");
        author = authorElement ? String(authorElement.text || "").replace(/\s+/g, " ").trim() : "";

        tags = document
          .querySelectorAll("div.tag-list > span")
          .map((e) => String(e.text || "").trim())
          .filter((e) => e !== "");

        const updateElement = document.querySelector("div.supporting-text > div > span > em");
        if (updateElement) {
          updateTime = String(updateElement.text || "")
            .replace("(", "")
            .replace(")", "")
            .replace(/年/g, "-")
            .replace(/月/g, "-")
            .replace(/日/g, " ")
            .replace("更新", "")
            .trim();
        }
        if (updateTime === "") {
          const containers = document.querySelectorAll("#chapter-items, #chapters_other_list");
          let lastChapterText = "";
          for (const container of containers) {
            for (const link of container.querySelectorAll(".comics-chapters > a")) {
              const span = link.querySelector("div > span");
              if (span) lastChapterText = String(span.text || "").trim();
            }
          }
          updateTime = lastChapterText || "暂无更新信息";
        }

        const descriptionElement = document.querySelector("p.comics-detail__desc");
        description = descriptionElement ? String(descriptionElement.text || "").replace(/\s+/g, " ").trim() : "";

        // 章节 key 用实际的 section_slot/chapter_slot，避免顺序变化后与站点章节错位
        const entries = [];
        const seen = new Set();
        for (const container of document.querySelectorAll("#chapter-items, #chapters_other_list")) {
          for (const link of container.querySelectorAll(".comics-chapters > a")) {
            const href = String(link.attributes["href"] || "").replace(/&amp;/g, "&");
            const match = /section_slot=(\d+).*?chapter_slot=(\d+)/.exec(href);
            if (!match) continue;
            const section = match[1];
            const chapter = match[2];
            const key = `${section}_${chapter}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const span = link.querySelector("div > span");
            const name = span ? String(span.text || "").trim() : "";
            entries.push({ section: Number(section), chapter: Number(chapter), key: key, name: name });
          }
        }
        entries.sort((a, b) => (a.section - b.section) || (a.chapter - b.chapter));
        for (const entry of entries) {
          chapters.set(entry.key, entry.name === "" ? entry.key : entry.name);
        }

        for (const element of document.querySelectorAll("div.recommend--item")) {
          try {
            if (element.querySelectorAll("div.tag-comic").length === 0) continue;
            const link = element.querySelector("a");
            const url = link ? String(link.attributes["href"] || "") : "";
            const comicId = url.split("/").filter((part) => part !== "").pop();
            if (!comicId) continue;
            const span = element.querySelector("span");
            const image = element.querySelector("amp-img");
            recommend.push({
              id: comicId,
              title: span ? String(span.text || "").trim() : comicId,
              cover: image ? this.resolveImage(image.attributes["src"]) : "",
            });
          } catch (e) {
            // 跳过无法解析的推荐项
          }
        }
      } finally {
        document.dispose();
      }

      return new ComicDetails({
        title: title,
        cover: cover,
        description: description,
        tags: {
          作者: author === "" ? [] : [author],
          标签: tags,
        },
        chapters: chapters,
        recommend: recommend,
        updateTime: updateTime,
        url: `${this.baseUrl}/comic/${id}`,
      });
    },
    loadEp: async (comicId, epId) => {
      let section = "0";
      let chapter = "0";
      const raw = epId === undefined || epId === null ? "0" : String(epId);
      const match = /^(\d+)_(\d+)$/.exec(raw);
      if (match) {
        section = match[1];
        chapter = match[2];
      } else if (/^\d+$/.test(raw)) {
        chapter = raw;
      }

      const url = `${this.baseUrl}/user/page_direct?comic_id=${comicId}&section_slot=${section}&chapter_slot=${chapter}`;
      const res = await this.get(url);
      const body = String(res.body || "");
      const images = [];
      const seen = new Set();

      const push = (src) => {
        if (!src) return;
        const imageUrl = this.rewriteImageUrl(src);
        if (!imageUrl || seen.has(imageUrl)) return;
        seen.add(imageUrl);
        images.push(imageUrl);
      };

      // 页面把图片写在 amp-img 的 data-src 上，直接按属性提取最稳
      const attrPattern = /data-src="(https?:\/\/[^"]+)"/g;
      for (const match of Array.from(body.matchAll(attrPattern))) {
        push(match[1]);
      }

      if (images.length === 0) {
        const document = new HtmlDocument(body);
        try {
          for (const node of document.querySelectorAll("amp-img")) {
            push(node.attributes["data-src"] || node.attributes["src"]);
          }
        } finally {
          document.dispose();
        }
      }

      if (images.length === 0) throw "No images found";
      return { images: images };
    },
  };

  translation = {
    zh_CN: {
      "Web CORS Relay": "网页 CORS 中转",
      "Login is not available on Web: the CORS relay cannot keep cookies": "网页版不支持登录：CORS 中转无法保存 Cookie",
      "Favorites are not available on Web (cookies are required)": "网页版不支持收藏（需要 Cookie）",
      "默认（页面原始地址）": "默认（页面原始地址）",
    },
    zh_TW: {
      "Web CORS Relay": "網頁 CORS 中轉",
      "Login is not available on Web: the CORS relay cannot keep cookies": "網頁版不支援登入：CORS 中轉無法保存 Cookie",
      "Favorites are not available on Web (cookies are required)": "網頁版不支援收藏（需要 Cookie）",
      "默认（页面原始地址）": "預設（頁面原始位址）",
    },
  };
}
