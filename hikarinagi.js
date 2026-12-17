/** @type {import('./_venera_.js')} */

const HIKARI_GCM_DECRYPT_FN = `
(packetBuffer, keyBytesArr, aadStr) => {
  const packet = new Uint8Array(packetBuffer);
  const ctLen = packet.length - 12 - 16;
  if (ctLen < 0) {
    throw new Error("Hikarinagi GCM payload too short: " + packet.length);
  }
  const keyBytes = new Uint8Array(keyBytesArr);
  const iv = packet.subarray(0, 12);
  const ct = packet.subarray(12, 12 + ctLen);
  const tag = packet.subarray(12 + ctLen);
  const aadBytes = new Uint8Array(Convert.encodeUtf8(aadStr));

  const blocks = Math.ceil(ctLen / 16);
  // Block 0: 0^128 (GHASH H), Block 1: J0 (counter=1), Blocks 2..blocks+1: CTR keystream
  const ctrBuf = new Uint8Array((blocks + 2) * 16);
  ctrBuf.set(iv, 16);
  ctrBuf[31] = 1;
  for (let i = 0; i < blocks; i++) {
    const off = (i + 2) * 16;
    ctrBuf.set(iv, off);
    const c = i + 2;
    ctrBuf[off + 12] = (c >>> 24) & 0xff;
    ctrBuf[off + 13] = (c >>> 16) & 0xff;
    ctrBuf[off + 14] = (c >>> 8) & 0xff;
    ctrBuf[off + 15] = c & 0xff;
  }

  const encRaw = Convert.encryptAesEcb(ctrBuf.buffer, keyBytes.buffer);
  if (!encRaw) {
    throw new Error("AES-ECB keystream generation failed");
  }
  const encBuf = new Uint8Array(encRaw);

  // 4-bit Shoup GHASH verification with AAD
  const h0 = (encBuf[0] << 24) | (encBuf[1] << 16) | (encBuf[2] << 8) | encBuf[3];
  const h1 = (encBuf[4] << 24) | (encBuf[5] << 16) | (encBuf[6] << 8) | encBuf[7];
  const h2 = (encBuf[8] << 24) | (encBuf[9] << 16) | (encBuf[10] << 8) | encBuf[11];
  const h3 = (encBuf[12] << 24) | (encBuf[13] << 16) | (encBuf[14] << 8) | encBuf[15];
  const t0 = new Uint32Array(16);
  const t1 = new Uint32Array(16);
  const t2 = new Uint32Array(16);
  const t3 = new Uint32Array(16);
  t0[8] = h0;
  t1[8] = h1;
  t2[8] = h2;
  t3[8] = h3;
  for (let k = 4; k > 0; k >>= 1) {
    const a0 = t0[k * 2];
    const a1 = t1[k * 2];
    const a2 = t2[k * 2];
    const a3 = t3[k * 2];
    const odd = (a3 & 1) !== 0;
    t3[k] = (a3 >>> 1) | (a2 << 31);
    t2[k] = (a2 >>> 1) | (a1 << 31);
    t1[k] = (a1 >>> 1) | (a0 << 31);
    t0[k] = (a0 >>> 1) ^ (odd ? 0xe1000000 : 0);
  }
  for (let k = 2; k < 16; k <<= 1) {
    const a0 = t0[k];
    const a1 = t1[k];
    const a2 = t2[k];
    const a3 = t3[k];
    for (let j = 1; j < k; j++) {
      t0[k + j] = a0 ^ t0[j];
      t1[k + j] = a1 ^ t1[j];
      t2[k + j] = a2 ^ t2[j];
      t3[k + j] = a3 ^ t3[j];
    }
  }
  const R = new Uint32Array(16);
  for (let n = 0; n < 16; n++) {
    let r = 0;
    if (n & 1) r ^= 0x1c200000;
    if (n & 2) r ^= 0x38400000;
    if (n & 4) r ^= 0x70800000;
    if (n & 8) r ^= 0xe1000000;
    R[n] = r;
  }

  let x0 = 0;
  let x1 = 0;
  let x2 = 0;
  let x3 = 0;
  function ghashBlock(b, off) {
    x0 ^= (b[off] << 24) | (b[off + 1] << 16) | (b[off + 2] << 8) | b[off + 3];
    x1 ^= (b[off + 4] << 24) | (b[off + 5] << 16) | (b[off + 6] << 8) | b[off + 7];
    x2 ^= (b[off + 8] << 24) | (b[off + 9] << 16) | (b[off + 10] << 8) | b[off + 11];
    x3 ^= (b[off + 12] << 24) | (b[off + 13] << 16) | (b[off + 14] << 8) | b[off + 15];
    let z0 = 0;
    let z1 = 0;
    let z2 = 0;
    let z3 = 0;
    const words = [x3, x2, x1, x0];
    for (let wi = 0; wi < 4; wi++) {
      let w = words[wi];
      for (let k = 0; k < 8; k++) {
        const red = R[z3 & 15];
        z3 = (z3 >>> 4) | (z2 << 28);
        z2 = (z2 >>> 4) | (z1 << 28);
        z1 = (z1 >>> 4) | (z0 << 28);
        z0 = (z0 >>> 4) ^ red;
        const nib = w & 15;
        w >>>= 4;
        z0 ^= t0[nib];
        z1 ^= t1[nib];
        z2 ^= t2[nib];
        z3 ^= t3[nib];
      }
    }
    x0 = z0;
    x1 = z1;
    x2 = z2;
    x3 = z3;
  }
  function ghashStream(data) {
    const full = data.length & ~15;
    for (let o = 0; o < full; o += 16) ghashBlock(data, o);
    if (full < data.length) {
      const pad = new Uint8Array(16);
      pad.set(data.subarray(full));
      ghashBlock(pad, 0);
    }
  }
  ghashStream(aadBytes);
  ghashStream(ct);
  const lenBlock = new Uint8Array(16);
  const aadBits = aadBytes.length * 8;
  const ctBits = ctLen * 8;
  const ldv = new DataView(lenBlock.buffer);
  ldv.setUint32(0, Math.floor(aadBits / 0x100000000), false);
  ldv.setUint32(4, aadBits >>> 0, false);
  ldv.setUint32(8, Math.floor(ctBits / 0x100000000), false);
  ldv.setUint32(12, ctBits >>> 0, false);
  ghashBlock(lenBlock, 0);

  const calcTag = new Uint8Array(16);
  const tdv = new DataView(calcTag.buffer);
  tdv.setUint32(0, x0 ^ ((encBuf[16] << 24) | (encBuf[17] << 16) | (encBuf[18] << 8) | encBuf[19]), false);
  tdv.setUint32(4, x1 ^ ((encBuf[20] << 24) | (encBuf[21] << 16) | (encBuf[22] << 8) | encBuf[23]), false);
  tdv.setUint32(8, x2 ^ ((encBuf[24] << 24) | (encBuf[25] << 16) | (encBuf[26] << 8) | encBuf[27]), false);
  tdv.setUint32(12, x3 ^ ((encBuf[28] << 24) | (encBuf[29] << 16) | (encBuf[30] << 8) | encBuf[31]), false);

  let diff = 0;
  for (let k = 0; k < 16; k++) diff |= calcTag[k] ^ tag[k];
  if (diff !== 0) {
    throw new Error("AES-256-GCM tag verification failed");
  }

  const out = new Uint8Array(ctLen);
  const ks = encBuf.subarray(32);
  let i = 0;
  for (; i + 7 < ctLen; i += 8) {
    out[i] = ct[i] ^ ks[i];
    out[i + 1] = ct[i + 1] ^ ks[i + 1];
    out[i + 2] = ct[i + 2] ^ ks[i + 2];
    out[i + 3] = ct[i + 3] ^ ks[i + 3];
    out[i + 4] = ct[i + 4] ^ ks[i + 4];
    out[i + 5] = ct[i + 5] ^ ks[i + 5];
    out[i + 6] = ct[i + 6] ^ ks[i + 6];
    out[i + 7] = ct[i + 7] ^ ks[i + 7];
  }
  for (; i < ctLen; i++) {
    out[i] = ct[i] ^ ks[i];
  }
  return out.buffer;
}
`;

