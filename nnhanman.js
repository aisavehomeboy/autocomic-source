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

const NNHANMAN_GENRES = [
  { label: "全部", slug: "all" },
  { label: "正妹", slug: "正妹" },
  { label: "恋爱", slug: "恋爱" },
  { label: "出版漫画", slug: "出版漫画" },
  { label: "肉慾", slug: "肉慾" },
  { label: "浪漫", slug: "浪漫" },
  { label: "大尺度", slug: "大尺度" },
  { label: "巨乳", slug: "巨乳" },
  { label: "有夫之婦", slug: "有夫之婦" },
  { label: "女大生", slug: "女大生" },
  { label: "狗血劇", slug: "狗血劇" },
  { label: "同居", slug: "同居" },
  { label: "好友", slug: "好友" },
  { label: "調教", slug: "調教" },
  { label: "动作", slug: "动作" },
  { label: "後宮", slug: "後宮" },
  { label: "不倫", slug: "不倫" },
  { label: "3D", slug: "3D" },
  { label: "校園", slug: "校園" },
  { label: "耽美", slug: "耽美" },
  { label: "日漫", slug: "日漫" },
];

class NNHanman extends ComicSource {
  name = "鸟鸟韩漫";

  key = "nnhanman";

  version = "1.0.0";

  minAppVersion = "1.0.0";

  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/nnhanman.js";

  settings = {
    domains: {
      title: "域名",
      type: "input",
      default: "nnhanman.xyz",
    },
  };

