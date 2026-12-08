import {
  closeSearchPanel, findNext, findPrevious, getSearchQuery, replaceAll, replaceNext, SearchQuery, setSearchQuery,
} from "@codemirror/search";
import { EditorView, runScopeHandlers } from "@codemirror/view";
import type { Panel } from "@codemirror/view";

type SearchActions = {
  replaceInFiles: (query: SearchQuery, view: EditorView) => string | undefined;
  enableEditing?: () => void;
};

export function createProjectSearchPanel(view: EditorView, { replaceInFiles, enableEditing }: SearchActions): Panel {
  const document = view.dom.ownerDocument;
  const dom = document.createElement("div");
  dom.className = "project-code-search";
  dom.setAttribute("role", "search");
  dom.setAttribute("aria-label", "Search code");
  let query = getSearchQuery(view.state);
  let hasSelectedMatch = false;
  let matchCount = 0;

  function group(name: string) {
    const element = document.createElement("div");
    element.className = `project-code-search-${name}`;
    dom.append(element);
    return element;
  }

  function field(label: string, placeholder: string) {
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = placeholder;
    input.setAttribute("aria-label", label);
    input.autocomplete = "off";
    input.spellcheck = false;
    return input;
  }

  function button(label: string, text: string, action: () => void) {
    const control = document.createElement("button");
    control.type = "button";
    control.textContent = text;
    control.setAttribute("aria-label", label);
    control.dataset.tooltip = label;
    control.addEventListener("click", action);
    return control;
  }

  const find = field("Find in file", "Find in file…");
  find.setAttribute("main-field", "true");
  const count = document.createElement("output");
  count.className = "project-code-search-count";
  const prev = button("Previous match", "↑", () => navigateMatches(findPrevious));
  const next = button("Next match", "↓", () => navigateMatches(findNext));
  const matchCase = button("Match case", "Aa", () => commit(!query.caseSensitive));
  group("find").append(find, count, prev, next, matchCase);

  const replacement = field("Replace with", "Replace with…");
  const replace = button("Replace current match", "Replace", replaceMatch);
  const replaceFile = button("Replace all in this file", "All in file", () => {
    if (!canReplace()) return;
    const total = matchCount;
    if (replaceAll(view)) showFeedback(`Replaced ${total} ${total === 1 ? "match" : "matches"} in this file.`);
  });
  const replaceProject = button("Replace all in editable files", "All files", () => {
    if (!canReplace(true)) return;
    showFeedback(replaceInFiles(query, view) ?? "");
  });
  group("replace").append(replacement, replace, replaceFile, replaceProject);

  const line = field("Go to line", "");
  line.inputMode = "numeric";
  line.dataset.tooltip = "Type a line number and press Enter";
  const close = button("Close find bar", "×", () => closeSearchPanel(view));
  close.className = "project-code-search-close";
  group("end").append(line, close);

  const feedback = group("feedback");
  const message = document.createElement("span");
  message.setAttribute("role", "status");
  const edit = button("Enable code editing", "Enable editing", () => {
    enableEditing?.();
    replacement.focus();
  });
  feedback.append(message, edit);
  showFeedback("");

  function showFeedback(text: string, offerEditing = false) {
    message.textContent = text;
    edit.hidden = !offerEditing;
    feedback.hidden = !text;
  }

  function hasQuery() {
    if (query.valid) return true;
    showFeedback("Enter text in Find in file.");
    find.focus();
    return false;
  }

  function hasMatches() {
    if (!hasQuery()) return false;
    if (matchCount) return true;
    showFeedback("No matches in this file.");
    find.focus();
    return false;
  }

  function navigateMatches(command: (view: EditorView) => boolean) {
    if (hasMatches()) {
      showFeedback("");
      command(view);
    }
  }

  function canReplace(allFiles = false) {
    if (!(allFiles ? hasQuery() : hasMatches())) return false;
    if (!view.state.readOnly) return true;
    showFeedback(enableEditing ? "Enable editing to replace matches." : "Open an editable file to replace text.", Boolean(enableEditing));
    return false;
  }

  function replaceMatch() {
    if (!canReplace()) return;
    if (hasSelectedMatch || findNext(view)) {
      const before = view.state.doc;
      replaceNext(view);
      if (!view.state.doc.eq(before)) showFeedback("Replaced one match.");
    }
  }

  function updateControls() {
    let total = 0;
    let selected = 0;
    const { state } = view;
    if (query.valid) {
      const cursor = query.getCursor(state);
      const range = state.selection.main;
      for (let match = cursor.next(); !match.done; match = cursor.next()) {
        total++;
        if (match.value.from === range.from && match.value.to === range.to) selected = total;
      }
    }
    matchCount = total;
    hasSelectedMatch = selected > 0;
    count.textContent = query.valid ? (selected ? `${selected}/${total}` : String(total)) : "—";
    count.setAttribute("aria-label", selected ? `Match ${selected} of ${total}` : `${total} matches`);
    line.placeholder = state.doc.lines === 1 ? "1" : `1–${state.doc.lines}`;
  }

  function sync(nextQuery: SearchQuery) {
    query = nextQuery;
    if (find.value !== query.search) find.value = query.search;
    if (replacement.value !== query.replace) replacement.value = query.replace;
    matchCase.setAttribute("aria-pressed", String(query.caseSensitive));
  }

  function commit(caseSensitive = query.caseSensitive) {
    const nextQuery = new SearchQuery({ search: find.value, replace: replacement.value, caseSensitive, literal: true });
    if (query.eq(nextQuery)) return;
    const moveToMatch = nextQuery.valid && (query.search !== nextQuery.search || query.caseSensitive !== caseSensitive);
    view.dispatch({ effects: setSearchQuery.of(nextQuery) });
    if (moveToMatch) findNext(view);
  }

  find.addEventListener("input", () => commit());
  replacement.addEventListener("input", () => commit());
  line.addEventListener("input", () => line.setCustomValidity(""));
  dom.addEventListener("keydown", (event) => {
    if (runScopeHandlers(view, event, "search-panel")) {
      event.preventDefault();
      return;
    }
    if (event.key !== "Enter" || event.isComposing) return;
    if (event.target === find) {
      event.preventDefault();
      navigateMatches(event.shiftKey ? findPrevious : findNext);
    } else if (event.target === replacement) {
      event.preventDefault();
      replaceMatch();
    } else if (event.target === line) {
      event.preventDefault();
      const number = Number(line.value);
      if (!/^\d+$/.test(line.value) || number < 1 || number > view.state.doc.lines) {
        line.setCustomValidity(`Enter a line from 1 to ${view.state.doc.lines}.`);
        line.reportValidity();
        return;
      }
      const position = view.state.doc.line(number).from;
      view.dispatch({ selection: { anchor: position }, effects: EditorView.scrollIntoView(position, { y: "center" }) });
      showFeedback("");
      view.focus();
    }
  });

  sync(query);
  updateControls();
  return {
    dom,
    top: true,
    mount() { find.select(); },
    update(update) {
      const currentQuery = getSearchQuery(update.state);
      const changed = currentQuery !== query;
      const editingChanged = update.startState.readOnly !== update.state.readOnly;
      if (changed) sync(currentQuery);
      if (changed || editingChanged) showFeedback("");
      if (changed || update.docChanged || update.selectionSet) updateControls();
    },
  };
}
