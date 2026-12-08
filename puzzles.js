const puzzleDialog = document.querySelector("#puzzle-dialog");
const puzzleEndpoint = new URL(puzzleDialog.dataset.api, document.baseURI);
const puzzleChat = document.querySelector("#puzzle-chat");
const puzzleStory = document.querySelector("#puzzle-story");
const puzzleTitle = document.querySelector("#puzzle-story-title");
const puzzleText = document.querySelector("#puzzle-story-text");
const messageLog = document.querySelector("#puzzle-messages");
const statusText = document.querySelector("#puzzle-status");
const puzzleForm = document.querySelector("#puzzle-form");
const questionInput = document.querySelector("#puzzle-question");
const sendButton = document.querySelector("#puzzle-send");
const solutionButton = document.querySelector("#puzzle-solution");
const nextButton = document.querySelector("#puzzle-next");

let puzzleId;
let currentPuzzle;
let history = [];
let solved = false;
let pending = false;

function setStatus(text) {
    statusText.textContent = text;
    statusText.hidden = !text;
    puzzleChat.scrollTop = puzzleChat.scrollHeight;
}

function setPending(value) {
    pending = value;
    const canAsk = Boolean(puzzleId && !pending);
    questionInput.disabled = !puzzleId;
    questionInput.readOnly = pending;
    sendButton.disabled = !canAsk;
    solutionButton.disabled = !canAsk || solved;
    nextButton.disabled = pending;
}

function appendMessage(label, labelZh, text, isUser = false) {
    const message = document.createElement("p");
    const sender = document.createElement("strong");
    message.className = isUser ? "puzzle-message user" : "puzzle-message";
    siteLabel(sender, label, labelZh);
    message.append(sender, text);
    messageLog.append(message);
    puzzleChat.scrollTop = puzzleChat.scrollHeight;
}

async function fetchPuzzle(url, options) {
    const unavailable = siteText("The puzzle server is unavailable. Please try again later.", "海龟汤服务暂时不可用，请稍后重试。");
    const response = await fetch(url, { ...options, signal: AbortSignal.timeout(30000) }).catch(() => null);
    if (!response?.headers.get("content-type")?.includes("application/json")) throw new Error(unavailable);

    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? unavailable);
    return data;
}

function updatePuzzleStory() {
    if (!currentPuzzle) return;
    const story = siteText(currentPuzzle, currentPuzzle.zh ?? currentPuzzle);
    puzzleTitle.textContent = story.title;
    puzzleText.textContent = story.prompt;
}

document.addEventListener("site-language-change", updatePuzzleStory);

async function newPuzzle() {
    setPending(true);
    setStatus(siteText("Finding a puzzle…", "正在抽题…"));
    try {
        const url = new URL(puzzleEndpoint);
        url.searchParams.set("translations", "zh-CN");
        url.searchParams.set("lang", siteLanguage());
        if (puzzleId) url.searchParams.set("previous", puzzleId);
        currentPuzzle = await fetchPuzzle(url);

        puzzleId = currentPuzzle.id;
        history = [];
        solved = false;
        questionInput.value = "";
        messageLog.replaceChildren();
        updatePuzzleStory();
        puzzleStory.hidden = false;
        setStatus("");
    } catch (error) {
        setStatus(error.message);
    } finally {
        setPending(false);
    }
}

async function sendQuestion(message) {
    if (!puzzleId || pending || !message) return;
    const revealing = message.toLowerCase() === "/solution";
    setPending(true);
    setStatus(revealing ? siteText("Revealing the answer…", "正在揭晓谜底…") : siteText("Thinking…", "思考中…"));

    try {
        const url = new URL(puzzleEndpoint);
        url.searchParams.set("lang", siteLanguage());
        const data = await fetchPuzzle(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: puzzleId, message, history })
        });
        appendMessage("You", "你", message, true);
        if (data.solution) {
            appendMessage("Solution", "谜底", data.solution);
            solved = true;
        } else {
            const answer = data.answer ?? siteText("That detail isn't specified in the story.", "题目没有交代这个细节。");
            appendMessage("Host", "主持人", answer);
            history = [...history.slice(-3), { question: message, answer: answer.slice(0, 800) }];
        }
        questionInput.value = "";
        setStatus("");
    } catch (error) {
        setStatus(error.message);
    } finally {
        setPending(false);
        if (revealing && solved && puzzleDialog.open) nextButton.focus();
    }
}

document.querySelector("#open-puzzles").addEventListener("click", () => {
    puzzleDialog.showModal();
    if (!puzzleId && !pending) newPuzzle();
});

nextButton.addEventListener("click", newPuzzle);
solutionButton.addEventListener("click", () => sendQuestion("/solution"));
puzzleForm.addEventListener("submit", event => {
    event.preventDefault();
    sendQuestion(questionInput.value.trim());
});
