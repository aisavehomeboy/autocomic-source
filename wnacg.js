/** @type {import('./_venera_.js')} */
class Wnacg extends ComicSource {
    // name of the source
    name = "紳士漫畫"

    // unique id of the source
    key = "wnacg"

    version = "1.1.0"

    minAppVersion = "1.0.0"

    // update url
    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/wnacg.js"

    // domains fetched from the official domain list page
    static domains = []

    // used when the custom domain is empty or the selected line is gone
    static defaultDomain = "www.wnacg.com"

    // official domain index page (already redirects to the current publish page)
    static domainIndexUrl = "https://wnacglink.com/"

    // default CORS relay used by the Web build, see `webRelay` setting
    static defaultRelay = "https://proxy.corsfix.com/?"

    // relays tried when the configured one fails
    static fallbackRelays = [
        "https://proxy.corsfix.com/?",
        "https://api.allorigins.win/raw?url=",
    ]

    static domainFilter = [
        "wnacg.",
        "wncomic.",
        "wncomics.",
        "wngallery.",
        "wnmanga.",
        "cloudwn.",
        "pagewn.",
    ]

    get isWeb() {
        try {
            return APP.platform === "web"
        } catch (e) {
            return false
        }
    }

    /** domain list refreshed from the publish page, kept across runtimes */
    knownDomains() {
        if (Wnacg.domains.length > 0) return Wnacg.domains
        try {
            const saved = this.loadData("domains")
            if (Array.isArray(saved) && saved.length > 0) {
                Wnacg.domains = saved.map((item) => String(item)).filter((item) => item !== "")
            }
        } catch (e) {
            // no saved list yet
        }
        return Wnacg.domains
    }

    get baseUrl() {
        let selection = 0
        try {
            selection = this.loadSetting("domainSelection")
        } catch (e) {
            selection = 0
        }
        if (selection === undefined || selection === null) selection = 0
        selection = parseInt(selection)

        if (selection === 0) {
            // 选择自定义域名
            let domain0 = null
            try {
                domain0 = this.loadSetting("domain0")
            } catch (e) {
                domain0 = null
            }
            const custom = domain0 === null || domain0 === undefined ? "" : String(domain0).trim()
            return `https://${custom === "" ? Wnacg.defaultDomain : custom}`
        }

        // 选择获取的域名 (Domain 1-N)
        const index = selection - 1
        const domains = this.knownDomains()
        if (index >= domains.length) {
            log("warning", "Wnacg", `Selected domain #${selection} is unavailable, using ${Wnacg.defaultDomain}`)
            return `https://${Wnacg.defaultDomain}`
        }
        return `https://${domains[index]}`
    }

    overwriteDomains(domains) {
        if (domains.length === 0) return
        Wnacg.domains = domains
        try {
            this.saveData("domains", domains)
        } catch (e) {
            // keep the in-memory list even when saving fails
        }
    }

    /// the relay prefix configured by the user, empty string means "direct request"
    get webRelay() {
        try {
            const relay = this.loadSetting("webRelay")
            if (relay === undefined || relay === null) return Wnacg.defaultRelay
            return String(relay).trim()
        } catch (e) {
            return Wnacg.defaultRelay
        }
    }

    relayTarget(relay, url) {
        if (!relay) return url
        // relays that take an encoded url, e.g. .../raw?url= or .../proxy?quest=
        if (/[?&](url|quest|target|q)=$/.test(relay)) {
            return relay + encodeURIComponent(url)
        }
        return relay + url
    }

