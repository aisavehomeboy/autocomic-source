/** @type {import('./_venera_.js')} */
class BoyLove extends ComicSource {
    name = "香香腐宅"

    key = "boylove"

    version = "1.0.0"

    minAppVersion = "1.6.0"

    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/boylove.js"

    static defaultBaseUrl = "https://boylove.cc"
    static imageHost = "https://blcnimghost2.cc"

    get baseUrl() {
        let domain = this.loadSetting("domain");
        if (typeof domain === "string" && domain.trim()) {
            let trimmed = domain.trim().replace(/\/+$/, "");
            if (!/^https?:\/\//i.test(trimmed)) {
                trimmed = "https://" + trimmed;
            }
            return trimmed;
        }
        return BoyLove.defaultBaseUrl;
    }

    get headers() {
        return {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            "Referer": `${this.baseUrl}/`,
        };
    }

    toImageUrl(raw) {
        if (!raw) return "";
        const s = String(raw).trim();
        if (!s) return "";
        if (s.startsWith("http://") || s.startsWith("https://")) return s;
        if (s.startsWith("//")) return "https:" + s;
        return BoyLove.imageHost + (s.startsWith("/") ? s : "/" + s);
    }

    formatTimestamp(ts) {
        if (ts == null) return "";
        if (typeof ts === "string") return ts;
        if (typeof ts === "number" && Number.isFinite(ts)) {
            const d = new Date(ts * 1000);
            const pad = (n) => (n < 10 ? "0" + n : String(n));
            return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
        }
        return String(ts);
    }

    parseMangaDto(dto) {
        const tags = (dto.keyword || "").split(",").map((s) => s.trim()).filter(Boolean);
        const statusStr = dto.mhstatus === 0 ? "连载中" : (dto.mhstatus === 1 ? "已完结" : "");
        if (statusStr && !tags.includes(statusStr)) tags.unshift(statusStr);
        const timeStr = this.formatTimestamp(dto.update_time);
        const desc = (dto.desc || "").trim();
        const description = timeStr ? `更新时间：${timeStr}\n\n${desc}` : desc;
        return new Comic({
            id: String(dto.id),
            title: dto.title || "",
            subTitle: dto.auther || "",
            cover: this.toImageUrl(dto.image),
            tags,
            description,
        });
    }

