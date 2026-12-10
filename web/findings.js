// Findings shown on the page, from web/results.js (Firefox 163 Nightly, Chrome 161, M-series Mac,
// 2026-12-10).
var FINDINGS = [
    {
        variant: "dense",
        verdict: "wins",
        title: "Real typing: 12 times faster in Firefox, 20 in Chrome",
        text: "On the recorded trace, 250 to 20 µs per keystroke in Firefox and 235 to 12 µs in Chrome. Before the last few percent of a long document Docs rebuilds each map's values array on every keystroke, one sparse write per entry; the dense map only adds to keys. With heavily formatted documents the gap passes 100 times.",
    },
    {
        variant: "dense",
        verdict: "loses",
        title: "Typing at the very end of the document",
        text: "There Docs' shift walks only the few keys behind the edit, while every lookup in the dense map pays a binary search. At 99.9% of the way through it is up to 2 times slower in Firefox and 2 to 2.8 times in Chrome; a 600-character document typed at its end with heavy lookups is 3 times slower in both. In absolute terms, tens to a few hundred microseconds per keystroke.",
    },
    {
        variant: "jsmap",
        verdict: "wins",
        title: "Values in a Map: twice as fast, same algorithm",
        text: "Replacing the holey array with a JS Map and changing nothing else halves the trace: 250 to 118 µs in Firefox, 235 to 102 µs in Chrome. Reads get slower, though: it loses at the very end of a document in Chrome (up to 1.7 times) and in small read-heavy documents in both (2.5 times).",
    },
    {
        variant: "tailwalk",
        verdict: "no gain",
        title: "Never rebuilding doesn't help",
        text: "Always moving the tail in place is 4% slower on the trace in both browsers, and up to 1.7 times slower in Chrome near the start of large maps: deleting and re-adding sparse elements one at a time costs more than writing a fresh array. The cost is the sparse writes themselves, not the rebuild.",
    },
];
