export function chatSearchText(chat = {}) {
  return `${chat.title || ""} ${chat.summary || ""} ${chat.boundFileName || ""}`.toLowerCase();
}
