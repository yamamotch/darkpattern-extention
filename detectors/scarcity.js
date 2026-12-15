// JSON-LDから商品名と、Offerに記載された在庫情報を取得する。
function getJsonLdStockInfo() {
	const products = [];

	function collect(value) {
		if (!value || typeof value !== "object") return;
		if (Array.isArray(value)) {
			value.forEach(collect);
			return;
		}

		const types = Array.isArray(value["@type"])
			? value["@type"]
			: [value["@type"]];
		if (types.includes("Product")) products.push(value);

		Object.values(value).forEach(child => {
			if (child && typeof child === "object") collect(child);
		});
	}

	document.querySelectorAll('script[type="application/ld+json"]').forEach(script => {
		try {
			collect(JSON.parse(script.textContent));
		} catch {
			// 不正なJSON-LDは無視する。
		}
	});

	return products.map(product => {
		const offers = Array.isArray(product.offers)
			? product.offers
			: [product.offers];

		return {
			name: product.name || "",
			quantities: offers
				.filter(Boolean)
				.map(offer => offer.inventoryLevel?.value)
				.filter(quantity => quantity !== null && quantity !== undefined && quantity !== "" && Number.isFinite(Number(quantity)))
				.map(Number)
		};
	});
}

function normalizeProductName(value) {
	return (value || "").toLowerCase().replace(/\s+/g, "").trim();
}

function matchJsonLdProduct(products, productName) {
	const target = normalizeProductName(productName);
	if (!target) return products.length === 1 ? products[0] : null;

	const matches = products.filter(product => {
		const name = normalizeProductName(product.name);
		return name && (name === target || name.includes(target) || target.includes(name));
	});
	return matches.length === 1 ? matches[0] : null;
}

function getScarcityMethod(text) {
	if (/only\s*\d+\s*(left|remaining)/i.test(text)) return "英語の残数表示";
	if (/low\s*stock|limited\s*stock/i.test(text)) return "英語の在庫僅少表示";
	if (/残り\s*(?:あと\s*)?\d+|あと\s*\d+|残室\s*\d+/i.test(text)) return "具体的な残数表示";
	return "在庫僅少を示す表現";
}

function getDisplayedQuantity(text) {
	const match = text.match(/(?:残り\s*(?:あと\s*)?|あと\s*|残室\s*|only\s*)(\d+)/i);
	return match ? Number(match[1]) : null;
}

function getProductName(element) {
	const container = element.closest("article, .product-card, [itemtype*='Product']");
	return container?.querySelector("h1, h2, h3, [itemprop='name']")?.textContent.trim() || "";
}

function makeFinding({ category, method, productName, pageText, reason, jsonLdQuantity, displayedQuantity }) {
	return {
		category,
		method,
		productName: productName || "商品名を特定できません",
		pageText,
		reason,
		...(jsonLdQuantity != null ? { jsonLdQuantity } : {}),
		...(displayedQuantity != null ? { displayedQuantity } : {})
	};
}

// 一致する数量表示は除外。不一致なら警告し、照合できない場合は表現の検出を返す。
function detectScarcity() {
	const findings = [];
	const stockPattern = /残り\s*(?:あと\s*)?\d+\s*(?:点|個|本|台|枚|件|室|席|名|組|箱|セット)|あと\s*\d+\s*(?:点|個|本|台|枚|件|室|席|名|組|箱|セット)|残室\s*\d+\s*(?:室)?|残りわずか|在庫\s*(?:わずか|僅少)|品薄|only\s*\d+\s*(?:left|remaining)|low\s*stock|limited\s*stock/i;
	const elements = [...document.querySelectorAll("body *")].filter(element => {
		const text = element.innerText?.trim();
		if (!text || !stockPattern.test(text)) return false;
		const style = getComputedStyle(element);
		return style.display !== "none" && style.visibility !== "hidden" && element.getClientRects().length > 0;
	});
	const leafElements = elements.filter(element =>
		!elements.some(other => other !== element && element.contains(other))
	);
	const jsonLdProducts = getJsonLdStockInfo();

	for (const element of leafElements) {
		const text = element.innerText.trim().replace(/\s+/g, " ");
		const match = text.match(stockPattern);
		if (!match) continue;

		const pageText = match[0];
		const displayedQuantity = getDisplayedQuantity(pageText);
		const productName = getProductName(element);
		const jsonLdProduct = matchJsonLdProduct(jsonLdProducts, productName);
		const quantities = jsonLdProduct
			? [...new Set(jsonLdProduct.quantities)]
			: [];

		// JSON-LDの商品在庫数と表示残数を比較できる場合だけ判定する。
		if (displayedQuantity != null && quantities.length === 1) {
			const jsonLdQuantity = quantities[0];
			if (displayedQuantity === jsonLdQuantity) continue;

			findings.push(makeFinding({
				category: "在庫数と違う",
				method: getScarcityMethod(pageText),
				productName,
				pageText,
				displayedQuantity,
				jsonLdQuantity,
				reason: `ページ上の表示から読み取った残数は${displayedQuantity}、商品名が一致するJSON-LDの在庫数は${jsonLdQuantity}です。数が一致していません。`
			}));
			continue;
		}

		findings.push(makeFinding({
			category: "希少性表現あり",
			method: getScarcityMethod(pageText),
			productName,
			pageText,
			displayedQuantity,
			reason: "在庫の少なさを示す表示を検出しましたが、比較できる商品別のJSON-LD在庫数がないため、正誤は照合できません。"
		}));
	}

	return findings;
}
