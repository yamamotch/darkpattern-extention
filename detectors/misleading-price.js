
// 4. 割引表示：元価格と割引率の同時表示を検出
function detectMisleadingPrice() {
    const findings = [];

    const originalPrice = document.querySelector(".original-price");
    const discount = document.querySelector(".discount");

    if (originalPrice && discount) {
        findings.push({
            category: "割引・価格表示の確認",
            reason: "元価格と割引率が同時に表示されています。元価格が適正かどうかは、別途価格履歴などとの比較が必要です。",
            evidence: `${originalPrice.textContent.trim().replace(/\s+/g, " ")} / ${discount.textContent.trim()}`
        });
    }

    return findings;
}
