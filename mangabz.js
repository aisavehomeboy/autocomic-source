/** @type {import('./_venera_.js')} */
class Mangabz extends ComicSource {
    name = "Mangabz"

    key = "mangabz"

    version = "1.0.1"

    minAppVersion = "1.6.0"

    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/mangabz.js"

    recommendedPlatforms = ["android", "desktop", "cli"]

    webNote = "章节接口 chapterimage.ashx 与图床 image.mangabz.com 严格校验 Referer（Web 端无法透传时返回空响应或 403），推荐使用 Android、桌面端或 CLI 阅读。"

    static MIRRORS = {
        "https://mangabz.com": { domain: "mangabz.com", urlSuffix: "bz/", langCookie: "mangabz_lang" },
        "https://xmanhua.com": { domain: "xmanhua.com", urlSuffix: "xm/", langCookie: "xmanhua_lang" },
        "https://yymanhua.com": { domain: "yymanhua.com", urlSuffix: "yy/", langCookie: "yymanhua_lang" },
        "http://yymanhua.com": { domain: "yymanhua.com", urlSuffix: "yy/", langCookie: "yymanhua_lang" },
    }

    // LRU cache: chapterId -> { prefix, pages[], pending: Map<number, Promise> }
    _imageUrlCache = new Map()

    get baseUrl() {
        return this.loadSetting("mirror") || "https://mangabz.com";
    }

    get mirror() {
        return Mangabz.MIRRORS[this.baseUrl] || Mangabz.MIRRORS["https://mangabz.com"];
    }