    async fetchJson(url) {
        const res = await Network.get(url, {
            ...this.headers,
            "X-Requested-With": "XMLHttpRequest",
        });
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`;
        }
        return JSON.parse(res.body);
    }

    async fetchHtml(url) {
        const res = await Network.get(url, this.headers);
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`;
        }
        return new HtmlDocument(res.body);
    }

    account = {
        loginWithWebview: {
            url: BoyLove.defaultBaseUrl,
            checkStatus: () => true,
        },
        logout: () => {
            Network.deleteCookies(this.baseUrl);
        },
    }

    explore = [
        {
            title: "热门漫画",
            type: "multiPageComicList",
            load: async (page) => {
                const json = await this.fetchJson(`${this.baseUrl}/home/api/getpage/tp/1-topestmh-${page - 1}`);
                const result = json.result || {};
                const list = Array.isArray(result.list) ? result.list : [];
                return {
                    comics: list.map((m) => this.parseMangaDto(m)),
                    maxPage: result.lastPage ? page : page + 1,
                };
            },
        },
        {
            title: "最近更新",
            type: "multiPageComicList",
            load: async (page) => {
                const json = await this.fetchJson(`${this.baseUrl}/home/Api/getDailyUpdate.html?widx=4&page=${page - 1}&limit=10`);
                const list = Array.isArray(json.result) ? json.result : [];
                return {
                    comics: list.map((m) => this.parseMangaDto(m)),
                    maxPage: list.length >= 10 ? page + 1 : page,
                };
            },
        },
    ]

    category = {
        title: "香香腐宅",
        parts: [
            {
                name: "地区",
                type: "fixed",
                categories: [
                    { label: "全部", target: { page: "category", attributes: { category: "全部", param: "region:0" } } },
                    { label: "日漫", target: { page: "category", attributes: { category: "日漫", param: "region:日漫" } } },
                    { label: "韩漫", target: { page: "category", attributes: { category: "韩漫", param: "region:韩漫" } } },
                    { label: "国漫", target: { page: "category", attributes: { category: "国漫", param: "region:国漫" } } },
                    { label: "台漫", target: { page: "category", attributes: { category: "台漫", param: "region:台漫" } } },
                ],
            },
            {
                name: "类型",
                type: "fixed",
                categories: [
                    { label: "清水", target: { page: "category", attributes: { category: "清水", param: "type:1" } } },
                    { label: "有肉", target: { page: "category", attributes: { category: "有肉", param: "type:2" } } },
                ],
            },
            {
                name: "标签",
                type: "dynamic",
                loader: async () => {
                    const doc = await this.fetchHtml(`${this.baseUrl}/home/book/cate.html`);
                    try {
                        const buttons = doc.querySelectorAll("div[data-str=tag] > a.button");
                        const items = [];
                        for (const btn of buttons) {
                            const label = btn.text.trim();
                            if (!label || label === "全部") continue;
                            items.push({
                                label,
                                target: {
                                    page: "category",
                                    attributes: {
                                        category: label,
                                        param: `tag:${label}`,
                                    },
                                },
                            });
                        }
                        return items;
                    } finally {
                        doc.dispose();
                    }
                },
            },
        ],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            let region = "0";
            let genre = "0";
            let type = "0";
            if (param) {
                if (param.startsWith("region:")) region = param.slice("region:".length);
                else if (param.startsWith("type:")) type = param.slice("type:".length);
                else if (param.startsWith("tag:")) genre = param.slice("tag:".length);
            }
            const status = (options && options[0]) || "2";
            const optType = (options && options[1]) || "0";
            if (type === "0" && optType !== "0") type = optType;
            const vip = (options && options[2]) || "2";
            const sort = "1";

            let tags = "0";
            if (region !== "0" && genre !== "0") tags = `${region}+${genre}`;
            else if (region !== "0") tags = region;
            else if (genre !== "0") tags = genre;

            const tp = `1-${encodeURIComponent(tags)}-${status}-${sort}-${page}-${type}-1-${vip}`;
            const json = await this.fetchJson(`${this.baseUrl}/home/api/cate/tp/${tp}`);
            const result = json.result || {};
            const list = Array.isArray(result.list) ? result.list : [];
            return {
                comics: list.map((m) => this.parseMangaDto(m)),
                maxPage: result.lastPage ? page : page + 1,
            };
        },
        optionList: [
            {
                label: "状态",
                options: ["2-全部", "0-连载中", "1-已完结"],
            },
            {
                label: "类型",
                options: ["0-全部", "1-清水", "2-有肉"],
            },
            {
                label: "权限",
                options: ["2-全部", "0-非会员可观看", "1-VIP漫画"],
            },
        ],
    }

    search = {
        load: async (keyword, options, page) => {
            const q = (keyword || "").trim();
            let json;
            if (q) {
                json = await this.fetchJson(`${this.baseUrl}/home/api/searchk?keyword=${encodeURIComponent(q)}&type=1&pageNo=${page}`);
            } else {
                const status = (options && options[0]) || "2";
                const type = (options && options[1]) || "0";
                const region = (options && options[2]) || "0";
                const vip = (options && options[3]) || "2";
                const tp = `1-${encodeURIComponent(region)}-${status}-1-${page}-${type}-1-${vip}`;
                json = await this.fetchJson(`${this.baseUrl}/home/api/cate/tp/${tp}`);
            }
            const result = json.result || {};
            const list = Array.isArray(result.list) ? result.list : [];
            return {
                comics: list.map((m) => this.parseMangaDto(m)),
                maxPage: result.lastPage ? page : page + 1,
            };
        },
        optionList: [
            {
                label: "状态",
                options: ["2-全部", "0-连载中", "1-已完结"],
            },
            {
                label: "类型",
                options: ["0-全部", "1-清水", "2-有肉"],
            },
            {
                label: "地区",
                options: ["0-全部", "日漫-日漫", "韩漫-韩漫", "国漫-国漫", "台漫-台漫"],
            },
            {
                label: "权限",
                options: ["2-全部", "0-非会员可观看", "1-VIP漫画"],
            },
        ],
        enableTagsSuggestions: false,
    }

    comic = {
        loadInfo: async (id) => {
            const mangaUrl = `${this.baseUrl}/home/book/index/id/${id}`;
            const [doc, chapJson] = await Promise.all([
                this.fetchHtml(mangaUrl),
                this.fetchJson(`${this.baseUrl}/home/api/chapter_list/tp/${id}`),
            ]);

            try {
                let title = "";
                const titleEl = doc.querySelector("h1, .book-title, .title");
                if (titleEl) title = titleEl.text.trim();
                if (!title) {
                    const ogTitle = doc.querySelector("meta[property='og:title']");
                    if (ogTitle) title = (ogTitle.attributes["content"] || "").trim();
                }

                let cover = "";
                const coverEl = doc.querySelector("img.cover, .book-cover img, .comic-cover img, img");
                if (coverEl) {
                    cover = this.toImageUrl(coverEl.attributes["data-original"] || coverEl.attributes["src"]);
                }
                if (!cover) {
                    const ogImg = doc.querySelector("meta[property='og:image']");
                    if (ogImg) cover = this.toImageUrl(ogImg.attributes["content"]);
                }

                let description = "";
                const descEl = doc.querySelector(".book-desc, .comic-desc, .desc, .intro, p.txtDesc");
                if (descEl) description = descEl.text.trim();
                if (!description) {
                    const ogDesc = doc.querySelector("meta[property='og:description'], meta[name='description']");
                    if (ogDesc) description = (ogDesc.attributes["content"] || "").trim();
                }

                const authors = [];
                const authorEl = doc.querySelector(".author, .book-author");
                if (authorEl && authorEl.text.trim()) authors.push(authorEl.text.trim());

                const tagEls = doc.querySelectorAll(".tags a, .tag a, .book-tags a");
                const tagList = tagEls.map((el) => el.text.trim()).filter(Boolean);

                const rawChapters = (chapJson.result && Array.isArray(chapJson.result.list)) ? chapJson.result.list : [];
                const chapters = new Map();
                for (const ch of rawChapters) {
                    chapters.set(`/home/book/capter/id/${ch.id}`, (ch.title || "").trim());
                }

                const tags = {};
                if (authors.length > 0) tags["作者"] = authors;
                if (tagList.length > 0) tags["标签"] = tagList;

                return new ComicDetails({
                    title: title || `漫画 ${id}`,
                    subtitle: authors.join(", ") || undefined,
                    cover,
                    description,
                    tags,
                    chapters,
                    url: mangaUrl,
                });
            } finally {
                doc.dispose();
            }
        },

        loadEp: async (comicId, epId) => {
            const chapterUrl = String(epId);
            const colonIdx = chapterUrl.indexOf(":");
            if (colonIdx !== -1 && !chapterUrl.startsWith("http")) {
                const rest = chapterUrl.slice(colonIdx + 1);
                if (!rest) return { images: [] };
                return {
                    images: rest.split(",").map((u) => this.toImageUrl(u)),
                };
            }

            const doc = await this.fetchHtml(`${this.baseUrl}${chapterUrl}`);
            try {
                const root = doc.querySelector("section");
                if (!root) return { images: [] };

                const readerImgs = root.querySelectorAll(".reader-cartoon-image");
                let urlList = [];
                if (readerImgs.length === 0) {
                    urlList = root.querySelectorAll("img")
                        .map((img) => this.toImageUrl(img.attributes["src"]))
                        .filter((u) => u && !u.endsWith(".gif"));
                } else {
                    for (const box of readerImgs) {
                        const child = box.children[0];
                        if (!child) continue;
                        const src = (child.attributes["src"] || "").trim();
                        if (src.endsWith("load.png")) {
                            const orig = this.toImageUrl(child.attributes["data-original"]);
                            if (orig) urlList.push(orig);
                        }
                    }
                }

                let parts = null;
                const scripts = doc.querySelectorAll("script");
                for (const s of scripts) {
                    const data = s.innerHTML || s.text || "";
                    if (data.includes("firstMergeImg") && data.includes("imageData")) {
                        const beforeScroll = data.split("var scrollTop")[0] || data;
                        const idx = beforeScroll.lastIndexOf("var randomClass = ");
                        if (idx !== -1) {
                            const afterAssign = beforeScroll.slice(idx + "var randomClass = ".length);
                            const semi = afterAssign.indexOf(";");
                            const valStr = (semi !== -1 ? afterAssign.slice(0, semi) : afterAssign).trim();
                            const lastSpace = valStr.lastIndexOf(" ");
                            const numStr = lastSpace !== -1 ? valStr.slice(lastSpace + 1) : valStr;
                            const parsed = parseInt(numStr, 10);
                            if (Number.isFinite(parsed) && parsed > 0) {
                                parts = parsed;
                            }
                        }
                        break;
                    }
                }

                const images = parts == null
                    ? urlList
                    : urlList.map((u) => `${u}#parts=${parts}`);
                return { images };
            } finally {
                doc.dispose();
            }
        },

        onImageLoad: (url, comicId, epId) => {
            const hashIdx = url.indexOf("#");
            const cleanUrl = hashIdx !== -1 ? url.slice(0, hashIdx) : url;
            const fragment = hashIdx !== -1 ? url.slice(hashIdx + 1) : "";
            const m = fragment.match(/parts=(\d+)/);
            if (!m) {
                return {
                    url: cleanUrl,
                    headers: this.headers,
                };
            }
            const parts = parseInt(m[1], 10);
            if (!Number.isFinite(parts) || parts <= 1) {
                return {
                    url: cleanUrl,
                    headers: this.headers,
                };
            }
            return {
                url: cleanUrl,
                headers: this.headers,
                modifyImage: `
                    function modifyImage(image) {
                        var partsCount = ${parts};
                        var width = image.width;
                        var height = image.height;
                        if (partsCount <= 1 || height >= 4000) {
                            return image;
                        }
                        var result = Image.empty(width, height);
                        var baseStrip = Math.floor(width / partsCount);
                        for (var partIndex = 1; partIndex <= partsCount; partIndex++) {
                            if (partIndex === partsCount) {
                                var stripWidth = width - (baseStrip * (partsCount - 1));
                                if (stripWidth > 0) {
                                    var piece = image.copyRange(0, 0, stripWidth, height);
                                    if (piece) result.fillImageAt(width - stripWidth, 0, piece);
                                }
                            } else {
                                var xSrc = width - (baseStrip * partIndex);
                                var xDst = baseStrip * (partIndex - 1);
                                if (baseStrip > 0) {
                                    var piece = image.copyRange(xSrc, 0, baseStrip, height);
                                    if (piece) result.fillImageAt(xDst, 0, piece);
                                }
                            }
                        }
                        return result;
                    }
                `,
            };
        },

        onThumbnailLoad: (url) => {
            return {
                headers: this.headers,
            };
        },

        link: {
            domains: ["boylove.cc", "boylove4.xyz"],
            linkToId: (url) => {
                const m = String(url).match(/\/home\/book\/index\/id\/(\d+)/i);
                return m ? m[1] : null;
            },
        },
    }

    settings = {
        domain: {
            title: "站点域名",
            type: "select",
            options: [
                { value: "https://boylove.cc", text: "boylove.cc" },
                { value: "https://boylove4.xyz", text: "boylove4.xyz" },
            ],
            default: BoyLove.defaultBaseUrl,
        },
    }
}
