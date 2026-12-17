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

const XSNVSHEN_TAGS = [
  { label: "全部", path: "album/" },
  { label: "丁字裤", path: "album/t167/" },
  { label: "比基尼", path: "album/t138/" },
  { label: "黑丝", path: "album/t183/" },
  { label: "内衣", path: "album/t175/" },
  { label: "湿身", path: "album/t189/" },
  { label: "旗袍", path: "album/t140/" },
  { label: "肚兜", path: "album/t146/" },
  { label: "空姐", path: "album/t151/" },
  { label: "护士", path: "album/t168/" },
  { label: "和服", path: "album/t173/" },
  { label: "制服", path: "album/t93/" },
  { label: "校服", path: "album/t97/" },
  { label: "女仆", path: "album/t115/" },
  { label: "瑜伽服", path: "album/t195/" },
  { label: "婚纱", path: "album/t196/" },
  { label: "拳击宝贝", path: "album/t184/" },
  { label: "角色扮演", path: "album/t187/" },
  { label: "足球宝贝", path: "album/t112/" },
  { label: "篮球宝贝", path: "album/t186/" },
  { label: "性感", path: "album/t2/" },
  { label: "诱惑", path: "album/t96/" },
  { label: "气质", path: "album/t104/" },
  { label: "清纯", path: "album/t107/" },
  { label: "冷艳", path: "album/t123/" },
  { label: "野性", path: "album/t141/" },
  { label: "萌系", path: "album/t114/" },
  { label: "极品", path: "album/t128/" },
  { label: "萝莉", path: "album/t171/" },
  { label: "童颜巨乳", path: "album/t100/" },
  { label: "大尺度", path: "album/t178/" },
  { label: "骨感", path: "album/t88/" },
  { label: "美臀", path: "album/t95/" },
  { label: "肉感", path: "album/t185/" },
  { label: "美腿", path: "album/t166/" },
  { label: "清新", path: "album/t137/" },
  { label: "白嫩", path: "album/t130/" },
  { label: "尤物", path: "album/t149/" },
  { label: "小麦色", path: "album/t101/" },
  { label: "波涛胸涌", path: "album/t131/" },
  { label: "人间胸器", path: "album/t143/" },
  { label: "街拍", path: "album/t160/" },
  { label: "浴室", path: "album/t116/" },
  { label: "户外", path: "album/t126/" },
  { label: "沙滩", path: "album/t169/" },
  { label: "泳池", path: "album/t190/" },
  { label: "家居", path: "album/t161/" },
  { label: "私房照", path: "album/t176/" },
  { label: "中国内地", path: "album/t92/" },
  { label: "香港", path: "album/t155/" },
  { label: "澳门", path: "album/t152/" },
  { label: "台湾", path: "album/t165/" },
  { label: "日本", path: "album/t108/" },
  { label: "韩国", path: "album/t180/" },
  { label: "马来西亚", path: "album/t90/" },
  { label: "泰国", path: "album/t156/" },
  { label: "欧美", path: "album/t150/" },
  { label: "混血", path: "album/t191/" },
  { label: "爱蜜社", path: "album/t1/" },
  { label: "尤蜜荟", path: "album/t133/" },
  { label: "蜜桃社", path: "album/t110/" },
  { label: "尤物馆", path: "album/t91/" },
  { label: "美媛馆", path: "album/t102/" },
  { label: "波萝社", path: "album/t119/" },
  { label: "推女郎", path: "album/t120/" },
  { label: "兔几盟", path: "album/t121/" },
  { label: "爱尤物", path: "album/t127/" },
  { label: "尤果网", path: "album/t162/" },
  { label: "青豆客", path: "album/t163/" },
  { label: "推女神", path: "album/t192/" },
  { label: "魅妍社", path: "album/t122/" },
  { label: "头条女神", path: "album/t89/" },
  { label: "克拉女神", path: "album/t94/" },
  { label: "御女郎", path: "album/t105/" },
  { label: "嗲囡囡", path: "album/t113/" },
  { label: "优星馆", path: "album/t135/" },
  { label: "星乐园", path: "album/t134/" },
  { label: "语画界", path: "album/t193/" },
  { label: "秀人网", path: "album/t147/" },
  { label: "影私荟", path: "album/t164/" },
  { label: "治愈系", path: "album/t170/" },
  { label: "糖果画报", path: "album/t144/" },
  { label: "顽味生活", path: "album/t182/" },
  { label: "飞图网", path: "album/t109/" },
  { label: "激萌文化", path: "album/t125/" },
  { label: "模范学院", path: "album/t154/" },
  { label: "花の颜", path: "album/t136/" },
  { label: "YS-Web套图", path: "album/t172/" },
  { label: "DGC套图", path: "album/t111/" },
  { label: "Young Champion", path: "album/t117/" },
  { label: "Bomb.tv", path: "album/t132/" },
  { label: "Sabra.net", path: "album/t142/" },
  { label: "Weekly Young Jump", path: "album/t174/" },
  { label: "Weekly Big Comic Spirits", path: "album/t177/" },
  { label: "@misty", path: "album/t181/" },
  { label: "Weekly Playboy", path: "album/t188/" },
  { label: "Young Magazine", path: "album/t145/" },
];

