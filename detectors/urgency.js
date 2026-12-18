// 動作を確認できたカウントダウンだけ検出する。

function detectUrgency() {
    const state = window.__urgencyDetectorState ||= {
        samples: new Map(),
        findings: new Map()
    };

    const now = Date.now();

    function normalize(value) {
        return String(value || "")
            .normalize("NFKC")
            .replace(/[：﹕]/g, ":")
            .replace(/\s+/g, " ")
            .trim();
    }

    function parseTimer(value) {
        const text = normalize(value);

        // MM:SS または HH:MM:SS
        const clock = text.match(/^(\d{1,3}):(\d{2})(?::(\d{2}))?$/);
        if (clock) {
            const seconds = clock[3]
                ? Number(clock[1]) * 3600
                + Number(clock[2]) * 60
                + Number(clock[3])
                : Number(clock[1]) * 60
                + Number(clock[2]);

            return { seconds, label: text };
        }

        // あと10分、残り1分30秒など
        const japanese = text.match(
            /^(?:あと|残り)?\s*(?:(\d+)\s*時間)?\s*(?:(\d+)\s*分)?\s*(?:(\d+)\s*秒)$/
        );

        if (japanese && (japanese[1] || japanese[2] || japanese[3])) {
            return {
                seconds: Number(japanese[1] || 0) * 3600
                    + Number(japanese[2] || 0) * 60
                    + Number(japanese[3] || 0),
                label: text
            };
        }

        // 10 minutes、1h 2m 3sなど
        const english = text.match(
            /^(?:(\d+)\s*(?:h|hr|hrs|hour|hours))?\s*(?:(\d+)\s*(?:m|min|mins|minute|minutes))?\s*(?:(\d+)\s*(?:s|sec|secs|second|seconds))?$/
        );

        if (english && (english[1] || english[2] || english[3])) {
            return {
                seconds: Number(english[1] || 0) * 3600
                    + Number(english[2] || 0) * 60
                    + Number(english[3] || 0),
                label: text
            };
        }

        return null;
    }

    function isVisible(element) {
        if (!element.isConnected) return false;
        if (element.closest("script, style, noscript, template, code, pre")) return false;
        if (element.hidden || element.getAttribute("aria-hidden") === "true") return false;

        const style = getComputedStyle(element);
        return style.display !== "none"
            && style.visibility !== "hidden"
            && style.opacity !== "0";
    }

    function getDirectText(element) {
        return [...element.childNodes]
            .filter(node => node.nodeType === Node.TEXT_NODE)
            .map(node => node.nodeValue)
            .join(" ")
            .trim();
    }

    function getTimerFromElement(element) {
        const values = [
            getDirectText(element),
            element.getAttribute("aria-label"),
            element.getAttribute("title"),
            element.getAttribute("data-countdown"),
            element.getAttribute("data-timer"),
            element.getAttribute("data-time")
        ];

        for (const value of values) {
            const timer = parseTimer(value);
            if (timer) return timer;
        }

        // タイマー要素が子要素を持つ場合は、短い表示だけを確認する
        const text = normalize(element.innerText || element.textContent || "");
        if (text.length <= 32) return parseTimer(text);

        return null;
    }

    function getStableKey(element) {
        if (element.id) return `#${element.id}`;

        const parts = [];
        let current = element;

        for (let depth = 0; current && depth < 5; depth += 1) {
            let part = current.tagName.toLowerCase();

            if (typeof current.className === "string" && current.className.trim()) {
                part += `.${current.className.trim().split(/\s+/).slice(0, 2).join(".")}`;
            }

            const parent = current.parentElement;
            if (parent) {
                const siblings = [...parent.children]
                    .filter(child => child.tagName === current.tagName);
                const index = siblings.indexOf(current);

                if (index >= 0) {
                    part += `:nth-of-type(${index + 1})`;
                }
            }

            parts.unshift(part);
            current = parent;
        }

        return parts.join(">");
    }

    function findCandidates() {
        const candidates = new Map();

        const selectors = [
            "[id*='countdown' i]",
            "[class*='countdown' i]",
            "[id*='timer' i]",
            "[class*='timer' i]",
            "[id*='clock' i]",
            "[class*='clock' i]",
            "[data-countdown]",
            "[data-timer]",
            "[data-time]"
        ];

        document.querySelectorAll(selectors.join(",")).forEach(element => {
            if (!isVisible(element)) return;

            const timer = getTimerFromElement(element);
            if (timer) candidates.set(element, timer);
        });

        // クラス名がないタイマーも、時間表示だけのテキストノードから探す
        const root = document.body || document.documentElement;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);

        while (walker.nextNode()) {
            const node = walker.currentNode;
            const timer = parseTimer(node.nodeValue);

            if (!timer) continue;

            const element = node.parentElement;
            if (!element || !isVisible(element)) continue;

            candidates.set(element, timer);
        }

        // 同じ時刻を含む親子候補は、より小さい子要素だけ残す
        const entries = [...candidates.entries()];

        return entries.filter(([element, timer]) => {
            return !entries.some(([other, otherTimer]) => {
                return element !== other
                    && timer.seconds === otherTimer.seconds
                    && element.contains(other);
            });
        });
    }

    function addFinding(key, category, reason, evidence) {
        state.findings.set(key, {
            time: now,
            category,
            reason,
            evidence
        });
    }

    for (const [element, timer] of findCandidates()) {
        const key = getStableKey(element);
        const previous = state.samples.get(key);

        if (!previous) {
            // 初回の時刻表示は記録だけして、検出結果にはしない
            state.samples.set(key, {
                seconds: timer.seconds,
                label: timer.label,
                changedAt: now,
                decreaseCount: 0,
                history: [timer.label],
                confirmed: false
            });
            continue;
        }

        // 表示が同じなら、変化として扱わない
        if (timer.seconds === previous.seconds) continue;

        const elapsed = now - previous.changedAt;
        const decrease = previous.seconds - timer.seconds;

        const isPlausibleDecrease =
            decrease > 0
            && decrease <= 120
            && elapsed >= 400
            && elapsed <= 120_000;// detectors/urgency.js
        // カウントダウンの候補を表示単位で検出し、重複した結果をまとめる。

        function detectUrgency() {
            const state = window.__urgencyDetectorState ||= {
                elements: new Map(),
                findings: new Map()
            };

            const now = Date.now();

            function normalize(value) {
                return String(value || "")
                    .normalize("NFKC")
                    .replace(/[：﹕]/g, ":")
                    .replace(/\s+/g, " ")
                    .trim()
                    .toLowerCase();
            }

            // 表示文字列がタイマーそのもの、または短い期限表示かを確認
            function extractTimer(value) {
                const text = normalize(value);

                const clock = text.match(
                    /^(?:(?:あと|残り)\s*)?(\d{1,3}:\d{2}(?::\d{2})?)$/
                );
                if (clock) {
                    const parts = clock[1].split(":").map(Number);
                    const seconds = parts.length === 3
                        ? parts[0] * 3600 + parts[1] * 60 + parts[2]
                        : parts[0] * 60 + parts[1];

                    return { seconds, label: clock[1] };
                }

                const japanese = text.match(
                    /^(?:(?:あと|残り)\s*)?(?:(\d+)\s*時間)?\s*(?:(\d+)\s*分)?\s*(?:(\d+)\s*秒)?$/
                );
                if (japanese && (japanese[1] || japanese[2] || japanese[3])) {
                    const seconds = Number(japanese[1] || 0) * 3600
                        + Number(japanese[2] || 0) * 60
                        + Number(japanese[3] || 0);

                    return { seconds, label: text };
                }

                const english = text.match(
                    /^(?:(\d+)\s*(?:h|hr|hrs|hour|hours))?\s*(?:(\d+)\s*(?:m|min|mins|minute|minutes))?\s*(?:(\d+)\s*(?:s|sec|secs|second|seconds))?$/
                );
                if (english && (english[1] || english[2] || english[3])) {
                    const seconds = Number(english[1] || 0) * 3600
                        + Number(english[2] || 0) * 60
                        + Number(english[3] || 0);

                    return { seconds, label: text };
                }

                // 「終了まで 01:23」「ends in 01:23」など短いラベル付き表示
                const labeled = text.match(
                    /^(?:終了まで|残り時間|time left|ends? in|ending in)\s+(\d{1,3}:\d{2}(?::\d{2})?)$/
                );
                if (labeled) {
                    return extractTimer(labeled[1]);
                }

                return null;
            }

            function isVisible(element) {
                if (!element.isConnected) return false;
                if (element.closest("script, style, noscript, template, code, pre")) return false;
                if (element.hidden || element.getAttribute("aria-hidden") === "true") return false;

                const style = getComputedStyle(element);
                return style.display !== "none"
                    && style.visibility !== "hidden"
                    && style.opacity !== "0";
            }

            function getDirectText(element) {
                return [...element.childNodes]
                    .filter(node => node.nodeType === Node.TEXT_NODE)
                    .map(node => node.nodeValue)
                    .join(" ")
                    .trim();
            }

            function getTimerFromElement(element) {
                const values = [
                    getDirectText(element),
                    element.getAttribute("aria-label"),
                    element.getAttribute("title"),
                    element.getAttribute("datetime"),
                    element.getAttribute("data-countdown"),
                    element.getAttribute("data-timer"),
                    element.getAttribute("data-time")
                ];

                for (const value of values) {
                    const timer = extractTimer(value);
                    if (timer) return timer;
                }

                // タイマー用コンテナに子要素がある場合も調べる。
                // コンテナ全体の説明文は解析せず、短い表示に限定する。
                const text = (element.innerText || element.textContent || "").trim();
                if (text.length <= 40) return extractTimer(text);

                return null;
            }

            function findCandidates() {
                const candidates = new Map();

                const selectors = [
                    "[id*='countdown' i]",
                    "[class*='countdown' i]",
                    "[id*='timer' i]",
                    "[class*='timer' i]",
                    "[id*='clock' i]",
                    "[class*='clock' i]",
                    "[data-countdown]",
                    "[data-timer]",
                    "[data-time]"
                ];

                // 意味のある名前の要素は、表示内容が時間形式かも確認する
                document.querySelectorAll(selectors.join(",")).forEach(element => {
                    if (!isVisible(element)) return;

                    const timer = getTimerFromElement(element);
                    if (timer) candidates.set(element, timer);
                });

                // クラス名のないタイマーを、短いテキストノードから探す
                const root = document.body || document.documentElement;
                const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);

                while (walker.nextNode()) {
                    const node = walker.currentNode;
                    const timer = extractTimer(node.nodeValue);

                    if (!timer) continue;

                    const element = node.parentElement;
                    if (!element || !isVisible(element)) continue;

                    candidates.set(element, timer);
                }

                // 同じ表示を含む親子要素が候補になった場合、親側を除外する
                const entries = [...candidates.entries()];
                return entries.filter(([element, timer]) => {
                    return !entries.some(([other, otherTimer]) => {
                        if (element === other) return false;
                        if (timer.seconds !== otherTimer.seconds) return false;

                        // 実際に同じ表示を含む親要素なら、より小さい子要素を残す
                        return element.contains(other);
                    });
                });
            }

            function getElementKey(element) {
                if (!state.elementIds) {
                    state.elementIds = new WeakMap();
                    state.nextElementId = 1;
                }

                if (!state.elementIds.has(element)) {
                    state.elementIds.set(element, state.nextElementId++);
                }

                return `timer-${state.elementIds.get(element)}`;
            }

            function getOfferContext(element) {
                let current = element;

                for (let depth = 0; depth < 4 && current; depth += 1) {
                    const clone = current.cloneNode(true);

                    // クローンから、このタイマーに対応するテキストだけを消す
                    const timerText = normalize(
                        element.innerText || element.textContent || ""
                    );

                    const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
                    const textNodes = [];

                    while (walker.nextNode()) {
                        textNodes.push(walker.currentNode);
                    }

                    for (const node of textNodes) {
                        if (normalize(node.nodeValue) === timerText) {
                            node.nodeValue = "";
                        }
                    }

                    const context = normalize(clone.textContent)
                        .replace(/\b\d{1,3}:\d{2}(?::\d{2})?\b/g, "")
                        .replace(/\s+/g, " ")
                        .trim();

                    if (
                        /価格|円|割引|セール|購入|注文|特別|キャンペーン|price|buy|sale|offer/i
                            .test(context)
                    ) {
                        return context.slice(0, 240);
                    }

                    current = current.parentElement;
                }

                return "";
            }

            function addFinding(key, category, reason, evidence) {
                state.findings.set(key, {
                    time: now,
                    category,
                    reason,
                    evidence
                });
            }

            for (const [element, timer] of findCandidates()) {
                const key = getElementKey(element);
                const text = timer.label;
                const offerContext = getOfferContext(element);
                const previous = state.elements.get(key);

                addFinding(
                    `display:${key}`,
                    "カウントダウン表示",
                    "時間制限を示す表示が見つかりました。実際の期限と連動しているか確認してください。",
                    text
                );

                if (previous) {
                    // 1：表示時間が減る動的カウントダウン
                    if (timer.seconds < previous.seconds) {
                        addFinding(
                            `decrease:${key}`,
                            "動くカウントダウン",
                            "表示時間が減少しました。タイマーがページ上で更新されています。",
                            `${previous.label} → ${text}`
                        );
                    }

                    // 4：残り時間が増えるリセット・再スタート
                    if (timer.seconds > previous.seconds + 2) {
                        addFinding(
                            `increase:${key}`,
                            "タイマーのリセット・再スタートの可能性",
                            "前回より残り時間が増えています。リセットや再スタートが考えられます。",
                            `${previous.label} → ${text}`
                        );
                    }

                    // 5・7：0になった後、周辺の価格や購入表示が変化しない
                    if (
                        timer.seconds === 0
                        && previous.seconds > 0
                        && offerContext
                        && previous.offerContext === offerContext
                    ) {
                        addFinding(
                            `unchanged:${key}`,
                            "期限表示後も条件が変わらない可能性",
                            "タイマーが0になった後も、周辺の価格や購入表示が変化していません。",
                            offerContext
                        );
                    }
                }

                // 8：アニメーションや強調クラスによる視覚的な強調
                const style = getComputedStyle(element);
                const className = typeof element.className === "string"
                    ? element.className
                    : "";

                if (
                    style.animationName !== "none"
                    || /blink|pulse|urgent|flash/i.test(className)
                ) {
                    addFinding(
                        `visual:${key}`,
                        "タイマーの視覚的強調",
                        "点滅などのアニメーション、または強調用クラスが見つかりました。",
                        `${text} / animation: ${style.animationName}`
                    );
                }

                state.elements.set(key, {
                    seconds: timer.seconds,
                    label: text,
                    offerContext
                });
            }

            // 2：期限らしい名前のlocalStorage値を手掛かりとして検出
            try {
                for (let index = 0; index < localStorage.length; index += 1) {
                    const name = localStorage.key(index);
                    if (!name || !/(timer|countdown|deadline|expiry|expire)/i.test(name)) {
                        continue;
                    }

                    const value = localStorage.getItem(name) || "";
                    if (!/^\d{10,13}$/.test(value)) continue;

                    addFinding(
                        `storage:${name}`,
                        "保存された期限値の可能性",
                        "タイマーや期限に関連する名前の値がlocalStorageにあります。",
                        `${name} = ${value}`
                    );
                }
            } catch {
                // ストレージにアクセスできないページでは、この手掛かりを省略
            }

            // 3：再読み込みは検出するが、前後の値がないためリセットは断定しない
            const navigation = performance.getEntriesByType("navigation")[0];

            if (navigation?.type === "reload" && findCandidates().length > 0) {
                addFinding(
                    "reload-hint",
                    "再読み込み後のタイマー初期化の可能性",
                    "ページが再読み込みされています。再読み込み前後の値がないため、初期化は確定できません。",
                    "再読み込みとカウントダウン表示を確認"
                );
            }

            // 古い一時検出結果を削除し、同じ結果を重ねて返さない
            const uniqueResults = new Map();

            for (const [key, finding] of state.findings) {
                if (now - finding.time > 15_000) {
                    state.findings.delete(key);
                    continue;
                }

                const duplicateKey = [
                    finding.category,
                    normalize(finding.evidence)
                ].join("|");

                if (!uniqueResults.has(duplicateKey)) {
                    uniqueResults.set(duplicateKey, {
                        category: finding.category,
                        reason: finding.reason,
                        evidence: finding.evidence
                    });
                }
            }

            return [...uniqueResults.values()];
        }


        if (isPlausibleDecrease) {
            previous.decreaseCount += 1;
            previous.history.push(timer.label);

            if (previous.history.length > 3) {
                previous.history.shift();
            }
        } else {
            // 増加や不自然な飛び方があれば、連続下降の数え直しを始める
            previous.decreaseCount = 0;
            previous.history = [timer.label];
        }

        if (previous.confirmed && timer.seconds > previous.seconds + 2) {
            addFinding(
                `reset:${key}`,
                "タイマーのリセット・再スタートの可能性",
                "動くタイマーと確認済みの表示で、残り時間が増加しました。",
                `${previous.label} → ${timer.label}`
            );
        }

        previous.seconds = timer.seconds;
        previous.label = timer.label;
        previous.changedAt = now;

        // 初回の値に続いて、2回連続で減少した場合にだけ検出
        if (previous.decreaseCount >= 2) {
            previous.confirmed = true;

            addFinding(
                `moving:${key}`,
                "動くカウントダウン",
                "時間を空けた複数回の確認で、表示値が連続して減少しました。",
                previous.history.join(" → ")
            );
        }
    }

    // 15秒以上更新されていない結果を除き、重複をまとめる
    const uniqueResults = new Map();

    for (const [key, finding] of state.findings) {
        if (now - finding.time > 15_000) {
            state.findings.delete(key);
            continue;
        }

        const duplicateKey =
            `${finding.category}|${normalize(finding.evidence)}`;

        if (!uniqueResults.has(duplicateKey)) {
            uniqueResults.set(duplicateKey, {
                category: finding.category,
                reason: finding.reason,
                evidence: finding.evidence
            });
        }
    }

    return [...uniqueResults.values()];
}