  get domain() {
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) return String(val).trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    } catch (e) {}
    return "nnhanman.xyz";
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

  parseItemBoxes(document) {
    const comics = [];
    for (const box of document.querySelectorAll("div.itemBox")) {
      const link = box.querySelector("a.title") || box.querySelector("a");
      if (!link) continue;
      const href = link.attributes["href"];
      if (!href) continue;
      const title = String(link.attributes["title"] || link.text || "").trim();
      const img = box.querySelector("img");
      const cover = img ? resolveUrl(this.baseUrl, img.attributes["src"] || img.attributes["data-src"]) : "";
      comics.push(
        new Comic({
          id: toPath(href),
          title: title,
          cover: cover,
        })
      );
    }
    return comics;
  }

  parseCol3Cards(document) {
    const comics = [];
    const seen = new Set();
    for (const li of document.querySelectorAll("ul.col_3_1 > li")) {
      const link = li.querySelector("a.ImgA") || li.querySelector('a[href^="/comic/"]');
      if (!link) continue;
      const href = link.attributes["href"];
      if (!href) continue;
      const path = toPath(href);
      if (seen.has(path)) continue;
      seen.add(path);
      const txtLink = li.querySelector("a.txtA");
      const title = String(
        link.attributes["title"] ||
          (txtLink ? txtLink.text : "") ||
          li.text ||
          ""
      ).trim();
      const source = li.querySelector("source");
      const img = li.querySelector("img");
      const rawCover = (source && source.attributes["srcset"]) || (img && (img.attributes["src"] || img.attributes["data-src"])) || "";
      comics.push(
        new Comic({
          id: path,
          title: title,
          cover: resolveUrl(this.baseUrl, rawCover),
        })
      );
    }
    return comics;
  }

  parseMaxPage(document, currentPage) {
    const lastLink = document.querySelector("div.pagination-wrap li:last-child a");
    if (!lastLink) return currentPage;
    const text = String(lastLink.text || "").trim();
    if (text.startsWith("...")) {
      const num = parseInt(text.replace(/[^\d]/g, ""), 10);
      return Number.isFinite(num) && num > currentPage ? num : currentPage + 1;
    }
    return currentPage;
  }

  explore = [
    {
      title: "鸟鸟韩漫",
      type: "multiPartPage",
      load: async () => {
        const [rankRes, updateRes] = await Promise.all([
          Network.get(`${this.baseUrl}/ranking`, this.headers),
          Network.get(`${this.baseUrl}/update`, this.headers),
        ]);
        if (rankRes.status !== 200) throw `Invalid status code: ${rankRes.status}`;
        if (updateRes.status !== 200) throw `Invalid status code: ${updateRes.status}`;
        const rankDoc = new HtmlDocument(rankRes.body);
        const updateDoc = new HtmlDocument(updateRes.body);
        try {
          return [
            {
              title: "热门排行",
              comics: this.parseItemBoxes(rankDoc),
              viewMore: {
                page: "category",
                attributes: { category: "全部", param: "all" },
              },
            },
            {
              title: "最近更新",
              comics: this.parseItemBoxes(updateDoc),
              viewMore: null,
            },
          ];
        } finally {
          rankDoc.dispose();
          updateDoc.dispose();
        }
      },
    },
  ];

  category = {
    title: "鸟鸟韩漫",
    parts: [
      {
        name: "分类",
        type: "fixed",
        categories: NNHANMAN_GENRES.map((g) => g.label),
        itemType: "category",
        categoryParams: NNHANMAN_GENRES.map((g) => g.slug),
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const p = Number(page || 1);
      const genre = param || "all";
      const order = (options && options[0]) || "time";
      const status = (options && options[1]) || "all";
      let url = `${this.baseUrl}/comics/${encodeURIComponent(genre)}/ob/${encodeURIComponent(order)}/st/${encodeURIComponent(status)}`;
      if (p > 1) url += `/page/${p}`;
      const res = await Network.get(url, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const document = new HtmlDocument(res.body);
      try {
        return {
          comics: this.parseCol3Cards(document),
          maxPage: this.parseMaxPage(document, p),
        };
      } finally {
        document.dispose();
      }
    },
    optionList: [
      {
        label: "排序",
        options: ["time-按时间", "hits-按热度"],
      },
      {
        label: "状态",
        options: ["all-全部", "completed-已完结", "serialized-连载中"],
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const p = Number(page || 1);
      const q = String(keyword || "").trim();
      let url = `${this.baseUrl}/search/${encodeURIComponent(q)}`;
      if (p > 1) url += `/page/${p}`;
      const res = await Network.get(url, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const document = new HtmlDocument(res.body);
      try {
        return {
          comics: this.parseCol3Cards(document),
          maxPage: this.parseMaxPage(document, p),
        };
      } finally {
        document.dispose();
      }
    },
  };

  comic = {
    loadInfo: async (id) => {
      let path = toPath(id);
      if (!path.startsWith("/comic/")) {
        path = `/comic/${path.replace(/^\/+|\/+$/g, "")}`;
        if (!path.endsWith(".html")) path += ".html";
      }
      const detailUrl = `${this.baseUrl}${path}`;
      const res = await Network.get(detailUrl, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const document = new HtmlDocument(res.body);
      try {
        const h1 = document.querySelector("h1");
        const title = h1 ? String(h1.text || "").trim().replace(/^《/, "").replace(/》$/, "") : "";
        const coverEl = document.querySelector("div.pic img");
        const cover = coverEl ? resolveUrl(this.baseUrl, coverEl.attributes["src"] || coverEl.attributes["data-src"]) : "";

        let author = "";
        for (const p of document.querySelectorAll("div.sub_r > p.txtItme")) {
          if (!p.querySelector('a[href^="/comics/"]') && !p.querySelector("span.date")) {
            let ownText = "";
            for (const node of p.nodes) {
              if (node.type === "text") ownText += node.text;
            }
            ownText = ownText.trim();
            if (ownText) {
              author = ownText;
              break;
            }
          }
        }

        const genres = document
          .querySelectorAll('p.txtItme a[href^="/comics/"]')
          .map((a) => String(a.text || "").trim())
          .filter(Boolean);

        const dateEl = document.querySelector("span.date");
        const statusRaw = dateEl ? String(dateEl.text || "").trim() : "";
        let status = "";
        if (statusRaw.includes("连载中")) status = "连载中";
        else if (statusRaw.includes("已完结")) status = "已完结";

        const descEl = document.querySelector("p.txtDesc");
        const description = descEl
          ? String(descEl.text || "").replace(/^介绍:/, "").trim()
          : "";

        // 页面章节列表为新→旧排列，反转为旧→新
        const chapterLinks = document.querySelectorAll("#mh-chapter-list-ol-0 li a").reverse();
        const chapters = new Map();
        for (const a of chapterLinks) {
          const href = a.attributes["href"];
          if (!href) continue;
          const sp = a.querySelector("span");
          const chTitle = String((sp ? sp.text : a.text) || "").trim();
          chapters.set(toPath(href), chTitle || href);
        }

        const tags = {};
        if (author) tags["作者"] = [author];
        if (genres.length > 0) tags["标签"] = genres;
        if (status) tags["状态"] = [status];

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
        document.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const chPath = toPath(epId);
      const res = await Network.get(`${this.baseUrl}${chPath}`, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const document = new HtmlDocument(res.body);
      try {
        const imgs = document.querySelectorAll("#m_r_imgbox_0 img[data-src]");
        imgs.sort((a, b) => {
          const ia = parseInt(a.attributes["data-index"] || "0", 10) || 0;
          const ib = parseInt(b.attributes["data-index"] || "0", 10) || 0;
          return ia - ib;
        });
        const images = [];
        for (const img of imgs) {
          const src = resolveUrl(this.baseUrl, img.attributes["data-src"] || img.attributes["src"]);
          if (src) images.push(src);
        }
        return { images: images };
      } finally {
        document.dispose();
      }
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: this.headers,
      };
    },

    link: {
      domains: ["nnhanman.xyz"],
      linkToId: (url) => {
        const m = /(\/comic\/[^?#]+\.html)/.exec(String(url || ""));
        return m ? m[1] : null;
      },
    },
  };
}