class Hikarinagi extends ComicSource {
  name = "Hikarinagi";
  key = "hikarinagi";
  version = "1.0.1";
  minAppVersion = "1.6.0";
  url = "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/hikarinagi.js";

  static BASE_URL = "https://www.hikarinagi.org";
  static IMAGE_BASE_URL = "https://imagesp.yurari.moe";
  static DEFAULT_UA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36";

  _fallbackCookieHeader = "";

  _readSetting(key, fallback) {
    try {
      const value = this.loadSetting(key);
      return value === undefined || value === null ? fallback : value;
    } catch (e) {
      return fallback;
    }
  }

  get _isWeb() {
    try {
      return APP.platform === "web";
    } catch (e) {
      return false;
    }
  }

  _parseCookiePairs(rawCookie) {
    if (!rawCookie) return [];
    let raw = String(rawCookie).trim();
    if (!raw) return [];
    if (/^cookie\s*:/i.test(raw)) {
      raw = raw.replace(/^cookie\s*:/i, "").trim();
    }
    const skipAttrs = {
      path: true,
      domain: true,
      expires: true,
      "max-age": true,
      samesite: true,
      secure: true,
      httponly: true,
    };
    const byName = new Map();
    for (const part of raw.split(/[;\r\n]+/)) {
      const seg = part.trim();
      if (!seg) continue;
      const eqIdx = seg.indexOf("=");
      if (eqIdx <= 0) continue;
      const name = seg.slice(0, eqIdx).trim();
      const value = seg.slice(eqIdx + 1).trim();
      if (!name || skipAttrs[name.toLowerCase()]) continue;
      byName.set(name, value);
    }
    const pairs = [];
    for (const [name, value] of byName.entries()) {
      pairs.push({ name, value });
    }
    return pairs;
  }

