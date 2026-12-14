// Findings shown on the page, from web/results.js (Firefox 164 Nightly and Chrome 161, on an M1 Max
// Mac and an Intel NUC i5-1340P with Windows, 2026-12-14, with the stand-in heap and fresh keys).
var FINDINGS = [
    {
        variant: "dense",
        verdict: "wins",
        title: "Real typing: 20 to 24 times faster in Firefox, 17 to 20 in Chrome",
        text: "On the recorded trace, 400 to 20 µs per keystroke in Firefox on the Mac and 487 to 20 µs on the NUC; 243 to 14 µs and 312 to 16 µs in Chrome. Before the last 40% of a map Docs rebuilds its values array on every keystroke, one sparse write per entry; the dense map only adds to keys. On the workload's rebuilds it is more than 100 times faster in both browsers.",
    },
    {
        variant: "dense",
        verdict: "loses",
        title: "Typing at the very end of the document",
        text: "There Docs' shift walks only the few keys behind the edit, while every lookup in the dense map pays a binary search. At 99.9% of the way through it is up to 2 times slower in Firefox and 2 to 3.1 times in Chrome; a 600-character document typed at its end with heavy lookups is 2.7 to 3.5 times slower in Firefox and 2.1 to 3.1 times in Chrome. In absolute terms, up to about 400 µs per keystroke.",
    },
    {
        variant: "jsmap",
        verdict: "wins",
        title: "Values in a Map: 3 to 4 times faster in Firefox, same algorithm",
        text: "Replacing the holey array with a JS Map and changing nothing else takes the trace from 400 to 127 µs in Firefox on the Mac and 487 to 122 µs on the NUC, and from 243 to 112 µs and 312 to 118 µs in Chrome. Reads get slower: it loses at the very end of a document in Chrome (up to 1.8 times) and in small read-heavy documents typed at their end (2 to 2.7 times in both).",
    },
    {
        variant: "original",
        verdict: "browser gap",
        title: "Firefox pays 1.6 times Chrome's time on the trace, 2.2 to 2.6 on rebuilds",
        text: "Docs' class takes 400 µs per keystroke of the trace in Firefox against 243 µs in Chrome on the Mac (487 against 312 on the NUC), and 362 against 163 µs on the workload's rebuilds (485 against 190). Its sparse writes make a new shape each in Firefox. jsmap and dense make none: jsmap is within 15% of Chrome's time in Firefox, and dense is 1.3 to 1.4 times Chrome's time at 20 µs.",
    },
    {
        variant: "tailwalk",
        verdict: "split",
        title: "Never rebuilding helps Firefox and hurts Chrome",
        text: "Always moving the tail in place, deleting and re-adding sparse elements one at a time, is 1.6 to 2 times faster than Docs' class on the workload's rebuilds in Firefox and 1.1 times on the trace, but 1.4 to 1.5 times slower on the rebuilds in Chrome, and 2.8 times slower there on a small document. jsmap and dense beat it in both.",
    },
];
