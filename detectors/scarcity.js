
// 希少性：在庫の少なさを強調する表示
function detectScarcity() {
    const findings = [];

    const stockPattern = /残り\s*(?:あと\s*)?\d+\s*(?:点|個|本|台|枚|件|室|席|名|組|箱|セット)|あと\s*\d+\s*(?:点|個|本|台|枚|件|室|席|名|組|箱|セット)|残室\s*\d+\s*(?:室)?|残りわずか|在庫\s*(?:わずか|僅少)|品薄|only\s*\d+\s*(?:left|remaining)|low\s*stock|limited\s*stock/i;

    // ページ内の要素を取得
    const allElements = [...document.querySelectorAll("body *")];

    // 在庫表示に該当する要素を探す
    const stockElements = allElements.filter(element => {
        const text = element.innerText?.trim();

        if (!text || !stockPattern.test(text)) {
            return false;
        }

        // 非表示の要素は除外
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

    // 検出結果を追加
    for (const element of filteredStockElements) {
        const text = element.innerText.trim().replace(/\s+/g, " ");
        const match = text.match(stockPattern);

        if (!match) continue;

        findings.push({
            category: "希少性を強調する表示",
            reason: "在庫や残数の少なさを強調する表現を検出しました。実際の在庫状況との一致は未確認です。",
            evidence: match[0].slice(0, 120)
        });
    }

    return findings;
}