  _setCookiesOnStore(pairs) {
    if (!Array.isArray(pairs) || pairs.length === 0) {
      this._fallbackCookieHeader = "";
      return true;
    }
    const cookies = pairs.map(
      (item) => new Cookie({ name: item.name, value: item.value, domain: ".hikarinagi.org" })
    );
    try {
      Network.setCookies(Hikarinagi.BASE_URL, cookies);
      this._fallbackCookieHeader = "";
      return true;
    } catch (e) {
      this._fallbackCookieHeader = pairs.map((item) => `${item.name}=${item.value}`).join("; ");
      return false;
    }
  }

  _syncConfiguredCookies(force = false) {
    const settingCookie = String(this._readSetting("cookie", "") || "").trim();
    const lastSettingCookie = this.loadData("_last_setting_cookie");
    const clearedCookieVal = this.loadData("_cleared_cookie_val");

    if (force) {
      const target = settingCookie || String(this.loadData("_active_cookie") || "").trim();
      this.deleteData("_cleared_cookie_val");
      this.saveData("_last_setting_cookie", settingCookie);
      if (target) {
        const pairs = this._parseCookiePairs(target);
        if (pairs.length > 0) {
          this.saveData("_active_cookie", target);
          this._setCookiesOnStore(pairs);
          return pairs.length;
        }
      }
      return 0;
    }

    if (lastSettingCookie === undefined) {
      this.saveData("_last_setting_cookie", settingCookie);
      if (settingCookie && settingCookie !== clearedCookieVal) {
        const pairs = this._parseCookiePairs(settingCookie);
        if (pairs.length > 0) {
          this.saveData("_active_cookie", settingCookie);
          this._setCookiesOnStore(pairs);
          return pairs.length;
        }
      }
    } else if (settingCookie !== lastSettingCookie) {
      this.saveData("_last_setting_cookie", settingCookie);
      this.deleteData("_cleared_cookie_val");
      if (settingCookie) {
        const pairs = this._parseCookiePairs(settingCookie);
        if (pairs.length > 0) {
          this.saveData("_active_cookie", settingCookie);
          this._setCookiesOnStore(pairs);
          return pairs.length;
        }
      } else {
        this.deleteData("_active_cookie");
        this._fallbackCookieHeader = "";
        try {
          Network.deleteCookies(Hikarinagi.BASE_URL);
        } catch (e) {}
        return 0;
      }
    }

    const activeCookie = String(this.loadData("_active_cookie") || "").trim();
    if (activeCookie) {
      const pairs = this._parseCookiePairs(activeCookie);
      if (pairs.length > 0) {
        this._setCookiesOnStore(pairs);
        return pairs.length;
      }
    }
    return 0;
  }

