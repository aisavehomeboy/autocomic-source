/** @type {import('./_venera_.js')} */
class Manben extends ComicSource {
    name = "漫本"

    key = "manben"

    version = "1.0.1"

    minAppVersion = "1.6.0"

    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/manben.js"

    recommendedPlatforms = ["android", "desktop", "cli"]

    webNote = "站点接口与移动端模板依赖自定义 UA/Referer，Web 公共代理下受限，推荐使用 Android、桌面端或 CLI。"

    baseUrl = "https://www.manben.com"

    static PAGE_SIZE = 10

    get headers() {
        return {
            "User-Agent": "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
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

    unpackPacker(script, left = null, right = null) {
        const startMarker = "}('";
        const endMarker = ".split('|'),0,{}))";
        const sIdx = script.indexOf(startMarker);
        if (sIdx === -1) return "";
        const eIdx = script.indexOf(endMarker, sIdx + startMarker.length);
        if (eIdx === -1) return "";
        const packed = script.slice(sIdx + startMarker.length, eIdx).replace(/\\'/g, '"');

        let pos = 0;
        let data = "";
        if (left != null && right != null) {
            const li = packed.indexOf(left, pos);
            if (li === -1) return "";
            const ls = li + left.length;
            const ri = packed.indexOf(right, ls);
            if (ri === -1) return "";
            data = packed.slice(ls, ri);
            pos = ri + right.length;
            const si = packed.indexOf("',", pos);
            if (si !== -1) pos = si + 2;
        } else {
            const si = packed.indexOf("',", pos);
            if (si === -1) return "";
            data = packed.slice(pos, si);
            pos = si + 2;
        }
        if (!data) return "";

        const dStart = packed.indexOf("'", pos);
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

    parseMangaDto(m) {
        const tags = Array.isArray(m.TagList) ? m.TagList.slice() : [];
        if (m.Status) tags.unshift(m.Status);
        return new Comic({
            id: m.Url || "",
            title: m.Title || "",
            subTitle: Array.isArray(m.Author) ? m.Author.join(", ") : "",
            cover: m.BigPic ? this.resolveUrl(m.BigPic) : "",
            tags,
        });
    }

    encodeForm(params) {
        return Object.keys(params)
            .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`)
            .join("&");
    }

    async postMangaList(url, refererPath, formObj) {
        const res = await Network.post(
            url,
            {
                ...this.headers,
                "X-Requested-With": "XMLHttpRequest",
                "Referer": `${this.baseUrl}${refererPath}`,
                "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            },
            this.encodeForm(formObj)
        );
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`;
        }
        const list = JSON.parse(res.body);
        return Array.isArray(list) ? list : [];
    }

    async getMangaList(page, sort, status = "0", genre = "0", reader = "0", area = "0") {
        const list = await this.postMangaList(`${this.baseUrl}/mh-list/pagerdata.ashx`, "/mh-list/", {
            t: "2",
            pageindex: String(page),
            sc: "1",
            tsort: sort,
            tagid: genre,
            tst: status,
            tarea: area,
            tgroup: reader,
            tnm: "",
        });
        return {
            comics: list.map((m) => this.parseMangaDto(m)),
            maxPage: list.length >= Manben.PAGE_SIZE ? page + 1 : page,
        };
    }

    async fetchHtml(url) {
        const res = await Network.get(url, this.headers);
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`;
        }
        return new HtmlDocument(res.body);
    }

    explore = [
        {
            title: "热门人气",
            type: "multiPageComicList",
            load: async (page) => {
                return await this.getMangaList(page, "4");
            },
        },
        {
            title: "更新时间",
            type: "multiPageComicList",
            load: async (page) => {
                return await this.getMangaList(page, "2");
            },
        },
    ]

    category = {
        title: "漫本",
        parts: [
            {
                name: "题材",
                type: "fixed",
                categories: [
                    ["全部", "0"], ["搞笑", "37"], ["奇幻", "14"], ["热血", "31"],
                    ["悬疑", "17"], ["格斗", "28"], ["科幻", "25"], ["励志", "10"],
                    ["校园", "1"], ["爱情", "26"], ["日常", "7"], ["战争", "12"], ["其他", "3"],
                ].map(([label, val]) => ({
                    label,
                    target: { page: "category", attributes: { category: label, param: `genre:${val}` } },
                })),
            },
            {
                name: "读者",
                type: "fixed",
                categories: [
                    ["少年向", "1"], ["少女向", "2"], ["青年向", "3"],
                ].map(([label, val]) => ({
                    label,
                    target: { page: "category", attributes: { category: label, param: `reader:${val}` } },
                })),
            },
            {
                name: "地区",
                type: "fixed",
                categories: [
                    ["港台", "35"], ["日韩", "36"], ["大陆", "37"], ["欧美", "52"],
                ].map(([label, val]) => ({
                    label,
                    target: { page: "category", attributes: { category: label, param: `area:${val}` } },
                })),
            },
        ],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            const sort = (options && options[0]) || "4";
            const status = (options && options[1]) || "0";
            let genre = "0";
            let reader = "0";
            let area = "0";
            if (param) {
                if (param.startsWith("genre:")) genre = param.slice(6);
                else if (param.startsWith("reader:")) reader = param.slice(7);
                else if (param.startsWith("area:")) area = param.slice(5);
            }
            return await this.getMangaList(page, sort, status, genre, reader, area);
        },
        optionList: [
            {
                label: "排序",
                options: ["4-热门人气", "2-更新时间"],
            },
            {
                label: "状态",
                options: ["0-全部", "1-连载", "2-完结"],
            },
        ],
    }

    search = {
        load: async (keyword, options, page) => {
            const q = (keyword || "").trim();
            if (q) {
                const list = await this.postMangaList(`${this.baseUrl}/pagerdata.ashx`, "/search", {
                    t: "7",
                    pageindex: String(page),
                    title: q,
                    f: "0",
                });
                return {
                    comics: list.map((m) => this.parseMangaDto(m)),
                    maxPage: list.length >= Manben.PAGE_SIZE ? page + 1 : page,
                };
            }
            const sort = (options && options[0]) || "4";
            const status = (options && options[1]) || "0";
            const genre = (options && options[2]) || "0";
            const reader = (options && options[3]) || "0";
            const area = (options && options[4]) || "0";
            return await this.getMangaList(page, sort, status, genre, reader, area);
        },
        optionList: [
            { label: "排序", options: ["4-热门人气", "2-更新时间"] },
            { label: "状态", options: ["0-全部", "1-连载", "2-完结"] },
            {
                label: "题材",
                options: [
                    "0-全部", "37-搞笑", "14-奇幻", "31-热血", "17-悬疑", "28-格斗",
                    "25-科幻", "10-励志", "1-校园", "26-爱情", "7-日常", "12-战争", "3-其他",
                ],
            },
            { label: "读者", options: ["0-全部", "1-少年向", "2-少女向", "3-青年向"] },
            { label: "地区", options: ["0-全部", "35-港台", "36-日韩", "37-大陆", "52-欧美"] },
        ],
        enableTagsSuggestions: false,
    }

    comic = {
        loadInfo: async (id) => {
            const url = this.resolveUrl(id);
            let doc = await this.fetchHtml(url);
            try {
                if (!doc.querySelector("div.detailTop") && !doc.querySelector("div.comicInfo")) {
                    const scripts = doc.querySelectorAll("script");
                    let referUrl = null;
                    for (const s of scripts) {
                        const data = s.innerHTML || s.text || "";
                        const m = data.match(/referUrl\s*=\s*"([^"]+)"/);
                        if (m && m[1]) {
                            referUrl = m[1];
                            break;
                        }
                    }
                    if (referUrl) {
                        const nextUrl = this.resolveUrl(referUrl);
                        if (nextUrl && nextUrl !== url) {
                            doc.dispose();
                            doc = null;
                            doc = await this.fetchHtml(nextUrl);
                        }
                    }
                }

                const details = doc.querySelector("div.detailTop");
                if (details) {
                    const titleEl = details.querySelector("p.title");
                    const title = titleEl ? titleEl.text.trim() : "";
                    const coverEl = details.querySelector("img.cover");
                    const cover = coverEl ? this.resolveUrl(coverEl.attributes["src"]) : "";

                    const fields = details.querySelectorAll("p.subtitle");
                    let authors = [];
                    let genres = [];
                    let status = "";
                    for (const p of fields) {
                        const t = p.text.trim();
                        if (t.startsWith("作者")) {
                            const idx = t.indexOf("：");
                            const raw = idx !== -1 ? t.slice(idx + 1) : t;
                            authors = raw.split(/\s{2,}/).map((s) => s.trim()).filter(Boolean);
                        } else if (t.startsWith("类型")) {
                            const idx = t.indexOf("：");
                            const raw = idx !== -1 ? t.slice(idx + 1) : t;
                            genres = raw.split("/").map((s) => s.trim()).filter(Boolean);
                        } else if (t.startsWith("更新至")) {
                            const idx = t.indexOf("：");
                            status = (idx !== -1 ? t.slice(idx + 1) : t).trim();
                        }
                    }

                    const descEl = doc.querySelector("div.detailContent > p");
                    const description = descEl ? descEl.text.trim() : "";

                    const updateEl = doc.querySelector("div.chapter div.top span");
                    const updateTime = updateEl ? updateEl.text.trim() : undefined;

                    const groups = doc
                        .querySelectorAll("ul.detailSelectBar > li")
                        .map((el) => el.text.replace(/·/g, "").trim());
                    const slides = doc.querySelectorAll("div.chapter.swiper-slide");

                    const chapters = new Map();
                    if (slides.length > 1 && groups.length > 0) {
                        for (let i = 0; i < slides.length; i++) {
                            const groupName = groups[i] || `分组${i + 1}`;
                            const groupMap = new Map();
                            const links = slides[i].querySelectorAll("ul.chapterList > li > a");
                            for (const a of links) {
                                const href = a.attributes["href"];
                                if (href) {
                                    groupMap.set(this.extractPath(href), a.text.trim());
                                }
                            }
                            if (groupMap.size > 0) {
                                chapters.set(groupName, groupMap);
                            }
                        }
                    } else {
                        for (const slide of slides) {
                            const links = slide.querySelectorAll("ul.chapterList > li > a");
                            for (const a of links) {
                                const href = a.attributes["href"];
                                if (href) {
                                    chapters.set(this.extractPath(href), a.text.trim());
                                }
                            }
                        }
                    }

                    const tags = {};
                    if (authors.length > 0) tags["作者"] = authors;
                    if (genres.length > 0) tags["类型"] = genres;
                    if (status) tags["更新"] = [status];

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
                }

                // Desktop HTML fallback if server ignores mobile User-Agent
                const desktopInfo = doc.querySelector("div.comicInfo");
                if (!desktopInfo) {
                    throw "无法解析漫画详情页";
                }
                const titleEl = desktopInfo.querySelector("div.info p.title");
                let title = "";
                if (titleEl) {
                    try {
                        title = titleEl.nodes
                            .filter((n) => n.type === "text")
                            .map((n) => n.text)
                            .join("")
                            .trim();
                    } catch (_) {
                        title = titleEl.text.trim();
                    }
                    if (!title) title = titleEl.text.trim();
                }
                const coverEl = desktopInfo.querySelector("div.cover img");
                const cover = coverEl ? this.resolveUrl(coverEl.attributes["src"]) : "";
                const authors = desktopInfo
                    .querySelectorAll("div.info a.avatar")
                    .map((a) => a.text.trim())
                    .filter(Boolean);
                let genres = [];
                let status = "";
                for (const span of desktopInfo.querySelectorAll("div.info p.gray span")) {
                    const t = span.text.trim();
                    if (t.startsWith("类 别：") || t.startsWith("类别：")) {
                        const raw = t.slice(t.indexOf("：") + 1);
                        genres = raw.split("/").map((s) => s.trim()).filter(Boolean);
                    } else if (t.startsWith("状 态：") || t.startsWith("状态：")) {
                        status = t.slice(t.indexOf("：") + 1).trim();
                    }
                }
                const descEl = desktopInfo.querySelector("div.info p.content");
                const description = descEl ? descEl.text.trim() : "";

                const chapters = new Map();
                for (const a of doc.querySelectorAll("#chapterlistload .list a")) {
                    const href = a.attributes["href"];
                    const name = a.text.trim();
                    if (href && name) {
                        chapters.set(this.extractPath(href), name);
                    }
                }

                const tags = {};
                if (authors.length > 0) tags["作者"] = authors;
                if (genres.length > 0) tags["类型"] = genres;
                if (status) tags["状态"] = [status];

                return new ComicDetails({
                    title,
                    subtitle: authors.join(", ") || undefined,
                    cover,
                    description,
                    tags,
                    chapters,
                    url,
                });
            } finally {
                if (doc) doc.dispose();
            }
        },

        loadEp: async (comicId, epId) => {
            const url = this.resolveUrl(epId);
            const doc = await this.fetchHtml(url);
            try {
                const scripts = doc.querySelectorAll("script");
                let targetScript = null;
                for (const s of scripts) {
                    const data = s.innerHTML || s.text || "";
                    if (data.includes("newImgs")) {
                        targetScript = data;
                        break;
                    }
                }
                if (!targetScript) {
                    throw "未找到章节图片脚本";
                }
                const unpacked = this.unpackPacker(targetScript);
                const startMarker = "newImgs=";
                const startIdx = unpacked.indexOf(startMarker);
                if (startIdx === -1) {
                    throw "无法解包章节图片数据";
                }
                const afterStart = unpacked.slice(startIdx + startMarker.length);
                const endIdx = afterStart.indexOf(";");
                const jsonStr = endIdx !== -1 ? afterStart.slice(0, endIdx) : afterStart;
                const images = JSON.parse(jsonStr).map((u) => this.resolveUrl(u));
                return { images };
            } finally {
                doc.dispose();
            }
        },

        onImageLoad: (url, comicId, epId) => {
            return {
                headers: {
                    ...this.headers,
                    "Referer": epId ? this.resolveUrl(epId) : `${this.baseUrl}/`,
                },
            };
        },

        onThumbnailLoad: (url) => {
            return { headers: this.headers };
        },

        link: {
            domains: ["www.manben.com", "manben.com"],
            linkToId: (url) => {
                const m = String(url).match(/^https?:\/\/[^/]+(\/m[^?#]+)/i);
                return m ? m[1] : null;
            },
        },
    }
}
