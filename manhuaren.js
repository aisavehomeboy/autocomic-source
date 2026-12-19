/** @type {import('./_venera_.js')} */
class ManHuaRen extends ComicSource {
    name = "漫画人"

    key = "manhuaren"

    version = "1.0.2"

    minAppVersion = "1.6.0"

    url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/manhuaren.js"

    static API_BASE = "https://mangaapi.manhuaren.com"
    static WEB_BASE = "https://www.manhuaren.com"
    static PACKAGE_NAME = "com.ilike.cartoon"
    static GSN_SALT = "4e0a48e1c0b54041bce9c8f0e036124d"
    static RSA_N_HEX = "9850a0dbcf5d4f0b36eeff06b6a21f7e43f8ce0151f8c608b9421e54ee401a2055d2b7e9461e6083b8bc46b4f5d84f63e97c0aa1edf1273d648439cf73ae4fe5fec225c349f40f1b8fb025e4ae23606c73fb843e9f46334a59573e2b7f573fe25b98c57653fa093220515c2f2281842f6b12e1caaaa92a420ca1d27a25e1f42b4cb24b5ce98cab48dfbc9906c1be84927b0d7caffbc2d3b89089a6240a572cee320fabdb6e8a52ffff6b91f645a7e63b29f331ca563997b8bb470e133d94e6d9182549c1d94dd8a0ca4e1dbbeaefe9cd0d6ce6ef33fc046d2b6e8df1ee70f2636519c1dc1dfc328637c442eaefae792a607dfbfb5d94de31a4e583471b238f73"
    static RSA_E = 0x10001n
    static NOPIC_IMAGE = "http://mhfm5.tel.cdndm5.com/tag/category/nopic.jpg"
    static PAGE_SIZE = 20

    init() {
        this._midCache = {}
    }

    get baseUrl() {
        return ManHuaRen.WEB_BASE
    }

    get useWebMode() {
        return this.loadSetting("api_mode") === "web"
    }

