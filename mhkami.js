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

class MHkami extends ComicSource {
  name = "漫神";

  key = "mhkami";

  version = "1.0.0";

  minAppVersion = "1.0.0";

  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/mhkami.js";

  settings = {
    domains: {
      title: "域名",
      type: "select",
      options: [
        { value: "manshen.mikeno.xyz" },
        { value: "manshen.kakeno.xyz" },
        { value: "manshen.rasoya.xyz" },
        { value: "manshen.ratuno.xyz" },
        { value: "manshen.tomoya.xyz" },
        { value: "m.mhkami.com" },
        { value: "2cycomic.com" },
      ],
      default: "manshen.mikeno.xyz",
    },
  };

  get domain() {
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) return String(val).trim();
    } catch (e) {}
    return "manshen.mikeno.xyz";
  }

  get baseUrl() {
    return `https://${this.domain}`;
  }

  get headers() {
    return {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Referer: `${this.baseUrl}/`,
    };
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
    const res = await Network.post(
      `${this.baseUrl}/api/comic/index/lists`,
      {
        ...this.headers,
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "X-Requested-With": "XMLHttpRequest",
      },
      body
    );
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const json = JSON.parse(res.body);
    const list = Array.isArray(json.data) ? json.data : [];
    return {
      comics: list.map((item) => this.parseDtoComic(item)),
      maxPage: Number(json.end) || 1,
    };
  }

  async fetchUpdateDay(day) {
    const res = await Network.get(`${this.baseUrl}/update/${day}.html`, this.headers);
    if (res.status !== 200) return [];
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
      const res = await Network.post(
        `${this.baseUrl}/api/front/index/search`,
        {
          ...this.headers,
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "X-Requested-With": "XMLHttpRequest",
        },
        `key=${encodeURIComponent(q)}&page=${encodeURIComponent(String(page || 1))}`
      );
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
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
      const detailUrl = `${this.baseUrl}/book/${cleanId}`;
      const res = await Network.get(detailUrl, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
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
      const res = await Network.get(`${this.baseUrl}${chPath}`, {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        Referer: `${this.baseUrl}/`,
      });
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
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