  async _verifyAuthSession(skipSync = false) {
    if (!skipSync) {
      this._syncConfiguredCookies();
    }
    const baseHeaders = {
      "User-Agent": Hikarinagi.DEFAULT_UA,
      Referer: `${Hikarinagi.BASE_URL}/mangas`,
      Accept: "application/json",
      ...(this._fallbackCookieHeader ? { Cookie: this._fallbackCookieHeader } : {}),
    };
    let testComicId = "";
    let testEpId = "";
    try {
      const browseRes = await Network.get(
        `${Hikarinagi.BASE_URL}/api/pages/mangas/browse?page=1&page_size=5&sort=heat:desc`,
        baseHeaders
      );
      if (browseRes.status === 200) {
        const browseJson = JSON.parse(browseRes.body);
        const items = Array.isArray(browseJson?.list?.items) ? browseJson.list.items : [];
        for (const item of items) {
          if (!item || !item.id) continue;
          const detailRes = await Network.get(
            `${Hikarinagi.BASE_URL}/api/pages/mangas/${item.id}`,
            baseHeaders
          );
          if (detailRes.status !== 200) continue;
          const detailJson = JSON.parse(detailRes.body);
          const chapters = Array.isArray(detailJson?.chapters) ? detailJson.chapters : [];
          if (chapters.length > 0 && chapters[0]?.id) {
            testComicId = String(item.id);
            testEpId = String(chapters[0].id);
            break;
          }
          if (!testComicId) {
            testComicId = String(item.id);
            testEpId = "1";
          }
        }
      }
    } catch (e) {
      return { ok: false, message: `校验请求失败：${e && e.message ? e.message : String(e)}` };
    }
    if (!testComicId) {
      return { ok: false, message: "无法获取测试章节以校验 Cookie" };
    }
    try {
      const readerRes = await Network.get(
        `${Hikarinagi.BASE_URL}/api/pages/mangas/reader/${testComicId}/${testEpId}`,
        {
          ...baseHeaders,
          Referer: `${Hikarinagi.BASE_URL}/mangas/${testComicId}/read/${testEpId}`,
          "cache-time": "no",
        }
      );
      if (readerRes.status === 401) {
        return {
          ok: false,
          message: "Cookie 无效或未包含登录凭证（HTTP 401），请确认已复制完整 Cookie",
        };
      }
      if (readerRes.status === 200 || readerRes.status === 404) {
        return { ok: true, message: "Cookie 验证有效，已同步登录态" };
      }
      return { ok: false, message: `校验返回 HTTP ${readerRes.status}` };
    } catch (e) {
      return { ok: false, message: `校验失败：${e && e.message ? e.message : String(e)}` };
    }
  }

  init() {
    this._syncConfiguredCookies();
  }

  settings = {
    cookie: {
      title: "登录 Cookie（用于 Web/CLI 或手动导入，格式：name1=val1; name2=val2，从浏览器请求头复制）",
      type: "input",
      default: "",
    },
    verifyCookie: {
      title: "验证/同步 Cookie（保存上方 Cookie 后可同步并验证章节阅读权限）",
      type: "callback",
      buttonText: "验证/同步 Cookie",
      callback: async () => {
        const raw = String(this._readSetting("cookie", "") || "").trim();
        let existingCookies = [];
        try {
          existingCookies = (await Network.getCookies(Hikarinagi.BASE_URL)) || [];
        } catch (e) {}
        if (!raw && existingCookies.length === 0 && !this.loadData("_active_cookie")) {
          UI.showMessage("未检测到 Cookie，请先在上方填写 Cookie 或在账号管理中使用 WebView / Cookie 登录");
          return;
        }
        if (raw) {
          const pairs = this._parseCookiePairs(raw);
          if (pairs.length === 0) {
            UI.showMessage("Cookie 格式无效，请输入 name=value; ... 格式");
            return;
          }
          this._syncConfiguredCookies(true);
        } else {
          this._syncConfiguredCookies(true);
        }
        if (this._isWeb) {
          UI.showMessage("已保存 Cookie 配置（注意：Web 端浏览器会限制脚本携带 Cookie 头，若 401 请改用桌面/Android 端）");
          return;
        }
        const check = await this._verifyAuthSession();
        UI.showMessage(check.message);
      },
    },
    logoutAction: {
      title: "退出登录/清除 Cookie",
      type: "callback",
      buttonText: "退出登录/清除 Cookie",
      callback: () => {
        this.account.logout();
        UI.showMessage("已退出登录并清除 Hikarinagi Cookie");
      },
    },
  };

