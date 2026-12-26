/* The server words its messages for Patram. When a stand-in is answering, they are shown as the stand-in's. */
export const byStandin = t => t.replace(/^Patram found no value/, "Stand-in model returned no value").replace(/\bthe Patram\b/g, "the stand-in").replace(/\bPatram\b/g, "the stand-in").replace(/^the stand-in/, "The stand-in");
