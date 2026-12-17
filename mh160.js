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

function toPathWithQuery(raw) {
  if (!raw) return "";
  const val = String(raw).trim();
  if (/^https?:\/\//i.test(val)) {
    const m = /^https?:\/\/[^\/]+(.*)$/i.exec(val);
    return m ? (m[1] || "/") : "/";
  }
  return val.startsWith("/") ? val : `/${val}`;
}

function encodePath(path) {
  return String(path)
    .split("/")
    .map((seg) => encodeURIComponent(seg).replace(/\+/g, "%20"))
    .join("/");
}

const MH160_CATEGORIES = [
  { label: "全部分类", slug: "zaixian_hit.html" },
  { label: "连载中", slug: "lianzai" },
  { label: "完结", slug: "wanjie" },
  { label: "日韩", slug: "zaixian_rhmh" },
  { label: "内地", slug: "zaixian_dlmh" },
  { label: "港台", slug: "zaixian_gtmh" },
  { label: "欧美", slug: "zaixian_ommh" },
  { label: "其他", slug: "zaixian_qita" },
  { label: "少年", slug: "shaonianqu" },
  { label: "少女", slug: "shaonvqu" },
  { label: "青年", slug: "qingnian" },
  { label: "少儿", slug: "shaoer" },
  { label: "热血", slug: "rexue" },
  { label: "格斗", slug: "gedou" },
  { label: "科幻", slug: "kehuan" },
  { label: "竞技", slug: "jingji" },
  { label: "搞笑", slug: "gaoxiao" },
  { label: "推理", slug: "tuili" },
  { label: "恐怖", slug: "kongbu" },
  { label: "耽美", slug: "danmei" },
  { label: "恋爱", slug: "lianai" },
  { label: "生活", slug: "shenghuo" },
  { label: "战争", slug: "zhanzheng" },
  { label: "故事", slug: "gushi" },
  { label: "冒险", slug: "maoxian" },
  { label: "魔幻", slug: "mohuan" },
  { label: "玄幻", slug: "xuanhuan" },
  { label: "校园", slug: "xiaoyuan" },
  { label: "悬疑", slug: "xuanyi" },
  { label: "萌系", slug: "mengxi" },
  { label: "穿越", slug: "chuanyue" },
  { label: "后宫", slug: "hougong" },
  { label: "都市", slug: "dushi" },
  { label: "武侠", slug: "wuxia" },
  { label: "历史", slug: "lishi" },
  { label: "同人", slug: "tongren" },
  { label: "励志", slug: "lizhi" },
  { label: "百合", slug: "baihe" },
  { label: "治愈", slug: "zhiyu" },
  { label: "机甲", slug: "jijia" },
  { label: "纯爱", slug: "chunai" },
  { label: "美食", slug: "meishi" },
  { label: "血腥", slug: "xuexing" },
  { label: "僵尸", slug: "jiangshi" },
  { label: "恶搞", slug: "egao" },
  { label: "虐心", slug: "nuexin" },
  { label: "动作", slug: "dongzuo" },
  { label: "惊险", slug: "jingxian" },
  { label: "唯美", slug: "weimei" },
  { label: "震撼", slug: "zhenhan" },
  { label: "复仇", slug: "fuchou" },
  { label: "侦探", slug: "zhentan" },
  { label: "脑洞", slug: "naodong" },
  { label: "奇幻", slug: "qihuan" },
  { label: "宫斗", slug: "gongdou" },
  { label: "爆笑", slug: "baoxiao" },
  { label: "运动", slug: "yundong" },
  { label: "青春", slug: "qingchun" },
  { label: "灵异", slug: "lingyi" },
  { label: "古风", slug: "gufeng" },
  { label: "权谋", slug: "quanmou" },
  { label: "节操", slug: "jiecao" },
  { label: "明星", slug: "mingxing" },
  { label: "暗黑", slug: "anhei" },
  { label: "社会", slug: "shehui" },
  { label: "浪漫", slug: "langman" },
  { label: "仙侠", slug: "xianxia" },
  { label: "伪娘", slug: "weiniang" },
];

const MH160_LEGACY_IMAGE_HOST = "https://mhpic6.tgmhfc.uk";
const MH160_IMAGE_HOSTS = [
  "https://mhpic5er.tgmhfc.uk",
  "https://mhpic789-5.tgmhfc.uk",
  "https://mhpic7fr.tgmhfc.uk",
  "https://mhpicwt.tgmhfc.uk",
  "https://mhpicwx.tgmhfc.uk",
];

class Mh160 extends ComicSource {
  name = "漫画160";

  key = "mh160";

  version = "1.0.1";

  minAppVersion = "1.0.0";

  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/mh160.js";

  recommendedPlatforms = ["android", "desktop", "cli"];

  webNote = "图床触发浏览器跨站 ORB 拦截，推荐使用 Android、桌面端或 CLI 阅读。";

