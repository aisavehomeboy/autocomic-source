/** @type {import('./_venera_.js')} */
class HComic extends ComicSource {
    name = "H-Comic"

    key = "hcomic"

    version = "1.0.1"

    minAppVersion = "1.6.0"

    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/hcomic.js"

    baseUrl = "https://h-comic.com"
    imgBaseUrl = "https://h-comic.link/api"

    init() {}

    get headers() {
        return {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
            "Referer": this.baseUrl + "/"
        };
    }

    async getText(url) {
        const res = await Network.get(url, this.headers);
        if (res.status !== 200) throw `Invalid status: ${res.status}`;
        return String(res.body || "");
    }

    async getJson(url) {
        const body = await this.getText(url);
        return JSON.parse(body);
    }

    decodeSvelteManga(data, structIdx) {
        const struct = data[structIdx];
        if (!struct || typeof struct !== "object") return null;

        const id = data[struct.id];
        const mediaId = data[struct.media_id];
        const source = data[struct.comic_source];
        const titleObj = data[struct.title] || {};
        const title = {
            japanese: data[titleObj.japanese] || "",
            english: data[titleObj.english] || "",
            pretty: data[titleObj.pretty] || "",
            display: data[titleObj.display] || "",
        };

        const tagIdxs = Array.isArray(data[struct.tags]) ? data[struct.tags] : [];
        const tags = [];
        for (const tagIdx of tagIdxs) {
            const t = data[tagIdx];
            if (!t) continue;
            const name = data[t.name] || "";
            const nameZh = t.name_zh != null ? (data[t.name_zh] || name) : name;
            tags.push({
                id: data[t.id],
                type: data[t.type] || "",
                name: name,
                name_zh: nameZh,
            });
        }

        const numPages = struct.num_pages != null ? Number(data[struct.num_pages] || 0) : 0;
        const uploadDate = struct.upload_date != null ? Number(data[struct.upload_date] || 0) : 0;
        const thumbnail = struct.thumbnail != null ? data[struct.thumbnail] : "";

        return {
            id,
            media_id: mediaId,
            comic_source: source,
            title,
            tags,
            num_pages: numPages,
            upload_date: uploadDate,
            thumbnail: thumbnail || (source && mediaId ? `${this.imgBaseUrl}/${source}/${mediaId}` : ""),
        };
    }

    decodeSvelteList(root, page) {
        const data = root && root.nodes && root.nodes[1] && root.nodes[1].data;
        if (!Array.isArray(data) || !data[0]) return { comics: [], maxPage: page };
        const indexes = data[0];
        const comicIndexes = Array.isArray(data[indexes.comics]) ? data[indexes.comics] : [];
        const comics = comicIndexes
            .map((idx) => this.decodeSvelteManga(data, idx))
            .filter(Boolean)
            .map((c) => this.parseComic(c));

        let maxPage = page;
        if (indexes.pages != null && data[indexes.pages] && data[indexes.pages].pages != null) {
            const total = Number(data[data[indexes.pages].pages]);
            if (!isNaN(total) && total > 0) maxPage = total;
        }
        return { comics, maxPage };
    }

    decodeSvelteDetail(root) {
        const data = root && root.nodes && root.nodes[1] && root.nodes[1].data;
        if (!Array.isArray(data)) return null;
        const idx = data[0] && data[0].comic != null ? data[0].comic : 1;
        return this.decodeSvelteManga(data, idx);
    }

    extractDataFallback(html) {
        const match = /data:\s*\[null,\s*(\{[\s\S]*?\})\s*\]\s*,\s*form:/.exec(html);
        if (!match) return null;
        try {
            const fixedJsonStr = match[1].replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":');
            const json = JSON.parse(fixedJsonStr);
            return json.data || null;
        } catch (_) {
            return null;
        }
    }

    extractMaxPage(html) {
        const match = /name="page"[^>]*max="(\d+)"/.exec(html);
        return match ? parseInt(match[1], 10) : 1;
    }

    parseComic(c) {
        const title = c.title.display || c.title.pretty || c.title.japanese || "";
        const tags = Array.isArray(c.tags) ? c.tags.map((t) => t.name_zh || t.name).filter(Boolean) : [];
        let updateTime = null;
        if (c.upload_date) {
            const date = new Date(c.upload_date * 1000).toISOString().split("T")[0];
            tags.push(date);
            updateTime = date;
        }
        const cover = c.thumbnail || (c.comic_source && c.media_id ? `${this.imgBaseUrl}/${c.comic_source}/${c.media_id}` : "");
        return new Comic({
            id: `${c.id}|${title}`,
            title: title,
            subTitle: c.title.english || "",
            cover: cover,
            tags: tags,
            description: c.num_pages ? `共 ${c.num_pages} 页` : "",
            updateTime: updateTime
        });
    }

