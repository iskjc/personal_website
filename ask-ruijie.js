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

function isRuijieNearBottom() {
    return ruijieChat.scrollHeight - ruijieChat.scrollTop - ruijieChat.clientHeight < 96;
}

function scrollRuijieToBottom(force = false) {
    if (force || isRuijieNearBottom()) {
        ruijieChat.scrollTop = ruijieChat.scrollHeight;
    }
}

function renderRuijieText(container, text) {
    const escaped = text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    container.innerHTML = escaped
        .replace(/`([^`\n]+)`/g, "<code>$1</code>")
        .replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>")
        .replace(/^[ \t]*[*-][ \t]+/gm, "• ");
}

function showRuijieStatus(text) {
    ruijieStatus.textContent = text;
    ruijieStatus.hidden = !text;
    if (text) scrollRuijieToBottom(true);
}

function createUserBubble(text) {
    const message = document.createElement("p");
    const sender = document.createElement("strong");
    message.className = "puzzle-message user";
    siteLabel(sender, "You", "你");
    message.append(sender, text);
    ruijieMessages.append(message);
    scrollRuijieToBottom(true);
    return message;
}

function createReplyBubble(isSearchCommand = false) {
    const message = document.createElement("p");
    const sender = document.createElement("strong");
    const content = document.createElement("span");
    const thinking = document.createElement("span");
    const dots = document.createElement("span");
    const phase = document.createElement("span");

    message.className = "puzzle-message";
    content.className = "ruijie-content";
    thinking.className = "ruijie-thinking";
    thinking.setAttribute("role", "status");
    dots.className = "ruijie-dots";
    dots.setAttribute("aria-hidden", "true");
    dots.append(document.createElement("span"), document.createElement("span"), document.createElement("span"));
    phase.className = "ruijie-phase";
    if (isSearchCommand) {
        siteLabel(phase, "Searching the web…", "正在搜索网页…");
    }

    siteLabel(sender, "Ruijie", "Ruijie");
    thinking.append(dots, phase);
    message.append(sender, content, thinking);
    ruijieMessages.append(message);
    scrollRuijieToBottom(true);

    let rawText = "";

    return {
        message,
        content,
        hasText() {
            return Boolean(rawText.trim());
        },
        setSearching() {
            if (thinking.isConnected) {
                const stick = isRuijieNearBottom();
                siteLabel(phase, "Searching the web…", "正在搜索网页…");
                scrollRuijieToBottom(stick);
            }
        },
        appendDelta(piece) {
            if (!piece) return;
            const stick = isRuijieNearBottom();
            if (thinking.isConnected) thinking.remove();
            content.classList.add("is-streaming");
            rawText += piece;
            renderRuijieText(content, rawText);
            scrollRuijieToBottom(stick);
        },
        finish(sources = []) {
            const stick = isRuijieNearBottom();
            if (thinking.isConnected) thinking.remove();
            content.classList.remove("is-streaming");
            if (Array.isArray(sources) && sources.length > 0) {
                const list = document.createElement("span");
                list.className = "ruijie-sources";
                for (const [index, source] of sources.entries()) {
                    const link = document.createElement("a");
                    link.href = source.url;
                    link.textContent = "[" + (index + 1) + "] " + source.title;
                    link.target = "_blank";
                    link.rel = "noopener noreferrer";
                    list.append(link);
                }
                message.append(list);
            }
            scrollRuijieToBottom(stick);
        }
    };
}

async function consumeRuijieSSE(response, bubble) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let fullAnswer = "";
    let sources = [];
    let streamError = null;

    const handleLine = rawLine => {
        const line = rawLine.trim();
        if (!line.startsWith("data:")) return;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") return;

        let event;
        try {
            event = JSON.parse(payload);
        } catch {
            return;
        }

        if (event.type === "status" && event.phase === "searching") {
            bubble.setSearching();
        } else if (event.type === "delta" && typeof event.text === "string") {
            fullAnswer += event.text;
            bubble.appendDelta(event.text);
        } else if (event.type === "done") {
            if (Array.isArray(event.sources)) sources = event.sources;
        } else if (event.type === "error") {
            streamError = event.error || siteText("Ruijie is temporarily unavailable.", "Ruijie 暂时无法回答，请稍后重试。");
        }
    };

    try {
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";
            for (const line of lines) handleLine(line);
        }
        buffer += decoder.decode();
        if (buffer.trim()) handleLine(buffer);
    } finally {
        reader.releaseLock();
    }

    if (streamError) throw new Error(streamError);
    return { answer: fullAnswer, sources };
}

async function revealFallbackText(text, bubble) {
    const chars = Array.from(text);
    const step = Math.max(2, Math.ceil(chars.length / 28));
    for (let i = 0; i < chars.length; i += step) {
        bubble.appendDelta(chars.slice(i, i + step).join(""));
        await new Promise(resolve => requestAnimationFrame(resolve));
    }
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

    const historySnapshot = ruijieHistory;
    const isSearchCommand = /^\/search(?:\s|$)/i.test(question);

    ruijiePending = true;
    ruijieInput.value = "";
    ruijieInput.readOnly = true;
    ruijieSend.disabled = true;
    ruijieStarters.hidden = true;
    for (const button of ruijieStarterButtons) button.disabled = true;
    showRuijieStatus("");

    const userBubble = createUserBubble(question);
    const replyBubble = createReplyBubble(isSearchCommand);

    try {
        const url = new URL(ruijieEndpoint);
        url.searchParams.set("lang", siteLanguage());
        url.searchParams.set("stream", "1");
        const unavailable = siteText("Ruijie is temporarily unavailable.", "Ruijie 暂时无法回答，请稍后重试。");

        const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ question, history: historySnapshot }),
            signal: AbortSignal.timeout(45000)
        }).catch(() => null);
        if (!response) throw new Error(unavailable);

        const contentType = response.headers.get("content-type") ?? "";
        if (response.ok && contentType.includes("text/event-stream") && response.body) {
            const { answer, sources } = await consumeRuijieSSE(response, replyBubble);
            if (!answer.trim()) throw new Error(unavailable);
            replyBubble.finish(sources);
            ruijieHistory = [...historySnapshot.slice(-3), { question, answer: answer.trim().slice(0, 1800) }];
        } else {
            const data = await response.json().catch(() => null);
            if (!response.ok || !data?.answer) throw new Error(data?.error ?? unavailable);
            await revealFallbackText(data.answer, replyBubble);
            replyBubble.finish(data.sources);
            ruijieHistory = [...historySnapshot.slice(-3), { question, answer: data.answer.slice(0, 1800) }];
        }
    } catch (error) {
        if (!replyBubble.hasText()) {
            replyBubble.message.remove();
            userBubble.remove();
            ruijieInput.value = question;
            if (!ruijieMessages.children.length) ruijieStarters.hidden = false;
        } else {
            replyBubble.finish();
        }
        showRuijieStatus(error.message);
    } finally {
        ruijiePending = false;
        ruijieInput.readOnly = false;
        ruijieSend.disabled = false;
        for (const button of ruijieStarterButtons) button.disabled = false;
        if (ruijieDialog.open) ruijieInput.focus();
    }
});
