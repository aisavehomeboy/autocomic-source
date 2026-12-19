class ComicWalker extends ComicSource {
  name = "カドコミ";
  key = "comic_walker";
  version = "1.0.2";
  minAppVersion = "1.6.0";
  url =
    "https://cdn.jsdelivr.net/gh/aisavehomeboy/autocomic-source@main/comic_walker.js";

  api_key = "ytBrdQ2ZYdRQguqEusVLxQVUgakNnVht";

  latestVersion = "1.7.1";

  api_base = "https://mobileapp.comic-walker.com";

  get headers() {
    const version = this.latestVersion || "1.7.1";
    const headers = {
      "X-API-Environment-Key": this.api_key,
      "User-Agent": `BookWalkerApp/${version} (Android 13)`,
      "Content-Type": "application/json"
    };
    const token = this.loadData("token");
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    return headers;
  }

  async refreshToken() {
    const res = await this.request(
      `${this.api_base}/v1/users`,
      this.headers,
      "POST",
      undefined,
      false,
    );

    const token = res?.resources?.access_token;
    if (!token) {
      throw new Error("カドコミ: failed to obtain access_token from /v1/users");
    }
    this.saveData("token", token);
    return token;
  }

  parseResponse(response, url) {
    const status = Number(response?.status ?? 0);
    const body = typeof response?.body === "string" ? response.body : "";
    const trimmed = body.trim();
    const isHtml = /^<!doctype html|^<html|^<head|^<body|<title>/i.test(trimmed);

    if (status === 204) {
      return { status, parsed: response, isHtml: false };
    }

    if (!trimmed) {
      if (status < 200 || status >= 300) {
        throw new Error(`カドコミ request failed (HTTP ${status}): empty response from ${url}`);
      }
      throw new Error(`カドコミ request failed (HTTP ${status}): empty JSON body from ${url}`);
    }

    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch (_) {
      const detail = isHtml
        ? "non-JSON HTML response (upstream block or gateway error)"
        : `non-JSON response: ${trimmed.slice(0, 120)}`;
      throw new Error(`カドコミ request failed (HTTP ${status}): ${detail} (${url})`);
    }

    return { status, parsed, isHtml };
  }

  async sendHttp(url, headers, method, data) {
    if (method === "GET") {
      return await Network.get(url, headers);
    }
    if (method === "POST") {
      return await Network.post(url, headers, data);
    }
    throw new Error(`Unsupported method: ${method}`);
  }

  async request(url, headers, method = "GET", data, allowRetry = true) {
    let response = await this.sendHttp(url, headers, method, data);
    if (response.status === 204) {
      return response;
    }

    let { status, parsed } = this.parseResponse(response, url);
    if (
      allowRetry &&
      (parsed?.code === "invalid_request_parameter" ||
        parsed?.code === "free_daily_reward_quota_exceeded" ||
        parsed?.code === "unauthorized")
    ) {
      await this.refreshToken();
      response = await this.sendHttp(url, this.headers, method, data);
      if (response.status === 204) {
        return response;
      }
      ({ status, parsed } = this.parseResponse(response, url));
    }

    if (parsed?.code === "upgrade_required") {
      throw new Error(
        `カドコミ rejected app version (${this.latestVersion || "unknown"}): ${parsed.message || "upgrade_required"}. Note: Web browsers forbid custom User-Agent headers, which may trigger this error.`,
      );
    }

    if (status < 200 || status >= 300) {
      const codePart = parsed?.code ? ` (${parsed.code})` : "";
      const msgPart = parsed?.message ? `: ${parsed.message}` : "";
      throw new Error(`カドコミ HTTP ${status}${codePart}${msgPart}`);
    }

    return parsed;
  }

  async init() {
    const itunes_api = "https://itunes.apple.com/lookup?bundleId=jp.co.bookwalker.cwapp.ios&country=jp";

    try {
      const resp = await Network.get(itunes_api);
      if (resp && resp.status == 200 && typeof resp.body === "string") {
        const response = JSON.parse(resp.body);
        const version = response?.results?.[0]?.version;
        if (typeof version === "string" && version.trim()) {
          this.latestVersion = version.trim();
        }
      }
    } catch (_) {
      // Keep the bundled fallback version when iTunes lookup fails or is blocked (e.g. Web CORS).
    }

    try {
      await this.refreshToken();
    } catch (_) {
      // The anonymous token service may be temporarily unavailable.
      // Defer the failure until a request actually needs authentication.
    }
  }

  explore = [
    {
      title: "カドコミ",
      type: "singlePageWithMultiPart",
      load: async () => {
        const res = await this.request(
          `${this.api_base}/v2/screens/home`,
          this.headers,
        );
        const resources = res?.resources;
        if (!resources || typeof resources !== "object") {
          throw new Error("カドコミ home response missing resources");
        }

        const result = {};

        const newArrivals = (Array.isArray(resources.new_arrival_comics) ? resources.new_arrival_comics : []).map((item) =>
          new Comic({
            id: item.id,
            title: item.title,
            cover: item.thumbnail_1x1 || "",
            tags: item.comic_labels?.map((l) => l.name) || [],
          }),
        );
        result["今日の更新"] = newArrivals;

        const attention = (Array.isArray(resources.attention_comics) ? resources.attention_comics : []).map((item) =>
          new Comic({
            id: item.comic_id,
            title: item.title,
            cover: item.image_url || "",
            tags: item.comic_labels?.map((l) => l.name) || [],
          }),
        );
        result["注目作品"] = attention;

        for (const pickup of Array.isArray(resources.pickup_comics) ? resources.pickup_comics : []) {
            const comics = (Array.isArray(pickup.comics) ? pickup.comics : []).map((item) =>
                new Comic({
                    id: item.id,
                    title: item.title,
                    cover: item.thumbnail_1x1 || "",
                    tags: item.comic_labels?.map((l) => l.name) || [],
                }),
            );
            result[pickup.name] = comics;
        }

        const newSerialization = (Array.isArray(resources.new_serialization_comics) ? resources.new_serialization_comics : []).map((item) =>
            new Comic({
                id: item.id,
                title: item.title,
                cover: item.thumbnail_1x1 || "",
                tags: item.comic_labels?.map((l) => l.name) || [],
            }),
        );
        result["新連載"] = newSerialization;


        return result;
      },
    },
  ];

  search = {
    load: async (keyword, _, page) => {
      const currentPage = page || 1;
      const res = await this.request(
        `${this.api_base}/v1/search/comics?keyword=${encodeURIComponent(keyword || "")}&limit=20&offset=${
          (currentPage - 1) * 20
        }`,
        this.headers,
      );
      const items = Array.isArray(res?.resources) ? res.resources : [];

      const comics = items.map((item) =>
        new Comic({
          id: item.id,
          title: item.title,
          cover: item.thumbnail_1x1 || "",
          tags: [
            ...(item.authors?.map((a) => a.name) || []),
            ...(item.comic_labels?.map((l) => l.name) || []),
          ],
        })
      );
      const pageInfo = {
        hasNextPage: items.length === 20,
        endCursor: null,
      };

      return {
        comics,
        maxPage: pageInfo.hasNextPage ? currentPage + 1 : currentPage,
        endCursor: pageInfo.endCursor,
      };
    },
  };

  comic = {
    loadInfo: async (id) => {
      const res = await this.request(
        `${this.api_base}/v2/screens/comics/${id}`,
        this.headers,
      );
      const detail = res.resources.detail;

      const totalCount = res.resources.episode_total_count || 0;
      let episodes = { resources: [] };
      for (let offset = 0; offset < totalCount; offset += 100) {
        const chunk = await this.request(
          `${this.api_base}/v1/comics/${id}/episodes?offset=${offset}&limit=100&sort=asc`,
          this.headers,
        );
        episodes.resources.push(...(chunk.resources || []));
      }

      const tags = new Map();

      if (detail.authors) {
        detail.authors.forEach((a) => {
          if (!tags.has(a.role)) tags.set(a.role, []);
          tags.get(a.role).push(a.name);
        });
      }

      if (detail.comic_labels) {
        detail.comic_labels.forEach((l) => {
          if (!tags.has("Labels")) tags.set("Labels", []);
          tags.get("Labels").push(l.name);
        });
      }

      if (detail.tags) {
        detail.tags.forEach((t) => {
          if (!tags.has(t.type)) tags.set(t.type, []);
          tags.get(t.type).push(t.name);
        });
      }

      const chapters = new Map();
      for (const ep of episodes.resources) {
        let canRent = false;
        const plans = (ep.plans || []).filter((plan) =>
      plan.type !== "paid"
        );
        if (Array.isArray(plans) && plans.length > 0) {
      canRent = true;
        }
        const title = canRent ? ep.title : `❌ ${ep.title}`;
        chapters.set(ep.id, title);
      }

      return new ComicDetails({
        title: detail.title,
        subtitle: detail.authors?.map((a) => a.name).join("・") || "",
        cover: detail.thumbnail_1x1 || "",
        description: detail.story?.replace(/<br\s*\/?>/gi, "\n") || "",
        tags,
        chapters,
        updateTime: detail.next_update_at,
        url: detail.share_url,
        maxPage: totalCount,
      });
    },

    loadEp: async (comicId, epId) => {
      let detail = await this.request(
        `${this.api_base}/v1/episodes/${epId}`,
        this.headers,
      );
      const plans = (detail.plans || []).filter((plan) =>
        // plan.type !== "daily_video_free" &&
        plan.type !== "paid"
      );
      if (
        !Array.isArray(plans) ||
        plans.length === 0
      ) {
        throw new Error("No available rental plans after filtering");
      }
      console.log(plans);
      const freePlan = plans.find((plan) => plan.type === "free");
      if (!freePlan) {
        const plan = plans[randomInt(0, plans.length - 1)];
        await this.request(
          `${this.api_base}/v1/users/me/rental_episodes`,
          this.headers,
          "POST",
          { episode_id: epId, reading_method: plan.type },
        );
      }
      let res = await this.request(
        `${this.api_base}/v1/screens/comics/${comicId}/episodes/${epId}/viewer`,
        this.headers,
      );
      const manuscripts = res.resources.manuscripts || [];
      return {
        images: manuscripts.map((m) =>
          `${m.drm_image_url}&drm_hash=${m.drm_hash}`
        ),
      };
    },

    onImageLoad: (url) => {
      let drm_hash = null;
      let cleanUrl = url;
      const drmHashMatch = url.match(/[?&]drm_hash=([^&]+)/);
      if (drmHashMatch) {
        drm_hash = decodeURIComponent(drmHashMatch[1]);
        cleanUrl = url.replace(/([?&])drm_hash=[^&]+(&)?/, (match, p1, p2) => {
          if (p2) return p1;
          return "";
        }).replace(/[?&]$/, "");
      }
      cleanUrl = cleanUrl.replace(/([?&])weight=[^&]+(&)?/, (match, p1, p2) => {
        if (p2) return p1;
        return "";
      }).replace(/[?&]$/, "");

      cleanUrl = cleanUrl.replace(/([?&])height=[^&]+(&)?/, (match, p1, p2) => {
        if (p2) return p1;
        return "";
      }).replace(/[?&]$/, "");

      if (!drm_hash || drm_hash.length < 2) {
        throw new Error(
          "drm_hash must be at least 2 characters long",
        );
      }
      var version = drm_hash.slice(0, 2);
      if (version !== "01") {
        throw new Error("Unsupported version: " + version);
      }
      var key_part = drm_hash.slice(2);
      if (key_part.length < 16) {
        throw new Error(
          "Key part must be 16 characters long (8 hex numbers)",
        );
      }
      var key = [];
      for (var i = 0; i < 8; i++) {
        key.push(parseInt(key_part.slice(i * 2, i * 2 + 2), 16));
      }

      const keyArray = key;
      const onResponseScript = `function (buffer) {
  var key = [${keyArray.join(',')}];
  var view = new Uint8Array(buffer);
  for (var i = 0; i < view.length; i++) {
    view[i] ^= key[i % key.length];
  }
  return buffer;
}`;
      return {
        url: cleanUrl,
        headers: this.headers,
        onResponse: async (buffer)  => {
          return await compute(onResponseScript, buffer);
        }
      };
    },

    onClickTag: (namespace, tag) => {
      if (
        namespace === "漫画" || namespace === "原作" ||
        namespace === "キャラクター原案" || namespace === "著者"
      ) {
        return {
          action: "search",
          keyword: tag,
          param: null,
        };
      }
      throw "未支持此类Tag检索";
    },
  };
}