    explore = [
        {
            title: "h-comic",
            type: "multiPartPage",
            load: async () => {
                try {
                    const root = await this.getJson(`${this.baseUrl}/random/__data.json`);
                    const { comics } = this.decodeSvelteList(root, 1);
                    if (comics.length > 0) {
                        return [{ title: "随机漫画", comics }];
                    }
                } catch (_) {}

                const html = await this.getText(this.baseUrl);
                const data = this.extractDataFallback(html);
                if (!data || !data.comics) return [];
                return [{ title: "随机漫画", comics: data.comics.map((c) => this.parseComic(c)) }];
            }
        }
    ]

    category = {
        title: "H-Comic",
        parts: [
            {
                name: "热门TAG",
                type: "fixed",
                categories: [
                    { label: "全部", target: { page: "category", attributes: { category: "全部", param: "" } } },
                    { label: "全彩", target: { page: "category", attributes: { category: "全彩", param: "full color" } } },
                    { label: "巨乳", target: { page: "category", attributes: { category: "巨乳", param: "big breasts" } } },
                    { label: "黑絲 / 白襪", target: { page: "category", attributes: { category: "黑絲 / 白襪", param: "stockings" } } },
                    { label: "NTR", target: { page: "category", attributes: { category: "NTR", param: "netorare" } } },
                    { label: "足交 / 腳交", target: { page: "category", attributes: { category: "足交 / 腳交", param: "footjob" } } },
                    { label: "女學生", target: { page: "category", attributes: { category: "女學生", param: "schoolgirl uniform" } } },
                    { label: "眼鏡控", target: { page: "category", attributes: { category: "眼鏡控", param: "glasses" } } },
                    { label: "口交", target: { page: "category", attributes: { category: "口交", param: "blowjob" } } },
                    { label: "正太控", target: { page: "category", attributes: { category: "正太控", param: "shotacon" } } },
                    { label: "亂倫", target: { page: "category", attributes: { category: "亂倫", param: "incest" } } },
                    { label: "熟女 / 人妻", target: { page: "category", attributes: { category: "熟女 / 人妻", param: "milf" } } },
                    { label: "同志 BL", target: { page: "category", attributes: { category: "同志 BL", param: "yaoi" } } },
                    { label: "黑肉", target: { page: "category", attributes: { category: "黑肉", param: "dark skin" } } },
                    { label: "泳裝", target: { page: "category", attributes: { category: "泳裝", param: "swimsuit" } } },
                    { label: "手淫", target: { page: "category", attributes: { category: "手淫", param: "masturbation" } } },
                    { label: "肌肉", target: { page: "category", attributes: { category: "肌肉", param: "muscle" } } },
                    { label: "姐姐 / 妹妹", target: { page: "category", attributes: { category: "姐姐 / 妹妹", param: "sister" } } },
                    { label: "捆綁", target: { page: "category", attributes: { category: "捆綁", param: "bondage" } } },
                    { label: "調教", target: { page: "category", attributes: { category: "調教", param: "femdom" } } },
                    { label: "催眠", target: { page: "category", attributes: { category: "催眠", param: "mind control" } } },
                    { label: "露出", target: { page: "category", attributes: { category: "露出", param: "exhibitionism" } } },
                    { label: "群交", target: { page: "category", attributes: { category: "群交", param: "group" } } },
                    { label: "肛交", target: { page: "category", attributes: { category: "肛交", param: "anal" } } },
                    { label: "獸交", target: { page: "category", attributes: { category: "獸交", param: "bestiality" } } }
                ]
            }
        ],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            const currentPage = Number(page || 1);
            const sort = options && options[0] ? options[0] : "latest";
            const prefix = sort === "random" ? "/random" : "";
            const tagQuery = param ? encodeURIComponent(param) : "";

            try {
                const jsonUrl = `${this.baseUrl}${prefix}/__data.json?tag=${tagQuery}&q=&page=${currentPage}`;
                const root = await this.getJson(jsonUrl);
                const result = this.decodeSvelteList(root, currentPage);
                return {
                    comics: result.comics,
                    maxPage: sort === "random" ? currentPage + 1 : result.maxPage
                };
            } catch (_) {
                const html = await this.getText(`${this.baseUrl}${prefix || "/"}?page=${currentPage}&q=&tag=${tagQuery}`);
                const data = this.extractDataFallback(html);
                if (!data || !data.comics) return { comics: [], maxPage: currentPage };
                return {
                    comics: data.comics.map((c) => this.parseComic(c)),
                    maxPage: sort === "random" ? currentPage + 1 : this.extractMaxPage(html)
                };
            }
        },
        optionList: [
            {
                options: [
                    "latest-最近更新",
                    "random-随机刷新"
                ]
            }
        ],
    }

    search = {
        load: async (keyword, options, page) => {
            const currentPage = Number(page || 1);
            const sort = options && options[0] ? options[0] : "latest";
            const prefix = sort === "random" ? "/random" : "";
            const q = encodeURIComponent(keyword || "");

            try {
                const jsonUrl = `${this.baseUrl}${prefix}/__data.json?tag=&q=${q}&page=${currentPage}`;
                const root = await this.getJson(jsonUrl);
                const result = this.decodeSvelteList(root, currentPage);
                return {
                    comics: result.comics,
                    maxPage: sort === "random" ? currentPage + 1 : result.maxPage
                };
            } catch (_) {
                const html = await this.getText(`${this.baseUrl}${prefix || "/"}?q=${q}&tag=&page=${currentPage}`);
                const data = this.extractDataFallback(html);
                if (!data || !data.comics) return { comics: [], maxPage: currentPage };
                return {
                    comics: data.comics.map((c) => this.parseComic(c)),
                    maxPage: sort === "random" ? currentPage + 1 : this.extractMaxPage(html)
                };
            }
        },
        optionList: [
            {
                options: [
                    "latest-最近更新",
                    "random-随机排序"
                ]
            }
        ],
        enableTagsSuggestions: false,
    }

    comic = {
        onThumbnailLoad: () => ({ headers: this.headers }),
        onImageLoad: () => ({ headers: this.headers }),
        loadInfo: async (id) => {
            let realId = String(id || "");
            let titleTemp = "view";
            if (realId.includes("|")) {
                const parts = realId.split("|");
                realId = parts[0];
                titleTemp = parts.slice(1).join("|");
            }

            let c = null;
            try {
                const root = await this.getJson(`${this.baseUrl}/comics/${encodeURIComponent(titleTemp)}/1/__data.json`);
                c = this.decodeSvelteDetail(root);
            } catch (_) {}

            if (!c) {
                const html = await this.getText(`${this.baseUrl}/comics/${encodeURIComponent(titleTemp)}/1?id=${encodeURIComponent(realId)}`);
                const data = this.extractDataFallback(html);
                c = data && data.comic ? data.comic : null;
            }

            if (!c) throw "Failed to load comic info";

            const title = c.title.display || c.title.pretty || c.title.japanese || titleTemp;
            const subTitle = c.title.english || "";
            const cover = c.thumbnail || (c.comic_source && c.media_id ? `${this.imgBaseUrl}/${c.comic_source}/${c.media_id}` : "");

            const tags = {};
            const allTags = Array.isArray(c.tags) ? c.tags : [];
            const artists = allTags.filter((t) => t.type === "artist").map((t) => t.name_zh || t.name).filter(Boolean);
            const normalTags = allTags.filter((t) => t.type === "tag").map((t) => t.name_zh || t.name).filter(Boolean);
            const categories = allTags.filter((t) => t.type === "category").map((t) => t.name_zh || t.name).filter(Boolean);
            if (artists.length > 0) tags["作者"] = artists;
            if (categories.length > 0) tags["分类"] = categories;
            if (normalTags.length > 0) {
                tags["标签"] = normalTags;
            } else if (allTags.length > 0) {
                tags["标签"] = allTags.map((t) => t.name_zh || t.name).filter(Boolean);
            }

            let updateTime = null;
            if (c.upload_date) {
                const date = new Date(c.upload_date * 1000).toISOString().split("T")[0];
                tags["日期"] = [date];
                updateTime = date;
            }

            const extraLines = [];
            const addGroupLine = (type, prefix) => {
                const vals = allTags.filter((t) => t.type === type).map((t) => t.name_zh || t.name).filter(Boolean);
                if (vals.length > 0) extraLines.push(`${prefix}：${vals.join("、")}`);
            };
            addGroupLine("parody", "原著");
            addGroupLine("character", "角色");
            addGroupLine("group", "製作組");
            if (c.num_pages) extraLines.push(`页数：${c.num_pages}`);
            if (c.title.japanese) extraLines.push(c.title.japanese);
            const description = extraLines.join("\n");

            const chapterId = `${c.comic_source}|${c.media_id}|${c.num_pages}`;
            const chapters = new Map();
            const group = new Map();
            group.set(chapterId, "全一话");
            chapters.set("章节", group);

            return new ComicDetails({
                title: title,
                subTitle: subTitle,
                cover: cover,
                description: description,
                tags: tags,
                chapters: chapters,
                updateTime: updateTime,
                url: `${this.baseUrl}/comics/${encodeURIComponent(title)}/1`,
            });
        },
        loadEp: async (comicId, epId) => {
            const parts = String(epId || "").split("|");
            const source = parts[0];
            const mediaId = parts[1];
            const numPages = parseInt(parts[2], 10);

            const images = [];
            for (let i = 1; i <= numPages; i++) {
                images.push(`${this.imgBaseUrl}/${source}/${mediaId}/pages/${i}`);
            }

            return { images };
        },
        onClickTag: (namespace, tag) => {
            return {
                page: "category",
                attributes: {
                    category: tag,
                    param: tag
                }
            };
        },
        link: {
            domains: ["h-comic.com"],
            linkToId: (url) => {
                const idMatch = /id=(\d+)/.exec(String(url || ""));
                const titleMatch = /\/comics\/([^/]+)/.exec(String(url || ""));
                if (idMatch) {
                    const id = idMatch[1];
                    const title = titleMatch ? decodeURIComponent(titleMatch[1]) : "view";
                    return `${id}|${title}`;
                }
                return null;
            }
        },
        enableTagsTranslate: false,
    }
}
