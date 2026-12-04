
// 1. 緊急性：時間制限による購入の促進
function detectUrgency() {
    const findings = [];

    // ページ内のテキストを取得
    const bodyText = document.body.innerText || "";
    const normalizedText = bodyText.replace(/\s+/g, " ");

    // カウントダウン表示を探す
    const countdown = document.querySelector(
        "#countdown, .countdown-time, [class*='countdown']"
    );

    if (countdown && countdown.textContent.trim()) {
        const title =
            document.querySelector(".countdown-title")?.textContent.trim()
            || "カウントダウン表示";

        findings.push({
            category: "緊急性をあおる表示",
            reason: "時間制限によって、利用者に購入を急がせている可能性があります。",
            evidence: `${title}：${countdown.textContent.trim()}`
        });

    } else if (/あと\s*\d+\s*[分秒]|残り時間|終了まで\s*\d+/.test(normalizedText)) {
        const match = normalizedText.match(
            /(?:あと\s*\d+\s*[分秒]|残り時間|終了まで\s*\d+)/
        );

        findings.push({
            category: "緊急性をあおる表示",
            reason: "期限を強調して行動を急がせている可能性があります。",
            evidence: match?.[0] || "時間制限の表現"
        });
    }

    return findings;
}
