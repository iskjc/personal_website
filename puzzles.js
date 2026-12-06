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
    const canAsk = Boolean(puzzleId && !solved && !pending);
    questionInput.disabled = !puzzleId || solved;
    questionInput.readOnly = pending;
    sendButton.disabled = solutionButton.disabled = !canAsk;
    nextButton.disabled = pending;
}

function appendMessage(label, text, isUser = false) {
    const message = document.createElement("p");
    const sender = document.createElement("strong");
    message.className = isUser ? "puzzle-message user" : "puzzle-message";
    sender.textContent = label;
    message.append(sender, text);
    messageLog.append(message);
    puzzleChat.scrollTop = puzzleChat.scrollHeight;
}

async function fetchPuzzle(url, options) {
    const response = await fetch(url, { ...options, signal: AbortSignal.timeout(30000) });
    if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error("The puzzle server is unavailable. Please try again later.");
    }

    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "The puzzle server is unavailable.");
    return data;
}

async function newPuzzle() {
    setPending(true);
    setStatus("Finding a puzzle…");
    try {
        const url = new URL(puzzleEndpoint);
        if (puzzleId) url.searchParams.set("previous", puzzleId);
        const puzzle = await fetchPuzzle(url);

        puzzleId = puzzle.id;
        history = [];
        solved = false;
        questionInput.value = "";
        messageLog.replaceChildren();
        puzzleTitle.textContent = puzzle.title;
        puzzleText.textContent = puzzle.prompt;
        puzzleStory.hidden = false;
        setStatus("");
    } catch (error) {
        setStatus(error.message);
    } finally {
        setPending(false);
    }
}

async function sendQuestion(message) {
    if (!puzzleId || solved || pending || !message) return;
    const revealing = message.toLowerCase() === "/solution";
    setPending(true);
    setStatus(revealing ? "Revealing the answer…" : "Thinking…");

    try {
        const data = await fetchPuzzle(puzzleEndpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: puzzleId, message, history })
        });
        appendMessage("You", message, true);
        if (data.solution) {
            appendMessage("Solution", data.solution);
            solved = true;
        } else {
            appendMessage("Host", data.answer ?? "That detail isn't specified in the story.");
            if (data.answer === "Yes" || data.answer === "No") {
                history = [...history.slice(-3), { question: message, answer: data.answer }];
            }
        }
        questionInput.value = "";
        setStatus("");
    } catch (error) {
        setStatus(error.message);
    } finally {
        setPending(false);
        if (solved && puzzleDialog.open) nextButton.focus();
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