    get headers() {
        const lang = this.loadSetting("zhHant") ? "1" : "2";
        return {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:143.0) Gecko/20100101 Firefox/143.0",
            "Cookie": `${this.mirror.langCookie}=${lang}`,
            "Referer": `${this.baseUrl}/`,
        };
    }

    resolveUrl(raw) {
        if (!raw) return "";
        const s = String(raw).trim();
        if (!s) return "";
        if (/^https?:\/\//i.test(s)) return s;
        if (s.startsWith("//")) return "https:" + s;
        if (s.startsWith("/")) return this.baseUrl + s;
        return `${this.baseUrl}/${s}`;
    }

    extractPath(raw) {
        if (!raw) return "";
        const s = String(raw).trim();
        const m = s.match(/^https?:\/\/[^/]+(\/.*)$/i);
        return m ? m[1] : (s.startsWith("/") ? s : "/" + s);
    }

    stripMirror(path) {
        const suffix = this.mirror.urlSuffix;
        if (path.endsWith(suffix)) {
            return path.slice(0, path.length - suffix.length) + "bz/";
        }
        return path;
    }

    toMirror(path) {
        const suffix = this.mirror.urlSuffix;
        if (path.endsWith("bz/")) {
            return path.slice(0, path.length - 3) + suffix;
        }
        return path;
    }

    unpackPacker(script) {
        const startMarker = "}('";
        const endMarker = ".split('|'),0,{}))";
        const sIdx = script.indexOf(startMarker);
        if (sIdx === -1) return "";
        const eIdx = script.indexOf(endMarker, sIdx + startMarker.length);
        if (eIdx === -1) return "";
        const packed = script.slice(sIdx + startMarker.length, eIdx).replace(/\\'/g, '"');

        const si = packed.indexOf("',");
        if (si === -1) return "";
        const data = packed.slice(0, si);
        if (!data) return "";

        const dStart = packed.indexOf("'", si + 2);
        if (dStart === -1) return "";
        const dEnd = packed.indexOf("'", dStart + 1);
        if (dEnd === -1) return "";
        const dictionary = packed.slice(dStart + 1, dEnd).split("|");
        const size = dictionary.length;

        function parseRadix62(str) {
            let res = 0;
            for (let i = 0; i < str.length; i++) {
                const code = str.charCodeAt(i);
                const val = code <= 57 ? code - 48 : (code >= 97 ? code - 87 : code - 29);
                res = res * 62 + val;
            }
            return res;
        }

        return data.replace(/[0-9a-zA-Z]+/g, (key) => {
            const idx = parseRadix62(key);
            if (idx >= size) return key;
            return dictionary[idx] || key;
        });
    }

    async fetchHtml(url) {
        const res = await Network.get(url, this.headers);
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`;
        }
        return new HtmlDocument(res.body);
    }

    parseMangaList(doc, page) {
        const listEl = doc.querySelector(".mh-list");
        const comics = [];
        if (listEl) {
            for (const element of listEl.children) {
                const h2 = element.querySelector("h2");
                const a = element.querySelector("a");
                const img = element.querySelector("img");
                if (!h2 || !a) continue;
                const rawPath = this.extractPath(a.attributes["href"]);
                comics.push(new Comic({
                    id: this.stripMirror(rawPath),
                    title: h2.text.trim(),
                    cover: img ? this.resolveUrl(img.attributes["src"]) : "",
                }));
            }
        }
        const pagination = doc.querySelector(".page-pagination");
        let hasNext = false;
        if (pagination) {
            const links = pagination.querySelectorAll("a");
            if (links.length > 0 && links[links.length - 1].text.trim() === ">") {
                hasNext = true;
            }
        }
        return {
            comics,
            maxPage: hasNext ? page + 1 : page,
        };
    }

    async getMangaListPage(url, page) {
        const doc = await this.fetchHtml(url);
        try {
            return this.parseMangaList(doc, page);
        } finally {
            doc.dispose();
        }
    }

    parseCategories(doc) {
        const lines = doc.querySelectorAll(".class-line");
        if (lines.length === 0) return [];
        const defaultIds = new Array(lines.length).fill(0);
        const groups = [];

        for (let filterIndex = 0; filterIndex < lines.length; filterIndex++) {
            const line = lines[filterIndex];
            const anchors = line.querySelectorAll("a");
            const options = [];
            for (let optionIndex = 0; optionIndex < anchors.length; optionIndex++) {
                const opt = anchors[optionIndex];
                const optionName = opt.text.trim();
                if (optionIndex === 0) {
                    options.push({ name: optionName, id: 0 });
                } else {
                    const href = opt.attributes["href"] || "";
                    const clean = href.replace(/^\/manga-list-/, "").replace(/\/$/, "");
                    const idTuple = clean.split("-");
                    for (let i = 0; i < idTuple.length; i++) {
                        if (i !== filterIndex && i < defaultIds.length) {
                            const parsed = parseInt(idTuple[i], 10);
                            if (Number.isFinite(parsed)) defaultIds[i] = parsed;
                        }
                    }
                    const myId = parseInt(idTuple[filterIndex] || "0", 10);
                    options.push({ name: optionName, id: Number.isFinite(myId) ? myId : 0 });
                }
            }
            const firstChild = line.children[0];
            const groupName = firstChild ? firstChild.text.trim().replace(/：$/, "") : `分类${filterIndex + 1}`;
            groups.push({ name: groupName, options });
        }

        for (let i = 0; i < groups.length; i++) {
            if (groups[i].options.length > 0) {
                groups[i].options[0].id = defaultIds[i];
            }
        }
        return groups;
    }

    getOrCreateChapterCache(chapterId, pageCount) {
        let entry = this._imageUrlCache.get(chapterId);
        if (entry) {
            // Refresh LRU order
            this._imageUrlCache.delete(chapterId);
            this._imageUrlCache.set(chapterId, entry);
            return entry;
        }
        entry = {
            prefix: "",
            pages: new Array(pageCount + 1).fill(null),
            inFlight: null,
        };
        this._imageUrlCache.set(chapterId, entry);
        if (this._imageUrlCache.size > 10) {
            const oldestKey = this._imageUrlCache.keys().next().value;
            this._imageUrlCache.delete(oldestKey);
        }
        return entry;
    }

    explore = [
        {
            title: "热门漫画",
            type: "multiPageComicList",
            load: async (page) => {
                return await this.getMangaListPage(`${this.baseUrl}/manga-list-p${page}/`, page);
            },
        },
        {
            title: "最新更新",
            type: "multiPageComicList",
            load: async (page) => {
                return await this.getMangaListPage(`${this.baseUrl}/manga-list-0-0-2-p${page}/`, page);
            },
        },
    ]

    category = {
        title: "Mangabz",
        parts: [
            {
                name: "榜单",
                type: "fixed",
                categories: [
                    { label: "热门人气", target: { page: "category", attributes: { category: "热门人气", param: "popular" } } },
                    { label: "最新更新", target: { page: "category", attributes: { category: "最新更新", param: "0-0-2" } } },
                ],
            },
            {
                name: "分类",
                type: "dynamic",
                loader: async () => {
                    const doc = await this.fetchHtml(`${this.baseUrl}/manga-list-p1/`);
                    try {
                        const groups = this.parseCategories(doc);
                        const baseIds = groups.map((g) => (g.options[0] ? g.options[0].id : 0));
                        const items = [];
                        for (let gi = 0; gi < groups.length; gi++) {
                            const g = groups[gi];
                            for (let oi = 1; oi < g.options.length; oi++) {
                                const opt = g.options[oi];
                                const tuple = baseIds.slice();
                                tuple[gi] = opt.id;
                                items.push({
                                    label: `${g.name}: ${opt.name}`,
                                    target: {
                                        page: "category",
                                        attributes: {
                                            category: opt.name,
                                            param: tuple.join("-"),
                                        },
                                    },
                                });
                            }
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
            if (!param || param === "popular") {
                return await this.getMangaListPage(`${this.baseUrl}/manga-list-p${page}/`, page);
            }
            return await this.getMangaListPage(`${this.baseUrl}/manga-list-${param}-p${page}/`, page);
        },
    }

    search = {
        load: async (keyword, options, page) => {
            const q = (keyword || "").trim();
            if (q) {
                return await this.getMangaListPage(`${this.baseUrl}/search?title=${encodeURIComponent(q)}&page=${page}`, page);
            }
            const sort = (options && options[0]) || "popular";
            if (sort === "latest") {
                return await this.getMangaListPage(`${this.baseUrl}/manga-list-0-0-2-p${page}/`, page);
            }
            return await this.getMangaListPage(`${this.baseUrl}/manga-list-p${page}/`, page);
        },
        optionList: [
            {
                label: "排序",
                options: ["popular-热门", "latest-最新"],
            },
        ],
        enableTagsSuggestions: false,
    }

    comic = {
        loadInfo: async (id) => {
            const path = this.toMirror(String(id).startsWith("/") ? id : `/${id}`);
            const url = `${this.baseUrl}${path}`;
            const doc = await this.fetchHtml(url);
            try {
                const titleEl = doc.querySelector(".detail-info-title");
                const title = titleEl ? titleEl.text.trim() : "";

                const coverEl = doc.querySelector(".detail-info-cover");
                const cover = coverEl ? this.resolveUrl(coverEl.attributes["src"]) : "";

                const tipEl = doc.querySelector(".detail-info-tip");
                const details = tipEl ? tipEl.children : [];
                let authors = [];
                let statusText = "";
                let genres = [];
                if (details[0]) {
                    authors = details[0].children.map((c) => c.text.trim()).filter(Boolean);
                }
                if (details[1] && details[1].children[0]) {
                    statusText = details[1].children[0].text.trim();
                }
                if (details[2]) {
                    genres = details[2].children.map((c) => c.text.trim()).filter(Boolean);
                }

                const contentEl = doc.querySelector(".detail-info-content");
                let description = "";
                if (contentEl) {
                    let mainText = "";
                    for (const node of contentEl.nodes) {
                        if (node.type === "text") {
                            mainText += node.text;
                        }
                    }
                    mainText = mainText.trim()
                        .replace(new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[漫画漫畫] ，`), "");
                    const spanEl = contentEl.querySelector("span");
                    description = spanEl ? mainText + spanEl.text.trim() : mainText;
                }

                const listContainer = doc.querySelector("#chapterlistload");
                const chapterPairs = [];
                if (listContainer) {
                    for (const el of listContainer.children) {
                        const href = el.attributes["href"];
                        if (!href) continue;
                        let ownName = "";
                        for (const node of el.nodes) {
                            if (node.type === "text") ownName += node.text;
                        }
                        ownName = ownName.trim();
                        const countSpan = el.children[0];
                        const countText = countSpan ? countSpan.text.trim() : "";
                        const fullName = ownName + countText;
                        const countMatch = fullName.match(/（(\d+)P）$/);
                        const pageCount = countMatch ? countMatch[1] : "0";
                        chapterPairs.push([`${this.extractPath(href)}|${pageCount}`, fullName || ownName]);
                    }
                }
                chapterPairs.reverse();
                const chapters = new Map(chapterPairs);

                const tags = {};
                if (authors.length > 0) tags["作者"] = authors;
                if (statusText) tags["状态"] = [statusText];
                if (genres.length > 0) tags["标签"] = genres;

                const listTitleEl = doc.querySelector(".detail-list-form-title");
                let updateTime;
                if (listTitleEl) {
                    const lt = listTitleEl.text.trim();
                    const idx = lt.lastIndexOf(", ");
                    if (idx !== -1) updateTime = lt.slice(idx + 2);
                }

                return new ComicDetails({
                    title,
                    subtitle: authors.join(", ") || undefined,
                    cover,
                    description,
                    tags,
                    chapters,
                    updateTime,
                    url,
                });
            } finally {
                doc.dispose();
            }
        },

        loadEp: async (comicId, epId) => {
            const parts = String(epId).split("|");
            const chapPath = parts[0];
            let pageCount = parseInt(parts[1] || "0", 10);
            const chapterId = chapPath.replace(/^\/m/, "").replace(/\/$/, "");

            if (!pageCount || pageCount <= 0) {
                const res = await Network.get(`${this.baseUrl}${chapPath}`, this.headers);
                if (res.status !== 200) {
                    throw `Invalid status code: ${res.status}`;
                }
                const m = res.body.match(/MANGABZ_IMAGE_COUNT\s*=\s*(\d+)/);
                if (m) {
                    pageCount = parseInt(m[1], 10);
                }
            }
            if (!pageCount || pageCount <= 0) {
                return { images: [] };
            }

            const prefix = `${this.baseUrl}${chapPath}chapterimage.ashx?cid=${encodeURIComponent(chapterId)}&page=`;
            const images = [];
            for (let i = 0; i < pageCount; i++) {
                images.push(`${prefix}${i + 1}#${pageCount}|${chapPath}`);
            }
            return { images };
        },

        onImageLoad: async (url, comicId, epId) => {
            const hashIdx = url.indexOf("#");
            const cleanUrl = hashIdx !== -1 ? url.slice(0, hashIdx) : url;
            const fragment = hashIdx !== -1 ? url.slice(hashIdx + 1) : "";
            const fragParts = fragment.split("|");
            const pageCount = parseInt(fragParts[0] || "0", 10);
            const chapPath = fragParts[1] || (epId ? String(epId).split("|")[0] : "/");

            const cidMatch = cleanUrl.match(/[?&]cid=([^&]+)/);
            const pageMatch = cleanUrl.match(/[?&]page=(\d+)/);
            if (!cidMatch || !pageMatch || !pageCount) {
                return { url: cleanUrl, headers: this.headers };
            }
            const chapterId = decodeURIComponent(cidMatch[1]);
            const pageNumber = parseInt(pageMatch[1], 10);
            const cache = this.getOrCreateChapterCache(chapterId, pageCount);

            if (cache.pages[pageNumber] != null) {
                return {
                    url: this.resolveUrl(cache.prefix + cache.pages[pageNumber]),
                    headers: {
                        ...this.headers,
                        "Referer": `${this.baseUrl}${chapPath}`,
                    },
                };
            }

            // Serialize fetches on the same chapter to avoid bursting chapterimage.ashx
            if (cache.inFlight) {
                await cache.inFlight;
                if (cache.pages[pageNumber] != null) {
                    return {
                        url: this.resolveUrl(cache.prefix + cache.pages[pageNumber]),
                        headers: {
                            ...this.headers,
                            "Referer": `${this.baseUrl}${chapPath}`,
                        },
                    };
                }
            }

            const fetchBatch = async () => {
                const res = await Network.get(cleanUrl, {
                    ...this.headers,
                    "Referer": `${this.baseUrl}${chapPath}`,
                });
                if (res.status !== 200) {
                    throw `Invalid status code: ${res.status}`;
                }
                const rawBody = String(res.body || "");
                if (!rawBody.trim()) {
                    throw "章节图片接口返回空响应（chapterimage.ashx 严格校验 Referer，Web 端受限时请使用 Android、桌面端或 CLI）";
                }
                const script = this.unpackPacker(rawBody);
                const pixStart = script.indexOf('pix="');
                if (pixStart === -1) {
                    throw "无法解析章节图片前缀";
                }
                const pixValStart = pixStart + 5;
                const pixValEnd = script.indexOf('"', pixValStart);
                const prefix = script.slice(pixValStart, pixValEnd);

                const arrStart = script.indexOf('["', pixValEnd);
                const arrEnd = arrStart !== -1 ? script.indexOf('"]', arrStart) : -1;
                if (arrStart === -1 || arrEnd === -1) {
                    throw "无法解析章节图片列表";
                }
                const paths = script.slice(arrStart + 2, arrEnd).split('","');
                cache.prefix = prefix;
                for (let offset = 0; offset < paths.length; offset++) {
                    if (pageNumber + offset <= pageCount) {
                        cache.pages[pageNumber + offset] = paths[offset];
                    }
                }
                return prefix + paths[0];
            };

            const promise = fetchBatch();
            cache.inFlight = promise;
            try {
                const resolved = await promise;
                const finalPath = cache.pages[pageNumber] != null ? (cache.prefix + cache.pages[pageNumber]) : resolved;
                return {
                    url: this.resolveUrl(finalPath),
                    headers: {
                        ...this.headers,
                        "Referer": `${this.baseUrl}${chapPath}`,
                    },
                };
            } finally {
                if (cache.inFlight === promise) {
                    cache.inFlight = null;
                }
            }
        },

        onThumbnailLoad: (url) => {
            return { headers: this.headers };
        },

        link: {
            domains: ["mangabz.com", "xmanhua.com", "yymanhua.com"],
            linkToId: (url) => {
                const m = String(url).match(/^https?:\/\/[^/]+\/([^/?#]+\/?)/i);
                return m ? `/${m[1].replace(/\/?$/, "/")}` : null;
            },
        },
    }

    settings = {
        mirror: {
            title: "站点镜像",
            type: "select",
            options: [
                { value: "https://mangabz.com", text: "mangabz.com" },
                { value: "https://xmanhua.com", text: "xmanhua.com" },
                { value: "https://yymanhua.com", text: "yymanhua.com" },
                { value: "http://yymanhua.com", text: "yymanhua.com (HTTP, 中国大陆)" },
            ],
            default: "https://mangabz.com",
        },
        zhHant: {
            title: "使用繁体中文",
            type: "switch",
            default: false,
        },
    }
}
