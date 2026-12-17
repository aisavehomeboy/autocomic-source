/** @type {import('./_venera_.js')} */
class Mikagogo extends ComicSource {
    name = "米卡插画"

    key = "mikagogo"

    version = "1.0.0"

    minAppVersion = "1.6.0"

    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/mikagogo.js"

    baseUrl = "https://mikagogo.com"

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

    extractId(href) {
        if (!href) return "";
        const m = String(href).trim().match(/^https?:\/\/[^/]+\/([^/?#]+)/i);
        if (m) return m[1];
        const parts = String(href).trim().replace(/^\/+/, "").split("/");
        return parts[0] || "";
    }

    async fetchHtml(url) {
        const res = await Network.get(url, this.headers);
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`;
        }
        return new HtmlDocument(res.body);
    }

    parsePostMangas(doc) {
        const comics = [];
        for (const item of doc.querySelectorAll(".kzpost-data")) {
            const titEl = item.querySelector(".posr-tit");
            const title = titEl ? titEl.text.trim() : "";
            if (!title) continue;
            const linkEl = item.querySelector("a");
            if (!linkEl) continue;
            const id = this.extractId(linkEl.attributes["href"]);
            if (!id) continue;
            const img = item.querySelector("img.cardImage");
            const cover = img ? this.resolveUrl(img.attributes["data-original"] || img.attributes["src"]) : "";
            comics.push(new Comic({ id, title, cover }));
        }
        return comics;
    }

    async getPostList(page, category, orderBy) {
        const body = [
            "action=postlist_newajax",
            "type=sxpost",
            `cat=${encodeURIComponent(category)}`,
            "term=category",
            `paged=${encodeURIComponent(String(page))}`,
            `orderby=${encodeURIComponent(orderBy)}`,
        ].join("&");
        const res = await Network.post(
            `${this.baseUrl}/wp-admin/admin-ajax.php`,
            {
                ...this.headers,
                "X-Requested-With": "XMLHttpRequest",
                "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            },
            body
        );
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`;
        }
        const json = JSON.parse(res.body);
        const list = json.data || {};
        let comics = [];
        if (list.html) {
            const doc = new HtmlDocument(list.html);
            try {
                comics = this.parsePostMangas(doc);
            } finally {
                doc.dispose();
            }
        }
        const hasNext = list.starus === 1;
        return {
            comics,
            maxPage: hasNext ? page + 1 : page,
        };
    }

    explore = [
        {
            title: "热门浏览",
            type: "multiPageComicList",
            load: async (page) => {
                return await this.getPostList(page, "0", "views");
            },
        },
        {
            title: "最新发布",
            type: "multiPageComicList",
            load: async (page) => {
                return await this.getPostList(page, "0", "date");
            },
        },
    ]

    static CATEGORIES = [
        ["全部", "0"],
        ["插画精选", "7"],
        ["P站画师", "3"],
        ["P站美图", "2"],
        ["图集画册", "8"],
        ["动漫壁纸", "5"],
        ["电脑壁纸", "6"],
        ["插画", "4"],
        ["COSPLAY", "12"],
        ["动漫快讯", "9"],
        ["动漫下载", "617"],
        ["周边", "387"],
        ["未分类", "1"],
    ]

    category = {
        title: "米卡插画",
        parts: [
            {
                name: "分类",
                type: "fixed",
                categories: Mikagogo.CATEGORIES.map(([label, cat]) => ({
                    label,
                    target: { page: "category", attributes: { category: label, param: cat } },
                })),
            },
        ],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            const orderBy = (options && options[0]) || "date";
            return await this.getPostList(page, param || "0", orderBy);
        },
        optionList: [
            {
                label: "排序",
                options: [
                    "date-发布时间",
                    "comment_count-评论最多",
                    "views-浏览数量",
                    "zan-点赞最多",
                ],
            },
        ],
    }

    search = {
        load: async (keyword, options, page) => {
            const category = (options && options[0]) || "0";
            const sort = (options && options[1]) || "date";
            const q = (keyword || "").trim();
            if (!q) {
                return await this.getPostList(page, category, sort);
            }
            let url = this.baseUrl;
            if (page > 1) url += `/page/${page}`;
            url += `?s=${encodeURIComponent(q)}`;
            if (category !== "0") url += `&cat=${encodeURIComponent(category)}`;
            const doc = await this.fetchHtml(url);
            try {
                const comics = this.parsePostMangas(doc);
                const hasNext = Boolean(doc.querySelector("a.next.page-numbers"));
                return {
                    comics,
                    maxPage: hasNext ? page + 1 : page,
                };
            } finally {
                doc.dispose();
            }
        },
        optionList: [
            {
                label: "分类",
                options: Mikagogo.CATEGORIES.map(([label, cat]) => `${cat}-${label}`),
            },
            {
                label: "排序",
                options: [
                    "date-发布时间",
                    "comment_count-评论最多",
                    "views-浏览数量",
                    "zan-点赞最多",
                ],
            },
        ],
        enableTagsSuggestions: false,
    }

    comic = {
        loadInfo: async (id) => {
            const url = `${this.baseUrl}/${id}`;
            const doc = await this.fetchHtml(url);
            try {
                const titleEl = doc.querySelector(".kz-single-data h1");
                const title = titleEl ? titleEl.text.trim() : "";

                const tagSet = new Set();
                for (const a of doc.querySelectorAll(".kz-post_tags_list a")) {
                    const t = a.text.trim();
                    if (t) tagSet.add(t);
                }

                const content = doc.querySelector("#content .content_left");
                let cover = "";
                const descLines = [];
                if (content) {
                    const firstImg = content.querySelector("img");
                    if (firstImg) {
                        cover = this.resolveUrl(firstImg.attributes["src"]);
                    }
                    const skipClasses = new Set([
                        "horizontal-image-gallery",
                        "page_imges",
                        "guest_down",
                        "kz-dtpost-div",
                    ]);
                    for (const child of content.children) {
                        const cls = child.classNames || [];
                        if (cls.some((c) => skipClasses.has(c))) continue;
                        if (child.localName === "h2" && cls.includes("kj")) break;
                        const t = child.text.trim();
                        if (t) descLines.push(t);
                    }
                }

                let updateTime;
                for (const span of doc.querySelectorAll(".kz-post-meta > span")) {
                    const t = span.text.trim();
                    if (/^\d{4}-/.test(t)) {
                        updateTime = t;
                        break;
                    }
                }

                const chapters = new Map([[String(id), "Gallery"]]);
                const tags = {};
                if (tagSet.size > 0) tags["标签"] = Array.from(tagSet);
                tags["状态"] = ["已完结"];

                return new ComicDetails({
                    title,
                    cover,
                    description: descLines.join("\n\n"),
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
            const baseChapterUrl = `${this.baseUrl}/${epId}`;
            const firstDoc = await this.fetchHtml(baseChapterUrl);
            try {
                let lastPage = 1;
                for (const a of firstDoc.querySelectorAll(".page_imges a.page-numbers")) {
                    const n = parseInt(a.text.trim(), 10);
                    if (Number.isFinite(n) && n > lastPage) {
                        lastPage = n;
                    }
                }
                const otherDocs = [];
                if (lastPage > 1) {
                    const fetches = [];
                    for (let p = 2; p <= lastPage; p++) {
                        fetches.push(this.fetchHtml(`${baseChapterUrl}/${p}`));
                    }
                    const loaded = await Promise.all(fetches);
                    for (const d of loaded) otherDocs.push(d);
                }
                try {
                    const images = [];
                    const allDocs = [firstDoc, ...otherDocs];
                    for (const doc of allDocs) {
                        for (const img of doc.querySelectorAll("#content .content_left img")) {
                            const src = this.resolveUrl(img.attributes["src"]);
                            if (src) images.push(src);
                        }
                    }
                    return { images };
                } finally {
                    for (const d of otherDocs) {
                        d.dispose();
                    }
                }
            } finally {
                firstDoc.dispose();
            }
        },

        onImageLoad: (url, comicId, epId) => {
            return { headers: this.headers };
        },

        onThumbnailLoad: (url) => {
            return { headers: this.headers };
        },

        link: {
            domains: ["mikagogo.com", "www.mikagogo.com"],
            linkToId: (url) => {
                const m = String(url).match(/^https?:\/\/[^/]+\/(\d+)/i);
                return m ? m[1] : null;
            },
        },
    }
}