  account = {
    loginWithWebview: {
      url: `${Hikarinagi.BASE_URL}/login`,
      checkStatus: (url) => {
        return url.startsWith(Hikarinagi.BASE_URL) && !url.includes("/login");
      },
      onLoginSuccess: () => {
        this.deleteData("_cleared_cookie_val");
        this.deleteData("_active_cookie");
        this.saveData("_last_setting_cookie", String(this._readSetting("cookie", "") || "").trim());
      },
    },
    loginWithCookies: {
      fields: ["Cookie (name1=val1; name2=val2)"],
      validate: async (values) => {
        const raw = Array.isArray(values) ? String(values[0] || "").trim() : "";
        const pairs = this._parseCookiePairs(raw);
        if (pairs.length === 0) return false;
        this._setCookiesOnStore(pairs);
        const check = await this._verifyAuthSession(true);
        if (check.ok) {
          this.deleteData("_cleared_cookie_val");
          this.saveData("_last_setting_cookie", String(this._readSetting("cookie", "") || "").trim());
          this.saveData("_active_cookie", raw);
          return true;
        }
        this._fallbackCookieHeader = "";
        try {
          Network.deleteCookies(Hikarinagi.BASE_URL);
        } catch (e) {}
        return false;
      },
    },
    logout: () => {
      const settingCookie = String(this._readSetting("cookie", "") || "").trim();
      this.saveData("_cleared_cookie_val", settingCookie);
      this.saveData("_last_setting_cookie", settingCookie);
      this.deleteData("_active_cookie");
      this._fallbackCookieHeader = "";
      try {
        Network.deleteCookies(Hikarinagi.BASE_URL);
      } catch (e) {}
    },
  };

  get _headers() {
    this._syncConfiguredCookies();
    const h = {
      "User-Agent": Hikarinagi.DEFAULT_UA,
      Referer: `${Hikarinagi.BASE_URL}/mangas`,
      Accept: "application/json",
    };
    if (this._fallbackCookieHeader) {
      h.Cookie = this._fallbackCookieHeader;
    }
    return h;
  }

  _resolveCover(item) {
    const src = item?.covers?.[0]?.media?.src;
    if (!src) return "";
    return src.startsWith("http") ? src : `${Hikarinagi.IMAGE_BASE_URL}/${src}`;
  }

  _parseBrowseItem(item) {
    return new Comic({
      id: String(item.id),
      title: item.name_cn || item.name || "",
      cover: this._resolveCover(item),
      description: item.summary || "",
    });
  }

  async _fetchBrowse(page, params = {}) {
    const q = [`page=${page || 1}`, "page_size=24"];
    if (params.search) q.push(`search=${encodeURIComponent(params.search)}`);
    if (params.sort) q.push(`sort=${encodeURIComponent(params.sort)}`);
    if (params.region) q.push(`region=${encodeURIComponent(params.region)}`);
    if (params.audience) q.push(`audience=${encodeURIComponent(params.audience)}`);
    if (params.status) q.push(`status=${encodeURIComponent(params.status)}`);
    if (params.decade) q.push(`decade=${encodeURIComponent(params.decade)}`);
    if (params.magazine_id) q.push(`magazine_id=${encodeURIComponent(params.magazine_id)}`);

    const res = await Network.get(
      `${Hikarinagi.BASE_URL}/api/pages/mangas/browse?${q.join("&")}`,
      this._headers
    );
    if (res.status !== 200) {
      throw new Error(`HTTP ${res.status}`);
    }
    const json = JSON.parse(res.body);
    const items = Array.isArray(json?.list?.items) ? json.list.items : [];
    const meta = json?.list?.meta || {};
    const totalPages = Number(meta.total_pages || 1);
    return {
      comics: items.map((item) => this._parseBrowseItem(item)),
      maxPage: Math.max(totalPages, 1),
    };
  }

