const ruijieDialog = document.querySelector("#ruijie-dialog");
const ruijieChat = document.querySelector("#ruijie-chat");
const ruijieStarters = document.querySelector("#ruijie-starters");
const ruijieMessages = document.querySelector("#ruijie-messages");
const ruijieStatus = document.querySelector("#ruijie-status");
const ruijieForm = document.querySelector("#ruijie-form");
const ruijieInput = document.querySelector("#ruijie-question");
const ruijieSend = document.querySelector("#ruijie-send");
const ruijieStarterButtons = ruijieStarters.querySelectorAll("button");
const workerURL = new URL(document.querySelector("#puzzle-dialog").dataset.api, document.baseURI);
const ruijieEndpoint = new URL("ask-ruijie", workerURL);

let ruijieHistory = [];
let ruijiePending = false;

function showRuijieStatus(text) {
    ruijieStatus.textContent = text;
    ruijieStatus.hidden = !text;
    ruijieChat.scrollTop = ruijieChat.scrollHeight;
}

function appendRuijieMessage(label, labelZh, text, isUser = false, sources = []) {
    const message = document.createElement("p");
    const sender = document.createElement("strong");
    message.className = isUser ? "puzzle-message user" : "puzzle-message";
    siteLabel(sender, label, labelZh);
    message.append(sender, text);
    for (const [index, source] of sources.entries()) {
        const link = document.createElement("a");
        link.href = source.url;
        link.textContent = "[" + (index + 1) + "] " + source.title;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        message.append(document.createElement("br"), link);
    }
    ruijieMessages.append(message);
}

document.querySelector("#open-ruijie").addEventListener("click", () => ruijieDialog.showModal());

for (const button of ruijieStarterButtons) {
    button.addEventListener("click", () => {
        ruijieInput.value = button.textContent.trim();
        ruijieForm.requestSubmit();
    });
}

ruijieForm.addEventListener("submit", async event => {
    event.preventDefault();
    const question = ruijieInput.value.trim();
    if (!question || ruijiePending) return;

    ruijiePending = true;
    ruijieInput.readOnly = true;
    ruijieSend.disabled = true;
    for (const button of ruijieStarterButtons) button.disabled = true;
    showRuijieStatus(siteText("Thinking…", "思考中…"));

    try {
        const url = new URL(ruijieEndpoint);
        url.searchParams.set("lang", siteLanguage());
        const unavailable = siteText("AI Ruijie is temporarily unavailable.", "AI Ruijie 暂时无法回答，请稍后重试。");
        const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ question, history: ruijieHistory }),
            signal: AbortSignal.timeout(30000)
        }).catch(() => null);
        if (!response) throw new Error(unavailable);
        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.answer) throw new Error(data?.error ?? unavailable);

        appendRuijieMessage("You", "你", question, true);
        if (Array.isArray(data.sources)) {
            appendRuijieMessage("Web search", "网页搜索", data.answer, false, data.sources);
        } else {
            appendRuijieMessage("AI Ruijie", "AI Ruijie", data.answer);
            ruijieHistory = [...ruijieHistory.slice(-3), { question, answer: data.answer.slice(0, 1800) }];
        }
        ruijieStarters.hidden = true;
        ruijieInput.value = "";
        showRuijieStatus("");
    } catch (error) {
        showRuijieStatus(error.message);
    } finally {
        ruijiePending = false;
        ruijieInput.readOnly = false;
        ruijieSend.disabled = false;
        for (const button of ruijieStarterButtons) button.disabled = false;
    }
});