    // Pure-JS URL host extraction (QuickJS has no global URL)
    _extractHost(urlStr) {
        if (!urlStr || typeof urlStr !== "string") return ""
        const m = urlStr.match(/^https?:\/\/([^/?#]+)/i)
        return m ? m[1] : ""
    }

    _randomString(length, pool) {
        let out = ""
        for (let i = 0; i < length; i++) {
            out += pool.charAt(randomInt(0, pool.length - 1))
        }
        return out
    }

    _addLuhnCheckDigit(str) {
        let sum = 0
        for (let i = 0; i < str.length; i++) {
            let v = parseInt(str.charAt(i), 10)
            if (i % 2 === 0) {
                sum += v
            } else {
                v *= 2
                sum += v < 10 ? v : v - 9
            }
        }
        const rem = sum % 10
        const checkDigit = rem === 0 ? 0 : 10 - rem
        return str + String(checkDigit)
    }

    get imei() {
        let stored = this.loadData("_imei")
        if (!stored) {
            stored = this._addLuhnCheckDigit(this._randomString(14, "0123456789"))
            this.saveData("_imei", stored)
        }
        return stored
    }

    get lastUsedTime() {
        let stored = this.loadData("_lastUsedTime")
        if (!stored) {
            stored = String(Math.floor(Date.now() / 1000) * 1000)
            this.saveData("_lastUsedTime", stored)
        }
        return stored
    }

    _getUserId() {
        const settingVal = (this.loadSetting("userId") || "").trim()
        if (settingVal) return settingVal
        return (this.loadData("userId") || "").trim()
    }

    _getToken() {
        const settingVal = (this.loadSetting("token") || "").trim()
        if (settingVal) return settingVal
        return (this.loadData("token") || "").trim()
    }

    _saveCredentials(userId, token) {
        this.saveData("userId", userId)
        this.saveData("token", token)
    }

    _clearCredentials() {
        this.deleteData("userId")
        this.deleteData("token")
    }

    // Pure-JS RSA PKCS#1 v1.5 encryption using BigInt (QuickJS ES2020)
    _rsaEncryptPkcs1(message) {
        const msgBuf = Convert.encodeUtf8(message)
        const msgBytes = new Uint8Array(msgBuf)
        const k = 256
        if (msgBytes.length > k - 11) {
            throw "Message too long for RSA encryption"
        }
        const psLen = k - 3 - msgBytes.length
        const em = new Uint8Array(k)
        em[0] = 0x00
        em[1] = 0x02
        for (let i = 0; i < psLen; i++) {
            em[2 + i] = randomInt(1, 255)
        }
        em[2 + psLen] = 0x00
        em.set(msgBytes, 3 + psLen)

        const m = BigInt("0x" + Convert.hexEncode(em.buffer))
        const n = BigInt("0x" + ManHuaRen.RSA_N_HEX)
        const c = this._modPow(m, ManHuaRen.RSA_E, n)

        let cHex = c.toString(16)
        if (cHex.length % 2 !== 0) cHex = "0" + cHex
        while (cHex.length < k * 2) cHex = "00" + cHex
        const out = new Uint8Array(k)
        for (let i = 0; i < k; i++) {
            out[i] = parseInt(cHex.substr(i * 2, 2), 16)
        }
        return Convert.encodeBase64(out.buffer)
    }

    _modPow(base, exp, mod) {
        let res = 1n
        let b = base % mod
        let e = exp
        while (e > 0n) {
            if ((e & 1n) === 1n) res = (res * b) % mod
            e >>= 1n
            b = (b * b) % mod
        }
        return res
    }

    _urlEncodeJavaStyle(str) {
        return encodeURIComponent(str == null ? "" : String(str))
            .replace(/!/g, "%21")
            .replace(/'/g, "%27")
            .replace(/\(/g, "%28")
            .replace(/\)/g, "%29")
            .replace(/\*/g, "%2A")
    }

    _formatGts() {
        const d = new Date(Date.now() + 8 * 3600 * 1000)
        const pad = (n) => String(n).padStart(2, "0")
        return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
    }

    _buildApiHeaders(userId) {
        const uid = userId || this._getUserId() || "-1"
        const yqci = JSON.stringify({
            at: -1,
            av: "7.0.1",
            ciso: "us",
            cl: "dm5",
            cy: "US",
            di: this.imei,
            dm: "Pixel 7",
            fcl: "dm5",
            ft: "mhr",
            fut: this.lastUsedTime,
            installation: "dm5",
            le: "zh",
            ln: "",
            lut: this.lastUsedTime,
            nt: 3,
            os: 1,
            ov: "33_13",
            pt: ManHuaRen.PACKAGE_NAME,
            rn: "1080x1920",
            st: 0,
        })
        const yqpp = JSON.stringify({
            ciso: "us",
            laut: "0",
            lot: "",
            lat: "",
            cut: "GMT+8",
            fcc: "",
            flg: "",
            lcc: "",
            lcn: "",
            flcc: "",
            flot: "",
            flat: "",
            ac: "",
        })
        return {
            "X-Yq-Yqci": yqci,
            "X-Yq-Key": uid,
            "yq_is_anonymous": "1",
            "x-request-id": createUuid(),
            "X-Yq-Yqpp": yqpp,
            "User-Agent": "okhttp/4.12.0",
        }
    }

    _buildSignedUrl(path, paramsObj, method, bodyStr) {
        const userId = this._getUserId() || "-1"
        const params = {
            ...(paramsObj || {}),
            gsm: "md5",
            gft: "json",
            gak: "android_manhuaren2",
            gat: "",
            gui: userId,
            gts: this._formatGts(),
            gut: "0",
            gem: "1",
            gaui: userId,
            gln: "",
            gcy: "US",
            gle: "zh",
            gcl: "dm5",
            gos: "1",
            gov: "33_13",
            gav: "7.0.1",
            gdi: this.imei,
            gfcl: "dm5",
            gfut: this.lastUsedTime,
            glut: this.lastUsedTime,
            gpt: ManHuaRen.PACKAGE_NAME,
            gciso: "us",
            glot: "",
            glat: "",
            gflot: "",
            gflat: "",
            glbsaut: "0",
            gac: "",
            gcut: "GMT+8",
            gfcc: "",
            gflg: "",
            glcn: "",
            glcc: "",
            gflcc: "",
        }

        const keys = Object.keys(params)
        if (method === "POST") {
            keys.push("body")
        }
        keys.sort()

        let signStr = ManHuaRen.GSN_SALT + method
        for (const k of keys) {
            if (k === "gsn") continue
            const val = (method === "POST" && k === "body") ? (bodyStr || "") : params[k]
            signStr += `${k}${this._urlEncodeJavaStyle(val)}`
        }
        signStr += ManHuaRen.GSN_SALT
        const gsn = Convert.hexEncode(Convert.md5(Convert.encodeUtf8(signStr)))

        const queryPairs = Object.keys(params).map(
            (k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k] == null ? "" : String(params[k]))}`
        )
        queryPairs.push(`gsn=${encodeURIComponent(gsn)}`)
        return `${ManHuaRen.API_BASE}${path}?${queryPairs.join("&")}`
    }

    async _createAnonyUser() {
        const androidId = this._randomString(16, "0123456789ABCDEF").replace(/^0+/, "") || "1"
        const bodyObj = {
            keys: [
                { key: this._rsaEncryptPkcs1(this.imei), keyType: "0" },
                { key: this._rsaEncryptPkcs1(androidId), keyType: "2" },
                { key: this._rsaEncryptPkcs1(createUuid()), keyType: "-1" },
            ],
        }
        const bodyStr = JSON.stringify(bodyObj)
        const url = this._buildSignedUrl("/v1/user/createAnonyUser2", {}, "POST", bodyStr)
        const headers = {
            ...this._buildApiHeaders("-1"),
            "Content-Type": "application/json; charset=UTF-8",
        }
        const res = await Network.post(url, headers, bodyStr)
        if (res.status !== 200) {
            throw `createAnonyUser2 HTTP ${res.status}`
        }
        const data = JSON.parse(res.body)
        if (data.errorResponse) {
            throw JSON.stringify(data.errorResponse)
        }
        const resp = data.response
        const token = `${resp.tokenResult.scheme} ${resp.tokenResult.parameter}`
        const userId = String(resp.userId)
        this._saveCredentials(userId, token)
        return { userId, token }
    }

    async _ensureToken() {
        let token = this._getToken()
        let userId = this._getUserId()
        if (!token || !userId) {
            const created = await this._createAnonyUser()
            token = created.token
            userId = created.userId
        }
        return { userId, token }
    }

    async _apiGet(path, params, retryOnAuthError = true) {
        const { userId, token } = await this._ensureToken()
        const url = this._buildSignedUrl(path, params, "GET")
        const headers = {
            ...this._buildApiHeaders(userId),
            "Authorization": token,
        }
        const res = await Network.get(url, headers)
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`
        }
        const json = JSON.parse(res.body)
        if (json && json.errorResponse != null) {
            const errCode = Number(json.errorResponse.code)
            const errMsg = json.errorResponse.message || String(json.errorResponse.code || "API error")
            // 40005 为签名错误、-1 为上游请求发送错误，均非凭证失效，不应误清用户凭证
            const isAuthError = errCode === 401 || errCode === 403 || errCode === 40001 || errCode === 40002 || errCode === 40003
            if (isAuthError) {
                this._clearCredentials()
                if (retryOnAuthError && !(this.loadSetting("token") || "").trim()) {
                    return this._apiGet(path, params, false)
                }
                throw `鉴权失败 (${errCode}: ${errMsg})，缓存凭证已清除，请重试或在设置中填写用户ID和Token`
            }
            throw `API 错误 (${errCode}: ${errMsg})`
        }
        return json.response
    }

    // helper to build common web request headers
    _buildHeaders() {
        return {
            'user-agent': 'Mozilla/5.0 (Linux; Android 6.0; Nexus 5 Build/MRA58N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36',
            'accept': '*/*',
            'accept-encoding': 'gzip, deflate, br, zstd',
            'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
            'cache-control': 'no-cache',
            'pragma': 'no-cache',
            'sec-ch-ua': '"Chromium";v="142", "Google Chrome";v="142", "Not_A)Brand";v="99"',
            'sec-ch-ua-mobile': '?1',
            'sec-ch-ua-platform': '"Android"',
            'host': 'www.manhuaren.com'
        }
    }

    _buildImageHeaders(imageUrl, referer) {
        return {
            'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
            'Referer': referer || 'http://www.dm5.com/dm5api/',
            'User-Agent': 'Mozilla/5.0 (Linux; Android 6.0; Nexus 5 Build/MRA58N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36',
        }
    }

    _parseApiComic(item) {
        let cover = item.mangaCoverimageUrl || ""
        if (!cover || cover === ManHuaRen.NOPIC_IMAGE) {
            cover = item.mangaPicimageUrl || item.shareIcon || cover
        }
        return new Comic({
            id: String(item.mangaId),
            title: item.mangaName || "",
            subTitle: item.mangaAuthor || "",
            cover: cover,
            tags: item.mangaIsOver === 1 ? ["已完结"] : (item.mangaIsOver === 0 ? ["连载中"] : []),
            description: item.mangaNewestContent || "",
        })
    }

    // explore page list
    explore = [
        {
            title: "漫画人",
            type: "multiPartPage",
            load: async (page) => {
                if (!this.useWebMode) {
                    try {
                        const [hotRes, latestRes] = await Promise.all([
                            this._apiGet("/v2/manga/getCategoryMangas", {
                                subCategoryType: "0",
                                subCategoryId: "0",
                                start: "0",
                                limit: String(ManHuaRen.PAGE_SIZE),
                                sort: "0",
                            }),
                            this._apiGet("/v2/manga/getCategoryMangas", {
                                subCategoryType: "0",
                                subCategoryId: "0",
                                start: "0",
                                limit: String(ManHuaRen.PAGE_SIZE),
                                sort: "1",
                            }),
                        ])
                        const parts = []
                        const hotComics = (hotRes.mangas || []).map((m) => this._parseApiComic(m))
                        const latestComics = (latestRes.mangas || []).map((m) => this._parseApiComic(m))
                        if (hotComics.length > 0) parts.push({ title: "热门推荐", comics: hotComics })
                        if (latestComics.length > 0) parts.push({ title: "最近更新", comics: latestComics })
                        if (parts.length > 0) return parts
                    } catch (e) {
                    }
                }

                let url = this.baseUrl + '/'
                let res = await Network.get(url, this._buildHeaders())
                if (res.status !== 200) {
                    throw `Invalid status code: ${res.status}`
                }

                let html = res.body || ''
                let doc = new HtmlDocument(html)
                try {
                    let parts = []

                    let banner = doc.querySelector('.index-banner')
                    if (banner) {
                        let comics = []
                        let items = banner.querySelectorAll('li')
                        for (let i = 0; i < items.length; i++) {
                            let item = items[i]
                            let a = item.querySelector('a')
                            if (!a) continue
                            let img = item.querySelector('img')
                            let href = a.attributes['href']
                            let title = a.attributes['title']
                            let cover = img ? (img.attributes['src'] || img.attributes['data-src']) : ''
                            if (href) {
                                if (!href.startsWith('http')) href = this.baseUrl + href
                                if (cover && !cover.startsWith('http')) {
                                    if (cover.startsWith('//')) cover = 'https:' + cover
                                    else cover = this.baseUrl + cover
                                }
                                comics.push(new Comic({
                                    id: href,
                                    title: title || '',
                                    cover: cover || '',
                                    description: ''
                                }))
                            }
                        }
                        if (comics.length > 0) {
                            parts.push({ title: '热门推荐', comics: comics })
                        }
                    }

                    let lists = doc.querySelectorAll('.manga-list')
                    for (let i = 0; i < lists.length; i++) {
                        let list = lists[i]
                        let titleNode = list.querySelector('.manga-list-title')
                        let title = titleNode ? titleNode.text.trim() : ''
                        let comics = []
                        let items = list.querySelectorAll('li')
                        for (let j = 0; j < items.length; j++) {
                            let item = items[j]
                            let a = item.querySelector('a')
                            if (!a) continue
                            let href = a.attributes['href']
                            let comicTitle = a.attributes['title']
                            if (!comicTitle) {
                                let t = item.querySelector('.manga-list-2-title')
                                if (t) comicTitle = t.text.trim()
                            }
                            let img = item.querySelector('img')
                            let cover = img ? (img.attributes['data-src'] || img.attributes['src']) : ''
                            let tip = item.querySelector('.manga-list-1-tip') || item.querySelector('.manga-list-2-tip')
                            let desc = tip ? tip.text.trim() : ''
                            let badgeNode = item.querySelector('.manga-list-1-cover-logo-font')
                            let badge = badgeNode ? badgeNode.text.trim() : ''
                            if (href) {
                                if (!href.startsWith('http')) href = this.baseUrl + href
                                if (cover && !cover.startsWith('http')) {
                                    if (cover.startsWith('//')) cover = 'https:' + cover
                                    else cover = this.baseUrl + cover
                                }
                                comics.push(new Comic({
                                    id: href,
                                    title: comicTitle || '',
                                    cover: cover || '',
                                    description: desc,
                                    tags: badge ? [badge] : []
                                }))
                            }
                        }
                        if (comics.length > 0) {
                            if (!title) {
                                title = (comics[0].tags && comics[0].tags.length > 0) ? comics[0].tags[0] : '漫画列表'
                            }
                            parts.push({ title: title, comics: comics })
                        }
                    }

                    return parts
                } finally {
                    doc.dispose()
                }
            },
            loadNext(next) { }
        }
    ]

    // categories (aligned with keiyoushi Filters.kt)
    category = {
        title: "漫画人",
        parts: [
            {
                name: "类型",
                type: "fixed",
                itemType: "category",
                categories: [
                    "全部", "热血", "恋爱", "校园", "百合", "耽美", "伪娘",
                    "冒险", "职场", "后宫", "治愈", "科幻", "励志", "生活",
                    "战争", "悬疑", "推理", "搞笑", "奇幻", "魔法", "恐怖",
                    "神鬼", "萌系", "历史", "美食", "同人", "运动", "绅士",
                    "机甲", "限制级", "少年向", "少女向", "青年向",
                    "港台", "日韩", "大陆", "欧美",
                ],
                categoryParams: [
                    "0:0", "0:31", "0:26", "0:1", "0:3", "0:27", "0:5",
                    "0:2", "0:6", "0:8", "0:9", "0:25", "0:10", "0:11",
                    "0:12", "0:17", "0:33", "0:37", "0:14", "0:15", "0:29",
                    "0:20", "0:21", "0:4", "0:7", "0:30", "0:34", "0:36",
                    "0:40", "0:61", "1:1", "1:2", "1:3",
                    "2:35", "2:36", "2:37", "2:52",
                ],
            }
        ],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            const p = param || "0:0"
            const parts = p.includes(":") ? p.split(":") : ["0", p]
            const subCategoryType = parts[0] || "0"
            const subCategoryId = parts[1] || "0"
            const sortOpt = (options && options[0]) ? options[0] : "0"

            if (!this.useWebMode) {
                try {
                    const resp = await this._apiGet("/v2/manga/getCategoryMangas", {
                        subCategoryType: subCategoryType,
                        subCategoryId: subCategoryId,
                        start: String(ManHuaRen.PAGE_SIZE * (page - 1)),
                        limit: String(ManHuaRen.PAGE_SIZE),
                        sort: sortOpt,
                    })
                    const comics = (resp.mangas || []).map((m) => this._parseApiComic(m))
                    return {
                        comics,
                        maxPage: comics.length < ManHuaRen.PAGE_SIZE ? page : page + 1,
                    }
                } catch (e) {
                }
            }

            // Web fallback
            const tag = subCategoryType === "0" && subCategoryId !== "0" ? subCategoryId : ""
            const sortWebMap = { "0": "s10", "1": "s2", "2": "s18", "3": "s2" }
            const statusNum = sortOpt === "3" ? 2 : 0
            const sortWeb = sortWebMap[sortOpt] || "s2"
            let path = 'manhua-list'
            if (tag) path += `-tag${tag}`
            if (statusNum === 2) path += `-st2`
            path += `-${sortWeb}`
            const url = `${this.baseUrl}/${path}/dm5.ashx`
            const sortNum = parseInt(sortWeb.replace("s", ""), 10) || 2
            const body = `action=getclasscomics&pageindex=${page}&pagesize=21&categoryid=0&tagid=${encodeURIComponent(tag || '0')}&status=${statusNum}&usergroup=0&pay=-1&areaid=0&sort=${sortNum}&iscopyright=0`
            const res = await Network.post(url, {
                ...this._buildHeaders(),
                'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
                'origin': this.baseUrl,
                'referer': `${this.baseUrl}/${path}/`,
                'x-requested-with': 'XMLHttpRequest',
            }, body)
            if (res.status !== 200) throw `加载分类漫画失败: ${res.status}`
            const data = JSON.parse(res.body || '{}')
            const items = data.UpdateComicItems || []
            const comics = items.map(it => {
                let id = it.UrlKey ? `/${it.UrlKey}/` : (it.ID ? `/m${it.ID}/` : '')
                let cover = it.ShowPicUrlB || it.ShowConver || ''
                if (cover && cover.startsWith('//')) cover = 'https:' + cover
                if (cover && !cover.startsWith('http')) cover = this.baseUrl + cover
                return new Comic({
                    id,
                    title: it.Title,
                    cover,
                    description: it.Content || '',
                    tags: Array.isArray(it.Author) ? it.Author.slice(0, 3) : []
                })
            })
            return {
                comics,
                maxPage: Math.max(1, Math.ceil((data.Count || 0) / (items.length || 20))),
            }
        },

        optionList: [
            {
                type: 'select',
                label: '状态',
                options: [
                    '0-热门',
                    '1-更新',
                    '2-新作',
                    '3-完结',
                ],
                default: '0'
            },
        ],
    }

    search = {
        load: async (keyword, options, page) => {
            if (!this.useWebMode) {
                try {
                    const resp = await this._apiGet("/v1/search/getSearchManga", {
                        keywords: keyword,
                        start: String(ManHuaRen.PAGE_SIZE * (page - 1)),
                        limit: String(ManHuaRen.PAGE_SIZE),
                    })
                    const list = resp.result || resp.mangas || []
                    const comics = list.map((m) => this._parseApiComic(m))
                    return {
                        comics,
                        maxPage: comics.length < ManHuaRen.PAGE_SIZE ? page : page + 1,
                    }
                } catch (e) {
                }
            }

            let url = `${this.baseUrl}/search?title=${encodeURIComponent(keyword)}&language=1&page=${page}`
            let res = await Network.get(url, this._buildHeaders())
            if (res.status !== 200) {
                throw `Search failed: ${res.status}`
            }

            let doc = new HtmlDocument(res.body)
            try {
                let comics = []
                let list = doc.querySelectorAll('.book-list > li')
                for (let item of list) {
                    let link = item.querySelector('.book-list-info > a')
                    let href = link?.attributes['href']
                    if (!href) continue
                    if (!href.startsWith('http')) href = this.baseUrl + href
                    let title = item.querySelector('.book-list-info-title')?.text?.trim()
                    let coverEl = item.querySelector('.book-list-cover-img')
                    let cover = coverEl?.attributes['src']
                    if (cover) {
                        if (cover.startsWith('//')) cover = 'https:' + cover
                        else if (!cover.startsWith('http')) cover = this.baseUrl + cover
                    }
                    let desc = item.querySelector('.book-list-info-desc')?.text?.trim()
                    let tags = []
                    for (let t of item.querySelectorAll('.book-list-info-bottom-item')) {
                        tags.push(t.text.trim())
                    }
                    let status = item.querySelector('.book-list-info-bottom-right-font')?.text?.trim()
                    if (status) tags.push(status)
                    comics.push(new Comic({ id: href, title, cover, description: desc, tags }))
                }
                return {
                    comics,
                    maxPage: comics.length > 0 ? page + 1 : page
                }
            } finally {
                doc.dispose()
            }
        },
        optionList: [],
        enableTagsSuggestions: false,
    }

    comic = {
        loadInfo: async (id) => {
            if (!id || typeof id !== 'string') {
                throw "ID不能为空"
            }

            // Support numeric mangaId or /v1/manga/getDetail?mangaId=123
            let apiMangaId = null
            if (/^\d+$/.test(id)) {
                apiMangaId = id
            } else {
                const detailMatch = id.match(/mangaId=(\d+)/)
                if (detailMatch) apiMangaId = detailMatch[1]
            }

            if (apiMangaId && !this.useWebMode) {
                const dto = await this._apiGet("/v1/manga/getDetail", { mangaId: apiMangaId })
                this._midCache[apiMangaId] = apiMangaId
                let cover = dto.mangaCoverimageUrl || ""
                if (!cover || cover === ManHuaRen.NOPIC_IMAGE) {
                    cover = dto.mangaPicimageUrl || dto.shareIcon || cover
                }
                const status = dto.mangaIsOver === 1 ? "已完结" : (dto.mangaIsOver === 0 ? "连载中" : "未知")
                const tags = (dto.mangaTheme || "").split(" ").filter(Boolean)

                const chapters = new Map()
                const addGroup = (groupTitle, list, prefix) => {
                    if (!Array.isArray(list) || list.length === 0) return
                    const map = new Map()
                    const sorted = list.slice().sort((a, b) => (a.sectionSort || 0) - (b.sectionSort || 0))
                    for (const ch of sorted) {
                        const name = (ch.isMustPay === 1 ? "(锁) " : "") +
                            prefix +
                            ch.sectionName +
                            (ch.sectionTitle ? `: ${ch.sectionTitle}` : "")
                        map.set(String(ch.sectionId), name)
                    }
                    chapters.set(groupTitle, map)
                }
                addGroup("连载话", dto.mangaWords, "")
                addGroup("单行本", dto.mangaRolls, "")
                addGroup("番外", dto.mangaEpisode, "[番外] ")

                const baseDesc = dto.mangaIntro || ""
                const description = (chapters.size === 0 && dto.mangaHideReason)
                    ? `[${dto.mangaHideReason}] ${baseDesc}`.trim()
                    : baseDesc

                return new ComicDetails({
                    title: dto.mangaName || "",
                    cover: cover,
                    description: description,
                    tags: {
                        "作者": dto.mangaAuthors || [],
                        "状态": [status],
                        "标签": tags,
                    },
                    chapters: chapters,
                    subId: String(apiMangaId),
                })
            }

            // Web mode / legacy URL ID compatibility
            let targetUrl = id
            if (!targetUrl.startsWith('http')) {
                if (targetUrl.startsWith('/')) targetUrl = this.baseUrl + targetUrl
                else targetUrl = this.baseUrl + '/' + targetUrl
            }

            let res = await Network.get(targetUrl, this._buildHeaders())
            if (res.status !== 200) {
                throw `请求失败，状态码: ${res.status}，URL: ${targetUrl}`
            }

            let html = res.body || ''
            let toAbsUrl = (value) => {
                if (!value) return ''
                let trimmed = value.trim()
                if (trimmed.startsWith('http')) return trimmed
                if (trimmed.startsWith('//')) return 'https:' + trimmed
                if (trimmed.startsWith('/')) return this.baseUrl + trimmed
                return this.baseUrl + '/' + trimmed
            }

            let doc = new HtmlDocument(html)
            try {
                let title = doc.querySelector('p.detail-main-info-title')?.text?.trim()
                    || doc.querySelector('span.normal-top-title')?.text?.trim()
                    || doc.querySelector('title')?.text?.trim()?.replace(/漫画.*$/i, '')
                    || '未知标题'

                let coverEl = doc.querySelector('.detail-main-cover img')
                    || doc.querySelector('.detail-main-cover .cover-img img')
                let cover = toAbsUrl(coverEl?.attributes?.src || coverEl?.attributes?.['data-src'] || '')

                let authorContainer = doc.querySelector('.detail-main-info-author')
                let author = '未知作者'
                if (authorContainer) {
                    let authors = []
                    let links = authorContainer.querySelectorAll('a') || []
                    for (let i = 0; i < links.length; i++) {
                        let text = links[i].text?.trim()
                        if (text) authors.push(text)
                    }
                    if (authors.length > 0) {
                        author = authors.join('，')
                    } else {
                        let raw = authorContainer.text?.replace(/作者[:：]/, '').trim()
                        if (raw) author = raw
                    }
                }

                let status = doc.querySelector('.detail-list-title-1')?.text?.trim() || '未知状态'
                let description = doc.querySelector('.detail-desc')?.text?.trim()
                    || doc.querySelector('meta[name="Description"]')?.attributes?.content
                    || ''

                let tags = []
                for (let el of (doc.querySelectorAll('.detail-main-info-class a') || [])) {
                    let tagText = el.text?.trim()
                    if (tagText) tags.push(tagText)
                }

                let updateTime = doc.querySelector('.detail-list-title-3')?.text?.trim() || ''

                let starValue = null
                let starElement = doc.querySelector('.detail-main-info-star')
                if (starElement?.attributes?.['class']) {
                    let match = starElement.attributes['class'].match(/star-(\d+)/i)
                    if (match && match[1]) starValue = parseInt(match[1], 10)
                }

                let chapters = new Map()
                let selectorItems = doc.querySelectorAll('.detail-selector .detail-selector-item')
                for (let item of selectorItems) {
                    let groupName = item.text?.trim()
                    if (!groupName || groupName.includes('评论')) continue
                    let onclick = item.attributes['onclick']
                    let match = onclick ? onclick.match(/titleSelect\(.*?,.*?, *['"](.*?)['"]\)/) : null
                    let listId = match ? match[1] : null
                    if (listId) {
                        let listEl = doc.getElementById(listId)
                        if (listEl) {
                            let groupChapters = new Map()
                            for (let link of listEl.querySelectorAll('a.chapteritem')) {
                                let href = link.attributes['href']
                                let chTitle = link.text?.trim() || link.attributes['title']?.trim()
                                if (href && chTitle) {
                                    if (!href.startsWith('http')) href = toAbsUrl(href)
                                    groupChapters.set(href, chTitle)
                                }
                            }
                            if (groupChapters.size > 0) chapters.set(groupName, groupChapters)
                        }
                    }
                }

                if (chapters.size === 0) {
                    let groupChapters = new Map()
                    for (let link of doc.querySelectorAll('a.chapteritem')) {
                        let href = link.attributes['href']
                        let chTitle = link.text?.trim() || link.attributes['title']?.trim()
                        if (href && chTitle) {
                            if (!href.startsWith('http')) href = toAbsUrl(href)
                            groupChapters.set(href, chTitle)
                        }
                    }
                    if (groupChapters.size > 0) chapters.set('连载', groupChapters)
                }

                let midMatch = html.match(/DM5_COMIC_MID\s*=\s*(\d+)/)
                    || html.match(/var mid = (\d+)/i)
                    || html.match(/var DM5_MID = (\d+)/i)
                    || html.match(/var COMIC_MID=(\d+)/i)
                let mid = midMatch ? midMatch[1] : ''

                return new ComicDetails({
                    title,
                    cover,
                    description: description || '暂无描述',
                    tags: {
                        '作者': [author || '未知作者'],
                        '状态': [status || '未知状态'],
                        '标签': tags
                    },
                    chapters,
                    updateTime,
                    stars: starValue,
                    subId: mid || '73225'
                })
            } finally {
                doc.dispose()
            }
        },

        loadEp: async (comicId, epId) => {
            const rawEpId = epId == null ? "" : String(epId).trim()
            if (!rawEpId || rawEpId === "undefined" || rawEpId === "null") {
                throw new Error("章节 ID 无效或该漫画暂无可用章节")
            }

            let sectionId = null
            if (/^\d+$/.test(rawEpId)) {
                sectionId = rawEpId
            } else {
                const m = rawEpId.match(/mangaSectionId=(\d+)/)
                if (m) sectionId = m[1]
            }

            if (sectionId && !this.useWebMode) {
                const dto = await this._apiGet("/v1/manga/getRead", {
                    mangaSectionId: sectionId,
                    netType: "4",
                    loadreal: "1",
                    imageQuality: "2",
                })
                const host = (dto.hostList && dto.hostList[0]) || ""
                const query = dto.query || ""
                const images = (dto.mangaSectionImages || []).map((img) => `${host}${img}${query}`)
                return { images }
            }

            let url = rawEpId.endsWith('/') ? rawEpId : `${rawEpId}/`
            if (!url.startsWith('http')) url = this.baseUrl + (url.startsWith('/') ? '' : '/') + url
            let res = await Network.get(url, this._buildHeaders())
            if (res.status !== 200) throw new Error('获取章节内容失败: ' + res.status)
            let doc = new HtmlDocument(res.body)
            try {
                let scripts = doc.querySelectorAll("script")
                let script = null
                for (let s of scripts) {
                    if (s.innerHTML.includes('eval(function(p,a,c,k,e,d)')) {
                        script = s.innerHTML
                        break
                    }
                }
                if (!script) throw '无法显示付费内容/章节不存在'

                let pStart = script.indexOf("}('") + 3
                let boundaryMatch = script.substring(pStart).match(/',(\d+),(\d+),'/)
                if (!boundaryMatch) throw new Error('无法解析脚本参数边界')

                let boundaryIndex = boundaryMatch.index + pStart
                let rawP = script.substring(pStart, boundaryIndex)
                let a = parseInt(boundaryMatch[1])
                let c = parseInt(boundaryMatch[2])

                let kContentStart = boundaryIndex + boundaryMatch[0].length
                let kEnd = script.indexOf("'.split", kContentStart)
                let dict = script.substring(kContentStart, kEnd).split('|')

                let decrypt = (p, a, c, k) => {
                    let e = (c) => (c < a ? '' : e(parseInt(c / a))) + ((c = c % a) > 35 ? String.fromCharCode(c + 29) : c.toString(36))
                    let d = {}
                    while (c--) d[e(c)] = k[c] || e(c)
                    return p.replace(/\b\w+\b/g, w => d[w] || w)
                }

                let decrypted = decrypt(rawP, a, c, dict)
                let arrayMatch = decrypted.match(/\[(.*?)\]/)
                if (!arrayMatch) throw new Error('无法从解密后的脚本中提取图片数组')

                let images = arrayMatch[1].split(',').map(item => {
                    return item.trim().replace(/^\\?['"]|\\?['"]$/g, '')
                }).filter(u => u && u.startsWith('http'))

                return { images }
            } finally {
                doc.dispose()
            }
        },

        onImageLoad: (url, comicId, epId) => {
            const isApiEp = epId && (/^\d+$/.test(String(epId)) || String(epId).includes("mangaSectionId="))
            let referer = isApiEp ? "http://www.dm5.com/dm5api/" : (this.baseUrl + "/")
            if (!isApiEp && epId && typeof epId === 'string') {
                referer = epId.startsWith('http') ? epId : (this.baseUrl + epId)
            }
            return {
                headers: this._buildImageHeaders(url, referer)
            }
        },

        onThumbnailLoad: (url) => {
            return {
                headers: this._buildImageHeaders(url, this.baseUrl + '/')
            }
        },

        loadComments: async (comicId, subId, page, replyTo) => {
            let mid = subId || (/^\d+$/.test(String(comicId)) ? String(comicId) : null)
            if (!mid) {
                throw new Error('漫画ID未找到，无法加载评论')
            }

            let requestPage = page
            let targetCommentId = null
            if (replyTo) {
                let parts = replyTo.split('//')
                targetCommentId = parts[0]
                requestPage = parseInt(parts[1])
            }

            let url = `${this.baseUrl}/showcomic/pagerdata.ashx?d=${Date.now()}&pageindex=${requestPage - 1}&pagesize=20&mid=${mid}&t=4`
            let headers = {
                ...this._buildHeaders(),
                'referer': `${this.baseUrl}/showcomic/?id=${mid}`,
                'x-requested-with': 'XMLHttpRequest'
            }

            let res = await Network.get(url, headers)
            if (res.status !== 200) {
                throw new Error(`加载评论失败，状态码: ${res.status}`)
            }

            let data = JSON.parse(res.body)
            let comments = []
            if (replyTo) {
                let target = data.find(item => item.Id.toString() === targetCommentId)
                if (target && target.ToPostShowDataItems) {
                    comments = target.ToPostShowDataItems.map(item => new Comment({
                        id: item.Id.toString(),
                        userName: item.Poster,
                        content: item.PostContent,
                        time: item.PostTime,
                        avatar: item.HeadUrl,
                        score: item.PraiseCount,
                        isLiked: item.IsPraise,
                        replyCount: 0
                    }))
                }
            } else {
                comments = data.map(item => new Comment({
                    id: `${item.Id}//${page}`,
                    userName: item.Poster,
                    content: item.PostContent,
                    time: item.PostTime,
                    avatar: item.HeadUrl,
                    score: item.PraiseCount,
                    isLiked: item.IsPraise,
                    replyCount: item.ToPostShowDataItems ? item.ToPostShowDataItems.length : 0
                }))
            }

            return {
                comments,
                maxPage: replyTo ? 1 : (comments.length === 0 ? page : null)
            }
        },

        loadChapterComments: async (comicId, epId, page, replyTo) => {
            let cid = /^\d+$/.test(String(epId)) ? String(epId) : null
            if (!cid) {
                let cidMatch = String(epId).match(/m(\d+)/) || String(epId).match(/(\d+)\/?$/)
                if (cidMatch) cid = cidMatch[1]
            }
            if (!cid) return { comments: [], maxPage: page }

            let requestPage = page
            let targetCommentId = null
            if (replyTo) {
                let parts = replyTo.split('//')
                targetCommentId = parts[0]
                requestPage = parseInt(parts[1])
            }

            let pageSize = 20
            let url = `${this.baseUrl}/showcomment/pagerdata.ashx?d=${Date.now()}&pageindex=${requestPage}&pagesize=${pageSize}&cid=${cid}&t=9`
            let headers = {
                ...this._buildHeaders(),
                'referer': `${this.baseUrl}/showcomment/?cid=${cid}`,
                'x-requested-with': 'XMLHttpRequest'
            }

            let res = await Network.get(url, headers)
            if (res.status !== 200) return { comments: [], maxPage: page }

            let data = []
            try {
                data = JSON.parse(res.body)
            } catch (e) {}
            if (!Array.isArray(data)) return { comments: [], maxPage: page }

            let comments = []
            if (replyTo) {
                let target = data.find(item => item.Id.toString() === targetCommentId)
                if (target && target.ToPostShowDataItems) {
                    comments = target.ToPostShowDataItems.map(item => new Comment({
                        id: item.Id.toString(),
                        userName: item.Poster,
                        content: item.PostContent,
                        time: item.PostTime,
                        avatar: item.HeadUrl,
                        score: item.PraiseCount,
                        isLiked: item.IsPraise,
                        replyCount: 0
                    }))
                }
            } else {
                comments = data.map(item => new Comment({
                    id: `${item.Id}//${page}`,
                    userName: item.Poster,
                    content: item.PostContent,
                    time: item.PostTime,
                    avatar: item.HeadUrl,
                    score: item.PraiseCount,
                    isLiked: item.IsPraise,
                    replyCount: item.ToPostShowDataItems ? item.ToPostShowDataItems.length : 0
                }))
            }

            return {
                comments,
                maxPage: replyTo ? 1 : (comments.length === 0 ? page : null)
            }
        },

        link: {
            domains: ["www.manhuaren.com", "manhuaren.com", "www.dm5.com", "m.dm5.com"],
            linkToId: (url) => {
                const idMatch = url.match(/[?&]id=(\d+)/)
                if (idMatch) return idMatch[1]
                const pathMatch = url.match(/^https?:\/\/[^/]+(\/manhua-[^?#]+)/i)
                if (pathMatch) return pathMatch[1]
                return null
            },
        },
    }

    settings = {
        api_mode: {
            title: "接口模式",
            type: "select",
            options: [
                { value: "api", text: "APP API (mangaapi.manhuaren.com)" },
                { value: "web", text: "网页版 (www.manhuaren.com)" },
            ],
            default: "api",
        },
        userId: {
            title: "用户ID (可选，留空自动生成匿名账号)",
            type: "input",
            validator: null,
            default: "",
        },
        token: {
            title: "令牌 Token (可选)",
            type: "input",
            validator: null,
            default: "",
        },
        clear_anony: {
            title: "重置匿名会话",
            type: "callback",
            buttonText: "清除缓存的用户ID和Token",
            callback: () => {
                this._clearCredentials()
                UI.showMessage("已清除漫画人缓存凭证")
            },
        },
    }
}
