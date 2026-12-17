/** @type {import('./_venera_.js')} */
class Roumanwu extends ComicSource {
    name = "肉漫屋"

    key = "roumanwu"

    version = "1.0.1"

    minAppVersion = "1.6.0"

    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/roumanwu.js"

    recommendedPlatforms = ["android", "desktop", "cli"]

    webNote = "章节图床在 Web 公共代理/跨站下不稳定，推荐使用 Android、桌面端或 CLI 阅读。"

    static defaultBaseUrl = "https://rouman5.com"

    get baseUrl() {
        let domain = this.loadSetting("domain");
        if (typeof domain === "string" && domain.trim()) {
            let trimmed = domain.trim().replace(/\/+$/, "");
            if (!/^https?:\/\//i.test(trimmed)) {
                trimmed = "https://" + trimmed;
            }
            return trimmed;
        }
        return Roumanwu.defaultBaseUrl;
    }

    get headers() {
        return {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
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

    decodeUtf8StripNull(buf) {
        const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
        const chunks = [];
        const codes = [];
        let i = 0;
        const len = bytes.length;
        while (i < len) {
            const b0 = bytes[i++];
            if (b0 === 0) {
                continue;
            }
            if (b0 < 0x80) {
                codes.push(b0);
            } else if ((b0 & 0xe0) === 0xc0 && i < len) {
                const b1 = bytes[i++];
                if ((b1 & 0xc0) === 0x80) {
                    codes.push(((b0 & 0x1f) << 6) | (b1 & 0x3f));
                }
            } else if ((b0 & 0xf0) === 0xe0 && i + 1 < len) {
                const b1 = bytes[i++];
                const b2 = bytes[i++];
                if ((b1 & 0xc0) === 0x80 && (b2 & 0xc0) === 0x80) {
                    codes.push(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
                }
            } else if ((b0 & 0xf8) === 0xf0 && i + 2 < len) {
                const b1 = bytes[i++];
                const b2 = bytes[i++];
                const b3 = bytes[i++];
                if ((b1 & 0xc0) === 0x80 && (b2 & 0xc0) === 0x80 && (b3 & 0xc0) === 0x80) {
                    const cp = ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
                    const adj = cp - 0x10000;
                    codes.push(0xd800 + (adj >> 10), 0xdc00 + (adj & 0x3ff));
                }
            }
            if (codes.length >= 4096) {
                chunks.push(String.fromCharCode.apply(null, codes));
                codes.length = 0;
            }
        }
        if (codes.length > 0) {
            chunks.push(String.fromCharCode.apply(null, codes));
        }
        return chunks.join("");
    }

    async fetchText(url) {
        if (typeof Network.fetchBytes === "function") {
            const res = await Network.fetchBytes("GET", url, this.headers);
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }
            if (typeof res.body === "string") {
                return res.body;
            }
            return this.decodeUtf8StripNull(res.body);
        }
        const res = await Network.get(url, this.headers);
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`;
        }
        return String(res.body || "");
    }

    async fetchHtml(url) {
        const html = await this.fetchText(url);
        return new HtmlDocument(html);
    }

    parseEntries(container) {
        const comics = [];
        const links = container.querySelectorAll("a.site-comic");
        for (const a of links) {
            const href = a.attributes["href"];
            const h3 = a.querySelector("h3");
            if (!href || !h3) continue;
            const img = a.querySelector("img");
            const cover = img ? this.resolveUrl(img.attributes["src"] || img.attributes["data-src"]) : "";
            comics.push(new Comic({
                id: this.extractPath(href),
                title: h3.text.trim(),
                cover,
            }));
        }
        return comics;
    }

    parseMaxPage(doc, page) {
        const el = doc.querySelector(".site-pagination-mobile");
        if (!el) return page;
        const parts = el.text.split("/");
        const current = parseInt((parts[0] || "").trim(), 10);
        const total = parseInt((parts[1] || "").trim(), 10);
        if (Number.isFinite(current) && Number.isFinite(total) && total > 0) {
            return total;
        }
        return page;
    }

    normalizeBase64(b64) {
        let s = String(b64).replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
        const rem = s.length % 4;
        if (rem === 2) s += "==";
        else if (rem === 3) s += "=";
        return s;
    }

    extractImagePathsFromHtml(body) {
        // Next.js RSC payload: self.__next_f.push([1,"..."]) containing escaped \"imagePaths\":[...] or "imagePaths":[...]
        const pushRe = /self\.__next_f\.push\(\[\s*\d+\s*,\s*("(?:\\.|[^"\\])*")\s*\]\)/g;
        let m;
        while ((m = pushRe.exec(body)) !== null) {
            try {
                const decoded = JSON.parse(m[1]);
                const ipMatch = decoded.match(/"imagePaths"\s*:\s*(\[[^\]]*\])/);
                if (ipMatch) {
                    const arr = JSON.parse(ipMatch[1]);
                    if (Array.isArray(arr) && arr.length > 0) {
                        return arr.map((u) => this.resolveUrl(u));
                    }
                }
            } catch (_) {
                // continue
            }
        }

        // TanStack hydration: imagePaths:$R[n]=["https://...", ...] or imagePaths:["https://...", ...]
        let searchPos = 0;
        while (true) {
            const marker = body.indexOf("imagePaths:", searchPos);
            if (marker < 0) break;
            searchPos = marker + 11;
            const after = body.slice(searchPos, searchPos + 32);
            const prefixMatch = /^(?:\s*\$R\[\d+\]\s*=\s*|\s*)/.exec(after);
            if (!prefixMatch) continue;
            const arrayStart = searchPos + prefixMatch[0].length;
            if (body[arrayStart] !== "[") continue;
            let inStr = false;
            let escaped = false;
            let arrayEnd = -1;
            for (let i = arrayStart + 1; i < body.length; i++) {
                const ch = body[i];
                if (escaped) {
                    escaped = false;
                    continue;
                }
                if (ch === "\\") {
                    escaped = true;
                    continue;
                }
                if (ch === "\"") {
                    inStr = !inStr;
                    continue;
                }
                if (!inStr && ch === "]") {
                    arrayEnd = i;
                    break;
                }
            }
            if (arrayEnd > arrayStart) {
                try {
                    const arr = JSON.parse(body.slice(arrayStart, arrayEnd + 1));
                    if (Array.isArray(arr) && arr.length > 0) {
                        return arr.map((u) => this.resolveUrl(u));
                    }
                } catch (_) {
                    // continue
                }
            }
        }
        return [];
    }

    explore = [
        {
            title: "热门漫画",
            type: "multiPageComicList",
            load: async (page) => {
                const doc = await this.fetchHtml(`${this.baseUrl}/books?page=${page - 1}`);
                try {
                    return {
                        comics: this.parseEntries(doc),
                        maxPage: this.parseMaxPage(doc, page),
                    };
                } finally {
                    doc.dispose();
                }
            },
        },
        {
            title: "最近更新",
            type: "multiPageComicList",
            load: async (page) => {
                if (page > 1) return { comics: [], maxPage: 1 };
                const doc = await this.fetchHtml(`${this.baseUrl}/home`);
                try {
                    const home = doc.querySelector("div.site-home");
                    if (!home) return { comics: [], maxPage: 1 };
                    const seen = new Set();
                    const comics = [];
                    for (const section of home.children) {
                        const heading = section.querySelector(".site-section-heading");
                        const headingText = heading ? heading.text : "";
                        if (/最近更新/.test(headingText)) {
                            for (const c of this.parseEntries(section)) {
                                if (!seen.has(c.id)) {
                                    seen.add(c.id);
                                    comics.push(c);
                                }
                            }
                        }
                    }
                    return { comics, maxPage: 1 };
                } finally {
                    doc.dispose();
                }
            },
        },
    ]

    category = {
        title: "肉漫屋",
        parts: [
            {
                name: "连载状态",
                type: "fixed",
                categories: [
                    { label: "全部", target: { page: "category", attributes: { category: "全部", param: "" } } },
                    { label: "連載中", target: { page: "category", attributes: { category: "連載中", param: "true" } } },
                    { label: "已完結", target: { page: "category", attributes: { category: "已完結", param: "false" } } },
                ],
            },
        ],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            let url = `${this.baseUrl}/books?page=${page - 1}`;
            if (param === "true" || param === "false") {
                url += `&continued=${param}`;
            }
            const doc = await this.fetchHtml(url);
            try {
                return {
                    comics: this.parseEntries(doc),
                    maxPage: this.parseMaxPage(doc, page),
                };
            } finally {
                doc.dispose();
            }
        },
    }

    search = {
        load: async (keyword, options, page) => {
            const q = (keyword || "").trim();
            let url;
            if (q) {
                url = `${this.baseUrl}/search?term=${encodeURIComponent(q)}&page=${page - 1}`;
            } else {
                const status = (options && options[0]) || "";
                url = `${this.baseUrl}/books?page=${page - 1}`;
                if (status === "true" || status === "false") {
                    url += `&continued=${status}`;
                }
            }
            const doc = await this.fetchHtml(url);
            try {
                return {
                    comics: this.parseEntries(doc),
                    maxPage: this.parseMaxPage(doc, page),
                };
            } finally {
                doc.dispose();
            }
        },
        optionList: [
            {
                label: "狀態",
                options: ["-全部", "true-連載中", "false-已完結"],
            },
        ],
        enableTagsSuggestions: false,
    }

    comic = {
        loadInfo: async (id) => {
            const path = String(id).startsWith("/") ? id : `/books/${id}`;
            const url = `${this.baseUrl}${path}`;
            const doc = await this.fetchHtml(url);
            try {
                const info = doc.querySelector("div.site-book-info");
                const titleEl = info ? info.querySelector("h1") : null;
                const title = titleEl ? titleEl.text.trim() : "";

                const coverEl = doc.querySelector("img.site-detail-cover");
                const cover = coverEl ? this.resolveUrl(coverEl.attributes["src"] || coverEl.attributes["data-src"]) : "";

                const aliasEl = info ? info.querySelector("p.site-book-alias") : null;
                const alias = aliasEl ? aliasEl.text.trim() : "";
                const synopsisEl = doc.querySelector("div.site-book-synopsis");
                const synopsis = synopsisEl ? synopsisEl.text.trim() : "";
                let description = "";
                if (alias && alias !== title) {
                    description += `別名: ${alias}\n\n`;
                }
                description += synopsis;

                const dataMap = {};
                if (info) {
                    const dts = info.querySelectorAll("dl.site-book-data dt");
                    for (const dt of dts) {
                        const dd = dt.nextElementSibling;
                        dataMap[dt.text.trim()] = dd ? dd.text.trim() : "";
                    }
                }
                const author = dataMap["作者"] || "";
                const statusVal = dataMap["狀態"] || "";
                const genres = [];
                if (dataMap["地區"]) genres.push(dataMap["地區"]);
                const eyebrowEl = info ? info.querySelector("p.site-eyebrow") : null;
                if (eyebrowEl) {
                    const eyebrow = eyebrowEl.text.split("/")[0].trim();
                    if (eyebrow && !genres.includes(eyebrow)) genres.push(eyebrow);
                }

                const chapters = new Map();
                const chapterLinks = doc.querySelectorAll("a.site-chapter-link");
                for (const a of chapterLinks) {
                    const href = a.attributes["href"];
                    if (!href) continue;
                    const span = a.querySelector("span");
                    const chapTitle = (span && span.attributes["title"]) ? span.attributes["title"].trim() : a.text.trim();
                    chapters.set(this.extractPath(href), chapTitle);
                }

                const tags = {};
                if (author) tags["作者"] = [author];
                if (statusVal) tags["狀態"] = [statusVal];
                if (genres.length > 0) tags["標籤"] = genres;

                return new ComicDetails({
                    title,
                    subtitle: author || undefined,
                    cover,
                    description,
                    tags,
                    chapters,
                    updateTime: dataMap["更新"] || undefined,
                    url,
                });
            } finally {
                doc.dispose();
            }
        },

        loadEp: async (comicId, epId) => {
            const url = this.resolveUrl(epId);
            const body = await this.fetchText(url);
            const images = this.extractImagePathsFromHtml(body);
            return { images };
        },

        onImageLoad: (url, comicId, epId) => {
            const pathMatch = String(url).match(/^https?:\/\/[^/]+([^?#]*)/i);
            const pathStr = pathMatch ? pathMatch[1] : String(url).split("?")[0].split("#")[0];
            const segments = pathStr.split("/").filter(Boolean);
            if (!segments.includes("sr:1") || segments.length === 0) {
                return { headers: this.headers };
            }
            const lastSeg = segments[segments.length - 1];
            const dotIdx = lastSeg.lastIndexOf(".");
            const b64Raw = dotIdx > 0 ? lastSeg.slice(0, dotIdx) : lastSeg;
            const decoded = Convert.decodeBase64(this.normalizeBase64(b64Raw));
            if (!decoded) {
                return { headers: this.headers };
            }
            const md5Bytes = new Uint8Array(Convert.md5(decoded));
            const blocks = (md5Bytes[md5Bytes.length - 1] & 0xff) % 10 + 5;
            return {
                headers: this.headers,
                modifyImage: `
                    function modifyImage(image) {
                        var blocks = ${blocks};
                        var width = image.width;
                        var height = image.height;
                        if (blocks <= 1) return image;
                        var result = Image.empty(width, height);
                        var blockHeight = Math.floor(height / blocks);
                        var iy = blockHeight * (blocks - 1);
                        var cy = 0;
                        for (var i = 0; i < blocks; i++) {
                            var h = (i === 0) ? (height - iy) : blockHeight;
                            if (h > 0) {
                                result.fillImageRangeAt(0, cy, image, 0, iy, width, h);
                            }
                            iy -= blockHeight;
                            cy += h;
                        }
                        return result;
                    }
                `,
            };
        },

        onThumbnailLoad: (url) => {
            return { headers: this.headers };
        },

        link: {
            domains: ["rouman5.com", "roum29.xyz"],
            linkToId: (url) => {
                const m = String(url).match(/\/books\/([^/?#]+)/i);
                return m ? `/books/${m[1]}` : null;
            },
        },
    }

    settings = {
        domain: {
            title: "站点域名",
            type: "input",
            default: Roumanwu.defaultBaseUrl,
        },
    }
}
