import assert from "assert";
import { chatSearchText } from "./electron/chat_policy.js";

console.log("Running chat policy unit tests...");

const haystack = chatSearchText({
  title: "debugging while loop",
  summary: "while condition issue",
  boundFileName: "buy_things.py"
});

assert.ok(haystack.includes("buy_things.py"), "search should include file name");
assert.ok(haystack.includes("while"), "search should include summary");

console.log("All chat policy tests passed successfully!");
