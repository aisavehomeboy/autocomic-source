/** @type {import('./_venera_.js')} */
class Hanman18 extends ComicSource {
    name = "HANMAN18"

    key = "hanman18"

    version = "1.0.0"

    minAppVersion = "1.6.0"

    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/hanman18.js"

    static defaultBaseUrl = "https://hanman18.com"

    get baseUrl() {
        let domain = this.loadSetting("domain");
        if (typeof domain === "string" && domain.trim()) {
            let trimmed = domain.trim().replace(/\/+$/, "");
            if (!/^https?:\/\//i.test(trimmed)) {
                trimmed = "https://" + trimmed;
            }
            return trimmed;
        }
        return Hanman18.defaultBaseUrl;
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

    async fetchHtml(url) {
        const res = await Network.get(url, this.headers);
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`;
        }
        return new HtmlDocument(res.body);
    }

    parseList(doc, page) {
        const items = doc.querySelectorAll("div.story_item");
        const comics = [];
        for (const item of items) {
            const link = item.querySelector("a");
            const titleEl = item.querySelector("div.mg_info > div.mg_name a");
            if (!link || !titleEl) continue;
            const id = this.extractPath(link.attributes["href"]);
            const title = titleEl.text.trim();
            const img = item.querySelector("img");
            const cover = img ? this.resolveUrl(img.attributes["src"] || img.attributes["data-src"]) : "";
            comics.push(new Comic({ id, title, cover }));
        }
        const paginationItems = doc.querySelectorAll(".pagination > li");
        let hasNext = false;
        if (paginationItems.length > 0) {
            const last = paginationItems[paginationItems.length - 1];
            if (!last.classNames || !last.classNames.includes("active")) {
                hasNext = true;
            }
        }
        return {
            comics,
            maxPage: hasNext ? page + 1 : page,
        };
    }

    explore = [
        {
            title: "热门漫画",
            type: "multiPageComicList",
            load: async (page) => {
                const doc = await this.fetchHtml(`${this.baseUrl}/list-manga/${page}?order_by=views`);
                try {
                    return this.parseList(doc, page);
                } finally {
                    doc.dispose();
                }
            },
        },
        {
            title: "最新更新",
            type: "multiPageComicList",
            load: async (page) => {
                const doc = await this.fetchHtml(`${this.baseUrl}/list-manga/${page}`);
                try {
                    return this.parseList(doc, page);
                } finally {
                    doc.dispose();
                }
            },
        },
    ]

    category = {
        title: "HANMAN18",
        parts: [
            {
                name: "榜单",
                type: "fixed",
                categories: [
                    { label: "全部更新", target: { page: "category", attributes: { category: "全部更新", param: "latest" } } },
                    { label: "热门排行", target: { page: "category", attributes: { category: "热门排行", param: "views" } } },
                ],
            },
        ],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            const sort = param === "views" ? "?order_by=views" : "";
            const doc = await this.fetchHtml(`${this.baseUrl}/list-manga/${page}${sort}`);
            try {
                return this.parseList(doc, page);
            } finally {
                doc.dispose();
            }
        },
    }

    search = {
        load: async (keyword, options, page) => {
            const q = (keyword || "").trim();
            const url = `${this.baseUrl}/list-manga/${page}?search=${encodeURIComponent(q)}`;
            const doc = await this.fetchHtml(url);
            try {
                return this.parseList(doc, page);
            } finally {
                doc.dispose();
            }
        },
        enableTagsSuggestions: false,
    }

    comic = {
        loadInfo: async (id) => {
            const url = this.resolveUrl(id);
            const doc = await this.fetchHtml(url);
            try {
                const titleEl = doc.querySelector("div.detail_name > h1");
                const title = titleEl ? titleEl.text.trim() : "";

                const coverEl = doc.querySelector("div.detail_avatar > img");
                const cover = coverEl ? this.resolveUrl(coverEl.attributes["src"] || coverEl.attributes["data-src"]) : "";

                const descParts = doc.querySelectorAll("div.detail_reviewContent")
                    .map((el) => el.text.trim())
                    .filter(Boolean);

                const infoEl = doc.querySelector("div.detail_listInfo");
                let statusText = "";
                let altName = "";
                const authors = [];
                const artists = [];
                const genres = [];

                if (infoEl) {
                    const items = infoEl.querySelectorAll("div.item");
                    for (const item of items) {
                        const labelEl = item.querySelector("div.info_label");
                        const valEl = item.querySelector("div.info_value");
                        const label = labelEl ? labelEl.text.trim() : "";
                        const val = valEl ? valEl.text.trim() : "";
                        const lowLabel = label.toLowerCase();
                        if (label.includes("Status")) {
                            statusText = val;
                        } else if (label.includes("Other name")) {
                            if (val && val !== "Updating") {
                                altName = val;
                            }
                        } else if (lowLabel.includes("author") || lowLabel.includes("autor")) {
                            if (val && val !== "Updating") authors.push(val);
                        } else if (lowLabel.includes("artist")) {
                            if (val && val !== "Updating") artists.push(val);
                        }
                    }
                    const genreLinks = infoEl.querySelectorAll("div.info_value > a");
                    for (const a of genreLinks) {
                        const href = a.attributes["href"] || "";
                        if (href.includes("/manga-list/")) {
                            const g = a.text.trim();
                            if (g) genres.push(g);
                        }
                    }
                }

                if (altName) {
                    descParts.push(`Alternative Names:\n${altName}`);
                }
                const description = descParts.join("\n\n");

                const chapterPairs = [];
                const chapItems = doc.querySelectorAll("div.chapter_box .item");
                for (const item of chapItems) {
                    const a = item.querySelector("a");
                    if (!a) continue;
                    const href = a.attributes["href"];
                    if (!href) continue;
                    chapterPairs.push([this.extractPath(href), a.text.trim()]);
                }
                chapterPairs.reverse();
                const chapters = new Map(chapterPairs);

                const tags = {};
                if (authors.length > 0) tags["作者"] = authors;
                if (artists.length > 0) tags["画师"] = artists;
                if (statusText) tags["状态"] = [statusText];
                if (genres.length > 0) tags["标签"] = genres;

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
                doc.dispose();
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
                    if (data.includes("slides_p_path")) {
                        targetScript = data;
                        break;
                    }
                }
                if (!targetScript) {
                    throw "Unable to find script with image data";
                }
                const startBracket = targetScript.indexOf("[");
                if (startBracket === -1) {
                    throw "Unable to parse slides_p_path";
                }
                let endBracket = targetScript.indexOf(",]", startBracket);
                if (endBracket === -1) {
                    endBracket = targetScript.indexOf("]", startBracket);
                }
                if (endBracket === -1) {
                    throw "Unable to parse slides_p_path end";
                }
                const rawList = targetScript.slice(startBracket + 1, endBracket);
                const encodedImages = rawList.replace(/"/g, "").split(",").map((s) => s.trim()).filter(Boolean);
                const images = encodedImages.map((encoded) => {
                    const decoded = Convert.decodeUtf8(Convert.decodeBase64(encoded));
                    return this.resolveUrl(decoded);
                });
                return { images };
            } finally {
                doc.dispose();
            }
        },

        onImageLoad: (url, comicId, epId) => {
            return {
                headers: this.headers,
            };
        },

        onThumbnailLoad: (url) => {
            return {
                headers: this.headers,
            };
        },

        link: {
            domains: ["hanman18.com"],
            linkToId: (url) => {
                const m = String(url).match(/^https?:\/\/[^/]+(\/manhwa\/[^?#]+)/i);
                return m ? m[1] : null;
            },
        },
    }

    settings = {
        domain: {
            title: "站点域名",
            type: "input",
            default: Hanman18.defaultBaseUrl,
        },
    }
}
