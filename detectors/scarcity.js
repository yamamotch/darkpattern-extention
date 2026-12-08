
// JSON-LDから商品情報・在庫情報を取得
function getJsonLdStockInfo() {
    const products = [];
    const scripts = document.querySelectorAll(
        'script[type="application/ld+json"]'
    );

    function collectProducts(data) {
        if (!data || typeof data !== "object") return;

        if (Array.isArray(data)) {
            data.forEach(collectProducts);
            return;
        }

        const types = Array.isArray(data["@type"])
            ? data["@type"]
            : [data["@type"]];

        if (types.includes("Product")) {
            products.push(data);
        }

        // @graphなどの入れ子も調べる
        Object.values(data).forEach(value => {
            if (value && typeof value === "object") {
                collectProducts(value);
            }
        });
    }

    scripts.forEach(script => {
        try {
            const data = JSON.parse(script.textContent);
            collectProducts(data);
        } catch (error) {
            // JSONとして読み取れないデータはスキップ
        }
    });

    return products.map(product => {
        const offers = Array.isArray(product.offers)
            ? product.offers
            : [product.offers];

        return {
            name: product.name || "商品名不明",
            availability: offers
                .filter(Boolean)
                .map(offer => ({
                    status: offer.availability
                        ? offer.availability.split("/").pop()
                        : null,
                    quantity: offer.inventoryLevel?.value ?? null
                }))
        };
    });
}


// JSON-LDの商品情報と画面上の商品を照合
function matchJsonLdProduct(products) {
    if (products.length === 1) {
        return products[0];
    }

    const heading = document.querySelector("h1")?.textContent
        ?.trim().toLowerCase();

    const title = document.title.toLowerCase();

    if (!heading && !title) return null;

    const matched = products.filter(product => {
        const name = product.name.toLowerCase();

        return (
            (heading && (name.includes(heading) || heading.includes(name))) ||
            (title && title.includes(name))
        );
    });

    return matched.length === 1 ? matched[0] : null;
}


// 希少性：在庫の少なさを強調する表示
function detectScarcity() {
    const findings = [];

    const stockPattern =
        /残り\s*(?:あと\s*)?\d+\s*(?:点|個|本|台|枚|件|室|席|名|組|箱|セット)|あと\s*\d+\s*(?:点|個|本|台|枚|件|室|席|名|組|箱|セット)|残室\s*\d+\s*(?:室)?|残りわずか|在庫\s*(?:わずか|僅少)|品薄|only\s*\d+\s*(?:left|remaining)|low\s*stock|limited\s*stock/i;

    // 画面上の表示を取得
    const allElements = [...document.querySelectorAll("body *")];

    const stockElements = allElements.filter(element => {
        const text = element.innerText?.trim();

        if (!text || !stockPattern.test(text)) {
            return false;
        }

        const style = getComputedStyle(element);

        if (
            style.display === "none" ||
            style.visibility === "hidden" ||
            element.getClientRects().length === 0
        ) {
            return false;
        }

        return true;
    });

    // 親要素と子要素の重複検出を防ぐ
    const filteredStockElements = stockElements.filter(element => {
        return !stockElements.some(other =>
            other !== element && element.contains(other)
        );
    });

    // JSON-LDから在庫情報を取得
    const jsonLdProducts = getJsonLdStockInfo();
    const matchedProduct = matchJsonLdProduct(jsonLdProducts);

    // 画面表示とJSON-LDを照合
    for (const element of filteredStockElements) {
        const text = element.innerText.trim().replace(/\s+/g, " ");
        const match = text.match(stockPattern);

        if (!match) continue;

        let verification = "JSON-LDの在庫情報を確認できません。";
        let reason = "在庫の少なさを強調する表現を検出しました。実際の在庫状況は確認できません。";

        if (matchedProduct && matchedProduct.availability.length > 0) {
            const statuses = matchedProduct.availability
                .map(offer => offer.status)
                .filter(Boolean);

            if (statuses.includes("OutOfStock") || statuses.includes("SoldOut")) {
                verification = "JSON-LDでは在庫切れと表示されています。";
                reason = "画面上では在庫があるように表示されていますが、構造化データでは在庫切れとなっています。情報に矛盾がある可能性があります。";

            } else if (
                statuses.includes("InStock") ||
                statuses.includes("LimitedAvailability")
            ) {
                verification = `JSON-LDの在庫状態：${statuses.join(", ")}`;
                reason = "構造化データ上では在庫がある状態です。ただし、具体的な在庫数量までは確認できません。";

            } else {
                verification = `JSON-LDの在庫状態：${statuses.join(", ")}`;
                reason = "在庫情報は取得できましたが、画面表示との一致は判断できません。";
            }
        }

        findings.push({
            category: "希少性を強調する表示",
            reason,
            evidence: `${match[0]} / ${verification}`
        });
    }

    return findings;
}