  explore = [
    {
      title: "热门",
      type: "multiPageComicList",
      load: async (page) => {
        return await this._fetchBrowse(page, { sort: "heat:desc" });
      },
    },
    {
      title: "最近更新",
      type: "multiPageComicList",
      load: async (page) => {
        return await this._fetchBrowse(page, { sort: "latest_chapter_at:desc" });
      },
    },
  ];

  category = {
    title: "Hikarinagi",
    parts: [
      {
        name: "地区",
        type: "fixed",
        categories: [
          { label: "全部", target: { page: "category", attributes: { category: "全部", param: "" } } },
          { label: "日漫", target: { page: "category", attributes: { category: "日漫", param: "region:jp" } } },
          { label: "韩漫", target: { page: "category", attributes: { category: "韩漫", param: "region:kr" } } },
          { label: "国漫", target: { page: "category", attributes: { category: "国漫", param: "region:cn" } } },
          { label: "其他", target: { page: "category", attributes: { category: "其他", param: "region:other" } } },
        ],
      },
      {
        name: "受众",
        type: "fixed",
        categories: [
          { label: "少年", target: { page: "category", attributes: { category: "少年", param: "audience:shonen" } } },
          { label: "青年", target: { page: "category", attributes: { category: "青年", param: "audience:seinen" } } },
          { label: "少女", target: { page: "category", attributes: { category: "少女", param: "audience:shojo" } } },
          { label: "女性", target: { page: "category", attributes: { category: "女性", param: "audience:josei" } } },
        ],
      },
      {
        name: "状态",
        type: "fixed",
        categories: [
          { label: "连载中", target: { page: "category", attributes: { category: "连载中", param: "status:serializing" } } },
          { label: "已完结", target: { page: "category", attributes: { category: "已完结", param: "status:finished" } } },
          { label: "休刊", target: { page: "category", attributes: { category: "休刊", param: "status:paused" } } },
        ],
      },
      {
        name: "年代",
        type: "fixed",
        categories: [
          { label: "2020 年代", target: { page: "category", attributes: { category: "2020 年代", param: "decade:2020s" } } },
          { label: "2010 年代", target: { page: "category", attributes: { category: "2010 年代", param: "decade:2010s" } } },
          { label: "2000 年代", target: { page: "category", attributes: { category: "2000 年代", param: "decade:2000s" } } },
          { label: "更早", target: { page: "category", attributes: { category: "更早", param: "decade:earlier" } } },
        ],
      },
      {
        name: "杂志",
        type: "fixed",
        categories: [
          { label: "週刊少年ジャンプ", target: { page: "category", attributes: { category: "週刊少年ジャンプ", param: "magazine_id:10659" } } },
          { label: "少年ジャンプ＋", target: { page: "category", attributes: { category: "少年ジャンプ＋", param: "magazine_id:10752" } } },
          { label: "週刊少年サンデー", target: { page: "category", attributes: { category: "週刊少年サンデー", param: "magazine_id:10678" } } },
          { label: "週刊少年マガジン", target: { page: "category", attributes: { category: "週刊少年マガジン", param: "magazine_id:10702" } } },
          { label: "カドコミ", target: { page: "category", attributes: { category: "カドコミ", param: "magazine_id:10855" } } },
          { label: "アルファポリス電網浮遊都市", target: { page: "category", attributes: { category: "アルファポリス電網浮遊都市", param: "magazine_id:11315" } } },
          { label: "コミックDAYS", target: { page: "category", attributes: { category: "コミックDAYS", param: "magazine_id:10860" } } },
          { label: "週刊少年チャンピオン", target: { page: "category", attributes: { category: "週刊少年チャンピオン", param: "magazine_id:10724" } } },
          { label: "モーニング", target: { page: "category", attributes: { category: "モーニング", param: "magazine_id:10673" } } },
          { label: "ガンガンONLINE", target: { page: "category", attributes: { category: "ガンガンONLINE", param: "magazine_id:10786" } } },
          { label: "週刊ヤングマガジン", target: { page: "category", attributes: { category: "週刊ヤングマガジン", param: "magazine_id:10754" } } },
          { label: "週刊ヤングジャンプ", target: { page: "category", attributes: { category: "週刊ヤングジャンプ", param: "magazine_id:10687" } } },
        ],
      },
    ],
    enableRankingPage: true,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      const params = {
        sort: (options && options[0]) || "latest_chapter_at:desc",
      };
      if (param && param.includes(":")) {
        const [k, v] = param.split(":");
        params[k] = v;
      }
      if (options && options[1]) params.region = options[1];
      if (options && options[2]) params.audience = options[2];
      if (options && options[3]) params.status = options[3];
      return await this._fetchBrowse(page, params);
    },
    optionList: [
      {
        label: "排序",
        options: [
          "latest_chapter_at:desc-更新时间(降序)",
          "heat:desc-热度(降序)",
          "created_at:desc-收录时间(降序)",
          "publication_date:desc-发布时间(降序)",
          "name:asc-标题(升序)",
        ],
      },
      {
        label: "地区",
        options: ["-全部", "jp-日漫", "kr-韩漫", "cn-国漫", "other-其他"],
      },
      {
        label: "受众",
        options: ["-全部", "shonen-少年", "seinen-青年", "shojo-少女", "josei-女性"],
      },
      {
        label: "状态",
        options: ["-全部", "serializing-连载中", "finished-已完结", "paused-休刊"],
      },
    ],
    ranking: {
      options: ["heat:desc-热度榜", "latest_chapter_at:desc-最近更新", "created_at:desc-最新收录"],
      load: async (option, page) => {
        return await this._fetchBrowse(page, { sort: option || "heat:desc" });
      },
    },
  };

  search = {
    load: async (keyword, options, page) => {
      const params = {
        search: (keyword || "").trim(),
        sort: (options && options[0]) || "latest_chapter_at:desc",
      };
      if (options && options[1]) params.region = options[1];
      if (options && options[2]) params.audience = options[2];
      if (options && options[3]) params.status = options[3];
      if (options && options[4]) params.decade = options[4];
      return await this._fetchBrowse(page, params);
    },
    optionList: [
      {
        label: "排序",
        options: [
          "latest_chapter_at:desc-更新时间",
          "heat:desc-热度",
          "created_at:desc-收录时间",
          "publication_date:desc-发布时间",
          "name:asc-标题",
        ],
      },
      {
        label: "地区",
        options: ["-全部", "jp-日漫", "kr-韩漫", "cn-国漫", "other-其他"],
      },
      {
        label: "受众",
        options: ["-全部", "shonen-少年", "seinen-青年", "shojo-少女", "josei-女性"],
      },
      {
        label: "状态",
        options: ["-全部", "serializing-连载中", "finished-已完结", "paused-休刊"],
      },
      {
        label: "年代",
        options: ["-全部", "2020s-2020 年代", "2010s-2010 年代", "2000s-2000 年代", "earlier-更早"],
      },
    ],
  };

  comic = {
    loadInfo: async (id) => {
      const res = await Network.get(`${Hikarinagi.BASE_URL}/api/pages/mangas/${id}`, this._headers);
      if (res.status !== 200) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = JSON.parse(res.body);
      const manga = data.manga;
      const peopleMap = {};
      if (Array.isArray(data.people)) {
        for (const p of data.people) {
          if (!p?.role || !p?.person) continue;
          const val = p.person.trans_name || p.person.name;
          if (!val) continue;
          if (!peopleMap[p.role]) peopleMap[p.role] = [];
          if (!peopleMap[p.role].includes(val)) peopleMap[p.role].push(val);
        }
      }

      const tags = new Map();
      const authors = peopleMap.ORIGINAL_CREATOR || peopleMap.AUTHOR || [];
      if (authors.length > 0) tags.set("作者", authors);
      if (Array.isArray(peopleMap.ART) && peopleMap.ART.length > 0) {
        tags.set("作画", peopleMap.ART);
      }
      const statusText =
        manga.serial_status === "SERIALIZING"
          ? "连载中"
          : manga.serial_status === "FINISHED"
            ? "已完结"
            : "未知";
      tags.set("状态", [statusText]);

      const tagNames = [];
      if (Array.isArray(data.tags)) {
        for (const t of data.tags) {
          const n = t?.tag?.name;
          if (n && !tagNames.includes(n)) tagNames.push(n);
        }
      }
      if (tagNames.length > 0) tags.set("标签", tagNames);

      const chapters = new Map();
      const rawChapters = Array.isArray(data.chapters) ? data.chapters : [];
      for (const ch of rawChapters) {
        const chTitle =
          ch.title && ch.title.trim().length > 0
            ? ch.title.trim()
            : ch.chapter_number != null
              ? `第${ch.chapter_number}话`
              : String(ch.id);
        const suffix = ch.page_count ? ` (${ch.page_count}P)` : "";
        chapters.set(String(ch.id), `${chTitle}${suffix}`);
      }

      return new ComicDetails({
        title: manga.name_cn || manga.name || "",
        subTitle: authors.join(" / "),
        cover: this._resolveCover(manga),
        description: manga.summary || "",
        tags,
        chapters,
        updateTime: manga.latest_chapter_at ? String(manga.latest_chapter_at).slice(0, 10) : "",
        url: `${Hikarinagi.BASE_URL}/mangas/${manga.id}`,
      });
    },

    loadEp: async (comicId, epId) => {
      const res = await Network.get(
        `${Hikarinagi.BASE_URL}/api/pages/mangas/reader/${comicId}/${epId}`,
        {
          ...this._headers,
          Referer: `${Hikarinagi.BASE_URL}/mangas/${comicId}/read/${epId}`,
          "cache-time": "no",
        }
      );
      if (res.status === 401) {
        throw new Error(
          this._isWeb
            ? "请先登录 Hikarinagi（Web 端浏览器会拦截手动 Cookie 头，如需阅读受限章节请改用桌面/Android 客户端完成 WebView 或 Cookie 登录）"
            : "请先登录 Hikarinagi（可在「账号登录」中使用 WebView / Cookie 登录，或在「漫画源设置」中填写 Cookie）"
        );
      }
      if (res.status !== 200) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json = JSON.parse(res.body);
      const pages = Array.isArray(json?.manifest?.pages) ? json.manifest.pages : [];
      return {
        images: pages.map(
          (p) =>
            `${Hikarinagi.BASE_URL}/api/v3/reader/mangas/${comicId}/chapters/${epId}/pages/${p.id}/content#${p.id}`
        ),
      };
    },

    onImageLoad: (url, comicId, epId) => {
      const hashIdx = url.indexOf("#");
      const cleanUrl = hashIdx !== -1 ? url.slice(0, hashIdx) : url;
      let pid = hashIdx !== -1 ? url.slice(hashIdx + 1) : "";
      if (!pid) {
        const m = /\/pages\/([^/]+)\/content/.exec(cleanUrl);
        pid = m ? m[1] : "";
      }

      const tokenBytes = new Uint8Array(64);
      for (let i = 0; i < 64; i++) {
        tokenBytes[i] = randomInt(0, 256);
      }
      const tokenB64Url = Convert.encodeBase64(tokenBytes.buffer)
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");

      const keyArr = new Array(32);
      for (let i = 0; i < 32; i++) {
        keyArr[i] = tokenBytes[i] ^ tokenBytes[i + 32];
      }
      const aadStr = `manga:page:${comicId}:${epId}:${pid}`;
      try {
        this._syncConfiguredCookies();
      } catch (e) {}

      const reqHeaders = {
        "User-Agent": Hikarinagi.DEFAULT_UA,
        Origin: Hikarinagi.BASE_URL,
        Referer: `${Hikarinagi.BASE_URL}/mangas/${comicId}/read/${epId}`,
        "Content-Type": "application/json",
      };
      if (this._fallbackCookieHeader) {
        reqHeaders.Cookie = this._fallbackCookieHeader;
      }

      return {
        url: cleanUrl,
        method: "POST",
        headers: reqHeaders,
        data: JSON.stringify({ p: tokenB64Url }),
        onResponse: async (buffer) => {
          return await compute(HIKARI_GCM_DECRYPT_FN, buffer, keyArr, aadStr);
        },
      };
    },

    link: {
      domains: ["www.hikarinagi.org", "hikarinagi.org"],
      linkToId: (url) => {
        const m = /\/mangas\/(\d+)/.exec(url);
        return m ? m[1] : null;
      },
    },
  };
}