  settings = {
    domains: {
      title: "域名",
      type: "input",
      default: "www.mh160mh.com",
    },
  };

  get domain() {
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) return String(val).trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    } catch (e) {}
    return "www.mh160mh.com";
  }

  get baseUrl() {
    return `https://${this.domain}`;
  }

  get mobileUrl() {
    const d = this.domain;
    if (d.startsWith("m.")) return `https://${d}`;
    if (d.startsWith("www.")) return `https://m.${d.slice(4)}`;
    return `https://m.${d}`;
  }

  get headers() {
    return {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Referer: `${this.baseUrl}/`,
    };
  }

  parseItemBoxes(document, base) {
    const comics = [];
    for (const el of document.querySelectorAll(".itemBox")) {
      const link = el.querySelector(".itemTxt a.title") || el.querySelector("a.title") || el.querySelector("a");
      if (!link) continue;
      const href = link.attributes["href"];
      if (!href) continue;
      const img = el.querySelector(".itemImg img") || el.querySelector("img");
      const cover = img ? resolveUrl(base, img.attributes["src"] || img.attributes["data-src"]) : "";
      comics.push(
        new Comic({
          id: toPathWithQuery(href),
          title: String(link.text || "").trim(),
          cover: cover,
        })
      );
    }
    return comics;
  }

  parseCategoryItems(document, base) {
    const comics = [];
    for (const el of document.querySelectorAll("#listbody li")) {
      const link = el.querySelector("a.ImgA") || el.querySelector("a");
      if (!link) continue;
      const href = link.attributes["href"];
      if (!href) continue;
      const txtLink = el.querySelector("a.txtA");
      const title = txtLink && String(txtLink.text || "").trim()
        ? String(txtLink.text || "").trim()
        : href.replace(/\/+$/, "").split("/").pop() || "";
      const img = link.querySelector("img") || el.querySelector("img");
      const cover = img ? resolveUrl(base, img.attributes["src"] || img.attributes["data-src"]) : "";
      comics.push(
        new Comic({
          id: toPathWithQuery(href),
          title: title,
          cover: cover,
        })
      );
    }
    if (comics.length === 0) {
      return this.parseItemBoxes(document, base);
    }
    return comics;
  }

  explore = [
    {
      title: "漫画160",
      type: "multiPartPage",
      load: async () => {
        const hitUrl = `${this.mobileUrl}/kanmanhua/zaixian_hit.html`;
        const recentUrl = `${this.mobileUrl}/kanmanhua/zaixian_recent.html`;
        const [hitRes, recentRes] = await Promise.all([
          Network.get(hitUrl, this.headers),
          Network.get(recentUrl, this.headers),
        ]);
        if (hitRes.status !== 200) throw `Invalid status code: ${hitRes.status}`;
        if (recentRes.status !== 200) throw `Invalid status code: ${recentRes.status}`;

        const hitDoc = new HtmlDocument(hitRes.body);
        const recentDoc = new HtmlDocument(recentRes.body);
        try {
          return [
            {
              title: "热门漫画",
              comics: this.parseItemBoxes(hitDoc, this.mobileUrl),
              viewMore: {
                page: "category",
                attributes: { category: "全部分类", param: "zaixian_hit.html" },
              },
            },
            {
              title: "最新更新",
              comics: this.parseItemBoxes(recentDoc, this.mobileUrl),
              viewMore: {
                page: "category",
                attributes: { category: "最新更新", param: "zaixian_recent.html" },
              },
            },
          ];
        } finally {
          hitDoc.dispose();
          recentDoc.dispose();
        }
      },
    },
  ];

  category = {
    title: "漫画160",
    parts: [
      {
        name: "分类",
        type: "fixed",
        categories: MH160_CATEGORIES.map((c) => c.label),
        itemType: "category",
        categoryParams: MH160_CATEGORIES.map((c) => c.slug),
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const slug = param || "zaixian_hit.html";
      const targetUrl = `${this.mobileUrl}/kanmanhua/${slug}`;
      const res = await Network.get(targetUrl, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const document = new HtmlDocument(res.body);
      try {
        return {
          comics: this.parseCategoryItems(document, this.mobileUrl),
          maxPage: 1,
        };
      } finally {
        document.dispose();
      }
    },
  };

  search = {
    load: async (keyword, options, page) => {
      const query = String(keyword || "").trim();
      const targetUrl = `${this.baseUrl}/statics/searchelxt1e1.aspx?key=${encodeURIComponent(query)}&page=${page || 1}`;
      const res = await Network.get(targetUrl, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const document = new HtmlDocument(res.body);
      try {
        const comics = [];
        for (const el of document.querySelectorAll("ul.mh-search-list > li")) {
          const link = el.querySelector(".mh-works-title h4 a") || el.querySelector("a");
          if (!link) continue;
          const href = link.attributes["href"];
          if (!href) continue;
          const img = el.querySelector(".mh-nlook-w img") || el.querySelector("img");
          const cover = img ? resolveUrl(this.baseUrl, img.attributes["src"] || img.attributes["data-src"]) : "";
          comics.push(
            new Comic({
              id: toPathWithQuery(href),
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
        document.dispose();
      }
    },
  };

  comic = {
    loadInfo: async (id) => {
      let path = toPathWithQuery(id);
      if (!path.startsWith("/kanmanhua/")) {
        path = `/kanmanhua/${path.replace(/^\/+|\/+$/g, "")}/`;
      }
      const detailUrl = `${this.baseUrl}${path}`;
      const res = await Network.get(detailUrl, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const document = new HtmlDocument(res.body);
      try {
        const titleEl = document.querySelector(".mh-date-info-name h4 a") || document.querySelector(".txtItme.h1");
        let title = titleEl ? String(titleEl.text || "").trim() : "";
        if (!title) {
          const docTitle = document.querySelector("title");
          title = docTitle ? String(docTitle.text || "").split("漫画,")[0].trim() : "";
        }

        const coverEl = document.querySelector(".mh-date-bgpic img") || document.querySelector("#Cover img");
        const cover = coverEl ? resolveUrl(this.baseUrl, coverEl.attributes["src"] || coverEl.attributes["data-src"]) : "";

        let author = "";
        const authorEm = document.querySelector(".works-info-tc .one em");
        if (authorEm) {
          author = String(authorEm.text || "").trim();
        } else {
          for (const item of document.querySelectorAll(".sub_r .txtItme")) {
            const text = String(item.text || "").trim();
            if (text.includes("作者")) {
              const idx = text.indexOf("作者：");
              author = (idx >= 0 ? text.slice(idx + 3) : text.replace("作者", "")).trim();
              break;
            }
          }
        }

        let statusText = "";
        for (const sp of document.querySelectorAll("p.works-info-tc span")) {
          if (String(sp.text || "").includes("状态")) {
            const em = sp.querySelector("em");
            statusText = em ? String(em.text || "").trim() : "";
            break;
          }
        }

        const descEl = document.querySelector("#workint") || document.querySelector(".detailContent p");
        const description = descEl ? String(descEl.text || "").trim() : "";

        const chapters = new Map();
        const links = document.querySelectorAll("ul[id^=mh-chapter-list-ol] li a, ul[id^=chapterList_ul] li a");
        for (const link of links) {
          const href = link.attributes["href"];
          if (!href) continue;
          const p = link.querySelector("p");
          const chName = String((p ? p.text : link.text) || "").trim();
          chapters.set(toPathWithQuery(href), chName || href);
        }

        const tags = {};
        if (author) tags["作者"] = [author];
        if (statusText) tags["状态"] = [statusText];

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
      const chPath = toPathWithQuery(epId);
      const res = await Network.get(`${this.baseUrl}${chPath}`, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const html = String(res.body || "");

      const murlMatch = /qTcms_S_m_murl_e\s*=\s*"([^"]+)"/.exec(html);
      if (!murlMatch) throw "找不到图片列表，页面结构可能已更改";
      const encoded = murlMatch[1].replace(/\s+/g, "");
      const decodedBytes = Convert.decodeBase64(encoded);
      if (!decodedBytes) throw "图片列表解码失败";
      const decoded = Convert.decodeUtf8(decodedBytes);
      if (!decoded) throw "图片列表解码失败";
      if (decoded.includes("+http://") || decoded.includes("+https://")) {
        throw "该章节已下架";
      }

      const pidMatch = /qTcms_S_p_id\s*=\s*"(\d+)"/.exec(html);
      const chapterId = pidMatch ? Number(pidMatch[1]) : 0;
      const host = chapterId > 542724
        ? MH160_IMAGE_HOSTS[chapterId % MH160_IMAGE_HOSTS.length]
        : MH160_LEGACY_IMAGE_HOST;

      const images = [];
      for (const rawPath of decoded.split("$qingtiandy$")) {
        const path = rawPath.trim();
        if (!path) continue;
        if (path.startsWith("http://") || path.startsWith("https://")) {
          images.push(path);
        } else if (path.startsWith("/")) {
          images.push(host + encodePath(path));
        } else {
          images.push(`${this.baseUrl}/statics/pic/?p=${encodeURIComponent(path)}`);
        }
      }
      return { images: images };
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: this.headers,
      };
    },

    link: {
      domains: ["www.mh160mh.com", "m.mh160mh.com"],
      linkToId: (url) => {
        const m = /\/kanmanhua\/([A-Za-z0-9]+)\/?/.exec(String(url || ""));
        return m ? `/kanmanhua/${m[1]}/` : null;
      },
    },
  };
}