class Xsnvshen extends ComicSource {
  name = "秀色女神";

  key = "xsnvshen";

  version = "1.0.1";

  minAppVersion = "1.0.0";

  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/xsnvshen.js";

  recommendedPlatforms = ["android", "desktop", "cli"];

  webNote = "图集图床校验防盗链并触发浏览器 ORB 拦截，推荐使用 Android、桌面端或 CLI 阅读。";

  settings = {
    domains: {
      title: "域名",
      type: "input",
      default: "m.xsnvshen.com",
    },
  };

  _imageRefMap = new Map();

  get baseUrl() {
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) {
        return `https://${String(val).trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
      }
    } catch (e) {}
    return "https://m.xsnvshen.com";
  }

  get headers() {
    return {
      "User-Agent": "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
      Referer: `${this.baseUrl}/`,
    };
  }

  listUrl(path, page) {
    const clean = String(path || "album/").replace(/^\/+/, "");
    const base = `${this.baseUrl}/${clean}`;
    return Number(page || 1) > 1 ? `${base}?p=${Number(page)}` : base;
  }

  parseAlbumListDoc(doc, page) {
    const comics = [];
    const seen = new Set();
    for (const li of doc.querySelectorAll("ul.list > li, ul.camWholeBoxUl > li")) {
      if (li.attributes && li.attributes["aria-hidden"] !== undefined) continue;
      const link = li.querySelector("a.itemimg") || li.querySelector("a");
      if (!link) continue;
      const path = toPath(link.attributes["href"]);
      if (!/^\/album\/\d+$/.test(path) || seen.has(path)) continue;
      seen.add(path);
      const titleEl = li.querySelector(".txtbts3, .camLiTitleC a");
      const img = li.querySelector("img");
      const cover = img ? resolveUrl(this.baseUrl, img.attributes["src"] || img.attributes["data-src"]) : "";
      comics.push(
        new Comic({
          id: path,
          title: String((titleEl ? titleEl.text : link.attributes["title"] || link.text) || "").trim(),
          cover: cover,
        })
      );
    }
    const p = Number(page || 1);
    const options = doc.querySelectorAll("#touch_page option");
    if (options.length > 0) {
      const selectedIdx = options.findIndex((o) => o.attributes && o.attributes["selected"] !== undefined);
      const hasNext = selectedIdx >= 0 && selectedIdx < options.length - 1;
      return {
        comics: comics,
        maxPage: hasNext ? options.length : p,
      };
    }
    let maxPage = p;
    for (const a of doc.querySelectorAll("#pageNum a[data-page]")) {
      const n = parseInt(a.attributes["data-page"] || "", 10);
      if (Number.isFinite(n) && n > maxPage) maxPage = n;
    }
    return {
      comics: comics,
      maxPage: maxPage,
    };
  }

  async getAlbumList(path, page) {
    const res = await Network.get(this.listUrl(path, page), this.headers);
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const doc = new HtmlDocument(res.body);
    try {
      return this.parseAlbumListDoc(doc, page);
    } finally {
      doc.dispose();
    }
  }

  explore = [
    {
      title: "秀色女神",
      type: "multiPartPage",
      load: async () => {
        const [popular, latest] = await Promise.all([
          this.getAlbumList("album/", 1),
          this.getAlbumList("album/new/", 1),
        ]);
        return [
          {
            title: "热门图集",
            comics: popular.comics,
            viewMore: {
              page: "category",
              attributes: { category: "全部", param: "album/" },
            },
          },
          {
            title: "最新图集",
            comics: latest.comics,
            viewMore: {
              page: "category",
              attributes: { category: "最新", param: "album/new/" },
            },
          },
        ];
      },
    },
  ];

  category = {
    title: "秀色女神",
    parts: [
      {
        name: "标签",
        type: "fixed",
        categories: XSNVSHEN_TAGS.map((t) => t.label),
        itemType: "category",
        categoryParams: XSNVSHEN_TAGS.map((t) => t.path),
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      return this.getAlbumList(param || "album/", page || 1);
    },
  };

  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim();
      if (!q) return this.getAlbumList("album/", page || 1);
      const res = await Network.get(`${this.baseUrl}/search?w=${encodeURIComponent(q)}`, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const doc = new HtmlDocument(res.body);
      try {
        const comics = [];
        for (const item of doc.querySelectorAll("ul.list_3c li, ul#newspiclist li")) {
          const link = item.querySelector(".titlebox a") || item.querySelector("a");
          if (!link) continue;
          const path = toPath(link.attributes["href"]);
          if (!/^\/album\/\d+$/.test(path)) continue;
          const img = item.querySelector(".picbox img") || item.querySelector("img");
          const cover = img ? resolveUrl(this.baseUrl, img.attributes["src"] || img.attributes["data-src"]) : "";
          comics.push(
            new Comic({
              id: path,
              title: String(link.text || "").trim(),
              cover: cover,
            })
          );
        }
        return {
          comics: comics,
          maxPage: 1,
        };
      } finally {
        doc.dispose();
      }
    },
  };

  comic = {
    loadInfo: async (id) => {
      let path = toPath(id);
      if (!path.startsWith("/album/")) {
        path = `/album/${path.replace(/^\/+|\/+$/g, "")}`;
      }
      const detailUrl = `${this.baseUrl}${path}`;
      const res = await Network.get(detailUrl, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const doc = new HtmlDocument(res.body);
      try {
        const titleEl = doc.querySelector(".titlebox h1, .swp-tit h1");
        const title = titleEl ? String(titleEl.text || "").trim() : "";
        const authorEl = doc.querySelector('.position a[href^="/girl/"], .show-topmbx a[href^="/girl/"]');
        const author = authorEl ? String(authorEl.text || "").trim() : "";
        const genres = doc
          .querySelectorAll('.poster-nav a[href^="/album/t"] span')
          .map((e) => String(e.text || "").trim())
          .filter(Boolean);

        let infoText = "";
        for (const em of doc.querySelectorAll("em")) {
          const t = String(em.text || "");
          if (t.includes("更新")) {
            infoText = t;
            break;
          }
        }
        const photoMatch = /共\s*(\d+)\s*张/.exec(infoText);
        const photos = photoMatch ? photoMatch[1] : null;
        const dateMatch = /更新：\s*(\d{4}-\d{2}-\d{2})/.exec(infoText);
        const updateTime = dateMatch ? dateMatch[1] : null;

        let cover = "";
        const firstImg = doc.querySelector("#arcbox img[datafull]") || doc.querySelector("#arcbox img[src]");
        if (firstImg) {
          const fullUrl = resolveUrl(this.baseUrl, firstImg.attributes["datafull"] || firstImg.attributes["src"]);
          const m = /^(https?:\/\/[^\/]+)(\/.*)\/[^\/]*$/i.exec(fullUrl);
          if (m) {
            cover = m[2].startsWith("/thumb_") ? fullUrl : `${m[1]}/thumb_205x308${m[2]}/cover.jpg`;
          }
        }

        let description = "";
        for (const p of doc.querySelectorAll("#arcbox > p")) {
          if (p.querySelector("img")) continue;
          const t = String(p.text || "").trim();
          if (t) {
            description = t;
            break;
          }
        }
        if (photos) {
          description = description ? `${description}\n\n照片：${photos} 张` : `照片：${photos} 张`;
        }

        let totalPages = doc.querySelectorAll("#touch_page option").length;
        if (!totalPages) {
          for (const a of doc.querySelectorAll("#pageNum a[data-page]")) {
            const n = parseInt(a.attributes["data-page"] || "", 10);
            if (Number.isFinite(n) && n > totalPages) totalPages = n;
          }
        }
        totalPages = Math.max(1, totalPages);
        const chapters = new Map();
        chapters.set(`${path}@${totalPages}`, photos ? `共 ${photos} 张` : "图集");

        const tags = {};
        if (author) tags["模特"] = [author];
        if (genres.length > 0) tags["标签"] = genres;
        tags["状态"] = ["已完结"];

        return new ComicDetails({
          title: title,
          subtitle: author,
          cover: cover,
          description: description,
          tags: tags,
          chapters: chapters,
          updateTime: updateTime,
          url: detailUrl,
        });
      } finally {
        doc.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const raw = String(epId || comicId || "");
      const atIdx = raw.lastIndexOf("@");
      const albumPath = atIdx >= 0 ? raw.slice(0, atIdx) : toPath(raw);
      let totalPages = atIdx >= 0 ? parseInt(raw.slice(atIdx + 1), 10) : 0;

      const fetchPageImages = async (page) => {
        const pageUrl = this.listUrl(albumPath, page);
        const res = await Network.get(pageUrl, this.headers);
        if (res.status !== 200) throw `Invalid status code: ${res.status}`;
        const doc = new HtmlDocument(res.body);
        try {
          if (!totalPages && page === 1) {
            let count = doc.querySelectorAll("#touch_page option").length;
            if (!count) {
              for (const a of doc.querySelectorAll("#pageNum a[data-page]")) {
                const n = parseInt(a.attributes["data-page"] || "", 10);
                if (Number.isFinite(n) && n > count) count = n;
              }
            }
            totalPages = Math.max(1, count);
          }
          const items = [];
          const imgs = doc.querySelectorAll("#arcbox img[datafull]");
          const listImgs = imgs.length > 0 ? imgs : doc.querySelectorAll("#arcbox img[src]");
          for (const img of listImgs) {
            const imgUrl = resolveUrl(this.baseUrl, img.attributes["datafull"] || img.attributes["src"]);
            if (imgUrl) items.push({ pageUrl, imgUrl });
          }
          return items;
        } finally {
          doc.dispose();
        }
      };

      const firstItems = await fetchPageImages(1);
      const pageCount = Math.max(1, totalPages || 1);
      const restItems = pageCount > 1
        ? (await Promise.all(Array.from({ length: pageCount - 1 }, (_, i) => fetchPageImages(i + 2)))).flat()
        : [];

      const allItems = [...firstItems, ...restItems];
      if (this._imageRefMap.size > 1000) {
        this._imageRefMap.clear();
      }
      const images = [];
      for (const item of allItems) {
        this._imageRefMap.set(item.imgUrl, item.pageUrl);
        images.push(item.imgUrl);
      }
      return { images: images };
    },

    onImageLoad: (url, comicId, epId) => {
      const albumPath = String(epId || comicId || "").split("@")[0];
      const ref = this._imageRefMap.get(url) || `${this.baseUrl}${toPath(albumPath)}`;
      return {
        headers: {
          "User-Agent": this.headers["User-Agent"],
          Referer: ref,
        },
      };
    },

    link: {
      domains: ["m.xsnvshen.com", "www.xsnvshen.com", "xsnvshen.com"],
      linkToId: (url) => {
        const m = /(\/album\/\d+)/.exec(String(url || ""));
        return m ? m[1] : null;
      },
    },
  };
}
