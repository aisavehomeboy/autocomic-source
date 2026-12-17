/** @type {import('./_venera_.js')} */
class RumanhuaUnoriginal extends ComicSource {
    name = "如漫画 (unoriginal)"

    key = "rumanhuaunoriginal"

    version = "1.0.0"

    minAppVersion = "1.6.0"

    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/rumanhuaunoriginal.js"

    baseUrl = "https://m.rumanhua.org"

    static PARAMS_KEY = "9S8$vJnU2ANeSRoF"
    static SOURCE_IMAGE_HOST = "https://img1.baipiaoguai.org"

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

    stripPkcs7Padding(buf) {
        const bytes = new Uint8Array(buf);
        if (bytes.length === 0) return bytes.buffer;
        const pad = bytes[bytes.length - 1];
        if (pad >= 1 && pad <= 16 && pad <= bytes.length) {
            let valid = true;
            for (let i = bytes.length - pad; i < bytes.length; i++) {
                if (bytes[i] !== pad) {
                    valid = false;
                    break;
                }
            }
            if (valid) {
                return bytes.slice(0, bytes.length - pad).buffer;
            }
        }
        return bytes.buffer;
    }

    decryptParams(html) {
        const m = html.match(/params\s*=\s*'([^']+)'/);
        if (!m) {
            throw "未找到加密章节参数";
        }
        const bytes = new Uint8Array(Convert.decodeBase64(m[1]));
        if (bytes.length <= 16) {
            throw "加密章节数据长度不足";
        }
        const iv = bytes.slice(0, 16).buffer;
        const ct = bytes.slice(16).buffer;
        const key = Convert.encodeUtf8(RumanhuaUnoriginal.PARAMS_KEY);
        const dec = Convert.decryptAesCbc(ct, key, iv);
        if (!dec) {
            throw "章节数据 AES-CBC 解密失败";
        }
        const unpadded = this.stripPkcs7Padding(dec);
        return JSON.parse(Convert.decodeUtf8(unpadded));
    }

    async fetchHtml(url) {
        const res = await Network.get(url, this.headers);
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`;
        }
        return new HtmlDocument(res.body);
    }

    parseList(doc, page) {
        const comics = [];
        for (const item of doc.querySelectorAll("ul.rankList > li")) {
            const a = item.querySelector("a");
            const titleEl = item.querySelector(".title");
            if (!a || !titleEl) continue;
            const bottomEl = item.querySelector(".bottom");
            const img = item.querySelector("img");
            comics.push(new Comic({
                id: this.extractPath(a.attributes["href"]),
                title: titleEl.text.trim(),
                subTitle: bottomEl ? bottomEl.text.trim() : "",
                cover: img ? this.resolveUrl(img.attributes["src"]) : "",
            }));
        }
        const hasNext = Boolean(doc.querySelector(`a[href$="/page/${page + 1}"]`));
        return {
            comics,
            maxPage: hasNext ? page + 1 : page,
        };
    }

    async getList(path, page) {
        const url = page > 1 ? `${this.baseUrl}/${path}/page/${page}` : `${this.baseUrl}/${path}`;
        const doc = await this.fetchHtml(url);
        try {
            return this.parseList(doc, page);
        } finally {
            doc.dispose();
        }
    }

    explore = [
        {
            title: "排行榜",
            type: "multiPageComicList",
            load: async (page) => {
                return await this.getList("custom/top", page);
            },
        },
        {
            title: "最新更新",
            type: "multiPageComicList",
            load: async (page) => {
                return await this.getList("custom/update", page);
            },
        },
    ]

    static LIST_ITEMS = [
        ["排行榜", "custom/top"],
        ["漫画大全", "category"],
        ["日榜", "custom/day"],
        ["周榜", "custom/week"],
        ["月榜", "custom/month"],
        ["最新更新", "custom/update"],
        ["连载", "custom/serialize"],
        ["完结", "custom/end"],
    ]

    category = {
        title: "如漫画 (unoriginal)",
        parts: [
            {
                name: "榜单分类",
                type: "fixed",
                categories: RumanhuaUnoriginal.LIST_ITEMS.map(([label, path]) => ({
                    label,
                    target: { page: "category", attributes: { category: label, param: path } },
                })),
            },
        ],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            return await this.getList(param || "custom/top", page);
        },
    }

    search = {
        load: async (keyword, options, page) => {
            const q = (keyword || "").trim();
            if (q) {
                const doc = await this.fetchHtml(`${this.baseUrl}/index.php/search?key=${encodeURIComponent(q)}`);
                try {
                    return this.parseList(doc, page);
                } finally {
                    doc.dispose();
                }
            }
            const path = (options && options[0]) || "custom/top";
            return await this.getList(path, page);
        },
        optionList: [
            {
                label: "列表",
                options: RumanhuaUnoriginal.LIST_ITEMS.map(([label, path]) => `${path}-${label}`),
            },
        ],
        enableTagsSuggestions: false,
    }

    comic = {
        loadInfo: async (id) => {
            let path = String(id).startsWith("/") ? id : `/news/${id}`;
            if (path.startsWith("/show")) {
                const showRes = await Network.get(`${this.baseUrl}${path}`, this.headers);
                if (showRes.status === 200) {
                    const params = this.decryptParams(showRes.body);
                    if (params && params.comic_id) {
                        path = `/news/${params.comic_id}`;
                    }
                }
            }
            const url = `${this.baseUrl}${path}`;
            const doc = await this.fetchHtml(url);
            try {
                const info = doc.querySelector(".detailTop .info");
                const titleEl = info ? info.querySelector(".title") : null;
                const title = titleEl ? titleEl.text.trim() : "";

                const coverEl = doc.querySelector(".detailTop img.cover");
                const cover = coverEl ? this.resolveUrl(coverEl.attributes["src"]) : "";

                const fields = {};
                if (info) {
                    for (const p of info.querySelectorAll("p.subtitle")) {
                        const t = p.text;
                        const idx = t.indexOf("：");
                        if (idx !== -1) {
                            fields[t.slice(0, idx).trim()] = t.slice(idx + 1).trim();
                        }
                    }
                }
                const author = fields["作者"] || "";
                const genres = fields["类型"] ? fields["类型"].split(" ").filter(Boolean) : [];
                const descEl = doc.querySelector(".detailContent > p");
                const description = descEl ? descEl.text.trim() : "";

                const chapters = new Map();
                for (const a of doc.querySelectorAll("ul.chapterList a")) {
                    const href = a.attributes["href"];
                    if (href) {
                        chapters.set(this.extractPath(href), a.text.trim());
                    }
                }

                const topSpan = doc.querySelector("#chapter .top span");
                let updateTime;
                if (topSpan) {
                    const t = topSpan.text;
                    const idx = t.indexOf("：");
                    updateTime = idx !== -1 ? t.slice(idx + 1).trim() : t.trim();
                }

                const tags = {};
                if (author) tags["作者"] = [author];
                if (genres.length > 0) tags["类型"] = genres;

                return new ComicDetails({
                    title,
                    subtitle: author || undefined,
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
            const res = await Network.get(this.resolveUrl(epId), this.headers);
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }
            const params = this.decryptParams(res.body);
            const rawImages = Array.isArray(params.images) ? params.images : [];
            const images = rawImages.map((img) => {
                if (String(img).startsWith("/")) {
                    return `${RumanhuaUnoriginal.SOURCE_IMAGE_HOST}${img}`;
                }
                return this.resolveUrl(img);
            });
            return { images };
        },

        onImageLoad: (url, comicId, epId) => {
            return { headers: this.headers };
        },

        onThumbnailLoad: (url) => {
            return { headers: this.headers };
        },

        link: {
            domains: ["m.rumanhua.org", "www.rumanhua.org", "rumanhua.org"],
            linkToId: (url) => {
                const m = String(url).match(/(\/(?:news|show)\/[^?#]+)/i);
                return m ? m[1] : null;
            },
        },
    }
}