    /**
     * Load a page.
     *
     * Inside a browser the site does not answer CORS requests, so every HTML
     * request is sent through a CORS relay. On native platforms the request is
     * sent directly, exactly as before.
     */
    async get(url) {
        const target = /^https?:\/\//.test(url) ? url : this.baseUrl + url
        if (!this.isWeb) {
            const res = await Network.get(target, {})
            if (res.status !== 200) throw `Invalid Status Code ${res.status}`
            return res
        }

        const relays = []
        const configured = this.webRelay
        if (configured) {
            relays.push(configured)
            for (const relay of Wnacg.fallbackRelays) {
                if (!relays.includes(relay)) relays.push(relay)
            }
        }

        let lastError = null
        for (const relay of relays) {
            try {
                const res = await Network.get(this.relayTarget(relay, target), {})
                if (res.status >= 200 && res.status < 400 && res.body && res.body.length > 32) {
                    return { status: res.status, headers: res.headers || {}, body: res.body }
                }
                lastError = `HTTP ${res.status}`
            } catch (e) {
                lastError = String(e)
            }
        }
        if (relays.length === 0) {
            const res = await Network.get(target, {})
            if (res.status !== 200) throw `Invalid Status Code ${res.status}`
            return res
        }
        throw `Failed to load ${target} (Web): ${lastError || "network error"}`
    }

    /**
     * Resolve a possibly protocol relative image url, e.g.
     * "//t4.qy0.ru/x.jpg", "////t4.qy0.ru/x.jpg" or "https://t4.qy0.ru/x.jpg".
     */
    resolveImage(src) {
        if (!src) return src
        const value = String(src).trim()
        if (value === "") return value
        if (value.startsWith("data:") || value.startsWith("blob:")) return value
        return "https://" + value.replace(/^(?:https?:)?\/+/, "")
    }

    comicIdFromLink(link) {
        const match = /-aid-([0-9]+)/.exec(String(link || ""))
        return match ? match[1] : null
    }

    parseComic(element) {
        let linkElement = element.querySelector("div.pic_box > a")
        if (!linkElement) linkElement = element.querySelector('a[href*="photos-index-aid-"]')
        const link = linkElement ? linkElement.attributes["href"] : ""
        const id = this.comicIdFromLink(link)
        if (!id) throw "Invalid comic item"

        const imageElement = element.querySelector("div.pic_box > a > img")
            || element.querySelector("div.pic_box img")
        const cover = imageElement
            ? this.resolveImage(imageElement.attributes["data-original"] || imageElement.attributes["src"])
            : ""

        let titleElement = element.querySelector("div.info > div.title > a")
        if (!titleElement) titleElement = element.querySelector("div.info div.title")
        let title = titleElement ? titleElement.text : ""
        if (!title || String(title).trim() === "") {
            title = imageElement ? imageElement.attributes["alt"] : ""
        }
        title = String(title || "").replace(/\s+/g, " ").trim()

        const infoElement = element.querySelector("div.info > div.info_col")
        let info = infoElement ? infoElement.text : ""
        info = String(info || "").replace(/\s+/g, " ").replace(/^[，,、\s]+/, "").trim()

        return new Comic({
            id: id,
            title: title,
            cover: cover,
            description: info,
        })
    }

    /** all comic items of a list page (home / category / search / ranking) */
    parseComics(document, url) {
        const elements = document.querySelectorAll("div.gallary_wrap > ul.cc > li")
        if (elements.length === 0 && document.querySelector("div.gallary_wrap") === null) {
            throw `Unexpected page structure${url ? ` from ${url}` : ""}`
        }
        const comics = []
        for (const element of elements) {
            try {
                comics.push(this.parseComic(element))
            } catch (e) {
                // skip malformed items instead of failing the whole page
            }
        }
        return comics
    }

    /** last page number of a list page, 1 when there is no pagination */
    maxPageFrom(document) {
        let max = 1
        for (const link of document.querySelectorAll("div.f_left.paginator a[href]")) {
            const href = String(link.attributes["href"] || "")
            const match = /-page-([0-9]+)(?:-|\.)/.exec(href)
                || /[?&]p=([0-9]+)/.exec(href)
            if (match) max = Math.max(max, Number(match[1]))
        }
        if (max === 1) {
            const current = document.querySelector("div.f_left.paginator span.thispage")
            if (current) {
                const value = Number(String(current.text || "").trim())
                if (!isNaN(value) && value > 1) max = value
            }
        }
        return max
    }

