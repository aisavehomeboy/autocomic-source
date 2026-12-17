/** @type {import('./_venera_.js')} */

const XIPI_API_HOST = "hipapi1.s3file.top";
const XIPI_API_URL = `https://${XIPI_API_HOST}`;
const XIPI_READER_HOST = "reader.hipmh.top";
const XIPI_COVER_URL = "https://cover.s3imgs.top";
const XIPI_IMAGE_URLS = {
  line1: "https://hip-tx-1.s3imgs.top",
  line1s: "https://hip-tx-s1.s3imgs.top",
  line2: "https://hip-cf-1.s3imgs.top",
  line2s: "https://hip-cf-s1.s3imgs.top",
};

const XIPI_ENCODED_ALPHABET = "_-9876543210abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const XIPI_DECODED_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function decodeUrlSafeBase64(b64) {
  let std = String(b64 || "").replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, "");
  while (std.length % 4 !== 0) std += "=";
  const bytes = Convert.decodeBase64(std);
  if (!bytes) throw "Base64 解码失败";
  return Convert.decodeUtf8(bytes);
}

function encodeUrlSafeBase64(text) {
  const bytes = Convert.encodeUtf8(String(text || ""));
  const b64 = Convert.encodeBase64(bytes);
  return String(b64 || "").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeXipiImages(encoded) {
  let body = String(encoded || "");
  if (body.startsWith("qM9")) body = body.slice(3);
  if (body.endsWith("Z7")) body = body.slice(0, body.length - 2);
  const tailLength = Math.floor((body.length - 5) / 3);
  const headLength = Math.floor((body.length - 5 - tailLength) / 2);
  const head = body.slice(0, headLength);
  const mid = body.slice(headLength + 2, body.length - 3 - tailLength);
  const tail = body.slice(body.length - tailLength);
  const reordered = tail + head + mid;

  let unchunked = "";
  for (let i = 0, block = 0; i < reordered.length; i += 7, block++) {
    const chunk = reordered.slice(i, i + 7);
    unchunked += block % 2 === 1 ? chunk.split("").reverse().join("") : chunk;
  }

  let base64 = "";
  for (let i = 0; i < unchunked.length; i++) {
    const idx = XIPI_ENCODED_ALPHABET.indexOf(unchunked.charAt(i));
    if (idx < 0) throw "无效的章节编码字符";
    base64 += XIPI_DECODED_ALPHABET.charAt(idx);
  }
  return JSON.parse(decodeUrlSafeBase64(base64));
}

function xipiDecoyIndex(size, orderId, sid) {
  if (!size || size <= 0 || orderId == null || sid == null) return null;
  const s = BigInt(size);
  const key = (((BigInt(sid) * 0x9E3779B1n) ^ (s * 0x85EBCA6Bn)) % s + s) % s;
  const idx = BigInt(orderId) ^ key;
  return idx >= 0n && idx < s ? Number(idx) : null;
}

function resolveUrl(base, raw) {
  if (!raw) return "";
  const val = String(raw).trim();
  if (!val) return "";
  if (/^https?:\/\//i.test(val)) return val;
  if (val.startsWith("//")) return `https:${val}`;
  if (val.startsWith("/")) return `${base.replace(/\/+$/, "")}${val}`;
  return `${base.replace(/\/+$/, "")}/${val}`;
}

const XIPI_REGIONS = [
  { label: "全部", value: "all" },
  { label: "韩漫", value: "1" },
  { label: "国漫", value: "2" },
  { label: "日漫", value: "3" },
];

const XIPI_GENRES = [
  { label: "剧情", value: "3" },
  { label: "穿越", value: "20" },
  { label: "玄幻", value: "27" },
  { label: "大女主", value: "30" },
  { label: "复仇", value: "31" },
  { label: "逆袭", value: "32" },
  { label: "冒险", value: "38" },
  { label: "武侠", value: "39" },
  { label: "动作", value: "40" },
  { label: "宫斗", value: "44" },
  { label: "重生", value: "46" },
  { label: "异能", value: "51" },
  { label: "系统", value: "67" },
  { label: "大人系", value: "288" },
];

class XipiManhua extends ComicSource {
  name = "嬉皮漫畫";

  key = "xipimanhua";

  version = "1.0.0";

  minAppVersion = "1.0.0";

  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/xipimanhua.js";

  settings = {
    domains: {
      title: "主域名",
      type: "input",
      default: "m.hipmh.com",
    },
    line: {
      title: "線路",
      type: "select",
      options: [
        { value: "line1", text: "線路1" },
        { value: "line2", text: "線路2" },
      ],
      default: "line1",
    },
  };

  get baseUrl() {
    try {
      const val = this.loadSetting("domains");
      if (val && String(val).trim()) {
        return `https://${String(val).trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
      }
    } catch (e) {}
    return "https://m.hipmh.com";
  }

  get currentLine() {
    try {
      const val = this.loadSetting("line");
      if (val === "line1" || val === "line2") return val;
    } catch (e) {}
    return "line1";
  }

  get headers() {
    return {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Referer: `${this.baseUrl}/`,
    };
  }

  parseApiData(body) {
    const json = JSON.parse(body);
    if (json && json.data !== undefined && json.data !== null) {
      return json.data;
    }
    throw `API 錯誤：${(json && json.message) || "未知错误"}`;
  }

  parseListItem(worksPath, title, coverPath) {
    return new Comic({
      id: String(worksPath || "").split("-")[0],
      title: String(title || "").trim(),
      cover: coverPath ? `${XIPI_COVER_URL}${coverPath}` : "",
    });
  }

  async fetchMangaList({ page = 1, sort = "popular", category = null, genre = null, status = null }) {
    const params = [];
    if (category && category !== "all") params.push(`category=${encodeURIComponent(category)}`);
    if (genre && genre !== "all") params.push(`genre=${encodeURIComponent(genre)}`);
    if (status && status !== "all") params.push(`status=${encodeURIComponent(status)}`);
    params.push(`sort=${encodeURIComponent(sort || "popular")}`);
    params.push(`page=${Number(page || 1)}`);
    params.push("per_page=18");
    if (sort !== "popular") params.push(`_=${Date.now()}`);

    const res = await Network.get(`${XIPI_API_URL}/v1/mangas?${params.join("&")}`, this.headers);
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    const data = this.parseApiData(res.body);
    const items = Array.isArray(data.items) ? data.items : [];
    return {
      comics: items.map((it) => this.parseListItem(it.mid, it.title, it.vertical_image_url)),
      maxPage: Number(data.total_pages) || 1,
    };
  }

  explore = [
    {
      title: "嬉皮漫畫",
      type: "multiPartPage",
      load: async () => {
        const [popular, updated] = await Promise.all([
          this.fetchMangaList({ page: 1, sort: "popular" }),
          this.fetchMangaList({ page: 1, sort: "updated" }),
        ]);
        return [
          {
            title: "熱門漫畫",
            comics: popular.comics,
            viewMore: {
              page: "category",
              attributes: { category: "全部", param: "all" },
            },
          },
          {
            title: "最近更新",
            comics: updated.comics,
            viewMore: {
              page: "category",
              attributes: { category: "最近更新", param: "sort:updated" },
            },
          },
        ];
      },
    },
  ];

  category = {
    title: "嬉皮漫畫",
    parts: [
      {
        name: "地區",
        type: "fixed",
        categories: XIPI_REGIONS.map((r) => r.label),
        itemType: "category",
        categoryParams: XIPI_REGIONS.map((r) => (r.value === "all" ? "all" : `cat:${r.value}`)),
      },
      {
        name: "類型",
        type: "fixed",
        categories: XIPI_GENRES.map((g) => g.label),
        itemType: "category",
        categoryParams: XIPI_GENRES.map((g) => `genre:${g.value}`),
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      let sort = (options && options[0]) || "popular";
      let region = (options && options[1]) || "all";
      let status = (options && options[2]) || "all";
      let genre = null;

      if (param) {
        if (param.startsWith("cat:")) region = param.slice(4);
        else if (param.startsWith("genre:")) genre = param.slice(6);
        else if (param.startsWith("sort:")) sort = param.slice(5);
      }

      return this.fetchMangaList({
        page: page || 1,
        sort: sort,
        category: region !== "all" ? region : null,
        genre: genre,
        status: status !== "all" ? status : null,
      });
    },
    optionList: [
      {
        label: "排序",
        options: ["popular-熱門", "updated-更新", "latest-最新"],
      },
      {
        label: "地區",
        options: ["all-全部", "1-韩漫", "2-国漫", "3-日漫"],
      },
      {
        label: "狀態",
        options: ["all-全部", "ongoing-連載中", "completed-已完結"],
      },
    ],
  };

  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim();
      if (!q) return this.fetchMangaList({ page: page || 1, sort: "popular" });
      const res = await Network.get(
        `${XIPI_API_URL}/v1/search?q=${encodeURIComponent(q)}&page=${Number(page || 1)}&page_size=20`,
        this.headers
      );
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const data = this.parseApiData(res.body);
      const list = Array.isArray(data.data) ? data.data : [];
      const seen = new Set();
      const comics = [];
      for (const it of list) {
        const c = this.parseListItem(it.id, it.title, it.vertical_image_url);
        if (!c.id || seen.has(c.id)) continue;
        seen.add(c.id);
        comics.push(c);
      }
      return {
        comics: comics,
        maxPage: Number(data.total_pages) || 1,
      };
    },
  };

  async fetchChapterPage(mid, page, cacheBuster) {
    const res = await Network.get(
      `${XIPI_API_URL}/v1/manga/chapters?mid=${encodeURIComponent(mid)}&page=${page}&per_page=50&order=desc&_=${cacheBuster}`,
      this.headers
    );
    if (res.status !== 200) throw `Invalid status code: ${res.status}`;
    return this.parseApiData(res.body);
  }

  comic = {
    loadInfo: async (id) => {
      const mid = String(id).replace(/^https?:\/\/[^\/]+\/(?:[^\/]+\/)?works\//i, "").split("-")[0];
      const cacheBuster = String(Date.now());
      const [detailRes, firstChapterPage] = await Promise.all([
        Network.get(`${XIPI_API_URL}/v1/manga?mid=${encodeURIComponent(mid)}`, this.headers),
        this.fetchChapterPage(mid, 1, cacheBuster),
      ]);
      if (detailRes.status !== 200) throw `Invalid status code: ${detailRes.status}`;
      const detail = this.parseApiData(detailRes.body);

      const totalPages = Number(firstChapterPage.total_pages) || 1;
      const restPages = totalPages > 1
        ? await Promise.all(
            Array.from({ length: totalPages - 1 }, (_, i) => this.fetchChapterPage(mid, i + 2, cacheBuster))
          )
        : [];
      const allChapterItems = [firstChapterPage, ...restPages].flatMap((p) => (Array.isArray(p.items) ? p.items : []));
      // API 使用 order=desc（新→旧），反转为旧→新
      allChapterItems.reverse();

      const chapters = new Map();
      for (const ch of allChapterItems) {
        if (!ch || !ch.hid) continue;
        chapters.set(String(ch.hid), String(ch.title || ch.hid));
      }

      const authors = Array.isArray(detail.authors)
        ? detail.authors.map((a) => String(a.name || "").trim()).filter(Boolean)
        : [];
      const genreSet = new Set();
      for (const arr of [detail.categories, detail.genres, detail.tags]) {
        if (Array.isArray(arr)) {
          for (const g of arr) {
            const name = String((g && g.name) || "").trim();
            if (name) genreSet.add(name);
          }
        }
      }
      const statusMap = {
        ongoing: "連載中",
        completed: "已完結",
        hiatus: "休刊",
      };
      const statusText = statusMap[detail.status] || "";

      let description = String(detail.description || "").trim();
      const altTitles = Array.isArray(detail.alt_titles)
        ? detail.alt_titles.map((t) => String(t || "").trim()).filter((t) => t && t !== String(detail.title || "").trim())
        : [];
      if (altTitles.length > 0) {
        description = description ? `${description}\n\n別名：${altTitles.join(" / ")}` : `別名：${altTitles.join(" / ")}`;
      }

      const tags = {};
      if (authors.length > 0) tags["作者"] = authors;
      if (genreSet.size > 0) tags["標籤"] = Array.from(genreSet);
      if (statusText) tags["狀態"] = [statusText];

      return new ComicDetails({
        title: String(detail.title || "").trim(),
        subtitle: authors.join(", "),
        cover: detail.vertical_image_url ? `${XIPI_COVER_URL}${detail.vertical_image_url}` : "",
        description: description,
        tags: tags,
        chapters: chapters,
        url: `${this.baseUrl}/works/${mid}`,
      });
    },

    loadEp: async (comicId, epId) => {
      const hid = String(epId || "");
      const dashIdx = hid.indexOf("-");
      const prefix = dashIdx >= 0 ? hid.slice(0, dashIdx) : hid;
      const suffix = dashIdx >= 0 ? hid.slice(dashIdx + 1) : "";
      const ids = decodeUrlSafeBase64(prefix);
      const cIdx = ids.indexOf("-");
      const cPart = cIdx >= 0 ? ids.slice(cIdx + 1) : ids;
      const apiHid = `${encodeUrlSafeBase64(cPart)}-${suffix}`;

      const res = await Network.get(`${XIPI_API_URL}/v2/chapter?hid=${encodeURIComponent(apiHid)}`, this.headers);
      if (res.status !== 200) throw `Invalid status code: ${res.status}`;
      const data = this.parseApiData(res.body);

      let images = typeof data.images === "string"
        ? decodeXipiImages(data.images)
        : (Array.isArray(data.images) ? [...data.images] : []);

      if (images.length > 0) {
        const decoy = xipiDecoyIndex(images.length, data.order_id, data.sid);
        if (decoy !== null && decoy >= 0 && decoy < images.length) {
          images.splice(decoy, 1);
        }
      }

      const lineKey = data.line === 9 ? `${this.currentLine}s` : this.currentLine;
      const imageBase = XIPI_IMAGE_URLS[lineKey] || XIPI_IMAGE_URLS.line1;
      return {
        images: images.map((p) => resolveUrl(imageBase, p)),
      };
    },

    onImageLoad: (url, comicId, epId) => {
      return {
        headers: {
          "User-Agent": this.headers["User-Agent"],
          Referer: `https://${XIPI_READER_HOST}/`,
        },
      };
    },

    link: {
      domains: ["m.hipmh.com", XIPI_READER_HOST],
      linkToId: (url) => {
        const raw = String(url || "");
        const wMatch = /\/works\/([^\/?#]+)/.exec(raw);
        if (wMatch) {
          const mid = wMatch[1].split("-")[0];
          try {
            if (decodeUrlSafeBase64(mid).startsWith("m:")) return mid;
          } catch (e) {}
        }
        return null;
      },
    },
  };
}
