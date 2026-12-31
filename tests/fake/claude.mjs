// Stands in for the Claude CLI in the tests: same protocol, set answers.
const a = process.argv.slice(2);
if (a[0] === "--version") console.log("9.9.9 (fake)");
else if (a[0] === "auth") console.log('{"loggedIn": true}');
else {
  let p = "";
  for await (const d of process.stdin) p += d;
  const ask = p.split("<instruction>\n")[1].split("\n</instruction>")[0];
  const block = (re) => Number(p.split("\n").find((l) => re.test(l))?.match(/^\[(\d+)/)?.[1] ?? 0);
  const out = (o) => console.log(JSON.stringify(o));
  const ans = (o) => ({ content: "", edits: [], note: "", sources: [], ...o });
  const R = [
    [/guidance/, () => ans({ content: "$550 million", note: "Company release.", sources: [{ title: "Orvane", url: "https://example.com/r" }] })],
    [/several/, () => ans({ content: "First part.\n\nSecond part in **bold**." })],
    [/trample/, () => ans({ edits: [{ action: "replace_block", block: block(/keep me/i), find: null, text: "Trampled.", format: null }] })],
    [/slow/, () => ans({ content: "slow answer" })],
    [/rich/, () => ans({ content: "## Findings\n\nTwo points in **bold**.\n\n- one\n- two\n\n| Year | Sales |\n| --- | --- |\n| 2025 | 10 |\n| 2026 | 12 |\n" })],
    [/bridge/, () => ans({ content: '```chart\n{"type":"waterfall","title":"Profit","suffix":"M","prefix":"$","categories":["2025","Volume","Costs","2026"],"series":[{"name":"Profit","values":[100,"30",-12,null]}]}\n```' })],
    [/chart/, () => ans({ content: '```chart\n{"type":"columnClustered","title":"Sales","categories":["2025","2026"],"series":[{"name":"Sales","values":[10,12]}],"legend":"none","dataLabels":true}\n```' })],
    [/drawing/, () => ans({ content: '```image\n{"svg":"<svg xmlns=\\"http://www.w3.org/2000/svg\\" viewBox=\\"0 0 200 100\\"><rect width=\\"200\\" height=\\"100\\" fill=\\"#4f81bd\\"/></svg>","alt":"A blue box","widthCm":6}\n```' })],
    [/shorten/, () => ans({ edits: [{ action: "replace_block", block: block(/A very long opening/), find: null, text: "A short opening.", format: null }], note: "Shortened the opening." })],
    [/bold the word/, () => ans({ edits: [{ action: "format", block: block(/alpha beta/i), find: "beta", text: null, format: { bold: true, italic: null, underline: null, color: "#FF0000", highlight: null, font: null, size: null, align: null, style: null } }] })],
    [/quota/, () => null],
    [/./, () => ans({ content: `answer to ${ask.length} letters` })],
  ];
  const [, f] = R.find(([re]) => re.test(ask));
  await new Promise((r) => setTimeout(r, /slow/.test(ask) ? 2500 : /several|drawing|trample/.test(ask) ? 1200 : 250));
  const v = f();
  if (v) out({ type: "result", subtype: "success", is_error: false, structured_output: v });
  else out({ type: "result", subtype: "error", is_error: true, result: "usage limit reached" });
}