    /**
     * Build the url of a list page.
     *
     * The app numbers pages from 1, and the site does the same, so page 1 is
     * the plain list url and page N is the `albums-index-page-N` variant.
     * `page <= 1` is treated as the first page so a 0 based caller still works.
     */
    categoryUrl(param, page) {
        const base = String(param || "/albums.html")
        const index = Number(page || 1)
        if (!index || index <= 1) return base
        if (base.includes("albums-index")) {
            return base.replace("albums-index", `albums-index-page-${index}`)
        }
        return `/albums-index-page-${index}.html`
    }

    // [Optional] account related
    account = {
        /**
         * login, return any value to indicate success
         * @param account {string}
         * @param pwd {string}
         * @returns {Promise<any>}
         */
        login: async (account, pwd) => {
            if (this.isWeb) {
                throw "Login is not available on Web: the CORS relay cannot keep cookies"
            }
            const res = await Network.post(
                `${this.baseUrl}/users-check_login.html`,
                {
                    "content-type": "application/x-www-form-urlencoded"
                },
                `login_name=${encodeURIComponent(account)}&login_pass=${encodeURIComponent(pwd)}`
            )
            if (res.status !== 200) {
                throw "Login failed"
            }
            let json = JSON.parse(res.body)
            if (json["html"] && String(json["html"]).includes("登錄成功")) {
                return "ok"
            }
            throw "Login failed"
        },

        /**
         * logout function, clear account related data
         */
        logout: () => {
            Network.deleteCookies(this.baseUrl)
        },

        // {string?} - register url
        registerWebsite: null
    }

    async init() {
        let refreshOnStart = true
        try {
            refreshOnStart = this.loadSetting("refreshDomainsOnStart")
        } catch (e) {
            refreshOnStart = true
        }
        if (refreshOnStart) {
            try {
                await this.refreshDomains(false)
            } catch (e) {
                log("warning", "Wnacg", `Refresh domain list failed: ${e}`)
            }
        }
    }

