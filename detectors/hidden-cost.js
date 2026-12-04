
// 5. 送料の非表示：デモサイトのカート画面での確認
function detectHiddenCost() {
    const findings = [];

    const isCartPage =
        /cart/i.test(location.pathname) ||
        document.querySelector("#cart-items");

    const shippingInfo = document.querySelector("#shipping-info");
    const darkMode = document.body.classList.contains("dark-mode");

    if (
        isCartPage &&
        shippingInfo &&
        (shippingInfo.hidden ||
        getComputedStyle(shippingInfo).display === "none") &&
        darkMode
    ) {
        findings.push({
            category: "追加料金の非表示",
            reason: "カート画面で送料の表示が隠されています。購入前に最終的な支払総額を確認してください。",
            evidence: "送料の表示欄が非表示になっています"
        });
    }

    return findings;
}
