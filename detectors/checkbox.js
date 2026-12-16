// 初期状態でチェック済みのチェックボックスを検出する。
function detectCheckbox() {
    const findings = [];

    const checkboxes = document.querySelectorAll(
        'input[type="checkbox"]'
    );

    for (const checkbox of checkboxes) {
        // HTML上の初期状態が未チェックなら対象外
        if (!checkbox.defaultChecked) continue;

        // 非表示のチェックボックスは対象外
        const style = getComputedStyle(checkbox);
        if (
            style.display === "none" ||
            style.visibility === "hidden" ||
            checkbox.getClientRects().length === 0
        ) {
            continue;
        }

        // チェックボックスに対応する説明テキストを取得
        const label =
            checkbox.labels?.[0] ||
            checkbox.closest("label");

        const labelText = label?.textContent
            .trim()
            .replace(/\s+/g, " ");

        findings.push({
            category: "事前選択チェックボックス",
            method: "初期状態でチェック済み",
            pageText:
                labelText ||
                checkbox.name ||
                checkbox.id ||
                "説明テキストを特定できません",
            reason:
                "チェックボックスが初期状態で選択されています。ユーザーが明示的に選んでいない場合も、選択された状態で送信される可能性があります。"
        });
    }

    return findings;
}