    /**
     * 刷新域名列表
     * @param showConfirmDialog {boolean}
     */
    async refreshDomains(showConfirmDialog) {
        let title = ""
        let message = ""
        let domains = []

        try {
            const res = await this.get(Wnacg.domainIndexUrl)
            const body = String(res.body || "")
            const seen = new Set()

            const accept = (domain) => {
                if (!domain || !domain.includes(".")) return
                if (domain.includes("wnacglink")) return
                if (!Wnacg.domainFilter.some((prefix) => domain.includes(prefix))) return
                if (seen.has(domain)) return
                seen.add(domain)
                domains.push(domain)
            }

            // the publish page keeps the line list inside a script config
            // (e.g. `{ name: '...', url: 'https://www.wnacg.buzz', ... }`)
            const urlPattern = /https?:\/\/([^\/'"\s,<>]+)/g
            for (const match of Array.from(body.matchAll(urlPattern))) {
                accept(match[1])
            }

            // also support pages that render the lines as plain links
            const document = new HtmlDocument(body)
            try {
                for (const link of document.querySelectorAll("a[href]")) {
                    const href = String(link.attributes["href"] || "")
                    const match = /^https?:\/\/([^\/]+)/.exec(href)
                    if (match) accept(match[1])
                }
            } finally {
                document.dispose()
            }
        } catch (e) {
            log("warning", "Wnacg", `Refresh domain list failed: ${e}`)
        }

        if (domains.length > 0) {
            title = "Update Success"
            message = "Fetched: \n\n"
        } else {
            title = "Update Failed"
            message = "Using Custom: \n\n"
            domains = this.knownDomains()
        }

        for (let i = 0; i < domains.length; i++) {
            message = message + `URL ${i + 1}: ${domains[i]}\n`
        }
        message = message + `\n Total: ${domains.length} URLs\n\n Re-enter page to refresh`

        if (showConfirmDialog) {
            UI.showDialog(
                title,
                message,
                [
                    {
                        text: "Cancel",
                        callback: () => { }
                    },
                    {
                        text: "Apply",
                        callback: () => this.overwriteDomains(domains)
                    }
                ]
            )
        } else {
            this.overwriteDomains(domains)
        }
    }

    // explore page list
    explore = [
        {
            // title of the page, used to identify the page, it should be unique
            title: "紳士漫畫",

            /// multiPartPage or multiPageComicList or mixed
            type: "multiPartPage",

            load: async (page) => {
                const sections = [
                    { title: "最新", param: "/albums.html" },
                    { title: "同人誌", param: "/albums-index-cate-5.html" },
                    { title: "單行本", param: "/albums-index-cate-6.html" },
                ]
                const errors = []
                const results = await Promise.all(sections.map(async (section) => {
                    try {
                        const res = await this.get(section.param)
                        const document = new HtmlDocument(res.body)
                        try {
                            const comics = this.parseComics(document, section.param)
                            return {
                                title: section.title,
                                comics: comics,
                                viewMore: `category:${section.title}@${section.param}`,
                            }
                        } finally {
                            document.dispose()
                        }
                    } catch (e) {
                        log("warning", "Wnacg", `Load explore "${section.title}" failed: ${e}`)
                        errors.push(`${section.title}: ${e}`)
                        return null
                    }
                }))
                const parts = results.filter((part) => part !== null && part !== undefined)
                if (parts.length === 0) throw `Failed to load explore page (${errors.join(" | ")})`
                return parts
            }
        }
    ]

    // categories
    category = {
        /// title of the category page, used to identify the page, it should be unique
        title: "紳士漫畫",
        parts: [
            {
                name: "最新",
                type: "fixed",
                categories: ["最新"],
                itemType: "category",
                categoryParams: ["/albums.html"],
                groupParam: null,
            },
            {
                name: "同人誌",
                type: "fixed",
                categories: ["同人誌", "漢化", "日語", "English", "CG畫集", "3D漫畫", "寫真Cosplay"],
                itemType: "category",
                categoryParams: [
                    "/albums-index-cate-5.html",
                    "/albums-index-cate-1.html",
                    "/albums-index-cate-12.html",
                    "/albums-index-cate-16.html",
                    "/albums-index-cate-2.html",
                    "/albums-index-cate-22.html",
                    "/albums-index-cate-3.html",
                ],
                groupParam: null,
            },
            {
                name: "單行本",
                type: "fixed",
                categories: ["單行本", "漢化", "日語", "English"],
                itemType: "category",
                categoryParams: [
                    "/albums-index-cate-6.html",
                    "/albums-index-cate-9.html",
                    "/albums-index-cate-13.html",
                    "/albums-index-cate-17.html",
                ],
                groupParam: null,
            },
            {
                name: "雜誌短篇",
                type: "fixed",
                categories: ["雜誌短篇", "漢化", "日語", "English"],
                itemType: "category",
                categoryParams: [
                    "/albums-index-cate-7.html",
                    "/albums-index-cate-10.html",
                    "/albums-index-cate-14.html",
                    "/albums-index-cate-18.html",
                ],
                groupParam: null,
            },
            {
                name: "韓漫",
                type: "fixed",
                categories: ["韓漫", "漢化", "生肉"],
                itemType: "category",
                categoryParams: [
                    "/albums-index-cate-19.html",
                    "/albums-index-cate-20.html",
                    "/albums-index-cate-21.html",
                ],
                groupParam: null,
            },
        ],
        // enable ranking page
        enableRankingPage: true,
    }

    /// category comic loading related
    categoryComics = {
        /**
         * load comics of a category
         * @param category {string} - category name
         * @param param {string?} - category param
         * @param options {string[]} - options from optionList
         * @param page {number} - page number, 1 based (page 0 is treated as page 1)
         * @returns {Promise<{comics: Comic[], maxPage: number}>}
         */
        load: async (category, param, options, page) => {
            const url = this.categoryUrl(param, page)
            const res = await this.get(url)
            const document = new HtmlDocument(res.body)
            try {
                const comics = this.parseComics(document, url)
                const maxPage = this.maxPageFrom(document)
                return {
                    comics: comics,
                    maxPage: maxPage,
                }
            } finally {
                document.dispose()
            }
        },
        ranking: {
            options: [
                "day-Day",
                "week-Week",
                "month-Month",
            ],
            load: async (option, page) => {
                const index = Number(page || 1)
                let url = `${this.baseUrl}/albums-favorite_ranking-type-${option}.html`
                if (index > 1) {
                    url = `${this.baseUrl}/albums-favorite_ranking-page-${index}-type-${option}.html`
                }

                const res = await this.get(url)
                const document = new HtmlDocument(res.body)
                try {
                    const comics = this.parseComics(document, url)
                    const maxPage = this.maxPageFrom(document)
                    return {
                        comics: comics,
                        maxPage: maxPage,
                    }
                } finally {
                    document.dispose()
                }
            }
        }
    }

    /// search related
    search = {
        /**
         * load search result
         * @param keyword {string}
         * @param options {string[]} - options from optionList
         * @param page {number} - page number, 1 based (page 0 is treated as page 1)
         * @returns {Promise<{comics: Comic[], maxPage: number}>}
         */
        load: async (keyword, options, page) => {
            const index = Number(page || 1)
            let url = `${this.baseUrl}/search/?q=${encodeURIComponent(keyword)}&f=_all&s=create_time_DESC&syn=yes`
            if (index > 1) {
                url += `&p=${index}`
            }

            const res = await this.get(url)
            const document = new HtmlDocument(res.body)
            try {
                const comics = this.parseComics(document, url)
                const maxPage = this.maxPageFrom(document)
                return {
                    comics: comics,
                    maxPage: maxPage,
                }
            } finally {
                document.dispose()
            }
        },
    }

    // favorite related
    favorites = {
        // whether support multi folders
        multiFolder: true,
        isOldToNewSort: true,
        /**
         * add or delete favorite.
         * throw `Login expired` to indicate login expired, App will automatically re-login and re-add/delete favorite
         * @param comicId {string}
         * @param folderId {string}
         * @param isAdding {boolean} - true for add, false for delete
         * @param favoriteId {string?} - [Comic.favoriteId]
         * @returns {Promise<any>} - return any value to indicate success
         */
        addOrDelFavorite: async (comicId, folderId, isAdding, favoriteId) => {
            if (this.isWeb) throw "Favorites are not available on Web (cookies are required)"
            if (!isAdding) {
                const res = await Network.get(`${this.baseUrl}/users-fav_del-id-${favoriteId}.html?ajax=true&_t=${randomDouble(0, 1)}`, {})
                if (res.status !== 200) {
                    throw "Delete failed"
                }
            } else {
                const res = await Network.post(`${this.baseUrl}/users-save_fav-id-${comicId}.html`, {
                    "content-type": "application/x-www-form-urlencoded"
                }, `favc_id=${folderId}`)
                if (res.status !== 200) {
                    throw "Delete failed"
                }
            }
            return "ok"
        },
        /**
         * load favorite folders.
         * throw `Login expired` to indicate login expired, App will automatically re-login retry.
         * @param comicId {string?}
         * @returns {Promise<{folders: {[p: string]: string}, favorited: string[]}>}
         */
        loadFolders: async (comicId) => {
            if (this.isWeb) throw "Favorites are not available on Web (cookies are required)"
            const res = await Network.get(`${this.baseUrl}/users-addfav-id-210814.html`, {})
            if (res.status !== 200) {
                throw "Load failed"
            }
            const document = new HtmlDocument(res.body)
            const data = {}
            try {
                for (const option of document.querySelectorAll("option")) {
                    const value = option.attributes["value"]
                    if (!value) continue
                    data[value] = String(option.text || "").trim()
                }
            } finally {
                document.dispose()
            }
            return {
                folders: data,
                favorited: []
            }
        },
        /**
         * add a folder
         * @param name {string}
         */
        addFolder: async (name) => {
            if (this.isWeb) throw "Favorites are not available on Web (cookies are required)"
            const res = await Network.post(`${this.baseUrl}/users-favc_save-id.html`, {
                "content-type": "application/x-www-form-urlencoded"
            }, `favc_name=${encodeURIComponent(name)}`)
            if (res.status !== 200) {
                throw "Add failed"
            }
            return "ok"
        },
        /**
         * delete a folder
         * @param folderId {string}
         */
        deleteFolder: async (folderId) => {
            if (this.isWeb) throw "Favorites are not available on Web (cookies are required)"
            const res = await Network.get(`${this.baseUrl}/users-favclass_del-id-${folderId}.html?ajax=true&_t=${randomDouble()}`, {})
            if (res.status !== 200) {
                throw "Delete failed"
            }
            return "ok"
        },
        /**
         * load comics in a folder
         * @param page {number}
         * @param folder {string?} - folder id, null for non-multi-folder
         * @returns {Promise<{comics: Comic[], maxPage: number}>}
         */
        loadComics: async (page, folder) => {
            if (this.isWeb) throw "Favorites are not available on Web (cookies are required)"
            const url = `${this.baseUrl}/users-users_fav-page-${page}-c-${folder}.html.html`
            const res = await Network.get(url, {})
            if (res.status !== 200) {
                throw `Invalid Status Code ${res.status}`
            }
            const document = new HtmlDocument(res.body)
            try {
                const comics = []
                for (const comic of document.querySelectorAll("div.asTB")) {
                    try {
                        let cover = comic.querySelector("div.asTBcell.thumb > div > img")
                        cover = cover ? cover.attributes["src"] : ""
                        const timeElement = comic.querySelector("div.box_cel.u_listcon > p.l_catg > span")
                        const time = timeElement ? String(timeElement.text).replace("創建時間：", "").trim() : ""
                        const titleElement = comic.querySelector("div.box_cel.u_listcon > p.l_title > a")
                        const name = titleElement ? String(titleElement.text).trim() : ""
                        const href = titleElement ? titleElement.attributes["href"] : ""
                        const id = this.comicIdFromLink(href)
                        if (!id) continue
                        const delElement = comic.querySelector("div.box_cel.u_listcon > p.alopt > a")
                        const delUrl = delElement ? String(delElement.attributes["onclick"] || "") : ""
                        const favoriteMatch = /del-id-([0-9]+)/.exec(delUrl)
                        comics.push(new Comic({
                            id: id,
                            title: name,
                            subtitle: time,
                            cover: this.resolveImage(cover),
                            favoriteId: favoriteMatch ? favoriteMatch[1] : null,
                        }))
                    } catch (e) {
                        // ignore malformed favorite item
                    }
                }
                return {
                    comics: comics,
                    maxPage: this.maxPageFrom(document),
                }
            } finally {
                document.dispose()
            }
        }
    }

    /// single comic related
    comic = {
        /**
         * load comic info
         * @param id {string}
         * @returns {Promise<ComicDetails>}
         */
        loadInfo: async (id) => {
            // Force a stable chapter order/layout instead of using the website's saved preference.
            const firstPageUrl = `/photos-index-page-1-aid-${id}.html?order=asc&mode=list`
            const res = await this.get(firstPageUrl)
            let document = new HtmlDocument(res.body)
            let title = ""
            let cover = ""
            let description = ""
            let uploader = ""
            let chapters = null
            const tags = new Map()

            try {
                const titleElement = document.querySelector("div.userwrap > h2")
                title = titleElement ? String(titleElement.text || "").replace(/\s+/g, " ").trim() : ""

                const coverElement = document.querySelector("div.userwrap > div.asTB > div.asTBcell.uwthumb > img")
                cover = coverElement
                    ? this.resolveImage(coverElement.attributes["src"])
                    : ""

                const labelElements = document.querySelectorAll("div.asTBcell.uwconn > label")
                for (const label of labelElements) {
                    const text = String(label.text || "").replace(/\s+/g, " ").trim()
                    const parts = text.split(/[：:]/)
                    if (parts.length < 2) continue
                    const key = parts[0].trim()
                    const value = parts.slice(1).join(":").trim()
                    if (key === "" || value === "") continue
                    tags.set(key, [value])
                }

                const tagElements = document.querySelectorAll("div.asTBcell.uwconn a.tagshow")
                if (tagElements.length > 0) {
                    tags.set("標籤", tagElements.map((element) => String(element.text || "").trim()).filter((text) => text !== ""))
                }

                const descriptionElement = document.querySelector("div.asTBcell.uwconn > p")
                description = descriptionElement ? String(descriptionElement.text || "").trim() : ""
                description = description.replace(/^簡介[：:]\s*/, "").trim()

                const uploaderElement = document.querySelector("div.asTBcell.uwuinfo > a > p")
                uploader = uploaderElement ? String(uploaderElement.text || "").trim() : ""

                // series comics expose a chapter list, single albums do not
                const isSeries = document.querySelector("#sr_pub") !== null
                    || document.querySelectorAll("a[data-chid]").length > 0

                if (isSeries) {
                    chapters = new Map()
                    let page = 1
                    let maxPage = 1
                    while (true) {
                        for (const chapter of document.querySelectorAll("a[data-chid]")) {
                            const chapterId = String(chapter.attributes["data-chid"] || "")
                            if (chapterId === "") continue
                            const chapterTitle = String(chapter.text || "").trim()
                            chapters.set(chapterId, chapterTitle || chapterId)
                        }
                        maxPage = Math.max(maxPage, this.maxPageFrom(document))
                        if (page >= maxPage || page >= 200) break
                        page++
                        document.dispose()
                        document = null
                        const chapterRes = await this.get(`/photos-index-page-${page}-aid-${id}.html?order=asc&mode=list`)
                        document = new HtmlDocument(chapterRes.body)
                    }
                    if (chapters.size === 0) chapters = null
                }
            } finally {
                if (document) document.dispose()
            }

            return new ComicDetails({
                id: id,
                title: title,
                cover: cover,
                chapters: chapters,
                tags: tags,
                description: description,
                uploader: uploader,
                thumbnails: null,
                url: `${this.baseUrl}/photos-index-aid-${id}.html`,
            })
        },
        /**
         * [Optional] load thumbnails of a comic
         * @param id {string}
         * @param next {string | null | undefined} - next page token, null for first page
         * @returns {Promise<{thumbnails: string[], next: string?}>}
         */
        loadThumbnails: async (id, next) => {
            let page = next ? Number(next) : 1
            if (!page || isNaN(page) || page < 1) page = 1
            const res = await this.get(`/photos-index-page-${page}-aid-${id}.html`)
            const document = new HtmlDocument(res.body)
            try {
                // a series shows its chapter list here, thumbnails are not available
                if (document.querySelector("#sr_pub") !== null) {
                    return { thumbnails: [], next: null }
                }
                const thumbnails = []
                for (const image of document.querySelectorAll("div.pic_box.tb > a > img")) {
                    const url = this.resolveImage(image.attributes["src"] || image.attributes["data-original"])
                    if (url) thumbnails.push(url)
                }
                const maxPage = this.maxPageFrom(document)
                return {
                    thumbnails: thumbnails,
                    next: page < maxPage ? String(page + 1) : null
                }
            } finally {
                document.dispose()
            }
        },
        /**
         * load images of a chapter
         * @param comicId {string}
         * @param epId {string?}
         * @returns {Promise<{images: string[]}>}
         */
        loadEp: async (comicId, epId) => {
            const id = epId || comicId
            const res = await this.get(`/photos-gallery-aid-${id}.html`)
            const regex = /\/\/[^"'\s]+\/[^"'\s]+\.(?:jpe?g|png|webp|gif|bmp)(?:\?[^"'\\\s]*)?/g
            const matches = Array.from(String(res.body).matchAll(regex))
            const images = []
            const seen = new Set()
            for (const match of matches) {
                const url = this.resolveImage(match[0])
                if (!url || seen.has(url)) continue
                seen.add(url)
                images.push(url)
            }
            if (images.length === 0) throw "No images found"
            return {
                images: images
            }
        },
        /**
         * [Optional] Handle tag click event
         * @param namespace {string}
         * @param tag {string}
         */
        onClickTag: (namespace, tag) => {
            return {
                action: "search",
                keyword: tag,
            }
        },
    }

    get settings() {
        // 动态生成选项，总是保留 Custom Domain (0)，然后根据已保存的域名列表添加选项
        const domains = this.knownDomains()
        let domainOptions = [{ value: "0", text: "Custom Domain" }]
        for (let i = 0; i < domains.length; i++) {
            domainOptions.push({
                value: String(i + 1),
                text: domains[i]
            })
        }

        return {
            refreshDomains: {
                title: "Refresh Domain List",
                type: "callback",
                buttonText: "Refresh",
                callback: () => this.refreshDomains(true)
            },
            testRelay: {
                title: "Test Web CORS Relay",
                type: "callback",
                buttonText: "Test",
                callback: async () => {
                    try {
                        const res = await this.get("/albums.html")
                        const document = new HtmlDocument(res.body)
                        let count = 0
                        try {
                            count = document.querySelectorAll("div.gallary_wrap > ul.cc > li").length
                        } finally {
                            document.dispose()
                        }
                        UI.showDialog(
                            "Relay OK",
                            `Loaded ${count} comics from ${this.baseUrl}\nPlatform: ${this.isWeb ? "web" : "native"}\nRelay: ${this.webRelay || "direct"}`,
                            [{ text: "OK", callback: () => { } }]
                        )
                    } catch (e) {
                        UI.showDialog(
                            "Relay Failed",
                            `${e}`,
                            [{ text: "OK", callback: () => { } }]
                        )
                    }
                }
            },
            refreshDomainsOnStart: {
                title: "Refresh Domain List on Startup",
                type: "switch",
                default: true,
            },
            domainSelection: {
                title: "Domain Selection",
                type: "select",
                options: domainOptions,
                default: "0",
            },
            domain0: {
                title: "Custom Domain",
                type: "input",
                validator: String.raw`^(?!:\/\/)(?=.{1,253})([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$`,
                default: "www.wnacg.com",
            },
            webRelay: {
                title: "Web CORS Relay",
                type: "input",
                validator: String.raw`^(|https?:\/\/\S+)$`,
                default: Wnacg.defaultRelay,
            },
        }
    }

    translation = {
        "zh_CN": {
            "Refresh Domain List": "刷新域名列表",
            "Refresh": "刷新",
            "Refresh Domain List on Startup": "启动时刷新域名列表",
            "Domain Selection": "域名选择",
            "Custom Domain": "自定义域名",
            "Custom domain is not set": "未设置自定义域名",
            "Selected domain is unavailable": "所选域名不可用，请先刷新域名列表",
            "Test Web CORS Relay": "测试网页 CORS 中转",
            "Test": "测试",
            "Web CORS Relay": "网页 CORS 中转",
            "Day": "日",
            "Week": "周",
            "Month": "月",
            "Login is not available on Web: the CORS relay cannot keep cookies": "网页版不支持登录：CORS 中转无法保存 Cookie",
            "Favorites are not available on Web (cookies are required)": "网页版不支持收藏（需要 Cookie）",
        },
        "zh_TW": {
            "Refresh Domain List": "刷新網域列表",
            "Refresh": "刷新",
            "Refresh Domain List on Startup": "啟動時刷新網域列表",
            "Domain Selection": "網域選擇",
            "Custom Domain": "自定義網域",
            "Custom domain is not set": "未設置自定義網域",
            "Selected domain is unavailable": "所選網域不可用，請先刷新網域列表",
            "Test Web CORS Relay": "測試網頁 CORS 中轉",
            "Test": "測試",
            "Web CORS Relay": "網頁 CORS 中轉",
            "Day": "日",
            "Week": "週",
            "Month": "月",
            "Login is not available on Web: the CORS relay cannot keep cookies": "網頁版不支援登入：CORS 中轉無法保存 Cookie",
            "Favorites are not available on Web (cookies are required)": "網頁版不支援收藏（需要 Cookie）",
        },
    }
}
